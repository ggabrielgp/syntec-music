import {
  BassParams,
  DrumTrack,
  DrumVoiceParams,
  EngineCommand,
  FxParams,
  Pattern,
  SelectedTrack,
  trackIndex,
} from "../types/t8";
import { readKnobValue, TutorialKnobId } from "../tutorial/lessons";

export type LivePhase = "empty" | "intro" | "groove" | "buildup" | "peak" | "breakdown";

export interface LiveKnobGoal {
  knob: TutorialKnobId;
  target: number;
  rangeMin?: number;
  rangeMax?: number;
}

export interface LiveAnalysis {
  phase: LivePhase;
  energy: number;
  bpm: number;
  isFourOnFloor: boolean;
  rootPitchClass: number;
  rootName: string;
  bdHasSteps: boolean;
  bdAudible: boolean;
  ohAudible: boolean;
  chAudible: boolean;
  tomAudible: boolean;
  backbeatAudible: boolean;
  bassHasSteps: boolean;
  bassAudible: boolean;
  bassMutedBreak: boolean;
  isPolyrhythm: boolean;
  isTransposed: boolean;
  freeSteps: number[];
}

export interface LiveActionHelpers {
  sendCommand: (cmd: EngineCommand) => void;
  updateDrumVoice: (track: DrumTrack, patch: Partial<DrumVoiceParams>) => void;
  updateBass: (patch: Partial<BassParams>) => void;
  updateFx: (patch: Partial<FxParams>) => void;
  onSelectTrack: (track: SelectedTrack) => void;
}

export interface LiveSuggestion {
  id: string;
  label: string;
  instruction: string;
  compactInstruction: string;
  actionLabel: string;
  quantizeToBar1: boolean;
  supportsUndo?: boolean;
  knobGoal?: LiveKnobGoal;
  highlightTrack?: SelectedTrack;
  isFulfilled: (pattern: Pattern, baseline: LiveBaseline) => boolean;
  execute: (pattern: Pattern, helpers: LiveActionHelpers) => void;
}

export interface LiveBaseline {
  cutoff: number;
  resonance: number;
  delay: number;
  reverb: number;
  shuffle: number;
  sidechain: number;
  waveform: string;
  overdriveOn: boolean;
  bassLastStep: number;
  bassTranspose: number;
  bdMuted: boolean;
  bassMuted: boolean;
  bdCount: number;
  ohCount: number;
  chCount: number;
  tomCount: number;
  hcCount: number;
  sdRollCount: number;
  bassSignature: string;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const MINOR_ACID_INTERVALS = [0, 3, 5, 7, 10, 12] as const;

function countActiveDrum(pattern: Pattern, track: DrumTrack): number {
  const len = Math.min(pattern.last_step || 16, 32);
  const row = pattern.drum_steps[trackIndex(track)] ?? [];
  let n = 0;
  for (let i = 0; i < len; i += 1) {
    if (row[i]?.active) n += 1;
  }
  return n;
}

function countSubSteps(pattern: Pattern, track: DrumTrack): number {
  const len = Math.min(pattern.last_step || 16, 16);
  const row = pattern.drum_steps[trackIndex(track)] ?? [];
  let n = 0;
  for (let i = 0; i < len; i += 1) {
    if (row[i]?.active && row[i]?.sub_step !== "off") n += 1;
  }
  return n;
}

function countActiveBass(pattern: Pattern): number {
  const len = Math.min(pattern.bass_last_step || 16, 32);
  let n = 0;
  for (let i = 0; i < len; i += 1) {
    if (pattern.bass_steps[i]?.active) n += 1;
  }
  return n;
}

export function bassPatternSignature(pattern: Pattern): string {
  const len = Math.min(pattern.bass_last_step || 16, 32);
  return pattern.bass_steps
    .slice(0, len)
    .map((s) => (s.active ? `${s.note}${s.accent ? "A" : ""}${s.slide ? "S" : ""}` : "."))
    .join(",");
}

export function captureLiveBaseline(pattern: Pattern): LiveBaseline {
  return {
    cutoff: pattern.bass.cutoff,
    resonance: pattern.bass.resonance,
    delay: pattern.fx.delay_level,
    reverb: pattern.fx.reverb_level,
    shuffle: pattern.shuffle,
    sidechain: pattern.fx.sidechain_depth,
    waveform: pattern.bass.waveform,
    overdriveOn: pattern.bass.overdrive_on,
    bassLastStep: pattern.bass_last_step,
    bassTranspose: pattern.bass_transpose,
    bdMuted: pattern.kit.voices[trackIndex("BD")].muted,
    bassMuted: pattern.bass.muted,
    bdCount: countActiveDrum(pattern, "BD"),
    ohCount: countActiveDrum(pattern, "OH"),
    chCount: countActiveDrum(pattern, "CH"),
    tomCount: countActiveDrum(pattern, "TOM"),
    hcCount: countActiveDrum(pattern, "HC") + countActiveDrum(pattern, "SD"),
    sdRollCount: countSubSteps(pattern, "SD"),
    bassSignature: bassPatternSignature(pattern),
  };
}

export function detectRootPitchClass(pattern: Pattern): number {
  const len = Math.min(pattern.bass_last_step || 16, 32);
  const counts = new Array<number>(12).fill(0);
  for (let i = 0; i < len; i += 1) {
    const step = pattern.bass_steps[i];
    if (step?.active) {
      const pc = ((Math.round(step.note) % 12) + 12) % 12;
      counts[pc] += step.accent ? 2 : 1;
    }
  }
  let bestPc = 0;
  let bestCount = 0;
  for (let pc = 0; pc < 12; pc += 1) {
    if (counts[pc] > bestCount) {
      bestCount = counts[pc];
      bestPc = pc;
    }
  }
  return bestPc;
}

export function analyzeLivePattern(pattern: Pattern): LiveAnalysis {
  const bdRow = pattern.drum_steps[trackIndex("BD")] ?? [];
  const bdSteps = countActiveDrum(pattern, "BD");
  const ohSteps = countActiveDrum(pattern, "OH");
  const chSteps = countActiveDrum(pattern, "CH");
  const tomSteps = countActiveDrum(pattern, "TOM");
  const sdSteps = countActiveDrum(pattern, "SD");
  const hcSteps = countActiveDrum(pattern, "HC");
  const bassSteps = countActiveBass(pattern);

  const bdMuted = pattern.kit.voices[trackIndex("BD")].muted;
  const ohMuted = pattern.kit.voices[trackIndex("OH")].muted;
  const chMuted = pattern.kit.voices[trackIndex("CH")].muted;
  const tomMuted = pattern.kit.voices[trackIndex("TOM")].muted;
  const sdMuted = pattern.kit.voices[trackIndex("SD")].muted;
  const hcMuted = pattern.kit.voices[trackIndex("HC")].muted;
  const bassMuted = pattern.bass.muted;

  const bdAudible = bdSteps > 0 && !bdMuted;
  const ohAudible = ohSteps > 0 && !ohMuted;
  const chAudible = chSteps > 0 && !chMuted;
  const tomAudible = tomSteps > 0 && !tomMuted;
  const backbeatAudible = (sdSteps > 0 && !sdMuted) || (hcSteps > 0 && !hcMuted);
  const bassAudible = bassSteps > 0 && !bassMuted;
  const bassMutedBreak = bassSteps > 0 && bassMuted && bdAudible;

  const isFourOnFloor = Boolean(
    bdRow[0]?.active && bdRow[4]?.active && bdRow[8]?.active && bdRow[12]?.active
  );

  // Steps where BD does not hit (ideal rhythmic pockets for syncopated toms/fills)
  const freeSteps: number[] = [];
  for (let i = 0; i < 16; i += 1) {
    if (!bdRow[i]?.active) freeSteps.push(i);
  }

  const rootPitchClass = detectRootPitchClass(pattern);
  const rootName = NOTE_NAMES[rootPitchClass];

  let energy = 0;
  if (bdAudible) energy += 28;
  if (bassAudible) energy += 22;
  if (ohAudible) energy += 12;
  if (chAudible) energy += 7;
  if (tomAudible) energy += 6;
  if (backbeatAudible) energy += 11;
  energy += Math.round(pattern.bass.cutoff * 14);
  energy += Math.round(pattern.bass.resonance * 6);
  if (pattern.bass.overdrive_on) energy += 5;
  energy = Math.max(0, Math.min(100, energy));

  let phase: LivePhase;
  if (!bdAudible && !bassAudible && !ohAudible && !chAudible && !backbeatAudible && !tomAudible) {
    phase = bdSteps > 0 && bdMuted ? "breakdown" : "empty";
  } else if (bdSteps > 0 && bdMuted) {
    phase = "breakdown";
  } else if (!bdAudible) {
    phase = "intro";
  } else if (energy >= 74 || (bassAudible && pattern.bass.cutoff >= 0.46)) {
    phase = "peak";
  } else if (pattern.bass.cutoff >= 0.34 || pattern.fx.reverb_level >= 0.34) {
    phase = "buildup";
  } else {
    phase = "groove";
  }

  return {
    phase,
    energy,
    bpm: pattern.bpm,
    isFourOnFloor,
    rootPitchClass,
    rootName,
    bdHasSteps: bdSteps > 0,
    bdAudible,
    ohAudible,
    chAudible,
    tomAudible,
    backbeatAudible,
    bassHasSteps: bassSteps > 0,
    bassAudible,
    bassMutedBreak,
    isPolyrhythm: pattern.bass_last_step !== 16 && pattern.bass_last_step !== 32,
    isTransposed: pattern.bass_transpose !== 0,
    freeSteps,
  };
}

function makeKnobFulfilled(goal: LiveKnobGoal): (pattern: Pattern, baseline: LiveBaseline) => boolean {
  return (pattern) => {
    const val = readKnobValue(pattern, goal.knob);
    if (goal.rangeMin !== undefined || goal.rangeMax !== undefined) {
      return (
        (goal.rangeMin === undefined || val >= goal.rangeMin - 1e-6) &&
        (goal.rangeMax === undefined || val <= goal.rangeMax + 1e-6)
      );
    }
    return Math.abs(val - goal.target) <= 0.05;
  };
}

function setDrumHits(
  helpers: LiveActionHelpers,
  track: DrumTrack,
  steps: { step: number; velocity?: number; accent?: boolean; sub_step?: "off" | "double" | "triple" | "flam" }[]
) {
  helpers.updateDrumVoice(track, { muted: false });
  for (const s of steps) {
    helpers.sendCommand({
      type: "set_drum_step",
      track,
      step: s.step,
      value: {
        active: true,
        velocity: s.velocity ?? 0.85,
        accent: s.accent ?? false,
        probability: 100,
        sub_step: s.sub_step ?? "off",
        sub_step_probability: 100,
      },
    });
  }
}

export function buildLiveSuggestions(
  pattern: Pattern,
  analysis: LiveAnalysis,
  staleBars: number,
  phraseBars: number,
  recentIds: readonly string[] = []
): LiveSuggestion[] {
  const highPriority: LiveSuggestion[] = [];
  const contextual: LiveSuggestion[] = [];
  const staleUrgent = staleBars >= phraseBars;

  // ============================================================================
  // 1. EMPTY PATTERN -> Start a groove
  // ============================================================================
  if (analysis.phase === "empty") {
    highPriority.push({
      id: "groove_starter",
      label: "Base 4/4 + 303",
      instruction:
        "Empieza tu sesión: activa el bombo (BD) en 1, 5, 9, 13 y una línea de bajo 303.",
      compactInstruction: "Activa BD 4/4 + BASS base",
      actionLabel: "Crear base",
      quantizeToBar1: false,
      supportsUndo: true,
      highlightTrack: "BD",
      isFulfilled: (p) => countActiveDrum(p, "BD") >= 4 || countActiveBass(p) >= 4,
      execute: (_p, h) => {
        setDrumHits(h, "BD", [
          { step: 0, velocity: 0.98, accent: true },
          { step: 4, velocity: 0.94 },
          { step: 8, velocity: 0.98, accent: true },
          { step: 12, velocity: 0.94 },
        ]);
        const notes = [36, 36, 43, 36, 36, 43, 36, 36, 44, 36, 36, 41, 36, 36, 36, 36];
        notes.forEach((note, step) => {
          const accent = step === 2 || step === 6 || step === 10 || step === 14;
          h.sendCommand({
            type: "set_bass_step",
            step,
            value: {
              active: true,
              note,
              accent,
              slide: false,
              probability: 100,
              gate: accent ? 0.68 : 0.42,
              tie: false,
            },
          });
        });
        h.updateBass({
          cutoff: 0.22,
          resonance: 0.78,
          decay: 0.26,
          env_mod: 0.58,
          accent_amount: 0.92,
        });
        h.sendCommand({ type: "set_playing", playing: true });
      },
    });
    return highPriority;
  }

  // ============================================================================
  // 2. ACTIVE RESOLUTIONS (Breakdown -> Drop, Drum Break -> Bass Return,
  //    Transpose -> Root, Polyrhythm -> 16 steps)
  // ============================================================================
  if (analysis.phase === "breakdown") {
    highPriority.push({
      id: "drop_impact",
      label: "Drop principal",
      instruction:
        "¡Suelta el Drop! Quita el mute de BD en el compás 1 y baja REVERB para volver con fuerza.",
      compactInstruction: "¡Drop en 1! Quita mute de BD",
      actionLabel: "Drop en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BD",
      isFulfilled: (p) => !p.kit.voices[trackIndex("BD")].muted,
      execute: (p, h) => {
        h.updateDrumVoice("BD", { muted: false });
        h.updateFx({ reverb_level: Math.min(p.fx.reverb_level, 0.2) });
        if (p.bass.cutoff < 0.36) h.updateBass({ cutoff: 0.42 });
        h.onSelectTrack("BD");
      },
    });

    const targetCutoff = Math.min(0.68, Math.max(0.46, pattern.bass.cutoff + 0.18));
    const cutoffGoal: LiveKnobGoal = {
      knob: "cutoff",
      target: targetCutoff,
      rangeMin: targetCutoff - 0.08,
      rangeMax: Math.min(0.84, targetCutoff + 0.14),
    };
    highPriority.push({
      id: "breakdown_riser",
      label: "Tensión en breakdown",
      instruction: `Estira el suspenso: sube (+) CUTOFF hacia ~${Math.round(targetCutoff * 100)}% antes de soltar el bombo.`,
      compactInstruction: `CUTOFF ↑+ ~${Math.round(targetCutoff * 100)}%`,
      actionLabel: "Subir tensión",
      quantizeToBar1: false,
      knobGoal: cutoffGoal,
      isFulfilled: makeKnobFulfilled(cutoffGoal),
      execute: (_p, h) => {
        h.updateBass({ cutoff: targetCutoff });
        h.updateFx({ reverb_level: 0.48, delay_level: 0.36 });
      },
    });
    return highPriority;
  }

  if (analysis.bassMutedBreak) {
    highPriority.push({
      id: "drop_bass_return",
      label: "Regreso del bajo 303",
      instruction:
        "Vuelve con el bajo: quita el mute de BASS en el compás 1 para aterrizar el groove completo.",
      compactInstruction: "Vuelve BASS en compás 1",
      actionLabel: "Entrar BASS en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p) => !p.bass.muted,
      execute: (_p, h) => {
        h.updateBass({ muted: false });
        h.onSelectTrack("BASS");
      },
    });
  }

  if (analysis.isTransposed) {
    highPriority.push({
      id: "resolve_transpose",
      label: "Volver a nota raíz",
      instruction: `Resuelve la armonía: devuelve la transposición del 303 a 0 st (${analysis.rootName}m) en el compás 1.`,
      compactInstruction: "Volver 303 a tono raíz en 1",
      actionLabel: "Resolver en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p) => p.bass_transpose === 0,
      execute: (_p, h) => {
        h.sendCommand({ type: "set_bass_transpose", semitones: 0 });
      },
    });
  }

  if (analysis.isPolyrhythm) {
    contextual.push({
      id: "restore_polyrhythm_16",
      label: "Alinear 303 a 16 pasos",
      instruction:
        "Vuelve a cuadrar el 303 en 16 pasos en el compás 1 para cerrar la polirritmia con precisión.",
      compactInstruction: "BASS de vuelta a 16 pasos",
      actionLabel: "Cuadrar a 16 en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p) => p.bass_last_step === 16,
      execute: (_p, h) => {
        h.sendCommand({ type: "set_bass_last_step", last_step: 16 });
      },
    });
  }

  // ============================================================================
  // 3. INTRO (No BD yet)
  // ============================================================================
  if (analysis.phase === "intro") {
    const syncopatedKick = analysis.bpm <= 126 && !analysis.isFourOnFloor;
    highPriority.push({
      id: "enter_kick",
      label: "Entrada de bombo",
      instruction: syncopatedKick
        ? "Suelta un bombo electro sincopado (BD en 1, 7 y 11) en el próximo compás 1."
        : "Suelta el bombo 4/4 (BD en 1, 5, 9 y 13) en el próximo compás 1 para arrancar el groove.",
      compactInstruction: syncopatedKick ? "Entra BD electro en 1" : "Entra BD 4/4 en 1",
      actionLabel: "Entrar BD en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BD",
      isFulfilled: (p) => countActiveDrum(p, "BD") >= 3 && !p.kit.voices[trackIndex("BD")].muted,
      execute: (_p, h) => {
        setDrumHits(
          h,
          "BD",
          syncopatedKick
            ? [
                { step: 0, velocity: 1, accent: true },
                { step: 6, velocity: 0.92 },
                { step: 10, velocity: 0.96, accent: true },
              ]
            : [
                { step: 0, velocity: 1, accent: true },
                { step: 4, velocity: 0.94 },
                { step: 8, velocity: 1, accent: true },
                { step: 12, velocity: 0.94 },
              ]
        );
        h.onSelectTrack("BD");
      },
    });

    if (!analysis.ohAudible) {
      highPriority.push({
        id: "add_oh_intro",
        label: "Open Hi-Hat de tensión",
        instruction:
          "Antes del bombo, agrega OPEN HIHAT (OH) en contratiempos 3, 7, 11 y 15 para generar impulso.",
        compactInstruction: "OH en 3, 7, 11 y 15",
        actionLabel: "Sumar OH en 1",
        quantizeToBar1: true,
        supportsUndo: true,
        highlightTrack: "OH",
        isFulfilled: (p) => countActiveDrum(p, "OH") >= 4 && !p.kit.voices[trackIndex("OH")].muted,
        execute: (_p, h) => {
          setDrumHits(h, "OH", [
            { step: 2, velocity: 0.82 },
            { step: 6, velocity: 0.82 },
            { step: 10, velocity: 0.84 },
            { step: 14, velocity: 0.88, accent: true },
          ]);
          h.onSelectTrack("OH");
        },
      });
    }
    return highPriority;
  }

  // ============================================================================
  // 4. GROOVE / BUILDUP / PEAK — RICH, RHYTHM-FITTED LIVE VARIATIONS (~20 ideas)
  // ============================================================================

  // A. Structural transitions (Breakdown, Drum Break, Strip-back)
  if (analysis.bdAudible) {
    const breakdownSuggestion: LiveSuggestion = {
      id: "trigger_breakdown",
      label: "Breakdown",
      instruction: staleUrgent
        ? "Buen momento para romper la monotonía: mutea BD en compás 1 y sube REVERB para preparar un Drop."
        : "Arma un Breakdown: mutea BD (SHIFT+BD) en compás 1 y abre REVERB para crear suspenso.",
      compactInstruction: "Breakdown en 1: mute BD + REVERB",
      actionLabel: "Breakdown en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BD",
      isFulfilled: (p) => p.kit.voices[trackIndex("BD")].muted,
      execute: (p, h) => {
        h.updateDrumVoice("BD", { muted: true });
        h.updateFx({
          reverb_level: Math.max(p.fx.reverb_level, 0.46),
          delay_level: Math.max(p.fx.delay_level, 0.34),
        });
      },
    };
    if (analysis.phase === "peak") {
      highPriority.push(breakdownSuggestion);
    } else {
      contextual.push(breakdownSuggestion);
    }
  }

  if (analysis.bdAudible && analysis.bassAudible) {
    contextual.push({
      id: "drum_break_mute_bass",
      label: "Solo batería (Drum Break)",
      instruction:
        "Crea un corte de batería: mutea BASS en el compás 1 durante 2–4 compases y vuelve a soltarlo con impacto.",
      compactInstruction: "Drum Break en 1: mutea BASS",
      actionLabel: "Solo batería en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p) => p.bass.muted,
      execute: (_p, h) => {
        h.updateBass({ muted: true });
      },
    });
  }

  if (analysis.bdAudible && analysis.bassAudible && (analysis.ohAudible || analysis.backbeatAudible)) {
    contextual.push({
      id: "strip_back_minimal",
      label: "Strip-back hipnótico",
      instruction:
        "Limpia la mezcla: silencia OH/HC en el compás 1 y deja solo BD + 303 oscuro para hipnotizar la pista.",
      compactInstruction: "Quita OH/HC en 1 (solo BD + 303)",
      actionLabel: "Dejar BD+303 en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "OH",
      isFulfilled: (p) =>
        p.kit.voices[trackIndex("OH")].muted && p.kit.voices[trackIndex("HC")].muted,
      execute: (p, h) => {
        h.updateDrumVoice("OH", { muted: true });
        h.updateDrumVoice("HC", { muted: true });
        h.updateBass({ cutoff: Math.min(p.bass.cutoff, 0.24) });
      },
    });
  }

  // B. 303 Polyrhythm, Harmonic Lift, Octave Jumps, Acid Slides & Waveform
  if (analysis.bassAudible && !analysis.isPolyrhythm) {
    const polyLen = analysis.isFourOnFloor ? 12 : 14;
    contextual.push({
      id: "polyrhythm_bass",
      label: `Polirritmia ${polyLen} pasos`,
      instruction: `Cambia el largo del 303 a ${polyLen} pasos en el compás 1: tu mismo riff girará sobre el ritmo sin sonar repetitivo.`,
      compactInstruction: `BASS a ${polyLen} pasos (polirritmia)`,
      actionLabel: `BASS ${polyLen}p en 1`,
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p, base) => p.bass_last_step !== base.bassLastStep,
      execute: (_p, h) => {
        h.sendCommand({ type: "set_bass_last_step", last_step: polyLen });
        h.onSelectTrack("BASS");
      },
    });
  }

  if (analysis.bassAudible && !analysis.isTransposed) {
    const liftSemis = analysis.bpm >= 136 ? 5 : 7;
    contextual.push({
      id: "transpose_lift",
      label: `Subida armónica +${liftSemis} st`,
      instruction: `Levanta la armonía: transpone el 303 +${liftSemis} semitonos en el compás 1 por 4 compases y luego regresa a ${analysis.rootName}m.`,
      compactInstruction: `Transponer 303 +${liftSemis} st en 1`,
      actionLabel: `+${liftSemis} st en 1`,
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p, base) => p.bass_transpose !== base.bassTranspose,
      execute: (_p, h) => {
        h.sendCommand({ type: "set_bass_transpose", semitones: liftSemis });
      },
    });
  }

  if (analysis.bassAudible) {
    contextual.push({
      id: "bass_octave_jumps",
      label: "Saltos de octava 303",
      instruction: `Da energía al 303 en ${analysis.rootName}m: sube una octava (+12) dos pasos acentuados con slide para un toque más ácido.`,
      compactInstruction: `Octava + slide 303 (${analysis.rootName}m)`,
      actionLabel: "Saltos octava en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p, base) => bassPatternSignature(p) !== base.bassSignature,
      execute: (p, h) => {
        const len = Math.min(p.bass_last_step || 16, 16);
        const candidates: number[] = [];
        for (let i = 0; i < len; i += 1) {
          if (p.bass_steps[i]?.active) candidates.push(i);
        }
        if (candidates.length === 0) return;
        const pickA = candidates.find((i) => p.bass_steps[i].accent) ?? candidates[Math.floor(candidates.length / 3)];
        const pickB = candidates[candidates.length - 2] ?? candidates[0];
        for (const step of new Set([pickA, pickB])) {
          const prev = p.bass_steps[step];
          const jumped = prev.note + 12 <= 58 ? prev.note + 12 : Math.max(24, prev.note - 12);
          h.sendCommand({
            type: "set_bass_step",
            step,
            value: { ...prev, active: true, note: jumped, accent: true, slide: true, gate: 0.9 },
          });
        }
        h.onSelectTrack("BASS");
      },
    });

    contextual.push({
      id: "bass_scale_variation",
      label: `Variación 303 (${analysis.rootName}m)`,
      instruction: `Refresca la melodía del 303 dentro de ${analysis.rootName}m: cambia 2 notas de cierre a la 5ª/7ª con slide.`,
      compactInstruction: `Variar cierre 303 en ${analysis.rootName}m`,
      actionLabel: "Variar 303 en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p, base) => bassPatternSignature(p) !== base.bassSignature,
      execute: (p, h) => {
        const len = Math.min(p.bass_last_step || 16, 16);
        const rootBase = 36 + analysis.rootPitchClass;
        const activeIdxs: number[] = [];
        for (let i = 0; i < len; i += 1) {
          if (p.bass_steps[i]?.active) activeIdxs.push(i);
        }
        if (activeIdxs.length === 0) return;
        const turnaroundIdx = activeIdxs[activeIdxs.length - 2] ?? activeIdxs[0];
        const midIdx = activeIdxs[Math.floor(activeIdxs.length / 2)] ?? activeIdxs[0];
        const iv =
          MINOR_ACID_INTERVALS[(turnaroundIdx + Math.round(p.bass.cutoff * 10)) % MINOR_ACID_INTERVALS.length];
        h.sendCommand({
          type: "set_bass_step",
          step: turnaroundIdx,
          value: {
            ...p.bass_steps[turnaroundIdx],
            active: true,
            note: Math.min(55, rootBase + iv),
            slide: true,
            accent: true,
            gate: 0.9,
          },
        });
        h.sendCommand({
          type: "set_bass_step",
          step: midIdx,
          value: {
            ...p.bass_steps[midIdx],
            active: true,
            note: rootBase + 7,
            accent: true,
            gate: 0.7,
          },
        });
        h.onSelectTrack("BASS");
      },
    });

    const nextWave = pattern.bass.waveform === "saw" ? "square" : "saw";
    contextual.push({
      id: "waveform_swap",
      label: `Cambiar 303 a ${nextWave.toUpperCase()}`,
      instruction:
        nextWave === "square"
          ? "Cambia el carácter del bajo: pasa el 303 de SAW a SQUARE (más hueco y profundo) en el compás 1."
          : "Devuelve filo ácido al bajo: pasa el 303 de SQUARE a SAW en el compás 1.",
      compactInstruction: `Onda 303 → ${nextWave.toUpperCase()} en 1`,
      actionLabel: `Pasar a ${nextWave.toUpperCase()}`,
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p, base) => p.bass.waveform !== base.waveform,
      execute: (_p, h) => {
        h.updateBass({ waveform: nextWave });
      },
    });
  }

  // C. Rhythm Layers tailored to the user's current kick pockets
  if (!analysis.ohAudible) {
    contextual.push({
      id: "add_oh",
      label: "Open Hi-Hat",
      instruction:
        "Abre el ritmo: suma OPEN HIHAT (OH) en contratiempos 3, 7, 11 y 15 en el compás 1.",
      compactInstruction: "Suma OH en 3, 7, 11 y 15",
      actionLabel: "Sumar OH en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "OH",
      isFulfilled: (p) => countActiveDrum(p, "OH") >= 4 && !p.kit.voices[trackIndex("OH")].muted,
      execute: (_p, h) => {
        setDrumHits(h, "OH", [
          { step: 2, velocity: 0.82 },
          { step: 6, velocity: 0.82 },
          { step: 10, velocity: 0.84 },
          { step: 14, velocity: 0.88, accent: true },
        ]);
        h.onSelectTrack("OH");
      },
    });
  }

  if (!analysis.chAudible) {
    contextual.push({
      id: "add_ch_drive",
      label: "Semicorcheas CH",
      instruction:
        "Acelera el pulso: mete CLOSED HIHAT (CH) suave en semicorcheas con dinámica para dar empuje y corte (choke) al OH.",
      compactInstruction: "CH con dinámica en compás 1",
      actionLabel: "Sumar CH en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "CH",
      isFulfilled: (p, base) => countActiveDrum(p, "CH") > base.chCount,
      execute: (_p, h) => {
        setDrumHits(h, "CH", [
          { step: 0, velocity: 0.56 },
          { step: 3, velocity: 0.42 },
          { step: 4, velocity: 0.56 },
          { step: 7, velocity: 0.44 },
          { step: 8, velocity: 0.58 },
          { step: 11, velocity: 0.42 },
          { step: 12, velocity: 0.56 },
          { step: 15, velocity: 0.48 },
        ]);
        h.onSelectTrack("CH");
      },
    });
  }

  if (!analysis.backbeatAudible) {
    contextual.push({
      id: "add_backbeat_hc",
      label: "Hand Clap 5 y 13",
      instruction:
        "Refuerza el groove: añade HAND CLAP (HC) en los pasos 5 y 13 en el compás 1.",
      compactInstruction: "Suma HC en 5 y 13",
      actionLabel: "Sumar HC en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "HC",
      isFulfilled: (p, base) =>
        countActiveDrum(p, "HC") + countActiveDrum(p, "SD") > base.hcCount,
      execute: (_p, h) => {
        setDrumHits(h, "HC", [
          { step: 4, velocity: 0.84 },
          { step: 12, velocity: 0.88, accent: true },
        ]);
        h.onSelectTrack("HC");
      },
    });
  }

  if (!analysis.tomAudible && analysis.freeSteps.length >= 3) {
    // Choose 3 syncopated pockets where BD does NOT hit so toms interlock cleanly
    const preferred = [3, 6, 11, 14, 15, 7, 10, 13];
    const pocketSteps = preferred.filter((s) => analysis.freeSteps.includes(s)).slice(0, 3);
    if (pocketSteps.length >= 2) {
      const displaySteps = pocketSteps.map((s) => s + 1).join(", ");
      contextual.push({
        id: "syncopated_toms",
        label: "Toms sincopados",
        instruction: `Añade percusión tribal en los huecos de tu bombo: coloca TOM en los pasos ${displaySteps}.`,
        compactInstruction: `TOM en huecos ${displaySteps}`,
        actionLabel: "Sumar TOM en 1",
        quantizeToBar1: true,
        supportsUndo: true,
        highlightTrack: "TOM",
        isFulfilled: (p, base) => countActiveDrum(p, "TOM") > base.tomCount,
        execute: (_p, h) => {
          setDrumHits(
            h,
            "TOM",
            pocketSteps.map((step, i) => ({
              step,
              velocity: i === pocketSteps.length - 1 ? 0.84 : 0.72,
              accent: i === pocketSteps.length - 1,
            }))
          );
          h.onSelectTrack("TOM");
        },
      });
    }
  }

  // TR-8S style snare sub-step roll at end of bar
  contextual.push({
    id: "tr8s_snare_roll",
    label: "Redoble SD 2X/3X",
    instruction:
      "Mete un redoble estilo TR-8S al cierre del compás: SNARE con sub-steps 2X/3X en los pasos 15 y 16.",
    compactInstruction: "Redoble SD en pasos 15 y 16",
    actionLabel: "Redoble en 1",
    quantizeToBar1: true,
    supportsUndo: true,
    highlightTrack: "SD",
    isFulfilled: (p, base) => countSubSteps(p, "SD") > base.sdRollCount,
    execute: (_p, h) => {
      setDrumHits(h, "SD", [
        { step: 14, velocity: 0.76, sub_step: "double" },
        { step: 15, velocity: 0.9, accent: true, sub_step: "triple" },
      ]);
      h.onSelectTrack("SD");
    },
  });

  // D. Filter, Resonance, Texture, Drive, Sidechain, Shuffle & Snap-back
  if (analysis.bassAudible && pattern.bass.cutoff < 0.44) {
    const openTarget = Math.min(0.62, Math.max(0.48, pattern.bass.cutoff + 0.22));
    const openGoal: LiveKnobGoal = {
      knob: "cutoff",
      target: openTarget,
      rangeMin: openTarget - 0.08,
      rangeMax: Math.min(0.84, openTarget + 0.16),
    };
    contextual.push({
      id: "filter_open",
      label: "Abrir CUTOFF",
      instruction: `Levanta energía progresivamente: sube (+) CUTOFF hacia ~${Math.round(openTarget * 100)}% para despertar el 303.`,
      compactInstruction: `CUTOFF ↑+ ~${Math.round(openTarget * 100)}%`,
      actionLabel: "Abrir filtro",
      quantizeToBar1: false,
      knobGoal: openGoal,
      isFulfilled: makeKnobFulfilled(openGoal),
      execute: (_p, h) => {
        h.updateBass({ cutoff: openTarget });
      },
    });
  } else if (analysis.bassAudible && pattern.bass.cutoff >= 0.42) {
    const closeGoal: LiveKnobGoal = {
      knob: "cutoff",
      target: 0.2,
      rangeMin: 0.1,
      rangeMax: 0.28,
    };
    contextual.push({
      id: "filter_close",
      label: "Cerrar CUTOFF",
      instruction:
        "Baja (-) CUTOFF hacia ~20% para volver a un pulso oscuro y tenso antes de la próxima subida.",
      compactInstruction: "CUTOFF ↓- ~20%",
      actionLabel: "Cerrar filtro",
      quantizeToBar1: false,
      knobGoal: closeGoal,
      isFulfilled: makeKnobFulfilled(closeGoal),
      execute: (_p, h) => {
        h.updateBass({ cutoff: 0.2 });
      },
    });
  }

  if (analysis.bassAudible && pattern.bass.resonance < 0.72) {
    const resoGoal: LiveKnobGoal = {
      knob: "resonance",
      target: 0.84,
      rangeMin: 0.76,
      rangeMax: 0.94,
    };
    contextual.push({
      id: "reso_bite",
      label: "Squelch RESO",
      instruction:
        "Sube (+) RESO hacia ~84% para sacar el filo líquido clásico del 303 sobre los acentos.",
      compactInstruction: "RESO ↑+ ~84%",
      actionLabel: "Subir RESO",
      quantizeToBar1: false,
      knobGoal: resoGoal,
      isFulfilled: makeKnobFulfilled(resoGoal),
      execute: (_p, h) => {
        h.updateBass({ resonance: 0.84 });
      },
    });
  }

  if (pattern.fx.delay_level < 0.22) {
    const dlyGoal: LiveKnobGoal = {
      knob: "delay",
      target: 0.32,
      rangeMin: 0.24,
      rangeMax: 0.52,
    };
    contextual.push({
      id: "fx_delay_space",
      label: "Eco 16d DELAY",
      instruction:
        "Sube (+) DELAY hacia ~32% para multiplicar el groove con rebotes sincronizados (16d).",
      compactInstruction: "DELAY ↑+ ~32%",
      actionLabel: "Subir DELAY",
      quantizeToBar1: false,
      knobGoal: dlyGoal,
      isFulfilled: makeKnobFulfilled(dlyGoal),
      execute: (_p, h) => {
        h.updateFx({ delay_level: 0.32, delay_feedback: 0.42, delay_sync: true, delay_division: 5 });
      },
    });
  }

  if (analysis.bassAudible && !pattern.bass.overdrive_on) {
    contextual.push({
      id: "overdrive_grit",
      label: "Overdrive 303",
      instruction:
        "Agrega suciedad de club: activa Overdrive en BASS para darle mordida cruda al 303.",
      compactInstruction: "Activa Overdrive en BASS",
      actionLabel: "Overdrive en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BASS",
      isFulfilled: (p) => p.bass.overdrive_on,
      execute: (_p, h) => {
        h.updateBass({ overdrive_on: true, overdrive_send: 0.42 });
        h.updateFx({ overdrive_drive: 0.4 });
      },
    });
  }

  if (analysis.bdAudible && analysis.bassAudible && pattern.fx.sidechain_depth < 0.26) {
    contextual.push({
      id: "sidechain_pump",
      label: "Bombeo Sidechain",
      instruction:
        "Haz respirar la mezcla: sube Sidechain (~42%) para que el 303 bombee alrededor del bombo.",
      compactInstruction: "Activar bombeo Sidechain",
      actionLabel: "Sidechain en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      isFulfilled: (p, base) => p.fx.sidechain_depth >= Math.max(0.32, base.sidechain + 0.12),
      execute: (_p, h) => {
        h.updateFx({ sidechain_depth: 0.42, sidechain_source: "BD" });
      },
    });
  }

  if (analysis.bpm <= 132 && Math.abs(pattern.shuffle) < 0.08) {
    contextual.push({
      id: "house_shuffle",
      label: "Swing / Shuffle",
      instruction:
        "Tu tempo pide groove humano: sube SHUFFLE a +18% para darle swing estilo House/Electro.",
      compactInstruction: "Subir SHUFFLE +18%",
      actionLabel: "Swing +18%",
      quantizeToBar1: false,
      supportsUndo: true,
      isFulfilled: (p, base) => Math.abs(p.shuffle - base.shuffle) >= 0.08,
      execute: (_p, h) => {
        h.sendCommand({ type: "set_shuffle", shuffle: 0.18 });
      },
    });
  }

  // Elektron Control-All style snap-back wash
  contextual.push({
    id: "snapback_wash",
    label: "Tensión extrema (Snap-back)",
    instruction:
      "Truco Elektron: dispara una ola de REVERB + RESO + DELAY por 2 compases y pulsa ↩ para volver de golpe al patrón limpio.",
    compactInstruction: "Ola FX + RESO (vuelve con ↩)",
    actionLabel: "Ola tensión",
    quantizeToBar1: false,
    supportsUndo: true,
    isFulfilled: (p, base) => p.fx.reverb_level >= Math.max(0.55, base.reverb + 0.2),
    execute: (p, h) => {
      h.updateBass({ resonance: Math.max(p.bass.resonance, 0.88), cutoff: Math.max(p.bass.cutoff, 0.56) });
      h.updateFx({ reverb_level: 0.62, delay_level: 0.44, delay_feedback: 0.6 });
    },
  });

  contextual.push({
    id: "trigger_fill",
    label: "Fill nativo",
    instruction:
      "Cierra la frase con un redoble rápido usando FILL (SHIFT + F#).",
    compactInstruction: "Dispara FILL al final del compás",
    actionLabel: "Disparar FILL",
    quantizeToBar1: false,
    isFulfilled: () => false,
    execute: (_p, h) => {
      h.sendCommand({ type: "trigger_fill" });
    },
  });

  // Push recently used ideas to the end so "Otra" always brings fresh variety
  const recentSet = new Set(recentIds);
  const freshContextual = contextual.filter((s) => !recentSet.has(s.id));
  const olderContextual = contextual.filter((s) => recentSet.has(s.id));

  return [...highPriority, ...freshContextual, ...olderContextual];
}
