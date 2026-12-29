import "./t8-worklet-polyfills.js";
import { initSync, WasmT8Engine } from "./wasm/syntec_wasm.js?v=8";

function sanitizeSample(value) {
  if (!Number.isFinite(value)) return 0;
  if (value > 1) return 1;
  if (value < -1) return -1;
  return value;
}

class SyntecT8Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.engine = null;
    this.frameTick = 0;
    this.lastTelemetryJson = "";

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === "init") {
        try {
          initSync({ module: msg.wasmBytes });
          const sr = sampleRate || msg.sampleRate || 48000;
          this.engine = new WasmT8Engine(sr);
          if (msg.bankJson) {
            this.engine.load_bank_json(msg.bankJson);
          }
          this.port.postMessage({
            type: "ready",
            sampleRate: sr,
            bankJson: this.engine.get_bank_json(),
            telemetryJson: this.engine.get_telemetry_json(),
          });
        } catch (err) {
          this.port.postMessage({ type: "error", message: String(err) });
        }
        return;
      }

      if (!this.engine) return;

      if (msg.type === "command") {
        try {
          this.engine.apply_command_json(msg.cmdJson);
        } catch (err) {
          this.port.postMessage({ type: "error", message: String(err) });
        }
      } else if (msg.type === "load_loop_slot_pcm") {
        try {
          const slot = Number.isFinite(msg.slot) ? msg.slot : 0;
          const samplesL =
            msg.samplesL instanceof Float32Array
              ? msg.samplesL
              : new Float32Array(msg.samplesL || []);
          const samplesR =
            msg.samplesR instanceof Float32Array
              ? msg.samplesR
              : new Float32Array(msg.samplesR || []);
          this.engine.load_loop_slot_pcm(slot, samplesL, samplesR, msg.paramsJson || "{}");
        } catch (err) {
          this.port.postMessage({ type: "error", message: String(err) });
        }
      } else if (msg.type === "load_bank") {
        try {
          this.engine.load_bank_json(msg.bankJson);
          this.port.postMessage({
            type: "bank_loaded",
            bankJson: this.engine.get_bank_json(),
          });
        } catch (err) {
          this.port.postMessage({ type: "error", message: String(err) });
        }
      } else if (msg.type === "get_slot_waveform") {
        const slot = Number.isFinite(msg.slot) ? msg.slot : 0;
        const bins = Number.isFinite(msg.bins) ? msg.bins : 64;
        try {
          const peaksJson = this.engine.get_slot_waveform_json(slot, bins);
          this.port.postMessage({
            type: "slot_waveform",
            slot,
            requestId: msg.requestId,
            peaksJson,
          });
        } catch {
          this.port.postMessage({
            type: "slot_waveform",
            slot,
            requestId: msg.requestId,
            peaksJson: "[]",
          });
        }
      } else if (msg.type === "export_wav") {
        try {
          const wavBytes = this.engine.export_wav_bytes(msg.bars || 4);
          this.port.postMessage(
            { type: "wav_ready", requestId: msg.requestId, bytes: wavBytes.buffer },
            [wavBytes.buffer]
          );
        } catch (err) {
          this.port.postMessage({
            type: "wav_error",
            requestId: msg.requestId,
            message: String(err),
          });
        }
      } else if (msg.type === "load_song_buffer_pcm") {
        try {
          const bufferId = Number.isFinite(msg.bufferId) ? Math.max(0, Math.floor(msg.bufferId)) : 0;
          const samplesL =
            msg.samplesL instanceof Float32Array
              ? msg.samplesL
              : new Float32Array(msg.samplesL || []);
          const samplesR =
            msg.samplesR instanceof Float32Array
              ? msg.samplesR
              : new Float32Array(msg.samplesR || []);
          this.engine.load_song_buffer_pcm(bufferId, samplesL, samplesR);
        } catch (err) {
          this.port.postMessage({ type: "error", message: String(err) });
        }
      } else if (msg.type === "get_song_buffer_waveform") {
        const bufferId = Number.isFinite(msg.bufferId) ? Math.max(0, Math.floor(msg.bufferId)) : 0;
        const bins = Number.isFinite(msg.bins) ? msg.bins : 64;
        try {
          const peaksJson = this.engine.get_song_buffer_waveform_json(bufferId, bins);
          this.port.postMessage({
            type: "song_buffer_waveform",
            bufferId,
            requestId: msg.requestId,
            peaksJson,
          });
        } catch {
          this.port.postMessage({
            type: "song_buffer_waveform",
            bufferId,
            requestId: msg.requestId,
            peaksJson: "[]",
          });
        }
      } else if (msg.type === "get_song_buffer_pcm") {
        const bufferId = Number.isFinite(msg.bufferId) ? Math.max(0, Math.floor(msg.bufferId)) : 0;
        try {
          const rawL = this.engine.get_song_buffer_pcm_l(bufferId);
          const rawR = this.engine.get_song_buffer_pcm_r(bufferId);
          const samplesL = new Float32Array(rawL);
          const samplesR = new Float32Array(rawR);
          this.port.postMessage(
            {
              type: "song_buffer_pcm",
              bufferId,
              requestId: msg.requestId,
              samplesL,
              samplesR,
            },
            [samplesL.buffer, samplesR.buffer]
          );
        } catch (err) {
          this.port.postMessage({
            type: "song_buffer_pcm_error",
            bufferId,
            requestId: msg.requestId,
            message: String(err),
          });
        }
      } else if (msg.type === "export_song_wav") {
        try {
          const wavBytes = this.engine.export_song_wav_bytes();
          const copy = new Uint8Array(wavBytes);
          this.port.postMessage(
            { type: "song_wav_exported", requestId: msg.requestId, bytes: copy.buffer },
            [copy.buffer]
          );
        } catch (err) {
          this.port.postMessage({
            type: "song_wav_error",
            requestId: msg.requestId,
            message: String(err),
          });
        }
      }
    };
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const outL = output[0];
    const outR = output.length > 1 ? output[1] : output[0];

    if (this.engine) {
      this.engine.process_block(outL, outR);
      for (let i = 0; i < outL.length; i++) {
        outL[i] = sanitizeSample(outL[i]);
        if (outR !== outL) outR[i] = sanitizeSample(outR[i]);
      }
      // Emit telemetry at ~30 Hz (every 12 quanta of 128 samples @ 48kHz),
      // skipping identical idle snapshots so the UI thread is never flooded when stopped.
      this.frameTick += 1;
      if (this.frameTick >= 12) {
        this.frameTick = 0;
        try {
          const telemetryJson = this.engine.get_telemetry_json();
          if (telemetryJson !== this.lastTelemetryJson) {
            this.lastTelemetryJson = telemetryJson;
            this.port.postMessage({
              type: "telemetry",
              telemetryJson,
            });
          }
        } catch {
          // ignore transient serialization errors
        }
      }
    } else {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
    }
    return true;
  }
}

registerProcessor("syntec-t8-processor", SyntecT8Processor);
