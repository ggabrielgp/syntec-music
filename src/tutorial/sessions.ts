import { trackIndex } from "../types/t8";
import type { LessonRecipe, ShaperBaseline } from "./lessons";

function shaperDelta(
  current: number,
  baseline: number | undefined,
  minDelta: number,
  targetMin?: number
): boolean {
  if (baseline !== undefined && Math.abs(current - baseline) >= minDelta) return true;
  if (targetMin !== undefined && current >= targetMin) return true;
  return false;
}

// ============================================================================
// SESIONES REALES EN HARDWARE (Roland AIRA Compact T-8)
// ============================================================================

export const SESSION_RECIPES: readonly LessonRecipe[] = [
  // 1. @atsuo_pineappledonkey — Build T-8 303 pattern from empty (140 BPM · Cm)
  {
    id: "session-atsuo-303-from-empty",
    kind: "session",
    styleId: "acid-techno",
    name: "303 desde cero (T-8)",
    artist: "@atsuo_pineappledonkey",
    bpm: 140,
    blurb:
      "Sesión real de @atsuo_pineappledonkey en Roland T-8 a 140 BPM en Cm: 16 pasos 303 con acentos, notas G2/G#2/F2, OH en contratiempo y BD 4/4.",
    presetTagline:
      "Sesión T-8 por @atsuo_pineappledonkey · Acid Techno (140 BPM · Cm) — 16 pasos 303 con acentos, OH en contratiempo y BD 909",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 1.0 },
        { track: "BD", step: 4, velocity: 0.94 },
        { track: "BD", step: 8, accent: true, velocity: 1.0 },
        { track: "BD", step: 12, velocity: 0.94 },
      ],
      instruction:
        "Pulsa PLAY (▶), elige BASS DRUM (BD) y activa el bombo 4/4 a 140 BPM en los pasos 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo 4/4 a 140 BPM",
    },
    backbeat: {
      tracks: ["OH"],
      hits: [
        { track: "OH", step: 2, velocity: 0.82 },
        { track: "OH", step: 6, velocity: 0.82 },
        { track: "OH", step: 10, velocity: 0.84 },
        { track: "OH", step: 14, accent: true, velocity: 0.88 },
      ],
      instruction:
        "Elige OPEN HIHAT (OH) y activa los 4 contratiempos clásicos en los pasos 3, 7, 11 y 15 (como en el video de @atsuo_pineappledonkey).",
      compactInstruction: "OH en contratiempos 3, 7, 11 y 15",
      confirmLabel: "✓ Open Hi-Hat en contratiempo",
    },
    hats: {
      tracks: ["BASS"],
      hits: [],
      // Primera mitad de la línea 303 de @atsuo_pineappledonkey (pasos 1-8):
      // C2=36, G2=43 · Acentos en pasos 3, 5, 6 y 7
      bassHits: [
        { step: 0, note: 36 },
        { step: 1, note: 36 },
        { step: 2, note: 43, accent: true },
        { step: 3, note: 36 },
        { step: 4, note: 36, accent: true },
        { step: 5, note: 43, accent: true },
        { step: 6, note: 36, accent: true },
        { step: 7, note: 36 },
      ],
      instruction:
        "Elige BASS y programa la primera mitad del 303 (pasos 1 a 8): base en C2 con G2 en los pasos 3 y 6, y acentos en 3, 5, 6 y 7.",
      compactInstruction: "BASS pasos 1–8 (G2 en 3 y 6 + acentos)",
      confirmLabel: "✓ Primera mitad 303 lista",
    },
    bass: {
      // Segunda mitad de la línea 303 de @atsuo_pineappledonkey (pasos 9-16):
      // C2=36, F2=41, G#2=44 · Acentos en pasos 10, 11, 14 y 15
      hits: [
        { step: 8, note: 44 },
        { step: 9, note: 36, accent: true },
        { step: 10, note: 36, accent: true },
        { step: 11, note: 41 },
        { step: 12, note: 36 },
        { step: 13, note: 36, accent: true },
        { step: 14, note: 36, accent: true },
        { step: 15, note: 36 },
      ],
      instruction:
        "Completa la secuencia 303 de @atsuo_pineappledonkey en los pasos 9 a 16: G#2 en paso 9, F2 en paso 12, C2 en el resto y acentos en 10, 11, 14 y 15.",
      compactInstruction: "BASS pasos 9–16 (G#2 en 9, F2 en 12)",
      confirmLabel: "✓ Línea 303 de @atsuo_pineappledonkey lista",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.62, rangeMin: 0.45, rangeMax: 0.88 },
        { knob: "resonance", applyValue: 0.78, rangeMin: 0.64, rangeMax: 0.94 },
        { knob: "env_mod", applyValue: 0.74, rangeMin: 0.58, rangeMax: 0.92 },
      ],
      bass: {
        cutoff: 0.62,
        resonance: 0.78,
        env_mod: 0.74,
        decay: 0.42,
        accent_amount: 0.88,
      },
      instruction:
        "Sube RESO y ENV MOD del 303 y barre CUTOFF hacia arriba para desatar el squelch ácido del cierre del video.",
      compactInstruction: "RESO + ENV MOD altos + barrido CUTOFF",
      knobHint: {
        instruction: "Gira CUTOFF, RESO o ENV MOD del 303 para abrir el filtro ácido.",
        compactInstruction: "Gira CUTOFF, RESO o ENV MOD (303)",
      },
      confirmLabel: "✓ Filtro ácido 303 abierto",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.52 },
        { knob: "reverb", applyValue: 0.18, rangeMin: 0.08, rangeMax: 0.42 },
      ],
      fx: {
        delay_level: 0.24,
        delay_feedback: 0.42,
        reverb_level: 0.18,
        reverb_decay: 0.46,
      },
      instruction:
        "Añade un toque de DELAY y REVERB para darle profundidad de club al 303 sin embarrar los 16 pasos.",
      compactInstruction: "Toque sutil de DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para dar aire al loop.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Espacio FX listo",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: -0.1, rangeMin: -0.35, rangeMax: 0.15 },
        { knob: "bd_decay", applyValue: 0.52, rangeMin: 0.35, rangeMax: 0.75 },
        { knob: "oh_decay", applyValue: 0.44, rangeMin: 0.28, rangeMax: 0.68 },
      ],
      drums: {
        BD: { tune: -0.1, decay: 0.52, level: 0.94 },
        OH: { decay: 0.44, level: 0.76 },
      },
      instruction:
        "Retoca TUNE y DECAY del BD (y DECAY del OH) en el panel frontal para que el bombo golpee firme debajo del 303, igual que en la sesión.",
      compactInstruction: "Ajusta BD TUNE/DECAY y OH DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY del bombo (BD) para ajustar su pegada.",
        compactInstruction: "Gira BD TUNE o DECAY",
      },
      confirmLabel: "✓ Pegada del kit moldeada",
    },
    altoVariants: {
      tracks: ["CH"],
      drumHits: [
        { track: "CH", step: 0, velocity: 0.52 },
        { track: "CH", step: 4, velocity: 0.52 },
        { track: "CH", step: 8, velocity: 0.52 },
        { track: "CH", step: 12, velocity: 0.54 },
      ],
      instruction:
        "Plus de nivel Alto: agrega CLOSED HIHAT (CH) suave en 1, 5, 9 y 13 para marcar el pulso junto al bombo y cortar el OH con choke.",
      compactInstruction: "CH suave en 1, 5, 9 y 13 (choke OH)",
      confirmLabel: "✓ Groove de hats completo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_saw"],
      drums: {
        BD: { model: "tr909", attack: 150 },
      },
      bass: { waveform: "saw" },
      instruction:
        "En Sound Shapers, confirma el bombo en TR-909 con ataque firme y el 303 en onda SAW (el timbre exacto del T-8 de @atsuo_pineappledonkey).",
      compactInstruction: "Shapers: BD TR-909 + BASS SAW",
      confirmLabel: "✓ Carácter TR-909 + 303 SAW",
      check: (pattern) =>
        pattern.kit.voices[trackIndex("BD")].model === "tr909" &&
        pattern.bass.waveform === "saw",
    },
    expertoStudio: {
      shaperTargets: ["bass_od", "sidechain"],
      bass: { overdrive_on: true },
      fx: { overdrive_drive: 0.48, sidechain_depth: 0.28 },
      instruction:
        "Activa Overdrive en BASS y un toque de Sidechain en Sound Shapers para que el 303 muerda y respire con el bombo 909.",
      compactInstruction: "Shapers: Overdrive BASS + Sidechain",
      confirmLabel: "✓ Sesión de @atsuo_pineappledonkey en modo Experto",
      check: (pattern, baseline?: ShaperBaseline) =>
        pattern.bass.overdrive_on ||
        shaperDelta(pattern.fx.sidechain_depth, baseline?.sidechainDepth, 0.12, 0.2) ||
        shaperDelta(pattern.fx.overdrive_drive, baseline?.odDrive, 0.12, 0.4),
    },
  },
];
