import { trackIndex } from "../types/t8";
import {
  bassActive,
  bassSteps,
  drumsActive,
  drumSteps,
  knobMoved,
  stepTargets,
  trackReady,
  type BassHitSpec,
  type DrumHitSpec,
  type KnobGoal,
  type LessonRecipe,
  type ShaperBaseline,
  type TutorialDifficulty,
  type TutorialStep,
} from "./lessons";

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

// Exact @atsuo_pineappledonkey T-8 303 pattern (140 BPM · Cm)
// C2=36, F2=41, G2=43, G#2=44 · ONLY 4 accents on offbeats (steps 3, 7, 11, 15)
const ATSUO_BASS_PART1: BassHitSpec[] = [
  { step: 0, note: 36, gate: 0.42 },
  { step: 1, note: 36, gate: 0.42 },
  { step: 2, note: 43, accent: true, gate: 0.68 },
  { step: 3, note: 36, gate: 0.42 },
  { step: 4, note: 36, gate: 0.42 },
  { step: 5, note: 43, gate: 0.42 },
  { step: 6, note: 36, accent: true, gate: 0.68 },
  { step: 7, note: 36, gate: 0.42 },
];

const ATSUO_BASS_PART2: BassHitSpec[] = [
  { step: 8, note: 44, gate: 0.42 },
  { step: 9, note: 36, gate: 0.42 },
  { step: 10, note: 36, accent: true, gate: 0.68 },
  { step: 11, note: 41, gate: 0.42 },
  { step: 12, note: 36, gate: 0.42 },
  { step: 13, note: 36, gate: 0.42 },
  { step: 14, note: 36, accent: true, gate: 0.68 },
  { step: 15, note: 36, gate: 0.42 },
];

const ATSUO_OH_HITS: DrumHitSpec[] = [
  { track: "OH", step: 2, velocity: 0.82 },
  { track: "OH", step: 6, velocity: 0.82 },
  { track: "OH", step: 10, velocity: 0.84 },
  { track: "OH", step: 14, accent: true, velocity: 0.88 },
];

const ATSUO_BD_HITS: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true, velocity: 1.0 },
  { track: "BD", step: 4, velocity: 0.94 },
  { track: "BD", step: 8, accent: true, velocity: 1.0 },
  { track: "BD", step: 12, velocity: 0.94 },
];

const ATSUO_SYNTH_GOALS: KnobGoal[] = [
  { knob: "resonance", applyValue: 0.84, rangeMin: 0.72, rangeMax: 0.94 },
  { knob: "env_mod", applyValue: 0.82, rangeMin: 0.70, rangeMax: 0.94 },
  { knob: "decay", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.36 },
  { knob: "cutoff", applyValue: 0.46, rangeMin: 0.36, rangeMax: 0.76 },
];

const ATSUO_FX_GOALS: KnobGoal[] = [
  { knob: "delay", applyValue: 0.30, rangeMin: 0.18, rangeMax: 0.50 },
  { knob: "reverb", applyValue: 0.22, rangeMin: 0.12, rangeMax: 0.40 },
];

const ATSUO_KIT_GOALS: KnobGoal[] = [
  { knob: "bd_tune", applyValue: 0.36, rangeMin: 0.25, rangeMax: 0.42 },
  { knob: "bd_decay", applyValue: 0.70, rangeMin: 0.58, rangeMax: 0.84 },
  { knob: "oh_decay", applyValue: 0.46, rangeMin: 0.36, rangeMax: 0.58 },
];

const ATSUO_CLIMAX_GOALS: KnobGoal[] = [
  { knob: "cutoff", applyValue: 0.70, rangeMin: 0.60, rangeMax: 0.88 },
];

const ATSUO_OUTRO_GOALS: KnobGoal[] = [
  { knob: "cutoff", applyValue: 0.30, rangeMin: 0.16, rangeMax: 0.38 },
];

function buildAtsuoPerformanceSteps(difficulty: TutorialDifficulty): TutorialStep[] {
  const rawSteps: Omit<TutorialStep, "index" | "title">[] = [
    // 1. Arranca desde cero exactamente como @atsuo_pineappledonkey: PLAY + BASS 1-8
    {
      instruction:
        "Pulsa PLAY (▶), elige BASS y activa los pasos 1 a 8 (C2, G2 en 3 y 6, acentos en 3 y 7).",
      compactInstruction: "▶ PLAY + BASS 1–8 (G2 en 3 y 6)",
      confirmLabel: "✓ Primera mitad 303 sonando",
      requireTracks: ["BASS"],
      bassHits: ATSUO_BASS_PART1,
      targets: stepTargets(["BASS"], bassSteps(ATSUO_BASS_PART1), [{ kind: "play" }]),
      apply: {
        play: true,
        selectTrack: "BASS",
        bassHits: ATSUO_BASS_PART1,
      },
      isComplete: (ctx) =>
        ctx.playing && trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, ATSUO_BASS_PART1),
    },
    // 2. Completa el riff 303 (pasos 9-16) y deja correr 5s solo como en 0:24-0:48
    {
      instruction:
        "Completa BASS en los pasos 9 a 16 (G#2 en 9, F2 en 12, C2 en el resto, acentos en 11 y 15).",
      compactInstruction: "BASS 9–16 (G#2 en 9, F2 en 12)",
      confirmLabel: "✓ Riff 303 completo en Cm",
      holdSeconds: 5,
      holdInstruction:
        "Deja correr el riff 303 solo durante 5s para fijar el groove antes de meter el Hi-Hat.",
      holdCompactInstruction: "Escucha el 303 solo 5s · sigue OH",
      requireTracks: ["BASS"],
      bassHits: ATSUO_BASS_PART2,
      targets: stepTargets(["BASS"], bassSteps(ATSUO_BASS_PART2)),
      apply: {
        selectTrack: "BASS",
        bassHits: ATSUO_BASS_PART2,
      },
      isComplete: (ctx) => bassActive(ctx.pattern, ATSUO_BASS_PART2),
    },
    // 3. Entra Open Hi-Hat (OH) en contratiempo y mantén 6s creando tensión (0:49-0:55)
    {
      instruction:
        "Elige OPEN HIHAT (OH) y activa los 4 contratiempos en los pasos 3, 7, 11 y 15.",
      compactInstruction: "OH en contratiempos 3, 7, 11 y 15",
      confirmLabel: "✓ Open Hi-Hat en contratiempo",
      holdSeconds: 6,
      holdInstruction:
        "Mantén 303 + OH durante 6s creando tensión antes de soltar el bombo 4/4.",
      holdCompactInstruction: "Mantén 303 + OH 6s · viene BD",
      requireTracks: ["OH"],
      drumHits: ATSUO_OH_HITS,
      targets: stepTargets(["OH"], drumSteps(ATSUO_OH_HITS)),
      apply: {
        selectTrack: "OH",
        drumHits: ATSUO_OH_HITS,
      },
      isComplete: (ctx) => drumsActive(ctx.pattern, ATSUO_OH_HITS),
    },
    // 4. ¡Drop principal del Bombo 4/4! (0:56-1:05)
    {
      instruction:
        "¡Suelta el drop! Elige BASS DRUM (BD) y activa el bombo 4/4 en los pasos 1, 5, 9 y 13.",
      compactInstruction: "¡Drop! BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Drop 4/4 a 140 BPM",
      ...(difficulty !== "facil"
        ? {
            holdSeconds: 6,
            holdInstruction:
              "Mantén el drop principal 6s: siente el bombo 4/4 con el 303 antes de moldear el filtro.",
            holdCompactInstruction: "Mantén drop 6s · sigue filtro 303",
          }
        : {}),
      requireTracks: ["BD"],
      drumHits: ATSUO_BD_HITS,
      targets: stepTargets(["BD"], drumSteps(ATSUO_BD_HITS)),
      apply: {
        selectTrack: "BD",
        drumHits: ATSUO_BD_HITS,
      },
      isComplete: (ctx) => drumsActive(ctx.pattern, ATSUO_BD_HITS),
    },
  ];

  if (difficulty === "medio" || difficulty === "alto" || difficulty === "experto") {
    // 5. Esculpe el 303 (RESO +, ENV MOD +, DECAY -, CUTOFF +) y mantén 6s
    rawSteps.push({
      instruction:
        "Sube (+) RESO y ENV MOD, baja (-) DECAY para tensar los pasos sin acento y abre (+) CUTOFF.",
      compactInstruction: "RESO ↑+ · ENV MOD ↑+ · DECAY ↓- · CUTOFF ↑+",
      confirmLabel: "✓ Filtro ácido 303 bombeando",
      holdSeconds: 6,
      holdInstruction:
        "Mantén 6s: escucha cómo los 4 acentos en contratiempo bombean sobre los pasos cerrados.",
      holdCompactInstruction: "Mantén 303 ácido 6s · sigue FX",
      knobGoals: ATSUO_SYNTH_GOALS,
      targets: ATSUO_SYNTH_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        selectTrack: "BASS",
        bass: {
          cutoff: 0.46,
          resonance: 0.84,
          env_mod: 0.82,
          decay: 0.28,
          accent_amount: 0.92,
        },
      },
      isComplete: (ctx) => knobMoved(ctx, ATSUO_SYNTH_GOALS),
    });

    // 6. Espacio FX (DELAY +, REVERB +)
    rawSteps.push({
      instruction:
        "Sube (+) DELAY (16d) y REVERB para dar profundidad de club al 303.",
      compactInstruction: "DELAY ↑+ ~30% · REVERB ↑+ ~22%",
      confirmLabel: "✓ Espacio FX listo",
      ...(difficulty !== "medio"
        ? {
            holdSeconds: 5,
            holdInstruction:
              "Mantén 5s: siente el eco 16d del 303 antes de empujar el subgrave del bombo.",
            holdCompactInstruction: "Mantén FX 5s · sigue kit BD",
          }
        : {}),
      knobGoals: ATSUO_FX_GOALS,
      targets: ATSUO_FX_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        fx: {
          delay_level: 0.30,
          delay_feedback: 0.38,
          delay_division: 5,
          delay_sync: true,
          reverb_level: 0.22,
          reverb_decay: 0.48,
        },
      },
      isComplete: (ctx) => knobMoved(ctx, ATSUO_FX_GOALS),
    });
  }

  if (difficulty === "alto" || difficulty === "experto") {
    // 7. Pegada del bombo 909 en panel (1:06-1:10) + mantén 5s
    rawSteps.push({
      instruction:
        "Baja (-) BD TUNE para profundizar el subgrave, sube (+) BD DECAY y ajusta OH DECAY.",
      compactInstruction: "BD TUNE ↓- · BD DECAY ↑+ · OH DECAY",
      confirmLabel: "✓ Bombo profundo 909 listo",
      holdSeconds: 5,
      holdInstruction:
        "Mantén 5s el groove con el bombo profundo; prepárate para abrir el filtro al clímax.",
      holdCompactInstruction: "Mantén 5s · viene el clímax",
      knobGoals: ATSUO_KIT_GOALS,
      targets: ATSUO_KIT_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        selectTrack: "BD",
        drums: {
          BD: { tune: 0.36, decay: 0.70, level: 0.96 },
          OH: { decay: 0.46, level: 0.74 },
        },
      },
      isComplete: (ctx) => knobMoved(ctx, ATSUO_KIT_GOALS),
    });

    // 8. Variación Clímax (1:12-1:17): abre CUTOFF (+) y mantén 6s
    rawSteps.push({
      instruction:
        "Variación Clímax: sube (+) CUTOFF del 303 hacia ~70% para desatar el grito ácido del final.",
      compactInstruction: "Clímax: sube (+) CUTOFF ~70%",
      confirmLabel: "✓ Clímax ácido abierto",
      holdSeconds: 6,
      holdInstruction:
        "Mantén el clímax 6s: deja gritar el 303 antes de bajar el filtro para cerrar el corto.",
      holdCompactInstruction: "Mantén clímax 6s · sigue cierre",
      knobGoals: ATSUO_CLIMAX_GOALS,
      targets: ATSUO_CLIMAX_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        selectTrack: "BASS",
        bass: { cutoff: 0.70 },
      },
      isComplete: (ctx) => knobMoved(ctx, ATSUO_CLIMAX_GOALS),
    });

    // 9. Variación Cierre / Outro (1:18-1:20): baja CUTOFF (-) y mantén 4s
    rawSteps.push({
      instruction:
        "Variación Cierre: baja (-) CUTOFF del 303 hacia ~30% para cerrar el filtro como @atsuo_pineappledonkey.",
      compactInstruction: "Cierre: baja (-) CUTOFF ~30%",
      confirmLabel: "✓ Cierre oscuro del track",
      holdSeconds: 4,
      holdInstruction:
        "Mantén el cierre 4s: filtro oscuro y tenso rematando el corto del track.",
      holdCompactInstruction: "Mantén cierre 4s",
      knobGoals: ATSUO_OUTRO_GOALS,
      targets: ATSUO_OUTRO_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        selectTrack: "BASS",
        bass: { cutoff: 0.30 },
      },
      isComplete: (ctx) => knobMoved(ctx, ATSUO_OUTRO_GOALS),
    });
  }

  if (difficulty === "experto") {
    // 10. Sound Shapers: BD TR-909 + BASS SAW
    rawSteps.push({
      instruction:
        "En Sound Shapers, confirma el bombo en TR-909 con ataque firme y el 303 en onda SAW.",
      compactInstruction: "Shapers: BD TR-909 + BASS SAW",
      confirmLabel: "✓ Carácter TR-909 + 303 SAW",
      holdSeconds: 4,
      holdInstruction: "Escucha 4s el carácter TR-909 + SAW antes de activar Overdrive y Sidechain.",
      holdCompactInstruction: "Escucha 4s · sigue Overdrive",
      shaperTargets: ["bd_model_909", "bass_wave_saw"],
      shaperHint: {
        instruction:
          "En Sound Shapers, confirma el bombo en TR-909 con ataque firme y el 303 en onda SAW.",
        compactInstruction: "Shapers: BD TR-909 + BASS SAW",
      },
      openDrawerTab: "shapers",
      targets: [
        { kind: "shaper", shaper: "bd_model_909" },
        { kind: "shaper", shaper: "bass_wave_saw" },
      ],
      apply: {
        drums: { BD: { model: "tr909", attack: 0.68 } },
        bass: { waveform: "saw" },
      },
      isComplete: (ctx) =>
        ctx.pattern.kit.voices[trackIndex("BD")].model === "tr909" &&
        ctx.pattern.bass.waveform === "saw",
    });

    // 11. Sound Shapers: Overdrive BASS + Sidechain
    rawSteps.push({
      instruction:
        "Activa Overdrive en BASS y un toque de Sidechain en Sound Shapers para el punch final de estudio.",
      compactInstruction: "Shapers: Overdrive BASS + Sidechain",
      confirmLabel: "✓ Sesión de @atsuo_pineappledonkey completada",
      shaperTargets: ["bass_od", "sidechain"],
      shaperHint: {
        instruction:
          "Activa Overdrive en BASS y un toque de Sidechain en Sound Shapers para el punch final.",
        compactInstruction: "Shapers: Overdrive BASS + Sidechain",
      },
      openDrawerTab: "shapers",
      targets: [
        { kind: "shaper", shaper: "bass_od" },
        { kind: "shaper", shaper: "sidechain" },
      ],
      apply: {
        bass: { overdrive_on: true, overdrive_send: 0.38 },
        fx: { overdrive_drive: 0.34, sidechain_depth: 0.32 },
      },
      isComplete: (ctx) =>
        ctx.pattern.bass.overdrive_on ||
        shaperDelta(ctx.pattern.fx.sidechain_depth, ctx.shaperBaseline?.sidechainDepth, 0.12, 0.2) ||
        shaperDelta(ctx.pattern.fx.overdrive_drive, ctx.shaperBaseline?.odDrive, 0.12, 0.3),
    });
  }

  const total = rawSteps.length;
  return rawSteps.map((step, idx) => ({
    ...step,
    index: idx,
    title: `Paso ${idx + 1}/${total}`,
  }));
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
      "Corto en vivo de @atsuo_pineappledonkey en Roland T-8 (140 BPM · Cm): 16 pasos 303 con 4 acentos, OH contratiempo, drop BD 4/4, pausas cronometradas y barrido de clímax/cierre.",
    presetTagline:
      "Sesión T-8 por @atsuo_pineappledonkey · Acid Techno (140 BPM · Cm) — 16 pasos 303 con 4 acentos en contratiempo, OH y BD 909",
    canvasVoice: {
      drums: {
        BD: { model: "tr909", level: 0.96, attack: 0.68 },
        OH: { level: 0.74 },
      },
      bass: {
        waveform: "saw",
        level: 0.84,
        accent_amount: 0.92,
        delay_send: 0.38,
        reverb_send: 0.24,
        overdrive_send: 0.38,
      },
      fx: {
        delay_sync: true,
        delay_division: 5,
        delay_feedback: 0.38,
        reverb_decay: 0.48,
      },
    },
    customSteps: buildAtsuoPerformanceSteps,
    bd: {
      hits: ATSUO_BD_HITS,
      instruction:
        "Pulsa PLAY (▶), elige BASS DRUM (BD) y activa el bombo 4/4 a 140 BPM en los pasos 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo 4/4 a 140 BPM",
    },
    backbeat: {
      tracks: ["OH"],
      hits: ATSUO_OH_HITS,
      instruction:
        "Elige OPEN HIHAT (OH) y activa los 4 contratiempos en los pasos 3, 7, 11 y 15.",
      compactInstruction: "OH en contratiempos 3, 7, 11 y 15",
      confirmLabel: "✓ Open Hi-Hat en contratiempo",
    },
    hats: {
      tracks: ["BASS"],
      hits: [],
      bassHits: ATSUO_BASS_PART1,
      instruction:
        "Elige BASS y programa la primera mitad del 303 (pasos 1 a 8): base en C2 con G2 en los pasos 3 y 6, y acentos en 3 y 7.",
      compactInstruction: "BASS pasos 1–8 (G2 en 3 y 6 · acentos 3 y 7)",
      confirmLabel: "✓ Primera mitad 303 lista",
    },
    bass: {
      hits: ATSUO_BASS_PART2,
      instruction:
        "Completa la secuencia 303 en los pasos 9 a 16: G#2 en paso 9, F2 en paso 12, C2 en el resto y acentos en 11 y 15.",
      compactInstruction: "BASS pasos 9–16 (G#2 en 9, F2 en 12 · acentos 11 y 15)",
      confirmLabel: "✓ Línea 303 de @atsuo_pineappledonkey lista",
    },
    medioSynth: {
      knobGoals: ATSUO_SYNTH_GOALS,
      bass: {
        cutoff: 0.46,
        resonance: 0.84,
        env_mod: 0.82,
        decay: 0.28,
        accent_amount: 0.92,
      },
      instruction:
        "Sube (+) RESO y ENV MOD, baja (-) DECAY y abre (+) CUTOFF para clavar el timbre ácido del video.",
      compactInstruction: "RESO ↑+ · ENV MOD ↑+ · DECAY ↓- · CUTOFF ↑+",
      knobHint: {
        instruction: "Sube (+) RESO y ENV MOD, baja (-) DECAY y abre (+) CUTOFF.",
        compactInstruction: "RESO ↑+ · ENV MOD ↑+ · DECAY ↓- · CUTOFF ↑+",
      },
      confirmLabel: "✓ Filtro ácido 303 ajustado",
    },
    medioFx: {
      knobGoals: ATSUO_FX_GOALS,
      fx: {
        delay_level: 0.30,
        delay_feedback: 0.38,
        delay_division: 5,
        delay_sync: true,
        reverb_level: 0.22,
        reverb_decay: 0.48,
      },
      instruction: "Sube (+) DELAY (16d) y REVERB para dar espacio de club al 303.",
      compactInstruction: "DELAY ↑+ ~30% · REVERB ↑+ ~22%",
      knobHint: {
        instruction: "Sube (+) DELAY y REVERB para dar aire al loop.",
        compactInstruction: "DELAY ↑+ · REVERB ↑+",
      },
      confirmLabel: "✓ Espacio FX listo",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: ATSUO_KIT_GOALS,
      drums: {
        BD: { tune: 0.36, decay: 0.70, level: 0.96 },
        OH: { decay: 0.46, level: 0.74 },
      },
      instruction: "Baja (-) BD TUNE, sube (+) BD DECAY y ajusta OH DECAY.",
      compactInstruction: "BD TUNE ↓- · BD DECAY ↑+ · OH DECAY",
      knobHint: {
        instruction: "Baja (-) BD TUNE y sube (+) BD DECAY para lograr el bombo profundo.",
        compactInstruction: "BD TUNE ↓- · BD DECAY ↑+ · OH DECAY",
      },
      confirmLabel: "✓ Pegada del kit moldeada",
    },
    altoVariants: {
      tracks: ["BASS"],
      knobGoals: ATSUO_CLIMAX_GOALS,
      bass: { cutoff: 0.70 },
      instruction: "Sube (+) CUTOFF del 303 hacia ~70% para el clímax ácido.",
      compactInstruction: "Clímax: CUTOFF ↑+ ~70%",
      knobHint: {
        instruction: "Sube (+) CUTOFF del 303 hacia ~70%.",
        compactInstruction: "CUTOFF ↑+ ~70%",
      },
      confirmLabel: "✓ Clímax ácido abierto",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_saw"],
      drums: { BD: { model: "tr909", attack: 0.68 } },
      bass: { waveform: "saw" },
      instruction:
        "En Sound Shapers, confirma el bombo en TR-909 con ataque firme y el 303 en onda SAW.",
      compactInstruction: "Shapers: BD TR-909 + BASS SAW",
      confirmLabel: "✓ Carácter TR-909 + 303 SAW",
      check: (pattern) =>
        pattern.kit.voices[trackIndex("BD")].model === "tr909" &&
        pattern.bass.waveform === "saw",
    },
    expertoStudio: {
      shaperTargets: ["bass_od", "sidechain"],
      bass: { overdrive_on: true, overdrive_send: 0.38 },
      fx: { overdrive_drive: 0.34, sidechain_depth: 0.32 },
      instruction:
        "Activa Overdrive en BASS y un toque de Sidechain en Sound Shapers.",
      compactInstruction: "Shapers: Overdrive BASS + Sidechain",
      confirmLabel: "✓ Sesión de @atsuo_pineappledonkey en modo Experto",
      check: (pattern, baseline?: ShaperBaseline) =>
        pattern.bass.overdrive_on ||
        shaperDelta(pattern.fx.sidechain_depth, baseline?.sidechainDepth, 0.12, 0.2) ||
        shaperDelta(pattern.fx.overdrive_drive, baseline?.odDrive, 0.12, 0.3),
    },
  },
];
