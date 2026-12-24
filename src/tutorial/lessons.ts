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

export type TutorialStyleId = "acid-techno" | "classic-house" | "electro" | "jungle-breaks";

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
      blurb: "Kick a negras, hats, bajo 303 con acento, slide y barrido de filtro.",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY y programa el BD en 1, 5, 9 y 13. Así nace el four-on-the-floor del acid.",
        compactInstruction: "PLAY + BD en 1·5·9·13",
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
        instruction: "Selecciona SD o HC y arma el backbeat en los pasos 5 y 13.",
        compactInstruction: "SD o HC en 5 y 13",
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
        instruction: "Suma CH en las corcheas y OH en el contratiempo para darle empuje.",
        compactInstruction: "CH + OH con energía",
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
        instruction: "Cambia a BASS y programa la línea 303 con acentos y slides.",
        compactInstruction: "BASS: línea 303",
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
        instruction: "Gira CUTOFF o RESO al menos un poco. El ácido vive en ese barrido.",
        compactInstruction: "Mueve CUTOFF o RESO",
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
        instruction: "Sube DELAY o REVERB para abrir espacio alrededor del loop.",
        compactInstruction: "Añade DELAY o REVERB",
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
      blurb: "Kick en 1-5-9-13, clap en 5 y 13, OH al aire y bajo groovy.",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY y coloca el BD en 1, 5, 9 y 13: el pulso clásico del house.",
        compactInstruction: "PLAY + BD en 1·5·9·13",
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
        instruction: "Selecciona HC y pon el clap en los pasos 5 y 13.",
        compactInstruction: "HC en 5 y 13",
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
        instruction: "Selecciona OH y márcalo en el contratiempo: 3, 7, 11 y 15.",
        compactInstruction: "OH en contratiempo",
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
        instruction: "Cambia a BASS y arma un bajo groovy, con algún slide.",
        compactInstruction: "BASS groovy",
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
        instruction: "Mueve CUTOFF o DECAY del bajo para redondear el groove.",
        compactInstruction: "Mueve CUTOFF o DECAY",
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
        instruction: "Añade un toque de REVERB o DELAY para que el house respire.",
        compactInstruction: "Toca REVERB o DELAY",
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
      blurb: "Ritmo sincopado 808, toms y bajo robótico con ENV MOD.",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY y programa un BD sincopado: pasos 1, 7, 11 y 15.",
        compactInstruction: "PLAY + BD sincopado",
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
        instruction: "Selecciona SD y marca el golpe seco en 5 y 13.",
        compactInstruction: "SD en 5 y 13",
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
        instruction: "Selecciona TOM y suma percusión en los pasos 8 y 16.",
        compactInstruction: "TOM en 8 y 16",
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
        instruction: "Cambia a BASS y escribe un bajo robótico, corto y marcado.",
        compactInstruction: "BASS robótico",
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
        instruction: "Gira ENV MOD para que el bajo 303 hable como un robot.",
        compactInstruction: "Mueve ENV MOD",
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
        instruction: "Sube DELAY o REVERB y deja que el electro tenga cola.",
        compactInstruction: "Añade DELAY o REVERB",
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
      blurb: "Break rápido de BD y SD, CH ágil, DECAY corto y DELAY rítmico.",
    },
    () => [
      {
        index: 0,
        title: "Paso 1/6",
        instruction: "Pulsa PLAY y arma el break de BD en los pasos 1, 7 y 11.",
        compactInstruction: "PLAY + BD del break",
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
        instruction: "Selecciona SD y coloca el break en 5, 13 y un fantasma en 15.",
        compactInstruction: "SD del break",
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
        instruction: "Selecciona CH y llena el break con hats ágiles en cada paso.",
        compactInstruction: "CH ágil en el break",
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
        instruction: "Cambia a BASS y programa una línea rodante con slides.",
        compactInstruction: "BASS rodante",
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
        instruction: "Ajusta DECAY del bajo: más corto deja el break más nervioso.",
        compactInstruction: "Mueve DECAY",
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
        instruction: "Sube DELAY para que el break rebote a tempo.",
        compactInstruction: "Añade DELAY rítmico",
        confirmLabel: "Delay listo",
        targets: [{ kind: "knob", knob: "delay" }],
        knobGoals: [{ knob: "delay", applyValue: 0.32, rangeMin: 0.16, rangeMax: 0.72 }],
        apply: { fx: { delay_level: 0.32, delay_time_steps: 2 } },
        isComplete: (ctx) =>
          knobMoved(ctx, [{ knob: "delay", applyValue: 0.32, rangeMin: 0.16, rangeMax: 0.72 }]),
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
