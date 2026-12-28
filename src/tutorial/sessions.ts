import { trackIndex } from "../types/t8";
import { BREJCHA_SESSION_RECIPE } from "./brejchaSession";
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

// Calibrated directly against crates/syntec-dsp/src/bass303.rs:
// base_cutoff = 55 * 120^cutoff; unaccented stays dark & tight (cutoff 0.18, decay 0.22),
// while the 4 offbeat accents (3, 7, 11, 15) jump +2.5 octaves with accent_amount 0.96.
const ATSUO_SYNTH_GOALS: KnobGoal[] = [
  { knob: "cutoff", applyValue: 0.18, rangeMin: 0.10, rangeMax: 0.25 },
  { knob: "resonance", applyValue: 0.80, rangeMin: 0.70, rangeMax: 0.92 },
  { knob: "decay", applyValue: 0.22, rangeMin: 0.12, rangeMax: 0.30 },
  { knob: "env_mod", applyValue: 0.58, rangeMin: 0.48, rangeMax: 0.70 },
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
  { knob: "cutoff", applyValue: 0.50, rangeMin: 0.42, rangeMax: 0.66 },
];

const ATSUO_OUTRO_GOALS: KnobGoal[] = [
  { knob: "cutoff", applyValue: 0.16, rangeMin: 0.08, rangeMax: 0.24 },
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
        "Deja correr el riff 303 solo en Cm para fijar el groove antes del Hi-Hat.",
      holdCompactInstruction: "Escucha el 303 solo · sigue OH",
      holdNextCue: "Entra Open Hi-Hat (OH) en contratiempos",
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
        "Deja respirar el 303 + OH creando tensión antes de soltar el bombo 4/4.",
      holdCompactInstruction: "Mantén 303 + OH · viene BD",
      holdNextCue: "¡Drop del bombo 4/4 (BD)!",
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
              "¡Drop principal! Siente el bombo 4/4 con el 303 antes de moldear el filtro.",
            holdCompactInstruction: "Mantén drop · sigue filtro 303",
            holdNextCue: "Ajusta el filtro ácido 303",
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
    // 5. Esculpe el 303 (CUTOFF -, RESO +, DECAY -, ENV MOD +) y mantén 6s
    rawSteps.push({
      instruction:
        "Baja (-) CUTOFF y DECAY para oscurecer los pasos sin acento y sube (+) RESO y ENV MOD para que salten los 4 acentos.",
      compactInstruction: "CUTOFF ↓- · RESO ↑+ · DECAY ↓- · ENV MOD ↑+",
      confirmLabel: "✓ Filtro ácido 303 bombeando",
      holdSeconds: 6,
      holdInstruction:
        "Escucha cómo los 4 acentos en contratiempo explotan sobre los pasos oscuros.",
      holdCompactInstruction: "Mantén 303 ácido · sigue FX",
      holdNextCue: "Añade DELAY y REVERB",
      knobGoals: ATSUO_SYNTH_GOALS,
      targets: ATSUO_SYNTH_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        selectTrack: "BASS",
        bass: {
          cutoff: 0.18,
          resonance: 0.80,
          env_mod: 0.58,
          decay: 0.22,
          accent_amount: 0.96,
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
              "Siente el eco 16d del 303 antes de empujar el subgrave del bombo.",
            holdCompactInstruction: "Mantén FX · sigue kit BD",
            holdNextCue: "Profundiza el bombo (BD TUNE / DECAY)",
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
        "El groove ya tiene el bombo profundo; prepárate para abrir el filtro al clímax.",
      holdCompactInstruction: "Mantén groove · viene clímax",
      holdNextCue: "Sube (+) CUTOFF al clímax ácido",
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
        "Variación Clímax: sube (+) CUTOFF del 303 hacia ~50% para desatar el grito ácido del final.",
      compactInstruction: "Clímax: sube (+) CUTOFF ~50%",
      confirmLabel: "✓ Clímax ácido abierto",
      holdSeconds: 6,
      holdInstruction:
        "Deja gritar el filtro 303 en pleno clímax antes de bajar para cerrar el corto.",
      holdCompactInstruction: "Mantén clímax · sigue cierre",
      holdNextCue: "Baja (-) CUTOFF para el cierre",
      knobGoals: ATSUO_CLIMAX_GOALS,
      targets: ATSUO_CLIMAX_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        selectTrack: "BASS",
        bass: { cutoff: 0.50 },
      },
      isComplete: (ctx) => knobMoved(ctx, ATSUO_CLIMAX_GOALS),
    });

    // 9. Variación Cierre / Outro (1:18-1:20): baja CUTOFF (-) y mantén 4s
    rawSteps.push({
      instruction:
        "Variación Cierre: baja (-) CUTOFF del 303 hacia ~16% para cerrar el filtro como @atsuo_pineappledonkey.",
      compactInstruction: "Cierre: baja (-) CUTOFF ~16%",
      confirmLabel: "✓ Cierre oscuro del track",
      holdSeconds: 4,
      holdInstruction:
        "Filtro oscuro y tenso cerrando el corto del track.",
      holdCompactInstruction: "Cierre oscuro del track",
      holdNextCue: difficulty === "experto" ? "Sound Shapers (TR-909 + SAW)" : "¡Track completado!",
      knobGoals: ATSUO_OUTRO_GOALS,
      targets: ATSUO_OUTRO_GOALS.map((goal) => ({ kind: "knob", knob: goal.knob })),
      apply: {
        selectTrack: "BASS",
        bass: { cutoff: 0.16 },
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
      holdInstruction: "Escucha el carácter TR-909 + SAW antes de activar Overdrive y Sidechain.",
      holdCompactInstruction: "Carácter TR-909 + SAW",
      holdNextCue: "Activa Overdrive BASS + Sidechain",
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
// SARA LANDRY — GIRLBOSS (2025 · 160 BPM · B♭m / A# Minor / 3A · SIN SAMPLER)
// MIDI B♭m: F1=29, G#1=32, A#1=34, C#2=37, D#2=39, F2=41, F#2=42
// ============================================================================

const GIRLBOSS_BD_HITS: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true, velocity: 1.0 },
  { track: "BD", step: 4, accent: true, velocity: 1.0 },
  { track: "BD", step: 8, accent: true, velocity: 1.0 },
  { track: "BD", step: 12, accent: true, velocity: 1.0 },
];

const GIRLBOSS_CORE_PERC_HITS: DrumHitSpec[] = [
  { track: "OH", step: 2, velocity: 0.88 },
  { track: "OH", step: 6, velocity: 0.88 },
  { track: "OH", step: 10, velocity: 0.90 },
  { track: "OH", step: 14, accent: true, velocity: 0.94 },
  { track: "CH", step: 0, velocity: 0.70 },
  { track: "CH", step: 1, velocity: 0.78 },
  { track: "CH", step: 3, velocity: 0.82 },
  { track: "CH", step: 4, velocity: 0.70 },
  { track: "CH", step: 5, velocity: 0.78 },
  { track: "CH", step: 7, velocity: 0.82 },
  { track: "CH", step: 8, velocity: 0.70 },
  { track: "CH", step: 9, velocity: 0.78 },
  { track: "CH", step: 11, velocity: 0.82 },
  { track: "CH", step: 12, velocity: 0.70 },
  { track: "CH", step: 13, velocity: 0.78 },
  { track: "CH", step: 15, velocity: 0.84 },
  { track: "HC", step: 4, accent: true, velocity: 0.96 },
  { track: "HC", step: 12, accent: true, velocity: 0.96 },
  { track: "SD", step: 4, velocity: 0.90 },
  { track: "SD", step: 12, velocity: 0.90 },
];

const GIRLBOSS_TOM_HITS: DrumHitSpec[] = [
  { track: "TOM", step: 7, velocity: 0.84 },
  { track: "TOM", step: 14, velocity: 0.86 },
];

const GIRLBOSS_ALL_PERC_HITS: DrumHitSpec[] = [
  ...GIRLBOSS_CORE_PERC_HITS,
  ...GIRLBOSS_TOM_HITS,
];

const GIRLBOSS_BASS_HITS: BassHitSpec[] = [
  { step: 1, note: 34, accent: true, gate: 0.62 },
  { step: 2, note: 34, tie: true, gate: 0.95 },
  { step: 3, note: 37, slide: true, gate: 0.95 },
  { step: 5, note: 34, accent: true, gate: 0.62 },
  { step: 6, note: 29, slide: true, gate: 0.95 },
  { step: 7, note: 34, gate: 0.55 },
  { step: 9, note: 34, accent: true, gate: 0.62 },
  { step: 10, note: 34, tie: true, gate: 0.95 },
  { step: 11, note: 42, accent: true, slide: true, gate: 0.95 },
  { step: 13, note: 41, slide: true, gate: 0.95 },
  { step: 14, note: 37, gate: 0.58 },
  { step: 15, note: 34, accent: true, gate: 0.64 },
];

const GIRLBOSS_SYNTH_FX_GOALS: KnobGoal[] = [
  { knob: "cutoff", applyValue: 0.32, rangeMin: 0.24, rangeMax: 0.42 },
  { knob: "resonance", applyValue: 0.74, rangeMin: 0.64, rangeMax: 0.86 },
  { knob: "env_mod", applyValue: 0.84, rangeMin: 0.72, rangeMax: 0.95 },
  { knob: "reverb", applyValue: 0.42, rangeMin: 0.30, rangeMax: 0.56 },
  { knob: "delay", applyValue: 0.30, rangeMin: 0.20, rangeMax: 0.44 },
];

function buildGirlbossSteps(difficulty: TutorialDifficulty): TutorialStep[] {
  const stepLimit =
    difficulty === "facil"
      ? 6
      : difficulty === "medio"
        ? 8
        : difficulty === "alto"
          ? 10
          : 12;

  const allSteps: Omit<TutorialStep, "index" | "title">[] = [
    // 1. Bombo 909 a 160 BPM
    {
      instruction:
        "Pulsa PLAY (▶), selecciona BASS DRUM (BD) y activa el bombo 909 en 1, 5, 9 y 13 a 160 BPM.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13 (160 BPM)",
      confirmLabel: "✓ Bombo 909 a 160 BPM golpeando",
      requireTracks: ["BD"],
      drumHits: GIRLBOSS_BD_HITS,
      targets: stepTargets(["BD"], drumSteps(GIRLBOSS_BD_HITS), [{ kind: "play" }]),
      apply: {
        play: true,
        selectTrack: "BD",
        drumHits: GIRLBOSS_BD_HITS,
      },
      isComplete: (ctx) =>
        ctx.playing && trackReady(ctx, ["BD"]) && drumsActive(ctx.pattern, GIRLBOSS_BD_HITS),
    },
    // 2. Hats abrasivos y backbeat industrial
    {
      instruction:
        "Programa hats abrasivos y backbeat industrial: OH en 3, 7, 11, 15; CH en semicorcheas; HC y SD en 5 y 13 (+ TOM en 8 y 15).",
      compactInstruction: "OH contratiempo + CH + HC/SD en 5 y 13",
      confirmLabel: "✓ Percusión industrial Neo-Rave lista",
      requireTracks: ["OH", "CH", "HC", "SD"],
      drumHits: GIRLBOSS_CORE_PERC_HITS,
      targets: stepTargets(["OH", "CH", "HC", "SD"], drumSteps(GIRLBOSS_CORE_PERC_HITS)),
      apply: {
        selectTrack: "OH",
        drumHits: GIRLBOSS_ALL_PERC_HITS,
      },
      isComplete: (ctx) => drumsActive(ctx.pattern, GIRLBOSS_CORE_PERC_HITS),
    },
    // 3. Bloquear tonalidad en LIVE DJ (A# Minor / B♭m · 3A, sin Sampler)
    {
      instruction:
        "Abre LIVE DJ (sin usar Sampler) y activa HARMONIC SCALE LOCK en A# (B♭) · Minor (Camelot 3A) para que todo el bajo 303 y las transiciones queden afinados en la tonalidad oscura de GIRLBOSS.",
      compactInstruction: "LIVE DJ → SCALE LOCK: A# Minor (3A) para afinar todo el track",
      confirmLabel: "✓ Escala bloqueada en A# Minor (B♭m · 3A)",
      targets: [
        { kind: "ui", ui: "open_dj" },
        { kind: "ui", ui: "scale_lock_toggle" },
        { kind: "ui", ui: "scale_lock_root" },
        { kind: "ui", ui: "scale_lock_scale" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.djStageOpen) {
          return {
            ui: "open_dj",
            badge: { label: "Pulsa LIVE DJ", direction: "action" },
            instruction:
              "Pulsa LIVE DJ en la barra superior para abrir el escenario DJ y bloquear la escala armónica (no usaremos el Sampler).",
            compactInstruction: "Pulsa LIVE DJ arriba",
          };
        }
        if (!ctx.scaleLock?.enabled) {
          return {
            ui: "scale_lock_toggle",
            badge: { label: "Activa SCALE LOCK", direction: "action" },
            instruction:
              "Pulsa SCALE LOCK en la barra armónica para cuantizar cualquier nota o transición a la escala de GIRLBOSS.",
            compactInstruction: "Activa SCALE LOCK",
          };
        }
        if (ctx.scaleLock.root !== 10) {
          return {
            ui: "scale_lock_root",
            badge: { label: "Elige A#", direction: "action" },
            instruction:
              "En ROOT selecciona A# (B♭) para fijar la tónica de GIRLBOSS.",
            compactInstruction: "ROOT → Elige A#",
          };
        }
        return {
          ui: "scale_lock_scale",
          badge: { label: "Elige Minor", direction: "action" },
          instruction:
            "En SCALE selecciona Minor para completar A# Minor (Camelot 3A).",
          compactInstruction: "SCALE → Elige Minor",
        };
      },
      apply: {
        openDjStage: true,
        scaleLock: { enabled: true, root: 10, scale: "minor" },
      },
      isComplete: (ctx) =>
        Boolean(
          ctx.scaleLock?.enabled &&
            ctx.scaleLock.root === 10 &&
            ctx.scaleLock.scale === "minor"
        ),
    },
    // 4. Bajo Bouncing 303 en B♭ menor
    {
      instruction:
        "Elige BASS y programa el bajo Bouncing 303 en B♭m (pasos 2–4, 6–8, 10–12 y 14–16 con acentos y slides F#2 → F2).",
      compactInstruction: "BASS Bouncing 303 en B♭m (slides F#2→F2)",
      confirmLabel: "✓ Línea Bouncing 303 en B♭m activa",
      requireTracks: ["BASS"],
      bassHits: GIRLBOSS_BASS_HITS,
      targets: stepTargets(["BASS"], bassSteps(GIRLBOSS_BASS_HITS)),
      apply: {
        selectTrack: "BASS",
        bassHits: GIRLBOSS_BASS_HITS,
      },
      isComplete: (ctx) => bassActive(ctx.pattern, GIRLBOSS_BASS_HITS),
    },
    // 5. Moldear 303 + cámara industrial
    {
      instruction:
        "Moldea el 303 y la cámara industrial: CUTOFF ~32%, RESO ~74%, ENV MOD ~84%, REVERB ~42% y DELAY ~30%.",
      compactInstruction: "CUTOFF 32% · RESO 74% · ENV 84% · REV 42% · DLY 30%",
      confirmLabel: "✓ Timbre 303 ácido y cámara industrial",
      knobGoals: GIRLBOSS_SYNTH_FX_GOALS,
      targets: GIRLBOSS_SYNTH_FX_GOALS.map((g) => ({ kind: "knob", knob: g.knob })),
      apply: {
        selectTrack: "BASS",
        bass: {
          cutoff: 0.32,
          resonance: 0.74,
          env_mod: 0.84,
          decay: 0.36,
          accent_amount: 0.94,
        },
        fx: {
          reverb_level: 0.42,
          reverb_decay: 0.62,
          delay_level: 0.30,
          delay_feedback: 0.42,
          delay_sync: true,
          delay_division: 5,
        },
      },
      isComplete: (ctx) => knobMoved(ctx, GIRLBOSS_SYNTH_FX_GOALS),
    },
    // 6. Sound Shapers Hard Techno
    {
      instruction:
        "En Sound Shapers: BD TR-909 + Od.On, HC en HAND CLAP (TR-909 con overdrive), BASS SAW + Od.On, y sube Sidechain (SC) hacia ~85%.",
      compactInstruction: "Shapers: 909 + BD/BASS Od.On · HC HAND CLAP · SC ~85%",
      confirmLabel: "✓ Motor Hard Techno + Sidechain al 85%",
      openDrawerTab: "shapers",
      shaperTargets: [
        "bd_model_909",
        "bd_od",
        "hc_clap",
        "bass_wave_saw",
        "bass_od",
        "sidechain",
      ],
      shaperGoals: {
        sidechain: 0.85,
      },
      shaperHint: {
        instruction:
          "En Sound Shapers: BD TR-909 + Od.On, HC HAND CLAP (TR-909), BASS SAW + Od.On y Sidechain ~85%.",
        compactInstruction: "909 + Od.On · HC CLAP · SAW · SC 85%",
      },
      targets: [
        { kind: "shaper", shaper: "bd_model_909" },
        { kind: "shaper", shaper: "bd_od" },
        { kind: "shaper", shaper: "hc_clap" },
        { kind: "shaper", shaper: "bass_wave_saw" },
        { kind: "shaper", shaper: "bass_od" },
        { kind: "shaper", shaper: "sidechain" },
      ],
      apply: {
        drums: {
          BD: {
            model: "tr909",
            overdrive_on: true,
            overdrive_send: 0.78,
            tune: 0.38,
            decay: 0.76,
            attack: 0.78,
            level: 1.0,
          },
          HC: {
            model: "tr909",
            hc_mode: "hand_clap",
            tune: 0.52,
            decay: 0.36,
            color: 0.62,
            overdrive_on: true,
            overdrive_send: 0.42,
            level: 0.86,
          },
        },
        bass: {
          waveform: "saw",
          overdrive_on: true,
          overdrive_send: 0.68,
        },
        fx: {
          overdrive_drive: 0.62,
          sidechain_depth: 0.85,
        },
      },
      isComplete: (ctx) =>
        ctx.pattern.kit.voices[trackIndex("BD")].model === "tr909" &&
        ctx.pattern.kit.voices[trackIndex("BD")].overdrive_on &&
        ctx.pattern.kit.voices[trackIndex("HC")].hc_mode === "hand_clap" &&
        ctx.pattern.bass.waveform === "saw" &&
        ctx.pattern.bass.overdrive_on &&
        ctx.pattern.fx.sidechain_depth >= 0.65,
    },
    // 7. Abrir STUDIO, activar SONG y armar bloques de GIRLBOSS
    {
      instruction:
        "Abre STUDIO, activa SONG y arma 4 bloques de 4B: Intro (1–4, con mutes -SD/-HC/-303 para arrancar solo con bombo y hats), Groove (5–8, entra todo), Drop 1 (9–12) y Drop 1B (13–16). Recuerda: PLAY STUDIO reproduce el Playlist completo y es independiente del PLAY del T-8.",
      compactInstruction: "STUDIO → SONG: Intro (-SD/-HC/-303) · Groove · Drop 1 · Drop 1B",
      confirmLabel: "✓ Estructura 16B de GIRLBOSS en STUDIO",
      targets: [
        { kind: "ui", ui: "open_studio" },
        { kind: "ui", ui: "studio_song_mode" },
        { kind: "ui", ui: "studio_pattern_bar_0" },
        { kind: "ui", ui: "studio_pattern_bar_4" },
        { kind: "ui", ui: "studio_pattern_bar_8" },
        { kind: "ui", ui: "studio_pattern_bar_12" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction:
              "Pulsa STUDIO en la barra superior para abrir el Playlist multi-capa (PLAY STUDIO es independiente de PLAY T-8).",
            compactInstruction: "Pulsa STUDIO arriba",
          };
        }
        if (!ctx.songMode) {
          return {
            ui: "studio_song_mode",
            badge: { label: "Activa SONG", direction: "action" },
            instruction:
              "Pulsa SONG para que el motor siga la línea de tiempo del Playlist en lugar de un solo patrón.",
            compactInstruction: "Activa SONG",
          };
        }
        const clips = ctx.songArrangement?.pattern_clips ?? [];
        const hasBar = (bar: number) =>
          clips.some((c) => c.start_bar <= bar && bar < c.start_bar + c.length_bars);
        if (!hasBar(0)) {
          return {
            ui: "studio_pattern_bar_0",
            badge: { label: "1/4 · Clic compás 1", direction: "action" },
            instruction:
              "1/4 · Haz clic en el compás 1 de T-8 PATTERNS para colocar el bloque Intro (1–4).",
            compactInstruction: "1/4 · Clic compás 1 (Intro)",
          };
        }
        if (!hasBar(4)) {
          return {
            ui: "studio_pattern_bar_4",
            badge: { label: "2/4 · Clic compás 5", direction: "action" },
            instruction:
              "2/4 · Ahora haz clic en el compás 5 para colocar el bloque Groove (5–8).",
            compactInstruction: "2/4 · Clic compás 5 (Groove)",
          };
        }
        if (!hasBar(8)) {
          return {
            ui: "studio_pattern_bar_8",
            badge: { label: "3/4 · Clic compás 9", direction: "action" },
            instruction:
              "3/4 · Ahora haz clic en el compás 9 para colocar el bloque Drop 1 (9–12).",
            compactInstruction: "3/4 · Clic compás 9 (Drop 1)",
          };
        }
        if (!hasBar(12)) {
          return {
            ui: "studio_pattern_bar_12",
            badge: { label: "4/4 · Clic compás 13", direction: "action" },
            instruction:
              "4/4 · Por último, haz clic en el compás 13 para colocar el bloque Drop 1B (13–16).",
            compactInstruction: "4/4 · Clic compás 13 (Drop 1B)",
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "setup_girlboss_arrangement",
      },
      isComplete: (ctx) => {
        if (!ctx.songStudioOpen || !ctx.songMode) return false;
        const clips = ctx.songArrangement?.pattern_clips ?? [];
        const allFourBarsCovered = [0, 4, 8, 12].every((bar) =>
          clips.some((c) => c.start_bar <= bar && bar < c.start_bar + c.length_bars)
        );
        return allFourBarsCovered || clips.length >= 4;
      },
    },
    // 8. Grabar Capa 1 (Layer 1 — Rumble Sub-Kick)
    {
      instruction:
        "Graba Layer 1 (Rumble Sub-Kick) con Solo Drums (1B/2B o LIBRE + ■ PARAR Y GUARDAR) y baja su filtro FLT a -55%: el paso-bajo elimina agudos y medios para dejar solo un subgrave retumbante (Rumble) debajo del bombo 909.",
      compactInstruction: "Layer 1: ● REC Solo Drums + ▼ FLT -55% (sub-bass Rumble)",
      confirmLabel: "✓ Capa 1 (Rumble Sub-Kick) grabada",
      targets: [
        { kind: "ui", ui: "studio_rec_drums_l1" },
        { kind: "ui", ui: "studio_stop_save" },
        { kind: "ui", ui: "studio_layer1_flt" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction: "Pulsa STUDIO para volver al Playlist y grabar Layer 1.",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        if (ctx.songCaptureRecording) {
          return {
            ui: "studio_stop_save",
            badge: { label: "■ PARAR Y GUARDAR", direction: "action" },
            instruction: "Pulsa ■ PARAR Y GUARDAR cuando quieras cerrar y guardar Layer 1.",
            compactInstruction: "Pulsa ■ PARAR Y GUARDAR",
          };
        }
        const hasLayer1Clip = Boolean(
          ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 0)
        );
        if (!hasLayer1Clip) {
          return {
            ui: "studio_rec_drums_l1",
            badge: { label: "Graba Solo Drums", direction: "action" },
            instruction:
              "Ya dejamos preconfigurado Solo Drums en Layer 1 (2B): pulsa ● REC CAPA para capturar el bombo y convertirlo en un Rumble subgrave.",
            compactInstruction: "Solo Drums → ● REC CAPA (Layer 1)",
          };
        }
        const flt = ctx.songArrangement?.tracks[0]?.filter ?? 0;
        if (flt > -0.25) {
          return {
            ui: "studio_layer1_flt",
            badge: { label: "▼ Baja FLT a -55%", direction: "down" },
            instruction:
              `Baja el slider FLT de Layer 1 hacia -55% (actual ${Math.round(flt * 100)}%) para recortar agudos y dejar solo el Rumble subgrave.`,
            compactInstruction: `Layer 1: ▼ Baja FLT a -55% (${Math.round(flt * 100)}%)`,
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "record_rumble_layer",
      },
      isComplete: (ctx) =>
        Boolean(
          ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 0) &&
            (ctx.songArrangement?.tracks[0]?.filter ?? 0) <= -0.25
        ),
    },
    // 9. Grabar Capa 2 (Layer 2 — Acid Lead / Impacto corto)
    {
      instruction:
        "Graba Layer 2 (Acid Lead 303) con Solo 303 (1/2B, 1B o LIBRE + ■ PARAR Y GUARDAR): así capturas una capa de audio independiente del sintetizador 303 que luego podrás estirar o apilar sobre el Drop.",
      compactInstruction: "Layer 2: ● REC Solo 303 (capa Acid Lead independiente)",
      confirmLabel: "✓ Capa 2 (Acid Lead 303) grabada",
      targets: [
        { kind: "ui", ui: "studio_rec_303_l2" },
        { kind: "ui", ui: "studio_stop_save" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction: "Pulsa STUDIO para grabar Layer 2 (Acid Lead 303).",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        if (ctx.songCaptureRecording) {
          return {
            ui: "studio_stop_save",
            badge: { label: "■ PARAR Y GUARDAR", direction: "action" },
            instruction: "Pulsa ■ PARAR Y GUARDAR para finalizar la toma de Layer 2.",
            compactInstruction: "Pulsa ■ PARAR Y GUARDAR",
          };
        }
        const hasLayer2Clip = Boolean(
          ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 1)
        );
        if (!hasLayer2Clip) {
          return {
            ui: "studio_rec_303_l2",
            badge: { label: "Graba Solo 303", direction: "action" },
            instruction:
              "Ya dejamos preconfigurado Solo 303 en Layer 2 (1B · compás 9): pulsa ● REC CAPA para grabar el Acid Lead como capa independiente.",
            compactInstruction: "Solo 303 → ● REC CAPA (Layer 2)",
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "record_acid_layer",
      },
      isComplete: (ctx) =>
        Boolean(ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 1)),
    },
    // 10. Variación Post-Drop con ★ Make Unique
    {
      instruction:
        "Selecciona el bloque Drop 1B (compases 13–16) y pulsa ★ Make Unique: esto clona el bloque a un patrón nuevo del banco T-8 sin alterar Intro, Groove ni Drop 1, permitiéndote abrir el CUTOFF y meter doble bombo en 15–16.",
      compactInstruction: "Drop 1B (13–16) → ★ Make Unique (clona a patrón propio)",
      confirmLabel: "✓ Variación única Post-Drop creada",
      targets: [
        { kind: "ui", ui: "studio_pattern_bar_0" },
        { kind: "ui", ui: "studio_make_unique" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction: "Pulsa STUDIO para crear la variación Post-Drop.",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        const clips = ctx.songArrangement?.pattern_clips ?? [];
        if (clips.length === 0) {
          return {
            ui: "studio_pattern_bar_0",
            badge: { label: "Coloca 1 bloque primero", direction: "action" },
            instruction:
              "Primero haz clic en el compás 1 de T-8 PATTERNS para insertar un bloque y poder aplicar ★ Make Unique.",
            compactInstruction: "Clic compás 1 (T-8 PATTERNS)",
          };
        }
        return {
          ui: "studio_make_unique",
          badge: { label: "Pulsa ★ Make Unique", direction: "action" },
          instruction:
            "Pulsa ★ Make Unique en el inspector del bloque Drop 1B (13–16) para clonarlo a un patrón independiente.",
          compactInstruction: "Pulsa ★ Make Unique",
        };
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "make_unique_post_drop",
      },
      isComplete: (ctx) => {
        const clips = ctx.songArrangement?.pattern_clips ?? [];
        if (new Set(clips.map((c) => c.pattern_index)).size >= 2) return true;
        return clips.length === 1 && clips[0].label.toLowerCase().includes("var");
      },
    },
    // 11. Regiones WYSIWYG en DROPS & DJ FX + Stretch BPM
    {
      instruction:
        "Añade en DROPS & DJ FX: Filter ↑ (5–8), Kill Bass (7–8), Tape Stop (8.75) y ⚡ DROP (9). Las regiones se apilan en sub-filas sin solaparse, actúan solo dentro de su ancho y se liberan automáticamente al caer ⚡ DROP en el compás 9. Luego prueba ↔ ESTIRAR (BPM) / Warp en Layer 2.",
      compactInstruction: "FX apilados (Filter ↑ + Kill Bass → ⚡DROP en 9) + ↔ ESTIRAR Layer 2",
      confirmLabel: "✓ Regiones FX acotadas + Warp en Layer 2",
      targets: [
        { kind: "ui", ui: "studio_fx_filter_up" },
        { kind: "ui", ui: "studio_fx_kill_bass" },
        { kind: "ui", ui: "studio_fx_drop" },
        { kind: "ui", ui: "studio_edge_stretch" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction: "Pulsa STUDIO para añadir las regiones FX y el ⚡ DROP.",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        const evts = ctx.songArrangement?.automation_events ?? [];
        const hasFilter = evts.some((e) => e.action.kind === "set_master_filter");
        const hasKill = evts.some((e) => e.action.kind === "set_isolator");
        const hasDrop = evts.some((e) => e.action.kind === "trigger_drop_snapback");
        const audioClips = ctx.songArrangement?.audio_clips ?? [];
        const hasStretched = audioClips.some(
          (clip) => Math.abs(clip.playback_rate - 1) > 0.01 || clip.stretch_mode === "time_stretch"
        );
        if (!hasFilter) {
          return {
            ui: "studio_fx_filter_up",
            badge: { label: "1/4 · Pulsa Filter ↑", direction: "action" },
            instruction:
              "1/4 · Pulsa Filter ↑ en DROPS & DJ FX para crear el barrido de tensión antes del drop.",
            compactInstruction: "1/4 · Pulsa Filter ↑ (DROPS & DJ FX)",
          };
        }
        if (!hasKill) {
          return {
            ui: "studio_fx_kill_bass",
            badge: { label: "2/4 · Pulsa Kill Bass", direction: "action" },
            instruction:
              "2/4 · Pulsa Kill Bass: se apila debajo de Filter ↑ y corta graves solo dentro de su bloque.",
            compactInstruction: "2/4 · Pulsa Kill Bass (DROPS & DJ FX)",
          };
        }
        if (!hasDrop) {
          return {
            ui: "studio_fx_drop",
            badge: { label: "3/4 · Pulsa ⚡ DROP", direction: "action" },
            instruction:
              "3/4 · Pulsa ⚡ DROP para marcar la caída y liberar todos los filtros en el compás 9.",
            compactInstruction: "3/4 · Pulsa ⚡ DROP (DROPS & DJ FX)",
          };
        }
        if (audioClips.length > 0 && !hasStretched) {
          return {
            ui: "studio_edge_stretch",
            badge: { label: "4/4 · Activa ↔ ESTIRAR", direction: "action" },
            instruction:
              "4/4 · Pulsa ↔ ESTIRAR (BPM) y arrastra el borde derecho de Layer 2 (o mueve su slider Velocidad/BPM) para estirarlo.",
            compactInstruction: "4/4 · Activa ↔ ESTIRAR (BPM) en Layer 2",
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "apply_girlboss_fx_regions",
      },
      isComplete: (ctx) => {
        const evts = ctx.songArrangement?.automation_events ?? [];
        const hasFilter = evts.some((e) => e.action.kind === "set_master_filter");
        const hasKill = evts.some((e) => e.action.kind === "set_isolator");
        const hasDrop = evts.some((e) => e.action.kind === "trigger_drop_snapback");
        const audioClips = ctx.songArrangement?.audio_clips ?? [];
        const hasStretched = audioClips.some(
          (clip) => Math.abs(clip.playback_rate - 1) > 0.01 || clip.stretch_mode === "time_stretch"
        );
        return hasFilter && hasKill && hasDrop && (audioClips.length === 0 || hasStretched);
      },
    },
    // 12. Audición final del Drop y EXPORTAR TRACK WAV
    {
      instruction:
        "Arrastra el cabezal al compás 7 y pulsa PLAY STUDIO (independiente del PLAY del T-8; prueba M en T-8 PATTERNS para aislar tus capas grabadas). Cuando estés listo, pulsa EXPORTAR TRACK WAV para renderizar tu GIRLBOSS completo.",
      compactInstruction: "Compás 7 + PLAY STUDIO (prueba M en T-8) + EXPORTAR TRACK WAV",
      confirmLabel: "✓ ¡GIRLBOSS (160 BPM · B♭m) completado!",
      holdSeconds: 6,
      holdInstruction:
        "¡Escucha cómo Filter ↑ y Kill Bass en 7–8 preparan el Tape Stop en 8.75 y se liberan con el ⚡ DROP en el compás 9!",
      holdCompactInstruction: "Escuchando el ⚡ DROP de GIRLBOSS...",
      holdNextCue: "¡Track GIRLBOSS completado!",
      targets: [{ kind: "ui", ui: "studio_export" }],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction: "Pulsa STUDIO para escuchar el drop y exportar tu track GIRLBOSS en WAV.",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        return {
          ui: "studio_export",
          badge: { label: "Exporta Track WAV", direction: "action" },
          instruction:
            "Pulsa Exportar Track WAV para renderizar el Playlist multi-capa + DJ FX a un archivo WAV.",
          compactInstruction: "Pulsa Exportar Track WAV",
        };
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        play: true,
        studioAction: "preview_drop",
      },
      isComplete: (ctx) => Boolean(ctx.songWavExported),
    },
  ];

  const selected = allSteps.slice(0, stepLimit);
  const total = selected.length;
  return selected.map((step, idx) => ({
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
        accent_amount: 0.96,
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
        cutoff: 0.18,
        resonance: 0.80,
        env_mod: 0.58,
        decay: 0.22,
        accent_amount: 0.96,
      },
      instruction:
        "Baja (-) CUTOFF y DECAY y sube (+) RESO y ENV MOD para clavar el timbre ácido del video.",
      compactInstruction: "CUTOFF ↓- · RESO ↑+ · DECAY ↓- · ENV MOD ↑+",
      knobHint: {
        instruction: "Baja (-) CUTOFF y DECAY y sube (+) RESO y ENV MOD.",
        compactInstruction: "CUTOFF ↓- · RESO ↑+ · DECAY ↓- · ENV MOD ↑+",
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
      bass: { cutoff: 0.50 },
      instruction: "Sube (+) CUTOFF del 303 hacia ~50% para el clímax ácido.",
      compactInstruction: "Clímax: CUTOFF ↑+ ~50%",
      knobHint: {
        instruction: "Sube (+) CUTOFF del 303 hacia ~50%.",
        compactInstruction: "CUTOFF ↑+ ~50%",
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

  // 2. Sara Landry — GIRLBOSS Full Track (160 BPM · B♭m / A# Minor / 3A · Sin Sampler)
  {
    id: "session-sara-landry-girlboss",
    kind: "session",
    styleId: "hard-techno",
    name: "GIRLBOSS · Full Track",
    artist: "Sara Landry (2025 · T-8 + DJ + STUDIO)",
    bpm: 160,
    sessionBadge: "T-8 + DJ + STUDIO (Sin Sampler)",
    blurb:
      "Track completo a 160 BPM en B♭m (3A) sin Sampler: 909 industrial, bajo bouncing 303, Scale Lock, capas en STUDIO, Stretch Warp, Kill Bass acotado y Drop.",
    presetTagline:
      "Sesión Full Track · Sara Landry — GIRLBOSS (160 BPM · B♭m / 3A) — Hard Techno / Neo-Rave con T-8 + LIVE DJ + STUDIO sin Sampler",
    canvasVoice: {
      drums: {
        BD: { model: "tr909", level: 1.0, tune: 0.38, decay: 0.74, attack: 0.76 },
        SD: { level: 0.84, tune: 0.56, decay: 0.38, snappy: 0.82 },
        HC: {
          model: "tr909",
          hc_mode: "hand_clap",
          level: 0.86,
          tune: 0.52,
          decay: 0.36,
          color: 0.62,
          overdrive_on: true,
          overdrive_send: 0.42,
        },
        TOM: { level: 0.78, tune: 0.42, decay: 0.46 },
        CH: { level: 0.74, decay: 0.24 },
        OH: { level: 0.80, decay: 0.54 },
      },
      bass: {
        waveform: "saw",
        level: 0.88,
        accent_amount: 0.94,
        delay_send: 0.42,
        reverb_send: 0.44,
        overdrive_send: 0.68,
      },
      fx: {
        delay_sync: true,
        delay_division: 5,
        delay_feedback: 0.42,
        reverb_decay: 0.62,
      },
    },
    customSteps: buildGirlbossSteps,
    bd: {
      hits: GIRLBOSS_BD_HITS,
      instruction:
        "Pulsa PLAY (▶), selecciona BD y activa el bombo 909 en 1, 5, 9 y 13 a 160 BPM.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo 909 a 160 BPM",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: GIRLBOSS_CORE_PERC_HITS.filter((h) => h.track === "HC" || h.track === "SD"),
      instruction: "Activa HC y SD en los pasos 5 y 13 para el backbeat industrial.",
      compactInstruction: "HC y SD en 5 y 13",
      confirmLabel: "✓ Backbeat industrial listo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: GIRLBOSS_CORE_PERC_HITS.filter((h) => h.track === "OH" || h.track === "CH"),
      instruction: "Activa OH en contratiempos (3, 7, 11, 15) y CH en semicorcheas.",
      compactInstruction: "OH contratiempo + CH 16th",
      confirmLabel: "✓ Hats abrasivos activos",
    },
    bass: {
      hits: GIRLBOSS_BASS_HITS,
      instruction: "Programa la línea Bouncing 303 en B♭m con acentos y slides F#2 → F2.",
      compactInstruction: "BASS Bouncing 303 en B♭m",
      confirmLabel: "✓ Bajo Bouncing 303 listo",
    },
    medioSynth: {
      knobGoals: GIRLBOSS_SYNTH_FX_GOALS.slice(0, 3),
      bass: { cutoff: 0.32, resonance: 0.74, env_mod: 0.84, decay: 0.36, accent_amount: 0.94 },
      instruction: "Ajusta CUTOFF ~32%, RESO ~74% y ENV MOD ~84%.",
      compactInstruction: "CUTOFF 32% · RESO 74% · ENV 84%",
      knobHint: {
        instruction: "Ajusta CUTOFF ~32%, RESO ~74% y ENV MOD ~84%.",
        compactInstruction: "CUTOFF 32% · RESO 74% · ENV 84%",
      },
      confirmLabel: "✓ Filtro 303 moldeado",
    },
    medioFx: {
      knobGoals: GIRLBOSS_SYNTH_FX_GOALS.slice(3),
      fx: {
        reverb_level: 0.42,
        reverb_decay: 0.62,
        delay_level: 0.30,
        delay_feedback: 0.42,
        delay_sync: true,
        delay_division: 5,
      },
      instruction: "Sube REVERB ~42% y DELAY ~30% para la cámara industrial.",
      compactInstruction: "REVERB 42% · DELAY 30%",
      knobHint: {
        instruction: "Sube REVERB ~42% y DELAY ~30%.",
        compactInstruction: "REVERB 42% · DELAY 30%",
      },
      confirmLabel: "✓ Cámara industrial lista",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.38, rangeMin: 0.28, rangeMax: 0.46 },
        { knob: "bd_decay", applyValue: 0.76, rangeMin: 0.64, rangeMax: 0.88 },
      ],
      drums: { BD: { tune: 0.38, decay: 0.76 } },
      instruction: "Ajusta BD TUNE ~38% y BD DECAY ~76%.",
      compactInstruction: "BD TUNE 38% · BD DECAY 76%",
      knobHint: {
        instruction: "Ajusta BD TUNE y BD DECAY.",
        compactInstruction: "BD TUNE · BD DECAY",
      },
      confirmLabel: "✓ Bombo 909 esculpido",
    },
    altoVariants: {
      tracks: ["TOM"],
      drumHits: GIRLBOSS_TOM_HITS,
      instruction: "Añade TOM en los pasos 8 y 15 para empujar el groove.",
      compactInstruction: "TOM en 8 y 15",
      confirmLabel: "✓ Relleno de TOM listo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bd_od", "hc_clap", "bass_wave_saw", "bass_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.78 },
        HC: {
          model: "tr909",
          hc_mode: "hand_clap",
          tune: 0.52,
          decay: 0.36,
          color: 0.62,
          overdrive_on: true,
          overdrive_send: 0.42,
        },
      },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.68 },
      instruction: "Activa BD TR-909 + Od.On, HC HAND CLAP (TR-909) y BASS SAW + Od.On.",
      compactInstruction: "909 + Od.On · HC CLAP · SAW",
      confirmLabel: "✓ Voces Hard Techno listas",
      check: (pattern) =>
        pattern.kit.voices[trackIndex("BD")].model === "tr909" &&
        pattern.kit.voices[trackIndex("BD")].overdrive_on &&
        pattern.kit.voices[trackIndex("HC")].hc_mode === "hand_clap" &&
        pattern.bass.waveform === "saw" &&
        pattern.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["sidechain"],
      fx: { overdrive_drive: 0.62, sidechain_depth: 0.85 },
      instruction: "Sube Sidechain (SC) hacia ~85% para el bombeo Neo-Rave.",
      compactInstruction: "Sidechain SC ~85%",
      confirmLabel: "✓ Sidechain Hard Techno listo",
      check: (pattern) => pattern.fx.sidechain_depth >= 0.65,
    },
  },
  BREJCHA_SESSION_RECIPE,
];
