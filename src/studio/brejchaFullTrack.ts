import {
  BassStep,
  createDefaultSongTracks,
  createEmptyPattern,
  defaultChordSynthParams,
  defaultLeadSynthParams,
  defaultSynthSteps,
  DrumStep,
  DrumTrack,
  normalizePattern,
  Pattern,
  patternCode,
  PerformanceScene,
  ScaleLockParams,
  SongArrangement,
  SongAudioClip,
  SongAutomationEvent,
  SongPatternClip,
  SubStepMode,
  trackIndex,
} from "../types/t8";

export const BREJCHA_BPM = 125.0;
export const BREJCHA_SHUFFLE = 0.12;

export const BREJCHA_SCALE_LOCK: ScaleLockParams = {
  enabled: true,
  root: 5, // F
  scale: "minor", // F Minor · Camelot 4A
};

// F Minor (Camelot 4A) MIDI note map: Fm -> Db -> Bbm -> F
const NOTE = {
  F1: 29,
  G1: 31,
  Ab1: 32,
  Bb1: 34,
  C2: 36,
  Db2: 37,
  Eb2: 39,
  F2: 41,
  G2: 43,
  Ab2: 44,
  Bb2: 46,
  C3: 48,
  Db3: 49,
  Eb3: 51,
  F3: 53,
  Ab3: 56,
  Bb3: 58,
  C4: 60,
  Db4: 61,
  Eb4: 63,
  F4: 65,
} as const;

export const BREJCHA_SCENE_B: PerformanceScene = {
  bass_cutoff: 0.30,
  bass_resonance: 0.20,
  bass_env_mod: 0.24,
  bass_decay: 0.14,
  drum_decay: -0.14,
  drum_tune: 0.08,
  delay_send: 0.46,
  reverb_send: 0.56,
  overdrive_drive: 0.20,
  dj_filter: 0.28,
  iso_low: -0.32,
  iso_mid: 0.14,
  iso_high: 0.24,
};

interface DrumHit {
  track: DrumTrack;
  step: number;
  velocity?: number;
  accent?: boolean;
  sub_step?: SubStepMode;
}

interface BassHit {
  step: number;
  note: number;
  accent?: boolean;
  slide?: boolean;
  tie?: boolean;
  gate?: number;
}

interface SynthHit {
  step: number;
  note: number;
  velocity?: number;
  accent?: boolean;
}

function createBrejchaBasePattern(name: string, lengthSteps: 16 | 32 = 16): Pattern {
  const p = createEmptyPattern(name);
  p.bpm = BREJCHA_BPM;
  p.shuffle = BREJCHA_SHUFFLE;
  p.last_step = lengthSteps;
  p.bass_last_step = lengthSteps;
  p.fill_pattern = null;
  p.motion_enabled = true;
  p.rhythm_scale = "16";
  p.bass_triplet = false;
  p.pattern_sync = "off";

  const voices = p.kit.voices;
  // BD: Surgical TR-909 High-Tech Minimal kick (tight punch, clean low-end, subtle analog drift)
  voices[trackIndex("BD")] = {
    ...voices[trackIndex("BD")],
    model: "tr909",
    level: 0.98,
    tune: 0.44,
    decay: 0.54,
    tone: 0.58,
    attack: 0.82,
    delay_send: 0.0,
    reverb_send: 0.06,
    overdrive_on: true,
    overdrive_send: 0.34,
    drift: 0.10,
  };
  // SD: Crisp dry minimal snare
  voices[trackIndex("SD")] = {
    ...voices[trackIndex("SD")],
    model: "tr909",
    level: 0.68,
    tune: 0.60,
    decay: 0.26,
    snappy: 0.78,
    pan: -0.06,
    delay_send: 0.18,
    reverb_send: 0.24,
    overdrive_on: false,
    overdrive_send: 0.16,
  };
  // TOM: Tribal High-Tech Minimal resonant tom
  voices[trackIndex("TOM")] = {
    ...voices[trackIndex("TOM")],
    model: "tr808",
    tom_mode: "tom1",
    level: 0.76,
    tune: 0.48,
    decay: 0.36,
    color: 0.56,
    pan: -0.18,
    delay_send: 0.36,
    reverb_send: 0.30,
    overdrive_on: false,
    overdrive_send: 0.18,
  };
  // HC: Tight dry TR-909 hand clap
  voices[trackIndex("HC")] = {
    ...voices[trackIndex("HC")],
    model: "tr909",
    hc_mode: "hand_clap",
    level: 0.82,
    tune: 0.56,
    decay: 0.28,
    color: 0.60,
    pan: 0.10,
    delay_send: 0.24,
    reverb_send: 0.26,
    overdrive_on: false,
    overdrive_send: 0.22,
  };
  // CH: Surgical swinging closed hi-hat
  voices[trackIndex("CH")] = {
    ...voices[trackIndex("CH")],
    model: "tr909",
    level: 0.68,
    tune: 0.62,
    decay: 0.18,
    pan: -0.12,
    delay_send: 0.16,
    reverb_send: 0.14,
    overdrive_on: false,
    overdrive_send: 0.08,
  };
  // OH: Short dry minimal open hi-hat
  voices[trackIndex("OH")] = {
    ...voices[trackIndex("OH")],
    model: "tr909",
    level: 0.70,
    tune: 0.58,
    decay: 0.34,
    pan: 0.16,
    delay_send: 0.22,
    reverb_send: 0.22,
    overdrive_on: false,
    overdrive_send: 0.10,
  };

  p.kit.rhythm_accent = 195;

  p.bass = {
    ...p.bass,
    waveform: "saw",
    level: 0.86,
    pitch_offset: 0,
    cutoff: 0.40,
    resonance: 0.64,
    decay: 0.38,
    env_mod: 0.72,
    accent_amount: 0.88,
    overdrive: 0.44,
    overdrive_on: true,
    overdrive_send: 0.44,
    delay_send: 0.40,
    reverb_send: 0.28,
    muted: false,
  };

  p.fx = {
    ...p.fx,
    master_volume: 0.88,
    overdrive_drive: 0.42,
    overdrive_tone: 0.66,
    delay_sync: true,
    delay_division: 5, // 16d dotted 16th
    delay_level: 0.34,
    delay_feedback: 0.48,
    delay_reverb_send: 0.26,
    reverb_level: 0.30,
    reverb_decay: 0.64,
    sidechain_source: "BD",
    sidechain_depth: 0.72,
    sidechain_release: 0.28,
    sidechain_dg_bass: 0.74,
    sidechain_dg_mix_in: 0.70,
    sidechain_dg_fx: 0.30,
  };

  return p;
}

function applyDrumHits(pattern: Pattern, hits: DrumHit[]): void {
  for (const h of hits) {
    const tIdx = trackIndex(h.track);
    if (h.step < 0 || h.step >= 32) continue;
    const cur: DrumStep = pattern.drum_steps[tIdx][h.step];
    pattern.drum_steps[tIdx][h.step] = {
      ...cur,
      active: true,
      velocity: h.velocity ?? 0.88,
      accent: Boolean(h.accent),
      probability: 100,
      sub_step: h.sub_step ?? "off",
      sub_step_probability: 100,
    };
  }
}

function applyBassHits(pattern: Pattern, hits: BassHit[]): void {
  for (const h of hits) {
    if (h.step < 0 || h.step >= 32) continue;
    const cur: BassStep = pattern.bass_steps[h.step];
    pattern.bass_steps[h.step] = {
      ...cur,
      active: true,
      note: h.note,
      accent: Boolean(h.accent),
      slide: Boolean(h.slide),
      tie: Boolean(h.tie),
      gate: h.gate ?? (h.slide || h.tie ? 0.92 : 0.56),
      probability: 100,
    };
  }
}

function applyChordHits(pattern: Pattern, hits: SynthHit[]): void {
  const steps = pattern.chord_steps ?? defaultSynthSteps();
  for (const h of hits) {
    if (h.step < 0 || h.step >= 32) continue;
    steps[h.step] = {
      active: true,
      note: h.note,
      velocity: h.velocity ?? 0.84,
      accent: Boolean(h.accent),
    };
  }
  pattern.chord_steps = steps;
}

function applyLeadHits(pattern: Pattern, hits: SynthHit[]): void {
  const steps = pattern.lead_steps ?? defaultSynthSteps();
  for (const h of hits) {
    if (h.step < 0 || h.step >= 32) continue;
    steps[h.step] = {
      active: true,
      note: h.note,
      velocity: h.velocity ?? 0.86,
      accent: Boolean(h.accent),
    };
  }
  pattern.lead_steps = steps;
}

// High-Tech Minimal syncopated Fm -> Db -> Bbm -> F FM pluck motif (32 steps)
const BREJCHA_LEAD_PLUCK_32: SynthHit[] = [
  // Fm (steps 0..7)
  { step: 2, note: NOTE.F3, velocity: 0.84 },
  { step: 3, note: NOTE.C4, velocity: 0.9, accent: true },
  { step: 6, note: NOTE.Ab3, velocity: 0.84 },
  { step: 7, note: NOTE.F4, velocity: 0.92, accent: true },
  // Db (steps 8..15)
  { step: 10, note: NOTE.Db4, velocity: 0.9, accent: true },
  { step: 11, note: NOTE.Ab3, velocity: 0.82 },
  { step: 14, note: NOTE.F4, velocity: 0.92, accent: true },
  { step: 15, note: NOTE.Db4, velocity: 0.84 },
  // Bbm (steps 16..23)
  { step: 18, note: NOTE.Bb3, velocity: 0.86 },
  { step: 19, note: NOTE.Db4, velocity: 0.9, accent: true },
  { step: 22, note: NOTE.F4, velocity: 0.92, accent: true },
  { step: 23, note: NOTE.Bb3, velocity: 0.82 },
  // F turnaround (steps 24..31)
  { step: 26, note: NOTE.F3, velocity: 0.86 },
  { step: 27, note: NOTE.C4, velocity: 0.92, accent: true },
  { step: 30, note: NOTE.Eb4, velocity: 0.94, accent: true },
  { step: 31, note: NOTE.F4, velocity: 0.96, accent: true },
];

function fourOnFloorBd(steps: number): DrumHit[] {
  const out: DrumHit[] = [];
  for (let s = 0; s < steps; s += 4) {
    out.push({
      track: "BD",
      step: s,
      velocity: s % 8 === 0 ? 0.98 : 0.93,
      accent: s % 8 === 0,
    });
  }
  return out;
}

function minimalHats(steps: number, includeFull16ths: boolean): DrumHit[] {
  const out: DrumHit[] = [];
  for (let barOffset = 0; barOffset < steps; barOffset += 16) {
    // Dry minimal OH on steps 3 and 11 (0-based 2, 10) + accent 14 on full groove
    out.push(
      { track: "OH", step: barOffset + 2, velocity: 0.68 },
      { track: "OH", step: barOffset + 10, velocity: 0.72 }
    );
    if (includeFull16ths) {
      out.push({ track: "OH", step: barOffset + 14, velocity: 0.76, accent: true });
    }
    for (let s = 0; s < 16; s += includeFull16ths ? 1 : 2) {
      const isOffbeat = s % 4 === 2;
      const isOdd = s % 2 === 1;
      out.push({
        track: "CH",
        step: barOffset + s,
        velocity: isOffbeat ? 0.72 : isOdd ? 0.44 : 0.54,
        accent: isOffbeat && s === 14,
      });
    }
  }
  return out;
}

function minimalBackbeat(steps: number): DrumHit[] {
  const out: DrumHit[] = [];
  for (let barOffset = 0; barOffset < steps; barOffset += 16) {
    out.push(
      { track: "HC", step: barOffset + 4, accent: true, velocity: 0.86 },
      { track: "HC", step: barOffset + 12, accent: true, velocity: 0.88 },
      { track: "SD", step: barOffset + 4, velocity: 0.62 },
      { track: "SD", step: barOffset + 12, velocity: 0.66 }
    );
  }
  return out;
}

// Signature Boris Brejcha rolling 16th-note octave bassline: Bar 1 (Fm -> Db)
const BREJCHA_BASS_BAR1: BassHit[] = [
  { step: 1, note: NOTE.F1, gate: 0.52 },
  { step: 2, note: NOTE.F1, accent: true, gate: 0.60 },
  { step: 3, note: NOTE.F2, accent: true, gate: 0.58 },
  { step: 5, note: NOTE.F1, gate: 0.52 },
  { step: 6, note: NOTE.C2, accent: true, gate: 0.60 },
  { step: 7, note: NOTE.Ab2, gate: 0.56 },
  { step: 9, note: NOTE.Db2, gate: 0.52 },
  { step: 10, note: NOTE.Db2, accent: true, gate: 0.60 },
  { step: 11, note: NOTE.Ab2, slide: true, gate: 0.92 },
  { step: 13, note: NOTE.Db2, gate: 0.52 },
  { step: 14, note: NOTE.F2, accent: true, gate: 0.62 },
  { step: 15, note: NOTE.Eb2, gate: 0.55 },
];

// Bar 2 (Bbm -> F) completing the 32-step High-Tech Minimal cycle
const BREJCHA_BASS_BAR2: BassHit[] = [
  { step: 17, note: NOTE.Bb1, gate: 0.52 },
  { step: 18, note: NOTE.Bb1, accent: true, gate: 0.60 },
  { step: 19, note: NOTE.F2, accent: true, gate: 0.58 },
  { step: 21, note: NOTE.Bb1, gate: 0.52 },
  { step: 22, note: NOTE.Db2, accent: true, slide: true, gate: 0.92 },
  { step: 23, note: NOTE.F2, gate: 0.56 },
  { step: 25, note: NOTE.F1, gate: 0.52 },
  { step: 26, note: NOTE.C2, accent: true, gate: 0.60 },
  { step: 27, note: NOTE.Ab2, accent: true, slide: true, gate: 0.92 },
  { step: 29, note: NOTE.G2, gate: 0.54 },
  { step: 30, note: NOTE.F2, accent: true, gate: 0.60 },
  { step: 31, note: NOTE.Eb2, slide: true, gate: 0.90 },
];

// Climax bar 2 climbing into C3/Ab2 tension
const BREJCHA_BASS_BAR2_CLIMAX: BassHit[] = [
  { step: 17, note: NOTE.Bb1, accent: true, gate: 0.56 },
  { step: 18, note: NOTE.F2, slide: true, gate: 0.92 },
  { step: 19, note: NOTE.Ab2, accent: true, gate: 0.62 },
  { step: 21, note: NOTE.Bb1, gate: 0.54 },
  { step: 22, note: NOTE.Db2, accent: true, gate: 0.60 },
  { step: 23, note: NOTE.F2, slide: true, gate: 0.92 },
  { step: 25, note: NOTE.F1, accent: true, gate: 0.56 },
  { step: 26, note: NOTE.F2, accent: true, gate: 0.60 },
  { step: 27, note: NOTE.C3, accent: true, slide: true, gate: 0.94 },
  { step: 29, note: NOTE.Ab2, accent: true, gate: 0.58 },
  { step: 30, note: NOTE.G2, slide: true, gate: 0.92 },
  { step: 31, note: NOTE.F2, accent: true, gate: 0.62 },
];

/**
 * Returns 6 progressive Boris Brejcha ("Purple Noise") T-8 patterns:
 *  [0] Intro Minimal    (16 steps) — surgical kick + swinging hats + deep F1 pulse
 *  [1] Perc Groove      (16 steps) — dry HC/SD + minimal TOMs + rolling bar-1 303
 *  [2] Build Roll       (16 steps) — rising double-step SD/TOM roll + Fm 303 tension + Motion sweep
 *  [3] Drop 1 Rolling   (32 steps) — full Fm->Db->Bbm->F 32-step rolling groove + Motion lift
 *  [4] Drop 2B Climax   (32 steps) — peak climax with ghost kicks, tribal TOMs & C3 303 climb
 *  [5] Mask Breakdown   (16 steps) — beatless hypnotic minimal hats + muted resonant Fm ostinato
 */
export function buildBrejchaPatterns(): Pattern[] {
  // [0] Intro Minimal
  const intro = createBrejchaBasePattern("BREJCHA Intro", 16);
  applyDrumHits(intro, [...fourOnFloorBd(16), ...minimalHats(16, false)]);
  applyBassHits(intro, [
    { step: 2, note: NOTE.F1, gate: 0.50 },
    { step: 6, note: NOTE.F1, gate: 0.50 },
    { step: 10, note: NOTE.Db2, gate: 0.50 },
    { step: 14, note: NOTE.C2, gate: 0.52 },
  ]);
  intro.bass.cutoff = 0.28;
  intro.bass.resonance = 0.56;

  // [1] Perc Groove
  const groove = createBrejchaBasePattern("BREJCHA Groove", 16);
  applyDrumHits(groove, [
    ...fourOnFloorBd(16),
    ...minimalHats(16, false),
    ...minimalBackbeat(16),
    { track: "TOM", step: 7, velocity: 0.78 },
    { track: "TOM", step: 14, accent: true, velocity: 0.84 },
  ]);
  applyBassHits(groove, BREJCHA_BASS_BAR1);
  groove.motion_steps[10] = { cutoff: 0.48, resonance: 0.70 };
  groove.motion_steps[14] = { cutoff: 0.54, resonance: 0.74, delay_level: 0.42 };
  groove.motion_steps[15] = { cutoff: 0.40, resonance: 0.64, delay_level: 0.34 };

  // [2] Build Roll
  const buildRoll = createBrejchaBasePattern("BREJCHA Build", 16);
  applyDrumHits(buildRoll, [
    { track: "BD", step: 0, velocity: 0.95, accent: true },
    { track: "BD", step: 4, velocity: 0.90 },
    { track: "BD", step: 8, velocity: 0.92 },
    ...minimalHats(16, true),
    { track: "SD", step: 4, velocity: 0.66 },
    { track: "SD", step: 8, velocity: 0.74 },
    { track: "SD", step: 10, velocity: 0.78 },
    { track: "SD", step: 12, velocity: 0.84, sub_step: "double" },
    { track: "SD", step: 13, velocity: 0.88, sub_step: "double" },
    { track: "SD", step: 14, velocity: 0.94, accent: true, sub_step: "double" },
    { track: "SD", step: 15, velocity: 1.0, accent: true, sub_step: "flam" },
    { track: "HC", step: 12, velocity: 0.86 },
    { track: "HC", step: 14, velocity: 0.92, accent: true },
    { track: "TOM", step: 11, velocity: 0.82 },
    { track: "TOM", step: 13, velocity: 0.88 },
    { track: "TOM", step: 15, velocity: 0.94, accent: true },
  ]);
  applyBassHits(buildRoll, [
    { step: 0, note: NOTE.F2, accent: true },
    { step: 2, note: NOTE.F2 },
    { step: 4, note: NOTE.Ab2, accent: true },
    { step: 6, note: NOTE.Ab2 },
    { step: 8, note: NOTE.Bb2, accent: true, slide: true },
    { step: 10, note: NOTE.C3, accent: true },
    { step: 12, note: NOTE.C3, accent: true },
    { step: 13, note: NOTE.Db3, slide: true },
    { step: 14, note: NOTE.Eb3, accent: true, slide: true },
    { step: 15, note: NOTE.F3, accent: true },
  ]);
  buildRoll.motion_steps[0] = { cutoff: 0.44, resonance: 0.68, delay_level: 0.36 };
  buildRoll.motion_steps[4] = { cutoff: 0.54, resonance: 0.74, delay_level: 0.42 };
  buildRoll.motion_steps[8] = { cutoff: 0.66, resonance: 0.80, delay_level: 0.48 };
  buildRoll.motion_steps[12] = { cutoff: 0.78, resonance: 0.86, delay_level: 0.56, reverb_level: 0.44 };
  buildRoll.motion_steps[15] = { cutoff: 0.86, resonance: 0.90, delay_level: 0.62, reverb_level: 0.50 };

  // [3] Drop 1 Rolling (32-step signature Fm -> Db -> Bbm -> F)
  const drop1 = createBrejchaBasePattern("BREJCHA Drop 1", 32);
  applyDrumHits(drop1, [
    ...fourOnFloorBd(32),
    ...minimalHats(32, true),
    ...minimalBackbeat(32),
    { track: "TOM", step: 7, velocity: 0.78 },
    { track: "TOM", step: 14, velocity: 0.82 },
    { track: "TOM", step: 22, accent: true, velocity: 0.84 },
    { track: "TOM", step: 29, velocity: 0.80 },
    { track: "TOM", step: 31, accent: true, velocity: 0.88 },
  ]);
  applyBassHits(drop1, [...BREJCHA_BASS_BAR1, ...BREJCHA_BASS_BAR2]);
  // Lush Joker Mask dark minor pad bed + iconic stereo High-Tech Minimal FM pluck
  drop1.chord_synth = {
    ...defaultChordSynthParams(),
    chord_type: "minor",
    shape: 0.38,
    cutoff: 0.4,
    resonance: 0.24,
    decay: 0.72,
    sidechain: 0.65,
    level: 0.48,
    delay_send: 0.36,
    reverb_send: 0.5,
    muted: false,
  };
  applyChordHits(drop1, [
    { step: 0, note: NOTE.F2, velocity: 0.86, accent: true },
    { step: 8, note: NOTE.Db2, velocity: 0.82 },
    { step: 16, note: NOTE.Bb1, velocity: 0.86, accent: true },
    { step: 24, note: NOTE.C2, velocity: 0.84 },
  ]);
  drop1.lead_synth = {
    ...defaultLeadSynthParams(),
    engine: "fm_pluck",
    timbre: 0.62,
    cutoff: 0.7,
    decay: 0.3,
    drive: 0.22,
    sidechain: 0.58,
    level: 0.54,
    delay_send: 0.62,
    reverb_send: 0.36,
    muted: false,
  };
  applyLeadHits(drop1, BREJCHA_LEAD_PLUCK_32);
  drop1.rhythm_accent_steps ??= Array(32).fill(false);
  for (const s of [0, 4, 8, 12, 16, 20, 24, 28, 30]) {
    drop1.rhythm_accent_steps[s] = true;
  }
  drop1.motion_steps[0] = { cutoff: 0.42, resonance: 0.66 };
  drop1.motion_steps[16] = { cutoff: 0.48, resonance: 0.70 };
  drop1.motion_steps[24] = { cutoff: 0.58, resonance: 0.74, delay_level: 0.42 };
  drop1.motion_steps[28] = { cutoff: 0.66, resonance: 0.78, delay_level: 0.48 };
  drop1.motion_steps[31] = { cutoff: 0.44, resonance: 0.66, delay_level: 0.34 };

  // [4] Drop 2B Climax (32-step high-energy High-Tech Minimal peak)
  const drop2Peak = createBrejchaBasePattern("BREJCHA Climax", 32);
  applyDrumHits(drop2Peak, [
    ...fourOnFloorBd(32),
    { track: "BD", step: 30, velocity: 0.84 },
    { track: "BD", step: 31, velocity: 0.96, accent: true },
    ...minimalHats(32, true),
    ...minimalBackbeat(32),
    { track: "HC", step: 30, velocity: 0.74 },
    { track: "SD", step: 31, velocity: 0.84, accent: true, sub_step: "double" },
    { track: "TOM", step: 3, velocity: 0.74 },
    { track: "TOM", step: 7, velocity: 0.82 },
    { track: "TOM", step: 11, velocity: 0.76 },
    { track: "TOM", step: 14, accent: true, velocity: 0.88 },
    { track: "TOM", step: 19, velocity: 0.78 },
    { track: "TOM", step: 22, accent: true, velocity: 0.88 },
    { track: "TOM", step: 27, velocity: 0.82 },
    { track: "TOM", step: 30, accent: true, velocity: 0.92 },
  ]);
  applyBassHits(drop2Peak, [...BREJCHA_BASS_BAR1, ...BREJCHA_BASS_BAR2_CLIMAX]);
  drop2Peak.bass.cutoff = 0.52;
  drop2Peak.bass.resonance = 0.74;
  drop2Peak.bass.overdrive_send = 0.54;
  // Peak climax dark minor pad + elevated FM pluck motif
  drop2Peak.chord_synth = {
    ...defaultChordSynthParams(),
    chord_type: "minor",
    shape: 0.42,
    cutoff: 0.48,
    resonance: 0.28,
    decay: 0.76,
    sidechain: 0.65,
    level: 0.5,
    delay_send: 0.4,
    reverb_send: 0.54,
    muted: false,
  };
  applyChordHits(drop2Peak, [
    { step: 0, note: NOTE.F2, velocity: 0.9, accent: true },
    { step: 8, note: NOTE.Db2, velocity: 0.86 },
    { step: 16, note: NOTE.Bb1, velocity: 0.9, accent: true },
    { step: 24, note: NOTE.C2, velocity: 0.88, accent: true },
  ]);
  drop2Peak.lead_synth = {
    ...defaultLeadSynthParams(),
    engine: "fm_pluck",
    timbre: 0.68,
    cutoff: 0.78,
    decay: 0.32,
    drive: 0.28,
    sidechain: 0.58,
    level: 0.56,
    delay_send: 0.66,
    reverb_send: 0.4,
    muted: false,
  };
  applyLeadHits(drop2Peak, [
    ...BREJCHA_LEAD_PLUCK_32,
    { step: 13, note: NOTE.Ab3, velocity: 0.84 },
    { step: 21, note: NOTE.Db4, velocity: 0.86 },
    { step: 29, note: NOTE.Ab3, velocity: 0.88, accent: true },
  ]);
  drop2Peak.rhythm_accent_steps ??= Array(32).fill(false);
  for (const s of [0, 4, 8, 12, 16, 20, 24, 28, 30, 31]) {
    drop2Peak.rhythm_accent_steps[s] = true;
  }
  drop2Peak.motion_steps[0] = { cutoff: 0.50, resonance: 0.72 };
  drop2Peak.motion_steps[12] = { cutoff: 0.62, resonance: 0.78, delay_level: 0.44 };
  drop2Peak.motion_steps[20] = { cutoff: 0.70, resonance: 0.82, delay_level: 0.50 };
  drop2Peak.motion_steps[28] = { cutoff: 0.78, resonance: 0.86, delay_level: 0.54, reverb_level: 0.40 };
  drop2Peak.motion_steps[31] = { cutoff: 0.52, resonance: 0.72, delay_level: 0.36, reverb_level: 0.30 };

  // [5] Mask Breakdown (16-step beatless atmospheric groove — NO kick/snare/clap)
  const breakdown = createBrejchaBasePattern("BREJCHA Break", 16);
  applyDrumHits(breakdown, [
    { track: "CH", step: 2, velocity: 0.54 },
    { track: "CH", step: 6, velocity: 0.48 },
    { track: "CH", step: 10, velocity: 0.56 },
    { track: "CH", step: 14, velocity: 0.52 },
    { track: "OH", step: 6, velocity: 0.46 },
    { track: "OH", step: 14, velocity: 0.54 },
    { track: "TOM", step: 15, velocity: 0.64 },
  ]);
  applyBassHits(breakdown, [
    { step: 0, note: NOTE.F2, accent: true, gate: 0.72 },
    { step: 3, note: NOTE.Ab2, gate: 0.62 },
    { step: 6, note: NOTE.C3, accent: true, slide: true, gate: 0.90 },
    { step: 8, note: NOTE.Db2, gate: 0.70 },
    { step: 11, note: NOTE.F2, gate: 0.62 },
    { step: 14, note: NOTE.Eb2, slide: true, gate: 0.88 },
  ]);
  breakdown.bass.cutoff = 0.30;
  breakdown.bass.resonance = 0.72;
  breakdown.fx.reverb_level = 0.52;
  breakdown.fx.delay_level = 0.48;
  // Lush Joker Mask dark pad + hypnotic filtered stereo FM pluck
  breakdown.chord_synth = {
    ...defaultChordSynthParams(),
    chord_type: "minor",
    shape: 0.36,
    cutoff: 0.38,
    resonance: 0.26,
    decay: 0.86,
    sidechain: 0.65,
    level: 0.54,
    delay_send: 0.44,
    reverb_send: 0.66,
    muted: false,
  };
  applyChordHits(breakdown, [
    { step: 0, note: NOTE.F2, velocity: 0.88, accent: true },
    { step: 4, note: NOTE.Db2, velocity: 0.82 },
    { step: 8, note: NOTE.Bb1, velocity: 0.86, accent: true },
    { step: 12, note: NOTE.C2, velocity: 0.84 },
  ]);
  breakdown.lead_synth = {
    ...defaultLeadSynthParams(),
    engine: "fm_pluck",
    timbre: 0.54,
    cutoff: 0.56,
    decay: 0.4,
    drive: 0.16,
    sidechain: 0.58,
    level: 0.5,
    delay_send: 0.68,
    reverb_send: 0.52,
    muted: false,
  };
  applyLeadHits(breakdown, [
    { step: 2, note: NOTE.F3, velocity: 0.82 },
    { step: 3, note: NOTE.C4, velocity: 0.88, accent: true },
    { step: 6, note: NOTE.Ab3, velocity: 0.82 },
    { step: 7, note: NOTE.F4, velocity: 0.9, accent: true },
    { step: 10, note: NOTE.Db4, velocity: 0.88, accent: true },
    { step: 11, note: NOTE.Ab3, velocity: 0.8 },
    { step: 14, note: NOTE.Eb4, velocity: 0.9, accent: true },
    { step: 15, note: NOTE.C4, velocity: 0.84 },
  ]);

  return [intro, groove, buildRoll, drop1, drop2Peak, breakdown].map((p) => normalizePattern(p));
}

// ============================================================================
// DETERMINISTIC STEREO PCM LAYER SYNTHESIZERS (125 BPM · F Minor · NO SAMPLER)
// Each sound lives on its own Song Studio audio layer across distinct bars.
// ============================================================================

export interface BrejchaStereoPcm {
  samplesL: Float32Array;
  samplesR: Float32Array;
}

function safeSampleRate(sampleRate: number): number {
  return Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 48000;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeStereoPcm(
  samplesL: Float32Array,
  samplesR: Float32Array,
  sr: number,
  fadeMs = 8
): BrejchaStereoPcm {
  const n = samplesL.length;
  const fadeSamples = Math.min(Math.floor(n / 4), Math.max(16, Math.round((fadeMs / 1000) * sr)));
  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < fadeSamples) {
      env = i / fadeSamples;
    } else if (i >= n - fadeSamples) {
      env = (n - 1 - i) / fadeSamples;
    }
    const l = Number.isFinite(samplesL[i]) ? samplesL[i] * env : 0;
    const r = Number.isFinite(samplesR[i]) ? samplesR[i] * env : 0;
    samplesL[i] = Math.max(-0.95, Math.min(0.95, l));
    samplesR[i] = Math.max(-0.95, Math.min(0.95, r));
  }
  return { samplesL, samplesR };
}

/**
 * Layer 1 (2 bars @ 125 BPM): Clean sidechain-pumped High-Tech Minimal sub-bass pulse
 * following Fm -> Db -> Bbm -> F with warm low-passed harmonic body.
 */
export function synthBrejchaSubPulsePcm(sampleRate: number): BrejchaStereoPcm {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / BREJCHA_BPM) * 4;
  const beatSec = barSec / 4;
  const totalSamples = Math.max(1, Math.round(barSec * 2 * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);

  // 4 half-bar chord roots: F1 -> Db1(37-12=25 -> use Db2/2=34.65? keep clean 43.65/51.91/58.27/43.65 Hz)
  const rootHzByHalfBar = [
    midiToHz(NOTE.F1), // 43.65 Hz (Fm)
    midiToHz(NOTE.Db2) * 0.5, // 34.65 Hz -> blend octave up for punch
    midiToHz(NOTE.Bb1), // 58.27 Hz (Bbm)
    midiToHz(NOTE.F1), // 43.65 Hz (Fm)
  ];

  let phase = 0;
  let phase2 = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const halfBarIdx = Math.min(3, Math.floor(t / (barSec * 0.5)));
    const f0 = halfBarIdx === 1 ? midiToHz(NOTE.Db2) * 0.75 : rootHzByHalfBar[halfBarIdx];
    const fundamental = halfBarIdx === 1 ? midiToHz(NOTE.Db2) : f0;
    const beatPos = (t % beatSec) / beatSec;

    // Surgical sidechain duck on kick transient, bloom on off-beat
    const duck = Math.min(1, Math.max(0, (beatPos - 0.12) / 0.22));
    const tail = Math.exp(-Math.max(0, beatPos - 0.36) * 2.1);
    const env = duck * duck * tail;

    phase += (2 * Math.PI * fundamental) / sr;
    phase2 += (2 * Math.PI * fundamental * 2) / sr;

    const sub = Math.sin(phase) * 0.78 + Math.sin(phase2) * 0.16;
    const val = Math.tanh(sub * 1.25) * env * 0.76;
    samplesL[i] = val;
    samplesR[i] = val * 0.99;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 10);
}

/**
 * Layer 2 (2 bars @ 125 BPM): Dedicated separated Rolling 303 Bassline (Fm -> Db -> Bbm -> F)
 * with resonant low-pass envelope per 16th note, ideal for independent mixing & Time-Stretch Warp.
 */
export function synthBrejchaRolling303Pcm(sampleRate: number): BrejchaStereoPcm {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / BREJCHA_BPM) * 4;
  const stepSec = barSec / 16;
  const totalSamples = Math.max(1, Math.round(barSec * 2 * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);

  // 32-step sequence (0 = rest on kick beats)
  const seq: (number | null)[] = [
    null, NOTE.F1, NOTE.F1, NOTE.F2,
    null, NOTE.F1, NOTE.C2, NOTE.Ab2,
    null, NOTE.Db2, NOTE.Db2, NOTE.Ab2,
    null, NOTE.Db2, NOTE.F2, NOTE.Eb2,
    null, NOTE.Bb1, NOTE.Bb1, NOTE.F2,
    null, NOTE.Bb1, NOTE.Db2, NOTE.F2,
    null, NOTE.F1, NOTE.C2, NOTE.Ab2,
    null, NOTE.G2, NOTE.F2, NOTE.Eb2,
  ];

  let phase = 0;
  let lp = 0;
  let bp = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const stepIdx = Math.min(31, Math.floor(t / stepSec));
    const localT = t - stepIdx * stepSec;
    const midi = seq[stepIdx];

    let raw = 0;
    let cutoffHz = 280;
    let amp = 0;

    if (midi !== null) {
      const freq = midiToHz(midi);
      phase = (phase + freq / sr) % 1;
      const isAccent = stepIdx % 4 === 2 || stepIdx % 4 === 3;
      const decay = Math.exp(-localT * (isAccent ? 11.5 : 15.0));
      const saw = 2 * phase - 1;
      const subSq = phase < 0.5 ? 0.35 : -0.35;
      raw = saw * 0.72 + subSq * 0.28;
      cutoffHz = 260 + decay * (isAccent ? 2400 : 1250);
      amp = decay * (isAccent ? 0.88 : 0.66);
    }

    const f = Math.min(0.65, (2 * Math.PI * cutoffHz) / sr);
    const q = 0.56;
    const hp = raw - lp - q * bp;
    bp += f * hp;
    lp += f * bp;

    const shaped = Math.tanh((lp + bp * 0.35) * 1.65) * amp * 0.78;
    const stereoWidth = Math.sin(2 * Math.PI * 0.25 * t) * 0.08;
    samplesL[i] = shaped * (1 + stereoWidth);
    samplesR[i] = shaped * (1 - stereoWidth);
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 8);
}

/**
 * Layer 3 (4 bars @ 125 BPM): Signature Boris Brejcha High-Tech Minimal Stereo Pluck Arp
 * cycling Fm -> Db -> Bbm -> C/Fm with dotted-16th ping-pong delay tail.
 */
export function synthBrejchaPluckArpPcm(sampleRate: number): BrejchaStereoPcm {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / BREJCHA_BPM) * 4;
  const stepSec = barSec / 16;
  const totalSamples = Math.max(1, Math.round(barSec * 4 * sr));
  const dryL = new Float32Array(totalSamples);
  const dryR = new Float32Array(totalSamples);

  // 4-bar High-Tech Minimal pluck motifs (16 steps per bar)
  const barPatterns: (number | null)[][] = [
    // Bar 1: Fm9 hypnotic syncopation
    [
      NOTE.F3, null, NOTE.Ab3, NOTE.C4,
      null, NOTE.Ab3, NOTE.F3, null,
      NOTE.Eb4, null, NOTE.C4, NOTE.Ab3,
      null, NOTE.F3, NOTE.Ab3, NOTE.C4,
    ],
    // Bar 2: DbMaj7 lift
    [
      NOTE.Db3, null, NOTE.F3, NOTE.Ab3,
      null, NOTE.C4, NOTE.Ab3, null,
      NOTE.F3, null, NOTE.Ab3, NOTE.C4,
      null, NOTE.Db3, NOTE.F3, NOTE.Ab3,
    ],
    // Bar 3: Bbm9 dark tension
    [
      NOTE.Bb2, null, NOTE.Db3, NOTE.F3,
      null, NOTE.Ab3, NOTE.F3, null,
      NOTE.C4, null, NOTE.Ab3, NOTE.F3,
      null, NOTE.Db3, NOTE.F3, NOTE.Ab3,
    ],
    // Bar 4: C / Fm resolution turnaround
    [
      NOTE.C3, null, NOTE.F3, NOTE.Ab3,
      null, NOTE.C4, NOTE.Eb4, null,
      NOTE.C4, null, NOTE.Ab3, NOTE.G2 + 12,
      null, NOTE.F3, NOTE.Eb3, NOTE.C3,
    ],
  ];

  let phaseA = 0;
  let phaseB = 0;
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const globalStep = Math.min(63, Math.floor(t / stepSec));
    const barIdx = Math.floor(globalStep / 16);
    const stepInBar = globalStep % 16;
    const localT = t - globalStep * stepSec;
    const midi = barPatterns[barIdx][stepInBar];

    let sigL = 0;
    let sigR = 0;
    let cutHz = 650;

    if (midi !== null) {
      const freq = midiToHz(midi);
      phaseA = (phaseA + freq / sr) % 1;
      phaseB = (phaseB + (freq * 1.0045) / sr) % 1;
      const env = Math.min(1, localT / 0.004) * Math.exp(-localT * 13.5);
      const triA = 1 - 4 * Math.abs(phaseA - 0.5);
      const sawB = 2 * phaseB - 1;
      const body = triA * 0.55 + sawB * 0.45;
      const pan = stepInBar % 2 === 0 ? -0.28 : 0.28;
      sigL = body * env * (1 - pan * 0.5);
      sigR = body * env * (1 + pan * 0.5);
      cutHz = 480 + env * 3600;
    }

    const alpha = Math.min(0.75, (2 * Math.PI * cutHz) / sr);
    lpL += alpha * (sigL - lpL);
    lpR += alpha * (sigR - lpR);
    dryL[i] = lpL * 0.72;
    dryR[i] = lpR * 0.72;
  }

  // Built-in dotted-16th stereo ping-pong delay for lush High-Tech Minimal space
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  const delaySamplesL = Math.max(1, Math.round(stepSec * 1.5 * sr));
  const delaySamplesR = Math.max(1, Math.round(stepSec * 3.0 * sr));

  for (let i = 0; i < totalSamples; i++) {
    const tapL = i >= delaySamplesL ? samplesR[i - delaySamplesL] * 0.42 : 0;
    const tapR = i >= delaySamplesR ? samplesL[i - delaySamplesR] * 0.36 : 0;
    samplesL[i] = Math.tanh((dryL[i] + tapL) * 1.15) * 0.78;
    samplesR[i] = Math.tanh((dryR[i] + tapR) * 1.15) * 0.78;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 12);
}

/**
 * Layer 4 (4 bars @ 125 BPM): Joker Mask Dark Atmospheric Pad in F Minor
 * (slow stereo detuned voices F2 + C3 + Ab3 + Eb4 with breathing filter sweep).
 */
export function synthBrejchaMaskPadPcm(sampleRate: number): BrejchaStereoPcm {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / BREJCHA_BPM) * 4;
  const totalSamples = Math.max(1, Math.round(barSec * 4 * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);

  const chordVoices = [
    { hz: midiToHz(NOTE.F2), gain: 0.34, detune: -0.004 },
    { hz: midiToHz(NOTE.C3), gain: 0.28, detune: 0.005 },
    { hz: midiToHz(NOTE.Ab3), gain: 0.24, detune: -0.007 },
    { hz: midiToHz(NOTE.Eb4), gain: 0.16, detune: 0.008 },
  ];

  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const progress = i / totalSamples;
    const breathe = 0.65 + 0.35 * Math.sin(2 * Math.PI * progress);
    const cutHz = 420 + 680 * (0.5 - 0.5 * Math.cos(2 * Math.PI * progress));
    const alpha = Math.min(0.45, (2 * Math.PI * cutHz) / sr);

    let rawL = 0;
    let rawR = 0;
    for (let v = 0; v < chordVoices.length; v++) {
      const voice = chordVoices[v];
      const fL = voice.hz * (1 + voice.detune);
      const fR = voice.hz * (1 - voice.detune);
      const pL = (t * fL) % 1;
      const pR = (t * fR) % 1;
      rawL += ((2 * pL - 1) * 0.5 + Math.sin(2 * Math.PI * fL * t) * 0.5) * voice.gain;
      rawR += ((2 * pR - 1) * 0.5 + Math.sin(2 * Math.PI * fR * t) * 0.5) * voice.gain;
    }

    lpL += alpha * (rawL - lpL);
    lpR += alpha * (rawR - lpR);
    samplesL[i] = Math.tanh(lpL * 1.2) * breathe * 0.68;
    samplesR[i] = Math.tanh(lpR * 1.2) * breathe * 0.68;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 24);
}

/**
 * Layer 5A (4 bars @ 125 BPM): Surgical High-Tech Minimal Tension Riser
 * combining sweeping white noise + ascending F2->F4 harmonic shimmer.
 */
export function synthBrejchaRiserPcm(sampleRate: number): BrejchaStereoPcm {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / BREJCHA_BPM) * 4;
  const totalSamples = Math.max(1, Math.round(barSec * 4 * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  const rand = createRng(0xb0415f01);

  let phase = 0;
  let lpL = 0;
  let lpR = 0;
  let prevL = 0;
  let prevR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const u = i / totalSamples; // 0 -> 1
    const rise = u * u;
    const toneHz = midiToHz(NOTE.F2) * Math.pow(4, u);
    phase += (2 * Math.PI * toneHz) / sr;

    const nL = rand() * 2 - 1;
    const nR = rand() * 2 - 1;
    const hpL = nL - prevL * 0.94;
    const hpR = nR - prevR * 0.94;
    prevL = nL;
    prevR = nR;

    const cutHz = 350 + rise * 7800;
    const alpha = Math.min(0.82, (2 * Math.PI * cutHz) / sr);
    lpL += alpha * (hpL - lpL);
    lpR += alpha * (hpR - lpR);

    const pulse = 0.72 + 0.28 * Math.sin(2 * Math.PI * (2 + rise * 10) * (i / sr));
    const synthTone = Math.sin(phase) * 0.22 * rise;
    samplesL[i] = Math.tanh((lpL * 0.65 * rise + synthTone) * pulse) * 0.82;
    samplesR[i] = Math.tanh((lpR * 0.65 * rise + synthTone) * pulse) * 0.82;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 6);
}

/**
 * Layer 5B (1 bar @ 125 BPM): Punchy Drop Impact (F1 sub-boom + dark air splash).
 */
export function synthBrejchaImpactPcm(sampleRate: number): BrejchaStereoPcm {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / BREJCHA_BPM) * 4;
  const totalSamples = Math.max(1, Math.round(barSec * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  const rand = createRng(0xb0415a09);

  let phase = 0;
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const subFreq = 43.65 + 95 * Math.exp(-t * 14);
    phase += (2 * Math.PI * subFreq) / sr;
    const subEnv = Math.exp(-t * 2.8);
    const sub = Math.sin(phase) * subEnv * 0.82;

    const noiseEnv = Math.exp(-t * 3.6);
    const alpha = Math.min(0.6, (2 * Math.PI * (2600 * Math.exp(-t * 2.4) + 320)) / sr);
    lpL += alpha * ((rand() * 2 - 1) - lpL);
    lpR += alpha * ((rand() * 2 - 1) - lpR);

    samplesL[i] = Math.tanh((sub + lpL * noiseEnv * 0.58) * 1.18) * 0.88;
    samplesR[i] = Math.tanh((sub + lpR * noiseEnv * 0.58) * 1.18) * 0.88;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 4);
}

/**
 * Layer 6 (2 bars @ 125 BPM): Crisp High-Tech Minimal Glitch & Micro-Percussion Top Loop
 * (high-passed polyrhythmic rim clicks, panned ticks & subtle swung shaker).
 */
export function synthBrejchaMinimalTopPcm(sampleRate: number): BrejchaStereoPcm {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / BREJCHA_BPM) * 4;
  const stepSec = barSec / 16;
  const totalSamples = Math.max(1, Math.round(barSec * 2 * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  const rand = createRng(0xb0415c16);

  // Polyrhythmic minimal click accents across 32 steps
  const clickSteps = new Set([2, 5, 7, 11, 14, 18, 21, 23, 26, 29, 31]);
  let prevN = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const stepIdx = Math.min(31, Math.floor(t / stepSec));
    const localT = t - stepIdx * stepSec;

    // Subtle 16th swung shaker bed
    const n = rand() * 2 - 1;
    const hpN = n - prevN * 0.92;
    prevN = n;
    const shakerEnv = Math.exp(-localT * (stepIdx % 2 === 1 ? 38 : 26)) * (stepIdx % 4 === 2 ? 0.32 : 0.16);

    let click = 0;
    let pan = 0;
    if (clickSteps.has(stepIdx)) {
      const freq = stepIdx % 3 === 0 ? 1850 : stepIdx % 2 === 0 ? 2450 : 1420;
      const cEnv = Math.exp(-localT * 65);
      click = (Math.sin(2 * Math.PI * freq * localT) * 0.65 + hpN * 0.35) * cEnv * 0.72;
      pan = stepIdx % 2 === 0 ? -0.45 : 0.45;
    }

    const l = hpN * shakerEnv * 0.85 + click * (1 - pan * 0.5);
    const r = hpN * shakerEnv * 0.85 + click * (1 + pan * 0.5);
    samplesL[i] = Math.tanh(l * 1.2) * 0.76;
    samplesR[i] = Math.tanh(r * 1.2) * 0.76;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 6);
}

// ============================================================================
// COMPLETE 64-BAR MULTI-LAYER ARRANGEMENT (6 SEPARATED AUDIO LAYERS + T-8 + FX)
// ============================================================================

export interface BrejchaBufferIds {
  subPulse: number;
  rolling303: number;
  pluckArp: number;
  maskPad: number;
  riser: number;
  impact: number;
  minimalTop: number;
}

const MUTE_SD_HC = (1 << 1) | (1 << 3);

export function buildBrejchaFullArrangement(
  basePatternIndex: number,
  bufferIds: BrejchaBufferIds
): SongArrangement {
  const base = Math.max(0, Math.min(58, Math.floor(basePatternIndex)));
  const tracks = createDefaultSongTracks();

  tracks[0] = {
    ...tracks[0],
    name: "Layer 1 · Sub-Bass Pulse Fm",
    level: 0.78,
    filter: -0.60,
    sidechain: 0.85,
    fx_send: 0.06,
  };
  tracks[1] = {
    ...tracks[1],
    name: "Layer 2 · Rolling 303 Acid",
    level: 0.76,
    filter: 0.10,
    sidechain: 0.66,
    fx_send: 0.42,
  };
  tracks[2] = {
    ...tracks[2],
    name: "Layer 3 · High-Tech Pluck Arp",
    level: 0.74,
    filter: 0.24,
    sidechain: 0.54,
    fx_send: 0.48,
  };
  tracks[3] = {
    ...tracks[3],
    name: "Layer 4 · Joker Mask Pad",
    level: 0.62,
    filter: 0.16,
    sidechain: 0.62,
    fx_send: 0.64,
  };
  tracks[4] = {
    ...tracks[4],
    name: "Layer 5 · Risers & Impacts",
    level: 0.80,
    filter: 0.0,
    sidechain: 0.20,
    fx_send: 0.52,
  };
  tracks[5] = {
    ...tracks[5],
    name: "Layer 6 · Minimal Glitch Top",
    level: 0.68,
    filter: 0.42,
    sidechain: 0.34,
    fx_send: 0.30,
  };

  let nextPatId = 1;
  const pat = (
    start_bar: number,
    length_bars: number,
    offset: number,
    title: string,
    opts?: { drum_mute_mask?: number; bass_muted?: boolean }
  ): SongPatternClip => {
    const pattern_index = base + offset;
    return {
      id: nextPatId++,
      start_bar,
      length_bars,
      pattern_index,
      muted: false,
      drum_mute_mask: opts?.drum_mute_mask ?? 0,
      bass_muted: opts?.bass_muted ?? false,
      label: `${patternCode(pattern_index)} · ${title}`,
    };
  };

  // T-8 Pattern timeline across 64 bars
  const pattern_clips: SongPatternClip[] = [
    pat(0, 4, 0, "Intro Minimal", { drum_mute_mask: MUTE_SD_HC, bass_muted: true }),
    pat(4, 2, 1, "Perc Groove", { bass_muted: true }),
    pat(6, 2, 2, "Build Roll 1"),
    pat(8, 8, 3, "Drop 1 Rolling"),
    pat(16, 8, 4, "Drop 1B Pluck"),
    pat(24, 4, 5, "Mask Break"),
    // Bars 29..32 (28..32) intentionally clear in T-8: pure Pluck Arp + Mask Pad breakdown!
    pat(32, 4, 2, "Build Roll 2"),
    pat(36, 8, 3, "Drop 2 Rolling"),
    pat(44, 12, 4, "Drop 2B Climax"),
    pat(56, 4, 1, "Outro Groove", { bass_muted: true }),
    pat(60, 4, 0, "Outro Mix-Out", { drum_mute_mask: MUTE_SD_HC, bass_muted: true }),
  ];

  let nextAudioId = 1;
  const audio_clips: SongAudioClip[] = [
    // Layer 1 (track 0): Sub-Bass Pulse Fm — enters bar 5, drops out in breakdown, drives both drops
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.subPulse,
      start_bar: 4,
      length_bars: 4,
      gain: 0.84,
      muted: false,
      loop_buffer: true,
      label: "Sub Pulse Build 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.subPulse,
      start_bar: 8,
      length_bars: 16,
      gain: 1.0,
      muted: false,
      loop_buffer: true,
      label: "Sub Pulse Drop 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.subPulse,
      start_bar: 36,
      length_bars: 20,
      gain: 1.0,
      muted: false,
      loop_buffer: true,
      label: "Sub Pulse Drop 2",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.subPulse,
      start_bar: 56,
      length_bars: 4,
      gain: 0.80,
      muted: false,
      loop_buffer: true,
      label: "Sub Pulse Outro",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },

    // Layer 2 (track 1): Rolling 303 Acid — enters bar 9 (Drop 1), doubles with Time-Stretch Warp in Climax
    {
      id: nextAudioId++,
      track_index: 1,
      buffer_id: bufferIds.rolling303,
      start_bar: 8,
      length_bars: 16,
      gain: 0.92,
      muted: false,
      loop_buffer: true,
      label: "Rolling 303 Drop 1",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 1,
      buffer_id: bufferIds.rolling303,
      start_bar: 36,
      length_bars: 8,
      gain: 0.96,
      muted: false,
      loop_buffer: true,
      label: "Rolling 303 Drop 2",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 1,
      buffer_id: bufferIds.rolling303,
      start_bar: 44,
      length_bars: 12,
      gain: 1.0,
      muted: false,
      loop_buffer: true,
      label: "Rolling 303 2x Warp Peak",
      playback_rate: 2.0,
      stretch_mode: "time_stretch",
      source_bars: 2,
    },

    // Layer 3 (track 2): High-Tech Pluck Arp — enters bar 17 (Drop 1B), carries Breakdown, peaks in Drop 2B
    {
      id: nextAudioId++,
      track_index: 2,
      buffer_id: bufferIds.pluckArp,
      start_bar: 16,
      length_bars: 8,
      gain: 0.90,
      muted: false,
      loop_buffer: true,
      label: "Pluck Arp Drop 1B",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 2,
      buffer_id: bufferIds.pluckArp,
      start_bar: 24,
      length_bars: 12,
      gain: 0.96,
      muted: false,
      loop_buffer: true,
      label: "Pluck Arp Breakdown",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 2,
      buffer_id: bufferIds.pluckArp,
      start_bar: 44,
      length_bars: 12,
      gain: 1.0,
      muted: false,
      loop_buffer: true,
      label: "Pluck Arp Climax",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 4,
    },

    // Layer 4 (track 3): Joker Mask Dark Pad — Intro (1-4), Breakdown+Build (25-36), Climax (45-56), Outro (61-64)
    {
      id: nextAudioId++,
      track_index: 3,
      buffer_id: bufferIds.maskPad,
      start_bar: 0,
      length_bars: 4,
      gain: 0.78,
      muted: false,
      loop_buffer: true,
      label: "Mask Pad Intro",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 3,
      buffer_id: bufferIds.maskPad,
      start_bar: 24,
      length_bars: 12,
      gain: 0.94,
      muted: false,
      loop_buffer: true,
      label: "Mask Pad Breakdown",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 3,
      buffer_id: bufferIds.maskPad,
      start_bar: 44,
      length_bars: 12,
      gain: 0.82,
      muted: false,
      loop_buffer: true,
      label: "Mask Pad Climax",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 3,
      buffer_id: bufferIds.maskPad,
      start_bar: 60,
      length_bars: 4,
      gain: 0.74,
      muted: false,
      loop_buffer: true,
      label: "Mask Pad Outro",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },

    // Layer 5 (track 4): Risers & Drop Impacts placed on exact phrase boundaries
    {
      id: nextAudioId++,
      track_index: 4,
      buffer_id: bufferIds.riser,
      start_bar: 4,
      length_bars: 4,
      gain: 0.88,
      muted: false,
      loop_buffer: false,
      label: "Riser Build 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 4,
      buffer_id: bufferIds.impact,
      start_bar: 8,
      length_bars: 1,
      gain: 0.96,
      muted: false,
      loop_buffer: false,
      label: "Impact Drop 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 1,
    },
    {
      id: nextAudioId++,
      track_index: 4,
      buffer_id: bufferIds.riser,
      start_bar: 32,
      length_bars: 4,
      gain: 0.95,
      muted: false,
      loop_buffer: false,
      label: "Riser Build 2",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 4,
      buffer_id: bufferIds.impact,
      start_bar: 36,
      length_bars: 1,
      gain: 1.0,
      muted: false,
      loop_buffer: false,
      label: "Impact Drop 2",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 1,
    },
    {
      id: nextAudioId++,
      track_index: 4,
      buffer_id: bufferIds.impact,
      start_bar: 44,
      length_bars: 1,
      gain: 0.86,
      muted: false,
      loop_buffer: false,
      label: "Impact Climax",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 1,
    },

    // Layer 6 (track 5): Minimal Glitch & Micro-Percussion Top Loop (Drop 1B, Drop 2, Outro)
    {
      id: nextAudioId++,
      track_index: 5,
      buffer_id: bufferIds.minimalTop,
      start_bar: 16,
      length_bars: 8,
      gain: 0.86,
      muted: false,
      loop_buffer: true,
      label: "Minimal Top Drop 1B",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 5,
      buffer_id: bufferIds.minimalTop,
      start_bar: 36,
      length_bars: 20,
      gain: 0.94,
      muted: false,
      loop_buffer: true,
      label: "Minimal Top Drop 2",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 5,
      buffer_id: bufferIds.minimalTop,
      start_bar: 56,
      length_bars: 4,
      gain: 0.72,
      muted: false,
      loop_buffer: true,
      label: "Minimal Top Outro",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
  ];

  // DROPS & DJ FX automation lane across 64 bars (no sampler, full Master DJ Stage power)
  let nextAutoId = 1;
  const automation_events: SongAutomationEvent[] = [
    // Build 1 (bars 5..8 -> Drop 1 at bar 9)
    {
      id: nextAutoId++,
      bar: 4,
      beat: 0,
      duration_bars: 4,
      label: "Filter ↑ Build 1",
      action: { kind: "set_master_filter", value: 0.66, ramp_bars: 4 },
    },
    {
      id: nextAutoId++,
      bar: 6,
      beat: 0,
      duration_bars: 2,
      label: "Kill Bass 1",
      action: {
        kind: "set_isolator",
        low: 0,
        mid: 1,
        high: 1,
        low_kill: true,
        mid_kill: false,
        high_kill: false,
      },
    },
    {
      id: nextAutoId++,
      bar: 6,
      beat: 0,
      duration_bars: 2,
      label: "Scene A→B Morph",
      action: { kind: "set_crossfader", value: 0.75, ramp_bars: 2 },
    },
    {
      id: nextAutoId++,
      bar: 7,
      beat: 3,
      duration_bars: 0.25,
      label: "Beat Repeat",
      action: { kind: "set_punch_in_fx", fx: "beat_repeat_eighth" },
    },
    {
      id: nextAutoId++,
      bar: 8,
      beat: 0,
      duration_bars: 0,
      label: "⚡ DROP 1",
      action: { kind: "trigger_drop_snapback", release_fx: "off" },
    },

    // Mask Breakdown (bars 25..36 -> Drop 2 at bar 37)
    {
      id: nextAutoId++,
      bar: 24,
      beat: 0,
      duration_bars: 8,
      label: "Mask Scene B",
      action: { kind: "set_crossfader", value: 0.85, ramp_bars: 4 },
    },
    {
      id: nextAutoId++,
      bar: 32,
      beat: 0,
      duration_bars: 4,
      label: "Filter ↑ Build 2",
      action: { kind: "set_master_filter", value: 0.72, ramp_bars: 4 },
    },
    {
      id: nextAutoId++,
      bar: 34,
      beat: 0,
      duration_bars: 2,
      label: "Kill Bass 2",
      action: {
        kind: "set_isolator",
        low: 0,
        mid: 1,
        high: 1,
        low_kill: true,
        mid_kill: false,
        high_kill: false,
      },
    },
    {
      id: nextAutoId++,
      bar: 35,
      beat: 3,
      duration_bars: 0.25,
      label: "Tape Stop",
      action: { kind: "set_punch_in_fx", fx: "tape_stop" },
    },
    {
      id: nextAutoId++,
      bar: 36,
      beat: 0,
      duration_bars: 0,
      label: "⚡ DROP 2",
      action: { kind: "trigger_drop_snapback", release_fx: "off" },
    },

    // Outro Mix-Out (bars 61..64)
    {
      id: nextAutoId++,
      bar: 60,
      beat: 0,
      duration_bars: 4,
      label: "Filter ↑ Outro",
      action: { kind: "set_master_filter", value: 0.62, ramp_bars: 4 },
    },
  ];

  return {
    name: "Purple Noise — Boris Brejcha (Full 64B)",
    total_bars: 64,
    loop_enabled: true,
    loop_start_bar: 0,
    loop_end_bar: 64,
    t8_muted: false,
    t8_solo: false,
    tracks,
    pattern_clips,
    audio_clips,
    automation_events,
  };
}

// ============================================================================
// GUIDED TUTORIAL STUDIO ACTION EXECUTOR (16-BAR LAYER-SEPARATED WORKFLOW)
// Keeps App.tsx thin and guarantees deterministic, conflict-free layer setup.
// ============================================================================

export type BrejchaTutorialStudioAction =
  | "setup_brejcha_arrangement"
  | "record_brejcha_sub_layer"
  | "record_brejcha_303_layer"
  | "make_unique_brejcha_layers"
  | "apply_brejcha_fx_regions"
  | "stretch_brejcha_layer2_warp"
  | "preview_brejcha_drop";

export interface BrejchaStudioActionDeps {
  activePatternIndex: number;
  activePattern: Pattern;
  sampleRate: number;
  applyStarterTemplate: (kind: "blank" | "club_drop") => void;
  setSongName: (name: string) => void;
  setTotalBars: (bars: number) => void;
  setLoopRegion: (enabled: boolean, start: number, end: number) => void;
  addPatternClip: (startBar: number, patternIndex: number, lengthBars?: number) => SongPatternClip;
  updatePatternClip: (id: number, patch: Partial<SongPatternClip>) => void;
  makePatternClipUnique: (id: number) => number | null;
  updateTrackParams: (
    trackIndex: number,
    patch: Partial<{ name: string; level: number; filter: number; sidechain: number; fx_send: number }>
  ) => void;
  importPcmAsAudioClip: (opts: {
    trackIndex: number;
    startBar: number;
    bars: number;
    samplesL: Float32Array;
    samplesR: Float32Array;
    sampleRate: number;
    loopBuffer?: boolean;
    label: string;
  }) => Promise<SongAudioClip>;
  updateAudioClip: (id: number, patch: Partial<SongAudioClip>) => void;
  deleteAudioClip?: (id: number) => void;
  stretchAudioClip: (id: number, lengthBars: number) => void;
  addAutomationEvent: (event: Omit<SongAutomationEvent, "id">) => SongAutomationEvent;
  deleteAutomationEvent: (id: number) => void;
  toggleSongMode: (enabled: boolean) => void;
  seekPosition: (barPos: number) => void;
  setStudioStatus: (msg: string) => void;
  arrangement: SongArrangement;
  configureDjForBrejcha: (sceneB: PerformanceScene) => void;
  setBassCutoffAndReso: (cutoff: number, resonance: number) => void;
  addClimaxKickFill: () => void;
  setPlaying: (playing: boolean) => void;
}

export function isBrejchaTutorialStudioAction(
  action: string
): action is BrejchaTutorialStudioAction {
  return (
    action === "setup_brejcha_arrangement" ||
    action === "record_brejcha_sub_layer" ||
    action === "record_brejcha_303_layer" ||
    action === "make_unique_brejcha_layers" ||
    action === "apply_brejcha_fx_regions" ||
    action === "stretch_brejcha_layer2_warp" ||
    action === "preview_brejcha_drop"
  );
}

export function executeBrejchaStudioAction(
  action: BrejchaTutorialStudioAction,
  deps: BrejchaStudioActionDeps
): void {
  const sr = safeSampleRate(deps.sampleRate);

  const stretchLayer2Warp = () => {
    const audioClips = deps.arrangement.audio_clips;
    const targetClip = audioClips.find((c) => c.track_index === 1) ?? audioClips[0];
    if (!targetClip) return;
    deps.updateAudioClip(targetClip.id, { stretch_mode: "time_stretch" });
    if (Math.abs(targetClip.playback_rate - 1) <= 0.01) {
      const nextLen = Math.min(8, Math.max(2, targetClip.length_bars * 2));
      deps.stretchAudioClip(targetClip.id, nextLen);
    }
  };

  if (action === "setup_brejcha_arrangement") {
    deps.configureDjForBrejcha(BREJCHA_SCENE_B);
    deps.applyStarterTemplate("blank");
    deps.setSongName("Purple Noise · Boris Brejcha");
    deps.setTotalBars(16);
    deps.setLoopRegion(true, 0, 16);
    const p0 = deps.activePatternIndex;

    const c1 = deps.addPatternClip(0, p0, 4);
    deps.updatePatternClip(c1.id, {
      label: "Intro Minimal",
      drum_mute_mask: MUTE_SD_HC,
      bass_muted: true,
    });
    const c2 = deps.addPatternClip(4, p0, 4);
    deps.updatePatternClip(c2.id, {
      label: "Groove Build",
      bass_muted: true,
    });
    const c3 = deps.addPatternClip(8, p0, 4);
    deps.updatePatternClip(c3.id, { label: "Drop 1 Rolling" });
    const c4 = deps.addPatternClip(12, p0, 4);
    deps.updatePatternClip(c4.id, { label: "Drop 1B Pluck" });

    deps.toggleSongMode(true);
    deps.setStudioStatus(
      "Estructura Boris Brejcha (16B): Intro (-SD/-HC/-303) → Groove (-303) → Drop 1 → Drop 1B"
    );
    return;
  }

  if (action === "record_brejcha_sub_layer") {
    for (const existing of deps.arrangement.audio_clips) {
      if (existing.track_index === 0) {
        deps.deleteAudioClip?.(existing.id);
      }
    }
    deps.updateTrackParams(0, {
      name: "Layer 1 · Sub-Bass Pulse Fm",
      filter: -0.60,
      sidechain: 0.85,
      level: 0.84,
      fx_send: 0.08,
    });
    const subPcm = synthBrejchaSubPulsePcm(sr);
    void deps
      .importPcmAsAudioClip({
        trackIndex: 0,
        startBar: 4,
        bars: 2,
        samplesL: subPcm.samplesL,
        samplesR: subPcm.samplesR,
        sampleRate: sr,
        loopBuffer: true,
        label: "Sub Pulse Fm (5–16)",
      })
      .then((clip) => {
        deps.updateAudioClip(clip.id, { length_bars: 12 });
      });
    deps.setStudioStatus("Layer 1 (Sub-Bass Pulse Fm) separado en compases 5–16 con FLT -60%");
    return;
  }

  if (action === "record_brejcha_303_layer") {
    for (const existing of deps.arrangement.audio_clips) {
      if (existing.track_index === 1) {
        deps.deleteAudioClip?.(existing.id);
      }
    }
    deps.updateTrackParams(1, {
      name: "Layer 2 · Rolling 303 Acid",
      filter: 0.10,
      sidechain: 0.66,
      level: 0.82,
      fx_send: 0.42,
    });
    const acidPcm = synthBrejchaRolling303Pcm(sr);
    void deps
      .importPcmAsAudioClip({
        trackIndex: 1,
        startBar: 8,
        bars: 2,
        samplesL: acidPcm.samplesL,
        samplesR: acidPcm.samplesR,
        sampleRate: sr,
        loopBuffer: true,
        label: "Rolling 303 (9–16)",
      })
      .then((clip) => {
        deps.updateAudioClip(clip.id, { length_bars: 8, stretch_mode: "time_stretch" });
      });
    deps.setStudioStatus("Layer 2 (Rolling 303 Acid) separado en compases 9–16");
    return;
  }

  if (action === "make_unique_brejcha_layers") {
    const clips = deps.arrangement.pattern_clips;
    const targetClip = clips.find((c) => c.start_bar >= 12) ?? clips[clips.length - 1];
    if (targetClip) {
      const dest = deps.makePatternClipUnique(targetClip.id);
      if (dest !== null) {
        deps.setBassCutoffAndReso(0.58, 0.76);
        deps.addClimaxKickFill();
      }
    }

    // Separate Layer 3 (High-Tech Pluck Arp in bars 13-16) and Layer 4 (Joker Mask Pad in bars 1-4 & 13-16)
    deps.updateTrackParams(2, {
      name: "Layer 3 · High-Tech Pluck Arp",
      filter: 0.24,
      sidechain: 0.54,
      level: 0.78,
      fx_send: 0.48,
    });
    deps.updateTrackParams(3, {
      name: "Layer 4 · Joker Mask Pad",
      filter: 0.16,
      sidechain: 0.62,
      level: 0.66,
      fx_send: 0.64,
    });

    const hasLayer3 = deps.arrangement.audio_clips.some((c) => c.track_index === 2);
    if (!hasLayer3) {
      const pluckPcm = synthBrejchaPluckArpPcm(sr);
      void deps.importPcmAsAudioClip({
        trackIndex: 2,
        startBar: 12,
        bars: 4,
        samplesL: pluckPcm.samplesL,
        samplesR: pluckPcm.samplesR,
        sampleRate: sr,
        loopBuffer: true,
        label: "Pluck Arp Fm (13–16)",
      });
    }

    const hasLayer4 = deps.arrangement.audio_clips.some((c) => c.track_index === 3);
    if (!hasLayer4) {
      const padPcm = synthBrejchaMaskPadPcm(sr);
      void deps.importPcmAsAudioClip({
        trackIndex: 3,
        startBar: 0,
        bars: 4,
        samplesL: padPcm.samplesL,
        samplesR: padPcm.samplesR,
        sampleRate: sr,
        loopBuffer: true,
        label: "Mask Pad Intro (1–4)",
      });
    }

    deps.setStudioStatus(
      "Drop 1B clonado (★ Make Unique) + Layer 3 Pluck Arp (13–16) + Layer 4 Mask Pad (1–4)"
    );
    return;
  }

  if (action === "apply_brejcha_fx_regions") {
    deps.configureDjForBrejcha(BREJCHA_SCENE_B);
    const targetKeys = new Set([
      "4:0:set_master_filter",
      "6:0:set_isolator",
      "6:0:set_crossfader",
      "7:3:set_punch_in_fx",
      "8:0:trigger_drop_snapback",
    ]);
    for (const existing of deps.arrangement.automation_events) {
      const key = `${existing.bar}:${existing.beat}:${existing.action.kind}`;
      if (targetKeys.has(key)) {
        deps.deleteAutomationEvent(existing.id);
      }
    }
    deps.addAutomationEvent({
      bar: 4,
      beat: 0,
      duration_bars: 4,
      label: "Filter ↑ (5–8)",
      action: { kind: "set_master_filter", value: 0.68, ramp_bars: 4 },
    });
    deps.addAutomationEvent({
      bar: 6,
      beat: 0,
      duration_bars: 2,
      label: "Kill Bass (7–8)",
      action: {
        kind: "set_isolator",
        low: 0,
        mid: 1,
        high: 1,
        low_kill: true,
        mid_kill: false,
        high_kill: false,
      },
    });
    deps.addAutomationEvent({
      bar: 6,
      beat: 0,
      duration_bars: 2,
      label: "Scene A→B",
      action: { kind: "set_crossfader", value: 0.78, ramp_bars: 2 },
    });
    deps.addAutomationEvent({
      bar: 7,
      beat: 3,
      duration_bars: 0.25,
      label: "Beat Repeat",
      action: { kind: "set_punch_in_fx", fx: "beat_repeat_eighth" },
    });
    deps.addAutomationEvent({
      bar: 8,
      beat: 0,
      duration_bars: 0,
      label: "⚡ DROP",
      action: { kind: "trigger_drop_snapback", release_fx: "off" },
    });
    stretchLayer2Warp();
    deps.setStudioStatus(
      "Regiones Boris Brejcha listas: Filter ↑ (5–8), Kill Bass + Scene B (7–8), Beat Repeat (8.75), ⚡ DROP (9) + Warp"
    );
    return;
  }

  if (action === "stretch_brejcha_layer2_warp") {
    stretchLayer2Warp();
    return;
  }

  if (action === "preview_brejcha_drop") {
    deps.toggleSongMode(true);
    deps.seekPosition(6);
    deps.setPlaying(true);
    deps.setStudioStatus(
      "Audición Purple Noise desde compás 7 (Kill Bass + Scene B → Beat Repeat → ⚡ DROP en compás 9)"
    );
  }
}
