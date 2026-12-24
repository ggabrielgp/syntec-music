import {
  BassParams,
  BassStep,
  createEmptyPattern,
  DrumStep,
  DrumTrack,
  FxParams,
  Pattern,
  SelectedTrack,
  trackIndex,
} from "../types/t8";

export type TutorialStyleId =
  | "acid-techno"
  | "classic-house"
  | "electro"
  | "jungle-breaks"
  | "dub-techno"
  | "detroit-techno"
  | "minimal-techno"
  | "synthwave-italo";

export type TutorialKnobId = "cutoff" | "resonance" | "decay" | "env_mod" | "delay" | "reverb";

export type TutorialTarget =
  | { kind: "play" }
  | { kind: "track"; track: SelectedTrack }
  | { kind: "step"; step: number }
  | { kind: "knob"; knob: TutorialKnobId };

export interface DrumHitSpec {
  track: DrumTrack;
  step: number;
  accent?: boolean;
  velocity?: number;
}

export interface BassHitSpec {
  step: number;
  note: number;
  accent?: boolean;
  slide?: boolean;
}

export interface KnobGoal {
  knob: TutorialKnobId;
  applyValue: number;
  rangeMin?: number;
  rangeMax?: number;
}

export interface TutorialCheckContext {
  pattern: Pattern;
  playing: boolean;
  selectedTrack: SelectedTrack;
  knobBaseline: Partial<Record<TutorialKnobId, number>>;
}

export interface TutorialStepApply {
  play?: boolean;
  selectTrack?: SelectedTrack;
  drumHits?: DrumHitSpec[];
  bassHits?: BassHitSpec[];
  bass?: Partial<BassParams>;
  fx?: Partial<FxParams>;
}

export interface TutorialStep {
  index: number;
  title: string;
  instruction: string;
  compactInstruction: string;
  confirmLabel: string;
  targets: TutorialTarget[];
  requireTracks?: SelectedTrack[];
  drumHits?: DrumHitSpec[];
  bassHits?: BassHitSpec[];
  knobGoals?: KnobGoal[];
  knobHint?: { instruction: string; compactInstruction: string };
  apply: TutorialStepApply;
  isComplete: (ctx: TutorialCheckContext) => boolean;
}

export interface TutorialLesson {
  id: TutorialStyleId;
  name: string;
  bpm: number;
  blurb: string;
  steps: TutorialStep[];
}

const DELTA = 0.1;

export function drumStepValue(hit: DrumHitSpec): DrumStep {
  return {
    active: true,
    velocity: hit.velocity ?? 0.88,
    accent: hit.accent ?? false,
    probability: 100,
    sub_step: "off",
    sub_step_probability: 100,
  };
}

export function bassStepValue(hit: BassHitSpec): BassStep {
  const slide = hit.slide ?? false;
  return {
    active: true,
    note: hit.note,
    accent: hit.accent ?? false,
    slide,
    probability: 100,
    gate: slide ? 0.95 : 0.55,
    tie: false,
  };
}

export function readKnobValue(pattern: Pattern, knob: TutorialKnobId): number {
  switch (knob) {
    case "cutoff":
      return pattern.bass.cutoff;
    case "resonance":
      return pattern.bass.resonance;
    case "decay":
      return pattern.bass.decay;
    case "env_mod":
      return pattern.bass.env_mod;
    case "delay":
      return pattern.fx.delay_level;
    case "reverb":
      return pattern.fx.reverb_level;
  }
}

export function createTutorialCanvas(lesson: TutorialLesson): Pattern {
  const pattern = createEmptyPattern(`Tutorial ${lesson.name}`);
  pattern.bpm = lesson.bpm;
  pattern.last_step = 16;
  pattern.bass_last_step = 16;
  pattern.fx.delay_level = 0;
  pattern.fx.reverb_level = 0;
  pattern.bass.cutoff = 0.36;
  pattern.bass.resonance = 0.5;
  pattern.bass.decay = 0.45;
  pattern.bass.env_mod = 0.55;
  return pattern;
}

function drumsActive(pattern: Pattern, hits: DrumHitSpec[]): boolean {
  return hits.every((hit) => pattern.drum_steps[trackIndex(hit.track)]?.[hit.step]?.active);
}

function bassActive(pattern: Pattern, hits: BassHitSpec[]): boolean {
  return hits.every((hit) => pattern.bass_steps[hit.step]?.active);
}

function knobMoved(ctx: TutorialCheckContext, goals: KnobGoal[]): boolean {
  return goals.some((goal) => {
    const current = readKnobValue(ctx.pattern, goal.knob);
    const baseline = ctx.knobBaseline[goal.knob];
    if (baseline !== undefined && Math.abs(current - baseline) >= DELTA) return true;
    if (goal.rangeMin !== undefined && goal.rangeMax !== undefined) {
      return current >= goal.rangeMin && current <= goal.rangeMax;
    }
    if (goal.rangeMin !== undefined) return current >= goal.rangeMin;
    if (goal.rangeMax !== undefined) return current <= goal.rangeMax;
    return false;
  });
}

function trackReady(ctx: TutorialCheckContext, tracks?: SelectedTrack[]): boolean {
  if (!tracks || tracks.length === 0) return true;
  return tracks.includes(ctx.selectedTrack);
}

function stepTargets(
  tracks: SelectedTrack[],
  steps: number[],
  extra: TutorialTarget[] = []
): TutorialTarget[] {
  return [
    ...tracks.map((track) => ({ kind: "track" as const, track })),
    ...steps.map((step) => ({ kind: "step" as const, step })),
    ...extra,
  ];
}

function makeLesson(
  meta: Omit<TutorialLesson, "steps">,
  build: () => TutorialStep[]
): TutorialLesson {
  return { ...meta, steps: build() };
}

const ACID_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true },
  { track: "BD", step: 4 },
  { track: "BD", step: 8, accent: true },
  { track: "BD", step: 12 },
];
const ACID_SD: DrumHitSpec[] = [
  { track: "SD", step: 4, accent: true },
  { track: "SD", step: 12, accent: true },
];
const ACID_HC: DrumHitSpec[] = [
  { track: "HC", step: 4, accent: true },
  { track: "HC", step: 12, accent: true },
];
const ACID_HATS: DrumHitSpec[] = [
  { track: "CH", step: 0 },
  { track: "CH", step: 2 },
  { track: "CH", step: 4 },
  { track: "CH", step: 6 },
  { track: "CH", step: 8 },
  { track: "CH", step: 10 },
  { track: "CH", step: 12 },
  { track: "CH", step: 14 },
  { track: "OH", step: 2, velocity: 0.7 },
  { track: "OH", step: 6, velocity: 0.68 },
  { track: "OH", step: 10, velocity: 0.72 },
  { track: "OH", step: 14, accent: true, velocity: 0.8 },
];
const ACID_BASS: BassHitSpec[] = [
  { step: 0, note: 36, accent: true },
  { step: 2, note: 36, slide: true },
  { step: 3, note: 48, accent: true },
  { step: 5, note: 39 },
  { step: 6, note: 43, accent: true, slide: true },
  { step: 7, note: 46 },
  { step: 8, note: 36, accent: true },
  { step: 10, note: 48, slide: true },
  { step: 11, note: 43, accent: true },
  { step: 13, note: 39, slide: true },
  { step: 14, note: 41, accent: true },
  { step: 15, note: 34 },
];

const HOUSE_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true },
  { track: "BD", step: 4 },
  { track: "BD", step: 8, accent: true },
  { track: "BD", step: 12 },
];
const HOUSE_HC: DrumHitSpec[] = [
  { track: "HC", step: 4, accent: true },
  { track: "HC", step: 12, accent: true },
];
const HOUSE_OH: DrumHitSpec[] = [
  { track: "OH", step: 2, velocity: 0.72 },
  { track: "OH", step: 6, velocity: 0.7 },
  { track: "OH", step: 10, velocity: 0.74 },
  { track: "OH", step: 14, accent: true, velocity: 0.8 },
];
const HOUSE_BASS: BassHitSpec[] = [
  { step: 0, note: 36, accent: true },
  { step: 3, note: 36 },
  { step: 6, note: 39, slide: true },
  { step: 8, note: 36, accent: true },
  { step: 10, note: 43 },
  { step: 11, note: 41, slide: true },
  { step: 14, note: 36 },
];

const ELECTRO_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true },
  { track: "BD", step: 6 },
  { track: "BD", step: 10 },
  { track: "BD", step: 14 },
];
const ELECTRO_SD: DrumHitSpec[] = [
  { track: "SD", step: 4, accent: true },
  { track: "SD", step: 12, accent: true },
];
const ELECTRO_TOM: DrumHitSpec[] = [
  { track: "TOM", step: 7, velocity: 0.72 },
  { track: "TOM", step: 15, accent: true, velocity: 0.8 },
];
const ELECTRO_BASS: BassHitSpec[] = [
  { step: 0, note: 33, accent: true },
  { step: 3, note: 33 },
  { step: 6, note: 36, accent: true, slide: true },
  { step: 8, note: 40 },
  { step: 10, note: 33 },
  { step: 14, note: 45, accent: true },
];

const JUNGLE_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true },
  { track: "BD", step: 6 },
  { track: "BD", step: 10 },
];
const JUNGLE_SD: DrumHitSpec[] = [
  { track: "SD", step: 4, accent: true },
  { track: "SD", step: 12, accent: true },
  { track: "SD", step: 14, velocity: 0.55 },
];
const JUNGLE_CH: DrumHitSpec[] = [
  { track: "CH", step: 0, velocity: 0.62 },
  { track: "CH", step: 1, velocity: 0.48 },
  { track: "CH", step: 2, velocity: 0.6 },
  { track: "CH", step: 3, velocity: 0.46 },
  { track: "CH", step: 4, velocity: 0.62 },
  { track: "CH", step: 5, velocity: 0.48 },
  { track: "CH", step: 6, velocity: 0.6 },
  { track: "CH", step: 7, velocity: 0.46 },
  { track: "CH", step: 8, velocity: 0.62 },
  { track: "CH", step: 9, velocity: 0.48 },
  { track: "CH", step: 10, velocity: 0.6 },
  { track: "CH", step: 11, velocity: 0.46 },
  { track: "CH", step: 12, velocity: 0.62 },
  { track: "CH", step: 13, velocity: 0.48 },
  { track: "CH", step: 14, velocity: 0.6 },
  { track: "CH", step: 15, velocity: 0.5 },
];
const JUNGLE_BASS: BassHitSpec[] = [
  { step: 0, note: 29, accent: true },
  { step: 2, note: 29, slide: true },
  { step: 4, note: 32 },
  { step: 6, note: 29, accent: true },
  { step: 8, note: 36, slide: true },
  { step: 10, note: 32 },
  { step: 12, note: 29, accent: true },
  { step: 14, note: 27, slide: true },
  { step: 15, note: 29 },
];

const DUB_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true, velocity: 0.92 },
  { track: "BD", step: 4, velocity: 0.84 },
  { track: "BD", step: 8, accent: true, velocity: 0.9 },
  { track: "BD", step: 12, velocity: 0.84 },
];
const DUB_SD: DrumHitSpec[] = [
  { track: "SD", step: 4, velocity: 0.62 },
  { track: "SD", step: 12, velocity: 0.6 },
];
const DUB_HC: DrumHitSpec[] = [
  { track: "HC", step: 4, velocity: 0.64 },
  { track: "HC", step: 12, velocity: 0.62 },
];
const DUB_HATS: DrumHitSpec[] = [
  { track: "CH", step: 2, velocity: 0.48 },
  { track: "CH", step: 6, velocity: 0.5 },
  { track: "CH", step: 10, velocity: 0.46 },
  { track: "CH", step: 14, velocity: 0.52 },
  { track: "OH", step: 6, velocity: 0.42 },
  { track: "OH", step: 14, velocity: 0.44 },
];
const DUB_BASS: BassHitSpec[] = [
  { step: 0, note: 36, accent: true },
  { step: 3, note: 36 },
  { step: 6, note: 39, slide: true },
  { step: 8, note: 36, accent: true },
  { step: 11, note: 43 },
  { step: 14, note: 36 },
];

const DETROIT_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true },
  { track: "BD", step: 4 },
  { track: "BD", step: 8, accent: true },
  { track: "BD", step: 12 },
];
const DETROIT_TOM: DrumHitSpec[] = [
  { track: "TOM", step: 2, velocity: 0.7 },
  { track: "TOM", step: 6, velocity: 0.66 },
  { track: "TOM", step: 10, accent: true, velocity: 0.78 },
  { track: "TOM", step: 14, velocity: 0.72 },
];
const DETROIT_HATS: DrumHitSpec[] = [
  { track: "CH", step: 0, velocity: 0.58 },
  { track: "CH", step: 1, velocity: 0.42 },
  { track: "CH", step: 2, velocity: 0.56 },
  { track: "CH", step: 3, velocity: 0.4 },
  { track: "CH", step: 4, velocity: 0.58 },
  { track: "CH", step: 5, velocity: 0.42 },
  { track: "CH", step: 6, velocity: 0.56 },
  { track: "CH", step: 7, velocity: 0.4 },
  { track: "CH", step: 8, velocity: 0.58 },
  { track: "CH", step: 9, velocity: 0.42 },
  { track: "CH", step: 10, velocity: 0.56 },
  { track: "CH", step: 11, velocity: 0.4 },
  { track: "CH", step: 12, velocity: 0.58 },
  { track: "CH", step: 13, velocity: 0.42 },
  { track: "CH", step: 14, velocity: 0.56 },
  { track: "CH", step: 15, velocity: 0.44 },
  { track: "OH", step: 2, velocity: 0.62 },
  { track: "OH", step: 6, velocity: 0.6 },
  { track: "OH", step: 10, velocity: 0.64 },
  { track: "OH", step: 14, accent: true, velocity: 0.72 },
];
const DETROIT_BASS: BassHitSpec[] = [
  { step: 0, note: 36, accent: true },
  { step: 2, note: 39 },
  { step: 4, note: 43, accent: true },
  { step: 6, note: 46, slide: true },
  { step: 8, note: 43 },
  { step: 10, note: 39 },
  { step: 12, note: 36, accent: true },
  { step: 14, note: 34 },
  { step: 15, note: 36 },
];

const MINIMAL_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true, velocity: 0.9 },
  { track: "BD", step: 4, velocity: 0.86 },
  { track: "BD", step: 8, accent: true, velocity: 0.9 },
  { track: "BD", step: 12, velocity: 0.86 },
];
const MINIMAL_HC: DrumHitSpec[] = [
  { track: "HC", step: 4, accent: true, velocity: 0.78 },
  { track: "HC", step: 12, accent: true, velocity: 0.76 },
];
const MINIMAL_SD: DrumHitSpec[] = [
  { track: "SD", step: 4, accent: true, velocity: 0.74 },
  { track: "SD", step: 12, accent: true, velocity: 0.72 },
];
const MINIMAL_HATS: DrumHitSpec[] = [
  { track: "CH", step: 2, velocity: 0.58 },
  { track: "CH", step: 6, velocity: 0.56 },
  { track: "CH", step: 10, velocity: 0.58 },
  { track: "CH", step: 14, velocity: 0.6 },
  { track: "OH", step: 6, velocity: 0.5 },
  { track: "OH", step: 14, velocity: 0.52 },
];
const MINIMAL_BASS: BassHitSpec[] = [
  { step: 0, note: 36, accent: true },
  { step: 3, note: 36 },
  { step: 6, note: 39 },
  { step: 8, note: 36, accent: true },
  { step: 11, note: 34 },
  { step: 14, note: 36 },
];

const SYNTH_BD: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true },
  { track: "BD", step: 4 },
  { track: "BD", step: 8, accent: true },
  { track: "BD", step: 12 },
];
const SYNTH_SD: DrumHitSpec[] = [
  { track: "SD", step: 4, accent: true, velocity: 0.92 },
  { track: "SD", step: 12, accent: true, velocity: 0.9 },
];
const SYNTH_HATS: DrumHitSpec[] = [
  { track: "CH", step: 0, velocity: 0.7 },
  { track: "CH", step: 2, velocity: 0.66 },
  { track: "CH", step: 4, velocity: 0.7 },
  { track: "CH", step: 6, velocity: 0.66 },
  { track: "CH", step: 8, velocity: 0.7 },
  { track: "CH", step: 10, velocity: 0.66 },
  { track: "CH", step: 12, velocity: 0.7 },
  { track: "CH", step: 14, velocity: 0.68 },
  { track: "OH", step: 2, velocity: 0.58 },
  { track: "OH", step: 6, velocity: 0.56 },
  { track: "OH", step: 10, velocity: 0.58 },
  { track: "OH", step: 14, accent: true, velocity: 0.7 },
];
const SYNTH_BASS: BassHitSpec[] = [
  { step: 0, note: 36, accent: true },
  { step: 2, note: 48 },
  { step: 4, note: 36 },
  { step: 6, note: 48, slide: true },
  { step: 8, note: 36, accent: true },
  { step: 10, note: 48 },
  { step: 12, note: 36 },
  { step: 14, note: 48, accent: true },
];

function drumSteps(hits: DrumHitSpec[]): number[] {
  return [...new Set(hits.map((hit) => hit.step))];
}

function bassSteps(hits: BassHitSpec[]): number[] {
  return hits.map((hit) => hit.step);
}

export const TUTORIAL_LESSONS: TutorialLesson[] = [
  makeLesson(
    {
      id: "acid-techno",
      name: "Acid Techno",
      bpm: 138,
      blurb: "303 ácido y barrido de filtro",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(ACID_BD))],
        requireTracks: ["BD"],
        drumHits: ACID_BD,
        apply: { play: true, selectTrack: "BD", drumHits: ACID_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, ACID_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa SD o HC: caja o palma del contragolpe.",
        compactInstruction: "SD/HC: caja o palma",
        confirmLabel: "Backbeat listo",
        targets: stepTargets(["SD", "HC"], drumSteps(ACID_SD)),
        requireTracks: ["SD", "HC"],
        drumHits: ACID_SD,
        apply: { selectTrack: "SD", drumHits: ACID_SD },
        isComplete: (ctx) =>
          (ctx.selectedTrack === "SD" && drumsActive(ctx.pattern, ACID_SD)) ||
          (ctx.selectedTrack === "HC" && drumsActive(ctx.pattern, ACID_HC)),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Marca CH y OH: platillos que dan movimiento.",
        compactInstruction: "CH/OH: platillos",
        confirmLabel: "Hats listos",
        targets: stepTargets(["CH", "OH"], drumSteps(ACID_HATS)),
        requireTracks: ["CH", "OH"],
        drumHits: ACID_HATS,
        apply: { selectTrack: "CH", drumHits: ACID_HATS },
        isComplete: (ctx) => drumsActive(ctx.pattern, ACID_HATS),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo sintetizado 303.",
        compactInstruction: "BASS: bajo 303",
        confirmLabel: "Línea 303 lista",
        targets: stepTargets(["BASS"], bassSteps(ACID_BASS)),
        requireTracks: ["BASS"],
        bassHits: ACID_BASS,
        apply: { selectTrack: "BASS", bassHits: ACID_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, ACID_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira CUTOFF (brillo) o RESO (filo ácido).",
        compactInstruction: "CUTOFF brillo o RESO filo",
        confirmLabel: "Filtro en movimiento",
        targets: [
          { kind: "knob", knob: "cutoff" },
          { kind: "knob", knob: "resonance" },
        ],
        knobGoals: [
          { knob: "cutoff", applyValue: 0.58, rangeMin: 0.48, rangeMax: 0.82 },
          { knob: "resonance", applyValue: 0.78, rangeMin: 0.68, rangeMax: 0.95 },
        ],
        apply: { bass: { cutoff: 0.58, resonance: 0.78 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "cutoff", applyValue: 0.58, rangeMin: 0.48, rangeMax: 0.82 },
            { knob: "resonance", applyValue: 0.78, rangeMin: 0.68, rangeMax: 0.95 },
          ]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube DELAY (eco) o REVERB (espacio).",
        compactInstruction: "DELAY eco o REVERB espacio",
        confirmLabel: "Espacio listo",
        targets: [
          { kind: "knob", knob: "delay" },
          { kind: "knob", knob: "reverb" },
        ],
        knobGoals: [
          { knob: "delay", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.7 },
          { knob: "reverb", applyValue: 0.22, rangeMin: 0.14, rangeMax: 0.65 },
        ],
        apply: { fx: { delay_level: 0.28 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "delay", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.7 },
            { knob: "reverb", applyValue: 0.22, rangeMin: 0.14, rangeMax: 0.65 },
          ]),
      },
    ]
  ),
  makeLesson(
    {
      id: "classic-house",
      name: "Classic House",
      bpm: 122,
      blurb: "Pulso 4/4, clap y hats",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(HOUSE_BD))],
        requireTracks: ["BD"],
        drumHits: HOUSE_BD,
        apply: { play: true, selectTrack: "BD", drumHits: HOUSE_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, HOUSE_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa HC: palma del contragolpe.",
        compactInstruction: "HC: palma del contragolpe",
        confirmLabel: "Clap listo",
        targets: stepTargets(["HC"], drumSteps(HOUSE_HC)),
        requireTracks: ["HC"],
        drumHits: HOUSE_HC,
        apply: { selectTrack: "HC", drumHits: HOUSE_HC },
        isComplete: (ctx) => trackReady(ctx, ["SD", "HC"]) && drumsActive(ctx.pattern, HOUSE_HC),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Marca OH: platillo que da movimiento.",
        compactInstruction: "OH: platillo abierto",
        confirmLabel: "Open hats listos",
        targets: stepTargets(["OH"], drumSteps(HOUSE_OH)),
        requireTracks: ["OH"],
        drumHits: HOUSE_OH,
        apply: { selectTrack: "OH", drumHits: HOUSE_OH },
        isComplete: (ctx) => drumsActive(ctx.pattern, HOUSE_OH),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo sintetizado 303.",
        compactInstruction: "BASS: bajo 303",
        confirmLabel: "Bajo listo",
        targets: stepTargets(["BASS"], bassSteps(HOUSE_BASS)),
        requireTracks: ["BASS"],
        bassHits: HOUSE_BASS,
        apply: { selectTrack: "BASS", bassHits: HOUSE_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, HOUSE_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira CUTOFF (brillo) o DECAY (qué tan largo suena).",
        compactInstruction: "CUTOFF brillo o DECAY largo",
        confirmLabel: "Bajo moldeado",
        targets: [
          { kind: "knob", knob: "cutoff" },
          { kind: "knob", knob: "decay" },
        ],
        knobGoals: [
          { knob: "cutoff", applyValue: 0.5, rangeMin: 0.42, rangeMax: 0.78 },
          { knob: "decay", applyValue: 0.62, rangeMin: 0.52, rangeMax: 0.88 },
        ],
        apply: { bass: { cutoff: 0.5, decay: 0.62 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "cutoff", applyValue: 0.5, rangeMin: 0.42, rangeMax: 0.78 },
            { knob: "decay", applyValue: 0.62, rangeMin: 0.52, rangeMax: 0.88 },
          ]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube REVERB (espacio) o DELAY (eco).",
        compactInstruction: "REVERB espacio o DELAY eco",
        confirmLabel: "Espacio listo",
        targets: [
          { kind: "knob", knob: "reverb" },
          { kind: "knob", knob: "delay" },
        ],
        knobGoals: [
          { knob: "reverb", applyValue: 0.3, rangeMin: 0.16, rangeMax: 0.7 },
          { knob: "delay", applyValue: 0.24, rangeMin: 0.14, rangeMax: 0.65 },
        ],
        apply: { fx: { reverb_level: 0.3, delay_level: 0.22 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "reverb", applyValue: 0.3, rangeMin: 0.16, rangeMax: 0.7 },
            { knob: "delay", applyValue: 0.24, rangeMin: 0.14, rangeMax: 0.65 },
          ]),
      },
    ]
  ),
  makeLesson(
    {
      id: "electro",
      name: "Electro",
      bpm: 128,
      blurb: "Síncopa 808 y bajo robot",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(ELECTRO_BD))],
        requireTracks: ["BD"],
        drumHits: ELECTRO_BD,
        apply: { play: true, selectTrack: "BD", drumHits: ELECTRO_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, ELECTRO_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa SNARE (caja del contragolpe).",
        compactInstruction: "SD: caja del contragolpe",
        confirmLabel: "Caja lista",
        targets: stepTargets(["SD"], drumSteps(ELECTRO_SD)),
        requireTracks: ["SD"],
        drumHits: ELECTRO_SD,
        apply: { selectTrack: "SD", drumHits: ELECTRO_SD },
        isComplete: (ctx) => trackReady(ctx, ["SD", "HC"]) && drumsActive(ctx.pattern, ELECTRO_SD),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Pulsa TOM: percusión de relleno.",
        compactInstruction: "TOM: relleno",
        confirmLabel: "Toms listos",
        targets: stepTargets(["TOM"], drumSteps(ELECTRO_TOM)),
        requireTracks: ["TOM"],
        drumHits: ELECTRO_TOM,
        apply: { selectTrack: "TOM", drumHits: ELECTRO_TOM },
        isComplete: (ctx) => drumsActive(ctx.pattern, ELECTRO_TOM),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo sintetizado 303.",
        compactInstruction: "BASS: bajo 303",
        confirmLabel: "Bajo listo",
        targets: stepTargets(["BASS"], bassSteps(ELECTRO_BASS)),
        requireTracks: ["BASS"],
        bassHits: ELECTRO_BASS,
        apply: { selectTrack: "BASS", bassHits: ELECTRO_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, ELECTRO_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira ENV MOD: cuánto abre el filtro en cada nota.",
        compactInstruction: "ENV MOD abre el filtro",
        confirmLabel: "ENV MOD listo",
        targets: [{ kind: "knob", knob: "env_mod" }],
        knobGoals: [{ knob: "env_mod", applyValue: 0.82, rangeMin: 0.7, rangeMax: 0.98 }],
        apply: { bass: { env_mod: 0.82 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [{ knob: "env_mod", applyValue: 0.82, rangeMin: 0.7, rangeMax: 0.98 }]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube DELAY (eco) o REVERB (espacio).",
        compactInstruction: "DELAY eco o REVERB espacio",
        confirmLabel: "Espacio listo",
        targets: [
          { kind: "knob", knob: "delay" },
          { kind: "knob", knob: "reverb" },
        ],
        knobGoals: [
          { knob: "delay", applyValue: 0.26, rangeMin: 0.14, rangeMax: 0.68 },
          { knob: "reverb", applyValue: 0.2, rangeMin: 0.12, rangeMax: 0.6 },
        ],
        apply: { fx: { delay_level: 0.26 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "delay", applyValue: 0.26, rangeMin: 0.14, rangeMax: 0.68 },
            { knob: "reverb", applyValue: 0.2, rangeMin: 0.12, rangeMax: 0.6 },
          ]),
      },
    ]
  ),
  makeLesson(
    {
      id: "jungle-breaks",
      name: "Jungle / Breaks",
      bpm: 168,
      blurb: "Break rápido y hats ágiles",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Break de kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(JUNGLE_BD))],
        requireTracks: ["BD"],
        drumHits: JUNGLE_BD,
        apply: { play: true, selectTrack: "BD", drumHits: JUNGLE_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, JUNGLE_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa SNARE (caja del contragolpe).",
        compactInstruction: "SD: caja del contragolpe",
        confirmLabel: "Caja lista",
        targets: stepTargets(["SD"], drumSteps(JUNGLE_SD)),
        requireTracks: ["SD"],
        drumHits: JUNGLE_SD,
        apply: { selectTrack: "SD", drumHits: JUNGLE_SD },
        isComplete: (ctx) => trackReady(ctx, ["SD", "HC"]) && drumsActive(ctx.pattern, JUNGLE_SD),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Marca CH: platillo que da movimiento.",
        compactInstruction: "CH: platillo cerrado",
        confirmLabel: "Hats listos",
        targets: stepTargets(["CH"], drumSteps(JUNGLE_CH)),
        requireTracks: ["CH"],
        drumHits: JUNGLE_CH,
        apply: { selectTrack: "CH", drumHits: JUNGLE_CH },
        isComplete: (ctx) => drumsActive(ctx.pattern, JUNGLE_CH),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo sintetizado 303.",
        compactInstruction: "BASS: bajo 303",
        confirmLabel: "Bajo listo",
        targets: stepTargets(["BASS"], bassSteps(JUNGLE_BASS)),
        requireTracks: ["BASS"],
        bassHits: JUNGLE_BASS,
        apply: { selectTrack: "BASS", bassHits: JUNGLE_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, JUNGLE_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira DECAY: controla qué tan largo suena.",
        compactInstruction: "DECAY: qué tan largo suena",
        confirmLabel: "DECAY listo",
        targets: [{ kind: "knob", knob: "decay" }],
        knobGoals: [{ knob: "decay", applyValue: 0.28, rangeMin: 0.12, rangeMax: 0.38 }],
        apply: { bass: { decay: 0.28 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [{ knob: "decay", applyValue: 0.28, rangeMin: 0.12, rangeMax: 0.38 }]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube DELAY: eco y rebote.",
        compactInstruction: "Sube DELAY: eco",
        confirmLabel: "Delay listo",
        targets: [{ kind: "knob", knob: "delay" }],
        knobGoals: [{ knob: "delay", applyValue: 0.32, rangeMin: 0.16, rangeMax: 0.72 }],
        apply: { fx: { delay_level: 0.32, delay_time_steps: 2 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [{ knob: "delay", applyValue: 0.32, rangeMin: 0.16, rangeMax: 0.72 }]),
      },
    ]
  ),
  makeLesson(
    {
      id: "dub-techno",
      name: "Dub Techno",
      bpm: 118,
      blurb: "Pulso hipnótico y eco profundo",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo profundo del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(DUB_BD))],
        requireTracks: ["BD"],
        drumHits: DUB_BD,
        apply: { play: true, selectTrack: "BD", drumHits: DUB_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, DUB_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa SD o HC: caja o palma con espacio, sin llenar el compás.",
        compactInstruction: "SD/HC: caja o palma",
        confirmLabel: "Backbeat listo",
        targets: stepTargets(["SD", "HC"], drumSteps(DUB_SD)),
        requireTracks: ["SD", "HC"],
        drumHits: DUB_SD,
        apply: { selectTrack: "SD", drumHits: DUB_SD },
        isComplete: (ctx) =>
          (ctx.selectedTrack === "SD" && drumsActive(ctx.pattern, DUB_SD)) ||
          (ctx.selectedTrack === "HC" && drumsActive(ctx.pattern, DUB_HC)),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Marca CH y OH suaves: platillos que dan groove sin tapar el pulso.",
        compactInstruction: "CH/OH: platillos suaves",
        confirmLabel: "Hats listos",
        targets: stepTargets(["CH", "OH"], drumSteps(DUB_HATS)),
        requireTracks: ["CH", "OH"],
        drumHits: DUB_HATS,
        apply: { selectTrack: "CH", drumHits: DUB_HATS },
        isComplete: (ctx) => drumsActive(ctx.pattern, DUB_HATS),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo 303 hipnótico, con algún stab.",
        compactInstruction: "BASS: 303 hipnótico",
        confirmLabel: "Línea 303 lista",
        targets: stepTargets(["BASS"], bassSteps(DUB_BASS)),
        requireTracks: ["BASS"],
        bassHits: DUB_BASS,
        apply: { selectTrack: "BASS", bassHits: DUB_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, DUB_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira CUTOFF (ciérralo: menos brillo) o DECAY (qué tan largo suena).",
        compactInstruction: "CUTOFF cerrado o DECAY",
        confirmLabel: "Filtro moldeado",
        targets: [
          { kind: "knob", knob: "cutoff" },
          { kind: "knob", knob: "decay" },
        ],
        knobGoals: [
          { knob: "cutoff", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.32 },
          { knob: "decay", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.4 },
        ],
        knobHint: {
          instruction: "Gira CUTOFF (ciérralo: menos brillo) o DECAY (largo).",
          compactInstruction: "CUTOFF cerrado o DECAY largo.",
        },
        apply: { bass: { cutoff: 0.24, decay: 0.34 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "cutoff", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.32 },
            { knob: "decay", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.4 },
          ]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube DELAY (eco profundo) o REVERB (espacio amplio).",
        compactInstruction: "DELAY eco o REVERB espacio",
        confirmLabel: "Espacio listo",
        targets: [
          { kind: "knob", knob: "delay" },
          { kind: "knob", knob: "reverb" },
        ],
        knobGoals: [
          { knob: "delay", applyValue: 0.48, rangeMin: 0.34, rangeMax: 0.82 },
          { knob: "reverb", applyValue: 0.52, rangeMin: 0.36, rangeMax: 0.84 },
        ],
        knobHint: {
          instruction: "Sube DELAY (eco profundo) o REVERB (espacio amplio).",
          compactInstruction: "DELAY eco profundo o REVERB.",
        },
        apply: { fx: { delay_level: 0.48, reverb_level: 0.52, delay_time_steps: 3 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "delay", applyValue: 0.48, rangeMin: 0.34, rangeMax: 0.82 },
            { knob: "reverb", applyValue: 0.52, rangeMin: 0.36, rangeMax: 0.84 },
          ]),
      },
    ]
  ),
  makeLesson(
    {
      id: "detroit-techno",
      name: "Detroit Techno",
      bpm: 130,
      blurb: "Groove 909, toms y 303 melódico",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo 909 del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(DETROIT_BD))],
        requireTracks: ["BD"],
        drumHits: DETROIT_BD,
        apply: { play: true, selectTrack: "BD", drumHits: DETROIT_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, DETROIT_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa TOM: toms que dan empuje al groove.",
        compactInstruction: "TOM: empuje al groove",
        confirmLabel: "Toms listos",
        targets: stepTargets(["TOM"], drumSteps(DETROIT_TOM)),
        requireTracks: ["TOM"],
        drumHits: DETROIT_TOM,
        apply: { selectTrack: "TOM", drumHits: DETROIT_TOM },
        isComplete: (ctx) => drumsActive(ctx.pattern, DETROIT_TOM),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Marca CH y OH rápidos: platillos que dan movimiento.",
        compactInstruction: "CH/OH: platillos rápidos",
        confirmLabel: "Hats listos",
        targets: stepTargets(["CH", "OH"], drumSteps(DETROIT_HATS)),
        requireTracks: ["CH", "OH"],
        drumHits: DETROIT_HATS,
        apply: { selectTrack: "CH", drumHits: DETROIT_HATS },
        isComplete: (ctx) => drumsActive(ctx.pattern, DETROIT_HATS),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo 303 melódico.",
        compactInstruction: "BASS: 303 melódico",
        confirmLabel: "Bajo listo",
        targets: stepTargets(["BASS"], bassSteps(DETROIT_BASS)),
        requireTracks: ["BASS"],
        bassHits: DETROIT_BASS,
        apply: { selectTrack: "BASS", bassHits: DETROIT_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, DETROIT_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira CUTOFF (brillo) o ENV MOD (abre el filtro en cada nota).",
        compactInstruction: "CUTOFF brillo o ENV MOD",
        confirmLabel: "Filtro expresivo",
        targets: [
          { kind: "knob", knob: "cutoff" },
          { kind: "knob", knob: "env_mod" },
        ],
        knobGoals: [
          { knob: "cutoff", applyValue: 0.62, rangeMin: 0.5, rangeMax: 0.84 },
          { knob: "env_mod", applyValue: 0.76, rangeMin: 0.66, rangeMax: 0.96 },
        ],
        apply: { bass: { cutoff: 0.62, env_mod: 0.76 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "cutoff", applyValue: 0.62, rangeMin: 0.5, rangeMax: 0.84 },
            { knob: "env_mod", applyValue: 0.76, rangeMin: 0.66, rangeMax: 0.96 },
          ]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube un toque de DELAY (eco) o REVERB (espacio sutil).",
        compactInstruction: "DELAY eco o REVERB espacio",
        confirmLabel: "Espacio listo",
        targets: [
          { kind: "knob", knob: "delay" },
          { kind: "knob", knob: "reverb" },
        ],
        knobGoals: [
          { knob: "delay", applyValue: 0.18, rangeMin: 0.12, rangeMax: 0.42 },
          { knob: "reverb", applyValue: 0.16, rangeMin: 0.12, rangeMax: 0.4 },
        ],
        apply: { fx: { delay_level: 0.18, reverb_level: 0.16 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "delay", applyValue: 0.18, rangeMin: 0.12, rangeMax: 0.42 },
            { knob: "reverb", applyValue: 0.16, rangeMin: 0.12, rangeMax: 0.4 },
          ]),
      },
    ]
  ),
  makeLesson(
    {
      id: "minimal-techno",
      name: "Minimal Techno",
      bpm: 126,
      blurb: "Precisión seca y bajo percusivo",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo seco del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(MINIMAL_BD))],
        requireTracks: ["BD"],
        drumHits: MINIMAL_BD,
        apply: { play: true, selectTrack: "BD", drumHits: MINIMAL_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, MINIMAL_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa HC o SD: palma o caja puntual del contragolpe.",
        compactInstruction: "HC/SD: palma o caja",
        confirmLabel: "Clap listo",
        targets: stepTargets(["HC", "SD"], drumSteps(MINIMAL_HC)),
        requireTracks: ["HC", "SD"],
        drumHits: MINIMAL_HC,
        apply: { selectTrack: "HC", drumHits: MINIMAL_HC },
        isComplete: (ctx) =>
          (ctx.selectedTrack === "HC" && drumsActive(ctx.pattern, MINIMAL_HC)) ||
          (ctx.selectedTrack === "SD" && drumsActive(ctx.pattern, MINIMAL_SD)),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Marca CH y OH espaciados: platillos limpios que dan movimiento.",
        compactInstruction: "CH/OH: platillos limpios",
        confirmLabel: "Hats listos",
        targets: stepTargets(["CH", "OH"], drumSteps(MINIMAL_HATS)),
        requireTracks: ["CH", "OH"],
        drumHits: MINIMAL_HATS,
        apply: { selectTrack: "CH", drumHits: MINIMAL_HATS },
        isComplete: (ctx) => drumsActive(ctx.pattern, MINIMAL_HATS),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo 303 percusivo, corto y marcado.",
        compactInstruction: "BASS: 303 percusivo",
        confirmLabel: "Bajo listo",
        targets: stepTargets(["BASS"], bassSteps(MINIMAL_BASS)),
        requireTracks: ["BASS"],
        bassHits: MINIMAL_BASS,
        apply: { selectTrack: "BASS", bassHits: MINIMAL_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, MINIMAL_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira DECAY (más corto) o RESO (filo del bajo).",
        compactInstruction: "DECAY corto o RESO filo",
        confirmLabel: "Envolvente lista",
        targets: [
          { kind: "knob", knob: "decay" },
          { kind: "knob", knob: "resonance" },
        ],
        knobGoals: [
          { knob: "decay", applyValue: 0.22, rangeMin: 0.1, rangeMax: 0.34 },
          { knob: "resonance", applyValue: 0.74, rangeMin: 0.64, rangeMax: 0.94 },
        ],
        apply: { bass: { decay: 0.22, resonance: 0.74 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "decay", applyValue: 0.22, rangeMin: 0.1, rangeMax: 0.34 },
            { knob: "resonance", applyValue: 0.74, rangeMin: 0.64, rangeMax: 0.94 },
          ]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube un toque preciso de DELAY (eco) o REVERB (espacio).",
        compactInstruction: "DELAY eco o REVERB espacio",
        confirmLabel: "Espacio listo",
        targets: [
          { kind: "knob", knob: "delay" },
          { kind: "knob", knob: "reverb" },
        ],
        knobGoals: [
          { knob: "delay", applyValue: 0.14, rangeMin: 0.1, rangeMax: 0.36 },
          { knob: "reverb", applyValue: 0.12, rangeMin: 0.1, rangeMax: 0.34 },
        ],
        apply: { fx: { delay_level: 0.14, reverb_level: 0.12 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "delay", applyValue: 0.14, rangeMin: 0.1, rangeMax: 0.36 },
            { knob: "reverb", applyValue: 0.12, rangeMin: 0.1, rangeMax: 0.34 },
          ]),
      },
    ]
  ),
  makeLesson(
    {
      id: "synthwave-italo",
      name: "Synthwave / Italo",
      bpm: 112,
      blurb: "Ritmo 80s y bajo octavado",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY (arranca el ritmo) y marca el BD: bombo ochentero del pulso.",
        compactInstruction: "PLAY arranca el ritmo + BD pulso",
        confirmLabel: "Kick listo",
        targets: [{ kind: "play" }, ...stepTargets(["BD"], drumSteps(SYNTH_BD))],
        requireTracks: ["BD"],
        drumHits: SYNTH_BD,
        apply: { play: true, selectTrack: "BD", drumHits: SYNTH_BD },
        isComplete: (ctx) => ctx.playing && drumsActive(ctx.pattern, SYNTH_BD),
      },
      {
        index: 1,
        title: "Paso 2/6",
        instruction: "Pulsa SD: caja amplia del contragolpe en 5 y 13.",
        compactInstruction: "SD: caja en 5 y 13",
        confirmLabel: "Caja lista",
        targets: stepTargets(["SD"], drumSteps(SYNTH_SD)),
        requireTracks: ["SD"],
        drumHits: SYNTH_SD,
        apply: { selectTrack: "SD", drumHits: SYNTH_SD },
        isComplete: (ctx) => trackReady(ctx, ["SD", "HC"]) && drumsActive(ctx.pattern, SYNTH_SD),
      },
      {
        index: 2,
        title: "Paso 3/6",
        instruction: "Marca CH y OH en corcheas: platillos constantes que dan movimiento.",
        compactInstruction: "CH/OH: platillos constantes",
        confirmLabel: "Hats listos",
        targets: stepTargets(["CH", "OH"], drumSteps(SYNTH_HATS)),
        requireTracks: ["CH", "OH"],
        drumHits: SYNTH_HATS,
        apply: { selectTrack: "CH", drumHits: SYNTH_HATS },
        isComplete: (ctx) => drumsActive(ctx.pattern, SYNTH_HATS),
      },
      {
        index: 3,
        title: "Paso 4/6",
        instruction: "Cambia a BASS: bajo 303 octavado de Italo y Synthwave.",
        compactInstruction: "BASS: 303 octavado",
        confirmLabel: "Bajo listo",
        targets: stepTargets(["BASS"], bassSteps(SYNTH_BASS)),
        requireTracks: ["BASS"],
        bassHits: SYNTH_BASS,
        apply: { selectTrack: "BASS", bassHits: SYNTH_BASS },
        isComplete: (ctx) => trackReady(ctx, ["BASS"]) && bassActive(ctx.pattern, SYNTH_BASS),
      },
      {
        index: 4,
        title: "Paso 5/6",
        instruction: "Gira ENV MOD (mordida) o CUTOFF (brillo).",
        compactInstruction: "ENV MOD mordida o CUTOFF",
        confirmLabel: "Brillo listo",
        targets: [
          { kind: "knob", knob: "env_mod" },
          { kind: "knob", knob: "cutoff" },
        ],
        knobGoals: [
          { knob: "env_mod", applyValue: 0.72, rangeMin: 0.64, rangeMax: 0.94 },
          { knob: "cutoff", applyValue: 0.68, rangeMin: 0.54, rangeMax: 0.88 },
        ],
        apply: { bass: { env_mod: 0.72, cutoff: 0.68 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "env_mod", applyValue: 0.72, rangeMin: 0.64, rangeMax: 0.94 },
            { knob: "cutoff", applyValue: 0.68, rangeMin: 0.54, rangeMax: 0.88 },
          ]),
      },
      {
        index: 5,
        title: "Paso 6/6",
        instruction: "Sube REVERB amplia (espacio) o DELAY (eco).",
        compactInstruction: "REVERB espacio o DELAY eco",
        confirmLabel: "Espacio listo",
        targets: [
          { kind: "knob", knob: "reverb" },
          { kind: "knob", knob: "delay" },
        ],
        knobGoals: [
          { knob: "reverb", applyValue: 0.5, rangeMin: 0.34, rangeMax: 0.84 },
          { knob: "delay", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.62 },
        ],
        knobHint: {
          instruction: "Sube REVERB amplia (espacio) o DELAY (eco).",
          compactInstruction: "REVERB amplia o DELAY eco.",
        },
        apply: { fx: { reverb_level: 0.5, delay_level: 0.26 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [
            { knob: "reverb", applyValue: 0.5, rangeMin: 0.34, rangeMax: 0.84 },
            { knob: "delay", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.62 },
          ]),
      },
    ]
  ),
];

export function getLesson(id: TutorialStyleId): TutorialLesson {
  const lesson = TUTORIAL_LESSONS.find((item) => item.id === id);
  if (!lesson) throw new Error(`Unknown tutorial style: ${id}`);
  return lesson;
}

export function targetMatches(
  target: TutorialTarget,
  query: { play?: boolean; track?: SelectedTrack; step?: number; knob?: TutorialKnobId }
): boolean {
  if (target.kind === "play") return Boolean(query.play);
  if (target.kind === "track") return query.track === target.track;
  if (target.kind === "step") return query.step === target.step;
  return query.knob === target.knob;
}
