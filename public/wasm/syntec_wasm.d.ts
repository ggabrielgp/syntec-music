/* tslint:disable */
/* eslint-disable */

/**
 * WebAssembly bridge wrapping the pure Rust `syntec-dsp` engine for real-time
 * Web Audio API `AudioWorklet` execution and offline browser WAV export.
 */
export class WasmT8Engine {
    free(): void;
    [Symbol.dispose](): void;
    apply_command_json(cmd_json: string): void;
    /**
     * Renders `bars` bars of the active pattern into a 16-bit stereo PCM WAV byte buffer.
     */
    export_wav_bytes(bars: number): Uint8Array;
    get_bank_json(): string;
    get_slot_waveform_json(slot: number, bins: number): string;
    get_telemetry_json(): string;
    load_bank_json(bank_json: string): void;
    /**
     * Loads stereo Float32 PCM directly into a LoopDeck slot without JSON float serialization.
     */
    load_loop_slot_pcm(slot: number, samples_l: Float32Array | number[], samples_r: Float32Array | number[], params_json: string): void;
    constructor(sample_rate: number);
    /**
     * Renders one AudioWorklet stereo quantum (typically 128 samples) with zero allocations.
     */
    process_block(out_left: Float32Array, out_right: Float32Array): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_wasmt8engine_free: (a: number, b: number) => void;
    readonly wasmt8engine_apply_command_json: (a: number, b: number, c: number) => [number, number];
    readonly wasmt8engine_export_wav_bytes: (a: number, b: number) => [number, number, number, number];
    readonly wasmt8engine_get_bank_json: (a: number) => [number, number, number, number];
    readonly wasmt8engine_get_slot_waveform_json: (a: number, b: number, c: number) => [number, number];
    readonly wasmt8engine_get_telemetry_json: (a: number) => [number, number, number, number];
    readonly wasmt8engine_load_bank_json: (a: number, b: number, c: number) => [number, number];
    readonly wasmt8engine_load_loop_slot_pcm: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly wasmt8engine_new: (a: number) => number;
    readonly wasmt8engine_process_block: (a: number, b: number, c: number, d: any, e: number, f: number, g: any) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
