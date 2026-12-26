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
  phaseLabel: string;
  energy: number;
  rootPitchClass: number;
  rootName: string;
  bdHasSteps: boolean;
  bdAudible: boolean;
  ohAudible: boolean;
  chAudible: boolean;
  backbeatAudible: boolean;
  bassAudible: boolean;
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
  badge: string;
  tone: "drop" | "tension" | "groove" | "variation" | "calm";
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
  bdMuted: boolean;
  bdCount: number;
  ohCount: number;
  hcCount: number;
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
    bdMuted: pattern.kit.voices[trackIndex("BD")].muted,
    bdCount: countActiveDrum(pattern, "BD"),
    ohCount: countActiveDrum(pattern, "OH"),
    hcCount: countActiveDrum(pattern, "HC") + countActiveDrum(pattern, "SD"),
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
  const bdSteps = countActiveDrum(pattern, "BD");
  const ohSteps = countActiveDrum(pattern, "OH");
  const chSteps = countActiveDrum(pattern, "CH");
  const sdSteps = countActiveDrum(pattern, "SD");
  const hcSteps = countActiveDrum(pattern, "HC");
  const bassSteps = countActiveBass(pattern);

  const bdMuted = pattern.kit.voices[trackIndex("BD")].muted;
  const ohMuted = pattern.kit.voices[trackIndex("OH")].muted;
  const chMuted = pattern.kit.voices[trackIndex("CH")].muted;
  const sdMuted = pattern.kit.voices[trackIndex("SD")].muted;
  const hcMuted = pattern.kit.voices[trackIndex("HC")].muted;
  const bassMuted = pattern.bass.muted;

  const bdAudible = bdSteps > 0 && !bdMuted;
  const ohAudible = ohSteps > 0 && !ohMuted;
  const chAudible = chSteps > 0 && !chMuted;
  const backbeatAudible = (sdSteps > 0 && !sdMuted) || (hcSteps > 0 && !hcMuted);
  const bassAudible = bassSteps > 0 && !bassMuted;

  const rootPitchClass = detectRootPitchClass(pattern);
  const rootName = NOTE_NAMES[rootPitchClass];

  // Compute musical energy 0..100
  let energy = 0;
  if (bdAudible) energy += 28;
  if (bassAudible) energy += 22;
  if (ohAudible) energy += 12;
  if (chAudible) energy += 7;
  if (backbeatAudible) energy += 11;
  energy += Math.round(pattern.bass.cutoff * 14);
  energy += Math.round(pattern.bass.resonance * 6);
  if (pattern.bass.overdrive_on) energy += 5;
  energy = Math.max(0, Math.min(100, energy));

  let phase: LivePhase;
  if (!bdAudible && !bassAudible && !ohAudible && !chAudible && !backbeatAudible) {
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

  const phaseLabels: Record<LivePhase, string> = {
    empty: "VACÍO",
    intro: "INTRO",
    groove: "GROOVE",
    buildup: "BUILD-UP",
    peak: "CLÍMAX",
    breakdown: "BREAKDOWN",
  };

  return {
    phase,
    phaseLabel: phaseLabels[phase],
    energy,
    rootPitchClass,
    rootName,
    bdHasSteps: bdSteps > 0,
    bdAudible,
    ohAudible,
    chAudible,
    backbeatAudible,
    bassAudible,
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

export function buildLiveSuggestions(
  pattern: Pattern,
  analysis: LiveAnalysis,
  staleBars: number,
  phraseBars: number
): LiveSuggestion[] {
  const list: LiveSuggestion[] = [];
  const staleUrgent = staleBars >= phraseBars;

  // 1. Empty pattern -> kick-start an acid groove
  if (analysis.phase === "empty") {
    list.push({
      id: "groove_starter",
      badge: "INICIO",
      tone: "groove",
      instruction:
        "Empieza la sesión: activa BD en 1, 5, 9, 13 y una línea 303 base (o pulsa Crear base).",
      compactInstruction: "Activa BD 4/4 + BASS base",
      actionLabel: "Crear base en 1",
      quantizeToBar1: false,
      supportsUndo: true,
      highlightTrack: "BD",
      isFulfilled: (p) => countActiveDrum(p, "BD") >= 4 || countActiveBass(p) >= 4,
      execute: (_p, h) => {
        for (const step of [0, 4, 8, 12]) {
          h.sendCommand({
            type: "set_drum_step",
            track: "BD",
            step,
            value: {
              active: true,
              velocity: 0.96,
              accent: step === 0 || step === 8,
              probability: 100,
              sub_step: "off",
              sub_step_probability: 100,
            },
          });
        }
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
        h.updateBass({ cutoff: 0.22, resonance: 0.78, decay: 0.26, env_mod: 0.58, accent_amount: 0.92 });
        h.sendCommand({ type: "set_playing", playing: true });
      },
    });
    return list;
  }

  // 2. Breakdown active (BD muted!) -> DROP is priority #1!
  if (analysis.phase === "breakdown") {
    list.push({
      id: "drop_impact",
      badge: "¡DROP!",
      tone: "drop",
      instruction:
        "¡Suelta el DROP en compás 1! Quita el mute de BD (SHIFT+BD), baja REVERB y abre energía.",
      compactInstruction: "¡DROP en 1! Quita mute BD",
      actionLabel: "Soltar DROP en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BD",
      isFulfilled: (p) => !p.kit.voices[trackIndex("BD")].muted,
      execute: (p, h) => {
        h.updateDrumVoice("BD", { muted: false });
        h.updateFx({
          reverb_level: Math.min(p.fx.reverb_level, 0.2),
        });
        if (p.bass.cutoff < 0.36) {
          h.updateBass({ cutoff: 0.42 });
        }
        h.onSelectTrack("BD");
      },
    });

    const targetCutoff = Math.min(0.68, Math.max(0.48, pattern.bass.cutoff + 0.2));
    const cutoffGoal: LiveKnobGoal = {
      knob: "cutoff",
      target: targetCutoff,
      rangeMin: targetCutoff - 0.08,
      rangeMax: Math.min(0.85, targetCutoff + 0.14),
    };
    list.push({
      id: "breakdown_riser",
      badge: "TENSIÓN",
      tone: "tension",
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
    return list;
  }

  // 3. Intro (no BD yet) -> Drop BD 4/4 or add OH tension
  if (analysis.phase === "intro") {
    list.push({
      id: "enter_kick",
      badge: "DROP BD",
      tone: "drop",
      instruction:
        "¡Entra el bombo! Selecciona BD y activa 1, 5, 9 y 13 en el próximo compás 1 para arrancar el groove.",
      compactInstruction: "Entra BD 4/4 en compás 1",
      actionLabel: "Entrar BD en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "BD",
      isFulfilled: (p) => countActiveDrum(p, "BD") >= 4 && !p.kit.voices[trackIndex("BD")].muted,
      execute: (_p, h) => {
        h.updateDrumVoice("BD", { muted: false });
        for (const step of [0, 4, 8, 12]) {
          h.sendCommand({
            type: "set_drum_step",
            track: "BD",
            step,
            value: {
              active: true,
              velocity: 0.96,
              accent: step === 0 || step === 8,
              probability: 100,
              sub_step: "off",
              sub_step_probability: 100,
            },
          });
        }
        h.onSelectTrack("BD");
      },
    });

    if (!analysis.ohAudible) {
      list.push({
        id: "add_oh_intro",
        badge: "TENSIÓN",
        tone: "tension",
        instruction:
          "Antes del bombo, mete OPEN HIHAT (OH) en contratiempos 3, 7, 11 y 15 para generar empuje.",
        compactInstruction: "OH en 3, 7, 11 y 15",
        actionLabel: "Entrar OH en 1",
        quantizeToBar1: true,
        supportsUndo: true,
        highlightTrack: "OH",
        isFulfilled: (p) => countActiveDrum(p, "OH") >= 4 && !p.kit.voices[trackIndex("OH")].muted,
        execute: (_p, h) => {
          h.updateDrumVoice("OH", { muted: false });
          for (const step of [2, 6, 10, 14]) {
            h.sendCommand({
              type: "set_drum_step",
              track: "OH",
              step,
              value: {
                active: true,
                velocity: 0.84,
                accent: step === 14,
                probability: 100,
                sub_step: "off",
                sub_step_probability: 100,
              },
            });
          }
          h.onSelectTrack("OH");
        },
      });
    }
    return list;
  }

  // 4. Peak / High Energy -> Breakdown, Darken Filter, or Fill
  if (analysis.phase === "peak") {
    list.push({
      id: "trigger_breakdown",
      badge: "BREAKDOWN",
      tone: "drop",
      instruction: staleUrgent
        ? "Llevas varios compases en clímax: mutea BD (SHIFT+BD) y sube REVERB en compás 1 para armar un Breakdown."
        : "Prepara un Breakdown: mutea BD en compás 1 y abre REVERB para luego volver con un Drop fuerte.",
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
    });

    const closeGoal: LiveKnobGoal = {
      knob: "cutoff",
      target: 0.2,
      rangeMin: 0.1,
      rangeMax: 0.28,
    };
    list.push({
      id: "filter_close",
      badge: "RESPIRO",
      tone: "calm",
      instruction:
        "Baja (-) CUTOFF hacia ~20% para cerrar el filtro y volver a un groove oscuro y tenso.",
      compactInstruction: "Baja (-) CUTOFF ~20%",
      actionLabel: "Cerrar filtro",
      quantizeToBar1: false,
      knobGoal: closeGoal,
      isFulfilled: makeKnobFulfilled(closeGoal),
      execute: (_p, h) => {
        h.updateBass({ cutoff: 0.2 });
      },
    });
  }

  // 5. Groove / Buildup / Peak contextual layering & variations
  if (!analysis.ohAudible) {
    list.push({
      id: "add_oh",
      badge: "GROOVE",
      tone: "groove",
      instruction:
        "Suma movimiento: elige OH y activa los contratiempos 3, 7, 11 y 15 en el próximo compás 1.",
      compactInstruction: "Suma OH en 3, 7, 11 y 15",
      actionLabel: "Sumar OH en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "OH",
      isFulfilled: (p) => countActiveDrum(p, "OH") >= 4 && !p.kit.voices[trackIndex("OH")].muted,
      execute: (_p, h) => {
        h.updateDrumVoice("OH", { muted: false });
        for (const step of [2, 6, 10, 14]) {
          h.sendCommand({
            type: "set_drum_step",
            track: "OH",
            step,
            value: {
              active: true,
              velocity: 0.84,
              accent: step === 14,
              probability: 100,
              sub_step: "off",
              sub_step_probability: 100,
            },
          });
        }
        h.onSelectTrack("OH");
      },
    });
  }

  if (analysis.bassAudible && pattern.bass.cutoff < 0.44) {
    const openTarget = Math.min(0.62, Math.max(0.48, pattern.bass.cutoff + 0.22));
    const openGoal: LiveKnobGoal = {
      knob: "cutoff",
      target: openTarget,
      rangeMin: openTarget - 0.08,
      rangeMax: Math.min(0.84, openTarget + 0.16),
    };
    list.push({
      id: "filter_open",
      badge: "TENSIÓN",
      tone: "tension",
      instruction: staleUrgent
        ? `Llevas ${staleBars} compases estable: sube (+) CUTOFF hacia ~${Math.round(openTarget * 100)}% para levantar energía.`
        : `Abre el 303: sube (+) CUTOFF hacia ~${Math.round(openTarget * 100)}% para empujar la mezcla hacia el clímax.`,
      compactInstruction: `CUTOFF ↑+ ~${Math.round(openTarget * 100)}%`,
      actionLabel: "Abrir filtro",
      quantizeToBar1: false,
      knobGoal: openGoal,
      isFulfilled: makeKnobFulfilled(openGoal),
      execute: (_p, h) => {
        h.updateBass({ cutoff: openTarget });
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
    list.push({
      id: "fx_delay_space",
      badge: "ESPACIO",
      tone: "tension",
      instruction:
        "Abre profundidad de club: sube (+) DELAY hacia ~32% para crear rebotes hipnóticos sobre el 303.",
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

  if (analysis.bassAudible) {
    list.push({
      id: "bass_scale_variation",
      badge: `303 ${analysis.rootName}m`,
      tone: "variation",
      instruction: `Varía el 303 sin desafinar (escala ${analysis.rootName}m): añade un slide y un salto a la 5ª/octava en el compás 1.`,
      compactInstruction: `Variación 303 en ${analysis.rootName}m`,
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

        // Pick 2 musical spots (near end of bar for turnaround + mid-bar accent/slide)
        const turnaroundIdx = activeIdxs[activeIdxs.length - 2] ?? activeIdxs[0];
        const accentIdx = activeIdxs[Math.floor(activeIdxs.length / 2)] ?? activeIdxs[0];
        const prevTurn = p.bass_steps[turnaroundIdx];
        const prevAcc = p.bass_steps[accentIdx];

        const nextInterval =
          MINOR_ACID_INTERVALS[(turnaroundIdx + Math.round(p.bass.cutoff * 10)) % MINOR_ACID_INTERVALS.length];
        const targetNote = Math.min(55, rootBase + nextInterval);

        h.sendCommand({
          type: "set_bass_step",
          step: turnaroundIdx,
          value: {
            ...prevTurn,
            active: true,
            note: targetNote,
            slide: true,
            accent: true,
            gate: 0.9,
          },
        });
        h.sendCommand({
          type: "set_bass_step",
          step: accentIdx,
          value: {
            ...prevAcc,
            active: true,
            accent: !prevAcc.accent,
            note: prevAcc.note === rootBase ? rootBase + 12 : rootBase + 7,
            gate: 0.72,
          },
        });
        h.onSelectTrack("BASS");
      },
    });
  }

  if (!analysis.backbeatAudible) {
    list.push({
      id: "add_backbeat_hc",
      badge: "EMPUJE",
      tone: "groove",
      instruction:
        "Sube la energía rítmica: elige HAND CLAP (HC) y activa los pasos 5 y 13 en el compás 1.",
      compactInstruction: "Suma HC en pasos 5 y 13",
      actionLabel: "Sumar HC en 1",
      quantizeToBar1: true,
      supportsUndo: true,
      highlightTrack: "HC",
      isFulfilled: (p, base) =>
        countActiveDrum(p, "HC") + countActiveDrum(p, "SD") > base.hcCount,
      execute: (_p, h) => {
        h.updateDrumVoice("HC", { muted: false });
        for (const step of [4, 12]) {
          h.sendCommand({
            type: "set_drum_step",
            track: "HC",
            step,
            value: {
              active: true,
              velocity: 0.86,
              accent: step === 12,
              probability: 100,
              sub_step: "off",
              sub_step_probability: 100,
            },
          });
        }
        h.onSelectTrack("HC");
      },
    });
  }

  // Always offer Breakdown + Fill as valid live transitions if BD is audible
  if (analysis.bdAudible && !list.some((s) => s.id === "trigger_breakdown")) {
    list.push({
      id: "trigger_breakdown",
      badge: "BREAKDOWN",
      tone: "drop",
      instruction:
        "Corta la rutina con un Breakdown: mutea BD en el compás 1 y sube REVERB para preparar un Drop.",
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
    });
  }

  list.push({
    id: "trigger_fill",
    badge: "FILL",
    tone: "variation",
    instruction:
      "Cierra la frase con un redoble: dispara FILL (SHIFT + F#) o pulsa Disparar FILL ahora.",
    compactInstruction: "Dispara FILL al final del compás",
    actionLabel: "Disparar FILL",
    quantizeToBar1: false,
    isFulfilled: () => false,
    execute: (_p, h) => {
      h.sendCommand({ type: "trigger_fill" });
    },
  });

  return list;
}
