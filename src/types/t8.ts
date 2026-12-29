export type DrumTrack = "BD" | "SD" | "TOM" | "HC" | "CH" | "OH";

export const DRUM_TRACKS: readonly DrumTrack[] = ["BD", "SD", "TOM", "HC", "CH", "OH"] as const;

export type SelectedTrack = DrumTrack | "BASS";

export type DrumVoiceModel =
  | "tr909"
  | "tr808"
  | "tr606"
  | "fm_punch"
  | "hard_rumble"
  | "melodic808"
  | "zap_sub";

export type TomMode = "tom1" | "tom2";

export type HcMode = "hand_clap" | "noise_tom" | "high_tom";

export interface DrumVoiceParams {
  level: number;
  tune: number;
  decay: number;
  tone: number;
  pan: number;
  delay_send: number;
  reverb_send: number;
  muted: boolean;
  model: DrumVoiceModel;
  gain: number;
  attack: number;
  snappy: number;
  color: number;
  tom_mode: TomMode;
  hc_mode: HcMode;
  overdrive_send: number;
  overdrive_on: boolean;
  drift?: number;
}

export interface KitParams {
  voices: DrumVoiceParams[];
  rhythm_accent: number;
  oh_tempo_sync: boolean;
  kit_morph?: number;
}

export type BassWaveform = "saw" | "square";

export interface BassParams {
  waveform: BassWaveform;
  level: number;
  pitch_offset: number;
  cutoff: number;
  resonance: number;
  decay: number;
  env_mod: number;
  accent_amount: number;
  overdrive: number;
  delay_send: number;
  reverb_send: number;
  muted: boolean;
  overdrive_on: boolean;
  overdrive_send: number;
}

export const DELAY_DIVISIONS = [
  "1_32",
  "16t",
  "32d",
  "1_16",
  "8t",
  "16d",
  "1_8",
  "4t",
  "8d",
  "1_4",
  "2t",
  "4d",
  "1_2",
  "1t",
  "2d",
  "1_1",
] as const;

export interface FxParams {
  master_volume: number;
  overdrive_drive: number;
  overdrive_tone: number;
  delay_level: number;
  delay_time_steps: number;
  delay_feedback: number;
  reverb_level: number;
  reverb_decay: number;
  sidechain_depth: number;
  sidechain_release: number;
  sidechain_source: DrumTrack;
  master_probability: number;
  mix_in_level: number;
  mix_in_sidechain: boolean;
  delay_sync: boolean;
  delay_division: number;
  delay_time_ms: number;
  delay_reverb_send: number;
  sidechain_time_ratio: number;
  sidechain_dg_drums: number[];
  sidechain_dg_bass: number;
  sidechain_dg_fx: number;
  sidechain_dg_mix_in: number;
}

export type MotionParam =
  | "cutoff"
  | "resonance"
  | "env_mod"
  | "bass_decay"
  | "bd_tune"
  | "bd_decay"
  | "sd_tune"
  | "sd_decay"
  | "delay_level"
  | "reverb_level";

export interface StepMotion {
  cutoff?: number | null;
  resonance?: number | null;
  env_mod?: number | null;
  bass_decay?: number | null;
  bd_tune?: number | null;
  bd_decay?: number | null;
  sd_tune?: number | null;
  sd_decay?: number | null;
  delay_level?: number | null;
  reverb_level?: number | null;
}

export type SubStepMode = "off" | "flam" | "double" | "triple" | "quad";

export type RhythmScale = "16" | "32" | "8-3" | "16-3";
export type PatternSync = "off" | "once" | "always";
export type PatternScope = "all" | "rhythm" | "bass";

export const RHYTHM_SCALES: readonly RhythmScale[] = ["16", "32", "8-3", "16-3"] as const;
export const PATTERN_SYNC_MODES: { id: PatternSync; label: string }[] = [
  { id: "off", label: "OFF" },
  { id: "once", label: "OnCE" },
  { id: "always", label: "ALWy" },
];

export interface DrumStep {
  active: boolean;
  velocity: number;
  accent: boolean;
  probability: number;
  sub_step: SubStepMode;
  sub_step_probability: number;
  lock_tune?: number | null;
  lock_decay?: number | null;
  lock_attack?: number | null;
  lock_drive?: number | null;
  lock_model?: DrumVoiceModel | null;
  lock_note?: number | null;
}

export interface BassStep {
  active: boolean;
  note: number;
  accent: boolean;
  slide: boolean;
  probability: number;
  gate: number;
  tie: boolean;
}

export interface FxSeqStep {
  punch_in: PunchInFx;
  x: number;
  y: number;
}

export type ChordType = "minor" | "major" | "minor7" | "sus4" | "dub_techno" | "house9th";

export interface ChordSynthParams {
  chord_type: ChordType;
  shape: number;
  cutoff: number;
  resonance: number;
  decay: number;
  sidechain: number;
  level: number;
  delay_send: number;
  reverb_send: number;
  muted: boolean;
}

export type LeadEngine = "fm_pluck" | "supersaw" | "drone_pad";

export interface LeadSynthParams {
  engine: LeadEngine;
  timbre: number;
  cutoff: number;
  decay: number;
  drive: number;
  sidechain: number;
  level: number;
  delay_send: number;
  reverb_send: number;
  muted: boolean;
}

export interface SynthNoteStep {
  active: boolean;
  note: number;
  velocity: number;
  accent: boolean;
}

export function defaultFxSeqStep(): FxSeqStep {
  return { punch_in: "off", x: 0.5, y: 0.5 };
}

export function defaultFxSteps(): FxSeqStep[] {
  return Array.from({ length: 32 }, () => defaultFxSeqStep());
}

export function defaultChordSynthParams(): ChordSynthParams {
  return {
    chord_type: "dub_techno",
    shape: 0.45,
    cutoff: 0.55,
    resonance: 0.25,
    decay: 0.42,
    sidechain: 0.55,
    level: 0.72,
    delay_send: 0.35,
    reverb_send: 0.30,
    muted: true,
  };
}

export function defaultLeadSynthParams(): LeadSynthParams {
  return {
    engine: "fm_pluck",
    timbre: 0.5,
    cutoff: 0.65,
    decay: 0.45,
    drive: 0.25,
    sidechain: 0.45,
    level: 0.70,
    delay_send: 0.28,
    reverb_send: 0.32,
    muted: true,
  };
}

export function defaultSynthNoteStep(): SynthNoteStep {
  return {
    active: false,
    note: 60,
    velocity: 0.85,
    accent: false,
  };
}

export function defaultSynthSteps(): SynthNoteStep[] {
  return Array.from({ length: 32 }, () => defaultSynthNoteStep());
}

export interface Pattern {
  name: string;
  bpm: number;
  shuffle: number;
  last_step: number;
  bass_last_step: number;
  fill_pattern: number | null;
  motion_enabled: boolean;
  motion_steps: StepMotion[];
  fx_seq_enabled?: boolean;
  fx_steps?: FxSeqStep[];
  chord_synth?: ChordSynthParams;
  lead_synth?: LeadSynthParams;
  chord_steps?: SynthNoteStep[];
  lead_steps?: SynthNoteStep[];
  rhythm_accent_steps?: boolean[];
  drum_steps: DrumStep[][];
  bass_steps: BassStep[];
  kit: KitParams;
  bass: BassParams;
  fx: FxParams;
  bass_transpose: number;
  rhythm_scale: RhythmScale;
  bass_triplet: boolean;
  pattern_sync: PatternSync;
}

export interface PatternBank {
  active_pattern: number;
  patterns: Pattern[];
  chain: number[];
}

export type PunchInFx =
  | "off"
  | "beat_repeat_quarter"
  | "beat_repeat_eighth"
  | "beat_repeat_sixteenth"
  | "tape_stop"
  | "filter_roll"
  | "noise_riser"
  | "crush"
  | "comb"
  | "gater"
  | "wash_out"
  | "dub_freeze"
  | "reverse";

export type ReleaseFx = "off" | "echo_out" | "backspin";

export interface MasterDjParams {
  iso_low: number;
  iso_mid: number;
  iso_high: number;
  kill_low: boolean;
  kill_mid: boolean;
  kill_high: boolean;
  filter: number;
  filter_resonance: number;
  punch_in: PunchInFx;
  release_fx: ReleaseFx;
  punch_in_x: number;
  punch_in_y: number;
  punch_in_hold: boolean;
}

export const DEFAULT_MASTER_DJ_PARAMS: MasterDjParams = {
  iso_low: 1,
  iso_mid: 1,
  iso_high: 1,
  kill_low: false,
  kill_mid: false,
  kill_high: false,
  filter: 0,
  filter_resonance: 0.25,
  punch_in: "off",
  release_fx: "off",
  punch_in_x: 0.5,
  punch_in_y: 0.5,
  punch_in_hold: false,
};

export interface PerformanceScene {
  bass_cutoff: number;
  bass_resonance: number;
  bass_env_mod: number;
  bass_decay: number;
  drum_decay: number;
  drum_tune: number;
  delay_send: number;
  reverb_send: number;
  overdrive_drive: number;
  dj_filter: number;
  iso_low: number;
  iso_mid: number;
  iso_high: number;
}

export const DEFAULT_PERFORMANCE_SCENE: PerformanceScene = {
  bass_cutoff: 0,
  bass_resonance: 0,
  bass_env_mod: 0,
  bass_decay: 0,
  drum_decay: 0,
  drum_tune: 0,
  delay_send: 0,
  reverb_send: 0,
  overdrive_drive: 0,
  dj_filter: 0,
  iso_low: 0,
  iso_mid: 0,
  iso_high: 0,
};

export interface ControlAllParams {
  decay: number;
  tune: number;
  filter: number;
  drive: number;
  send: number;
  safe_kick: boolean;
}

export const DEFAULT_CONTROL_ALL_PARAMS: ControlAllParams = {
  decay: 0,
  tune: 0,
  filter: 0,
  drive: 0,
  send: 0,
  safe_kick: true,
};

export interface TransitionLooperParams {
  frozen: boolean;
  bars: 1 | 2;
  mix: number;
  filter: number;
}

export const DEFAULT_TRANSITION_LOOPER_PARAMS: TransitionLooperParams = {
  frozen: false,
  bars: 1,
  mix: 1.0,
  filter: 0.0,
};

export const NUM_LOOP_SLOTS = 4;

export type MusicalScale =
  | "minor"
  | "phrygian"
  | "dorian"
  | "harmonic_minor"
  | "minor_pentatonic"
  | "major"
  | "mixolydian"
  | "chromatic";

export interface ScaleLockParams {
  enabled: boolean;
  root: number;
  scale: MusicalScale;
}

export const DEFAULT_SCALE_LOCK_PARAMS: ScaleLockParams = {
  enabled: false,
  root: 0,
  scale: "minor",
};

export type BuiltinLoopPreset = "warm_pad" | "dub_chord" | "vocal_chop" | "club_riser";

export type SamplePitchMode = "varispeed" | "time_stretch";

export interface LoopSlotParams {
  level: number;
  pan: number;
  one_shot: boolean;
  sidechain: number;
  muted: boolean;
  quantized_launch: boolean;
  pitch_semitones: number;
  pitch_mode: SamplePitchMode;
  start_norm: number;
  end_norm: number;
  reverse: boolean;
  drive: number;
  filter: number;
  fx_send: number;
}

export const DEFAULT_LOOP_SLOT_PARAMS: LoopSlotParams = {
  level: 0.85,
  pan: 0.0,
  one_shot: false,
  sidechain: 0.5,
  muted: false,
  quantized_launch: true,
  pitch_semitones: 0,
  pitch_mode: "varispeed",
  start_norm: 0,
  end_norm: 1,
  reverse: false,
  drive: 0,
  filter: 0,
  fx_send: 0,
};

export const MAX_SONG_AUDIO_TRACKS = 8;
export const MAX_SONG_BARS = 128;

export type SongCaptureSource = "live_t8_no_song" | "drums_only" | "bass_only" | "full_mix";

export interface SongTrackParams {
  name: string;
  level: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  filter: number;
  sidechain: number;
  fx_send: number;
}

export interface SongPatternClip {
  id: number;
  start_bar: number;
  length_bars: number;
  pattern_index: number;
  muted: boolean;
  drum_mute_mask: number;
  bass_muted: boolean;
  label: string;
}

export interface SongAudioClip {
  id: number;
  track_index: number;
  buffer_id: number;
  start_bar: number;
  length_bars: number;
  gain: number;
  muted: boolean;
  loop_buffer: boolean;
  label: string;
  playback_rate: number;
  stretch_mode: SamplePitchMode;
  source_bars: number;
}

export type SongAutomationAction =
  | { kind: "set_master_filter"; value: number; ramp_bars: number }
  | { kind: "set_crossfader"; value: number; ramp_bars: number }
  | {
      kind: "set_isolator";
      low: number;
      mid: number;
      high: number;
      low_kill: boolean;
      mid_kill: boolean;
      high_kill: boolean;
    }
  | { kind: "set_punch_in_fx"; fx: PunchInFx }
  | { kind: "trigger_release_fx"; fx: ReleaseFx }
  | { kind: "trigger_drop_snapback"; release_fx: ReleaseFx }
  | { kind: "reset_master_dj" };

export interface SongAutomationEvent {
  id: number;
  bar: number;
  beat: number;
  duration_bars: number;
  label: string;
  action: SongAutomationAction;
}

export interface SongArrangement {
  name: string;
  total_bars: number;
  loop_enabled: boolean;
  loop_start_bar: number;
  loop_end_bar: number;
  t8_muted: boolean;
  t8_solo: boolean;
  tracks: SongTrackParams[];
  pattern_clips: SongPatternClip[];
  audio_clips: SongAudioClip[];
  automation_events: SongAutomationEvent[];
}

export interface ArmSongCaptureParams {
  track_index: number;
  start_bar: number;
  bars: number;
  duration_bars: number;
  source: SongCaptureSource;
  buffer_id: number;
  clip_id: number;
  label: string;
}

export function createDefaultSongTracks(): SongTrackParams[] {
  return Array.from({ length: MAX_SONG_AUDIO_TRACKS }, (_, index) => ({
    name: `Layer ${index + 1}`,
    level: 0.85,
    pan: 0,
    muted: false,
    solo: false,
    filter: 0,
    sidechain: 0.25,
    fx_send: 0,
  }));
}

export function createDefaultSongArrangement(name = "Untitled Track"): SongArrangement {
  return {
    name,
    total_bars: 16,
    loop_enabled: true,
    loop_start_bar: 0,
    loop_end_bar: 16,
    t8_muted: false,
    t8_solo: false,
    tracks: createDefaultSongTracks(),
    pattern_clips: [],
    audio_clips: [],
    automation_events: [],
  };
}

export interface TelemetrySnapshot {
  playing: boolean;
  current_step: number;
  bass_step: number;
  active_pattern: number;
  bpm: number;
  peak_left: number;
  peak_right: number;
  sidechain_gain: number;
  fill_active: boolean;
  chain_pos: number | null;
  mix_in_loaded: boolean;
  mix_in_playing: boolean;
  bar_count: number;
  phrase_step: number;
  beat_phase: number;
  band_low: number;
  band_mid: number;
  band_high: number;
  punch_in_active: boolean;
  release_fx_active: boolean;
  looper_frozen: boolean;
  looper_phase: number;
  snapback_armed: boolean;
  crossfader: number;
  scale_lock_enabled: boolean;
  scale_root: number;
  loop_slot_loaded: [boolean, boolean, boolean, boolean];
  loop_slot_playing: [boolean, boolean, boolean, boolean];
  loop_slot_queued: [boolean, boolean, boolean, boolean];
  loop_slot_phase: [number, number, number, number];
  resample_slot: number | null;
  resample_recording: boolean;
  resample_progress: number;
  song_mode: boolean;
  song_bar: number;
  song_beat: number;
  song_playhead_bars: number;
  song_capture_armed: boolean;
  song_capture_recording: boolean;
  song_capture_progress: number;
  song_last_captured_buffer_id: number | null;
  song_last_captured_clip_id: number | null;
}

export type EngineCommand =
  | { type: "set_playing"; playing: boolean }
  | { type: "set_bpm"; bpm: number }
  | { type: "set_shuffle"; shuffle: number }
  | { type: "set_last_step"; last_step: number }
  | { type: "set_bass_last_step"; last_step: number }
  | { type: "set_bass_transpose"; semitones: number }
  | { type: "set_rhythm_scale"; scale: RhythmScale }
  | { type: "set_bass_triplet"; enabled: boolean }
  | { type: "set_pattern_sync"; mode: PatternSync }
  | { type: "shift_pattern"; scope: PatternScope; steps: number }
  | { type: "shift_track_steps"; track: DrumTrack | null; steps: number }
  | { type: "copy_pattern"; dest: number; scope: PatternScope }
  | { type: "reload_pattern"; scope: PatternScope }
  | { type: "commit_bank" }
  | { type: "set_step_loop"; start: number | null; length: number }
  | { type: "select_pattern"; index: number }
  | { type: "load_pattern"; index: number; pattern: Pattern }
  | { type: "set_fill_pattern"; pattern_index: number | null }
  | { type: "trigger_fill" }
  | { type: "set_pattern_chain"; chain: number[] }
  | { type: "set_master_probability"; probability: number }
  | { type: "set_motion_enabled"; enabled: boolean }
  | { type: "set_motion_step"; step: number; param: MotionParam; value: number | null }
  | { type: "clear_motion" }
  | { type: "set_drum_step"; track: DrumTrack; step: number; value: DrumStep }
  | { type: "set_rhythm_accent_step"; step: number; accent: boolean }
  | { type: "set_bass_step"; step: number; value: BassStep }
  | { type: "set_drum_voice"; track: DrumTrack; params: DrumVoiceParams }
  | { type: "set_drum_voice_drift"; track: DrumTrack; drift: number }
  | { type: "set_kit_morph"; morph: number }
  | { type: "set_kit_params"; params: KitParams }
  | { type: "set_bass_params"; params: BassParams }
  | { type: "set_fx_params"; params: FxParams }
  | { type: "trigger_drum"; track: DrumTrack; velocity: number; accent: boolean }
  | { type: "trigger_bass_note"; note: number; accent: boolean; slide: boolean }
  | { type: "release_bass_note" }
  | { type: "load_mix_in"; samples_l: number[]; samples_r: number[]; looping: boolean }
  | { type: "set_mix_in_playing"; playing: boolean }
  | { type: "clear_mix_in" }
  | { type: "set_master_dj_params"; params: MasterDjParams }
  | { type: "set_punch_in_fx"; fx: PunchInFx }
  | { type: "set_punch_in_xy"; x: number; y: number }
  | { type: "set_punch_in_hold"; hold: boolean }
  | { type: "set_fx_seq_enabled"; enabled: boolean }
  | { type: "set_fx_seq_step"; step: number; value: FxSeqStep }
  | { type: "clear_fx_seq" }
  | { type: "set_chord_synth_params"; params: ChordSynthParams }
  | { type: "set_chord_step"; step: number; value: SynthNoteStep }
  | { type: "trigger_chord_preview"; note: number; velocity: number }
  | { type: "set_lead_synth_params"; params: LeadSynthParams }
  | { type: "set_lead_step"; step: number; value: SynthNoteStep }
  | { type: "trigger_lead_preview"; note: number; velocity: number }
  | { type: "clear_modern_synths" }
  | { type: "trigger_release_fx"; fx: ReleaseFx }
  | { type: "reset_master_dj" }
  | { type: "set_scene_a"; scene: PerformanceScene }
  | { type: "set_scene_b"; scene: PerformanceScene }
  | { type: "set_crossfader"; position: number }
  | { type: "set_control_all"; params: ControlAllParams }
  | { type: "arm_drop_snapback"; quantized_to_bar: boolean; release_fx: ReleaseFx }
  | { type: "cancel_drop_snapback" }
  | { type: "set_transition_looper"; params: TransitionLooperParams }
  | { type: "toggle_transition_freeze"; bars: number }
  | { type: "set_scale_lock"; params: ScaleLockParams }
  | {
      type: "load_loop_slot";
      slot: number;
      samples_l: number[];
      samples_r: number[];
      params: LoopSlotParams;
    }
  | { type: "load_builtin_loop_slot"; slot: number; preset: BuiltinLoopPreset }
  | { type: "set_loop_slot_params"; slot: number; params: LoopSlotParams }
  | { type: "trigger_loop_slot"; slot: number }
  | { type: "stop_loop_slot"; slot: number; immediate: boolean }
  | { type: "clear_loop_slot"; slot: number }
  | { type: "trigger_slot_pitch_note"; slot: number; semitones: number }
  | { type: "release_slot_pitch_note"; slot: number }
  | { type: "arm_slot_resample"; slot: number; bars: number }
  | { type: "cancel_slot_resample" }
  | { type: "set_song_mode"; enabled: boolean }
  | { type: "set_song_arrangement"; arrangement: SongArrangement }
  | { type: "seek_song_bar"; bar: number }
  | { type: "seek_song_position"; bar_pos: number }
  | { type: "load_song_buffer"; buffer_id: number; samples_l: number[]; samples_r: number[] }
  | { type: "remove_song_buffer"; buffer_id: number }
  | {
      type: "arm_song_capture";
      track_index: number;
      start_bar: number;
      bars: number;
      duration_bars: number;
      source: SongCaptureSource;
      buffer_id: number;
      clip_id: number;
      label: string;
    }
  | { type: "cancel_song_capture" }
  | { type: "finish_song_capture_early" };

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function midiToNoteName(midi: number): string {
  const clamped = Math.max(12, Math.min(96, Math.round(midi)));
  const octave = Math.floor(clamped / 12) - 1;
  return `${NOTE_NAMES[clamped % 12]}${octave}`;
}

export function trackIndex(track: DrumTrack): number {
  return DRUM_TRACKS.indexOf(track);
}

export function patternCode(index: number): string {
  const bankLetter = ["A", "B", "C", "D"][Math.floor(index / 16)] ?? "A";
  const slot = (index % 16) + 1;
  return `${bankLetter}${slot.toString().padStart(2, "0")}`;
}

export function createEmptyPattern(name = "Init Pattern"): Pattern {
  const makeDrumSteps = (): DrumStep[] =>
    Array.from({ length: 32 }, () => ({
      active: false,
      velocity: 0.85,
      accent: false,
      probability: 100,
      sub_step: "off" as SubStepMode,
      sub_step_probability: 100,
      lock_tune: null,
      lock_decay: null,
      lock_attack: null,
      lock_drive: null,
      lock_model: null,
      lock_note: null,
    }));

  const defaultModels: DrumVoiceModel[] = ["tr909", "tr606", "tr808", "tr808", "tr606", "tr606"];
  return {
    name,
    bpm: 124,
    shuffle: 0,
    last_step: 16,
    bass_last_step: 16,
    fill_pattern: 2,
    motion_enabled: true,
    motion_steps: Array.from({ length: 32 }, () => ({})),
    fx_seq_enabled: false,
    fx_steps: defaultFxSteps(),
    chord_synth: defaultChordSynthParams(),
    lead_synth: defaultLeadSynthParams(),
    chord_steps: defaultSynthSteps(),
    lead_steps: defaultSynthSteps(),
    rhythm_accent_steps: Array.from({ length: 32 }, () => false),
    drum_steps: Array.from({ length: 6 }, makeDrumSteps),
    bass_steps: Array.from({ length: 32 }, () => ({
      active: false,
      note: 36,
      accent: false,
      slide: false,
      probability: 100,
      gate: 0.55,
      tie: false,
    })),
    kit: {
      voices: defaultModels.map((model, i) => ({
        level: i === 0 ? 0.9 : 0.72,
        tune: 0.48,
        decay: i === 4 ? 0.22 : 0.5,
        tone: 0.56,
        pan: 0,
        delay_send: i === 0 ? 0 : 0.14,
        reverb_send: i === 0 ? 0.05 : 0.2,
        muted: false,
        model,
        gain: 1.0,
        attack: 0.58,
        snappy: 0.68,
        color: 0.38,
        tom_mode: "tom1",
        hc_mode: "hand_clap",
        overdrive_send: 0.0,
        overdrive_on: false,
        drift: 0.0,
      })),
      rhythm_accent: 180,
      oh_tempo_sync: false,
      kit_morph: 0.0,
    },
    bass: {
      waveform: "saw",
      level: 0.78,
      pitch_offset: 0,
      cutoff: 0.36,
      resonance: 0.62,
      decay: 0.45,
      env_mod: 0.68,
      accent_amount: 0.65,
      overdrive: 0.25,
      delay_send: 0.24,
      reverb_send: 0.18,
      muted: false,
      overdrive_on: true,
      overdrive_send: 0.25,
    },
    fx: {
      master_volume: 0.85,
      overdrive_drive: 0.18,
      overdrive_tone: 0.65,
      delay_level: 0.3,
      delay_time_steps: 3,
      delay_feedback: 0.38,
      reverb_level: 0.26,
      reverb_decay: 0.52,
      sidechain_depth: 0.42,
      sidechain_release: 0.35,
      sidechain_source: "BD",
      master_probability: 100,
      mix_in_level: 0.85,
      mix_in_sidechain: true,
      delay_sync: true,
      delay_division: 8,
      delay_time_ms: 250,
      delay_reverb_send: 0.15,
      sidechain_time_ratio: 1.0,
      sidechain_dg_drums: [0, 0, 0, 0, 0, 0],
      sidechain_dg_bass: 0.42,
      sidechain_dg_fx: 0,
      sidechain_dg_mix_in: 0.42,
    },
    bass_transpose: 0,
    rhythm_scale: "16",
    bass_triplet: false,
    pattern_sync: "off",
  };
}

export function normalizePattern(pattern: Pattern): Pattern {
  const empty = createEmptyPattern(pattern.name || "Init Pattern");
  const voices = empty.kit.voices.map((fallback, i) => ({
    ...fallback,
    ...(pattern.kit?.voices?.[i] ?? {}),
    overdrive_on: pattern.kit?.voices?.[i]?.overdrive_on ?? fallback.overdrive_on,
    drift: pattern.kit?.voices?.[i]?.drift ?? fallback.drift ?? 0,
  }));
  return {
    ...empty,
    ...pattern,
    bass_last_step: pattern.bass_last_step ?? 16,
    fill_pattern: pattern.fill_pattern ?? empty.fill_pattern,
    motion_enabled: pattern.motion_enabled ?? true,
    motion_steps: pattern.motion_steps?.length ? pattern.motion_steps : empty.motion_steps,
    fx_seq_enabled: pattern.fx_seq_enabled ?? false,
    fx_steps:
      pattern.fx_steps?.length === 32
        ? pattern.fx_steps.map((step) => ({
            ...defaultFxSeqStep(),
            ...step,
          }))
        : defaultFxSteps(),
    chord_synth: {
      ...defaultChordSynthParams(),
      ...(pattern.chord_synth ?? {}),
    },
    lead_synth: {
      ...defaultLeadSynthParams(),
      ...(pattern.lead_synth ?? {}),
    },
    chord_steps:
      pattern.chord_steps?.length === 32
        ? pattern.chord_steps.map((step) => ({
            ...defaultSynthNoteStep(),
            ...step,
          }))
        : defaultSynthSteps(),
    lead_steps:
      pattern.lead_steps?.length === 32
        ? pattern.lead_steps.map((step) => ({
            ...defaultSynthNoteStep(),
            ...step,
          }))
        : defaultSynthSteps(),
    rhythm_accent_steps: Array.from({ length: 32 }, (_, i) => Boolean(pattern.rhythm_accent_steps?.[i])),
    drum_steps:
      pattern.drum_steps?.length === 6
        ? pattern.drum_steps.map((row) =>
            row.map((step) => ({
              ...empty.drum_steps[0][0],
              ...step,
              sub_step_probability: step.sub_step_probability ?? 100,
              lock_tune: step.lock_tune ?? null,
              lock_decay: step.lock_decay ?? null,
              lock_attack: step.lock_attack ?? null,
              lock_drive: step.lock_drive ?? null,
              lock_model: step.lock_model ?? null,
              lock_note: step.lock_note ?? null,
            }))
          )
        : empty.drum_steps,
    bass_steps: (pattern.bass_steps ?? empty.bass_steps).map((step) => ({
      ...empty.bass_steps[0],
      ...step,
      tie: step.tie ?? false,
    })),
    kit: {
      voices,
      rhythm_accent: pattern.kit?.rhythm_accent ?? 180,
      oh_tempo_sync: pattern.kit?.oh_tempo_sync ?? false,
      kit_morph: pattern.kit?.kit_morph ?? 0,
    },
    bass: {
      ...empty.bass,
      ...pattern.bass,
      overdrive_on: pattern.bass?.overdrive_on ?? true,
      overdrive_send: pattern.bass?.overdrive_send ?? pattern.bass?.overdrive ?? 0.25,
    },
    fx: {
      ...empty.fx,
      ...pattern.fx,
      delay_sync: pattern.fx?.delay_sync ?? true,
      delay_division: pattern.fx?.delay_division ?? 8,
      delay_time_ms: pattern.fx?.delay_time_ms ?? 250,
      delay_reverb_send: pattern.fx?.delay_reverb_send ?? 0.15,
      sidechain_time_ratio: pattern.fx?.sidechain_time_ratio ?? 1,
      sidechain_dg_drums:
        pattern.fx?.sidechain_dg_drums?.length === 6
          ? pattern.fx.sidechain_dg_drums
          : [0, 0, 0, 0, 0, 0],
      sidechain_dg_bass: pattern.fx?.sidechain_dg_bass ?? pattern.fx?.sidechain_depth ?? 0.42,
      sidechain_dg_fx: pattern.fx?.sidechain_dg_fx ?? 0,
      sidechain_dg_mix_in:
        pattern.fx?.sidechain_dg_mix_in ?? (pattern.fx?.mix_in_sidechain === false ? 0 : 0.42),
    },
    bass_transpose: pattern.bass_transpose ?? 0,
    rhythm_scale: pattern.rhythm_scale ?? "16",
    bass_triplet: pattern.bass_triplet ?? false,
    pattern_sync: pattern.pattern_sync ?? "off",
  };
}

export function quantizeBpm(bpm: number): number {
  return Math.round(Math.max(40, Math.min(300, bpm)) * 10) / 10;
}

export function clonePatternScope(src: Pattern, dest: Pattern, scope: PatternScope): Pattern {
  if (scope === "all") {
    return { ...structuredClone(src), name: dest.name };
  }
  if (scope === "rhythm") {
    return {
      ...dest,
      drum_steps: structuredClone(src.drum_steps),
      rhythm_accent_steps: Array.from({ length: 32 }, (_, i) => Boolean(src.rhythm_accent_steps?.[i])),
      last_step: src.last_step,
      motion_steps: structuredClone(src.motion_steps),
      motion_enabled: src.motion_enabled,
      fx_seq_enabled: src.fx_seq_enabled ?? false,
      fx_steps: structuredClone(src.fx_steps ?? defaultFxSteps()),
      chord_synth: structuredClone(src.chord_synth ?? defaultChordSynthParams()),
      lead_synth: structuredClone(src.lead_synth ?? defaultLeadSynthParams()),
      chord_steps: structuredClone(src.chord_steps ?? defaultSynthSteps()),
      lead_steps: structuredClone(src.lead_steps ?? defaultSynthSteps()),
      rhythm_scale: src.rhythm_scale,
      kit: structuredClone(src.kit),
    };
  }
  return {
    ...dest,
    bass_steps: structuredClone(src.bass_steps),
    bass_last_step: src.bass_last_step,
    bass_triplet: src.bass_triplet,
    bass_transpose: src.bass_transpose,
    bass: structuredClone(src.bass),
  };
}

export function shiftPatternScope(pattern: Pattern, scope: PatternScope, steps: number): Pattern {
  const next = structuredClone(pattern);
  const n = 32;
  const shift = ((steps % n) + n) % n;
  if (shift === 0) return next;
  if (scope === "all" || scope === "rhythm") {
    next.drum_steps = next.drum_steps.map((row) => row.map((_, i) => row[(i - shift + n) % n]));
    const srcAccent = Array.from({ length: n }, (_, i) => Boolean(pattern.rhythm_accent_steps?.[i]));
    next.rhythm_accent_steps = srcAccent.map((_, i) => srcAccent[(i - shift + n) % n]);
    next.motion_steps = next.motion_steps.map((_, i) => pattern.motion_steps[(i - shift + n) % n]);
    const srcFx = pattern.fx_steps?.length === n ? pattern.fx_steps : defaultFxSteps();
    next.fx_steps = srcFx.map((_, i) => ({ ...srcFx[(i - shift + n) % n] }));
    const srcChord = pattern.chord_steps?.length === n ? pattern.chord_steps : defaultSynthSteps();
    next.chord_steps = srcChord.map((_, i) => ({ ...srcChord[(i - shift + n) % n] }));
    const srcLead = pattern.lead_steps?.length === n ? pattern.lead_steps : defaultSynthSteps();
    next.lead_steps = srcLead.map((_, i) => ({ ...srcLead[(i - shift + n) % n] }));
  }
  if (scope === "all" || scope === "bass") {
    next.bass_steps = next.bass_steps.map((_, i) => pattern.bass_steps[(i - shift + n) % n]);
  }
  return next;
}

export function shiftTrackSteps(pattern: Pattern, track: SelectedTrack, steps: number): Pattern {
  const next = structuredClone(pattern);
  if (track === "BASS") {
    const len = Math.max(1, Math.min(32, Math.round(next.bass_last_step)));
    const shift = ((steps % len) + len) % len;
    if (shift === 0) return next;
    const slice = pattern.bass_steps.slice(0, len);
    for (let i = 0; i < len; i++) {
      next.bass_steps[i] = structuredClone(slice[(i - shift + len) % len]);
    }
    return next;
  }
  const idx = trackIndex(track);
  if (idx < 0) return next;
  const len = Math.max(1, Math.min(32, Math.round(next.last_step)));
  const shift = ((steps % len) + len) % len;
  if (shift === 0) return next;
  const slice = pattern.drum_steps[idx].slice(0, len);
  for (let i = 0; i < len; i++) {
    next.drum_steps[idx][i] = structuredClone(slice[(i - shift + len) % len]);
  }
  return next;
}

export function maybeAutocopySecondPage(pattern: Pattern, prevLast: number, nextLast: number, bass: boolean): Pattern {
  if (prevLast > 16 || nextLast <= 16) return pattern;
  const next = structuredClone(pattern);
  if (bass) {
    const empty = next.bass_steps.slice(16).every((s) => !s.active && !s.tie);
    if (empty) {
      for (let s = 0; s < 16; s++) next.bass_steps[s + 16] = { ...next.bass_steps[s] };
    }
  } else {
    const accent = Array.from({ length: 32 }, (_, i) => Boolean(next.rhythm_accent_steps?.[i]));
    const fxSteps = next.fx_steps?.length === 32 ? next.fx_steps : defaultFxSteps();
    const chordSteps = next.chord_steps?.length === 32 ? next.chord_steps : defaultSynthSteps();
    const leadSteps = next.lead_steps?.length === 32 ? next.lead_steps : defaultSynthSteps();
    const empty =
      next.drum_steps.every((row) => row.slice(16).every((s) => !s.active)) &&
      accent.slice(16).every((a) => !a) &&
      fxSteps.slice(16).every((f) => f.punch_in === "off") &&
      chordSteps.slice(16).every((c) => !c.active) &&
      leadSteps.slice(16).every((l) => !l.active);
    if (empty) {
      next.drum_steps = next.drum_steps.map((row) => row.map((st, i) => (i >= 16 ? { ...row[i - 16] } : st)));
      next.rhythm_accent_steps = accent.map((a, i) => (i >= 16 ? accent[i - 16] : a));
      next.motion_steps = next.motion_steps.map((m, i) => (i >= 16 ? { ...next.motion_steps[i - 16] } : m));
      next.fx_steps = fxSteps.map((f, i) => (i >= 16 ? { ...fxSteps[i - 16] } : f));
      next.chord_steps = chordSteps.map((c, i) => (i >= 16 ? { ...chordSteps[i - 16] } : c));
      next.lead_steps = leadSteps.map((l, i) => (i >= 16 ? { ...leadSteps[i - 16] } : l));
    }
  }
  return next;
}

export function normalizeBank(bank: PatternBank): PatternBank {
  return {
    active_pattern: bank.active_pattern ?? 0,
    chain: bank.chain ?? [],
    patterns: (bank.patterns ?? []).map((pattern) => normalizePattern(pattern)),
  };
}

export function createFallbackBank(): PatternBank {
  const acid = createEmptyPattern("Acid 303");
  acid.shuffle = 0.08;
  [0, 4, 8, 12].forEach((s) => {
    acid.drum_steps[0][s].active = true;
    acid.drum_steps[0][s].accent = s === 0 || s === 8;
  });
  [4, 12].forEach((s) => {
    acid.drum_steps[1][s].active = true;
    acid.drum_steps[3][s].active = true;
  });
  [0, 2, 4, 6, 8, 10, 12, 14].forEach((s) => {
    acid.drum_steps[4][s].active = true;
  });
  [2, 10, 14].forEach((s) => {
    acid.drum_steps[5][s].active = true;
  });
  const bassNotes: [number, number, boolean, boolean][] = [
    [0, 36, true, false],
    [2, 36, false, true],
    [3, 48, true, false],
    [5, 39, false, false],
    [6, 43, true, true],
    [7, 46, false, false],
    [8, 36, true, false],
    [10, 48, false, true],
    [11, 43, true, false],
    [13, 39, false, true],
    [14, 41, true, false],
    [15, 34, false, false],
  ];
  for (const [step, note, accent, slide] of bassNotes) {
    acid.bass_steps[step] = {
      active: true,
      note,
      accent,
      slide,
      probability: 100,
      gate: slide ? 0.95 : 0.55,
      tie: false,
    };
  }

  const electro = createEmptyPattern("Electro 808");
  electro.bpm = 128;
  electro.last_step = 32;
  electro.bass_last_step = 32;
  [0, 6, 10, 16, 22, 26, 29].forEach((s) => {
    electro.drum_steps[0][s].active = true;
  });
  [4, 12, 20, 28].forEach((s) => {
    electro.drum_steps[1][s].active = true;
    electro.drum_steps[3][s].active = true;
  });

  const fill = createEmptyPattern("Acid Fill");
  [0, 4, 8, 12, 14].forEach((s) => {
    fill.drum_steps[0][s].active = true;
  });
  [8, 10, 12, 13, 14, 15].forEach((s) => {
    fill.drum_steps[1][s].active = true;
    fill.drum_steps[1][s].accent = s >= 14;
  });

  const patterns: Pattern[] = [acid, electro, fill];
  for (let i = 3; i < 64; i++) {
    patterns.push(createEmptyPattern(`Pattern ${(i + 1).toString().padStart(2, "0")}`));
  }
  return { active_pattern: 0, patterns, chain: [] };
}
