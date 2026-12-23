// Polyfill minimal UTF-8 TextEncoder/TextDecoder inside AudioWorkletGlobalScope
// so wasm-bindgen string marshaling works identically across Chrome, Firefox, Edge & Safari.
if (typeof globalThis.TextEncoder === "undefined") {
  globalThis.TextEncoder = class TextEncoder {
    encode(str) {
      const out = [];
      for (let i = 0; i < str.length; i++) {
        let c = str.charCodeAt(i);
        if (c < 0x80) out.push(c);
        else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
        else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
          const c2 = str.charCodeAt(++i);
          const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
          out.push(
            0xf0 | (cp >> 18),
            0x80 | ((cp >> 12) & 0x3f),
            0x80 | ((cp >> 6) & 0x3f),
            0x80 | (cp & 0x3f)
          );
        } else {
          out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        }
      }
      return new Uint8Array(out);
    }
  };
}

if (typeof globalThis.TextDecoder === "undefined") {
  globalThis.TextDecoder = class TextDecoder {
    decode(bytes) {
      const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      let out = "";
      for (let i = 0; i < u8.length; ) {
        const b0 = u8[i++];
        if (b0 < 0x80) out += String.fromCharCode(b0);
        else if ((b0 & 0xe0) === 0xc0) {
          out += String.fromCharCode(((b0 & 0x1f) << 6) | (u8[i++] & 0x3f));
        } else if ((b0 & 0xf0) === 0xe0) {
          out += String.fromCharCode(
            ((b0 & 0x0f) << 12) | ((u8[i++] & 0x3f) << 6) | (u8[i++] & 0x3f)
          );
        } else {
          const cp =
            ((b0 & 0x07) << 18) |
            ((u8[i++] & 0x3f) << 12) |
            ((u8[i++] & 0x3f) << 6) |
            (u8[i++] & 0x3f);
          const adj = cp - 0x10000;
          out += String.fromCharCode(0xd800 | (adj >> 10), 0xdc00 | (adj & 0x3ff));
        }
      }
      return out;
    }
  };
}

import { initSync, WasmT8Engine } from "./wasm/syntec_wasm.js";

class SyntecT8Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.engine = null;
    this.frameTick = 0;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === "init") {
        try {
          initSync({ module: msg.wasmBytes });
          this.engine = new WasmT8Engine(sampleRate);
          if (msg.bankJson) {
            this.engine.load_bank_json(msg.bankJson);
          }
          this.port.postMessage({
            type: "ready",
            sampleRate,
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
      // Emit telemetry at ~30 Hz (every 12 quanta of 128 samples @ 48kHz)
      this.frameTick += 1;
      if (this.frameTick >= 12) {
        this.frameTick = 0;
        try {
          this.port.postMessage({
            type: "telemetry",
            telemetryJson: this.engine.get_telemetry_json(),
          });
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
