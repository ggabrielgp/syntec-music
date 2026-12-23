export type DrumTrack = "BD" | "SD" | "TOM" | "HC" | "CH" | "OH";

export const DRUM_TRACKS: readonly DrumTrack[] = ["BD", "SD", "TOM", "HC", "CH", "OH"] as const;

export type SelectedTrack = DrumTrack | "BASS";

export type DrumVoiceModel = "tr909" | "tr808" | "tr606";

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
}

export interface KitParams {
  voices: DrumVoiceParams[];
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
}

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
}

export type SubStepMode = "off" | "flam" | "double" | "triple" | "quad";

export interface DrumStep {
  active: boolean;
  velocity: number;
  accent: boolean;
  probability: number;
  sub_step: SubStepMode;
}

export interface BassStep {
  active: boolean;
  note: number;
  accent: boolean;
  slide: boolean;
  probability: number;
  gate: number;
}

export interface Pattern {
  name: string;
  bpm: number;
  shuffle: number;
  last_step: number;
  drum_steps: DrumStep[][];
  bass_steps: BassStep[];
  kit: KitParams;
  bass: BassParams;
  fx: FxParams;
}

export interface PatternBank {
  active_pattern: number;
  patterns: Pattern[];
}

export interface TelemetrySnapshot {
  playing: boolean;
  current_step: number;
  active_pattern: number;
  bpm: number;
  peak_left: number;
  peak_right: number;
  sidechain_gain: number;
}

export type EngineCommand =
  | { type: "set_playing"; playing: boolean }
  | { type: "set_bpm"; bpm: number }
  | { type: "set_shuffle"; shuffle: number }
  | { type: "set_last_step"; last_step: number }
  | { type: "set_step_loop"; start: number | null; length: number }
  | { type: "select_pattern"; index: number }
  | { type: "load_pattern"; index: number; pattern: Pattern }
  | { type: "set_drum_step"; track: DrumTrack; step: number; value: DrumStep }
  | { type: "set_bass_step"; step: number; value: BassStep }
  | { type: "set_drum_voice"; track: DrumTrack; params: DrumVoiceParams }
  | { type: "set_bass_params"; params: BassParams }
  | { type: "set_fx_params"; params: FxParams }
  | { type: "trigger_drum"; track: DrumTrack; velocity: number; accent: boolean }
  | { type: "trigger_bass_note"; note: number; accent: boolean; slide: boolean }
  | { type: "release_bass_note" };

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
    }));

  const defaultModels: DrumVoiceModel[] = ["tr909", "tr606", "tr808", "tr808", "tr606", "tr606"];
  return {
    name,
    bpm: 124,
    shuffle: 0,
    last_step: 16,
    drum_steps: Array.from({ length: 6 }, makeDrumSteps),
    bass_steps: Array.from({ length: 32 }, () => ({
      active: false,
      note: 36,
      accent: false,
      slide: false,
      probability: 100,
      gate: 0.55,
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
      })),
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
    },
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
    acid.bass_steps[step] = { active: true, note, accent, slide, probability: 100, gate: slide ? 0.95 : 0.55 };
  }

  const patterns: Pattern[] = [acid];
  for (let i = 1; i < 64; i++) {
    patterns.push(createEmptyPattern(`Pattern ${(i + 1).toString().padStart(2, "0")}`));
  }
  return { active_pattern: 0, patterns };
}
