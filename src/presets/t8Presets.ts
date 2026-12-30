import {
  BassParams,
  BassStep,
  createEmptyPattern,
  DrumStep,
  DrumTrack,
  DrumVoiceParams,
  FxParams,
  Pattern,
  SubStepMode,
  trackIndex,
} from "../types/t8";
import {
  buildPatternFromRecipe,
  LessonRecipe,
  TUTORIAL_CLASSIC_SONG_RECIPES,
  TUTORIAL_MODERN_SONG_RECIPES,
  TUTORIAL_SESSION_RECIPES,
  TUTORIAL_STYLE_RECIPES,
  TutorialSongEra,
} from "../tutorial/lessons";
import { buildBrejchaPatterns } from "../studio/brejchaFullTrack";
import { buildGirlbossPatterns } from "../studio/girlbossFullTrack";

export type FullTrackPresetLoader = "girlboss" | "brejcha";

export interface T8Preset {
  id: string;
  name: string;
  style: string;
  bpm: number;
  blurb: string;
  pattern: Pattern;
  category?: "style" | "song" | "session";
  era?: TutorialSongEra;
  artist?: string;
  sessionBadge?: string;
  fullTrackLoader?: FullTrackPresetLoader;
  workspaces?: {
    t8?: boolean;
    dj?: "none" | "girlboss" | "brejcha";
    studio?: "none" | "full_track";
  };
}

type DrumHit = {
  step: number;
  velocity?: number;
  accent?: boolean;
  probability?: number;
  sub_step?: SubStepMode;
};

type BassHit = {
  step: number;
  note: number;
  accent?: boolean;
  slide?: boolean;
  gate?: number;
};

function drumStep(hit: DrumHit): DrumStep {
  return {
    active: true,
    velocity: hit.velocity ?? 0.85,
    accent: hit.accent ?? false,
    probability: hit.probability ?? 100,
    sub_step: hit.sub_step ?? "off",
    sub_step_probability: 100,
  };
}

function bassStep(hit: BassHit): BassStep {
  const slide = hit.slide ?? false;
  return {
    active: true,
    note: hit.note,
    accent: hit.accent ?? false,
    slide,
    probability: 100,
    gate: hit.gate ?? (slide ? 0.95 : 0.55),
    tie: false,
  };
}

function applyDrums(pattern: Pattern, track: DrumTrack, hits: DrumHit[]): void {
  const row = pattern.drum_steps[trackIndex(track)];
  for (const hit of hits) {
    if (hit.step >= 0 && hit.step < row.length) {
      row[hit.step] = drumStep(hit);
    }
  }
}

function applyBass(pattern: Pattern, hits: BassHit[]): void {
  for (const hit of hits) {
    if (hit.step >= 0 && hit.step < pattern.bass_steps.length) {
      pattern.bass_steps[hit.step] = bassStep(hit);
    }
  }
}

function patchVoice(pattern: Pattern, track: DrumTrack, patch: Partial<DrumVoiceParams>): void {
  const idx = trackIndex(track);
  pattern.kit.voices[idx] = { ...pattern.kit.voices[idx], ...patch };
}

function patchBass(pattern: Pattern, patch: Partial<BassParams>): void {
  pattern.bass = { ...pattern.bass, ...patch };
}

function patchFx(pattern: Pattern, patch: Partial<FxParams>): void {
  pattern.fx = { ...pattern.fx, ...patch };
}

function evenHats(steps: number, velocity = 0.62): DrumHit[] {
  return Array.from({ length: steps }, (_, step) => ({
    step,
    velocity: step % 2 === 0 ? velocity : velocity * 0.72,
  })).filter((hit) => hit.step % 2 === 0);
}

function buildPreset(
  meta: Omit<T8Preset, "pattern" | "bpm"> & { bpm: number },
  build: (pattern: Pattern) => void
): T8Preset {
  const pattern = createEmptyPattern(meta.name);
  pattern.bpm = meta.bpm;
  pattern.fill_pattern = 2;
  pattern.motion_enabled = true;
  build(pattern);
  return {
    category: "style",
    workspaces: { t8: true, dj: "none", studio: "none" },
    ...meta,
    pattern,
  };
}

function recipeToSongPreset(recipe: LessonRecipe, era: TutorialSongEra): T8Preset {
  const styleName =
    TUTORIAL_STYLE_RECIPES.find((style) => style.id === recipe.styleId)?.name ??
    recipe.styleId;
  return {
    id: recipe.id,
    name: recipe.name,
    style: styleName,
    artist: recipe.artist,
    category: "song",
    era,
    bpm: recipe.bpm,
    blurb: recipe.presetTagline ?? recipe.blurb,
    workspaces: { t8: true, dj: "none", studio: "none" },
    pattern: buildPatternFromRecipe(recipe, recipe.name),
  };
}

const HAND_CODED_STYLE_RECIPE_IDS = new Set<string>([
  "acid-techno",
  "classic-house",
  "electro",
  "minimal-techno",
  "jungle-breaks",
  "detroit-techno",
  "dub-techno",
]);

function recipeToStylePreset(recipe: LessonRecipe): T8Preset {
  return {
    id: recipe.id,
    name: recipe.name,
    style: recipe.name.toUpperCase(),
    category: "style",
    bpm: recipe.bpm,
    blurb: recipe.presetTagline ?? recipe.blurb,
    workspaces: { t8: true, dj: "none", studio: "none" },
    pattern: buildPatternFromRecipe(recipe, recipe.name),
  };
}

const RECIPE_STYLE_PRESETS: T8Preset[] = TUTORIAL_STYLE_RECIPES.filter(
  (recipe) => !HAND_CODED_STYLE_RECIPE_IDS.has(recipe.id)
).map(recipeToStylePreset);

function recipeToSessionPreset(recipe: LessonRecipe): T8Preset {
  const styleName =
    TUTORIAL_STYLE_RECIPES.find((style) => style.id === recipe.styleId)?.name ??
    recipe.styleId;

  if (recipe.id === "session-sara-landry-girlboss") {
    const drop1 = buildGirlbossPatterns()[3];
    return {
      id: recipe.id,
      name: recipe.name,
      style: styleName,
      artist: recipe.artist,
      category: "session",
      sessionBadge: recipe.sessionBadge,
      fullTrackLoader: "girlboss",
      workspaces: { t8: true, dj: "girlboss", studio: "none" },
      bpm: drop1.bpm,
      blurb: recipe.presetTagline ?? recipe.blurb,
      pattern: { ...drop1, name: "GIRLBOSS · Drop 1" },
    };
  }

  if (recipe.id === "session-boris-brejcha-purple-noise") {
    const drop1 = buildBrejchaPatterns()[3];
    return {
      id: recipe.id,
      name: recipe.name,
      style: styleName,
      artist: recipe.artist,
      category: "session",
      sessionBadge: recipe.sessionBadge,
      fullTrackLoader: "brejcha",
      workspaces: { t8: true, dj: "brejcha", studio: "none" },
      bpm: drop1.bpm,
      blurb: recipe.presetTagline ?? recipe.blurb,
      pattern: { ...drop1, name: "Purple Noise · Drop 1" },
    };
  }

  return {
    id: recipe.id,
    name: recipe.name,
    style: styleName,
    artist: recipe.artist,
    category: "session",
    sessionBadge: recipe.sessionBadge,
    workspaces: { t8: true, dj: "none", studio: "none" },
    bpm: recipe.bpm,
    blurb: recipe.presetTagline ?? recipe.blurb,
    pattern: buildPatternFromRecipe(recipe, recipe.name),
  };
}

const SESSION_PRESETS: T8Preset[] = TUTORIAL_SESSION_RECIPES.map(recipeToSessionPreset);

export const T8_PRESETS: T8Preset[] = [
  buildPreset(
    {
      id: "acid-techno",
      name: "Acid Techno",
      style: "Acid Techno",
      bpm: 138,
      blurb: "Driving 909 kit, resonant 303, tight sidechain",
    },
    (p) => {
      p.shuffle = 0.04;
      p.last_step = 16;
      p.bass_last_step = 16;
      patchVoice(p, "BD", { model: "tr909", level: 0.94, tune: 0.4, decay: 0.48, attack: 0.72, gain: 1.08 });
      patchVoice(p, "SD", { model: "tr909", level: 0.78, snappy: 0.74, decay: 0.4 });
      patchVoice(p, "HC", { model: "tr909", hc_mode: "hand_clap", level: 0.7 });
      patchVoice(p, "CH", { model: "tr909", level: 0.58, decay: 0.18 });
      patchVoice(p, "OH", { model: "tr909", level: 0.62, decay: 0.52, delay_send: 0.22 });
      patchBass(p, {
        waveform: "saw",
        cutoff: 0.34,
        resonance: 0.78,
        env_mod: 0.82,
        decay: 0.38,
        accent_amount: 0.78,
        overdrive: 0.34,
        delay_send: 0.28,
        reverb_send: 0.12,
        level: 0.8,
      });
      patchFx(p, {
        overdrive_drive: 0.28,
        delay_level: 0.26,
        delay_time_steps: 3,
        delay_feedback: 0.34,
        reverb_level: 0.18,
        reverb_decay: 0.42,
        sidechain_depth: 0.58,
        sidechain_release: 0.28,
        master_volume: 0.84,
      });
      applyDrums(p, "BD", [0, 4, 8, 12].map((step) => ({ step, accent: step === 0 || step === 8 })));
      applyDrums(p, "SD", [
        { step: 4, accent: true },
        { step: 12, accent: true },
        { step: 15, velocity: 0.48, probability: 70 },
      ]);
      applyDrums(p, "HC", [{ step: 4 }, { step: 12 }]);
      applyDrums(p, "CH", evenHats(16, 0.7));
      applyDrums(p, "OH", [
        { step: 2, velocity: 0.7 },
        { step: 6, velocity: 0.66 },
        { step: 10, velocity: 0.72 },
        { step: 14, velocity: 0.78, accent: true },
      ]);
      applyBass(p, [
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
      ]);
    }
  ),
  buildPreset(
    {
      id: "classic-house",
      name: "Classic House",
      style: "Deep / Classic House",
      bpm: 122,
      blurb: "Four-on-floor, swung hats, warm disco bass",
    },
    (p) => {
      p.shuffle = 0.16;
      p.last_step = 16;
      p.bass_last_step = 16;
      patchVoice(p, "BD", { model: "tr909", level: 0.92, tune: 0.38, decay: 0.58, attack: 0.5 });
      patchVoice(p, "SD", { model: "tr808", level: 0.7, snappy: 0.55, decay: 0.42 });
      patchVoice(p, "HC", { model: "tr909", hc_mode: "hand_clap", level: 0.76, reverb_send: 0.28 });
      patchVoice(p, "CH", { model: "tr909", level: 0.54, decay: 0.2 });
      patchVoice(p, "OH", { model: "tr909", level: 0.66, decay: 0.62, reverb_send: 0.3 });
      patchBass(p, {
        waveform: "square",
        cutoff: 0.4,
        resonance: 0.38,
        env_mod: 0.42,
        decay: 0.58,
        accent_amount: 0.48,
        overdrive: 0.12,
        delay_send: 0.16,
        reverb_send: 0.2,
        level: 0.76,
      });
      patchFx(p, {
        overdrive_drive: 0.1,
        delay_level: 0.22,
        delay_time_steps: 3,
        delay_feedback: 0.3,
        reverb_level: 0.28,
        reverb_decay: 0.58,
        sidechain_depth: 0.5,
        sidechain_release: 0.4,
        master_volume: 0.86,
      });
      applyDrums(p, "BD", [0, 4, 8, 12].map((step) => ({ step, accent: step % 8 === 0 })));
      applyDrums(p, "HC", [
        { step: 4, accent: true },
        { step: 12, accent: true },
      ]);
      applyDrums(p, "SD", [
        { step: 4, velocity: 0.55 },
        { step: 12, velocity: 0.55 },
      ]);
      applyDrums(p, "CH", evenHats(16, 0.58));
      applyDrums(p, "OH", [
        { step: 2, velocity: 0.74 },
        { step: 6, velocity: 0.7 },
        { step: 10, velocity: 0.74 },
        { step: 14, velocity: 0.8, accent: true },
      ]);
      applyBass(p, [
        { step: 0, note: 36, accent: true, gate: 0.7 },
        { step: 3, note: 36, gate: 0.45 },
        { step: 4, note: 43, slide: true, gate: 0.8 },
        { step: 6, note: 41, accent: true },
        { step: 8, note: 36, accent: true, gate: 0.7 },
        { step: 10, note: 39 },
        { step: 12, note: 43, slide: true },
        { step: 14, note: 34, accent: true },
        { step: 15, note: 36 },
      ]);
    }
  ),
  buildPreset(
    {
      id: "electro",
      name: "Electro",
      style: "Electro",
      bpm: 128,
      blurb: "Broken 808 kicks, square bass, clap stacks",
    },
    (p) => {
      p.shuffle = 0.02;
      p.last_step = 32;
      p.bass_last_step = 32;
      patchVoice(p, "BD", { model: "tr808", level: 0.95, tune: 0.34, decay: 0.8, attack: 0.42, gain: 1.1 });
      patchVoice(p, "SD", { model: "tr808", level: 0.74, snappy: 0.62, decay: 0.36 });
      patchVoice(p, "HC", { model: "tr808", hc_mode: "hand_clap", level: 0.8, reverb_send: 0.22 });
      patchVoice(p, "TOM", { model: "tr808", tom_mode: "tom2", level: 0.7, decay: 0.55 });
      patchVoice(p, "CH", { model: "tr808", level: 0.56, decay: 0.16 });
      patchVoice(p, "OH", { model: "tr808", level: 0.6, decay: 0.48 });
      patchBass(p, {
        waveform: "square",
        cutoff: 0.44,
        resonance: 0.52,
        env_mod: 0.5,
        decay: 0.4,
        accent_amount: 0.6,
        overdrive: 0.22,
        delay_send: 0.2,
        level: 0.78,
      });
      patchFx(p, {
        overdrive_drive: 0.16,
        delay_level: 0.24,
        delay_time_steps: 4,
        delay_feedback: 0.32,
        reverb_level: 0.2,
        sidechain_depth: 0.36,
        master_volume: 0.84,
      });
      applyDrums(
        p,
        "BD",
        [0, 6, 10, 16, 22, 26, 29].map((step) => ({ step, accent: step === 0 || step === 16 }))
      );
      applyDrums(p, "SD", [4, 12, 20, 28].map((step) => ({ step, accent: true })));
      applyDrums(p, "HC", [4, 12, 20, 28].map((step) => ({ step })));
      applyDrums(
        p,
        "CH",
        Array.from({ length: 16 }, (_, i) => i * 2).map((step) => ({
          step,
          velocity: 0.64,
          sub_step: step === 14 || step === 30 ? "double" : "off",
        }))
      );
      applyDrums(p, "TOM", [
        { step: 14, velocity: 0.7 },
        { step: 30, velocity: 0.78, accent: true },
      ]);
      applyDrums(p, "OH", [
        { step: 7, velocity: 0.68 },
        { step: 23, velocity: 0.7 },
      ]);
      applyBass(p, [
        { step: 0, note: 33, accent: true },
        { step: 3, note: 33 },
        { step: 6, note: 36, accent: true, slide: true },
        { step: 8, note: 40 },
        { step: 10, note: 33 },
        { step: 14, note: 45, accent: true },
        { step: 16, note: 33, accent: true },
        { step: 19, note: 36, slide: true },
        { step: 22, note: 38, accent: true },
        { step: 24, note: 40 },
        { step: 28, note: 43, accent: true, slide: true },
        { step: 30, note: 45, accent: true },
      ]);
    }
  ),
  buildPreset(
    {
      id: "minimal-techno",
      name: "Minimal Techno",
      style: "Minimal Techno",
      bpm: 126,
      blurb: "Sparse groove, dry hats, restrained 303 stabs",
    },
    (p) => {
      p.shuffle = 0.06;
      p.last_step = 16;
      p.bass_last_step = 16;
      patchVoice(p, "BD", { model: "tr909", level: 0.9, tune: 0.36, decay: 0.42, attack: 0.64 });
      patchVoice(p, "SD", { model: "tr909", level: 0.58, snappy: 0.48, decay: 0.28, reverb_send: 0.08 });
      patchVoice(p, "HC", { model: "tr909", hc_mode: "hand_clap", level: 0.5 });
      patchVoice(p, "CH", { model: "tr909", level: 0.5, decay: 0.14, pan: -0.18 });
      patchVoice(p, "OH", { model: "tr909", level: 0.46, decay: 0.36, pan: 0.2 });
      patchVoice(p, "TOM", { model: "tr909", level: 0.48, tom_mode: "tom1", delay_send: 0.3 });
      patchBass(p, {
        waveform: "saw",
        cutoff: 0.28,
        resonance: 0.58,
        env_mod: 0.55,
        decay: 0.28,
        accent_amount: 0.52,
        overdrive: 0.14,
        delay_send: 0.34,
        reverb_send: 0.1,
        level: 0.7,
      });
      patchFx(p, {
        overdrive_drive: 0.08,
        delay_level: 0.32,
        delay_time_steps: 3,
        delay_feedback: 0.42,
        reverb_level: 0.14,
        reverb_decay: 0.36,
        sidechain_depth: 0.46,
        sidechain_release: 0.26,
        master_volume: 0.85,
      });
      applyDrums(p, "BD", [0, 4, 8, 12].map((step) => ({ step, velocity: 0.9 })));
      applyDrums(p, "SD", [{ step: 12, velocity: 0.62 }]);
      applyDrums(p, "HC", [{ step: 4, velocity: 0.58, probability: 80 }]);
      applyDrums(p, "CH", [
        { step: 2, velocity: 0.5 },
        { step: 6, velocity: 0.46 },
        { step: 10, velocity: 0.52 },
        { step: 14, velocity: 0.48 },
      ]);
      applyDrums(p, "OH", [{ step: 14, velocity: 0.55 }]);
      applyDrums(p, "TOM", [{ step: 15, velocity: 0.5, probability: 65 }]);
      applyBass(p, [
        { step: 0, note: 36, accent: true, gate: 0.4 },
        { step: 3, note: 36, gate: 0.35 },
        { step: 6, note: 39, slide: true, gate: 0.7 },
        { step: 8, note: 36, accent: true, gate: 0.4 },
        { step: 11, note: 43, gate: 0.38 },
        { step: 14, note: 34, accent: true, slide: true },
      ]);
    }
  ),
  buildPreset(
    {
      id: "jungle-breakbeat",
      name: "Jungle Breaks",
      style: "Breakbeat / Jungle",
      bpm: 168,
      blurb: "Fast chopped breaks, rolling bass, open hats",
    },
    (p) => {
      p.shuffle = 0.1;
      p.last_step = 32;
      p.bass_last_step = 16;
      patchVoice(p, "BD", { model: "tr909", level: 0.9, tune: 0.44, decay: 0.36, attack: 0.7 });
      patchVoice(p, "SD", { model: "tr909", level: 0.82, snappy: 0.8, decay: 0.34 });
      patchVoice(p, "HC", { model: "tr909", hc_mode: "hand_clap", level: 0.62 });
      patchVoice(p, "CH", { model: "tr606", level: 0.52, decay: 0.14 });
      patchVoice(p, "OH", { model: "tr606", level: 0.58, decay: 0.4 });
      patchVoice(p, "TOM", { model: "tr808", tom_mode: "tom2", level: 0.66 });
      patchBass(p, {
        waveform: "saw",
        cutoff: 0.32,
        resonance: 0.48,
        env_mod: 0.6,
        decay: 0.5,
        accent_amount: 0.58,
        overdrive: 0.2,
        delay_send: 0.18,
        reverb_send: 0.16,
        level: 0.8,
      });
      patchFx(p, {
        overdrive_drive: 0.2,
        delay_level: 0.2,
        delay_time_steps: 2,
        delay_feedback: 0.28,
        reverb_level: 0.22,
        sidechain_depth: 0.4,
        sidechain_release: 0.22,
        master_volume: 0.83,
      });
      applyDrums(p, "BD", [
        { step: 0, accent: true },
        { step: 6 },
        { step: 10 },
        { step: 16, accent: true },
        { step: 18 },
        { step: 22 },
        { step: 26 },
      ]);
      applyDrums(p, "SD", [
        { step: 4, accent: true },
        { step: 12, accent: true },
        { step: 15, velocity: 0.5, sub_step: "flam" },
        { step: 20, accent: true },
        { step: 23, velocity: 0.55 },
        { step: 28, accent: true },
        { step: 31, velocity: 0.48, sub_step: "double" },
      ]);
      applyDrums(p, "CH", evenHats(32, 0.55));
      applyDrums(p, "OH", [
        { step: 2, velocity: 0.66 },
        { step: 14, velocity: 0.7 },
        { step: 18, velocity: 0.64 },
        { step: 30, velocity: 0.72 },
      ]);
      applyDrums(p, "TOM", [
        { step: 13, velocity: 0.6 },
        { step: 29, velocity: 0.68 },
      ]);
      applyBass(p, [
        { step: 0, note: 29, accent: true, gate: 0.7 },
        { step: 2, note: 29, slide: true },
        { step: 4, note: 32 },
        { step: 6, note: 29, accent: true },
        { step: 8, note: 36, slide: true },
        { step: 10, note: 32 },
        { step: 12, note: 29, accent: true },
        { step: 14, note: 27, slide: true },
        { step: 15, note: 29 },
      ]);
    }
  ),
  buildPreset(
    {
      id: "melodic-techno",
      name: "Melodic Techno",
      style: "Melodic Techno",
      bpm: 124,
      blurb: "Wide hats, longer 303 phrases, hall reverb",
    },
    (p) => {
      p.shuffle = 0.05;
      p.last_step = 16;
      p.bass_last_step = 16;
      patchVoice(p, "BD", { model: "tr909", level: 0.9, tune: 0.37, decay: 0.52, attack: 0.55 });
      patchVoice(p, "SD", { model: "tr909", level: 0.68, snappy: 0.58, reverb_send: 0.26 });
      patchVoice(p, "HC", { model: "tr909", hc_mode: "hand_clap", level: 0.64, reverb_send: 0.34 });
      patchVoice(p, "CH", { model: "tr909", level: 0.5, decay: 0.2, reverb_send: 0.22 });
      patchVoice(p, "OH", { model: "tr909", level: 0.6, decay: 0.66, reverb_send: 0.4, delay_send: 0.24 });
      patchBass(p, {
        waveform: "saw",
        cutoff: 0.38,
        resonance: 0.5,
        env_mod: 0.64,
        decay: 0.62,
        accent_amount: 0.55,
        overdrive: 0.16,
        delay_send: 0.3,
        reverb_send: 0.32,
        level: 0.76,
      });
      patchFx(p, {
        overdrive_drive: 0.12,
        delay_level: 0.34,
        delay_time_steps: 4,
        delay_feedback: 0.4,
        reverb_level: 0.4,
        reverb_decay: 0.72,
        sidechain_depth: 0.52,
        sidechain_release: 0.42,
        master_volume: 0.84,
      });
      applyDrums(p, "BD", [0, 4, 8, 12].map((step) => ({ step, accent: step === 0 })));
      applyDrums(p, "HC", [
        { step: 4, accent: true },
        { step: 12, accent: true },
      ]);
      applyDrums(p, "SD", [{ step: 12, velocity: 0.5, probability: 75 }]);
      applyDrums(p, "CH", evenHats(16, 0.56));
      applyDrums(p, "OH", [
        { step: 6, velocity: 0.7 },
        { step: 14, velocity: 0.76, accent: true },
      ]);
      applyBass(p, [
        { step: 0, note: 33, accent: true, gate: 0.8 },
        { step: 2, note: 36, slide: true, gate: 0.9 },
        { step: 4, note: 40, accent: true },
        { step: 6, note: 43, slide: true },
        { step: 8, note: 40 },
        { step: 10, note: 36, accent: true, slide: true },
        { step: 12, note: 33, gate: 0.75 },
        { step: 14, note: 31, accent: true },
        { step: 15, note: 33, slide: true },
      ]);
    }
  ),
  buildPreset(
    {
      id: "detroit-techno",
      name: "Detroit Techno",
      style: "Detroit Techno",
      bpm: 130,
      blurb: "Machine funk, tom answers, bright 909 hats",
    },
    (p) => {
      p.shuffle = 0.12;
      p.last_step = 16;
      p.bass_last_step = 16;
      patchVoice(p, "BD", { model: "tr909", level: 0.93, tune: 0.42, decay: 0.46, attack: 0.68 });
      patchVoice(p, "SD", { model: "tr909", level: 0.76, snappy: 0.7 });
      patchVoice(p, "HC", { model: "tr909", hc_mode: "hand_clap", level: 0.68 });
      patchVoice(p, "TOM", { model: "tr909", tom_mode: "tom2", level: 0.7, color: 0.5 });
      patchVoice(p, "CH", { model: "tr909", level: 0.6, decay: 0.18 });
      patchVoice(p, "OH", { model: "tr909", level: 0.64, decay: 0.5, delay_send: 0.26 });
      patchBass(p, {
        waveform: "square",
        cutoff: 0.46,
        resonance: 0.44,
        env_mod: 0.58,
        decay: 0.36,
        accent_amount: 0.62,
        overdrive: 0.2,
        delay_send: 0.22,
        level: 0.77,
      });
      patchFx(p, {
        overdrive_drive: 0.18,
        delay_level: 0.28,
        delay_time_steps: 3,
        delay_feedback: 0.36,
        reverb_level: 0.2,
        sidechain_depth: 0.44,
        master_volume: 0.85,
      });
      applyDrums(p, "BD", [0, 4, 8, 12].map((step) => ({ step, accent: step === 0 || step === 8 })));
      applyDrums(p, "SD", [
        { step: 4, accent: true },
        { step: 12, accent: true },
      ]);
      applyDrums(p, "HC", [{ step: 7, velocity: 0.6 }, { step: 15, velocity: 0.66 }]);
      applyDrums(p, "TOM", [
        { step: 3, velocity: 0.62 },
        { step: 10, velocity: 0.7, accent: true },
        { step: 14, velocity: 0.58 },
      ]);
      applyDrums(p, "CH", evenHats(16, 0.66));
      applyDrums(p, "OH", [
        { step: 2, velocity: 0.7 },
        { step: 10, velocity: 0.72 },
        { step: 14, velocity: 0.68 },
      ]);
      applyBass(p, [
        { step: 0, note: 34, accent: true },
        { step: 2, note: 34 },
        { step: 3, note: 41, slide: true },
        { step: 5, note: 37, accent: true },
        { step: 7, note: 34 },
        { step: 8, note: 34, accent: true },
        { step: 10, note: 46, slide: true },
        { step: 11, note: 41, accent: true },
        { step: 13, note: 37 },
        { step: 14, note: 32, accent: true, slide: true },
        { step: 15, note: 34 },
      ]);
    }
  ),
  buildPreset(
    {
      id: "dub-techno",
      name: "Dub Techno",
      style: "Dub Techno",
      bpm: 118,
      blurb: "Deep chords-as-bass, long delay, foggy reverb",
    },
    (p) => {
      p.shuffle = 0.08;
      p.last_step = 16;
      p.bass_last_step = 16;
      patchVoice(p, "BD", { model: "tr808", level: 0.9, tune: 0.32, decay: 0.7, attack: 0.4 });
      patchVoice(p, "SD", { model: "tr808", level: 0.6, snappy: 0.42, reverb_send: 0.3 });
      patchVoice(p, "HC", { model: "tr808", hc_mode: "hand_clap", level: 0.58, reverb_send: 0.36 });
      patchVoice(p, "CH", { model: "tr808", level: 0.48, decay: 0.22, reverb_send: 0.28 });
      patchVoice(p, "OH", { model: "tr808", level: 0.55, decay: 0.7, reverb_send: 0.42, delay_send: 0.3 });
      patchBass(p, {
        waveform: "saw",
        cutoff: 0.26,
        resonance: 0.46,
        env_mod: 0.36,
        decay: 0.78,
        accent_amount: 0.4,
        overdrive: 0.1,
        delay_send: 0.48,
        reverb_send: 0.4,
        level: 0.74,
      });
      patchFx(p, {
        overdrive_drive: 0.06,
        delay_level: 0.46,
        delay_time_steps: 3,
        delay_feedback: 0.58,
        reverb_level: 0.48,
        reverb_decay: 0.8,
        sidechain_depth: 0.62,
        sidechain_release: 0.5,
        master_volume: 0.82,
      });
      applyDrums(p, "BD", [0, 4, 8, 12].map((step) => ({ step, velocity: 0.88 })));
      applyDrums(p, "HC", [
        { step: 4, velocity: 0.62 },
        { step: 12, velocity: 0.66 },
      ]);
      applyDrums(p, "CH", [
        { step: 2, velocity: 0.46 },
        { step: 6, velocity: 0.44 },
        { step: 10, velocity: 0.48 },
        { step: 14, velocity: 0.5 },
      ]);
      applyDrums(p, "OH", [
        { step: 6, velocity: 0.58 },
        { step: 14, velocity: 0.64 },
      ]);
      applyBass(p, [
        { step: 0, note: 29, accent: true, gate: 0.92 },
        { step: 4, note: 32, slide: true, gate: 0.95 },
        { step: 6, note: 36, gate: 0.85 },
        { step: 8, note: 29, accent: true, gate: 0.92 },
        { step: 12, note: 27, slide: true, gate: 0.95 },
        { step: 14, note: 29, gate: 0.8 },
      ]);
    }
  ),
  ...RECIPE_STYLE_PRESETS,
  ...TUTORIAL_CLASSIC_SONG_RECIPES.map((recipe) => recipeToSongPreset(recipe, "classic")),
  ...TUTORIAL_MODERN_SONG_RECIPES.map((recipe) => recipeToSongPreset(recipe, "modern")),
  ...SESSION_PRESETS,
];

export function clonePresetPattern(preset: T8Preset): Pattern {
  return structuredClone(preset.pattern);
}
