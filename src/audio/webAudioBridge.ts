import { EngineCommand, PatternBank, TelemetrySnapshot } from "../types/t8";

const STORAGE_KEY = "syntec_t8_bank_v1";

export interface WebAudioCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onStatus: (msg: string) => void;
}

/**
 * Browser WebAssembly + Web Audio API AudioWorklet host running the exact same
 * Rust `syntec-dsp` engine as the desktop Tauri app.
 */
export class WebT8AudioBridge {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private readyPromise: Promise<void> | null = null;
  private pendingCommands: EngineCommand[] = [];
  private wavRequests = new Map<
    number,
    { resolve: (buf: ArrayBuffer) => void; reject: (err: Error) => void }
  >();
  private nextReqId = 1;
  private callbacks: WebAudioCallbacks;
  public sampleRate = 48000;

  constructor(callbacks: WebAudioCallbacks) {
    this.callbacks = callbacks;
  }

  public loadStoredBank(): PatternBank | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PatternBank;
      if (Array.isArray(parsed.patterns) && parsed.patterns.length === 64) {
        return parsed;
      }
    } catch {
      // ignore corrupted local storage
    }
    return null;
  }

  public saveStoredBank(bank: PatternBank): void {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bank));
  }

  public async ensureStarted(initialBank: PatternBank): Promise<void> {
    if (this.ctx && this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = (async () => {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx({ latencyHint: "interactive" });
        this.ctx = ctx;
        this.sampleRate = ctx.sampleRate;

        const [wasmResp] = await Promise.all([
          fetch("/wasm/syntec_wasm_bg.wasm"),
          ctx.audioWorklet.addModule("/t8-worklet.js?v=2"),
        ]);
        if (!wasmResp.ok) {
          throw new Error(`Failed to fetch WASM DSP module (${wasmResp.status})`);
        }
        const wasmBytes = await wasmResp.arrayBuffer();

        const node = new AudioWorkletNode(ctx, "syntec-t8-processor", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        node.connect(ctx.destination);
        this.node = node;

        await new Promise<void>((resolve, reject) => {
          node.port.onmessage = (ev) => {
            const msg = ev.data;
            if (!msg) return;
            if (msg.type === "ready") {
              this.sampleRate = msg.sampleRate || ctx.sampleRate;
              this.callbacks.onStatus(`WebAssembly Rust DSP Ready (${Math.round(this.sampleRate)} Hz)`);
              resolve();
            } else if (msg.type === "telemetry") {
              try {
                this.callbacks.onTelemetry(JSON.parse(msg.telemetryJson));
              } catch {
                // ignore
              }
            } else if (msg.type === "wav_ready") {
              const req = this.wavRequests.get(msg.requestId);
              if (req) {
                this.wavRequests.delete(msg.requestId);
                req.resolve(msg.bytes);
              }
            } else if (msg.type === "wav_error") {
              const req = this.wavRequests.get(msg.requestId);
              if (req) {
                this.wavRequests.delete(msg.requestId);
                req.reject(new Error(msg.message));
              }
            } else if (msg.type === "error") {
              this.callbacks.onStatus(`WASM audio error: ${msg.message}`);
              reject(new Error(msg.message));
            }
          };

          node.port.postMessage(
            {
              type: "init",
              wasmBytes,
              bankJson: JSON.stringify(initialBank),
            },
            [wasmBytes]
          );
        });

        // Flush any queued commands that arrived during WASM boot
        for (const cmd of this.pendingCommands) {
          this.postCommand(cmd);
        }
        this.pendingCommands = [];

        if (ctx.state === "suspended") {
          await ctx.resume();
        }
      } catch (err) {
        this.readyPromise = null;
        this.callbacks.onStatus(`Web audio init failed: ${String(err)}`);
        throw err;
      }
    })();

    return this.readyPromise;
  }

  public sendCommand(cmd: EngineCommand, currentBank: PatternBank): void {
    if (!this.node) {
      this.pendingCommands.push(cmd);
      void this.ensureStarted(currentBank).catch(() => {});
      return;
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.postCommand(cmd);
  }

  private postCommand(cmd: EngineCommand): void {
    this.node?.port.postMessage({
      type: "command",
      cmdJson: JSON.stringify(cmd),
    });
  }

  public loadBank(bank: PatternBank): void {
    if (!this.node) return;
    this.node.port.postMessage({
      type: "load_bank",
      bankJson: JSON.stringify(bank),
    });
  }

  public async exportWav(bars: number, fileName: string, currentBank: PatternBank): Promise<string> {
    await this.ensureStarted(currentBank);
    const reqId = this.nextReqId++;
    const wavBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      this.wavRequests.set(reqId, { resolve, reject });
      this.node!.port.postMessage({ type: "export_wav", requestId: reqId, bars });
    });

    const blob = new Blob([wavBuffer], { type: "audio/wav" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    return `Downloaded ${fileName} (${bars} bars)`;
  }

  public async decodeMixInFile(file: File, currentBank: PatternBank): Promise<string> {
    await this.ensureStarted(currentBank);
    const arr = await file.arrayBuffer();
    const audioBuf = await this.ctx!.decodeAudioData(arr);
    const maxSamples = Math.min(audioBuf.length, Math.floor(audioBuf.sampleRate * 120));
    const ch0 = audioBuf.getChannelData(0).slice(0, maxSamples);
    const ch1 =
      audioBuf.numberOfChannels > 1
        ? audioBuf.getChannelData(1).slice(0, maxSamples)
        : ch0;

    this.sendCommand(
      {
        type: "load_mix_in",
        samples_l: Array.from(ch0),
        samples_r: Array.from(ch1),
        looping: true,
      },
      currentBank
    );
    return `Loaded MIX IN: ${file.name} (${(maxSamples / audioBuf.sampleRate).toFixed(1)}s loop)`;
  }

  public dispose(): void {
    this.node?.disconnect();
    void this.ctx?.close();
    this.node = null;
    this.ctx = null;
    this.readyPromise = null;
  }
}
