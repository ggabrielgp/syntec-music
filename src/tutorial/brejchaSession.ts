import { trackIndex } from "../types/t8";
import { BREJCHA_BPM, BREJCHA_SCALE_LOCK, BREJCHA_SHUFFLE } from "../studio/brejchaFullTrack";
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
  type TutorialDifficulty,
  type TutorialStep,
} from "./lessons";

// ============================================================================
// BORIS BREJCHA — PURPLE NOISE · FULL TRACK (125 BPM · Fm / 4A · SIN SAMPLER)
// MIDI Fm: F1=29, C2=36, Db2=37, Eb2=39, F2=41, Ab2=44
// ============================================================================

const BREJCHA_BD_HITS: DrumHitSpec[] = [
  { track: "BD", step: 0, accent: true, velocity: 0.98 },
  { track: "BD", step: 4, velocity: 0.93 },
  { track: "BD", step: 8, accent: true, velocity: 0.98 },
  { track: "BD", step: 12, velocity: 0.93 },
];

const BREJCHA_CORE_PERC_HITS: DrumHitSpec[] = [
  { track: "CH", step: 0, velocity: 0.54 },
  { track: "CH", step: 2, velocity: 0.72 },
  { track: "CH", step: 4, velocity: 0.54 },
  { track: "CH", step: 6, velocity: 0.72 },
  { track: "CH", step: 8, velocity: 0.54 },
  { track: "CH", step: 10, velocity: 0.72 },
  { track: "CH", step: 12, velocity: 0.54 },
  { track: "CH", step: 14, accent: true, velocity: 0.76 },
  { track: "OH", step: 2, velocity: 0.68 },
  { track: "OH", step: 10, velocity: 0.72 },
  { track: "HC", step: 4, accent: true, velocity: 0.86 },
  { track: "HC", step: 12, accent: true, velocity: 0.88 },
  { track: "SD", step: 4, velocity: 0.62 },
  { track: "SD", step: 12, velocity: 0.66 },
];

const BREJCHA_TOM_HITS: DrumHitSpec[] = [
  { track: "TOM", step: 7, velocity: 0.78 },
  { track: "TOM", step: 14, accent: true, velocity: 0.84 },
];

const BREJCHA_ALL_PERC_HITS: DrumHitSpec[] = [
  ...BREJCHA_CORE_PERC_HITS,
  ...BREJCHA_TOM_HITS,
];

// Rolling 16th-note High-Tech Minimal bassline (Fm -> Db)
const BREJCHA_BASS_HITS: BassHitSpec[] = [
  { step: 1, note: 29, gate: 0.52 },
  { step: 2, note: 29, accent: true, gate: 0.60 },
  { step: 3, note: 41, accent: true, gate: 0.58 },
  { step: 5, note: 29, gate: 0.52 },
  { step: 6, note: 36, accent: true, gate: 0.60 },
  { step: 7, note: 44, gate: 0.56 },
  { step: 9, note: 37, gate: 0.52 },
  { step: 10, note: 37, accent: true, gate: 0.60 },
  { step: 11, note: 44, slide: true, gate: 0.92 },
  { step: 13, note: 37, gate: 0.52 },
  { step: 14, note: 41, accent: true, gate: 0.62 },
  { step: 15, note: 39, gate: 0.55 },
];

const BREJCHA_SYNTH_FX_GOALS: KnobGoal[] = [
  { knob: "cutoff", applyValue: 0.40, rangeMin: 0.30, rangeMax: 0.52 },
  { knob: "resonance", applyValue: 0.64, rangeMin: 0.52, rangeMax: 0.78 },
  { knob: "env_mod", applyValue: 0.72, rangeMin: 0.58, rangeMax: 0.86 },
  { knob: "delay", applyValue: 0.34, rangeMin: 0.22, rangeMax: 0.50 },
  { knob: "reverb", applyValue: 0.30, rangeMin: 0.18, rangeMax: 0.46 },
];

function buildBrejchaSteps(difficulty: TutorialDifficulty): TutorialStep[] {
  const stepLimit =
    difficulty === "facil"
      ? 6
      : difficulty === "medio"
        ? 8
        : difficulty === "alto"
          ? 10
          : 12;

  const allSteps: Omit<TutorialStep, "index" | "title">[] = [
    // 1. Bombo quirúrgico 909 a 125 BPM + Shuffle 12%
    {
      instruction:
        "Pulsa PLAY (▶), selecciona BASS DRUM (BD) y programa el bombo quirúrgico High-Tech Minimal en 1, 5, 9 y 13 a 125 BPM (con 12% de Shuffle para el groove característico de Boris Brejcha).",
      compactInstruction: "▶ PLAY + BD quirúrgico en 1, 5, 9 y 13 (125 BPM)",
      confirmLabel: "✓ Bombo High-Tech Minimal a 125 BPM activo",
      requireTracks: ["BD"],
      drumHits: BREJCHA_BD_HITS,
      targets: stepTargets(["BD"], drumSteps(BREJCHA_BD_HITS), [{ kind: "play" }]),
      apply: {
        play: true,
        selectTrack: "BD",
        shuffle: BREJCHA_SHUFFLE,
        drumHits: BREJCHA_BD_HITS,
      },
      isComplete: (ctx) =>
        ctx.playing && trackReady(ctx, ["BD"]) && drumsActive(ctx.pattern, BREJCHA_BD_HITS),
    },

    // 2. Percusión High-Tech Minimal (CH con swing + OH seco + HC/SD en 5 y 13 + TOM)
    {
      instruction:
        "Programa la percusión High-Tech Minimal: CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15), OPEN HIHAT seco en 3 y 11, y HAND CLAP + SNARE secos en 5 y 13 (+ TOM minimal en 8 y 15).",
      compactInstruction: "CH impares + OH en 3/11 + HC/SD secos en 5/13",
      confirmLabel: "✓ Percusión High-Tech Minimal lista",
      requireTracks: ["CH", "OH", "HC", "SD"],
      drumHits: BREJCHA_CORE_PERC_HITS,
      targets: stepTargets(["CH", "OH", "HC", "SD"], drumSteps(BREJCHA_CORE_PERC_HITS)),
      apply: {
        selectTrack: "CH",
        shuffle: BREJCHA_SHUFFLE,
        drumHits: BREJCHA_ALL_PERC_HITS,
      },
      isComplete: (ctx) => drumsActive(ctx.pattern, BREJCHA_CORE_PERC_HITS),
    },

    // 3. LIVE DJ — HARMONIC SCALE LOCK en F Minor (Camelot 4A · SIN SAMPLER)
    {
      instruction:
        "Abre LIVE DJ (sin usar el Sampler) y activa HARMONIC SCALE LOCK en F · Minor (Camelot 4A): así todo el bajo rolling 303, los plucks y las transiciones quedarán afinados en la tonalidad oscura de Purple Noise.",
      compactInstruction: "LIVE DJ → SCALE LOCK: F Minor (4A) · sin Sampler",
      confirmLabel: "✓ Escala bloqueada en F Minor (Camelot 4A)",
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
              "Pulsa LIVE DJ en la barra superior para abrir el escenario DJ y bloquear la escala armónica en F Minor (no usaremos el Sampler).",
            compactInstruction: "Pulsa LIVE DJ arriba",
          };
        }
        if (!ctx.scaleLock?.enabled) {
          return {
            ui: "scale_lock_toggle",
            badge: { label: "Activa SCALE LOCK", direction: "action" },
            instruction:
              "Pulsa SCALE LOCK en la barra armónica para cuantizar el 303 y las transiciones a F Minor.",
            compactInstruction: "Activa SCALE LOCK",
          };
        }
        if (ctx.scaleLock.root !== BREJCHA_SCALE_LOCK.root) {
          return {
            ui: "scale_lock_root",
            badge: { label: "Elige F", direction: "action" },
            instruction: "En ROOT selecciona F para fijar la tónica de Purple Noise.",
            compactInstruction: "ROOT → Elige F",
          };
        }
        return {
          ui: "scale_lock_scale",
          badge: { label: "Elige Minor", direction: "action" },
          instruction: "En SCALE selecciona Minor para completar F Minor (Camelot 4A).",
          compactInstruction: "SCALE → Elige Minor",
        };
      },
      apply: {
        openDjStage: true,
        scaleLock: { ...BREJCHA_SCALE_LOCK },
      },
      isComplete: (ctx) =>
        Boolean(
          ctx.scaleLock?.enabled &&
            ctx.scaleLock.root === BREJCHA_SCALE_LOCK.root &&
            ctx.scaleLock.scale === BREJCHA_SCALE_LOCK.scale
        ),
    },

    // 4. Bajo Rolling 303 en Fm -> Db con saltos de octava
    {
      instruction:
        "Elige BASS y programa la línea Rolling 303 de Purple Noise en Fm → Db (pasos 2–4, 6–8, 10–12 y 14–16 con saltos F1 → F2, acentos y slide Ab2).",
      compactInstruction: "BASS Rolling 303 en Fm → Db (saltos de octava)",
      confirmLabel: "✓ Bajo Rolling 303 High-Tech Minimal activo",
      requireTracks: ["BASS"],
      bassHits: BREJCHA_BASS_HITS,
      targets: stepTargets(["BASS"], bassSteps(BREJCHA_BASS_HITS)),
      apply: {
        selectTrack: "BASS",
        bassHits: BREJCHA_BASS_HITS,
      },
      isComplete: (ctx) => bassActive(ctx.pattern, BREJCHA_BASS_HITS),
    },

    // 5. Moldear timbre 303 + espacio minimal (Delay 16d + Reverb oscura)
    {
      instruction:
        "Moldea el filtro High-Tech Minimal y el espacio estéreo: CUTOFF ~40%, RESO ~64%, ENV MOD ~72%, DELAY ~34% (16d) y REVERB ~30%.",
      compactInstruction: "CUTOFF 40% · RESO 64% · ENV 72% · DLY 34% · REV 30%",
      confirmLabel: "✓ Timbre 303 quirúrgico y espacio minimal",
      knobGoals: BREJCHA_SYNTH_FX_GOALS,
      targets: BREJCHA_SYNTH_FX_GOALS.map((g) => ({ kind: "knob", knob: g.knob })),
      apply: {
        selectTrack: "BASS",
        bass: {
          cutoff: 0.40,
          resonance: 0.64,
          env_mod: 0.72,
          decay: 0.38,
          accent_amount: 0.88,
        },
        fx: {
          delay_level: 0.34,
          delay_feedback: 0.48,
          delay_sync: true,
          delay_division: 5,
          reverb_level: 0.30,
          reverb_decay: 0.64,
        },
      },
      isComplete: (ctx) => knobMoved(ctx, BREJCHA_SYNTH_FX_GOALS),
    },

    // 6. Sound Shapers High-Tech Minimal (909 + Hand Clap + SAW + Delay Sync + Sidechain)
    {
      instruction:
        "En Sound Shapers: confirma BD TR-909 + Od.On, HC en HAND CLAP, BASS SAW + Od.On, activa DELAY SYNC (16d) y sube Sidechain (SC) hacia ~72% para que el bajo respire limpio con el bombo.",
      compactInstruction: "Shapers: 909 + Od.On · HC CLAP · SAW · DLY SYNC · SC ~72%",
      confirmLabel: "✓ Motor High-Tech Minimal + Sidechain al 72%",
      openDrawerTab: "shapers",
      shaperTargets: [
        "bd_model_909",
        "bd_od",
        "hc_clap",
        "bass_wave_saw",
        "bass_od",
        "delay_sync",
        "sidechain",
      ],
      shaperGoals: {
        sidechain: 0.72,
      },
      shaperHint: {
        instruction:
          "En Sound Shapers: BD TR-909 + Od.On, HC HAND CLAP, BASS SAW + Od.On, DELAY SYNC y Sidechain ~72%.",
        compactInstruction: "909 + Od.On · HC CLAP · SAW · SYNC · SC 72%",
      },
      targets: [
        { kind: "shaper", shaper: "bd_model_909" },
        { kind: "shaper", shaper: "bd_od" },
        { kind: "shaper", shaper: "hc_clap" },
        { kind: "shaper", shaper: "bass_wave_saw" },
        { kind: "shaper", shaper: "bass_od" },
        { kind: "shaper", shaper: "delay_sync" },
        { kind: "shaper", shaper: "sidechain" },
      ],
      apply: {
        drums: {
          BD: {
            model: "tr909",
            overdrive_on: true,
            overdrive_send: 0.34,
            tune: 0.44,
            decay: 0.54,
            attack: 0.82,
            level: 0.98,
          },
          HC: {
            model: "tr909",
            hc_mode: "hand_clap",
            tune: 0.56,
            decay: 0.28,
            color: 0.60,
            level: 0.82,
          },
        },
        bass: {
          waveform: "saw",
          overdrive_on: true,
          overdrive_send: 0.44,
        },
        fx: {
          overdrive_drive: 0.42,
          delay_sync: true,
          delay_division: 5,
          sidechain_depth: 0.72,
        },
      },
      isComplete: (ctx) =>
        ctx.pattern.kit.voices[trackIndex("BD")].model === "tr909" &&
        ctx.pattern.kit.voices[trackIndex("BD")].overdrive_on &&
        ctx.pattern.kit.voices[trackIndex("HC")].hc_mode === "hand_clap" &&
        ctx.pattern.bass.waveform === "saw" &&
        ctx.pattern.bass.overdrive_on &&
        ctx.pattern.fx.delay_sync &&
        ctx.pattern.fx.sidechain_depth >= 0.55,
    },

    // 7. STUDIO — Armar estructura progresiva por compases (1–4, 5–8, 9–12, 13–16)
    {
      instruction:
        "Abre STUDIO, activa SONG y separa el arranque del tema por compases: Intro Minimal (1–4, sin SD/HC/303), Groove Build (5–8, entra percusión sin 303), Drop 1 Rolling (9–12, entra el bajo) y Drop 1B Pluck (13–16, clímax). Así cada bloque suma capas en su compás exacto.",
      compactInstruction: "STUDIO → SONG: Intro (1–4) · Groove (5–8) · Drop 1 (9–12) · Drop 1B (13–16)",
      confirmLabel: "✓ Estructura progresiva 16B de Purple Noise lista",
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
              "Pulsa STUDIO en la barra superior para abrir el Playlist multi-capa y separar sonidos por compás.",
            compactInstruction: "Pulsa STUDIO arriba",
          };
        }
        if (!ctx.songMode) {
          return {
            ui: "studio_song_mode",
            badge: { label: "Activa SONG", direction: "action" },
            instruction:
              "Pulsa SONG para que el motor siga la línea de tiempo multi-capa por compases.",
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
              "1/4 · Haz clic en el compás 1 de T-8 PATTERNS para colocar Intro Minimal (1–4).",
            compactInstruction: "1/4 · Clic compás 1 (Intro)",
          };
        }
        if (!hasBar(4)) {
          return {
            ui: "studio_pattern_bar_4",
            badge: { label: "2/4 · Clic compás 5", direction: "action" },
            instruction:
              "2/4 · Haz clic en el compás 5 para colocar Groove Build (5–8).",
            compactInstruction: "2/4 · Clic compás 5 (Groove)",
          };
        }
        if (!hasBar(8)) {
          return {
            ui: "studio_pattern_bar_8",
            badge: { label: "3/4 · Clic compás 9", direction: "action" },
            instruction:
              "3/4 · Haz clic en el compás 9 para colocar Drop 1 Rolling (9–12).",
            compactInstruction: "3/4 · Clic compás 9 (Drop 1)",
          };
        }
        if (!hasBar(12)) {
          return {
            ui: "studio_pattern_bar_12",
            badge: { label: "4/4 · Clic compás 13", direction: "action" },
            instruction:
              "4/4 · Haz clic en el compás 13 para colocar Drop 1B Pluck (13–16).",
            compactInstruction: "4/4 · Clic compás 13 (Drop 1B)",
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "setup_brejcha_arrangement",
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

    // 8. Layer 1 (compases 5–16) — Sub-Bass Pulse Fm separado (Solo Drums + FLT -60%)
    {
      instruction:
        "Separa el primer sonido en Layer 1 (Sub-Bass Pulse Fm, compases 5–16): graba Solo Drums en Layer 1 y baja su filtro FLT hacia -60% para dejar únicamente el pulso subgrave debajo del bombo, sin ensuciar los agudos.",
      compactInstruction: "Layer 1 (5–16): ● REC Solo Drums + ▼ FLT -60% (Sub Pulse Fm)",
      confirmLabel: "✓ Layer 1 (Sub-Bass Pulse Fm · 5–16) separado",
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
            instruction: "Pulsa STUDIO para grabar y filtrar Layer 1 (Sub-Bass Pulse Fm).",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        if (ctx.songCaptureRecording) {
          return {
            ui: "studio_stop_save",
            badge: { label: "■ PARAR Y GUARDAR", direction: "action" },
            instruction: "Pulsa ■ PARAR Y GUARDAR cuando quieras cerrar la toma de Layer 1.",
            compactInstruction: "Pulsa ■ PARAR Y GUARDAR",
          };
        }
        const hasLayer1Clip = Boolean(
          ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 0)
        );
        if (!hasLayer1Clip) {
          return {
            ui: "studio_rec_drums_l1",
            badge: { label: "Graba Layer 1 (Drums)", direction: "action" },
            instruction:
              "Con Solo Drums preconfigurado en Layer 1, pulsa ● REC CAPA para aislar la base rítmica en su propia capa.",
            compactInstruction: "Solo Drums → ● REC CAPA (Layer 1)",
          };
        }
        const flt = ctx.songArrangement?.tracks[0]?.filter ?? 0;
        if (flt > -0.25) {
          return {
            ui: "studio_layer1_flt",
            badge: { label: "▼ Baja FLT a -60%", direction: "down" },
            instruction: `Baja el slider FLT de Layer 1 hacia -60% (actual ${Math.round(flt * 100)}%) para aislar solo el Sub-Bass Pulse Fm.`,
            compactInstruction: `Layer 1: ▼ Baja FLT a -60% (${Math.round(flt * 100)}%)`,
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "record_brejcha_sub_layer",
      },
      isComplete: (ctx) =>
        Boolean(
          ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 0) &&
            (ctx.songArrangement?.tracks[0]?.filter ?? 0) <= -0.25
        ),
    },

    // 9. Layer 2 (compases 9–16) — Bajo Rolling 303 separado
    {
      instruction:
        "Separa el segundo sonido en Layer 2 (Rolling 303 Acid, compases 9–16): graba Solo 303 para que el bajo entre en el compás 9 sobre su propia pista independiente (lista para estirarse con Warp y mezclarse aparte).",
      compactInstruction: "Layer 2 (9–16): ● REC Solo 303 (capa Rolling independiente)",
      confirmLabel: "✓ Layer 2 (Rolling 303 · 9–16) separado",
      targets: [
        { kind: "ui", ui: "studio_rec_303_l2" },
        { kind: "ui", ui: "studio_stop_save" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction: "Pulsa STUDIO para grabar Layer 2 (Rolling 303 Acid).",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        if (ctx.songCaptureRecording) {
          return {
            ui: "studio_stop_save",
            badge: { label: "■ PARAR Y GUARDAR", direction: "action" },
            instruction: "Pulsa ■ PARAR Y GUARDAR para guardar tu toma de Layer 2.",
            compactInstruction: "Pulsa ■ PARAR Y GUARDAR",
          };
        }
        const hasLayer2Clip = Boolean(
          ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 1)
        );
        if (!hasLayer2Clip) {
          return {
            ui: "studio_rec_303_l2",
            badge: { label: "Graba Layer 2 (303)", direction: "action" },
            instruction:
              "Con Solo 303 preconfigurado en Layer 2 (compás 9), pulsa ● REC CAPA para aislar el bajo rolling 303 en su capa.",
            compactInstruction: "Solo 303 → ● REC CAPA (Layer 2)",
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "record_brejcha_303_layer",
      },
      isComplete: (ctx) =>
        Boolean(ctx.songArrangement?.audio_clips.some((clip) => clip.track_index === 1)),
    },

    // 10. ★ Make Unique (compases 13–16) + Capas separadas Layer 3 (Pluck Arp) & Layer 4 (Mask Pad)
    {
      instruction:
        "Selecciona el bloque Drop 1B (compases 13–16) y pulsa ★ Make Unique para clonarlo a un patrón independiente del banco T-8 (abriendo el filtro y sumando doble bombo final). Al aplicar, también separamos Layer 3 (Pluck Arp Fm en compases 13–16) y Layer 4 (Joker Mask Pad en compases 1–4).",
      compactInstruction: "Drop 1B (13–16) → ★ Make Unique + Layer 3 Pluck (13–16) + Layer 4 Pad (1–4)",
      confirmLabel: "✓ Variación única + Layers 3 y 4 separados por compás",
      targets: [
        { kind: "ui", ui: "studio_pattern_bar_0" },
        { kind: "ui", ui: "studio_make_unique" },
      ],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction: "Pulsa STUDIO para clonar Drop 1B con ★ Make Unique.",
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
            "Pulsa ★ Make Unique en el inspector de Drop 1B (compases 13–16) para crear su variación independiente.",
          compactInstruction: "Pulsa ★ Make Unique",
        };
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "make_unique_brejcha_layers",
      },
      isComplete: (ctx) => {
        const clips = ctx.songArrangement?.pattern_clips ?? [];
        if (new Set(clips.map((c) => c.pattern_index)).size >= 2) return true;
        return clips.length === 1 && clips[0].label.toLowerCase().includes("var");
      },
    },

    // 11. Regiones WYSIWYG en DROPS & DJ FX (Filter ↑ + Kill Bass + Scene B → ⚡ DROP) + ↔ ESTIRAR (Warp)
    {
      instruction:
        "Programa en DROPS & DJ FX la subida quirúrgica High-Tech Minimal: Filter ↑ (5–8), Kill Bass + Scene A→B Morph (7–8), Beat Repeat (8.75) y ⚡ DROP (compás 9). Luego activa ↔ ESTIRAR (BPM) en Layer 2 para doblar el groove con Time-Stretch.",
      compactInstruction: "FX apilados (Filter ↑ + Kill Bass + Scene B → ⚡DROP 9) + ↔ ESTIRAR Layer 2",
      confirmLabel: "✓ Automatización DJ FX + Warp en Layer 2 listos",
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
            instruction: "Pulsa STUDIO para añadir las regiones DJ FX y el ⚡ DROP.",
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
              "1/4 · Pulsa Filter ↑ en DROPS & DJ FX para crear el barrido de subida antes del drop.",
            compactInstruction: "1/4 · Pulsa Filter ↑ (DROPS & DJ FX)",
          };
        }
        if (!hasKill) {
          return {
            ui: "studio_fx_kill_bass",
            badge: { label: "2/4 · Pulsa Kill Bass", direction: "action" },
            instruction:
              "2/4 · Pulsa Kill Bass para cortar graves en compases 7–8 antes de soltar el Drop 1.",
            compactInstruction: "2/4 · Pulsa Kill Bass (DROPS & DJ FX)",
          };
        }
        if (!hasDrop) {
          return {
            ui: "studio_fx_drop",
            badge: { label: "3/4 · Pulsa ⚡ DROP", direction: "action" },
            instruction:
              "3/4 · Pulsa ⚡ DROP para liberar todos los filtros y soltar las capas en el compás 9.",
            compactInstruction: "3/4 · Pulsa ⚡ DROP (DROPS & DJ FX)",
          };
        }
        if (audioClips.length > 0 && !hasStretched) {
          return {
            ui: "studio_edge_stretch",
            badge: { label: "4/4 · Activa ↔ ESTIRAR", direction: "action" },
            instruction:
              "4/4 · Pulsa ↔ ESTIRAR (BPM) y estira el borde derecho de Layer 2 para activar Time-Stretch.",
            compactInstruction: "4/4 · Activa ↔ ESTIRAR (BPM) en Layer 2",
          };
        }
        return null;
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        studioAction: "apply_brejcha_fx_regions",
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

    // 12. Audición multi-capa (compás 7 → DROP en 9) y EXPORTAR TRACK WAV
    {
      instruction:
        "Escucha tu mezcla por capas desde el compás 7 con PLAY STUDIO (usa M/S en Layer 1–4 para comprobar cada sonido por separado; también puedes pulsar 🎭 BREJCHA FULL (64B) arriba para cargar las 6 capas completas en 64 compases) y pulsa EXPORTAR TRACK WAV para renderizar el tema.",
      compactInstruction: "Compás 7 + PLAY STUDIO (prueba M/S por layer) + EXPORTAR TRACK WAV",
      confirmLabel: "✓ ¡Purple Noise · Boris Brejcha (125 BPM · Fm) completado!",
      holdSeconds: 6,
      holdInstruction:
        "¡Escucha cómo cada capa entra en su compás exacto (Pad 1–4, Sub 5–16, 303 en 9, Pluck Arp en 13) con el ⚡ DROP en el compás 9!",
      holdCompactInstruction: "Escuchando el ⚡ DROP High-Tech Minimal...",
      holdNextCue: "¡Track Boris Brejcha completado!",
      targets: [{ kind: "ui", ui: "studio_export" }],
      resolveUiFocus: (ctx) => {
        if (!ctx.songStudioOpen) {
          return {
            ui: "open_studio",
            badge: { label: "Pulsa STUDIO", direction: "action" },
            instruction:
              "Pulsa STUDIO para escuchar tus capas separadas y exportar tu track de Boris Brejcha en WAV.",
            compactInstruction: "Pulsa STUDIO",
          };
        }
        return {
          ui: "studio_export",
          badge: { label: "Exporta Track WAV", direction: "action" },
          instruction:
            "Pulsa Exportar Track WAV para renderizar tu tema High-Tech Minimal multi-capa + DJ FX a WAV.",
          compactInstruction: "Pulsa Exportar Track WAV",
        };
      },
      apply: {
        openSongStudio: true,
        enableSongMode: true,
        play: true,
        studioAction: "preview_brejcha_drop",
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

export const BREJCHA_SESSION_RECIPE: LessonRecipe = {
  id: "session-boris-brejcha-purple-noise",
  kind: "session",
  styleId: "minimal-techno",
  name: "Purple Noise · Full Track",
  artist: "Boris Brejcha (T-8 + DJ + STUDIO)",
  bpm: BREJCHA_BPM,
  sessionBadge: "T-8 + DJ + STUDIO · 6 Layers (Sin Sampler)",
  blurb:
    "Track High-Tech Minimal completo a 125 BPM en Fm (4A) sin Sampler: 909 con 12% shuffle, bajo rolling 303, Scale Lock + Scene B, capas separadas por compás (Sub, 303, Pluck Arp, Pad, FX) y Drop.",
  presetTagline:
    "Sesión Full Track · Boris Brejcha — Purple Noise (125 BPM · Fm / 4A) — High-Tech Minimal multi-capa con T-8 + LIVE DJ + STUDIO sin Sampler",
  canvasVoice: {
    drums: {
      BD: { model: "tr909", level: 0.98, tune: 0.44, decay: 0.54, attack: 0.82 },
      SD: { model: "tr909", level: 0.68, tune: 0.60, decay: 0.26, snappy: 0.78 },
      HC: {
        model: "tr909",
        hc_mode: "hand_clap",
        level: 0.82,
        tune: 0.56,
        decay: 0.28,
        color: 0.60,
      },
      TOM: { model: "tr808", tom_mode: "tom1", level: 0.76, tune: 0.48, decay: 0.36 },
      CH: { model: "tr909", level: 0.68, tune: 0.62, decay: 0.18 },
      OH: { model: "tr909", level: 0.70, tune: 0.58, decay: 0.34 },
    },
    bass: {
      waveform: "saw",
      level: 0.86,
      accent_amount: 0.88,
      delay_send: 0.40,
      reverb_send: 0.28,
      overdrive_send: 0.44,
    },
    fx: {
      delay_sync: true,
      delay_division: 5,
      delay_feedback: 0.48,
      reverb_decay: 0.64,
    },
  },
  customSteps: buildBrejchaSteps,
  bd: {
    hits: BREJCHA_BD_HITS,
    instruction:
      "Pulsa PLAY (▶), selecciona BD y activa el bombo 909 en 1, 5, 9 y 13 a 125 BPM.",
    compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
    confirmLabel: "✓ Bombo 909 a 125 BPM",
  },
  backbeat: {
    tracks: ["HC", "SD"],
    hits: BREJCHA_CORE_PERC_HITS.filter((h) => h.track === "HC" || h.track === "SD"),
    instruction: "Activa HC y SD secos en los pasos 5 y 13.",
    compactInstruction: "HC y SD secos en 5 y 13",
    confirmLabel: "✓ Backbeat minimal listo",
  },
  hats: {
    tracks: ["CH", "OH"],
    hits: BREJCHA_CORE_PERC_HITS.filter((h) => h.track === "CH" || h.track === "OH"),
    instruction: "Activa CH en impares (1–15) y OH seco en 3 y 11.",
    compactInstruction: "CH impares + OH en 3 y 11",
    confirmLabel: "✓ Hats High-Tech activos",
  },
  bass: {
    hits: BREJCHA_BASS_HITS,
    instruction: "Programa el bajo Rolling 303 en Fm → Db con saltos de octava y slide Ab2.",
    compactInstruction: "BASS Rolling 303 en Fm → Db",
    confirmLabel: "✓ Bajo Rolling 303 listo",
  },
  medioSynth: {
    knobGoals: BREJCHA_SYNTH_FX_GOALS.slice(0, 3),
    bass: { cutoff: 0.40, resonance: 0.64, env_mod: 0.72, decay: 0.38, accent_amount: 0.88 },
    instruction: "Ajusta CUTOFF ~40%, RESO ~64% y ENV MOD ~72%.",
    compactInstruction: "CUTOFF 40% · RESO 64% · ENV 72%",
    knobHint: {
      instruction: "Ajusta CUTOFF ~40%, RESO ~64% y ENV MOD ~72%.",
      compactInstruction: "CUTOFF 40% · RESO 64% · ENV 72%",
    },
    confirmLabel: "✓ Filtro 303 High-Tech moldeado",
  },
  medioFx: {
    knobGoals: BREJCHA_SYNTH_FX_GOALS.slice(3),
    fx: {
      delay_level: 0.34,
      delay_feedback: 0.48,
      delay_sync: true,
      delay_division: 5,
      reverb_level: 0.30,
      reverb_decay: 0.64,
    },
    instruction: "Sube DELAY ~34% (16d) y REVERB ~30% para dar profundidad minimal.",
    compactInstruction: "DELAY 34% · REVERB 30%",
    knobHint: {
      instruction: "Sube DELAY ~34% y REVERB ~30%.",
      compactInstruction: "DELAY 34% · REVERB 30%",
    },
    confirmLabel: "✓ Espacio High-Tech listo",
  },
  altoKit: {
    selectTrack: "BD",
    knobGoals: [
      { knob: "bd_tune", applyValue: 0.44, rangeMin: 0.34, rangeMax: 0.54 },
      { knob: "bd_decay", applyValue: 0.54, rangeMin: 0.42, rangeMax: 0.66 },
    ],
    drums: { BD: { tune: 0.44, decay: 0.54 } },
    instruction: "Ajusta BD TUNE ~44% y BD DECAY ~54% para el bombo quirúrgico.",
    compactInstruction: "BD TUNE 44% · BD DECAY 54%",
    knobHint: {
      instruction: "Ajusta BD TUNE y BD DECAY.",
      compactInstruction: "BD TUNE · BD DECAY",
    },
    confirmLabel: "✓ Bombo quirúrgico esculpido",
  },
  altoVariants: {
    tracks: ["TOM"],
    drumHits: BREJCHA_TOM_HITS,
    instruction: "Añade TOM tribal minimal en los pasos 8 y 15.",
    compactInstruction: "TOM en 8 y 15",
    confirmLabel: "✓ Relleno de TOM minimal listo",
  },
  expertoVoices: {
    shaperTargets: ["bd_model_909", "bd_od", "hc_clap", "bass_wave_saw", "bass_od"],
    drums: {
      BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.34 },
      HC: { model: "tr909", hc_mode: "hand_clap", tune: 0.56, decay: 0.28, color: 0.60 },
    },
    bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.44 },
    instruction: "Activa BD TR-909 + Od.On, HC HAND CLAP y BASS SAW + Od.On.",
    compactInstruction: "909 + Od.On · HC CLAP · SAW",
    confirmLabel: "✓ Voces High-Tech Minimal listas",
    check: (pattern) =>
      pattern.kit.voices[trackIndex("BD")].model === "tr909" &&
      pattern.kit.voices[trackIndex("BD")].overdrive_on &&
      pattern.kit.voices[trackIndex("HC")].hc_mode === "hand_clap" &&
      pattern.bass.waveform === "saw" &&
      pattern.bass.overdrive_on,
  },
  expertoStudio: {
    shaperTargets: ["delay_sync", "sidechain"],
    fx: { overdrive_drive: 0.42, delay_sync: true, delay_division: 5, sidechain_depth: 0.72 },
    instruction: "Activa DELAY SYNC (16d) y sube Sidechain (SC) hacia ~72%.",
    compactInstruction: "DELAY SYNC 16d · Sidechain SC ~72%",
    confirmLabel: "✓ Sidechain y Delay sincronizado listos",
    check: (pattern) => pattern.fx.delay_sync && pattern.fx.sidechain_depth >= 0.55,
  },
};
