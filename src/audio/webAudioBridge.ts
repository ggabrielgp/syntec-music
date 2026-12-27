import { BANK_STORAGE_KEY } from "../storage/backup";
import { EngineCommand, normalizeBank, PatternBank, TelemetrySnapshot } from "../types/t8";

const STORAGE_KEY = BANK_STORAGE_KEY;
const WORKLET_URL = "/t8-worklet.js?v=4";

export interface WebAudioCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onStatus: (msg: string) => void;
}

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor {
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = w.AudioContext || w.webkitAudioContext;
  if (!Ctor) {
    throw new Error("Web Audio API is not available in this browser");
  }
  return Ctor;
}

function contextNeedsResume(ctx: AudioContext): boolean {
  const state = ctx.state as string;
  return state === "suspended" || state === "interrupted";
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
  private waveformRequests = new Map<
    number,
    { resolve: (peaks: number[]) => void; timer: number }
  >();
  private nextReqId = 1;
  private callbacks: WebAudioCallbacks;
  private unlockPrimed = false;
  private watchingVisibility = false;
  private pendingBank: PatternBank | null = null;
  public sampleRate = 48000;
  public lastEngineBank: PatternBank | null = null;

  constructor(callbacks: WebAudioCallbacks) {
    this.callbacks = callbacks;
  }

  public loadStoredBank(): PatternBank | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PatternBank;
      if (Array.isArray(parsed.patterns) && parsed.patterns.length === 64) {
        return normalizeBank(parsed);
      }
    } catch {
      // ignore corrupted local storage
    }
    return null;
  }

  public saveStoredBank(bank: PatternBank): void {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bank));
  }

  public isReadyAndRunning(): boolean {
    return Boolean(this.node && this.ctx && !contextNeedsResume(this.ctx));
  }

  /**
   * Create / resume the AudioContext synchronously inside a user gesture.
   * iOS Safari expires the gesture across `await`, so resume() must be invoked
   * before any asynchronous worklet/WASM loading.
   */
  public unlockFromGesture(): void {
    try {
      const ctx = this.ensureContextSync();
      if (contextNeedsResume(ctx)) {
        void ctx.resume();
      }
      this.primeSilentUnlock(ctx);
    } catch (err) {
      this.callbacks.onStatus(`Web audio unlock failed: ${String(err)}`);
    }
  }

  public async ensureStarted(initialBank: PatternBank): Promise<void> {
    this.unlockFromGesture();
    if (this.ctx && contextNeedsResume(this.ctx)) {
      try {
        await this.ctx.resume();
      } catch {
        // Resume can reject if the gesture already expired; a later gesture retries.
      }
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = (async () => {
      try {
        const ctx = this.ensureContextSync();
        this.sampleRate = ctx.sampleRate;

        const wasmUrl = new URL("/wasm/syntec_wasm_bg.wasm", window.location.href).href;
        const [wasmResp] = await Promise.all([
          fetch(wasmUrl),
          ctx.audioWorklet.addModule(WORKLET_URL),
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
              this.rememberEngineBank(msg.bankJson);
              this.callbacks.onStatus(`WebAssembly Rust DSP Ready (${Math.round(this.sampleRate)} Hz)`);
              resolve();
            } else if (msg.type === "telemetry") {
              try {
                this.callbacks.onTelemetry(JSON.parse(msg.telemetryJson));
              } catch {
                // ignore
              }
            } else if (msg.type === "bank_loaded") {
              this.rememberEngineBank(msg.bankJson);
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
            } else if (msg.type === "slot_waveform") {
              const req = this.waveformRequests.get(msg.requestId);
              if (req) {
                this.waveformRequests.delete(msg.requestId);
                window.clearTimeout(req.timer);
                try {
                  const parsed = JSON.parse(msg.peaksJson);
                  if (Array.isArray(parsed)) {
                    const peaks = parsed.map((v) =>
                      typeof v === "number" && Number.isFinite(v)
                        ? Math.max(0, Math.min(1, v))
                        : 0
                    );
                    req.resolve(peaks);
                  } else {
                    req.resolve([]);
                  }
                } catch {
                  req.resolve([]);
                }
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
              sampleRate: ctx.sampleRate,
            },
            [wasmBytes]
          );
        });

        if (this.pendingBank) {
          this.postLoadBank(this.pendingBank);
          this.pendingBank = null;
          this.pendingCommands = [];
        } else {
          // Flush any queued commands that arrived during WASM boot
          for (const cmd of this.pendingCommands) {
            this.postCommand(cmd);
          }
          this.pendingCommands = [];
        }

        if (contextNeedsResume(ctx)) {
          try {
            await ctx.resume();
          } catch {
            // A later user gesture will resume.
          }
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
    this.unlockFromGesture();
    if (!this.node) {
      this.pendingCommands.push(cmd);
      void this.ensureStarted(currentBank).catch(() => {});
      return;
    }
    if (this.ctx && contextNeedsResume(this.ctx)) {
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
    this.pendingCommands = [];
    this.pendingBank = bank;
    if (!this.node) return;
    this.postLoadBank(bank);
    this.pendingBank = null;
  }

  private postLoadBank(bank: PatternBank): void {
    this.node?.port.postMessage({
      type: "load_bank",
      bankJson: JSON.stringify(bank),
    });
  }

  private rememberEngineBank(bankJson: unknown): void {
    if (typeof bankJson !== "string") return;
    try {
      const parsed = JSON.parse(bankJson) as PatternBank;
      if (Array.isArray(parsed.patterns) && parsed.patterns.length === 64) {
        this.lastEngineBank = normalizeBank(parsed);
        (window as unknown as { __syntecT8EngineBank?: PatternBank | null }).__syntecT8EngineBank =
          this.lastEngineBank;
      }
    } catch {
      // Keep the previous engine snapshot if WASM returns unreadable JSON.
    }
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

  public async getSlotWaveform(slot: number, bins = 64): Promise<number[]> {
    if (!this.node) return [];
    const reqId = this.nextReqId++;
    return new Promise<number[]>((resolve) => {
      const timer = window.setTimeout(() => {
        if (this.waveformRequests.delete(reqId)) {
          resolve([]);
        }
      }, 1500);
      this.waveformRequests.set(reqId, { resolve, timer });
      try {
        this.node!.port.postMessage({
          type: "get_slot_waveform",
          slot,
          bins,
          requestId: reqId,
        });
      } catch {
        window.clearTimeout(timer);
        this.waveformRequests.delete(reqId);
        resolve([]);
      }
    });
  }

  public dispose(): void {
    for (const [, req] of this.waveformRequests) {
      window.clearTimeout(req.timer);
      req.resolve([]);
    }
    this.waveformRequests.clear();
    this.detachVisibilityWatchers();
    this.node?.disconnect();
    void this.ctx?.close();
    this.node = null;
    this.ctx = null;
    this.readyPromise = null;
    this.unlockPrimed = false;
  }

  private ensureContextSync(): AudioContext {
    if (this.ctx && this.ctx.state !== "closed") {
      return this.ctx;
    }
    const AudioCtx = getAudioContextCtor();
    // Use the device's native sampleRate (typically 44100 or 48000). Forcing a
    // rate would resample and can detune pitch / drift tempo on mobile hardware.
    const ctx = new AudioCtx({ latencyHint: "interactive" });
    this.ctx = ctx;
    this.sampleRate = ctx.sampleRate;
    this.unlockPrimed = false;
    this.attachContextWatchers(ctx);
    return ctx;
  }

  private primeSilentUnlock(ctx: AudioContext): void {
    if (this.unlockPrimed) return;
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      this.unlockPrimed = true;
    } catch {
      // Some browsers reject start() until the context is running.
    }
  }

  private attachContextWatchers(ctx: AudioContext): void {
    ctx.onstatechange = () => {
      if (document.visibilityState === "visible" && contextNeedsResume(ctx)) {
        void ctx.resume();
      }
    };
    if (!this.watchingVisibility) {
      document.addEventListener("visibilitychange", this.onVisibility);
      window.addEventListener("pageshow", this.onPageShow);
      window.addEventListener("focus", this.onPageShow);
      this.watchingVisibility = true;
    }
  }

  private detachVisibilityWatchers(): void {
    if (!this.watchingVisibility) return;
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pageshow", this.onPageShow);
    window.removeEventListener("focus", this.onPageShow);
    this.watchingVisibility = false;
    if (this.ctx) this.ctx.onstatechange = null;
  }

  private onVisibility = (): void => {
    if (document.visibilityState === "visible") {
      this.resumeIfNeeded();
    }
  };

  private onPageShow = (): void => {
    this.resumeIfNeeded();
  };

  private resumeIfNeeded(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    if (contextNeedsResume(ctx)) {
      void ctx.resume();
    }
  }
}
