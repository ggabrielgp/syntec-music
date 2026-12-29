import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { WebT8AudioBridge } from "../audio/webAudioBridge";
import {
  ArmSongCaptureParams,
  BuiltinLoopPreset,
  ChordSynthParams,
  clonePatternScope,
  ControlAllParams,
  createFallbackBank,
  DEFAULT_CONTROL_ALL_PARAMS,
  DEFAULT_LOOP_SLOT_PARAMS,
  DEFAULT_MASTER_DJ_PARAMS,
  DEFAULT_PERFORMANCE_SCENE,
  DEFAULT_SCALE_LOCK_PARAMS,
  DEFAULT_TRANSITION_LOOPER_PARAMS,
  defaultChordSynthParams,
  defaultFxSeqStep,
  defaultFxSteps,
  defaultLeadSynthParams,
  defaultSynthNoteStep,
  defaultSynthSteps,
  EngineCommand,
  FxSeqStep,
  LeadSynthParams,
  LoopSlotParams,
  MasterDjParams,
  MAX_SONG_AUDIO_TRACKS,
  maybeAutocopySecondPage,
  MusicalScale,
  normalizeBank,
  NUM_LOOP_SLOTS,
  Pattern,
  PatternBank,
  PerformanceScene,
  PunchInFx,
  quantizeBpm,
  ReleaseFx,
  ScaleLockParams,
  shiftPatternScope,
  shiftTrackSteps,
  SongArrangement,
  SynthNoteStep,
  TelemetrySnapshot,
  trackIndex,
  TransitionLooperParams,
} from "../types/t8";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

const isTauriRuntime = () => typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);

const DEFAULT_TELEMETRY: TelemetrySnapshot = {
  playing: false,
  current_step: 0,
  bass_step: 0,
  active_pattern: 0,
  bpm: 124,
  peak_left: 0,
  peak_right: 0,
  sidechain_gain: 1,
  fill_active: false,
  chain_pos: null,
  mix_in_loaded: false,
  mix_in_playing: false,
  bar_count: 0,
  phrase_step: 1,
  beat_phase: 0,
  band_low: 0,
  band_mid: 0,
  band_high: 0,
  punch_in_active: false,
  release_fx_active: false,
  looper_frozen: false,
  looper_phase: 0,
  snapback_armed: false,
  crossfader: 0,
  scale_lock_enabled: false,
  scale_root: 0,
  loop_slot_loaded: [false, false, false, false],
  loop_slot_playing: [false, false, false, false],
  loop_slot_queued: [false, false, false, false],
  loop_slot_phase: [0, 0, 0, 0],
  resample_slot: null,
  resample_recording: false,
  resample_progress: 0,
  song_mode: false,
  song_bar: 0,
  song_beat: 0,
  song_playhead_bars: 0,
  song_capture_armed: false,
  song_capture_recording: false,
  song_capture_progress: 0,
  song_last_captured_buffer_id: null,
  song_last_captured_clip_id: null,
};

const VALID_MUSICAL_SCALES: readonly MusicalScale[] = [
  "minor",
  "phrygian",
  "dorian",
  "harmonic_minor",
  "minor_pentatonic",
  "major",
  "mixolydian",
  "chromatic",
];

const BUILTIN_LOOP_PRESET_LABELS: Record<BuiltinLoopPreset, string> = {
  warm_pad: "Warm Pad",
  dub_chord: "Dub Chord",
  vocal_chop: "Vocal Chop",
  club_riser: "Club Riser",
};

const MAX_LOOP_SLOT_SECONDS = 12;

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

function normalizeBoolTuple4(raw: unknown): [boolean, boolean, boolean, boolean] {
  if (!Array.isArray(raw)) return [false, false, false, false];
  return [Boolean(raw[0]), Boolean(raw[1]), Boolean(raw[2]), Boolean(raw[3])];
}

function normalizePhaseTuple4(raw: unknown): [number, number, number, number] {
  if (!Array.isArray(raw)) return [0, 0, 0, 0];
  return [
    clamp(finiteOr(raw[0], 0), 0, 1),
    clamp(finiteOr(raw[1], 0), 0, 1),
    clamp(finiteOr(raw[2], 0), 0, 1),
    clamp(finiteOr(raw[3], 0), 0, 1),
  ];
}

function boolTuple4Equal(
  a: [boolean, boolean, boolean, boolean],
  b: [boolean, boolean, boolean, boolean]
): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

function phaseTuple4UiEqual(
  a: [number, number, number, number],
  b: [number, number, number, number]
): boolean {
  return (
    Math.round(a[0] * 60) === Math.round(b[0] * 60) &&
    Math.round(a[1] * 60) === Math.round(b[1] * 60) &&
    Math.round(a[2] * 60) === Math.round(b[2] * 60) &&
    Math.round(a[3] * 60) === Math.round(b[3] * 60)
  );
}

function clampSlotIndex(slot: number): number {
  return Math.max(0, Math.min(NUM_LOOP_SLOTS - 1, Math.floor(finiteOr(slot, 0))));
}

function clampScaleLockParams(params: ScaleLockParams): ScaleLockParams {
  const root = ((Math.round(finiteOr(params.root, 0)) % 12) + 12) % 12;
  const scale: MusicalScale = VALID_MUSICAL_SCALES.includes(params.scale)
    ? params.scale
    : "minor";
  return {
    enabled: Boolean(params.enabled),
    root,
    scale,
  };
}

export function computeWaveformPeaks(
  ch0: ArrayLike<number>,
  ch1: ArrayLike<number>,
  bins = 64
): number[] {
  const safeBins = Math.max(8, Math.min(256, Math.floor(finiteOr(bins, 64))));
  const len = Math.min(ch0.length, ch1.length);
  if (len <= 0) return [];

  const peaks: number[] = new Array(safeBins).fill(0);
  let globalMax = 0;
  for (let b = 0; b < safeBins; b++) {
    const start = Math.floor((b * len) / safeBins);
    const end = Math.max(start + 1, Math.floor(((b + 1) * len) / safeBins));
    let maxVal = 0;
    for (let i = start; i < end && i < len; i++) {
      const l = Math.abs(ch0[i] ?? 0);
      const r = Math.abs(ch1[i] ?? 0);
      const v = l > r ? l : r;
      if (Number.isFinite(v) && v > maxVal) maxVal = v;
    }
    peaks[b] = maxVal;
    if (maxVal > globalMax) globalMax = maxVal;
  }

  if (globalMax <= 1e-6) {
    return peaks.map(() => 0);
  }
  return peaks.map((p) => clamp(p / globalMax, 0, 1));
}

function clampLoopSlotParams(params: LoopSlotParams): LoopSlotParams {
  const startNorm = clamp(finiteOr(params.start_norm, DEFAULT_LOOP_SLOT_PARAMS.start_norm), 0, 0.95);
  const minEnd = Math.max(0.05, startNorm + 0.02);
  return {
    level: clamp(finiteOr(params.level, DEFAULT_LOOP_SLOT_PARAMS.level), 0, 3.0),
    pan: clamp(finiteOr(params.pan, DEFAULT_LOOP_SLOT_PARAMS.pan), -1, 1),
    one_shot: Boolean(params.one_shot),
    sidechain: clamp(finiteOr(params.sidechain, DEFAULT_LOOP_SLOT_PARAMS.sidechain), 0, 1),
    muted: Boolean(params.muted),
    quantized_launch: Boolean(params.quantized_launch),
    pitch_semitones: clamp(
      finiteOr(params.pitch_semitones, DEFAULT_LOOP_SLOT_PARAMS.pitch_semitones),
      -12,
      12
    ),
    pitch_mode: params.pitch_mode === "time_stretch" ? "time_stretch" : "varispeed",
    start_norm: startNorm,
    end_norm: clamp(finiteOr(params.end_norm, DEFAULT_LOOP_SLOT_PARAMS.end_norm), minEnd, 1),
    reverse: Boolean(params.reverse),
    drive: clamp(finiteOr(params.drive, DEFAULT_LOOP_SLOT_PARAMS.drive), 0, 1),
    filter: clamp(finiteOr(params.filter, DEFAULT_LOOP_SLOT_PARAMS.filter), -1, 1),
    fx_send: clamp(finiteOr(params.fx_send, DEFAULT_LOOP_SLOT_PARAMS.fx_send), 0, 1),
  };
}

function createDefaultLoopSlots(): LoopSlotParams[] {
  return Array.from({ length: NUM_LOOP_SLOTS }, () => ({ ...DEFAULT_LOOP_SLOT_PARAMS }));
}

function createDefaultLoopSlotLabels(): (string | null)[] {
  return Array.from({ length: NUM_LOOP_SLOTS }, () => null);
}

function createDefaultLoopSlotWaveforms(): number[][] {
  return Array.from({ length: NUM_LOOP_SLOTS }, () => []);
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeTelemetry(
  raw: Partial<TelemetrySnapshot> | null | undefined
): TelemetrySnapshot {
  if (!raw) return DEFAULT_TELEMETRY;
  return {
    ...DEFAULT_TELEMETRY,
    ...raw,
    bar_count: Math.max(0, Math.floor(finiteOr(raw.bar_count, 0))),
    phrase_step: clamp(Math.round(finiteOr(raw.phrase_step, 1)), 1, 16),
    beat_phase: clamp(finiteOr(raw.beat_phase, 0), 0, 1),
    band_low: Math.max(0, finiteOr(raw.band_low, 0)),
    band_mid: Math.max(0, finiteOr(raw.band_mid, 0)),
    band_high: Math.max(0, finiteOr(raw.band_high, 0)),
    punch_in_active: Boolean(raw.punch_in_active),
    release_fx_active: Boolean(raw.release_fx_active),
    looper_frozen: Boolean(raw.looper_frozen ?? false),
    looper_phase: clamp(finiteOr(raw.looper_phase ?? 0, 0), 0, 1),
    snapback_armed: Boolean(raw.snapback_armed ?? false),
    crossfader: clamp(finiteOr(raw.crossfader ?? 0, 0), 0, 1),
    scale_lock_enabled: Boolean(raw.scale_lock_enabled ?? false),
    scale_root: ((Math.round(finiteOr(raw.scale_root ?? 0, 0)) % 12) + 12) % 12,
    loop_slot_loaded: normalizeBoolTuple4(raw.loop_slot_loaded),
    loop_slot_playing: normalizeBoolTuple4(raw.loop_slot_playing),
    loop_slot_queued: normalizeBoolTuple4(raw.loop_slot_queued),
    loop_slot_phase: normalizePhaseTuple4(raw.loop_slot_phase),
    resample_slot:
      typeof raw.resample_slot === "number" && Number.isFinite(raw.resample_slot)
        ? clampSlotIndex(raw.resample_slot)
        : null,
    resample_recording: Boolean(raw.resample_recording ?? false),
    resample_progress: clamp(finiteOr(raw.resample_progress ?? 0, 0), 0, 1),
    song_mode: Boolean(raw.song_mode ?? false),
    song_bar: Math.max(0, Math.floor(finiteOr(raw.song_bar ?? 0, 0))),
    song_beat: clamp(Math.floor(finiteOr(raw.song_beat ?? 0, 0)), 0, 3),
    song_playhead_bars: Math.max(0, finiteOr(raw.song_playhead_bars ?? 0, 0)),
    song_capture_armed: Boolean(raw.song_capture_armed ?? false),
    song_capture_recording: Boolean(raw.song_capture_recording ?? false),
    song_capture_progress: clamp(finiteOr(raw.song_capture_progress ?? 0, 0), 0, 1),
    song_last_captured_buffer_id:
      typeof raw.song_last_captured_buffer_id === "number" &&
      Number.isFinite(raw.song_last_captured_buffer_id)
        ? Math.max(0, Math.floor(raw.song_last_captured_buffer_id))
        : null,
    song_last_captured_clip_id:
      typeof raw.song_last_captured_clip_id === "number" &&
      Number.isFinite(raw.song_last_captured_clip_id)
        ? Math.max(0, Math.floor(raw.song_last_captured_clip_id))
        : null,
  };
}

function meterUiEqual(a: number, b: number): boolean {
  return Math.round(a * 50) === Math.round(b * 50);
}

function telemetryUiEqual(a: TelemetrySnapshot, b: TelemetrySnapshot): boolean {
  return (
    a.playing === b.playing &&
    a.current_step === b.current_step &&
    a.bass_step === b.bass_step &&
    a.active_pattern === b.active_pattern &&
    a.bpm === b.bpm &&
    a.fill_active === b.fill_active &&
    a.chain_pos === b.chain_pos &&
    a.mix_in_loaded === b.mix_in_loaded &&
    a.mix_in_playing === b.mix_in_playing &&
    a.bar_count === b.bar_count &&
    a.phrase_step === b.phrase_step &&
    Math.round(a.beat_phase * 12) === Math.round(b.beat_phase * 12) &&
    meterUiEqual(a.peak_left, b.peak_left) &&
    meterUiEqual(a.peak_right, b.peak_right) &&
    meterUiEqual(a.band_low, b.band_low) &&
    meterUiEqual(a.band_mid, b.band_mid) &&
    meterUiEqual(a.band_high, b.band_high) &&
    a.punch_in_active === b.punch_in_active &&
    a.release_fx_active === b.release_fx_active &&
    a.looper_frozen === b.looper_frozen &&
    Math.round(a.looper_phase * 60) === Math.round(b.looper_phase * 60) &&
    a.snapback_armed === b.snapback_armed &&
    Math.round(a.crossfader * 100) === Math.round(b.crossfader * 100) &&
    a.scale_lock_enabled === b.scale_lock_enabled &&
    a.scale_root === b.scale_root &&
    boolTuple4Equal(a.loop_slot_loaded, b.loop_slot_loaded) &&
    boolTuple4Equal(a.loop_slot_playing, b.loop_slot_playing) &&
    boolTuple4Equal(a.loop_slot_queued, b.loop_slot_queued) &&
    phaseTuple4UiEqual(a.loop_slot_phase, b.loop_slot_phase) &&
    a.resample_slot === b.resample_slot &&
    a.resample_recording === b.resample_recording &&
    Math.round(a.resample_progress * 60) === Math.round(b.resample_progress * 60) &&
    a.song_mode === b.song_mode &&
    a.song_bar === b.song_bar &&
    a.song_beat === b.song_beat &&
    Math.round(a.song_playhead_bars * 48) === Math.round(b.song_playhead_bars * 48) &&
    a.song_capture_armed === b.song_capture_armed &&
    a.song_capture_recording === b.song_capture_recording &&
    Math.round(a.song_capture_progress * 60) === Math.round(b.song_capture_progress * 60) &&
    a.song_last_captured_buffer_id === b.song_last_captured_buffer_id &&
    a.song_last_captured_clip_id === b.song_last_captured_clip_id
  );
}

function clampMasterDjParams(params: MasterDjParams): MasterDjParams {
  return {
    ...params,
    iso_low: clamp(finiteOr(params.iso_low, 1), 0, 2),
    iso_mid: clamp(finiteOr(params.iso_mid, 1), 0, 2),
    iso_high: clamp(finiteOr(params.iso_high, 1), 0, 2),
    kill_low: Boolean(params.kill_low),
    kill_mid: Boolean(params.kill_mid),
    kill_high: Boolean(params.kill_high),
    filter: clamp(finiteOr(params.filter, 0), -1, 1),
    filter_resonance: clamp(finiteOr(params.filter_resonance, 0.25), 0, 1),
    punch_in_x: clamp(finiteOr(params.punch_in_x, 0.5), 0, 1),
    punch_in_y: clamp(finiteOr(params.punch_in_y, 0.5), 0, 1),
    punch_in_hold: Boolean(params.punch_in_hold),
  };
}

function clampFxSeqStep(step: FxSeqStep): FxSeqStep {
  return {
    ...defaultFxSeqStep(),
    ...step,
    x: clamp(finiteOr(step.x, 0.5), 0, 1),
    y: clamp(finiteOr(step.y, 0.5), 0, 1),
  };
}

function clampChordSynthParams(params: ChordSynthParams): ChordSynthParams {
  const base = defaultChordSynthParams();
  return {
    chord_type: params.chord_type ?? base.chord_type,
    shape: clamp(finiteOr(params.shape, base.shape), 0, 1),
    cutoff: clamp(finiteOr(params.cutoff, base.cutoff), 0, 1),
    resonance: clamp(finiteOr(params.resonance, base.resonance), 0, 1),
    decay: clamp(finiteOr(params.decay, base.decay), 0, 1),
    sidechain: clamp(finiteOr(params.sidechain, base.sidechain), 0, 1),
    level: clamp(finiteOr(params.level, base.level), 0, 1.5),
    delay_send: clamp(finiteOr(params.delay_send, base.delay_send), 0, 1),
    reverb_send: clamp(finiteOr(params.reverb_send, base.reverb_send), 0, 1),
    muted: Boolean(params.muted),
  };
}

function clampLeadSynthParams(params: LeadSynthParams): LeadSynthParams {
  const base = defaultLeadSynthParams();
  return {
    engine: params.engine ?? base.engine,
    timbre: clamp(finiteOr(params.timbre, base.timbre), 0, 1),
    cutoff: clamp(finiteOr(params.cutoff, base.cutoff), 0, 1),
    decay: clamp(finiteOr(params.decay, base.decay), 0, 1),
    drive: clamp(finiteOr(params.drive, base.drive), 0, 1),
    sidechain: clamp(finiteOr(params.sidechain, base.sidechain), 0, 1),
    level: clamp(finiteOr(params.level, base.level), 0, 1.5),
    delay_send: clamp(finiteOr(params.delay_send, base.delay_send), 0, 1),
    reverb_send: clamp(finiteOr(params.reverb_send, base.reverb_send), 0, 1),
    muted: Boolean(params.muted),
  };
}

function clampSynthNoteStep(step: SynthNoteStep): SynthNoteStep {
  const base = defaultSynthNoteStep();
  return {
    active: Boolean(step.active),
    note: clamp(Math.round(finiteOr(step.note, base.note)), 24, 96),
    velocity: clamp(finiteOr(step.velocity, base.velocity), 0, 1),
    accent: Boolean(step.accent),
  };
}

function clampPerformanceScene(scene: PerformanceScene): PerformanceScene {
  return {
    bass_cutoff: clamp(finiteOr(scene.bass_cutoff, 0), -1, 1),
    bass_resonance: clamp(finiteOr(scene.bass_resonance, 0), -1, 1),
    bass_env_mod: clamp(finiteOr(scene.bass_env_mod, 0), -1, 1),
    bass_decay: clamp(finiteOr(scene.bass_decay, 0), -1, 1),
    drum_decay: clamp(finiteOr(scene.drum_decay, 0), -1, 1),
    drum_tune: clamp(finiteOr(scene.drum_tune, 0), -1, 1),
    delay_send: clamp(finiteOr(scene.delay_send, 0), -1, 1),
    reverb_send: clamp(finiteOr(scene.reverb_send, 0), -1, 1),
    overdrive_drive: clamp(finiteOr(scene.overdrive_drive, 0), -1, 1),
    dj_filter: clamp(finiteOr(scene.dj_filter, 0), -1, 1),
    iso_low: clamp(finiteOr(scene.iso_low, 0), -1, 1),
    iso_mid: clamp(finiteOr(scene.iso_mid, 0), -1, 1),
    iso_high: clamp(finiteOr(scene.iso_high, 0), -1, 1),
  };
}

function clampControlAllParams(params: ControlAllParams): ControlAllParams {
  return {
    decay: clamp(finiteOr(params.decay, 0), -1, 1),
    tune: clamp(finiteOr(params.tune, 0), -1, 1),
    filter: clamp(finiteOr(params.filter, 0), -1, 1),
    drive: clamp(finiteOr(params.drive, 0), -1, 1),
    send: clamp(finiteOr(params.send, 0), -1, 1),
    safe_kick: Boolean(params.safe_kick),
  };
}

function clampLooperBars(bars: number): 1 | 2 {
  return Math.round(finiteOr(bars, 1)) >= 2 ? 2 : 1;
}

function clampTransitionLooperParams(params: TransitionLooperParams): TransitionLooperParams {
  return {
    frozen: Boolean(params.frozen),
    bars: clampLooperBars(params.bars),
    mix: clamp(finiteOr(params.mix, 1), 0, 1),
    filter: clamp(finiteOr(params.filter, 0), -1, 1),
  };
}

function applyOptimistic(bank: PatternBank, cmd: EngineCommand): PatternBank {
  const nextPatterns = bank.patterns.slice();
  const active = bank.active_pattern;
  const cur = nextPatterns[active];
  if (!cur) return bank;

  switch (cmd.type) {
    case "select_pattern":
      return { ...bank, active_pattern: Math.max(0, Math.min(63, cmd.index)) };
    case "load_pattern":
      nextPatterns[cmd.index] = structuredClone(cmd.pattern);
      return { ...bank, patterns: nextPatterns };
    case "set_bpm":
      nextPatterns[active] = { ...cur, bpm: quantizeBpm(cmd.bpm) };
      return { ...bank, patterns: nextPatterns };
    case "set_shuffle":
      nextPatterns[active] = { ...cur, shuffle: Math.max(-0.5, Math.min(0.5, cmd.shuffle)) };
      return { ...bank, patterns: nextPatterns };
    case "set_last_step": {
      const nextLast = Math.max(1, Math.min(32, cmd.last_step));
      nextPatterns[active] = maybeAutocopySecondPage(
        { ...cur, last_step: nextLast },
        cur.last_step,
        nextLast,
        false
      );
      return { ...bank, patterns: nextPatterns };
    }
    case "set_bass_last_step": {
      const nextLast = Math.max(1, Math.min(32, cmd.last_step));
      nextPatterns[active] = maybeAutocopySecondPage(
        { ...cur, bass_last_step: nextLast },
        cur.bass_last_step,
        nextLast,
        true
      );
      return { ...bank, patterns: nextPatterns };
    }
    case "set_bass_transpose":
      nextPatterns[active] = {
        ...cur,
        bass_transpose: Math.max(-12, Math.min(12, Math.round(cmd.semitones))),
      };
      return { ...bank, patterns: nextPatterns };
    case "set_rhythm_scale":
      nextPatterns[active] = { ...cur, rhythm_scale: cmd.scale };
      return { ...bank, patterns: nextPatterns };
    case "set_bass_triplet":
      nextPatterns[active] = { ...cur, bass_triplet: cmd.enabled };
      return { ...bank, patterns: nextPatterns };
    case "set_pattern_sync":
      nextPatterns[active] = { ...cur, pattern_sync: cmd.mode };
      return { ...bank, patterns: nextPatterns };
    case "shift_pattern":
      nextPatterns[active] = shiftPatternScope(cur, cmd.scope, cmd.steps);
      return { ...bank, patterns: nextPatterns };
    case "shift_track_steps":
      nextPatterns[active] = shiftTrackSteps(cur, cmd.track ?? "BASS", cmd.steps);
      return { ...bank, patterns: nextPatterns };
    case "copy_pattern":
      if (cmd.dest >= 0 && cmd.dest < nextPatterns.length) {
        nextPatterns[cmd.dest] = clonePatternScope(cur, nextPatterns[cmd.dest], cmd.scope);
      }
      return { ...bank, patterns: nextPatterns };
    case "set_fill_pattern":
      nextPatterns[active] = { ...cur, fill_pattern: cmd.pattern_index };
      return { ...bank, patterns: nextPatterns };
    case "set_pattern_chain":
      return { ...bank, chain: [...cmd.chain] };
    case "set_master_probability":
      nextPatterns[active] = {
        ...cur,
        fx: { ...cur.fx, master_probability: Math.max(0, Math.min(100, cmd.probability)) },
      };
      return { ...bank, patterns: nextPatterns };
    case "set_motion_enabled":
      nextPatterns[active] = { ...cur, motion_enabled: cmd.enabled };
      return { ...bank, patterns: nextPatterns };
    case "set_motion_step": {
      const nextMotion = cur.motion_steps.map((m, i) =>
        i === cmd.step ? { ...m, [cmd.param]: cmd.value } : m
      );
      nextPatterns[active] = { ...cur, motion_steps: nextMotion };
      return { ...bank, patterns: nextPatterns };
    }
    case "clear_motion":
      nextPatterns[active] = {
        ...cur,
        motion_steps: Array.from({ length: 32 }, () => ({})),
      };
      return { ...bank, patterns: nextPatterns };
    case "set_drum_step": {
      const idx = trackIndex(cmd.track);
      const nextDrumSteps = cur.drum_steps.map((row, r) =>
        r === idx ? row.map((s, si) => (si === cmd.step ? { ...cmd.value } : s)) : row
      );
      nextPatterns[active] = { ...cur, drum_steps: nextDrumSteps };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_rhythm_accent_step": {
      if (cmd.step < 0 || cmd.step >= 32) return bank;
      const nextAccents = Array.from({ length: 32 }, (_, i) =>
        i === cmd.step ? cmd.accent : Boolean(cur.rhythm_accent_steps?.[i])
      );
      nextPatterns[active] = { ...cur, rhythm_accent_steps: nextAccents };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_bass_step": {
      const nextBassSteps = cur.bass_steps.map((s, si) => (si === cmd.step ? { ...cmd.value } : s));
      nextPatterns[active] = { ...cur, bass_steps: nextBassSteps };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_drum_voice": {
      const idx = trackIndex(cmd.track);
      const nextVoices = cur.kit.voices.map((v, vi) => (vi === idx ? { ...cmd.params } : v));
      nextPatterns[active] = { ...cur, kit: { ...cur.kit, voices: nextVoices } };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_drum_voice_drift": {
      const idx = trackIndex(cmd.track);
      const drift = clamp(finiteOr(cmd.drift, 0), 0, 1);
      const nextVoices = cur.kit.voices.map((v, vi) => (vi === idx ? { ...v, drift } : v));
      nextPatterns[active] = { ...cur, kit: { ...cur.kit, voices: nextVoices } };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_kit_morph": {
      const kit_morph = clamp(finiteOr(cmd.morph, 0), 0, 1);
      nextPatterns[active] = { ...cur, kit: { ...cur.kit, kit_morph } };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_kit_params":
      nextPatterns[active] = { ...cur, kit: { ...cmd.params } };
      return { ...bank, patterns: nextPatterns };
    case "set_bass_params":
      nextPatterns[active] = { ...cur, bass: { ...cmd.params } };
      return { ...bank, patterns: nextPatterns };
    case "set_fx_params":
      nextPatterns[active] = { ...cur, fx: { ...cmd.params } };
      return { ...bank, patterns: nextPatterns };
    case "set_fx_seq_enabled":
      nextPatterns[active] = { ...cur, fx_seq_enabled: Boolean(cmd.enabled) };
      return { ...bank, patterns: nextPatterns };
    case "set_fx_seq_step": {
      if (cmd.step < 0 || cmd.step >= 32) return bank;
      const baseFx = cur.fx_steps?.length === 32 ? cur.fx_steps : defaultFxSteps();
      const nextFx = baseFx.map((st, si) => (si === cmd.step ? clampFxSeqStep(cmd.value) : st));
      nextPatterns[active] = { ...cur, fx_steps: nextFx };
      return { ...bank, patterns: nextPatterns };
    }
    case "clear_fx_seq":
      nextPatterns[active] = { ...cur, fx_steps: defaultFxSteps() };
      return { ...bank, patterns: nextPatterns };
    case "set_chord_synth_params":
      nextPatterns[active] = { ...cur, chord_synth: clampChordSynthParams(cmd.params) };
      return { ...bank, patterns: nextPatterns };
    case "set_chord_step": {
      if (cmd.step < 0 || cmd.step >= 32) return bank;
      const baseSteps = cur.chord_steps?.length === 32 ? cur.chord_steps : defaultSynthSteps();
      const nextSteps = baseSteps.map((st, si) =>
        si === cmd.step ? clampSynthNoteStep(cmd.value) : st
      );
      nextPatterns[active] = { ...cur, chord_steps: nextSteps };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_lead_synth_params":
      nextPatterns[active] = { ...cur, lead_synth: clampLeadSynthParams(cmd.params) };
      return { ...bank, patterns: nextPatterns };
    case "set_lead_step": {
      if (cmd.step < 0 || cmd.step >= 32) return bank;
      const baseSteps = cur.lead_steps?.length === 32 ? cur.lead_steps : defaultSynthSteps();
      const nextSteps = baseSteps.map((st, si) =>
        si === cmd.step ? clampSynthNoteStep(cmd.value) : st
      );
      nextPatterns[active] = { ...cur, lead_steps: nextSteps };
      return { ...bank, patterns: nextPatterns };
    }
    case "clear_modern_synths":
      nextPatterns[active] = {
        ...cur,
        chord_steps: defaultSynthSteps(),
        lead_steps: defaultSynthSteps(),
      };
      return { ...bank, patterns: nextPatterns };
    default:
      return bank;
  }
}

export function useT8Engine() {
  const [bank, setBank] = useState<PatternBank>(() => createFallbackBank());
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(DEFAULT_TELEMETRY);
  const [masterDj, setMasterDj] = useState<MasterDjParams>(() => ({ ...DEFAULT_MASTER_DJ_PARAMS }));
  const [sceneA, setSceneAState] = useState<PerformanceScene>(() => ({
    ...DEFAULT_PERFORMANCE_SCENE,
  }));
  const [sceneB, setSceneBState] = useState<PerformanceScene>(() => ({
    ...DEFAULT_PERFORMANCE_SCENE,
  }));
  const [crossfader, setCrossfaderState] = useState<number>(0);
  const [controlAll, setControlAllState] = useState<ControlAllParams>(() => ({
    ...DEFAULT_CONTROL_ALL_PARAMS,
  }));
  const [looper, setLooperState] = useState<TransitionLooperParams>(() => ({
    ...DEFAULT_TRANSITION_LOOPER_PARAMS,
  }));
  const [scaleLock, setScaleLockState] = useState<ScaleLockParams>(() => ({
    ...DEFAULT_SCALE_LOCK_PARAMS,
  }));
  const [loopSlots, setLoopSlotsState] = useState<LoopSlotParams[]>(() =>
    createDefaultLoopSlots()
  );
  const [loopSlotLabels, setLoopSlotLabelsState] = useState<(string | null)[]>(() =>
    createDefaultLoopSlotLabels()
  );
  const [loopSlotWaveforms, setLoopSlotWaveformsState] = useState<number[][]>(() =>
    createDefaultLoopSlotWaveforms()
  );
  const [statusMessage, setStatusMessage] = useState<string>(
    isTauriRuntime() ? "Rust DSP Audio Ready" : "Web WASM DSP — Click PLAY or any pad to start audio"
  );
  const [sampleRate, setSampleRate] = useState<number>(48000);
  const [audioDevices, setAudioDevices] = useState<string[]>([]);
  const [activeAudioDevice, setActiveAudioDevice] = useState<string>("");
  const [stepLoopLen, setStepLoopLen] = useState<number>(0);
  const [loaded, setLoaded] = useState<boolean>(false);

  const webBridgeRef = useRef<WebT8AudioBridge | null>(null);
  const bankRef = useRef(bank);
  bankRef.current = bank;
  const telemetryRef = useRef<TelemetrySnapshot>(telemetry);
  telemetryRef.current = telemetry;
  const masterDjRef = useRef<MasterDjParams>(masterDj);
  masterDjRef.current = masterDj;
  const sceneARef = useRef<PerformanceScene>(sceneA);
  sceneARef.current = sceneA;
  const sceneBRef = useRef<PerformanceScene>(sceneB);
  sceneBRef.current = sceneB;
  const crossfaderRef = useRef<number>(crossfader);
  crossfaderRef.current = crossfader;
  const controlAllRef = useRef<ControlAllParams>(controlAll);
  controlAllRef.current = controlAll;
  const looperRef = useRef<TransitionLooperParams>(looper);
  looperRef.current = looper;
  const scaleLockRef = useRef<ScaleLockParams>(scaleLock);
  scaleLockRef.current = scaleLock;
  const loopSlotsRef = useRef<LoopSlotParams[]>(loopSlots);
  loopSlotsRef.current = loopSlots;
  const loopSlotLabelsRef = useRef<(string | null)[]>(loopSlotLabels);
  loopSlotLabelsRef.current = loopSlotLabels;
  const loopSlotWaveformsRef = useRef<number[][]>(loopSlotWaveforms);
  loopSlotWaveformsRef.current = loopSlotWaveforms;
  const sampleRateRef = useRef<number>(sampleRate);
  sampleRateRef.current = sampleRate;
  const prevSnapbackArmedRef = useRef<boolean>(false);
  const snapbackArmedBarRef = useRef<number | null>(null);
  const snapbackCancelPendingRef = useRef<boolean>(false);
  const prevResampleRecordingRef = useRef<boolean>(false);
  const lastResampleSlotRef = useRef<number | null>(null);
  const lastResampleBarsRef = useRef<number>(1);
  const resampleCancelPendingRef = useRef<boolean>(false);
  const sendCommandRef = useRef<(cmd: EngineCommand) => void>(() => {});
  const committedBankRef = useRef<PatternBank>(createFallbackBank());

  const fetchSlotWaveform = useCallback(async (slot: number) => {
    const idx = clampSlotIndex(slot);
    if (isTauriRuntime()) return;
    const bridge = webBridgeRef.current;
    if (!bridge) return;
    const peaks = await bridge.getSlotWaveform(idx, 64);
    if (peaks.length > 0) {
      const nextWaveforms = loopSlotWaveformsRef.current.slice();
      nextWaveforms[idx] = peaks;
      loopSlotWaveformsRef.current = nextWaveforms;
      setLoopSlotWaveformsState(nextWaveforms);
    }
  }, []);

  const resetPerformanceState = useCallback(() => {
    const neutralScene = { ...DEFAULT_PERFORMANCE_SCENE };
    const neutralMaster = { ...DEFAULT_MASTER_DJ_PARAMS };
    const nextControlAll: ControlAllParams = {
      ...DEFAULT_CONTROL_ALL_PARAMS,
      safe_kick: controlAllRef.current.safe_kick,
    };
    const nextLooper: TransitionLooperParams = {
      ...looperRef.current,
      frozen: false,
    };

    sceneARef.current = neutralScene;
    sceneBRef.current = { ...DEFAULT_PERFORMANCE_SCENE };
    crossfaderRef.current = 0;
    controlAllRef.current = nextControlAll;
    masterDjRef.current = neutralMaster;
    looperRef.current = nextLooper;

    setSceneAState(neutralScene);
    setSceneBState({ ...DEFAULT_PERFORMANCE_SCENE });
    setCrossfaderState(0);
    setControlAllState(nextControlAll);
    setMasterDj(neutralMaster);
    setLooperState(nextLooper);
  }, []);

  const applyTelemetrySnapshot = useCallback(
    (raw: Partial<TelemetrySnapshot> | null | undefined) => {
      const normalized = normalizeTelemetry(raw);
      const wasArmed = prevSnapbackArmedRef.current;
      const armedBar = snapbackArmedBarRef.current;
      prevSnapbackArmedRef.current = normalized.snapback_armed;

      const wrappedAfterArm =
        !normalized.snapback_armed &&
        armedBar !== null &&
        normalized.bar_count > armedBar;

      if ((wasArmed && !normalized.snapback_armed) || wrappedAfterArm) {
        snapbackArmedBarRef.current = null;
        if (snapbackCancelPendingRef.current) {
          snapbackCancelPendingRef.current = false;
        } else {
          resetPerformanceState();
        }
      }

      const wasResampleRecording = prevResampleRecordingRef.current;
      prevResampleRecordingRef.current = normalized.resample_recording;
      if (normalized.resample_slot !== null) {
        lastResampleSlotRef.current = normalized.resample_slot;
      }
      if (wasResampleRecording && !normalized.resample_recording) {
        const finishedSlot = lastResampleSlotRef.current;
        const bars = lastResampleBarsRef.current;
        lastResampleSlotRef.current = null;
        if (resampleCancelPendingRef.current) {
          resampleCancelPendingRef.current = false;
        } else if (finishedSlot !== null) {
          const idx = clampSlotIndex(finishedSlot);
          const nextLabels = loopSlotLabelsRef.current.slice();
          nextLabels[idx] = `Resample ${bars}B`;
          loopSlotLabelsRef.current = nextLabels;
          setLoopSlotLabelsState(nextLabels);

          const resampledParams: LoopSlotParams = {
            ...DEFAULT_LOOP_SLOT_PARAMS,
            level: 0.85,
            sidechain: 0.35,
            one_shot: false,
            quantized_launch: true,
          };
          const nextSlots = loopSlotsRef.current.slice();
          nextSlots[idx] = resampledParams;
          loopSlotsRef.current = nextSlots;
          setLoopSlotsState(nextSlots);
          sendCommandRef.current({
            type: "set_loop_slot_params",
            slot: idx,
            params: resampledParams,
          });
          void fetchSlotWaveform(idx);
          setStatusMessage(`Slot ${idx + 1}: captured Resample ${bars}B`);
        }
      }

      telemetryRef.current = normalized;
      setTelemetry((prev) => (telemetryUiEqual(prev, normalized) ? prev : normalized));
      if (normalized.active_pattern !== bankRef.current.active_pattern) {
        setBank((prev) => ({ ...prev, active_pattern: normalized.active_pattern }));
      }
    },
    [fetchSlotWaveform, resetPerformanceState]
  );

  // Initialize Desktop Tauri or Browser WebAssembly AudioWorklet bridge
  useEffect(() => {
    let active = true;
    if (isTauriRuntime()) {
      Promise.all([
        invoke<PatternBank>("get_bank"),
        invoke<number>("get_sample_rate"),
        invoke<TelemetrySnapshot>("get_telemetry"),
        invoke<string[]>("list_audio_output_devices").catch(() => [] as string[]),
        invoke<string>("get_audio_output_device").catch(() => ""),
      ])
        .then(([b, sr, t, devices, activeDev]) => {
          if (!active) return;
          const normalized = normalizeBank(b);
          setBank(normalized);
          committedBankRef.current = structuredClone(normalized);
          setSampleRate(sr);
          setAudioDevices(devices);
          setActiveAudioDevice(activeDev);
          applyTelemetrySnapshot(t);
          setLoaded(true);
        })
        .catch((err) => {
          if (!active) return;
          setStatusMessage(`Audio init warning: ${String(err)}`);
          setLoaded(true);
        });
    } else {
      const bridge = new WebT8AudioBridge({
        onTelemetry: (snap) => {
          if (!active) return;
          applyTelemetrySnapshot(snap);
        },
        onStatus: (msg) => {
          if (!active) return;
          setStatusMessage(msg);
          if (bridge.sampleRate) setSampleRate(bridge.sampleRate);
        },
      });
      webBridgeRef.current = bridge;
      const stored = bridge.loadStoredBank();
      if (stored) {
        setBank(stored);
        committedBankRef.current = structuredClone(stored);
      } else {
        committedBankRef.current = structuredClone(bankRef.current);
      }
      setLoaded(true);

      const unlockAudio = () => {
        if (bridge.isReadyAndRunning()) return;
        bridge.unlockFromGesture();
        void bridge.ensureStarted(bankRef.current).catch(() => {});
      };
      window.addEventListener("pointerdown", unlockAudio, { capture: true, passive: true });
      window.addEventListener("keydown", unlockAudio, { capture: true });

      return () => {
        active = false;
        window.removeEventListener("pointerdown", unlockAudio, true);
        window.removeEventListener("keydown", unlockAudio, true);
        bridge.dispose();
        webBridgeRef.current = null;
      };
    }

    return () => {
      active = false;
    };
  }, [applyTelemetrySnapshot]);

  // Poll Tauri lock-free telemetry at ~30 Hz (Web AudioWorklet pushes telemetry directly)
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const id = window.setInterval(() => {
      invoke<TelemetrySnapshot>("get_telemetry")
        .then((snap) => {
          applyTelemetrySnapshot(snap);
        })
        .catch(() => {});
    }, 33);
    return () => window.clearInterval(id);
  }, [applyTelemetrySnapshot]);

  const sendCommand = useCallback((cmd: EngineCommand) => {
    if (cmd.type === "commit_bank") {
      committedBankRef.current = structuredClone(bankRef.current);
    } else if (cmd.type === "reload_pattern") {
      setBank((prev) => {
        const saved = committedBankRef.current.patterns[prev.active_pattern];
        if (!saved) return prev;
        const nextPatterns = prev.patterns.slice();
        nextPatterns[prev.active_pattern] = clonePatternScope(
          saved,
          prev.patterns[prev.active_pattern],
          cmd.scope
        );
        return { ...prev, patterns: nextPatterns };
      });
    } else {
      setBank((prev) => applyOptimistic(prev, cmd));
    }

    if (cmd.type === "set_playing") {
      setTelemetry((prev) => ({
        ...prev,
        playing: cmd.playing,
        current_step: cmd.playing ? prev.current_step : 0,
        bass_step: cmd.playing ? prev.bass_step : 0,
      }));
    } else if (cmd.type === "set_master_dj_params") {
      const next = clampMasterDjParams(cmd.params);
      masterDjRef.current = next;
      setMasterDj(next);
    } else if (cmd.type === "set_punch_in_fx") {
      const next = { ...masterDjRef.current, punch_in: cmd.fx };
      masterDjRef.current = next;
      setMasterDj(next);
    } else if (cmd.type === "set_punch_in_xy") {
      const next = {
        ...masterDjRef.current,
        punch_in_x: clamp(finiteOr(cmd.x, 0.5), 0, 1),
        punch_in_y: clamp(finiteOr(cmd.y, 0.5), 0, 1),
      };
      masterDjRef.current = next;
      setMasterDj(next);
    } else if (cmd.type === "set_punch_in_hold") {
      const next = {
        ...masterDjRef.current,
        punch_in_hold: Boolean(cmd.hold),
      };
      masterDjRef.current = next;
      setMasterDj(next);
    } else if (cmd.type === "reset_master_dj") {
      const next = { ...DEFAULT_MASTER_DJ_PARAMS };
      masterDjRef.current = next;
      setMasterDj(next);
    }

    if (isTauriRuntime()) {
      invoke("send_command", { cmd }).catch((err) => {
        setStatusMessage(`Engine error: ${String(err)}`);
      });
    } else {
      webBridgeRef.current?.sendCommand(cmd, bankRef.current);
    }
  }, []);
  sendCommandRef.current = sendCommand;

  const togglePlay = useCallback(() => {
    sendCommand({ type: "set_playing", playing: !telemetry.playing });
  }, [sendCommand, telemetry.playing]);

  const setStepLoop = useCallback(
    (length: number, customStart?: number) => {
      setStepLoopLen(length);
      if (length <= 0) {
        sendCommand({ type: "set_step_loop", start: null, length: 4 });
      } else {
        const start = customStart ?? telemetry.current_step;
        sendCommand({ type: "set_step_loop", start, length });
      }
    },
    [sendCommand, telemetry.current_step]
  );

  const saveBankToDisk = useCallback(async () => {
    if (!isTauriRuntime()) {
      webBridgeRef.current?.saveStoredBank(bankRef.current);
      committedBankRef.current = structuredClone(bankRef.current);
      webBridgeRef.current?.sendCommand({ type: "commit_bank" }, bankRef.current);
      setStatusMessage("Saved 64-pattern bank in browser storage");
      return;
    }
    try {
      const savedPath = await invoke<string>("save_bank");
      committedBankRef.current = structuredClone(bankRef.current);
      invoke("send_command", { cmd: { type: "commit_bank" } }).catch(() => {});
      setStatusMessage(`Bank saved: ${savedPath}`);
    } catch (err) {
      setStatusMessage(`Save failed: ${String(err)}`);
    }
  }, []);

  const applyBank = useCallback((nextBank: PatternBank, status?: string) => {
    const next = normalizeBank(structuredClone(nextBank));
    bankRef.current = next;
    committedBankRef.current = structuredClone(next);
    setBank(next);
    setTelemetry((prev) => ({
      ...prev,
      active_pattern: next.active_pattern,
      bpm: next.patterns[next.active_pattern]?.bpm ?? prev.bpm,
    }));

    if (isTauriRuntime()) {
      next.patterns.forEach((pattern, index) => {
        invoke("send_command", { cmd: { type: "load_pattern", index, pattern } }).catch((err) => {
          setStatusMessage(`Engine error: ${String(err)}`);
        });
      });
      invoke("send_command", { cmd: { type: "set_pattern_chain", chain: next.chain } }).catch(() => {});
      invoke("send_command", { cmd: { type: "select_pattern", index: next.active_pattern } }).catch(
        () => {}
      );
      invoke("send_command", { cmd: { type: "commit_bank" } }).catch(() => {});
    } else {
      webBridgeRef.current?.loadBank(next);
      webBridgeRef.current?.saveStoredBank(next);
    }

    if (status) setStatusMessage(status);
  }, []);

  const resetFactory = useCallback(async () => {
    if (!isTauriRuntime()) {
      applyBank(createFallbackBank(), "Factory 64-pattern bank restored");
      return;
    }
    try {
      const fresh = await invoke<PatternBank>("reset_factory_bank");
      applyBank(fresh, "Factory 64-pattern bank restored");
    } catch (err) {
      setStatusMessage(`Reset failed: ${String(err)}`);
    }
  }, [applyBank]);

  const exportWav = useCallback(async (bars: number) => {
    const activePat = bankRef.current.patterns[bankRef.current.active_pattern];
    const safeName = (activePat?.name || "syntec-t8").toLowerCase().replace(/[^a-z0-9-_]+/g, "-");
    const defaultFile = `${safeName}-${bars}bars.wav`;

    if (!isTauriRuntime()) {
      try {
        setStatusMessage("Rendering WAV in Rust WebAssembly...");
        const msg = await webBridgeRef.current?.exportWav(bars, defaultFile, bankRef.current);
        if (msg) setStatusMessage(msg);
      } catch (err) {
        setStatusMessage(`Export failed: ${String(err)}`);
      }
      return;
    }
    try {
      const chosenPath = await save({
        defaultPath: defaultFile,
        filters: [{ name: "WAV Audio", extensions: ["wav"] }],
      });
      if (!chosenPath) return;
      setStatusMessage("Rendering WAV...");
      const result = await invoke<string>("export_wav", { path: chosenPath, bars });
      setStatusMessage(result);
    } catch (err) {
      setStatusMessage(`Export failed: ${String(err)}`);
    }
  }, []);

  const loadMixInFile = useCallback(async () => {
    if (!isTauriRuntime()) {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "audio/*";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file || !webBridgeRef.current) return;
        try {
          setStatusMessage(`Decoding ${file.name}...`);
          const msg = await webBridgeRef.current.decodeMixInFile(file, bankRef.current);
          setStatusMessage(msg);
        } catch (err) {
          setStatusMessage(`MIX IN error: ${String(err)}`);
        }
      };
      input.click();
      return;
    }
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "WAV Audio", extensions: ["wav"] }],
      });
      if (!selected || typeof selected !== "string") return;
      setStatusMessage("Loading MIX IN audio...");
      const res = await invoke<string>("load_mix_in_wav", { path: selected });
      setStatusMessage(res);
    } catch (err) {
      setStatusMessage(`MIX IN error: ${String(err)}`);
    }
  }, []);

  const replacePattern = useCallback(
    (index: number, pattern: Pattern) => {
      sendCommand({ type: "load_pattern", index, pattern });
    },
    [sendCommand]
  );

  const updateMasterDj = useCallback(
    (patch: Partial<MasterDjParams>) => {
      const next = clampMasterDjParams({ ...masterDjRef.current, ...patch });
      masterDjRef.current = next;
      setMasterDj(next);
      sendCommand({ type: "set_master_dj_params", params: next });
    },
    [sendCommand]
  );

  const setPunchInFx = useCallback(
    (fx: PunchInFx) => {
      sendCommand({ type: "set_punch_in_fx", fx });
    },
    [sendCommand]
  );

  const setPunchInXy = useCallback(
    (x: number, y: number) => {
      sendCommand({
        type: "set_punch_in_xy",
        x: clamp(finiteOr(x, 0.5), 0, 1),
        y: clamp(finiteOr(y, 0.5), 0, 1),
      });
    },
    [sendCommand]
  );

  const setPunchInHold = useCallback(
    (hold: boolean) => {
      sendCommand({ type: "set_punch_in_hold", hold: Boolean(hold) });
    },
    [sendCommand]
  );

  const triggerReleaseFx = useCallback(
    (fx: ReleaseFx) => {
      sendCommand({ type: "trigger_release_fx", fx });
    },
    [sendCommand]
  );

  const resetMasterDj = useCallback(() => {
    const next = { ...DEFAULT_MASTER_DJ_PARAMS };
    masterDjRef.current = next;
    setMasterDj(next);
    sendCommand({ type: "reset_master_dj" });
  }, [sendCommand]);

  const setSceneA = useCallback(
    (scene: PerformanceScene) => {
      const next = clampPerformanceScene(scene);
      sceneARef.current = next;
      setSceneAState(next);
      sendCommand({ type: "set_scene_a", scene: next });
    },
    [sendCommand]
  );

  const setSceneB = useCallback(
    (scene: PerformanceScene) => {
      const next = clampPerformanceScene(scene);
      sceneBRef.current = next;
      setSceneBState(next);
      sendCommand({ type: "set_scene_b", scene: next });
    },
    [sendCommand]
  );

  const setCrossfader = useCallback(
    (position: number) => {
      const next = clamp(finiteOr(position, 0), 0, 1);
      crossfaderRef.current = next;
      setCrossfaderState(next);
      sendCommand({ type: "set_crossfader", position: next });
    },
    [sendCommand]
  );

  const updateControlAll = useCallback(
    (patch: Partial<ControlAllParams>) => {
      const next = clampControlAllParams({ ...controlAllRef.current, ...patch });
      controlAllRef.current = next;
      setControlAllState(next);
      sendCommand({ type: "set_control_all", params: next });
    },
    [sendCommand]
  );

  const armDropSnapback = useCallback(
    (quantizedToBar: boolean, releaseFx?: ReleaseFx) => {
      const fx = releaseFx ?? masterDjRef.current.release_fx;
      snapbackCancelPendingRef.current = false;
      if (quantizedToBar && telemetryRef.current.playing) {
        snapbackArmedBarRef.current = telemetryRef.current.bar_count;
      } else {
        snapbackArmedBarRef.current = null;
      }
      sendCommand({
        type: "arm_drop_snapback",
        quantized_to_bar: quantizedToBar,
        release_fx: fx,
      });
      if (!quantizedToBar || !telemetryRef.current.playing) {
        resetPerformanceState();
      }
    },
    [resetPerformanceState, sendCommand]
  );

  const cancelDropSnapback = useCallback(() => {
    if (prevSnapbackArmedRef.current || telemetryRef.current.snapback_armed) {
      snapbackCancelPendingRef.current = true;
    }
    snapbackArmedBarRef.current = null;
    sendCommand({ type: "cancel_drop_snapback" });
  }, [sendCommand]);

  const updateTransitionLooper = useCallback(
    (patch: Partial<TransitionLooperParams>) => {
      const next = clampTransitionLooperParams({ ...looperRef.current, ...patch });
      looperRef.current = next;
      setLooperState(next);
      sendCommand({ type: "set_transition_looper", params: next });
    },
    [sendCommand]
  );

  const toggleTransitionFreeze = useCallback(
    (bars?: number) => {
      const clampedBars = clampLooperBars(bars ?? looperRef.current.bars);
      const nextFrozen =
        looperRef.current.frozen && looperRef.current.bars !== clampedBars
          ? true
          : !looperRef.current.frozen;
      const next: TransitionLooperParams = {
        ...looperRef.current,
        bars: clampedBars,
        frozen: nextFrozen,
      };
      looperRef.current = next;
      setLooperState(next);
      sendCommand({ type: "toggle_transition_freeze", bars: clampedBars });
    },
    [sendCommand]
  );

  const updateScaleLock = useCallback(
    (patch: Partial<ScaleLockParams>) => {
      const next = clampScaleLockParams({ ...scaleLockRef.current, ...patch });
      scaleLockRef.current = next;
      setScaleLockState(next);
      sendCommand({ type: "set_scale_lock", params: next });
    },
    [sendCommand]
  );

  const loadBuiltinLoopSlot = useCallback(
    (slot: number, preset: BuiltinLoopPreset) => {
      const idx = clampSlotIndex(slot);
      const presetDefaults: Record<BuiltinLoopPreset, LoopSlotParams> = {
        warm_pad: {
          ...DEFAULT_LOOP_SLOT_PARAMS,
          level: 0.72,
          pan: 0.0,
          one_shot: false,
          sidechain: 0.6,
          muted: false,
          quantized_launch: true,
        },
        dub_chord: {
          ...DEFAULT_LOOP_SLOT_PARAMS,
          level: 0.8,
          pan: 0.0,
          one_shot: false,
          sidechain: 0.45,
          muted: false,
          quantized_launch: true,
        },
        vocal_chop: {
          ...DEFAULT_LOOP_SLOT_PARAMS,
          level: 0.78,
          pan: 0.0,
          one_shot: false,
          sidechain: 0.35,
          muted: false,
          quantized_launch: true,
        },
        club_riser: {
          ...DEFAULT_LOOP_SLOT_PARAMS,
          level: 0.75,
          pan: 0.0,
          one_shot: true,
          sidechain: 0.2,
          muted: false,
          quantized_launch: true,
        },
      };
      const nextSlots = loopSlotsRef.current.slice();
      nextSlots[idx] = { ...presetDefaults[preset] };
      loopSlotsRef.current = nextSlots;
      setLoopSlotsState(nextSlots);

      const nextLabels = loopSlotLabelsRef.current.slice();
      nextLabels[idx] = BUILTIN_LOOP_PRESET_LABELS[preset];
      loopSlotLabelsRef.current = nextLabels;
      setLoopSlotLabelsState(nextLabels);
      sendCommand({ type: "load_builtin_loop_slot", slot: idx, preset });
      void fetchSlotWaveform(idx);
      setStatusMessage(`Slot ${idx + 1}: loaded ${BUILTIN_LOOP_PRESET_LABELS[preset]}`);
    },
    [fetchSlotWaveform, sendCommand]
  );

  const loadLoopSlotSamples = useCallback(
    (
      slot: number,
      label: string,
      samplesL: Float32Array | number[],
      samplesR: Float32Array | number[],
      paramsPatch?: Partial<LoopSlotParams>
    ) => {
      const idx = clampSlotIndex(slot);
      const nextParams = paramsPatch
        ? clampLoopSlotParams({
            ...DEFAULT_LOOP_SLOT_PARAMS,
            ...loopSlotsRef.current[idx],
            ...paramsPatch,
          })
        : loopSlotsRef.current[idx];

      if (paramsPatch) {
        const nextSlots = loopSlotsRef.current.slice();
        nextSlots[idx] = nextParams;
        loopSlotsRef.current = nextSlots;
        setLoopSlotsState(nextSlots);
      }

      const nextLabels = loopSlotLabelsRef.current.slice();
      nextLabels[idx] = label;
      loopSlotLabelsRef.current = nextLabels;
      setLoopSlotLabelsState(nextLabels);

      const f32L = samplesL instanceof Float32Array ? samplesL : Float32Array.from(samplesL);
      const f32R = samplesR instanceof Float32Array ? samplesR : Float32Array.from(samplesR);
      const peaks = computeWaveformPeaks(f32L, f32R, 64);
      const nextWaveforms = loopSlotWaveformsRef.current.slice();
      nextWaveforms[idx] = peaks;
      loopSlotWaveformsRef.current = nextWaveforms;
      setLoopSlotWaveformsState(nextWaveforms);

      if (isTauriRuntime()) {
        sendCommand({
          type: "load_loop_slot",
          slot: idx,
          samples_l: Array.from(f32L),
          samples_r: Array.from(f32R),
          params: nextParams,
        });
      } else {
        webBridgeRef.current?.loadLoopSlotPcm(idx, f32L, f32R, nextParams, bankRef.current);
      }
      setStatusMessage(`Slot ${idx + 1}: loaded ${label}`);
    },
    [sendCommand]
  );

  const acquireMicAudioContext = useCallback((): AudioContext | null => {
    if (isTauriRuntime()) return null;
    return webBridgeRef.current?.prepareForMicCapture(bankRef.current) ?? null;
  }, []);

  const releaseMicAudioContext = useCallback(() => {
    if (isTauriRuntime()) return;
    webBridgeRef.current?.recoverAfterMicCapture();
  }, []);

  const loadLoopSlotFile = useCallback(
    async (slot: number, file: File) => {
      const idx = clampSlotIndex(slot);
      let ctx: AudioContext | null = null;
      try {
        setStatusMessage(`Slot ${idx + 1}: decoding ${file.name}...`);
        const arr = await file.arrayBuffer();
        const AudioCtx = getAudioContextCtor();
        ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arr);
        if (decoded.length === 0 || decoded.duration <= 0) {
          throw new Error("Audio file is empty");
        }

        const targetSr = sampleRateRef.current || decoded.sampleRate || 48000;
        const durationSec = Math.min(decoded.duration, MAX_LOOP_SLOT_SECONDS);
        const frameCount = Math.max(1, Math.floor(durationSec * targetSr));

        let stereoBuf: AudioBuffer;
        if (decoded.sampleRate === targetSr) {
          stereoBuf = decoded;
        } else {
          const offline = new OfflineAudioContext(2, frameCount, targetSr);
          const source = offline.createBufferSource();
          source.buffer = decoded;
          source.connect(offline.destination);
          source.start(0);
          stereoBuf = await offline.startRendering();
        }

        const maxSamples = Math.min(stereoBuf.length, frameCount);
        const ch0 = stereoBuf.getChannelData(0).subarray(0, maxSamples);
        const ch1 =
          stereoBuf.numberOfChannels > 1
            ? stereoBuf.getChannelData(1).subarray(0, maxSamples)
            : ch0;

        loadLoopSlotSamples(idx, file.name, ch0, ch1);
        setStatusMessage(
          `Slot ${idx + 1}: loaded ${file.name} (${(maxSamples / stereoBuf.sampleRate).toFixed(1)}s)`
        );
      } catch (err) {
        setStatusMessage(`Slot ${idx + 1} audio error: ${String(err)}`);
      } finally {
        if (ctx && ctx.state !== "closed") {
          void ctx.close().catch(() => {});
        }
      }
    },
    [loadLoopSlotSamples]
  );

  const updateLoopSlotParams = useCallback(
    (slot: number, patch: Partial<LoopSlotParams>) => {
      const idx = clampSlotIndex(slot);
      const nextParams = clampLoopSlotParams({ ...loopSlotsRef.current[idx], ...patch });
      const nextSlots = loopSlotsRef.current.slice();
      nextSlots[idx] = nextParams;
      loopSlotsRef.current = nextSlots;
      setLoopSlotsState(nextSlots);
      sendCommand({ type: "set_loop_slot_params", slot: idx, params: nextParams });
    },
    [sendCommand]
  );

  const triggerLoopSlot = useCallback(
    (slot: number) => {
      const idx = clampSlotIndex(slot);
      sendCommand({ type: "trigger_loop_slot", slot: idx });
    },
    [sendCommand]
  );

  const stopLoopSlot = useCallback(
    (slot: number, immediate = false) => {
      const idx = clampSlotIndex(slot);
      sendCommand({ type: "stop_loop_slot", slot: idx, immediate: Boolean(immediate) });
    },
    [sendCommand]
  );

  const clearLoopSlot = useCallback(
    (slot: number) => {
      const idx = clampSlotIndex(slot);
      const nextSlots = loopSlotsRef.current.slice();
      nextSlots[idx] = { ...DEFAULT_LOOP_SLOT_PARAMS };
      loopSlotsRef.current = nextSlots;
      setLoopSlotsState(nextSlots);

      const nextLabels = loopSlotLabelsRef.current.slice();
      nextLabels[idx] = null;
      loopSlotLabelsRef.current = nextLabels;
      setLoopSlotLabelsState(nextLabels);

      const nextWaveforms = loopSlotWaveformsRef.current.slice();
      nextWaveforms[idx] = [];
      loopSlotWaveformsRef.current = nextWaveforms;
      setLoopSlotWaveformsState(nextWaveforms);
      sendCommand({ type: "clear_loop_slot", slot: idx });
    },
    [sendCommand]
  );

  const triggerSlotPitchNote = useCallback(
    (slot: number, semitones: number) => {
      const idx = clampSlotIndex(slot);
      const clamped = clamp(finiteOr(semitones, 0), -24, 24);
      sendCommand({ type: "trigger_slot_pitch_note", slot: idx, semitones: clamped });
    },
    [sendCommand]
  );

  const releaseSlotPitchNote = useCallback(
    (slot: number) => {
      const idx = clampSlotIndex(slot);
      sendCommand({ type: "release_slot_pitch_note", slot: idx });
    },
    [sendCommand]
  );

  const armSlotResample = useCallback(
    (slot: number, bars: number) => {
      const idx = clampSlotIndex(slot);
      const clampedBars = clampLooperBars(bars);
      resampleCancelPendingRef.current = false;
      lastResampleSlotRef.current = idx;
      lastResampleBarsRef.current = clampedBars;
      sendCommand({ type: "arm_slot_resample", slot: idx, bars: clampedBars });
      setStatusMessage(`Slot ${idx + 1}: resampling ${clampedBars} bar${clampedBars > 1 ? "s" : ""}...`);
    },
    [sendCommand]
  );

  const cancelSlotResample = useCallback(() => {
    resampleCancelPendingRef.current = true;
    lastResampleSlotRef.current = null;
    sendCommand({ type: "cancel_slot_resample" });
    setStatusMessage("Resample cancelled");
  }, [sendCommand]);

  const setSongMode = useCallback(
    (enabled: boolean) => {
      sendCommand({ type: "set_song_mode", enabled: Boolean(enabled) });
    },
    [sendCommand]
  );

  const setSongArrangement = useCallback(
    (arrangement: SongArrangement) => {
      sendCommand({ type: "set_song_arrangement", arrangement });
    },
    [sendCommand]
  );

  const seekSongBar = useCallback(
    (bar: number) => {
      const clampedBar = Math.max(0, Math.floor(finiteOr(bar, 0)));
      sendCommand({ type: "seek_song_bar", bar: clampedBar });
    },
    [sendCommand]
  );

  const seekSongPosition = useCallback(
    (barPos: number) => {
      const clampedPos = Math.max(0, finiteOr(barPos, 0));
      sendCommand({ type: "seek_song_position", bar_pos: clampedPos });
    },
    [sendCommand]
  );

  const loadSongBufferPcm = useCallback(
    (bufferId: number, samplesL: Float32Array | number[], samplesR: Float32Array | number[]) => {
      const id = Math.max(0, Math.floor(finiteOr(bufferId, 0)));
      const f32L = samplesL instanceof Float32Array ? samplesL : Float32Array.from(samplesL);
      const f32R = samplesR instanceof Float32Array ? samplesR : Float32Array.from(samplesR);
      if (isTauriRuntime()) {
        sendCommand({
          type: "load_song_buffer",
          buffer_id: id,
          samples_l: Array.from(f32L),
          samples_r: Array.from(f32R),
        });
      } else {
        webBridgeRef.current?.loadSongBufferPcm(id, f32L, f32R, bankRef.current);
      }
    },
    [sendCommand]
  );

  const removeSongBuffer = useCallback(
    (bufferId: number) => {
      const id = Math.max(0, Math.floor(finiteOr(bufferId, 0)));
      sendCommand({ type: "remove_song_buffer", buffer_id: id });
    },
    [sendCommand]
  );

  const armSongCapture = useCallback(
    (params: ArmSongCaptureParams) => {
      const startBar = Math.max(0, finiteOr(params.start_bar, 0));
      const durationBars = clamp(finiteOr(params.duration_bars, params.bars ?? 4), 0, 16);
      const bars = durationBars === 0 ? 0 : clamp(Math.max(1, Math.round(durationBars)), 1, 16);
      sendCommand({
        type: "arm_song_capture",
        track_index: clamp(Math.floor(finiteOr(params.track_index, 0)), 0, MAX_SONG_AUDIO_TRACKS - 1),
        start_bar: startBar,
        bars,
        duration_bars: durationBars,
        source: params.source,
        buffer_id: Math.max(0, Math.floor(finiteOr(params.buffer_id, 0))),
        clip_id: Math.max(0, Math.floor(finiteOr(params.clip_id, 0))),
        label: params.label,
      });
    },
    [sendCommand]
  );

  const cancelSongCapture = useCallback(() => {
    sendCommand({ type: "cancel_song_capture" });
  }, [sendCommand]);

  const finishSongCaptureEarly = useCallback(() => {
    sendCommand({ type: "finish_song_capture_early" });
  }, [sendCommand]);

  const requestSongBufferWaveform = useCallback(
    async (bufferId: number, bins = 64): Promise<number[]> => {
      const id = Math.max(0, Math.floor(finiteOr(bufferId, 0)));
      const safeBins = clamp(Math.floor(finiteOr(bins, 64)), 8, 256);
      if (isTauriRuntime()) {
        return invoke<number[]>("get_song_buffer_waveform", { bufferId: id, bins: safeBins });
      }
      const bridge = webBridgeRef.current;
      if (!bridge) return [];
      return bridge.requestSongBufferWaveform(id, safeBins);
    },
    []
  );

  const requestSongBufferPcm = useCallback(
    async (bufferId: number): Promise<{ samplesL: Float32Array; samplesR: Float32Array }> => {
      const id = Math.max(0, Math.floor(finiteOr(bufferId, 0)));
      if (isTauriRuntime()) {
        const [l, r] = await invoke<[number[], number[]]>("get_song_buffer_pcm", { bufferId: id });
        return { samplesL: new Float32Array(l), samplesR: new Float32Array(r) };
      }
      if (!webBridgeRef.current) {
        return { samplesL: new Float32Array(0), samplesR: new Float32Array(0) };
      }
      return webBridgeRef.current.requestSongBufferPcm(id);
    },
    []
  );

  const exportSongWav = useCallback(async (fileName?: string): Promise<Uint8Array> => {
    let bytes: Uint8Array;
    if (isTauriRuntime()) {
      setStatusMessage("Rendering full Song WAV in Rust DSP...");
      const rawBytes = await invoke<number[]>("export_song_wav");
      bytes = new Uint8Array(rawBytes);
    } else {
      const bridge = webBridgeRef.current;
      if (!bridge) {
        throw new Error("Web audio bridge is not ready");
      }
      setStatusMessage("Rendering full Song WAV in Rust WebAssembly...");
      bytes = await bridge.exportSongWav(bankRef.current);
    }
    if (fileName) {
      const wavBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const blob = new Blob([wavBuffer as ArrayBuffer], { type: "audio/wav" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatusMessage(`Downloaded ${fileName}`);
    }
    return bytes;
  }, []);

  const selectAudioDevice = useCallback(async (name: string) => {
    if (!isTauriRuntime()) return;
    try {
      const active = await invoke<string>("set_audio_output_device", { deviceName: name });
      setActiveAudioDevice(active);
      const [sr, devices] = await Promise.all([
        invoke<number>("get_sample_rate").catch(() => sampleRateRef.current),
        invoke<string[]>("list_audio_output_devices").catch(() => [] as string[]),
      ]);
      setSampleRate(sr);
      if (devices.length > 0) {
        setAudioDevices(devices);
      }
      setStatusMessage(`Audio output: ${active}`);
    } catch (err) {
      setStatusMessage(`Audio device switch failed: ${String(err)}`);
    }
  }, []);

  const activePattern = bank.patterns[bank.active_pattern] ?? bank.patterns[0];

  return {
    bank,
    activePattern,
    telemetry,
    masterDj,
    sceneA,
    sceneB,
    crossfader,
    controlAll,
    looper,
    scaleLock,
    loopSlots,
    loopSlotLabels,
    loopSlotWaveforms,
    sampleRate,
    audioDevices,
    activeAudioDevice,
    selectAudioDevice,
    loaded,
    stepLoopLen,
    statusMessage,
    setStatusMessage,
    sendCommand,
    togglePlay,
    setStepLoop,
    saveBankToDisk,
    applyBank,
    resetFactory,
    exportWav,
    loadMixInFile,
    replacePattern,
    updateMasterDj,
    setPunchInFx,
    setPunchInXy,
    setPunchInHold,
    triggerReleaseFx,
    resetMasterDj,
    setSceneA,
    setSceneB,
    setCrossfader,
    updateControlAll,
    armDropSnapback,
    cancelDropSnapback,
    updateTransitionLooper,
    toggleTransitionFreeze,
    updateScaleLock,
    loadBuiltinLoopSlot,
    loadLoopSlotFile,
    loadLoopSlotSamples,
    updateLoopSlotParams,
    triggerLoopSlot,
    stopLoopSlot,
    clearLoopSlot,
    triggerSlotPitchNote,
    releaseSlotPitchNote,
    armSlotResample,
    cancelSlotResample,
    setSongMode,
    setSongArrangement,
    seekSongBar,
    seekSongPosition,
    loadSongBufferPcm,
    removeSongBuffer,
    armSongCapture,
    cancelSongCapture,
    finishSongCaptureEarly,
    requestSongBufferWaveform,
    requestSongBufferPcm,
    exportSongWav,
    acquireMicAudioContext,
    releaseMicAudioContext,
    isTauri: isTauriRuntime(),
  };
}
