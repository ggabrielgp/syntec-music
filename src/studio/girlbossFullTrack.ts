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
  SongArrangement,
  SongAudioClip,
  SongAutomationEvent,
  SongPatternClip,
  SubStepMode,
  trackIndex,
} from "../types/t8";

export const GIRLBOSS_BPM = 160.0;

// Bb minor (A# Minor / Camelot 3A) MIDI note map
const NOTE = {
  F1: 29,
  Gs1: 32,
  As1: 34,
  C2: 36,
  Cs2: 37,
  Ds2: 39,
  F2: 41,
  Fs2: 42,
  Gs2: 44,
  As2: 46,
  Cs3: 49,
  F3: 53,
  Fs3: 54,
  As3: 58,
  Cs4: 61,
  F4: 65,
  Fs4: 66,
} as const;

export const GIRLBOSS_SCENE_B: PerformanceScene = {
  bass_cutoff: 0.36,
  bass_resonance: 0.24,
  bass_env_mod: 0.22,
  bass_decay: 0.16,
  drum_decay: -0.18,
  drum_tune: 0.14,
  delay_send: 0.42,
  reverb_send: 0.52,
  overdrive_drive: 0.34,
  dj_filter: 0.32,
  iso_low: -0.35,
  iso_mid: 0.12,
  iso_high: 0.22,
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

function createGirlbossBasePattern(name: string, lengthSteps: 16 | 32 = 16): Pattern {
  const p = createEmptyPattern(name);
  p.bpm = GIRLBOSS_BPM;
  p.shuffle = 0;
  p.last_step = lengthSteps;
  p.bass_last_step = lengthSteps;
  p.fill_pattern = null;
  p.motion_enabled = true;
  p.rhythm_scale = "16";
  p.bass_triplet = false;
  p.pattern_sync = "off";

  const voices = p.kit.voices;
  // BD: Punchy TR-909 warehouse kick (Intro/Groove/Build; Drops upgrade to hard_rumble)
  voices[trackIndex("BD")] = {
    ...voices[trackIndex("BD")],
    model: "tr909",
    level: 1.0,
    tune: 0.38,
    decay: 0.68,
    tone: 0.56,
    attack: 0.76,
    delay_send: 0.0,
    reverb_send: 0.12,
    overdrive_on: true,
    overdrive_send: 0.62,
    drift: 0.08,
  };
  // SD: Punchy TR-909 snare
  voices[trackIndex("SD")] = {
    ...voices[trackIndex("SD")],
    model: "tr909",
    level: 0.84,
    tune: 0.56,
    decay: 0.38,
    snappy: 0.82,
    delay_send: 0.16,
    reverb_send: 0.32,
    overdrive_on: true,
    overdrive_send: 0.36,
  };
  // TOM: Industrial mid-low tom
  voices[trackIndex("TOM")] = {
    ...voices[trackIndex("TOM")],
    model: "tr909",
    tom_mode: "tom1",
    level: 0.78,
    tune: 0.42,
    decay: 0.46,
    delay_send: 0.24,
    reverb_send: 0.28,
    overdrive_on: true,
    overdrive_send: 0.3,
  };
  // HC: Crisp TR-909 hand_clap (NEVER noise_tom)
  voices[trackIndex("HC")] = {
    ...voices[trackIndex("HC")],
    model: "tr909",
    hc_mode: "hand_clap",
    level: 0.86,
    tune: 0.52,
    decay: 0.36,
    color: 0.62,
    delay_send: 0.22,
    reverb_send: 0.34,
    overdrive_on: true,
    overdrive_send: 0.42,
  };
  // CH: Tight 909 closed hat
  voices[trackIndex("CH")] = {
    ...voices[trackIndex("CH")],
    model: "tr909",
    level: 0.74,
    tune: 0.54,
    decay: 0.24,
    delay_send: 0.18,
    reverb_send: 0.16,
    overdrive_on: false,
    overdrive_send: 0.15,
  };
  // OH: Metallic 909 open hat
  voices[trackIndex("OH")] = {
    ...voices[trackIndex("OH")],
    model: "tr909",
    level: 0.8,
    tune: 0.52,
    decay: 0.54,
    delay_send: 0.22,
    reverb_send: 0.28,
    overdrive_on: true,
    overdrive_send: 0.24,
  };

  p.kit.rhythm_accent = 210;

  p.bass = {
    ...p.bass,
    waveform: "saw",
    level: 0.88,
    pitch_offset: 0,
    cutoff: 0.34,
    resonance: 0.76,
    decay: 0.48,
    env_mod: 0.86,
    accent_amount: 0.94,
    overdrive: 0.68,
    overdrive_on: true,
    overdrive_send: 0.68,
    delay_send: 0.42,
    reverb_send: 0.44,
    muted: false,
  };

  p.fx = {
    ...p.fx,
    master_volume: 0.88,
    overdrive_drive: 0.48,
    overdrive_tone: 0.64,
    delay_sync: true,
    delay_division: 5, // 16d
    delay_level: 0.3,
    delay_feedback: 0.42,
    delay_reverb_send: 0.24,
    reverb_level: 0.4,
    reverb_decay: 0.62,
    sidechain_source: "BD",
    sidechain_depth: 0.82,
    sidechain_release: 0.32,
    sidechain_dg_bass: 0.82,
    sidechain_dg_mix_in: 0.78,
    sidechain_dg_fx: 0.22,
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
      velocity: h.velocity ?? 0.9,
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
      gate: h.gate ?? (h.slide || h.tie ? 0.95 : 0.62),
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
      velocity: h.velocity ?? 0.85,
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

function fourOnFloorBd(steps: number): DrumHit[] {
  const out: DrumHit[] = [];
  for (let s = 0; s < steps; s += 4) {
    out.push({ track: "BD", step: s, velocity: 1.0, accent: true });
  }
  return out;
}

function grooveHats(steps: number): DrumHit[] {
  const out: DrumHit[] = [];
  for (let barOffset = 0; barOffset < steps; barOffset += 16) {
    // OH on offbeats (3, 7, 11, 15 -> 0-based 2, 6, 10, 14)
    out.push(
      { track: "OH", step: barOffset + 2, velocity: 0.88 },
      { track: "OH", step: barOffset + 6, velocity: 0.88 },
      { track: "OH", step: barOffset + 10, velocity: 0.9 },
      { track: "OH", step: barOffset + 14, velocity: 0.94, accent: true }
    );
    // Tight CH 16ths around the OH offbeats
    const chSteps: [number, number][] = [
      [0, 0.7],
      [1, 0.78],
      [3, 0.82],
      [4, 0.7],
      [5, 0.78],
      [7, 0.82],
      [8, 0.7],
      [9, 0.78],
      [11, 0.82],
      [12, 0.7],
      [13, 0.78],
      [15, 0.84],
    ];
    for (const [offset, vel] of chSteps) {
      out.push({ track: "CH", step: barOffset + offset, velocity: vel });
    }
  }
  return out;
}

function backbeatClapSnare(steps: number): DrumHit[] {
  const out: DrumHit[] = [];
  for (let barOffset = 0; barOffset < steps; barOffset += 16) {
    out.push(
      { track: "HC", step: barOffset + 4, velocity: 0.96, accent: true },
      { track: "HC", step: barOffset + 12, velocity: 0.96, accent: true },
      { track: "SD", step: barOffset + 4, velocity: 0.9 },
      { track: "SD", step: barOffset + 12, velocity: 0.9 }
    );
  }
  return out;
}

const CORE_BOUNCE_BASS_16: BassHit[] = [
  { step: 1, note: NOTE.As1, accent: true, gate: 0.62 },
  { step: 2, note: NOTE.As1, tie: true, gate: 0.95 },
  { step: 3, note: NOTE.Cs2, slide: true, gate: 0.95 },
  { step: 5, note: NOTE.As1, accent: true, gate: 0.62 },
  { step: 6, note: NOTE.F1, slide: true, gate: 0.95 },
  { step: 7, note: NOTE.As1, gate: 0.55 },
  { step: 9, note: NOTE.As1, accent: true, gate: 0.62 },
  { step: 10, note: NOTE.As1, tie: true, gate: 0.95 },
  { step: 11, note: NOTE.Fs2, accent: true, slide: true, gate: 0.95 },
  { step: 13, note: NOTE.F2, slide: true, gate: 0.95 },
  { step: 14, note: NOTE.Cs2, gate: 0.58 },
  { step: 15, note: NOTE.As1, accent: true, gate: 0.64 },
];

export function buildGirlbossPatterns(): Pattern[] {
  // [0] GIRLBOSS Intro: 16-step stripped warehouse kick 909, tight CH + OH, deep dark 303 sub-pulse
  const intro = createGirlbossBasePattern("GIRLBOSS Intro", 16);
  applyDrumHits(intro, [...fourOnFloorBd(16), ...grooveHats(16)]);
  applyBassHits(intro, [
    { step: 2, note: NOTE.As1, accent: false, gate: 0.68 },
    { step: 6, note: NOTE.As1, accent: false, gate: 0.68 },
    { step: 10, note: NOTE.As1, accent: false, gate: 0.68 },
    { step: 14, note: NOTE.F1, slide: true, gate: 0.88 },
  ]);
  intro.bass.cutoff = 0.24;
  intro.bass.resonance = 0.68;
  intro.bass.env_mod = 0.72;
  intro.fx.sidechain_depth = 0.85;
  intro.fx.sidechain_dg_bass = 0.85;
  intro.fx.reverb_level = 0.34;
  intro.fx.delay_level = 0.24;

  // [1] GIRLBOSS Groove: 16-step bouncing Bbm 303 + HC/SD on 5&13 + TOM on 8&15 + Motion acid bite on 11..13
  const groove = createGirlbossBasePattern("GIRLBOSS Groove", 16);
  applyDrumHits(groove, [
    ...fourOnFloorBd(16),
    ...grooveHats(16),
    ...backbeatClapSnare(16),
    { track: "TOM", step: 7, velocity: 0.84, accent: true },
    { track: "TOM", step: 14, velocity: 0.86, accent: true },
  ]);
  applyBassHits(groove, CORE_BOUNCE_BASS_16);
  groove.bass.cutoff = 0.34;
  groove.bass.resonance = 0.76;
  groove.bass.env_mod = 0.86;
  groove.motion_enabled = true;
  groove.motion_steps[11] = { cutoff: 0.56, resonance: 0.82 };
  groove.motion_steps[12] = { cutoff: 0.62, resonance: 0.84 };
  groove.motion_steps[13] = { cutoff: 0.5, resonance: 0.8 };

  // [2] GIRLBOSS Build Roll: 16-step accelerating build-up roll + rising 303 pedal + upward cutoff sweep
  const buildRoll = createGirlbossBasePattern("GIRLBOSS Build Roll", 16);
  applyDrumHits(buildRoll, [
    // Accelerating BD + SD roll
    { track: "BD", step: 0, velocity: 0.96, accent: true },
    { track: "BD", step: 4, velocity: 0.96, accent: true },
    { track: "BD", step: 8, velocity: 0.98, accent: true },
    { track: "BD", step: 10, velocity: 0.94, sub_step: "double" },
    { track: "BD", step: 11, velocity: 0.95, sub_step: "double" },
    { track: "BD", step: 12, velocity: 0.98, accent: true, sub_step: "double" },
    { track: "BD", step: 13, velocity: 0.98, sub_step: "double" },
    { track: "BD", step: 14, velocity: 1.0, accent: true, sub_step: "quad" },
    { track: "BD", step: 15, velocity: 1.0, accent: true, sub_step: "quad" },
    { track: "SD", step: 4, velocity: 0.86 },
    { track: "SD", step: 8, velocity: 0.9 },
    { track: "SD", step: 10, velocity: 0.9, sub_step: "double" },
    { track: "SD", step: 11, velocity: 0.92, sub_step: "double" },
    { track: "SD", step: 12, velocity: 0.95, accent: true, sub_step: "double" },
    { track: "SD", step: 13, velocity: 0.96, sub_step: "double" },
    { track: "SD", step: 14, velocity: 1.0, accent: true, sub_step: "quad" },
    { track: "SD", step: 15, velocity: 1.0, accent: true, sub_step: "quad" },
    { track: "HC", step: 4, velocity: 0.92, accent: true },
    { track: "HC", step: 12, velocity: 0.96, accent: true },
    { track: "OH", step: 2, velocity: 0.86 },
    { track: "OH", step: 6, velocity: 0.88 },
    { track: "OH", step: 10, velocity: 0.9 },
    { track: "OH", step: 14, velocity: 0.95, accent: true },
  ]);
  applyBassHits(buildRoll, [
    { step: 0, note: NOTE.As1, accent: true, gate: 0.65 },
    { step: 2, note: NOTE.As1, gate: 0.6 },
    { step: 4, note: NOTE.As1, accent: true, gate: 0.65 },
    { step: 6, note: NOTE.F2, slide: true, gate: 0.9 },
    { step: 8, note: NOTE.F2, accent: true, gate: 0.68 },
    { step: 10, note: NOTE.F2, slide: true, gate: 0.88 },
    { step: 12, note: NOTE.Fs2, accent: true, slide: true, gate: 0.92 },
    { step: 13, note: NOTE.Fs2, accent: true, gate: 0.72 },
    { step: 14, note: NOTE.Fs2, accent: true, slide: true, gate: 0.95 },
    { step: 15, note: NOTE.Fs2, accent: true, gate: 0.8 },
  ]);
  buildRoll.bass.cutoff = 0.3;
  buildRoll.bass.resonance = 0.8;
  buildRoll.bass.env_mod = 0.88;
  buildRoll.fx.reverb_level = 0.55;
  buildRoll.fx.delay_level = 0.42;
  buildRoll.motion_enabled = true;
  for (let s = 0; s < 16; s++) {
    const t = s / 15;
    buildRoll.motion_steps[s] = {
      cutoff: Number((0.3 + t * 0.42).toFixed(3)),
      resonance: Number((0.76 + t * 0.14).toFixed(3)),
    };
  }

  // [3] GIRLBOSS Drop 1: 32-step peak warehouse assault
  const drop1 = createGirlbossBasePattern("GIRLBOSS Drop 1", 32);
  drop1.kit.voices[trackIndex("BD")] = {
    ...drop1.kit.voices[trackIndex("BD")],
    model: "hard_rumble",
    attack: 0.82,
    overdrive_on: true,
    overdrive_send: 0.82,
    decay: 0.78,
    drift: 0.15,
  };
  applyDrumHits(drop1, [
    ...fourOnFloorBd(32),
    ...grooveHats(32),
    ...backbeatClapSnare(32),
    { track: "TOM", step: 7, velocity: 0.84 },
    { track: "TOM", step: 14, velocity: 0.88, accent: true },
    { track: "TOM", step: 23, velocity: 0.86 },
    { track: "TOM", step: 30, velocity: 0.92, accent: true },
  ]);
  applyBassHits(drop1, [
    // Bar 1 (steps 0..15): main bouncing hook
    ...CORE_BOUNCE_BASS_16,
    // Bar 2 (steps 16..31): octave jumps A#2 + F#2 -> F2 slides
    { step: 17, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 18, note: NOTE.As2, accent: true, slide: true, gate: 0.95 },
    { step: 19, note: NOTE.Cs2, slide: true, gate: 0.9 },
    { step: 21, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 22, note: NOTE.F1, slide: true, gate: 0.92 },
    { step: 23, note: NOTE.As2, accent: true, gate: 0.64 },
    { step: 25, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 26, note: NOTE.As1, tie: true, gate: 0.95 },
    { step: 27, note: NOTE.Fs2, accent: true, slide: true, gate: 0.95 },
    { step: 29, note: NOTE.F2, accent: true, slide: true, gate: 0.95 },
    { step: 30, note: NOTE.Ds2, gate: 0.6 },
    { step: 31, note: NOTE.As1, accent: true, gate: 0.68 },
  ]);
  drop1.bass.cutoff = 0.4;
  drop1.bass.resonance = 0.8;
  drop1.bass.env_mod = 0.9;
  drop1.bass.overdrive_send = 0.76;
  // Subtle dark Bbm tension chord stabs + sharp industrial FM rave lead accents
  drop1.chord_synth = {
    ...defaultChordSynthParams(),
    chord_type: "minor",
    shape: 0.56,
    cutoff: 0.36,
    resonance: 0.38,
    decay: 0.54,
    sidechain: 0.78,
    level: 0.46,
    delay_send: 0.38,
    reverb_send: 0.58,
    muted: false,
  };
  applyChordHits(drop1, [
    { step: 0, note: NOTE.As2, velocity: 0.86, accent: true },
    { step: 12, note: NOTE.Fs2, velocity: 0.78 },
    { step: 16, note: NOTE.As2, velocity: 0.88, accent: true },
    { step: 28, note: NOTE.F2, velocity: 0.82 },
  ]);
  drop1.lead_synth = {
    ...defaultLeadSynthParams(),
    engine: "fm_pluck",
    timbre: 0.72,
    cutoff: 0.68,
    decay: 0.26,
    drive: 0.48,
    sidechain: 0.72,
    level: 0.48,
    delay_send: 0.54,
    reverb_send: 0.44,
    muted: false,
  };
  applyLeadHits(drop1, [
    { step: 2, note: NOTE.As3, velocity: 0.86 },
    { step: 6, note: NOTE.Cs4, velocity: 0.84 },
    { step: 11, note: NOTE.F4, velocity: 0.92, accent: true },
    { step: 14, note: NOTE.As3, velocity: 0.82 },
    { step: 18, note: NOTE.As3, velocity: 0.88 },
    { step: 22, note: NOTE.Cs4, velocity: 0.86 },
    { step: 27, note: NOTE.Fs4, velocity: 0.96, accent: true },
    { step: 29, note: NOTE.F4, velocity: 0.9, accent: true },
  ]);
  drop1.motion_enabled = true;
  drop1.motion_steps[11] = { cutoff: 0.58 };
  drop1.motion_steps[13] = { cutoff: 0.48 };
  drop1.motion_steps[18] = { cutoff: 0.64, resonance: 0.85 };
  drop1.motion_steps[23] = { cutoff: 0.6 };
  drop1.motion_steps[27] = { cutoff: 0.68, resonance: 0.86 };
  drop1.motion_steps[29] = { cutoff: 0.56 };

  // [4] GIRLBOSS Drop 2 Climax: 32-step screaming acid climax + double-kick fills + syncopated TOMs
  const drop2 = createGirlbossBasePattern("GIRLBOSS Drop 2 Climax", 32);
  drop2.kit.voices[trackIndex("BD")] = {
    ...drop2.kit.voices[trackIndex("BD")],
    model: "hard_rumble",
    attack: 0.86,
    overdrive_on: true,
    overdrive_send: 0.88,
    decay: 0.8,
    drift: 0.15,
  };
  applyDrumHits(drop2, [
    ...fourOnFloorBd(32),
    // Signature double-kick BD fills on 14, 15, 30, 31
    { track: "BD", step: 14, velocity: 0.95, accent: true },
    { track: "BD", step: 15, velocity: 1.0, accent: true },
    { track: "BD", step: 30, velocity: 0.96, accent: true },
    { track: "BD", step: 31, velocity: 1.0, accent: true },
    ...grooveHats(32),
    ...backbeatClapSnare(32),
    // Syncopated TOM fills
    { track: "TOM", step: 7, velocity: 0.86 },
    { track: "TOM", step: 11, velocity: 0.82 },
    { track: "TOM", step: 14, velocity: 0.9, accent: true },
    { track: "TOM", step: 22, velocity: 0.84 },
    { track: "TOM", step: 27, velocity: 0.88 },
    { track: "TOM", step: 29, velocity: 0.92, accent: true },
    { track: "TOM", step: 31, velocity: 0.94, accent: true },
  ]);
  applyBassHits(drop2, [
    // Bar 1: screaming acid slides up to C#3
    { step: 1, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 2, note: NOTE.As2, accent: true, slide: true, gate: 0.95 },
    { step: 3, note: NOTE.Cs3, accent: true, slide: true, gate: 0.95 },
    { step: 5, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 6, note: NOTE.F2, slide: true, gate: 0.92 },
    { step: 7, note: NOTE.As2, accent: true, gate: 0.64 },
    { step: 9, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 10, note: NOTE.As2, tie: false, slide: true, gate: 0.95 },
    { step: 11, note: NOTE.Fs2, accent: true, slide: true, gate: 0.95 },
    { step: 13, note: NOTE.F2, accent: true, slide: true, gate: 0.95 },
    { step: 14, note: NOTE.Cs3, accent: true, gate: 0.65 },
    { step: 15, note: NOTE.As2, accent: true, gate: 0.68 },
    // Bar 2: peak slides up to F3 / F#3
    { step: 17, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 18, note: NOTE.Cs3, accent: true, slide: true, gate: 0.95 },
    { step: 19, note: NOTE.F3, accent: true, slide: true, gate: 0.95 },
    { step: 21, note: NOTE.As2, accent: true, gate: 0.62 },
    { step: 22, note: NOTE.Gs2, slide: true, gate: 0.92 },
    { step: 23, note: NOTE.F2, accent: true, gate: 0.64 },
    { step: 25, note: NOTE.As1, accent: true, gate: 0.62 },
    { step: 26, note: NOTE.Cs3, accent: true, slide: true, gate: 0.95 },
    { step: 27, note: NOTE.Fs3, accent: true, slide: true, gate: 0.95 },
    { step: 29, note: NOTE.F3, accent: true, slide: true, gate: 0.95 },
    { step: 30, note: NOTE.Cs3, accent: true, gate: 0.64 },
    { step: 31, note: NOTE.As2, accent: true, gate: 0.7 },
  ]);
  drop2.bass.cutoff = 0.52;
  drop2.bass.resonance = 0.88;
  drop2.bass.env_mod = 0.94;
  drop2.bass.overdrive_send = 0.86;
  drop2.bass.overdrive = 0.86;
  drop2.fx.overdrive_drive = 0.58;
  // Ominous dark Bbm warehouse chords + peak industrial FM rave stabs
  drop2.chord_synth = {
    ...defaultChordSynthParams(),
    chord_type: "minor",
    shape: 0.62,
    cutoff: 0.44,
    resonance: 0.44,
    decay: 0.6,
    sidechain: 0.78,
    level: 0.5,
    delay_send: 0.42,
    reverb_send: 0.62,
    muted: false,
  };
  applyChordHits(drop2, [
    { step: 0, note: NOTE.As2, velocity: 0.9, accent: true },
    { step: 8, note: NOTE.Fs2, velocity: 0.84 },
    { step: 16, note: NOTE.As2, velocity: 0.92, accent: true },
    { step: 24, note: NOTE.F2, velocity: 0.86 },
    { step: 28, note: NOTE.Fs2, velocity: 0.9, accent: true },
  ]);
  drop2.lead_synth = {
    ...defaultLeadSynthParams(),
    engine: "fm_pluck",
    timbre: 0.78,
    cutoff: 0.76,
    decay: 0.3,
    drive: 0.56,
    sidechain: 0.72,
    level: 0.52,
    delay_send: 0.58,
    reverb_send: 0.48,
    muted: false,
  };
  applyLeadHits(drop2, [
    { step: 2, note: NOTE.As3, velocity: 0.9, accent: true },
    { step: 6, note: NOTE.Cs4, velocity: 0.88 },
    { step: 10, note: NOTE.F4, velocity: 0.92, accent: true },
    { step: 11, note: NOTE.Fs4, velocity: 0.94, accent: true },
    { step: 14, note: NOTE.Cs4, velocity: 0.86 },
    { step: 18, note: NOTE.As3, velocity: 0.92, accent: true },
    { step: 22, note: NOTE.F4, velocity: 0.9 },
    { step: 26, note: NOTE.Fs4, velocity: 0.96, accent: true },
    { step: 27, note: NOTE.F4, velocity: 0.94, accent: true },
    { step: 30, note: NOTE.Cs4, velocity: 0.9 },
    { step: 31, note: NOTE.As3, velocity: 0.92, accent: true },
  ]);
  drop2.motion_enabled = true;
  drop2.motion_steps[3] = { cutoff: 0.72, resonance: 0.92 };
  drop2.motion_steps[11] = { cutoff: 0.74, resonance: 0.9 };
  drop2.motion_steps[14] = { cutoff: 0.78 };
  drop2.motion_steps[19] = { cutoff: 0.82, resonance: 0.94 };
  drop2.motion_steps[27] = { cutoff: 0.86, resonance: 0.95 };
  drop2.motion_steps[29] = { cutoff: 0.76 };
  drop2.motion_steps[31] = { cutoff: 0.64 };

  // [5] GIRLBOSS Break: 16-step hypnotic dark breakdown — NO BD/SD/HC, sparse metallic OH/CH + resonant 303 ostinato
  const breakdown = createGirlbossBasePattern("GIRLBOSS Break", 16);
  applyDrumHits(breakdown, [
    { track: "OH", step: 6, velocity: 0.56 },
    { track: "OH", step: 14, velocity: 0.62 },
    { track: "CH", step: 3, velocity: 0.44 },
    { track: "CH", step: 11, velocity: 0.48 },
    { track: "CH", step: 15, velocity: 0.52 },
  ]);
  applyBassHits(breakdown, [
    { step: 0, note: NOTE.As1, accent: true, gate: 0.75 },
    { step: 2, note: NOTE.As1, gate: 0.55 },
    { step: 4, note: NOTE.F2, slide: true, gate: 0.9 },
    { step: 6, note: NOTE.Cs2, gate: 0.65 },
    { step: 8, note: NOTE.As1, accent: true, gate: 0.75 },
    { step: 10, note: NOTE.Fs2, accent: true, slide: true, gate: 0.95 },
    { step: 12, note: NOTE.F2, slide: true, gate: 0.92 },
    { step: 14, note: NOTE.Cs2, gate: 0.65 },
  ]);
  breakdown.bass.cutoff = 0.28;
  breakdown.bass.resonance = 0.78;
  breakdown.bass.env_mod = 0.78;
  breakdown.bass.delay_send = 0.58;
  breakdown.bass.reverb_send = 0.66;
  // Dark atmospheric Bbm cathedral drone pad
  breakdown.chord_synth = {
    ...defaultChordSynthParams(),
    chord_type: "minor",
    shape: 0.48,
    cutoff: 0.32,
    resonance: 0.34,
    decay: 0.88,
    sidechain: 0.78,
    level: 0.52,
    delay_send: 0.46,
    reverb_send: 0.74,
    muted: false,
  };
  applyChordHits(breakdown, [
    { step: 0, note: NOTE.As2, velocity: 0.88, accent: true },
    { step: 8, note: NOTE.Fs2, velocity: 0.84 },
    { step: 12, note: NOTE.F2, velocity: 0.82 },
  ]);
  breakdown.fx.reverb_level = 0.68;
  breakdown.fx.delay_level = 0.52;
  breakdown.fx.sidechain_depth = 0.2;
  breakdown.fx.sidechain_dg_bass = 0.2;
  breakdown.motion_enabled = true;
  for (let s = 0; s < 16; s++) {
    const wave = 0.5 - 0.5 * Math.cos((s / 16) * Math.PI * 2);
    breakdown.motion_steps[s] = {
      cutoff: Number((0.24 + wave * 0.24).toFixed(3)),
      resonance: Number((0.74 + wave * 0.14).toFixed(3)),
    };
  }

  return [intro, groove, buildRoll, drop1, drop2, breakdown].map((pat) => normalizePattern(pat));
}

// ============================================================================
// DETERMINISTIC STEREO PCM SYNTHESIZERS (160 BPM · Bb Minor · Bounded -0.95..0.95)
// ============================================================================

export interface StereoPcmBuffer {
  samplesL: Float32Array;
  samplesR: Float32Array;
}

function safeSampleRate(sampleRate: number): number {
  return Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 48000;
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
): StereoPcmBuffer {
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
 * 2 bars @ 160 BPM: Deep Bb1 (58.27 Hz) warehouse sub-rumble pumping cleanly
 * between quarter-note kicks with subtle stereo room harmonics.
 */
export function synthGirlbossRumblePcm(sampleRate: number): StereoPcmBuffer {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / GIRLBOSS_BPM) * 4;
  const beatSec = barSec / 4;
  const totalSamples = Math.max(1, Math.round(barSec * 2 * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  const rand = createRng(0x909b1a55);

  let lpL = 0;
  let lpR = 0;
  const lpCoeff = Math.min(0.95, (2 * Math.PI * 165) / sr);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const beatPos = (t % beatSec) / beatSec; // 0..1 within quarter note

    // Duck on kick transient (0..0.18), bloom on offbeat (0.2..0.9)
    const attack = Math.min(1, Math.max(0, (beatPos - 0.1) / 0.24));
    const tail = Math.exp(-Math.max(0, beatPos - 0.34) * 2.6);
    const pumpEnv = attack * attack * tail;

    const sub58 = Math.sin(2 * Math.PI * 58.27 * t);
    const harm116 = Math.sin(2 * Math.PI * 116.54 * t + 0.35 * Math.sin(2 * Math.PI * 29.135 * t));
    const roomNoiseL = (rand() * 2 - 1) * 0.22;
    const roomNoiseR = (rand() * 2 - 1) * 0.22;

    lpL += lpCoeff * (roomNoiseL - lpL);
    lpR += lpCoeff * (roomNoiseR - lpR);

    const stereoRoom = Math.sin(2 * Math.PI * 87.31 * t) * 0.08;
    const rawL = (sub58 * 0.72 + harm116 * 0.22 + lpL * 0.55 + stereoRoom) * pumpEnv;
    const rawR = (sub58 * 0.72 + harm116 * 0.22 + lpR * 0.55 - stereoRoom) * pumpEnv;

    samplesL[i] = Math.tanh(rawL * 1.45) * 0.78;
    samplesR[i] = Math.tanh(rawR * 1.45) * 0.78;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 6);
}

/**
 * 2 bars @ 160 BPM: Resonant 303-style Bb minor high acid lead riff
 * (A#2 -> C#3 -> F#3 -> F3) with resonant filter envelope & stereo Haas width.
 */
export function synthGirlbossAcidLeadPcm(sampleRate: number): StereoPcmBuffer {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / GIRLBOSS_BPM) * 4;
  const stepSec = barSec / 16;
  const totalSamples = Math.max(1, Math.round(barSec * 2 * sr));
  const mono = new Float32Array(totalSamples);

  // 32-step Bb minor high acid riff (0 = rest)
  const riffMidi: number[] = [
    46, 0, 46, 49, 0, 54, 53, 0, 46, 49, 0, 54, 53, 49, 46, 0,
    46, 0, 49, 53, 0, 54, 53, 49, 58, 0, 54, 53, 49, 46, 49, 0,
  ];
  const accents = new Set([0, 3, 5, 11, 16, 19, 21, 24, 26]);

  let phase = 0;
  let currentFreq = 233.08;
  // Simple 2-pole state-variable resonant lowpass
  let lp = 0;
  let bp = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const stepIdx = Math.min(31, Math.floor(t / stepSec));
    const localT = t - stepIdx * stepSec;
    const midi = riffMidi[stepIdx];

    const targetFreq = midi > 0 ? 440 * Math.pow(2, (midi - 69) / 12) : currentFreq;
    // Slight portamento glide
    currentFreq += (targetFreq - currentFreq) * Math.min(1, 28 / sr);

    phase = (phase + currentFreq / sr) % 1;
    const saw = 2 * phase - 1;
    const subSq = phase < 0.5 ? 0.3 : -0.3;
    const osc = saw * 0.78 + subSq * 0.22;

    const isAccent = accents.has(stepIdx);
    const gateEnv = midi > 0 ? Math.exp(-localT * (isAccent ? 11.5 : 15.0)) : 0;
    const filtEnv = midi > 0 ? Math.exp(-localT * (isAccent ? 16.0 : 22.0)) : 0;

    const cutoffHz = 360 + filtEnv * (isAccent ? 3800 : 2200) + Math.sin(t * 2.1) * 140;
    const f = Math.min(0.72, 2 * Math.sin((Math.PI * Math.min(cutoffHz, sr * 0.42)) / sr));
    const q = isAccent ? 0.22 : 0.34; // lower q = higher resonance in SVF

    const hp = osc - lp - q * bp;
    bp += f * hp;
    lp += f * bp;
    // Soft clip state to guarantee stability
    bp = Math.tanh(bp);
    lp = Math.tanh(lp);

    mono[i] = Math.tanh((lp * 1.45 + bp * 0.35) * (0.9 + (isAccent ? 0.45 : 0))) * gateEnv * 0.74;
  }

  // Stereo Haas width (~6ms delay on right + subtle stereo harmonic tilt)
  const haasDelay = Math.max(1, Math.round(0.006 * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    const delayed = i >= haasDelay ? mono[i - haasDelay] : 0;
    samplesL[i] = mono[i] * 0.92 + delayed * 0.14;
    samplesR[i] = delayed * 0.92 + mono[i] * 0.14;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 6);
}

/**
 * 1 bar @ 160 BPM: Sub-drop pitch dive 116 Hz -> 38 Hz + metallic noise burst crash.
 */
export function synthGirlbossImpactPcm(sampleRate: number): StereoPcmBuffer {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / GIRLBOSS_BPM) * 4;
  const totalSamples = Math.max(1, Math.round(barSec * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  const rand = createRng(0x1337d00d);

  let subPhase = 0;
  let hpPrevL = 0;
  let hpPrevR = 0;
  let hpOutL = 0;
  let hpOutR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const progress = t / barSec;

    // Exponential sub pitch dive 116 Hz -> 38 Hz
    const freq = 38 + (116 - 38) * Math.exp(-progress * 5.2);
    subPhase += (2 * Math.PI * freq) / sr;
    const subEnv = Math.exp(-progress * 3.1) * Math.min(1, t / 0.004);
    const sub = Math.sin(subPhase) * subEnv * 0.76;

    // Metallic crash burst
    const nL = rand() * 2 - 1;
    const nR = rand() * 2 - 1;
    hpOutL = 0.88 * (hpOutL + nL - hpPrevL);
    hpPrevL = nL;
    hpOutR = 0.88 * (hpOutR + nR - hpPrevR);
    hpPrevR = nR;

    const metal =
      (Math.sin(2 * Math.PI * 1864.66 * t) +
        Math.sin(2 * Math.PI * 2637.02 * t) * 0.7 +
        Math.sin(2 * Math.PI * 3951.07 * t) * 0.5) *
      0.16;
    const crashEnv = Math.exp(-progress * 4.4);
    const crashL = (hpOutL * 0.52 + metal) * crashEnv;
    const crashR = (hpOutR * 0.52 - metal * 0.85) * crashEnv;

    samplesL[i] = Math.tanh((sub + crashL) * 1.2) * 0.86;
    samplesR[i] = Math.tanh((sub + crashR) * 1.2) * 0.86;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 5);
}

/**
 * 4 bars @ 160 BPM: Sweeping high-pass white-noise + rising Bb harmonic pitch
 * tension riser peaking cleanly at bar 4 end.
 */
export function synthGirlbossRiserPcm(sampleRate: number): StereoPcmBuffer {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / GIRLBOSS_BPM) * 4;
  const totalDur = barSec * 4;
  const totalSamples = Math.max(1, Math.round(totalDur * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);
  const rand = createRng(0x5a7a1a4d);

  let phase1 = 0;
  let phase2 = 0;
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const u = i / Math.max(1, totalSamples - 1); // 0..1 across 4 bars

    // Rising Bb harmonic tension: Bb2 (116.54 Hz) -> Bb5 (932.33 Hz)
    const pitchFreq = 116.54 * Math.pow(8, u * u);
    phase1 += (2 * Math.PI * pitchFreq) / sr;
    phase2 += (2 * Math.PI * pitchFreq * 1.502) / sr; // slightly detuned 5th

    // White noise passed through rising high-pass (subtract moving LP)
    const nL = rand() * 2 - 1;
    const nR = rand() * 2 - 1;
    const hpCutHz = 180 + Math.pow(u, 1.8) * 6200;
    const alpha = Math.min(0.92, (2 * Math.PI * hpCutHz) / sr);
    lpL += alpha * (nL - lpL);
    lpR += alpha * (nR - lpR);
    const hpL = nL - lpL;
    const hpR = nR - lpR;

    // 16th-note subtle tremolo acceleration near peak
    const pulse = 0.82 + 0.18 * Math.sin(2 * Math.PI * (2 + u * 10) * t);
    const riseEnv = Math.pow(u, 1.65) * pulse;

    const toneL = (Math.sin(phase1) * 0.45 + Math.sin(phase2) * 0.22) * riseEnv;
    const toneR = (Math.sin(phase1 + 0.4) * 0.45 + Math.sin(phase2 - 0.3) * 0.22) * riseEnv;

    samplesL[i] = Math.tanh((hpL * 0.55 * riseEnv + toneL) * 1.15) * 0.8;
    samplesR[i] = Math.tanh((hpR * 0.55 * riseEnv + toneR) * 1.15) * 0.8;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 10);
}

/**
 * 4 bars @ 160 BPM: Dark Neo-Rave Bb minor pad/choir chord (Bb2 + F3 + Db4 + Gb4)
 * with slow LFO filter movement & stereo detune.
 */
export function synthGirlbossDarkDronePcm(sampleRate: number): StereoPcmBuffer {
  const sr = safeSampleRate(sampleRate);
  const barSec = (60 / GIRLBOSS_BPM) * 4;
  const totalDur = barSec * 4;
  const totalSamples = Math.max(1, Math.round(totalDur * sr));
  const samplesL = new Float32Array(totalSamples);
  const samplesR = new Float32Array(totalSamples);

  // Bb2 (116.54), F3 (174.61), Db4 (277.18), Gb4 (369.99)
  const chordHz = [116.54, 174.61, 277.18, 369.99];
  const detuneL = [0.996, 1.003, 0.995, 1.004];
  const detuneR = [1.004, 0.997, 1.005, 0.996];
  const gains = [0.38, 0.28, 0.2, 0.16];

  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const lfo = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / totalDur - Math.PI / 2);

    let sigL = 0;
    let sigR = 0;
    for (let v = 0; v < chordHz.length; v++) {
      const fL = chordHz[v] * detuneL[v];
      const fR = chordHz[v] * detuneR[v];
      // Warm choir-like additive blend (fundamental + 2nd + soft 3rd)
      const pL = 2 * Math.PI * fL * t;
      const pR = 2 * Math.PI * fR * t;
      sigL += (Math.sin(pL) + 0.32 * Math.sin(2 * pL) + 0.14 * Math.sin(3 * pL)) * gains[v];
      sigR += (Math.sin(pR) + 0.32 * Math.sin(2 * pR) + 0.14 * Math.sin(3 * pR)) * gains[v];
    }

    const cutoffHz = 320 + lfo * 1450;
    const alpha = Math.min(0.85, (2 * Math.PI * cutoffHz) / sr);
    lpL += alpha * (sigL - lpL);
    lpR += alpha * (sigR - lpR);

    samplesL[i] = Math.tanh(lpL * 1.25) * 0.72;
    samplesR[i] = Math.tanh(lpR * 1.25) * 0.72;
  }

  return finalizeStereoPcm(samplesL, samplesR, sr, 14);
}

// ============================================================================
// COMPLETE 64-BAR ARRANGEMENT BUILDER
// ============================================================================

export interface GirlbossBufferIds {
  rumble: number;
  acid: number;
  impact: number;
  riser: number;
  drone: number;
}

const MUTE_SD_HC = (1 << 1) | (1 << 3);

export function buildGirlbossFullArrangement(
  basePatternIndex: number,
  bufferIds: GirlbossBufferIds
): SongArrangement {
  const base = Math.max(0, Math.min(58, Math.floor(basePatternIndex)));
  const tracks = createDefaultSongTracks();

  tracks[0] = {
    ...tracks[0],
    name: "Layer 1 · Rumble Sub",
    level: 0.78,
    filter: -0.58,
    sidechain: 0.85,
    fx_send: 0.08,
  };
  tracks[1] = {
    ...tracks[1],
    name: "Layer 2 · Acid Lead Bbm",
    level: 0.72,
    filter: 0.26,
    sidechain: 0.62,
    fx_send: 0.46,
  };
  tracks[2] = {
    ...tracks[2],
    name: "Layer 3 · Impact & Riser",
    level: 0.82,
    filter: 0.0,
    sidechain: 0.25,
    fx_send: 0.52,
  };
  tracks[3] = {
    ...tracks[3],
    name: "Layer 4 · Dark Rave Drone",
    level: 0.62,
    filter: 0.16,
    sidechain: 0.68,
    fx_send: 0.62,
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

  const pattern_clips: SongPatternClip[] = [
    pat(0, 4, 0, "Intro", { drum_mute_mask: MUTE_SD_HC, bass_muted: true }),
    pat(4, 2, 1, "Groove"),
    pat(6, 2, 2, "Build Roll"),
    pat(8, 8, 3, "Drop 1"),
    pat(16, 8, 4, "Drop 1B Climax"),
    pat(24, 4, 5, "Break"),
    // 28..32 intentionally empty in T-8 PATTERNS: pure atmospheric Drone + Acid breakdown!
    pat(32, 4, 2, "Build Roll 2"),
    pat(36, 8, 3, "Drop 2"),
    pat(44, 12, 4, "Drop 2B Peak"),
    pat(56, 4, 1, "Outro Groove", { bass_muted: true }),
    pat(60, 4, 0, "Outro Mix-Out", { drum_mute_mask: MUTE_SD_HC, bass_muted: true }),
  ];

  let nextAudioId = 1;
  const audio_clips: SongAudioClip[] = [
    // Layer 1: Rumble Sub (2-bar source loop)
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.rumble,
      start_bar: 4,
      length_bars: 4,
      gain: 0.85,
      muted: false,
      loop_buffer: true,
      label: "Rumble Build 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.rumble,
      start_bar: 8,
      length_bars: 16,
      gain: 1.0,
      muted: false,
      loop_buffer: true,
      label: "Rumble Drop 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.rumble,
      start_bar: 36,
      length_bars: 20,
      gain: 1.0,
      muted: false,
      loop_buffer: true,
      label: "Rumble Drop 2",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 0,
      buffer_id: bufferIds.rumble,
      start_bar: 56,
      length_bars: 4,
      gain: 0.82,
      muted: false,
      loop_buffer: true,
      label: "Rumble Outro",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 2,
    },

    // Layer 2: Acid Lead Bbm (2-bar source loop)
    {
      id: nextAudioId++,
      track_index: 1,
      buffer_id: bufferIds.acid,
      start_bar: 16,
      length_bars: 8,
      gain: 0.96,
      muted: false,
      loop_buffer: true,
      label: "Acid Lead 1B",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 1,
      buffer_id: bufferIds.acid,
      start_bar: 24,
      length_bars: 8,
      gain: 0.72,
      muted: false,
      loop_buffer: true,
      label: "Acid Break",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 1,
      buffer_id: bufferIds.acid,
      start_bar: 36,
      length_bars: 8,
      gain: 0.96,
      muted: false,
      loop_buffer: true,
      label: "Acid Drop 2",
      playback_rate: 1.0,
      stretch_mode: "time_stretch",
      source_bars: 2,
    },
    {
      id: nextAudioId++,
      track_index: 1,
      buffer_id: bufferIds.acid,
      start_bar: 44,
      length_bars: 12,
      gain: 1.0,
      muted: false,
      loop_buffer: true,
      label: "Acid 2x Warp Climax",
      playback_rate: 2.0,
      stretch_mode: "time_stretch",
      source_bars: 2,
    },

    // Layer 3: Impact & Riser
    {
      id: nextAudioId++,
      track_index: 2,
      buffer_id: bufferIds.riser,
      start_bar: 4,
      length_bars: 4,
      gain: 0.92,
      muted: false,
      loop_buffer: false,
      label: "Riser Build 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 2,
      buffer_id: bufferIds.impact,
      start_bar: 8,
      length_bars: 1,
      gain: 1.0,
      muted: false,
      loop_buffer: false,
      label: "Impact Drop 1",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 1,
    },
    {
      id: nextAudioId++,
      track_index: 2,
      buffer_id: bufferIds.riser,
      start_bar: 32,
      length_bars: 4,
      gain: 0.98,
      muted: false,
      loop_buffer: false,
      label: "Riser Build 2",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 2,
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

    // Layer 4: Dark Rave Drone (4-bar source loop)
    {
      id: nextAudioId++,
      track_index: 3,
      buffer_id: bufferIds.drone,
      start_bar: 24,
      length_bars: 12,
      gain: 0.92,
      muted: false,
      loop_buffer: true,
      label: "Dark Drone Break + Build",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
    {
      id: nextAudioId++,
      track_index: 3,
      buffer_id: bufferIds.drone,
      start_bar: 44,
      length_bars: 12,
      gain: 0.78,
      muted: false,
      loop_buffer: true,
      label: "Dark Drone Climax",
      playback_rate: 1.0,
      stretch_mode: "varispeed",
      source_bars: 4,
    },
  ];

  let nextAutoId = 1;
  const automation_events: SongAutomationEvent[] = [
    // Build 1
    {
      id: nextAutoId++,
      bar: 4,
      beat: 0,
      duration_bars: 4,
      label: "Filter ↑ Build 1",
      action: { kind: "set_master_filter", value: 0.7, ramp_bars: 4 },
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
      bar: 7,
      beat: 3,
      duration_bars: 0.25,
      label: "Tape Stop",
      action: { kind: "set_punch_in_fx", fx: "tape_stop" },
    },
    {
      id: nextAutoId++,
      bar: 8,
      beat: 0,
      duration_bars: 0,
      label: "⚡ DROP 1",
      action: { kind: "trigger_drop_snapback", release_fx: "off" },
    },
    // Transition into Break
    {
      id: nextAutoId++,
      bar: 23,
      beat: 2,
      duration_bars: 0.5,
      label: "Filter ↓ Break",
      action: { kind: "set_master_filter", value: -0.65, ramp_bars: 1 },
    },
    {
      id: nextAutoId++,
      bar: 24,
      beat: 0,
      duration_bars: 0,
      label: "Echo Out",
      action: { kind: "trigger_release_fx", fx: "echo_out" },
    },
    // Build 2
    {
      id: nextAutoId++,
      bar: 32,
      beat: 0,
      duration_bars: 4,
      label: "Filter ↑ Build 2",
      action: { kind: "set_master_filter", value: 0.78, ramp_bars: 4 },
    },
    {
      id: nextAutoId++,
      bar: 32,
      beat: 0,
      duration_bars: 4,
      label: "Scene A→B",
      action: { kind: "set_crossfader", value: 1.0, ramp_bars: 4 },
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
      duration_bars: 0,
      label: "Backspin",
      action: { kind: "trigger_release_fx", fx: "backspin" },
    },
    {
      id: nextAutoId++,
      bar: 36,
      beat: 0,
      duration_bars: 0,
      label: "⚡ DROP 2",
      action: { kind: "trigger_drop_snapback", release_fx: "off" },
    },
    // Peak Fill
    {
      id: nextAutoId++,
      bar: 51,
      beat: 2,
      duration_bars: 0.5,
      label: "Filter ↑ Peak",
      action: { kind: "set_master_filter", value: 0.65, ramp_bars: 1 },
    },
    {
      id: nextAutoId++,
      bar: 52,
      beat: 0,
      duration_bars: 0,
      label: "⚡ DROP 2B",
      action: { kind: "trigger_drop_snapback", release_fx: "off" },
    },
    // Outro
    {
      id: nextAutoId++,
      bar: 60,
      beat: 0,
      duration_bars: 4,
      label: "Filter ↑ Outro",
      action: { kind: "set_master_filter", value: 0.72, ramp_bars: 4 },
    },
  ];

  return {
    name: "GIRLBOSS — Sara Landry (Full 64B)",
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
