import {
  BassParams,
  BassStep,
  ChordSynthParams,
  createEmptyPattern,
  defaultChordSynthParams,
  defaultFxSteps,
  defaultLeadSynthParams,
  defaultSynthSteps,
  DrumStep,
  DrumTrack,
  DrumVoiceModel,
  DrumVoiceParams,
  FxParams,
  FxSeqStep,
  LeadSynthParams,
  Pattern,
  PunchInFx,
  ScaleLockParams,
  SelectedTrack,
  SongArrangement,
  StepMotion,
  SubStepMode,
  SynthNoteStep,
  trackIndex,
} from "../types/t8";
import { type BrejchaTutorialStudioAction } from "../studio/brejchaFullTrack";
import { MODERN_SONG_RECIPES } from "./modernSongs";
import { SONG_RECIPES, STYLE_RECIPES } from "./recipes";
import { SESSION_RECIPES } from "./sessions";

export type TutorialDifficulty = "facil" | "medio" | "alto" | "experto";

export interface TutorialDifficultyMeta {
  id: TutorialDifficulty;
  label: string;
  shortLabel: string;
  stepCount: number;
  summary: string;
  scopeBadge: string;
}

export const TUTORIAL_DIFFICULTIES: readonly TutorialDifficultyMeta[] = [
  {
    id: "facil",
    label: "Fácil",
    shortLabel: "FÁCIL",
    stepCount: 4,
    summary: "Solo coloca los sonidos base (batería + bajo) para armar el ritmo.",
    scopeBadge: "Solo sonidos",
  },
  {
    id: "medio",
    label: "Medio",
    shortLabel: "MEDIO",
    stepCount: 6,
    summary: "Agrega sonidos y moldea el filtro 303 más Delay y Reverb.",
    scopeBadge: "+ Config 303 / FX",
  },
  {
    id: "alto",
    label: "Alto",
    shortLabel: "ALTO",
    stepCount: 8,
    summary: "Incluye variantes de sonido y afinación de batería solo en el panel frontal.",
    scopeBadge: "Panel completo",
  },
  {
    id: "experto",
    label: "Experto",
    shortLabel: "EXPERTO",
    stepCount: 10,
    summary: "Todo el panel + Sound Shapers (TR-909/808/606, SAW/SQR, Overdrive y Sidechain).",
    scopeBadge: "Todo + Shapers",
  },
] as const;

export const NEXT_DIFFICULTY: Record<TutorialDifficulty, TutorialDifficulty | null> = {
  facil: "medio",
  medio: "alto",
  alto: "experto",
  experto: null,
};

export function getDifficultyMeta(difficulty: TutorialDifficulty): TutorialDifficultyMeta {
  return (
    TUTORIAL_DIFFICULTIES.find((item) => item.id === difficulty) ?? TUTORIAL_DIFFICULTIES[1]
  );
}

export type TutorialStyleId =
  | "acid-techno"
  | "classic-house"
  | "electro"
  | "jungle-breaks"
  | "dub-techno"
  | "detroit-techno"
  | "minimal-techno"
  | "synthwave-italo"
  | "hard-techno";

export type TutorialSongEra = "classic" | "modern";

export type TutorialSongId =
  | "song-higher-state"
  | "song-around-the-world"
  | "song-blue-monday"
  | "song-firestarter"
  | "song-phylyps-trak"
  | "song-the-bells"
  | "song-spastik"
  | "song-i-feel-love"
  | "song-born-slippy"
  | "song-kiki-5mins"
  | "song-fisher-losing-it"
  | "song-gesaffelstein-pursuit"
  | "song-chase-baddadan"
  | "song-bodzin-singularity"
  | "song-charlotte-doppler"
  | "song-brejcha-purple-noise"
  | "song-rufus-innerbloom"
  | "song-sara-legacy";

export type TutorialSessionId =
  | "session-atsuo-303-from-empty"
  | "session-sara-landry-girlboss"
  | "session-boris-brejcha-purple-noise";

export type TutorialLessonId = TutorialStyleId | TutorialSongId | TutorialSessionId;

export type TutorialLessonKind = "style" | "song" | "session";

export type TutorialKnobId =
  | "cutoff"
  | "resonance"
  | "decay"
  | "env_mod"
  | "delay"
  | "reverb"
  | "bd_tune"
  | "bd_decay"
  | "sd_tune"
  | "sd_decay"
  | "tom_tune"
  | "hc_tune"
  | "ch_decay"
  | "oh_decay"
  | "bass_pitch";

export type TutorialShaperId =
  | "bd_model_909"
  | "bd_model_808"
  | "bd_model_606"
  | "bass_wave_saw"
  | "bass_wave_square"
  | "hc_clap"
  | "hc_noise_tom"
  | "hc_high_tom"
  | "tom_low"
  | "tom_mid"
  | "bass_od"
  | "bd_od"
  | "sd_od"
  | "sidechain"
  | "bd_attack"
  | "sd_snappy"
  | "tom_color"
  | "hc_color"
  | "od_drive"
  | "delay_feedback"
  | "delay_sync"
  | "shaper_character";

export type TutorialUiTargetId =
  | "open_dj"
  | "scale_lock"
  | "scale_lock_toggle"
  | "scale_lock_root"
  | "scale_lock_scale"
  | "open_studio"
  | "studio_song_mode"
  | "studio_pattern_lane"
  | "studio_pattern_bar_0"
  | "studio_pattern_bar_4"
  | "studio_pattern_bar_8"
  | "studio_pattern_bar_12"
  | "studio_rec"
  | "studio_rec_drums_l1"
  | "studio_rec_303_l2"
  | "studio_stop_save"
  | "studio_layer1_flt"
  | "studio_make_unique"
  | "studio_fx_filter_up"
  | "studio_fx_kill_bass"
  | "studio_fx_drop"
  | "studio_fx_bar"
  | "studio_edge_stretch"
  | "studio_export";

export interface TutorialArrowBadgeSpec {
  label: string;
  direction: "up" | "down" | "action";
}

export interface TutorialUiFocusResolution {
  ui: TutorialUiTargetId;
  badge?: TutorialArrowBadgeSpec | null;
  instruction?: string;
  compactInstruction?: string;
}

export type TutorialStudioAction =
  | "setup_girlboss_arrangement"
  | "record_rumble_layer"
  | "record_acid_layer"
  | "make_unique_post_drop"
  | "apply_girlboss_fx_regions"
  | "stretch_layer2_warp"
  | "preview_drop"
  | BrejchaTutorialStudioAction;

export type TutorialTarget =
  | { kind: "play" }
  | { kind: "track"; track: SelectedTrack }
  | { kind: "step"; step: number }
  | { kind: "knob"; knob: TutorialKnobId }
  | { kind: "shaper"; shaper: TutorialShaperId }
  | { kind: "ui"; ui: TutorialUiTargetId };

export interface DrumHitSpec {
  track: DrumTrack;
  step: number;
  accent?: boolean;
  velocity?: number;
  sub_step?: SubStepMode;
  sub_step_probability?: number;
  lock_tune?: number | null;
  lock_decay?: number | null;
  lock_attack?: number | null;
  lock_drive?: number | null;
  lock_model?: DrumVoiceModel | null;
  lock_note?: number | null;
}

export interface SynthNoteStepSpec {
  step: number;
  note: number;
  velocity?: number;
  accent?: boolean;
}

export interface FxSeqStepSpec {
  step: number;
  punch_in: PunchInFx;
  x?: number;
  y?: number;
}

export interface BassHitSpec {
  step: number;
  note: number;
  accent?: boolean;
  slide?: boolean;
  gate?: number;
  tie?: boolean;
}

export interface KnobGoal {
  knob: TutorialKnobId;
  applyValue: number;
  rangeMin?: number;
  rangeMax?: number;
}

export interface ShaperBaseline {
  bdAttack: number;
  sdSnappy: number;
  tomColor: number;
  hcColor: number;
  odDrive: number;
  sidechainDepth: number;
  delayFeedback: number;
  delaySync: boolean;
}

export interface TutorialCheckContext {
  pattern: Pattern;
  playing: boolean;
  selectedTrack: SelectedTrack;
  knobBaseline: Partial<Record<TutorialKnobId, number>>;
  shaperBaseline?: ShaperBaseline;
  djStageOpen?: boolean;
  scaleLock?: ScaleLockParams;
  songStudioOpen?: boolean;
  songMode?: boolean;
  songArrangement?: SongArrangement;
  songWavExported?: boolean;
  songCaptureRecording?: boolean;
}

export interface TutorialStepApply {
  play?: boolean;
  selectTrack?: SelectedTrack;
  drumHits?: DrumHitSpec[];
  bassHits?: BassHitSpec[];
  drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>;
  bass?: Partial<BassParams>;
  fx?: Partial<FxParams>;
  shuffle?: number;
  openDjStage?: boolean;
  scaleLock?: ScaleLockParams;
  openSongStudio?: boolean;
  enableSongMode?: boolean;
  studioAction?: TutorialStudioAction;
}

export type TutorialApplyPatch = TutorialStepApply;

export interface TutorialStep {
  index: number;
  title: string;
  instruction: string;
  compactInstruction: string;
  confirmLabel: string;
  targets: TutorialTarget[];
  resolveUiTarget?: (ctx: TutorialCheckContext) => TutorialUiTargetId | null;
  resolveUiFocus?: (ctx: TutorialCheckContext) => TutorialUiFocusResolution | null;
  requireTracks?: SelectedTrack[];
  drumHits?: DrumHitSpec[];
  bassHits?: BassHitSpec[];
  knobGoals?: KnobGoal[];
  knobHint?: { instruction: string; compactInstruction: string };
  shaperTargets?: TutorialShaperId[];
  shaperGoals?: Partial<Record<TutorialShaperId, number>>;
  shaperHint?: { instruction: string; compactInstruction: string };
  openDrawerTab?: "shapers";
  holdSeconds?: number;
  holdInstruction?: string;
  holdCompactInstruction?: string;
  holdNextCue?: string;
  apply: TutorialStepApply;
  isComplete: (ctx: TutorialCheckContext) => boolean;
}

export interface TutorialLesson<TId extends TutorialLessonId = TutorialLessonId> {
  id: TId;
  kind: TutorialLessonKind;
  era?: TutorialSongEra;
  styleId: TutorialStyleId;
  difficulty: TutorialDifficulty;
  name: string;
  artist?: string;
  bpm: number;
  blurb: string;
  steps: TutorialStep[];
}

export interface LessonRecipe {
  id: TutorialLessonId;
  kind: TutorialLessonKind;
  era?: TutorialSongEra;
  styleId: TutorialStyleId;
  name: string;
  artist?: string;
  bpm: number;
  blurb: string;
  sessionBadge?: string;
  presetTagline?: string;
  canvasVoice?: {
    drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>;
    bass?: Partial<BassParams>;
    fx?: Partial<FxParams>;
  };
  bd: {
    hits: DrumHitSpec[];
    instruction: string;
    compactInstruction: string;
    confirmLabel: string;
  };
  backbeat: {
    tracks: DrumTrack[];
    hits: DrumHitSpec[];
    instruction: string;
    compactInstruction: string;
    confirmLabel: string;
  };
  hats: {
    tracks: SelectedTrack[];
    hits: DrumHitSpec[];
    bassHits?: BassHitSpec[];
    instruction: string;
    compactInstruction: string;
    confirmLabel: string;
  };
  bass: {
    hits: BassHitSpec[];
    instruction: string;
    compactInstruction: string;
    confirmLabel: string;
  };
  medioSynth: {
    knobGoals: KnobGoal[];
    bass: Partial<BassParams>;
    instruction: string;
    compactInstruction: string;
    knobHint: { instruction: string; compactInstruction: string };
    confirmLabel: string;
  };
  medioFx: {
    knobGoals: KnobGoal[];
    fx: Partial<FxParams>;
    instruction: string;
    compactInstruction: string;
    knobHint: { instruction: string; compactInstruction: string };
    confirmLabel: string;
  };
  altoKit: {
    selectTrack?: SelectedTrack;
    knobGoals: KnobGoal[];
    drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>;
    bass?: Partial<BassParams>;
    instruction: string;
    compactInstruction: string;
    knobHint: { instruction: string; compactInstruction: string };
    confirmLabel: string;
  };
  altoVariants: {
    tracks: SelectedTrack[];
    drumHits?: DrumHitSpec[];
    bassHits?: BassHitSpec[];
    knobGoals?: KnobGoal[];
    knobHint?: { instruction: string; compactInstruction: string };
    drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>;
    bass?: Partial<BassParams>;
    fx?: Partial<FxParams>;
    instruction: string;
    compactInstruction: string;
    confirmLabel: string;
  };
  expertoVoices: {
    shaperTargets: TutorialShaperId[];
    drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>;
    bass?: Partial<BassParams>;
    instruction: string;
    compactInstruction: string;
    confirmLabel: string;
    check: (pattern: Pattern) => boolean;
  };
  expertoStudio: {
    shaperTargets: TutorialShaperId[];
    drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>;
    bass?: Partial<BassParams>;
    fx?: Partial<FxParams>;
    drumHits?: DrumHitSpec[];
    shuffle?: number;
    instruction: string;
    compactInstruction: string;
    confirmLabel: string;
    check: (pattern: Pattern, baseline?: ShaperBaseline) => boolean;
  };
  presetExtension?: {
    lastStep?: number;
    bassLastStep?: number;
    rhythmAccentSteps?: number[];
    kitMorph?: number;
    rhythmAccent?: number;
    drumHits?: DrumHitSpec[];
    bassHits?: BassHitSpec[];
    drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>;
    bass?: Partial<BassParams>;
    fx?: Partial<FxParams>;
    motionSteps?: Record<number, StepMotion>;
    chordSynth?: Partial<ChordSynthParams>;
    chordSteps?: SynthNoteStepSpec[];
    leadSynth?: Partial<LeadSynthParams>;
    leadSteps?: SynthNoteStepSpec[];
    fxSeqEnabled?: boolean;
    fxSteps?: FxSeqStepSpec[];
  };
  customSteps?: (difficulty: TutorialDifficulty) => TutorialStep[];
}

const KNOB_TOLERANCE_NORMALIZED = 0.04;
const KNOB_TOLERANCE_PITCH = 0.5;

export function drumStepValue(hit: DrumHitSpec): DrumStep {
  const step: DrumStep = {
    active: true,
    velocity: hit.velocity ?? 0.88,
    accent: hit.accent ?? false,
    probability: 100,
    sub_step: hit.sub_step ?? "off",
    sub_step_probability: hit.sub_step_probability ?? 100,
  };
  if (hit.lock_tune !== undefined) step.lock_tune = hit.lock_tune;
  if (hit.lock_decay !== undefined) step.lock_decay = hit.lock_decay;
  if (hit.lock_attack !== undefined) step.lock_attack = hit.lock_attack;
  if (hit.lock_drive !== undefined) step.lock_drive = hit.lock_drive;
  if (hit.lock_model !== undefined) step.lock_model = hit.lock_model;
  if (hit.lock_note !== undefined) step.lock_note = hit.lock_note;
  return step;
}

export function bassStepValue(hit: BassHitSpec): BassStep {
  const slide = hit.slide ?? false;
  const tie = hit.tie ?? false;
  return {
    active: true,
    note: hit.note,
    accent: hit.accent ?? false,
    slide,
    probability: 100,
    gate: hit.gate ?? (slide || tie ? 0.95 : 0.55),
    tie,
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
    case "bd_tune":
      return pattern.kit.voices[trackIndex("BD")].tune;
    case "bd_decay":
      return pattern.kit.voices[trackIndex("BD")].decay;
    case "sd_tune":
      return pattern.kit.voices[trackIndex("SD")].tune;
    case "sd_decay":
      return pattern.kit.voices[trackIndex("SD")].decay;
    case "tom_tune":
      return pattern.kit.voices[trackIndex("TOM")].tune;
    case "hc_tune":
      return pattern.kit.voices[trackIndex("HC")].tune;
    case "ch_decay":
      return pattern.kit.voices[trackIndex("CH")].decay;
    case "oh_decay":
      return pattern.kit.voices[trackIndex("OH")].decay;
    case "bass_pitch":
      return pattern.bass.pitch_offset;
  }
}

export function readShaperBaseline(pattern: Pattern): ShaperBaseline {
  return {
    bdAttack: pattern.kit.voices[trackIndex("BD")].attack,
    sdSnappy: pattern.kit.voices[trackIndex("SD")].snappy,
    tomColor: pattern.kit.voices[trackIndex("TOM")].color,
    hcColor: pattern.kit.voices[trackIndex("HC")].color,
    odDrive: pattern.fx.overdrive_drive,
    sidechainDepth: pattern.fx.sidechain_depth,
    delayFeedback: pattern.fx.delay_feedback,
    delaySync: pattern.fx.delay_sync,
  };
}

export function createTutorialCanvas(lesson: TutorialLesson): Pattern {
  const pattern = createEmptyPattern(`Tutorial ${lesson.name}`);
  pattern.bpm = lesson.bpm;
  pattern.last_step = 16;
  pattern.bass_last_step = 16;
  pattern.fx.delay_level = 0;
  pattern.fx.reverb_level = 0;
  pattern.fx.sidechain_depth = 0;
  pattern.fx.overdrive_drive = 0.2;
  pattern.bass.cutoff = 0.36;
  pattern.bass.resonance = 0.5;
  pattern.bass.decay = 0.45;
  pattern.bass.env_mod = 0.55;
  pattern.bass.waveform = "saw";
  pattern.bass.overdrive_on = false;
  pattern.kit.voices[trackIndex("BD")].model = "tr909";
  pattern.kit.voices[trackIndex("BD")].overdrive_on = false;
  pattern.kit.voices[trackIndex("SD")].overdrive_on = false;
  pattern.kit.voices[trackIndex("TOM")].tom_mode = "tom1";
  pattern.kit.voices[trackIndex("HC")].hc_mode = "hand_clap";

  const recipe = getLessonRecipe(lesson.id);
  if (recipe.canvasVoice) {
    mergeDrumParams(pattern, recipe.canvasVoice.drums);
    if (recipe.canvasVoice.bass) {
      pattern.bass = { ...pattern.bass, ...recipe.canvasVoice.bass };
    }
    if (recipe.canvasVoice.fx) {
      pattern.fx = { ...pattern.fx, ...recipe.canvasVoice.fx };
    }
  }
  return pattern;
}

export function drumsActive(pattern: Pattern, hits: DrumHitSpec[]): boolean {
  return hits.every((hit) => pattern.drum_steps[trackIndex(hit.track)]?.[hit.step]?.active);
}

export function bassActive(pattern: Pattern, hits: BassHitSpec[]): boolean {
  return hits.every((hit) => pattern.bass_steps[hit.step]?.active);
}

function isGoalSatisfied(value: number, goal: KnobGoal): boolean {
  const isPitch = goal.knob === "bass_pitch";
  const hasRange = goal.rangeMin !== undefined || goal.rangeMax !== undefined;
  if (hasRange) {
    return (
      (goal.rangeMin === undefined || value >= goal.rangeMin - 1e-6) &&
      (goal.rangeMax === undefined || value <= goal.rangeMax + 1e-6)
    );
  }
  return Math.abs(value - goal.applyValue) <= (isPitch ? KNOB_TOLERANCE_PITCH : KNOB_TOLERANCE_NORMALIZED);
}

export function knobMoved(ctx: TutorialCheckContext, goals: KnobGoal[]): boolean {
  if (goals.length === 0) return true;

  // Every knob in the step must reach its target range before advancing,
  // so multi-knob steps never skip the remaining knobs after touching the first one.
  const allSatisfied = goals.every((goal) =>
    isGoalSatisfied(readKnobValue(ctx.pattern, goal.knob), goal)
  );
  if (!allSatisfied) return false;

  // Guard against instant auto-completion when every goal already starts in range:
  // require at least one goal to actually move from its entry baseline.
  const allStartedInRange = goals.every((goal) => {
    const base = ctx.knobBaseline[goal.knob];
    return base !== undefined && isGoalSatisfied(base, goal);
  });
  if (!allStartedInRange) return true;

  return goals.some((goal) => {
    const base = ctx.knobBaseline[goal.knob];
    if (base === undefined) return true;
    const minMove = goal.knob === "bass_pitch" ? 1 : 0.04;
    return Math.abs(readKnobValue(ctx.pattern, goal.knob) - base) >= minMove;
  });
}

export function trackReady(ctx: TutorialCheckContext, tracks?: SelectedTrack[]): boolean {
  if (!tracks || tracks.length === 0) return true;
  return tracks.includes(ctx.selectedTrack);
}

export function stepTargets(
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

export function drumSteps(hits: DrumHitSpec[]): number[] {
  return [...new Set(hits.map((hit) => hit.step))];
}

export function bassSteps(hits: BassHitSpec[]): number[] {
  return [...new Set(hits.map((hit) => hit.step))];
}

function mergeDrumParams(
  pattern: Pattern,
  drums?: Partial<Record<DrumTrack, Partial<DrumVoiceParams>>>
) {
  if (!drums) return;
  for (const [track, patch] of Object.entries(drums) as [
    DrumTrack,
    Partial<DrumVoiceParams> | undefined,
  ][]) {
    if (!patch) continue;
    const idx = trackIndex(track);
    pattern.kit.voices[idx] = { ...pattern.kit.voices[idx], ...patch };
  }
}

export function buildLesson(
  recipe: LessonRecipe,
  difficulty: TutorialDifficulty = "medio"
): TutorialLesson {
  if (recipe.customSteps) {
    return {
      id: recipe.id,
      kind: recipe.kind,
      era: recipe.era,
      styleId: recipe.styleId,
      difficulty,
      name: recipe.name,
      artist: recipe.artist,
      bpm: recipe.bpm,
      blurb: recipe.blurb,
      steps: recipe.customSteps(difficulty),
    };
  }

  const totalSteps = getDifficultyMeta(difficulty).stepCount;
  const label = (n: number) => `Paso ${n}/${totalSteps}`;

  const steps: TutorialStep[] = [
    // Paso 1: Play + Bombo
    {
      index: 0,
      title: label(1),
      instruction: recipe.bd.instruction,
      compactInstruction: recipe.bd.compactInstruction,
      confirmLabel: recipe.bd.confirmLabel,
      requireTracks: ["BD"],
      drumHits: recipe.bd.hits,
      targets: stepTargets(["BD"], drumSteps(recipe.bd.hits), [{ kind: "play" }]),
      apply: {
        play: true,
        selectTrack: "BD",
        drumHits: recipe.bd.hits,
      },
      isComplete: (ctx) =>
        ctx.playing && trackReady(ctx, ["BD"]) && drumsActive(ctx.pattern, recipe.bd.hits),
    },
    // Paso 2: Backbeat (SD / HC / TOM)
    {
      index: 1,
      title: label(2),
      instruction: recipe.backbeat.instruction,
      compactInstruction: recipe.backbeat.compactInstruction,
      confirmLabel: recipe.backbeat.confirmLabel,
      requireTracks: recipe.backbeat.tracks,
      drumHits: recipe.backbeat.hits,
      targets: stepTargets(recipe.backbeat.tracks, drumSteps(recipe.backbeat.hits)),
      apply: {
        selectTrack: recipe.backbeat.tracks[0],
        drumHits: recipe.backbeat.hits,
      },
      isComplete: (ctx) => drumsActive(ctx.pattern, recipe.backbeat.hits),
    },
    // Paso 3: Hats / Percusión (o primera mitad de Bass en sesiones 303)
    {
      index: 2,
      title: label(3),
      instruction: recipe.hats.instruction,
      compactInstruction: recipe.hats.compactInstruction,
      confirmLabel: recipe.hats.confirmLabel,
      requireTracks: recipe.hats.tracks,
      drumHits: recipe.hats.hits.length > 0 ? recipe.hats.hits : undefined,
      bassHits: recipe.hats.bassHits,
      targets: stepTargets(
        recipe.hats.tracks,
        recipe.hats.bassHits?.length
          ? bassSteps(recipe.hats.bassHits)
          : drumSteps(recipe.hats.hits)
      ),
      apply: {
        selectTrack: recipe.hats.tracks[0],
        drumHits: recipe.hats.hits.length > 0 ? recipe.hats.hits : undefined,
        bassHits: recipe.hats.bassHits,
      },
      isComplete: (ctx) =>
        (recipe.hats.hits.length === 0 || drumsActive(ctx.pattern, recipe.hats.hits)) &&
        (!recipe.hats.bassHits?.length || bassActive(ctx.pattern, recipe.hats.bassHits)),
    },
    // Paso 4: Línea de Bajo 303
    {
      index: 3,
      title: label(4),
      instruction: recipe.bass.instruction,
      compactInstruction: recipe.bass.compactInstruction,
      confirmLabel: recipe.bass.confirmLabel,
      requireTracks: ["BASS"],
      bassHits: recipe.bass.hits,
      targets: stepTargets(["BASS"], bassSteps(recipe.bass.hits)),
      apply: {
        selectTrack: "BASS",
        bassHits: recipe.bass.hits,
      },
      isComplete: (ctx) => bassActive(ctx.pattern, recipe.bass.hits),
    },
  ];

  if (difficulty === "medio" || difficulty === "alto" || difficulty === "experto") {
    // Paso 5: Configuración Bass 303
    steps.push({
      index: 4,
      title: label(5),
      instruction: recipe.medioSynth.instruction,
      compactInstruction: recipe.medioSynth.compactInstruction,
      confirmLabel: recipe.medioSynth.confirmLabel,
      knobGoals: recipe.medioSynth.knobGoals,
      knobHint: recipe.medioSynth.knobHint,
      targets: recipe.medioSynth.knobGoals.map((goal) => ({
        kind: "knob",
        knob: goal.knob,
      })),
      apply: {
        selectTrack: "BASS",
        bass: recipe.medioSynth.bass,
      },
      isComplete: (ctx) => knobMoved(ctx, recipe.medioSynth.knobGoals),
    });

    // Paso 6: Configuración FX (Delay / Reverb)
    steps.push({
      index: 5,
      title: label(6),
      instruction: recipe.medioFx.instruction,
      compactInstruction: recipe.medioFx.compactInstruction,
      confirmLabel: recipe.medioFx.confirmLabel,
      knobGoals: recipe.medioFx.knobGoals,
      knobHint: recipe.medioFx.knobHint,
      targets: recipe.medioFx.knobGoals.map((goal) => ({
        kind: "knob",
        knob: goal.knob,
      })),
      apply: {
        fx: recipe.medioFx.fx,
      },
      isComplete: (ctx) => knobMoved(ctx, recipe.medioFx.knobGoals),
    });
  }

  if (difficulty === "alto" || difficulty === "experto") {
    // Paso 7: Esculpe el kit en el panel frontal (TUNE / DECAY / PITCH)
    steps.push({
      index: 6,
      title: label(7),
      instruction: recipe.altoKit.instruction,
      compactInstruction: recipe.altoKit.compactInstruction,
      confirmLabel: recipe.altoKit.confirmLabel,
      knobGoals: recipe.altoKit.knobGoals,
      knobHint: recipe.altoKit.knobHint,
      targets: recipe.altoKit.knobGoals.map((goal) => ({
        kind: "knob",
        knob: goal.knob,
      })),
      apply: {
        selectTrack: recipe.altoKit.selectTrack,
        drums: recipe.altoKit.drums,
        bass: recipe.altoKit.bass,
      },
      isComplete: (ctx) => knobMoved(ctx, recipe.altoKit.knobGoals),
    });

    // Paso 8: Variantes de sonido / acentos / relleno en el panel frontal
    const variantDrumHits = recipe.altoVariants.drumHits ?? [];
    const variantBassHits = recipe.altoVariants.bassHits ?? [];
    const variantKnobGoals = recipe.altoVariants.knobGoals ?? [];
    const variantIsKnobOnly =
      variantKnobGoals.length > 0 &&
      variantDrumHits.length === 0 &&
      variantBassHits.length === 0;
    const allVariantSteps = [
      ...new Set([...drumSteps(variantDrumHits), ...bassSteps(variantBassHits)]),
    ];
    steps.push({
      index: 7,
      title: label(8),
      instruction: recipe.altoVariants.instruction,
      compactInstruction: recipe.altoVariants.compactInstruction,
      confirmLabel: recipe.altoVariants.confirmLabel,
      requireTracks: variantIsKnobOnly ? undefined : recipe.altoVariants.tracks,
      drumHits: variantDrumHits.length > 0 ? variantDrumHits : undefined,
      bassHits: variantBassHits.length > 0 ? variantBassHits : undefined,
      knobGoals: variantKnobGoals.length > 0 ? variantKnobGoals : undefined,
      knobHint: recipe.altoVariants.knobHint,
      targets: variantIsKnobOnly
        ? variantKnobGoals.map((goal) => ({ kind: "knob" as const, knob: goal.knob }))
        : stepTargets(recipe.altoVariants.tracks, allVariantSteps),
      apply: {
        selectTrack: recipe.altoVariants.tracks[0],
        drumHits: variantDrumHits.length > 0 ? variantDrumHits : undefined,
        bassHits: variantBassHits.length > 0 ? variantBassHits : undefined,
        drums: recipe.altoVariants.drums,
        bass: recipe.altoVariants.bass,
        fx: recipe.altoVariants.fx,
      },
      isComplete: (ctx) => {
        if (variantIsKnobOnly) {
          return knobMoved(ctx, variantKnobGoals);
        }
        const drumsOk =
          variantDrumHits.length === 0 || drumsActive(ctx.pattern, variantDrumHits);
        const bassOk =
          variantBassHits.length === 0 || bassActive(ctx.pattern, variantBassHits);
        return drumsOk && bassOk;
      },
    });
  }

  if (difficulty === "experto") {
    // Paso 9: Sound Shapers — Modelos de motor, onda 303 y Overdrive
    steps.push({
      index: 8,
      title: label(9),
      instruction: recipe.expertoVoices.instruction,
      compactInstruction: recipe.expertoVoices.compactInstruction,
      confirmLabel: recipe.expertoVoices.confirmLabel,
      shaperTargets: recipe.expertoVoices.shaperTargets,
      shaperHint: {
        instruction: recipe.expertoVoices.instruction,
        compactInstruction: recipe.expertoVoices.compactInstruction,
      },
      openDrawerTab: "shapers",
      targets: recipe.expertoVoices.shaperTargets.map((shaper) => ({
        kind: "shaper",
        shaper,
      })),
      apply: {
        drums: recipe.expertoVoices.drums,
        bass: recipe.expertoVoices.bass,
      },
      isComplete: (ctx) => recipe.expertoVoices.check(ctx.pattern),
    });

    // Paso 10: Sound Shapers — Acabado de estudio (AtK/SnPy/Sidechain/Delay Sync/Sub-steps)
    steps.push({
      index: 9,
      title: label(10),
      instruction: recipe.expertoStudio.instruction,
      compactInstruction: recipe.expertoStudio.compactInstruction,
      confirmLabel: recipe.expertoStudio.confirmLabel,
      shaperTargets: recipe.expertoStudio.shaperTargets,
      shaperHint: {
        instruction: recipe.expertoStudio.instruction,
        compactInstruction: recipe.expertoStudio.compactInstruction,
      },
      openDrawerTab: "shapers",
      targets: recipe.expertoStudio.shaperTargets.map((shaper) => ({
        kind: "shaper",
        shaper,
      })),
      apply: {
        drums: recipe.expertoStudio.drums,
        bass: recipe.expertoStudio.bass,
        fx: recipe.expertoStudio.fx,
        drumHits: recipe.expertoStudio.drumHits,
        shuffle: recipe.expertoStudio.shuffle,
      },
      isComplete: (ctx) => recipe.expertoStudio.check(ctx.pattern, ctx.shaperBaseline),
    });
  }

  return {
    id: recipe.id,
    kind: recipe.kind,
    era: recipe.era,
    styleId: recipe.styleId,
    difficulty,
    name: recipe.name,
    artist: recipe.artist,
    bpm: recipe.bpm,
    blurb: recipe.blurb,
    steps,
  };
}

export function buildPatternFromRecipe(recipe: LessonRecipe, nameOverride?: string): Pattern {
  const pattern = createEmptyPattern(nameOverride ?? recipe.name);
  pattern.bpm = recipe.bpm;
  pattern.last_step = 16;
  pattern.bass_last_step = 16;

  if (recipe.canvasVoice) {
    mergeDrumParams(pattern, recipe.canvasVoice.drums);
    if (recipe.canvasVoice.bass) {
      pattern.bass = { ...pattern.bass, ...recipe.canvasVoice.bass };
    }
    if (recipe.canvasVoice.fx) {
      pattern.fx = { ...pattern.fx, ...recipe.canvasVoice.fx };
    }
  }

  const applyDrums = (hits?: DrumHitSpec[]) => {
    if (!hits) return;
    for (const hit of hits) {
      const row = pattern.drum_steps[trackIndex(hit.track)];
      if (row && hit.step >= 0 && hit.step < row.length) {
        row[hit.step] = drumStepValue(hit);
      }
    }
  };
  const applyBass = (hits?: BassHitSpec[]) => {
    if (!hits) return;
    for (const hit of hits) {
      if (hit.step >= 0 && hit.step < pattern.bass_steps.length) {
        pattern.bass_steps[hit.step] = bassStepValue(hit);
      }
    }
  };

  applyDrums(recipe.bd.hits);
  applyDrums(recipe.backbeat.hits);
  applyDrums(recipe.hats.hits);
  applyBass(recipe.hats.bassHits);
  applyBass(recipe.bass.hits);

  pattern.bass = { ...pattern.bass, ...recipe.medioSynth.bass };
  pattern.fx = { ...pattern.fx, ...recipe.medioFx.fx };

  mergeDrumParams(pattern, recipe.altoKit.drums);
  if (recipe.altoKit.bass) {
    pattern.bass = { ...pattern.bass, ...recipe.altoKit.bass };
  }
  applyDrums(recipe.altoVariants.drumHits);
  applyBass(recipe.altoVariants.bassHits);
  mergeDrumParams(pattern, recipe.altoVariants.drums);
  if (recipe.altoVariants.bass) {
    pattern.bass = { ...pattern.bass, ...recipe.altoVariants.bass };
  }
  if (recipe.altoVariants.fx) {
    pattern.fx = { ...pattern.fx, ...recipe.altoVariants.fx };
  }

  mergeDrumParams(pattern, recipe.expertoVoices.drums);
  if (recipe.expertoVoices.bass) {
    pattern.bass = { ...pattern.bass, ...recipe.expertoVoices.bass };
  }

  mergeDrumParams(pattern, recipe.expertoStudio.drums);
  if (recipe.expertoStudio.bass) {
    pattern.bass = { ...pattern.bass, ...recipe.expertoStudio.bass };
  }
  if (recipe.expertoStudio.fx) {
    pattern.fx = { ...pattern.fx, ...recipe.expertoStudio.fx };
  }
  applyDrums(recipe.expertoStudio.drumHits);
  if (recipe.expertoStudio.shuffle !== undefined) {
    pattern.shuffle = recipe.expertoStudio.shuffle;
  }

  if (recipe.presetExtension) {
    const ext = recipe.presetExtension;
    if (ext.lastStep !== undefined) {
      pattern.last_step = ext.lastStep;
    }
    if (ext.bassLastStep !== undefined) {
      pattern.bass_last_step = ext.bassLastStep;
    }
    if (ext.rhythmAccentSteps) {
      const accentRow = Array.from({ length: 32 }, () => false);
      for (const step of ext.rhythmAccentSteps) {
        if (step >= 0 && step < 32) {
          accentRow[step] = true;
        }
      }
      pattern.rhythm_accent_steps = accentRow;
    }
    applyDrums(ext.drumHits);
    applyBass(ext.bassHits);
    mergeDrumParams(pattern, ext.drums);
    if (ext.bass) {
      pattern.bass = { ...pattern.bass, ...ext.bass };
    }
    if (ext.fx) {
      pattern.fx = { ...pattern.fx, ...ext.fx };
    }
    if (ext.motionSteps) {
      pattern.motion_enabled = true;
      for (const [stepKey, motion] of Object.entries(ext.motionSteps)) {
        const step = Number(stepKey);
        if (Number.isInteger(step) && step >= 0 && step < pattern.motion_steps.length) {
          pattern.motion_steps[step] = { ...pattern.motion_steps[step], ...motion };
        }
      }
    }
    if (ext.kitMorph !== undefined) {
      pattern.kit.kit_morph = ext.kitMorph;
    }
    if (ext.rhythmAccent !== undefined) {
      pattern.kit.rhythm_accent = ext.rhythmAccent;
    }
    if (ext.chordSynth || ext.chordSteps?.length) {
      const baseChord = pattern.chord_synth ?? defaultChordSynthParams();
      pattern.chord_synth = {
        ...baseChord,
        ...ext.chordSynth,
        muted:
          ext.chordSynth?.muted !== undefined
            ? ext.chordSynth.muted
            : ext.chordSteps?.length
              ? false
              : baseChord.muted,
      };
    }
    if (ext.chordSteps?.length) {
      const chordSteps: SynthNoteStep[] = defaultSynthSteps();
      for (const hit of ext.chordSteps) {
        if (hit.step >= 0 && hit.step < chordSteps.length) {
          chordSteps[hit.step] = {
            active: true,
            note: hit.note,
            velocity: hit.velocity ?? 0.85,
            accent: Boolean(hit.accent),
          };
        }
      }
      pattern.chord_steps = chordSteps;
    }
    if (ext.leadSynth || ext.leadSteps?.length) {
      const baseLead = pattern.lead_synth ?? defaultLeadSynthParams();
      pattern.lead_synth = {
        ...baseLead,
        ...ext.leadSynth,
        muted:
          ext.leadSynth?.muted !== undefined
            ? ext.leadSynth.muted
            : ext.leadSteps?.length
              ? false
              : baseLead.muted,
      };
    }
    if (ext.leadSteps?.length) {
      const leadSteps: SynthNoteStep[] = defaultSynthSteps();
      for (const hit of ext.leadSteps) {
        if (hit.step >= 0 && hit.step < leadSteps.length) {
          leadSteps[hit.step] = {
            active: true,
            note: hit.note,
            velocity: hit.velocity ?? 0.85,
            accent: Boolean(hit.accent),
          };
        }
      }
      pattern.lead_steps = leadSteps;
    }
    if (ext.fxSteps?.length) {
      const fxSteps: FxSeqStep[] = defaultFxSteps();
      for (const hit of ext.fxSteps) {
        if (hit.step >= 0 && hit.step < fxSteps.length) {
          fxSteps[hit.step] = {
            punch_in: hit.punch_in,
            x: hit.x ?? 0.5,
            y: hit.y ?? 0.5,
          };
        }
      }
      pattern.fx_steps = fxSteps;
      pattern.fx_seq_enabled = ext.fxSeqEnabled ?? true;
    } else if (ext.fxSeqEnabled !== undefined) {
      pattern.fx_seq_enabled = ext.fxSeqEnabled;
    }
  }

  return pattern;
}

export const TUTORIAL_STYLE_RECIPES: readonly LessonRecipe[] = STYLE_RECIPES;
export const TUTORIAL_CLASSIC_SONG_RECIPES: readonly LessonRecipe[] = SONG_RECIPES;
export const TUTORIAL_MODERN_SONG_RECIPES: readonly LessonRecipe[] = MODERN_SONG_RECIPES;
export const TUTORIAL_SESSION_RECIPES: readonly LessonRecipe[] = SESSION_RECIPES;
export const TUTORIAL_SONG_RECIPES: readonly LessonRecipe[] = [
  ...TUTORIAL_CLASSIC_SONG_RECIPES,
  ...TUTORIAL_MODERN_SONG_RECIPES,
];
export const ALL_TUTORIAL_RECIPES: readonly LessonRecipe[] = [
  ...STYLE_RECIPES,
  ...TUTORIAL_SONG_RECIPES,
  ...TUTORIAL_SESSION_RECIPES,
];

export const TUTORIAL_LESSONS: TutorialLesson<TutorialStyleId>[] = STYLE_RECIPES.map(
  (recipe) => buildLesson(recipe, "medio") as TutorialLesson<TutorialStyleId>
);

export function getLessonRecipe(id: TutorialLessonId): LessonRecipe {
  return (
    ALL_TUTORIAL_RECIPES.find((recipe) => recipe.id === id) ?? STYLE_RECIPES[0]
  );
}

export function getLesson(
  id: TutorialLessonId,
  difficulty: TutorialDifficulty = "medio"
): TutorialLesson {
  return buildLesson(getLessonRecipe(id), difficulty);
}

export function getSongForStyle(styleId: TutorialStyleId): LessonRecipe | undefined {
  return TUTORIAL_CLASSIC_SONG_RECIPES.find((song) => song.styleId === styleId);
}

export function getSongsForStyle(styleId: TutorialStyleId): {
  classic?: LessonRecipe;
  modern?: LessonRecipe;
} {
  return {
    classic: TUTORIAL_CLASSIC_SONG_RECIPES.find((song) => song.styleId === styleId),
    modern: TUTORIAL_MODERN_SONG_RECIPES.find((song) => song.styleId === styleId),
  };
}

export function targetMatches(
  target: TutorialTarget,
  query: Partial<{
    play: boolean;
    track: SelectedTrack;
    step: number;
    knob: TutorialKnobId;
    shaper: TutorialShaperId;
    ui: TutorialUiTargetId;
  }>
): boolean {
  if (query.play && target.kind === "play") return true;
  if (query.track !== undefined && target.kind === "track" && target.track === query.track) {
    return true;
  }
  if (query.step !== undefined && target.kind === "step" && target.step === query.step) {
    return true;
  }
  if (query.knob !== undefined && target.kind === "knob" && target.knob === query.knob) {
    return true;
  }
  if (query.shaper !== undefined && target.kind === "shaper" && target.shaper === query.shaper) {
    return true;
  }
  if (query.ui !== undefined && target.kind === "ui" && target.ui === query.ui) {
    return true;
  }
  return false;
}
