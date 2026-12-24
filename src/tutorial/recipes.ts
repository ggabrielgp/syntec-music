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
// 9 ESTILOS PRINCIPALES (Fácil · Medio · Alto · Experto)
// ============================================================================

export const STYLE_RECIPES: readonly LessonRecipe[] = [
  // 1. ACID TECHNO
  {
    id: "acid-techno",
    kind: "style",
    styleId: "acid-techno",
    name: "Acid Techno",
    bpm: 138,
    blurb: "303 ácido y barrido de filtro",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true },
        { track: "BD", step: 4 },
        { track: "BD", step: 8, accent: true },
        { track: "BD", step: 12 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y activa los pasos 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo 4/4 activo",
    },
    backbeat: {
      tracks: ["SD", "HC"],
      hits: [
        { track: "SD", step: 4, accent: true },
        { track: "SD", step: 12, accent: true },
        { track: "HC", step: 4, accent: true },
        { track: "HC", step: 12, accent: true },
      ],
      instruction: "Selecciona SNARE DRUM y HAND CLAP, y activa los pasos 5 y 13.",
      compactInstruction: "SD y HC en 5 y 13",
      confirmLabel: "✓ Caja y clap en 5 y 13",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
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
      ],
      instruction: "Activa CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15) y OPEN HIHAT en 3, 7, 11 y 15.",
      compactInstruction: "CH impares + OH en 3, 7, 11, 15",
      confirmLabel: "✓ Hats en marcha",
    },
    bass: {
      hits: [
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
      ],
      instruction: "Elige BASS y activa los pasos ácidos 1, 3, 4, 6, 7, 8, 9, 11, 12, 14, 15 y 16.",
      compactInstruction: "BASS en línea ácida 303",
      confirmLabel: "✓ Bajo 303 activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.48, rangeMin: 0.44, rangeMax: 0.82 },
        { knob: "resonance", applyValue: 0.82, rangeMin: 0.65, rangeMax: 0.96 },
        { knob: "env_mod", applyValue: 0.85, rangeMin: 0.68, rangeMax: 0.96 },
      ],
      bass: { cutoff: 0.48, resonance: 0.82, env_mod: 0.85, decay: 0.56 },
      instruction: "Gira CUTOFF, RESO y ENV MOD del Bass 303 para abrir el squelch ácido.",
      compactInstruction: "Gira CUTOFF, RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o RESO del Bass 303 hasta escuchar el filtro chillar.",
        compactInstruction: "Gira CUTOFF o RESO (303)",
      },
      confirmLabel: "✓ Filtro ácido abierto",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.65 },
        { knob: "reverb", applyValue: 0.22, rangeMin: 0.12, rangeMax: 0.55 },
      ],
      fx: { delay_level: 0.34, reverb_level: 0.22 },
      instruction: "Sube DELAY y REVERB a la derecha para dar espacio al loop ácido.",
      compactInstruction: "Sube DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para abrir el espacio de club.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Espacio FX listo",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.34, rangeMin: 0.2, rangeMax: 0.4 },
        { knob: "bd_decay", applyValue: 0.68, rangeMin: 0.58, rangeMax: 0.88 },
      ],
      drums: { BD: { tune: 0.34, decay: 0.68 }, SD: { tune: 0.58, decay: 0.4 } },
      instruction: "Ajusta TUNE (grave) y DECAY (más cola) en BASS DRUM para pegada warehouse.",
      compactInstruction: "Ajusta BD TUNE y BD DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY de BASS DRUM en el panel frontal para dar cuerpo al bombo.",
        compactInstruction: "Gira TUNE o DECAY en BD",
      },
      confirmLabel: "✓ Pegada del kit moldeada",
    },
    altoVariants: {
      tracks: ["TOM", "BD"],
      drumHits: [
        { track: "TOM", step: 11, velocity: 0.72 },
        { track: "TOM", step: 15, accent: true, velocity: 0.82 },
        { track: "BD", step: 15, velocity: 0.62 },
      ],
      instruction: "Añade variantes percusivas: TOM en 12 y 16 y un doble bombo fantasma en 16.",
      compactInstruction: "Variante: TOM 12/16 + BD 16",
      confirmLabel: "✓ Variantes de panel listas",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_od"],
      drums: { BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.32 } },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.68, accent_amount: 0.88 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909 y activa BASS Od.On para saturar el 303.",
      compactInstruction: "Shapers: TR-909 + BASS Od.On",
      confirmLabel: "✓ Motor TR-909 + 303 saturado",
      check: (p) => p.kit.voices[trackIndex("BD")].model === "tr909" && p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "shaper_character"],
      drums: {
        BD: { attack: 0.74 },
        SD: { snappy: 0.78 },
      },
      fx: {
        overdrive_drive: 0.56,
        sidechain_depth: 0.48,
        sidechain_dg_bass: 0.58,
        delay_sync: true,
        delay_feedback: 0.44,
      },
      drumHits: [{ track: "SD", step: 14, velocity: 0.58, sub_step: "flam" }],
      instruction: "Ajusta Sidechain (SC), BD AtK o Od.dr en SOUND SHAPERS para el acabado de club.",
      compactInstruction: "Shapers: SC + AtK + Od.dr",
      confirmLabel: "✓ Mezcla Acid Techno de estudio",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.3) ||
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.12, 0.45) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },

  // 2. CLASSIC HOUSE
  {
    id: "classic-house",
    kind: "style",
    styleId: "classic-house",
    name: "Classic House",
    bpm: 122,
    blurb: "Pulso 4/4, clap y hats",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true },
        { track: "BD", step: 4 },
        { track: "BD", step: 8, accent: true },
        { track: "BD", step: 12 },
      ],
      instruction: "Pulsa PLAY (▶), selecciona BASS DRUM y marca el pulso house en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Pulso 4/4 activo",
    },
    backbeat: {
      tracks: ["HC"],
      hits: [
        { track: "HC", step: 4, accent: true },
        { track: "HC", step: 12, accent: true },
      ],
      instruction: "Elige HAND CLAP y coloca el clap clásico en los pasos 5 y 13.",
      compactInstruction: "HC en 5 y 13",
      confirmLabel: "✓ Clap clásico listo",
    },
    hats: {
      tracks: ["OH"],
      hits: [
        { track: "OH", step: 2, velocity: 0.72 },
        { track: "OH", step: 6, velocity: 0.7 },
        { track: "OH", step: 10, velocity: 0.74 },
        { track: "OH", step: 14, accent: true, velocity: 0.8 },
      ],
      instruction: "Selecciona OPEN HIHAT y abre el groove en contratiempos: 3, 7, 11 y 15.",
      compactInstruction: "OH en 3, 7, 11 y 15",
      confirmLabel: "✓ Contratiempo house activo",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 3, note: 36 },
        { step: 6, note: 39, slide: true },
        { step: 8, note: 36, accent: true },
        { step: 10, note: 43 },
        { step: 11, note: 41, slide: true },
        { step: 14, note: 36 },
      ],
      instruction: "Elige BASS y activa el groove house en los pasos 1, 4, 7, 9, 11, 12 y 15.",
      compactInstruction: "BASS en 1, 4, 7, 9, 11, 12, 15",
      confirmLabel: "✓ Bajo house en groove",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.34, rangeMin: 0.24, rangeMax: 0.56 },
        { knob: "decay", applyValue: 0.52, rangeMin: 0.4, rangeMax: 0.75 },
      ],
      bass: { cutoff: 0.34, resonance: 0.38, decay: 0.52, env_mod: 0.45 },
      instruction: "Ajusta CUTOFF y DECAY del Bass para un bajo cálido y redondo de club.",
      compactInstruction: "Ajusta CUTOFF y DECAY (BASS)",
      knobHint: {
        instruction: "Gira CUTOFF o DECAY en el Bass para redondear el tono.",
        compactInstruction: "Gira CUTOFF o DECAY",
      },
      confirmLabel: "✓ Bajo cálido configurado",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.3, rangeMin: 0.16, rangeMax: 0.56 },
        { knob: "delay", applyValue: 0.22, rangeMin: 0.1, rangeMax: 0.45 },
      ],
      fx: { reverb_level: 0.3, delay_level: 0.22 },
      instruction: "Sube REVERB y un toque de DELAY para dar ambiente de sala house.",
      compactInstruction: "Sube REVERB y DELAY",
      knobHint: {
        instruction: "Gira REVERB o DELAY para añadir ambiente.",
        compactInstruction: "Gira REVERB o DELAY",
      },
      confirmLabel: "✓ Ambiente house listo",
    },
    altoKit: {
      selectTrack: "OH",
      knobGoals: [
        { knob: "oh_decay", applyValue: 0.58, rangeMin: 0.45, rangeMax: 0.78 },
        { knob: "bd_decay", applyValue: 0.58, rangeMin: 0.48, rangeMax: 0.75 },
      ],
      drums: { OH: { decay: 0.58 }, BD: { tune: 0.46, decay: 0.58 } },
      instruction: "Esculpe el DECAY del OPEN HIHAT y del BASS DRUM para que respire el groove.",
      compactInstruction: "Ajusta OH DECAY y BD DECAY",
      knobHint: {
        instruction: "Gira DECAY de OPEN HIHAT o de BASS DRUM en el panel frontal.",
        compactInstruction: "Gira OH DECAY o BD DECAY",
      },
      confirmLabel: "✓ Kits house calibrados",
    },
    altoVariants: {
      tracks: ["CH", "SD"],
      drumHits: [
        { track: "CH", step: 0, velocity: 0.52 },
        { track: "CH", step: 4, velocity: 0.52 },
        { track: "CH", step: 8, velocity: 0.52 },
        { track: "CH", step: 12, velocity: 0.52 },
        { track: "SD", step: 15, velocity: 0.52 },
      ],
      instruction: "Añade CLOSED HIHAT en 1, 5, 9, 13 y una nota fantasma de SNARE en 16.",
      compactInstruction: "Variante: CH 1/5/9/13 + SD 16",
      confirmLabel: "✓ Swing percusivo añadido",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_square"],
      drums: { BD: { model: "tr909" }, HC: { hc_mode: "hand_clap" } },
      bass: { waveform: "square", level: 0.82 },
      instruction: "En SOUND SHAPERS selecciona 303 SQR para bajo house profundo y confirma BD: TR-909.",
      compactInstruction: "Shapers: 303 SQR + TR-909",
      confirmLabel: "✓ Timbre Chicago House activo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" && p.bass.waveform === "square",
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "delay_sync"],
      fx: {
        sidechain_depth: 0.44,
        sidechain_dg_bass: 0.62,
        delay_sync: true,
        delay_feedback: 0.34,
      },
      shuffle: 0.24,
      instruction: "Sube Sidechain (SC) para bombeo house y activa d.Syn en SOUND SHAPERS.",
      compactInstruction: "Shapers: SC bombeo + d.Syn",
      confirmLabel: "✓ Groove House de estudio listo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.28) ||
        p.fx.delay_sync !== base?.delaySync,
    },
  },

  // 3. ELECTRO
  {
    id: "electro",
    kind: "style",
    styleId: "electro",
    name: "Electro",
    bpm: 128,
    blurb: "Síncopa 808 y bajo robot",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true },
        { track: "BD", step: 6 },
        { track: "BD", step: 10 },
        { track: "BD", step: 14 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y marca la síncopa electro en 1, 7, 11 y 15.",
      compactInstruction: "▶ PLAY + BD en 1, 7, 11 y 15",
      confirmLabel: "✓ Bombo sincopado activo",
    },
    backbeat: {
      tracks: ["SD"],
      hits: [
        { track: "SD", step: 4, accent: true },
        { track: "SD", step: 12, accent: true },
      ],
      instruction: "Selecciona SNARE DRUM y dispara la caja seca en los pasos 5 y 13.",
      compactInstruction: "SD en 5 y 13",
      confirmLabel: "✓ Caja electro activa",
    },
    hats: {
      tracks: ["TOM"],
      hits: [
        { track: "TOM", step: 7, velocity: 0.72 },
        { track: "TOM", step: 15, accent: true, velocity: 0.8 },
      ],
      instruction: "Elige TOM y coloca golpes mecánicos al final de cada frase: pasos 8 y 16.",
      compactInstruction: "TOM en 8 y 16",
      confirmLabel: "✓ Toms electro listos",
    },
    bass: {
      hits: [
        { step: 0, note: 33, accent: true },
        { step: 3, note: 33 },
        { step: 6, note: 36, accent: true, slide: true },
        { step: 8, note: 40 },
        { step: 10, note: 33 },
        { step: 14, note: 45, accent: true },
      ],
      instruction: "Elige BASS y programa la línea robot en los pasos 1, 4, 7, 9, 11 y 15.",
      compactInstruction: "BASS en 1, 4, 7, 9, 11, 15",
      confirmLabel: "✓ Bajo electro activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.56, rangeMin: 0.42, rangeMax: 0.82 },
        { knob: "resonance", applyValue: 0.66, rangeMin: 0.5, rangeMax: 0.88 },
        { knob: "env_mod", applyValue: 0.72, rangeMin: 0.55, rangeMax: 0.9 },
      ],
      bass: { cutoff: 0.56, resonance: 0.66, env_mod: 0.72, decay: 0.34 },
      instruction: "Abre CUTOFF, RESO y ENV MOD para un bajo robot metálico y corto.",
      compactInstruction: "Abre CUTOFF, RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD para darle mordida electro al bajo.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Bajo robot perfilado",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.36, rangeMin: 0.2, rangeMax: 0.68 },
        { knob: "reverb", applyValue: 0.16, rangeMin: 0.08, rangeMax: 0.42 },
      ],
      fx: { delay_level: 0.36, reverb_level: 0.16 },
      instruction: "Sube DELAY para rebotes mecánicos y añade un toque mínimo de REVERB.",
      compactInstruction: "Sube DELAY y toque de REVERB",
      knobHint: {
        instruction: "Gira DELAY para dar rebote estéreo electro.",
        compactInstruction: "Gira DELAY",
      },
      confirmLabel: "✓ Rebote electro listo",
    },
    altoKit: {
      selectTrack: "TOM",
      knobGoals: [
        { knob: "tom_tune", applyValue: 0.66, rangeMin: 0.54, rangeMax: 0.86 },
        { knob: "sd_tune", applyValue: 0.62, rangeMin: 0.52, rangeMax: 0.82 },
      ],
      drums: { TOM: { tune: 0.66 }, SD: { tune: 0.62, decay: 0.32 } },
      instruction: "Sube TUNE en TOM y en SNARE DRUM para percusión sintética futurista.",
      compactInstruction: "Sube TOM TUNE y SD TUNE",
      knobHint: {
        instruction: "Gira TUNE del TOM o del SNARE en el panel frontal.",
        compactInstruction: "Gira TOM TUNE o SD TUNE",
      },
      confirmLabel: "✓ Percusión electro afinada",
    },
    altoVariants: {
      tracks: ["CH", "HC"],
      drumHits: [
        { track: "CH", step: 2, velocity: 0.62 },
        { track: "CH", step: 6, velocity: 0.62 },
        { track: "CH", step: 10, velocity: 0.62 },
        { track: "CH", step: 14, velocity: 0.68 },
        { track: "HC", step: 12, accent: true, velocity: 0.78 },
      ],
      instruction: "Agrega variantes: CLOSED HIHAT en 3, 7, 11, 15 y acento de HAND CLAP en 13.",
      compactInstruction: "Variante: CH 3/7/11/15 + HC 13",
      confirmLabel: "✓ Variantes electro activas",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "bass_wave_square", "hc_noise_tom"],
      drums: {
        BD: { model: "tr808", decay: 0.74 },
        HC: { hc_mode: "noise_tom" },
      },
      bass: { waveform: "square", overdrive_on: true, overdrive_send: 0.38 },
      instruction: "En SOUND SHAPERS cambia a BD: TR-808, 303 SQR y NOISE TOM para el sonido Detroit/Electro.",
      compactInstruction: "Shapers: TR-808 + 303 SQR + NOISE TOM",
      confirmLabel: "✓ Motores 808 + Noise Tom listos",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" &&
        p.bass.waveform === "square",
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "delay_sync"],
      drums: { SD: { snappy: 0.85 }, TOM: { color: 0.72 } },
      fx: { delay_sync: true, delay_feedback: 0.42, overdrive_drive: 0.36 },
      drumHits: [{ track: "TOM", step: 15, accent: true, velocity: 0.84, sub_step: "double" }],
      instruction: "Ajusta SD SnPy o TOM Colr y activa d.Syn en SOUND SHAPERS para el golpe robótico final.",
      compactInstruction: "Shapers: SnPy / Colr + d.Syn",
      confirmLabel: "✓ Producción Electro completa",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("SD")].snappy, base?.sdSnappy, 0.12) ||
        shaperDelta(p.kit.voices[trackIndex("TOM")].color, base?.tomColor, 0.12) ||
        p.fx.delay_sync !== base?.delaySync,
    },
  },

  // 4. JUNGLE / BREAKS
  {
    id: "jungle-breaks",
    kind: "style",
    styleId: "jungle-breaks",
    name: "Jungle / Breaks",
    bpm: 168,
    blurb: "Break rápido y hats ágiles",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true },
        { track: "BD", step: 6 },
        { track: "BD", step: 10 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y arma el break en los pasos 1, 7 y 11.",
      compactInstruction: "▶ PLAY + BD en 1, 7 y 11",
      confirmLabel: "✓ Bombo break activo",
    },
    backbeat: {
      tracks: ["SD"],
      hits: [
        { track: "SD", step: 4, accent: true },
        { track: "SD", step: 12, accent: true },
        { track: "SD", step: 14, velocity: 0.55 },
      ],
      instruction: "Elige SNARE DRUM y dispara la caja en 5, 13 y el golpe fantasma en 15.",
      compactInstruction: "SD en 5, 13 y fantasma en 15",
      confirmLabel: "✓ Break de caja listo",
    },
    hats: {
      tracks: ["CH"],
      hits: Array.from({ length: 16 }, (_, step) => ({
        track: "CH" as const,
        step,
        velocity: step % 2 === 0 ? 0.62 : 0.46,
      })),
      instruction: "Selecciona CLOSED HIHAT y llena los 16 pasos para la energía jungle continua.",
      compactInstruction: "CH en los 16 pasos",
      confirmLabel: "✓ Hats 16avos a toda marcha",
    },
    bass: {
      hits: [
        { step: 0, note: 29, accent: true },
        { step: 2, note: 29, slide: true },
        { step: 4, note: 32 },
        { step: 6, note: 29, accent: true },
        { step: 8, note: 36, slide: true },
        { step: 10, note: 32 },
        { step: 12, note: 29, accent: true },
        { step: 14, note: 27, slide: true },
        { step: 15, note: 29 },
      ],
      instruction: "Elige BASS y activa el sub-bajo rolling en 1, 3, 5, 7, 9, 11, 13, 15 y 16.",
      compactInstruction: "BASS rolling en pasos del break",
      confirmLabel: "✓ Sub-bajo jungle activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.24, rangeMin: 0.14, rangeMax: 0.42 },
        { knob: "decay", applyValue: 0.66, rangeMin: 0.5, rangeMax: 0.88 },
      ],
      bass: { cutoff: 0.24, resonance: 0.34, decay: 0.66, env_mod: 0.32 },
      instruction: "Cierra CUTOFF y alarga DECAY en el Bass para un sub-grave profundo tipo Reese.",
      compactInstruction: "Baja CUTOFF + sube DECAY",
      knobHint: {
        instruction: "Gira CUTOFF o DECAY para engordar el sub-bajo.",
        compactInstruction: "Gira CUTOFF o DECAY",
      },
      confirmLabel: "✓ Sub-bajo jungle moldeado",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.5 },
        { knob: "reverb", applyValue: 0.2, rangeMin: 0.1, rangeMax: 0.45 },
      ],
      fx: { delay_level: 0.24, reverb_level: 0.2 },
      instruction: "Añade un toque de DELAY y REVERB para profundidad sin perder pegada.",
      compactInstruction: "Toque de DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para dar profundidad al break.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Espacio break listo",
    },
    altoKit: {
      selectTrack: "SD",
      knobGoals: [
        { knob: "sd_tune", applyValue: 0.68, rangeMin: 0.56, rangeMax: 0.88 },
        { knob: "sd_decay", applyValue: 0.32, rangeMin: 0.18, rangeMax: 0.42 },
      ],
      drums: { SD: { tune: 0.68, decay: 0.32 }, CH: { decay: 0.16 } },
      instruction: "Sube SD TUNE y acorta SD DECAY en el panel para lograr el filo de Amen Break.",
      compactInstruction: "Sube SD TUNE + acorta SD DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY de SNARE DRUM para afinar la caja arriba.",
        compactInstruction: "Gira SD TUNE o SD DECAY",
      },
      confirmLabel: "✓ Caja break afilada",
    },
    altoVariants: {
      tracks: ["OH", "SD"],
      drumHits: [
        { track: "OH", step: 2, velocity: 0.56 },
        { track: "OH", step: 10, velocity: 0.62 },
        { track: "SD", step: 7, velocity: 0.52 },
        { track: "SD", step: 9, velocity: 0.58 },
      ],
      instruction: "Agrega acentos de break: OPEN HIHAT en 3 y 11 + fantasmas de SNARE en 8 y 10.",
      compactInstruction: "Variante: OH 3/11 + SD 8/10",
      confirmLabel: "✓ Síncopa jungle completada",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_606", "sd_od"],
      drums: {
        BD: { model: "tr606", decay: 0.46 },
        SD: { overdrive_on: true, overdrive_send: 0.44 },
      },
      bass: { waveform: "square", overdrive_on: true, overdrive_send: 0.34 },
      instruction: "En SOUND SHAPERS cambia a BD: TR-606 y activa SD Od.On para crujir el break.",
      compactInstruction: "Shapers: TR-606 + SD Od.On",
      confirmLabel: "✓ Break 606 crujiente activo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr606" &&
        p.kit.voices[trackIndex("SD")].overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["shaper_character"],
      drums: { SD: { snappy: 0.9 }, BD: { attack: 0.72 } },
      fx: { overdrive_drive: 0.48 },
      drumHits: [
        { track: "SD", step: 14, velocity: 0.64, sub_step: "double" },
        { track: "CH", step: 15, velocity: 0.66, sub_step: "flam" },
      ],
      instruction: "Sube SD SnPy o Od.dr en SOUND SHAPERS para añadir redobles (double/flam) al break.",
      compactInstruction: "Shapers: SD SnPy + Od.dr + rolls",
      confirmLabel: "✓ Jungle Break de estudio listo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("SD")].snappy, base?.sdSnappy, 0.12, 0.75) ||
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.12, 0.4),
    },
  },

  // 5. DUB TECHNO
  {
    id: "dub-techno",
    kind: "style",
    styleId: "dub-techno",
    name: "Dub Techno",
    bpm: 118,
    blurb: "Pulso hipnótico y eco profundo",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.92 },
        { track: "BD", step: 4, velocity: 0.84 },
        { track: "BD", step: 8, accent: true, velocity: 0.9 },
        { track: "BD", step: 12, velocity: 0.84 },
      ],
      instruction: "Pulsa PLAY (▶), selecciona BASS DRUM y marca un pulso hipnótico en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Pulso dub profundo",
    },
    backbeat: {
      tracks: ["SD", "HC"],
      hits: [
        { track: "SD", step: 4, velocity: 0.62 },
        { track: "SD", step: 12, velocity: 0.6 },
        { track: "HC", step: 4, velocity: 0.64 },
        { track: "HC", step: 12, velocity: 0.62 },
      ],
      instruction: "Coloca SNARE DRUM y HAND CLAP suaves en los pasos 5 y 13.",
      compactInstruction: "SD y HC en 5 y 13",
      confirmLabel: "✓ Backbeat dub listo",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 2, velocity: 0.48 },
        { track: "CH", step: 6, velocity: 0.5 },
        { track: "CH", step: 10, velocity: 0.46 },
        { track: "CH", step: 14, velocity: 0.52 },
        { track: "OH", step: 6, velocity: 0.42 },
        { track: "OH", step: 14, velocity: 0.44 },
      ],
      instruction: "Activa CLOSED HIHAT en 3, 7, 11, 15 y OPEN HIHAT sutil en 7 y 15.",
      compactInstruction: "CH en 3/7/11/15 + OH en 7/15",
      confirmLabel: "✓ Textura de hats dub",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 3, note: 36 },
        { step: 6, note: 39, slide: true },
        { step: 8, note: 36, accent: true },
        { step: 11, note: 43 },
        { step: 14, note: 36 },
      ],
      instruction: "Elige BASS y activa el patrón dub en los pasos 1, 4, 7, 9, 12 y 15.",
      compactInstruction: "BASS en 1, 4, 7, 9, 12, 15",
      confirmLabel: "✓ Bajo dub hipnótico",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.44 },
        { knob: "resonance", applyValue: 0.46, rangeMin: 0.34, rangeMax: 0.68 },
      ],
      bass: { cutoff: 0.28, resonance: 0.46, decay: 0.58, env_mod: 0.38 },
      instruction: "Baja CUTOFF y ajusta RESO para un bajo oscuro y sumergido.",
      compactInstruction: "Baja CUTOFF y ajusta RESO",
      knobHint: {
        instruction: "Gira CUTOFF o RESO para oscurecer el bajo dub.",
        compactInstruction: "Gira CUTOFF o RESO",
      },
      confirmLabel: "✓ Filtro dub sumergido",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.58, rangeMin: 0.4, rangeMax: 0.85 },
        { knob: "reverb", applyValue: 0.52, rangeMin: 0.34, rangeMax: 0.82 },
      ],
      fx: { delay_level: 0.58, reverb_level: 0.52, delay_feedback: 0.62, reverb_decay: 0.78 },
      instruction: "Abre fuerte DELAY y REVERB: el eco infinito es el corazón del Dub Techno.",
      compactInstruction: "Sube fuerte DELAY y REVERB",
      knobHint: {
        instruction: "Sube DELAY o REVERB para sumergir el patrón en eco.",
        compactInstruction: "Sube DELAY o REVERB",
      },
      confirmLabel: "✓ Eco dub profundo listo",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.28, rangeMin: 0.15, rangeMax: 0.36 },
        { knob: "bd_decay", applyValue: 0.72, rangeMin: 0.6, rangeMax: 0.9 },
      ],
      drums: { BD: { tune: 0.28, decay: 0.72 }, HC: { tune: 0.36 } },
      instruction: "Baja BD TUNE y alarga BD DECAY para un bombo sub-gravitacional.",
      compactInstruction: "Baja BD TUNE + sube BD DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY de BASS DRUM hacia graves profundos.",
        compactInstruction: "Gira BD TUNE o BD DECAY",
      },
      confirmLabel: "✓ Bombo dub profundo",
    },
    altoVariants: {
      tracks: ["TOM", "HC"],
      drumHits: [
        { track: "TOM", step: 3, velocity: 0.54 },
        { track: "TOM", step: 11, velocity: 0.58 },
        { track: "HC", step: 14, velocity: 0.48 },
      ],
      instruction: "Añade toques dub espaciales: TOM en 4 y 12 más un eco de HAND CLAP en 15.",
      compactInstruction: "Variante: TOM 4/12 + HC 15",
      confirmLabel: "✓ Percusión dub en eco",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "tom_low"],
      drums: {
        BD: { model: "tr808", decay: 0.76 },
        TOM: { tom_mode: "tom1", delay_send: 0.72, reverb_send: 0.65 },
        HC: { delay_send: 0.78, reverb_send: 0.68 },
      },
      bass: { waveform: "saw", delay_send: 0.62, reverb_send: 0.48 },
      instruction: "En SOUND SHAPERS selecciona BD: TR-808 y confirma tON1 (LOW) para graves dub cálidos.",
      compactInstruction: "Shapers: TR-808 + tON1 (LOW)",
      confirmLabel: "✓ Motor 808 Dub listo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" &&
        p.kit.voices[trackIndex("TOM")].tom_mode === "tom1",
    },
    expertoStudio: {
      shaperTargets: ["delay_sync", "sidechain"],
      fx: {
        delay_sync: true,
        delay_division: 8,
        delay_feedback: 0.68,
        delay_reverb_send: 0.55,
        sidechain_depth: 0.42,
        sidechain_dg_fx: 0.45,
      },
      shuffle: 0.16,
      instruction: "Activa d.Syn (corchea con puntillo) y sube Sidechain (SC) en SOUND SHAPERS.",
      compactInstruction: "Shapers: d.Syn + SC atmosférico",
      confirmLabel: "✓ Atmósfera Dub Techno lista",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.25) ||
        p.fx.delay_sync !== base?.delaySync,
    },
  },

  // 6. DETROIT TECHNO
  {
    id: "detroit-techno",
    kind: "style",
    styleId: "detroit-techno",
    name: "Detroit Techno",
    bpm: 130,
    blurb: "Groove 909, toms y 303 melódico",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true },
        { track: "BD", step: 4 },
        { track: "BD", step: 8, accent: true },
        { track: "BD", step: 12 },
      ],
      instruction: "Pulsa PLAY (▶), selecciona BASS DRUM y marca el 4/4 Detroit en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo 909 Detroit",
    },
    backbeat: {
      tracks: ["TOM"],
      hits: [
        { track: "TOM", step: 2, velocity: 0.7 },
        { track: "TOM", step: 6, velocity: 0.66 },
        { track: "TOM", step: 10, accent: true, velocity: 0.78 },
        { track: "TOM", step: 14, velocity: 0.72 },
      ],
      instruction: "Elige TOM y crea el pulso futurista en los pasos 3, 7, 11 y 15.",
      compactInstruction: "TOM en 3, 7, 11 y 15",
      confirmLabel: "✓ Toms Detroit activos",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        ...Array.from({ length: 16 }, (_, step) => ({
          track: "CH" as const,
          step,
          velocity: step % 2 === 0 ? 0.58 : 0.42,
        })),
        { track: "OH", step: 2, velocity: 0.62 },
        { track: "OH", step: 6, velocity: 0.6 },
        { track: "OH", step: 10, velocity: 0.64 },
        { track: "OH", step: 14, accent: true, velocity: 0.72 },
      ],
      instruction: "Activa CLOSED HIHAT en los 16 pasos y OPEN HIHAT en 3, 7, 11 y 15.",
      compactInstruction: "CH 16 pasos + OH en 3/7/11/15",
      confirmLabel: "✓ Hats 909 rodando",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 2, note: 39 },
        { step: 4, note: 43, accent: true },
        { step: 6, note: 46, slide: true },
        { step: 8, note: 43 },
        { step: 10, note: 39 },
        { step: 12, note: 36, accent: true },
        { step: 14, note: 34 },
        { step: 15, note: 36 },
      ],
      instruction: "Elige BASS y activa la secuencia melódica en 1, 3, 5, 7, 9, 11, 13, 15 y 16.",
      compactInstruction: "BASS melódico Detroit",
      confirmLabel: "✓ Secuencia melódica lista",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.54, rangeMin: 0.4, rangeMax: 0.78 },
        { knob: "resonance", applyValue: 0.58, rangeMin: 0.42, rangeMax: 0.8 },
        { knob: "env_mod", applyValue: 0.64, rangeMin: 0.46, rangeMax: 0.86 },
      ],
      bass: { cutoff: 0.54, resonance: 0.58, env_mod: 0.64, decay: 0.48 },
      instruction: "Ajusta CUTOFF, RESO y ENV MOD para un timbre melódico y brillante.",
      compactInstruction: "Abre CUTOFF, RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD para que cante la melodía 303.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Timbre Detroit abierto",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.6 },
        { knob: "reverb", applyValue: 0.36, rangeMin: 0.2, rangeMax: 0.64 },
      ],
      fx: { delay_level: 0.34, reverb_level: 0.36 },
      instruction: "Sube DELAY y REVERB para darle horizonte espacial a los toms y al sinte.",
      compactInstruction: "Sube DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para abrir el espacio futurista.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Horizonte espacial listo",
    },
    altoKit: {
      selectTrack: "TOM",
      knobGoals: [
        { knob: "tom_tune", applyValue: 0.62, rangeMin: 0.5, rangeMax: 0.82 },
        { knob: "oh_decay", applyValue: 0.46, rangeMin: 0.32, rangeMax: 0.65 },
      ],
      drums: { TOM: { tune: 0.62 }, OH: { decay: 0.46 } },
      instruction: "Ajusta TOM TUNE (más brillante) y OH DECAY en el panel para el filo 909.",
      compactInstruction: "Ajusta TOM TUNE y OH DECAY",
      knobHint: {
        instruction: "Gira TUNE del TOM o DECAY de OPEN HIHAT en el panel frontal.",
        compactInstruction: "Gira TOM TUNE o OH DECAY",
      },
      confirmLabel: "✓ Toms y hats afinados",
    },
    altoVariants: {
      tracks: ["HC", "SD"],
      drumHits: [
        { track: "HC", step: 4, velocity: 0.72 },
        { track: "HC", step: 12, accent: true, velocity: 0.78 },
        { track: "SD", step: 15, velocity: 0.58 },
      ],
      instruction: "Suma variantes de pegada: HAND CLAP en 5 y 13 + redoble de SNARE en 16.",
      compactInstruction: "Variante: HC 5/13 + SD 16",
      confirmLabel: "✓ Variantes Detroit listas",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "tom_mid"],
      drums: { BD: { model: "tr909" }, TOM: { tom_mode: "tom2" } },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.28 },
      instruction: "En SOUND SHAPERS cambia TOM a tON2 (MID) y confirma BD: TR-909 para golpe clásico.",
      compactInstruction: "Shapers: tON2 (MID) + TR-909",
      confirmLabel: "✓ Kit 909 + Mid Tom activo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" &&
        p.kit.voices[trackIndex("TOM")].tom_mode === "tom2",
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { BD: { attack: 0.68 }, TOM: { color: 0.64 } },
      fx: { sidechain_depth: 0.38, delay_sync: true, delay_feedback: 0.46 },
      instruction: "Sube BD AtK, TOM Colr o Sidechain (SC) en SOUND SHAPERS para el acabado final.",
      compactInstruction: "Shapers: AtK / Colr + SC",
      confirmLabel: "✓ Detroit Techno de estudio listo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12) ||
        shaperDelta(p.kit.voices[trackIndex("TOM")].color, base?.tomColor, 0.12) ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.25),
    },
  },

  // 7. MINIMAL TECHNO
  {
    id: "minimal-techno",
    kind: "style",
    styleId: "minimal-techno",
    name: "Minimal Techno",
    bpm: 126,
    blurb: "Precisión seca y bajo percusivo",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.9 },
        { track: "BD", step: 4, velocity: 0.86 },
        { track: "BD", step: 8, accent: true, velocity: 0.9 },
        { track: "BD", step: 12, velocity: 0.86 },
      ],
      instruction: "Pulsa PLAY (▶), selecciona BASS DRUM y marca un 4/4 seco en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo minimal seco",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.78 },
        { track: "HC", step: 12, accent: true, velocity: 0.76 },
        { track: "SD", step: 4, accent: true, velocity: 0.74 },
        { track: "SD", step: 12, accent: true, velocity: 0.72 },
      ],
      instruction: "Activa HAND CLAP y SNARE DRUM en los pasos 5 y 13 con precisión quirúrgica.",
      compactInstruction: "HC y SD en 5 y 13",
      confirmLabel: "✓ Backbeat quirúrgico",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 2, velocity: 0.58 },
        { track: "CH", step: 6, velocity: 0.56 },
        { track: "CH", step: 10, velocity: 0.58 },
        { track: "CH", step: 14, velocity: 0.6 },
        { track: "OH", step: 6, velocity: 0.5 },
        { track: "OH", step: 14, velocity: 0.52 },
      ],
      instruction: "Activa CLOSED HIHAT en 3, 7, 11, 15 y OPEN HIHAT solo en 7 y 15.",
      compactInstruction: "CH 3/7/11/15 + OH 7/15",
      confirmLabel: "✓ Hats minimalistas listos",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 3, note: 36 },
        { step: 6, note: 39 },
        { step: 8, note: 36, accent: true },
        { step: 11, note: 34 },
        { step: 14, note: 36 },
      ],
      instruction: "Elige BASS y coloca el bajo percusivo en 1, 4, 7, 9, 12 y 15.",
      compactInstruction: "BASS en 1, 4, 7, 9, 12, 15",
      confirmLabel: "✓ Bajo percusivo listo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "decay", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.36 },
        { knob: "cutoff", applyValue: 0.32, rangeMin: 0.2, rangeMax: 0.48 },
      ],
      bass: { cutoff: 0.32, resonance: 0.42, decay: 0.24, env_mod: 0.44 },
      instruction: "Acorta DECAY y baja CUTOFF en el Bass para notas secas y percusivas.",
      compactInstruction: "Acorta DECAY y baja CUTOFF",
      knobHint: {
        instruction: "Gira DECAY o CUTOFF para un bajo corto y preciso.",
        compactInstruction: "Gira DECAY o CUTOFF",
      },
      confirmLabel: "✓ Bajo minimal corto",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.18, rangeMin: 0.08, rangeMax: 0.36 },
        { knob: "reverb", applyValue: 0.14, rangeMin: 0.06, rangeMax: 0.32 },
      ],
      fx: { delay_level: 0.18, reverb_level: 0.14 },
      instruction: "Usa un toque sutil de DELAY y REVERB: en Minimal menos es más.",
      compactInstruction: "Toque mínimo de DELAY y REVERB",
      knobHint: {
        instruction: "Gira apenas DELAY o REVERB para mantener el mix seco.",
        compactInstruction: "Ajuste sutil de DELAY/REVERB",
      },
      confirmLabel: "✓ Mix seco minimal listo",
    },
    altoKit: {
      selectTrack: "CH",
      knobGoals: [
        { knob: "ch_decay", applyValue: 0.14, rangeMin: 0.05, rangeMax: 0.24 },
        { knob: "bd_decay", applyValue: 0.34, rangeMin: 0.2, rangeMax: 0.44 },
      ],
      drums: { CH: { decay: 0.14 }, BD: { decay: 0.34, tune: 0.48 } },
      instruction: "Acorta CH DECAY y BD DECAY en el panel para lograr el clic minimal ultra limpio.",
      compactInstruction: "Acorta CH DECAY y BD DECAY",
      knobHint: {
        instruction: "Baja DECAY de CLOSED HIHAT o BASS DRUM para máxima precisión.",
        compactInstruction: "Baja CH DECAY o BD DECAY",
      },
      confirmLabel: "✓ Transientes recortados",
    },
    altoVariants: {
      tracks: ["TOM", "CH"],
      drumHits: [
        { track: "TOM", step: 9, velocity: 0.56 },
        { track: "TOM", step: 15, velocity: 0.62 },
        { track: "CH", step: 11, velocity: 0.42 },
      ],
      instruction: "Agrega micro-variantes: golpes sutiles de TOM en 10 y 16 + CH en 12.",
      compactInstruction: "Variante: TOM 10/16 + CH 12",
      confirmLabel: "✓ Micro-groove minimal activo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_606", "hc_high_tom"],
      drums: { BD: { model: "tr606" }, HC: { hc_mode: "high_tom" } },
      bass: { waveform: "square", decay: 0.22 },
      instruction: "En SOUND SHAPERS selecciona BD: TR-606 y cambia HC a HIGH TOM para percusión clínica.",
      compactInstruction: "Shapers: TR-606 + HIGH TOM",
      confirmLabel: "✓ Kit minimal 606 configurado",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr606" &&
        p.kit.voices[trackIndex("HC")].hc_mode === "high_tom",
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { BD: { attack: 0.8 }, HC: { color: 0.68 } },
      fx: { sidechain_depth: 0.32, delay_sync: true, delay_feedback: 0.26 },
      drumHits: [{ track: "TOM", step: 15, velocity: 0.62, sub_step: "flam" }],
      instruction: "Ajusta BD AtK, HC Colr o Sidechain (SC) en SOUND SHAPERS para el acabado Berlin.",
      compactInstruction: "Shapers: AtK + HC Colr + SC",
      confirmLabel: "✓ Minimal Techno de estudio listo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12) ||
        shaperDelta(p.kit.voices[trackIndex("HC")].color, base?.hcColor, 0.12) ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.24),
    },
  },

  // 8. SYNTHWAVE / ITALO
  {
    id: "synthwave-italo",
    kind: "style",
    styleId: "synthwave-italo",
    name: "Synthwave / Italo",
    bpm: 112,
    blurb: "Ritmo 80s y bajo octavado",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true },
        { track: "BD", step: 4 },
        { track: "BD", step: 8, accent: true },
        { track: "BD", step: 12 },
      ],
      instruction: "Pulsa PLAY (▶), selecciona BASS DRUM y marca el pulso 80s en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Pulso 80s en marcha",
    },
    backbeat: {
      tracks: ["SD"],
      hits: [
        { track: "SD", step: 4, accent: true, velocity: 0.92 },
        { track: "SD", step: 12, accent: true, velocity: 0.9 },
      ],
      instruction: "Elige SNARE DRUM y marca los golpes potentes de caja en 5 y 13.",
      compactInstruction: "SD potente en 5 y 13",
      confirmLabel: "✓ Caja 80s activa",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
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
      ],
      instruction: "Activa CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15) y OPEN HIHAT en 3, 7, 11 y 15.",
      compactInstruction: "CH impares + OH en 3/7/11/15",
      confirmLabel: "✓ Hats italo-disco activos",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 2, note: 48 },
        { step: 4, note: 36 },
        { step: 6, note: 48, slide: true },
        { step: 8, note: 36, accent: true },
        { step: 10, note: 48 },
        { step: 12, note: 36 },
        { step: 14, note: 48, accent: true },
      ],
      instruction: "Elige BASS y activa el bajo octavado 80s en los impares: 1, 3, 5, 7, 9, 11, 13 y 15.",
      compactInstruction: "BASS octavado en impares",
      confirmLabel: "✓ Bajo octavado 80s activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.52, rangeMin: 0.38, rangeMax: 0.78 },
        { knob: "env_mod", applyValue: 0.62, rangeMin: 0.44, rangeMax: 0.84 },
      ],
      bass: { cutoff: 0.52, resonance: 0.44, decay: 0.46, env_mod: 0.62 },
      instruction: "Abre CUTOFF y ENV MOD del Bass para ese brillo analógico retro.",
      compactInstruction: "Abre CUTOFF y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD para darle brillo analógico 80s.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Brillo retro configurado",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.48, rangeMin: 0.3, rangeMax: 0.78 },
        { knob: "delay", applyValue: 0.3, rangeMin: 0.16, rangeMax: 0.56 },
      ],
      fx: { reverb_level: 0.48, reverb_decay: 0.68, delay_level: 0.3 },
      instruction: "Sube fuerte REVERB (efecto ochentero) y añade DELAY estéreo.",
      compactInstruction: "Sube REVERB 80s y DELAY",
      knobHint: {
        instruction: "Sube REVERB o DELAY para el ambiente cinematográfico.",
        compactInstruction: "Sube REVERB o DELAY",
      },
      confirmLabel: "✓ Reverb ochentera lista",
    },
    altoKit: {
      selectTrack: "SD",
      knobGoals: [
        { knob: "sd_decay", applyValue: 0.68, rangeMin: 0.54, rangeMax: 0.88 },
        { knob: "sd_tune", applyValue: 0.42, rangeMin: 0.25, rangeMax: 0.48 },
      ],
      drums: { SD: { decay: 0.68, tune: 0.42 }, TOM: { tune: 0.38 } },
      instruction: "Alarga SD DECAY y baja SD TUNE en el panel para una caja gorda de los 80s.",
      compactInstruction: "Sube SD DECAY + baja SD TUNE",
      knobHint: {
        instruction: "Gira DECAY o TUNE de SNARE DRUM en el panel frontal.",
        compactInstruction: "Gira SD DECAY o SD TUNE",
      },
      confirmLabel: "✓ Caja 80s monumental",
    },
    altoVariants: {
      tracks: ["TOM", "HC"],
      drumHits: [
        { track: "TOM", step: 13, velocity: 0.74 },
        { track: "TOM", step: 14, velocity: 0.78 },
        { track: "TOM", step: 15, accent: true, velocity: 0.86 },
        { track: "HC", step: 12, velocity: 0.72 },
      ],
      instruction: "Añade un fill clásico de TOM en 14, 15, 16 y refuerza con HAND CLAP en 13.",
      compactInstruction: "Variante: Fill TOM 14-16 + HC 13",
      confirmLabel: "✓ Fill 80s completado",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "bass_wave_saw"],
      drums: { BD: { model: "tr808" }, SD: { reverb_send: 0.72 } },
      bass: { waveform: "saw", delay_send: 0.46, reverb_send: 0.34 },
      instruction: "En SOUND SHAPERS selecciona BD: TR-808 y confirma 303 SAW para calidez analógica.",
      compactInstruction: "Shapers: TR-808 + 303 SAW",
      confirmLabel: "✓ Timbre analógico 80s listo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" && p.bass.waveform === "saw",
    },
    expertoStudio: {
      shaperTargets: ["delay_sync", "shaper_character"],
      drums: { SD: { snappy: 0.82 }, TOM: { color: 0.62 } },
      fx: { delay_sync: true, delay_feedback: 0.44, sidechain_depth: 0.36 },
      instruction: "Activa d.Syn y sube SD SnPy en SOUND SHAPERS para el acabado Synthwave.",
      compactInstruction: "Shapers: d.Syn + SD SnPy",
      confirmLabel: "✓ Synthwave de estudio listo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("SD")].snappy, base?.sdSnappy, 0.12) ||
        p.fx.delay_sync !== base?.delaySync,
    },
  },

  // 9. HARD TECHNO
  {
    id: "hard-techno",
    kind: "style",
    styleId: "hard-techno",
    name: "Hard Techno",
    bpm: 150,
    blurb: "909 saturado, rumble oscuro y tensión industrial",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 1.0 },
        { track: "BD", step: 4, accent: true, velocity: 0.96 },
        { track: "BD", step: 8, accent: true, velocity: 1.0 },
        { track: "BD", step: 12, accent: true, velocity: 0.96 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava un 4/4 demoledor a 150 BPM en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD industrial en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Hard Techno en marcha",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.9 },
        { track: "HC", step: 12, accent: true, velocity: 0.92 },
        { track: "SD", step: 4, velocity: 0.78 },
        { track: "SD", step: 12, accent: true, velocity: 0.84 },
      ],
      instruction: "Selecciona HAND CLAP y SNARE DRUM y golpea fuerte en los pasos 5 y 13.",
      compactInstruction: "HC + SD duros en 5 y 13",
      confirmLabel: "✓ Backbeat industrial activo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.86 },
        { track: "OH", step: 6, velocity: 0.82 },
        { track: "OH", step: 10, accent: true, velocity: 0.86 },
        { track: "OH", step: 14, accent: true, velocity: 0.9 },
        { track: "CH", step: 0, velocity: 0.64 },
        { track: "CH", step: 4, velocity: 0.64 },
        { track: "CH", step: 8, velocity: 0.64 },
        { track: "CH", step: 12, velocity: 0.64 },
      ],
      instruction: "Activa OPEN HIHAT afilados en contratiempos (3, 7, 11, 15) y CLOSED HIHAT en 1, 5, 9 y 13.",
      compactInstruction: "OH en 3/7/11/15 + CH en 1/5/9/13",
      confirmLabel: "✓ Hats rave a 150 BPM",
    },
    bass: {
      hits: [
        { step: 1, note: 28, accent: true },
        { step: 2, note: 28, slide: true },
        { step: 3, note: 29 },
        { step: 5, note: 28, accent: true },
        { step: 6, note: 28, slide: true },
        { step: 7, note: 31 },
        { step: 9, note: 28, accent: true },
        { step: 10, note: 28, slide: true },
        { step: 11, note: 29 },
        { step: 13, note: 28, accent: true },
        { step: 14, note: 31, slide: true },
        { step: 15, note: 28 },
      ],
      instruction: "Elige BASS y programa el rumble oscuro entre bombos (2-4, 6-8, 10-12, 14-16).",
      compactInstruction: "BASS: rumble continuo entre bombos",
      confirmLabel: "✓ Rumble Hard Techno activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.34, rangeMin: 0.2, rangeMax: 0.54 },
        { knob: "resonance", applyValue: 0.72, rangeMin: 0.55, rangeMax: 0.92 },
        { knob: "env_mod", applyValue: 0.78, rangeMin: 0.58, rangeMax: 0.94 },
      ],
      bass: { cutoff: 0.34, resonance: 0.72, env_mod: 0.78, decay: 0.62, accent_amount: 0.9 },
      instruction: "Baja CUTOFF para el peso sub-grave y sube RESO y ENV MOD para gruñido industrial.",
      compactInstruction: "CUTOFF oscuro + RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o RESO del 303 para moldear el rumble oscuro.",
        compactInstruction: "Gira CUTOFF o RESO (303)",
      },
      confirmLabel: "✓ Rumble 303 esculpido",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.44, rangeMin: 0.26, rangeMax: 0.72 },
        { knob: "delay", applyValue: 0.32, rangeMin: 0.16, rangeMax: 0.58 },
      ],
      fx: { reverb_level: 0.44, reverb_decay: 0.76, delay_level: 0.32, delay_feedback: 0.48 },
      instruction: "Sube REVERB (nave industrial) y DELAY para engordar la cola del rumble.",
      compactInstruction: "Sube REVERB industrial y DELAY",
      knobHint: {
        instruction: "Gira REVERB o DELAY para crear la atmósfera de warehouse.",
        compactInstruction: "Gira REVERB o DELAY",
      },
      confirmLabel: "✓ Atmósfera industrial lista",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.32, rangeMin: 0.18, rangeMax: 0.4 },
        { knob: "bd_decay", applyValue: 0.76, rangeMin: 0.62, rangeMax: 0.92 },
      ],
      drums: { BD: { tune: 0.32, decay: 0.76 }, OH: { decay: 0.44 } },
      instruction: "Baja BD TUNE y alarga BD DECAY en el panel para un bombo masivo de warehouse.",
      compactInstruction: "Baja BD TUNE + sube BD DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY de BASS DRUM hacia un golpe masivo.",
        compactInstruction: "Gira BD TUNE o BD DECAY",
      },
      confirmLabel: "✓ Bombo masivo calibrado",
    },
    altoVariants: {
      tracks: ["TOM", "BD"],
      drumHits: [
        { track: "TOM", step: 3, velocity: 0.76 },
        { track: "TOM", step: 11, accent: true, velocity: 0.84 },
        { track: "BD", step: 14, velocity: 0.72 },
        { track: "BD", step: 15, accent: true, velocity: 0.86 },
      ],
      instruction: "Agrega tensión industrial: TOM en 4 y 12 más un doble remate de BASS DRUM en 15 y 16.",
      compactInstruction: "Variante: TOM 4/12 + BD 15/16",
      confirmLabel: "✓ Remate industrial activo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bd_od", "bass_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.76 },
        HC: { hc_mode: "noise_tom" },
      },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.78 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909 y activa BD Od.On + BASS Od.On para saturación brutal.",
      compactInstruction: "Shapers: TR-909 + BD Od.On + BASS Od.On",
      confirmLabel: "✓ 909 + Rumble saturados",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" &&
        p.kit.voices[trackIndex("BD")].overdrive_on &&
        p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "shaper_character"],
      drums: { BD: { attack: 0.92 }, SD: { snappy: 0.86 } },
      fx: {
        overdrive_drive: 0.82,
        sidechain_depth: 0.74,
        sidechain_dg_bass: 0.84,
        sidechain_dg_fx: 0.62,
        delay_sync: true,
      },
      instruction: "Sube Sidechain (SC) fuerte, Od.dr y BD AtK en SOUND SHAPERS para el golpe industrial final.",
      compactInstruction: "Shapers: SC fuerte + Od.dr + BD AtK",
      confirmLabel: "✓ Hard Techno de estudio listo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.14, 0.48) ||
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.14, 0.58) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },
];

// ============================================================================
// 9 CANCIONES CLÁSICAS DE ELECTRÓNICA REPLICADAS (1 por cada estilo)
// ============================================================================

export const SONG_RECIPES: readonly LessonRecipe[] = [
  // 1. ACID TECHNO -> Higher State of Consciousness (Josh Wink, 1995)
  {
    id: "song-higher-state",
    kind: "song",
    era: "classic",
    styleId: "acid-techno",
    name: "Higher State of Consciousness",
    artist: "Josh Wink (1995)",
    bpm: 138,
    blurb: "Himno Acid Techno: línea 303 hipnótica en Sol + 909 furioso",
    presetTagline: "Réplica T-8 · Acid Techno (138 BPM) — riff 303 resonante y pegada 909",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.96 },
        { track: "BD", step: 4, velocity: 0.9 },
        { track: "BD", step: 8, accent: true, velocity: 0.96 },
        { track: "BD", step: 12, velocity: 0.9 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava el 4/4 demoledor en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Higher State activo",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.86 },
        { track: "HC", step: 12, accent: true, velocity: 0.88 },
        { track: "SD", step: 4, velocity: 0.72 },
        { track: "SD", step: 12, velocity: 0.74 },
      ],
      instruction: "Combina HAND CLAP y SNARE DRUM en 5 y 13 para el latigazo rave de los 90s.",
      compactInstruction: "HC + SD en 5 y 13",
      confirmLabel: "✓ Clap rave en su sitio",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.84 },
        { track: "OH", step: 6, velocity: 0.8 },
        { track: "OH", step: 10, accent: true, velocity: 0.84 },
        { track: "OH", step: 14, velocity: 0.82 },
        { track: "CH", step: 0, velocity: 0.62 },
        { track: "CH", step: 4, velocity: 0.62 },
        { track: "CH", step: 8, velocity: 0.62 },
        { track: "CH", step: 12, velocity: 0.62 },
      ],
      instruction: "Activa OPEN HIHAT en contratiempos (3, 7, 11, 15) y CLOSED HIHAT en 1, 5, 9 y 13.",
      compactInstruction: "OH en 3/7/11/15 + CH en 1/5/9/13",
      confirmLabel: "✓ Hats rave cortantes",
    },
    bass: {
      hits: [
        { step: 0, note: 31, accent: true },
        { step: 1, note: 43, slide: true },
        { step: 2, note: 46, accent: true },
        { step: 3, note: 43 },
        { step: 4, note: 31, accent: true },
        { step: 6, note: 41, slide: true },
        { step: 7, note: 43, accent: true },
        { step: 8, note: 31, accent: true },
        { step: 9, note: 43 },
        { step: 10, note: 48, accent: true, slide: true },
        { step: 11, note: 46 },
        { step: 12, note: 43, accent: true },
        { step: 14, note: 41, slide: true },
        { step: 15, note: 38 },
      ],
      instruction: "Elige BASS y activa el riff 303 de Higher State (pasos 1-5, 7-13, 15 y 16).",
      compactInstruction: "BASS: riff 303 de Higher State",
      confirmLabel: "✓ Riff ácido de Higher State",
    },
    medioSynth: {
      knobGoals: [
        { knob: "resonance", applyValue: 0.9, rangeMin: 0.74, rangeMax: 0.98 },
        { knob: "cutoff", applyValue: 0.56, rangeMin: 0.44, rangeMax: 0.84 },
        { knob: "env_mod", applyValue: 0.92, rangeMin: 0.74, rangeMax: 0.98 },
      ],
      bass: { cutoff: 0.56, resonance: 0.9, env_mod: 0.92, decay: 0.62, accent_amount: 0.92 },
      instruction: "Lleva RESO y ENV MOD al límite y abre CUTOFF para el grito 303 característico.",
      compactInstruction: "RESO + ENV MOD al máximo + CUTOFF",
      knobHint: {
        instruction: "Sube RESO o ENV MOD del 303 hasta que el filtro chille.",
        compactInstruction: "Sube RESO y ENV MOD (303)",
      },
      confirmLabel: "✓ Grito 303 desatado",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.36, rangeMin: 0.2, rangeMax: 0.62 },
        { knob: "reverb", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.5 },
      ],
      fx: { delay_level: 0.36, reverb_level: 0.24, delay_feedback: 0.48 },
      instruction: "Sube DELAY y REVERB para envolver el 303 en cola rave.",
      compactInstruction: "Sube DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para dar cola al riff ácido.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Cola rave lista",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.38, rangeMin: 0.22, rangeMax: 0.44 },
        { knob: "oh_decay", applyValue: 0.64, rangeMin: 0.5, rangeMax: 0.82 },
      ],
      drums: { BD: { tune: 0.38, decay: 0.66 }, OH: { decay: 0.64 } },
      instruction: "Ajusta BD TUNE y OH DECAY en el panel para lograr el empuje 909 del tema.",
      compactInstruction: "Ajusta BD TUNE y OH DECAY",
      knobHint: {
        instruction: "Gira TUNE de BASS DRUM o DECAY de OPEN HIHAT.",
        compactInstruction: "Gira BD TUNE o OH DECAY",
      },
      confirmLabel: "✓ Empuje 909 calibrado",
    },
    altoVariants: {
      tracks: ["CH", "TOM"],
      drumHits: [
        { track: "CH", step: 1, velocity: 0.48 },
        { track: "CH", step: 5, velocity: 0.48 },
        { track: "CH", step: 9, velocity: 0.48 },
        { track: "CH", step: 13, velocity: 0.52 },
        { track: "TOM", step: 15, accent: true, velocity: 0.78 },
      ],
      instruction: "Añade galope de CLOSED HIHAT en 2, 6, 10, 14 y golpe de TOM en 16.",
      compactInstruction: "Variante: CH 2/6/10/14 + TOM 16",
      confirmLabel: "✓ Energía rave al 100%",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_saw", "bass_od"],
      drums: { BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.34 } },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.78 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909, 303 SAW y activa BASS Od.On.",
      compactInstruction: "Shapers: TR-909 + SAW + BASS Od.On",
      confirmLabel: "✓ 303 saturado listo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" && p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { BD: { attack: 0.8 }, SD: { snappy: 0.8 } },
      fx: { overdrive_drive: 0.66, sidechain_depth: 0.5, sidechain_dg_bass: 0.54, delay_sync: true },
      instruction: "Sube Od.dr, BD AtK y Sidechain (SC) en SOUND SHAPERS para clavar el master del tema.",
      compactInstruction: "Shapers: Od.dr + AtK + SC",
      confirmLabel: "✓ Higher State completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.12, 0.5) ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.32),
    },
  },

  // 2. CLASSIC HOUSE -> Around the World (Daft Punk, 1997)
  {
    id: "song-around-the-world",
    kind: "song",
    era: "classic",
    styleId: "classic-house",
    name: "Around the World",
    artist: "Daft Punk (1997)",
    bpm: 121,
    blurb: "Clásico French House: línea de bajo funky en La menor y 909 disco",
    presetTagline: "Réplica T-8 · Classic House (121 BPM) — bajo funky A menor y bombeo French House",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.94 },
        { track: "BD", step: 4, velocity: 0.88 },
        { track: "BD", step: 8, accent: true, velocity: 0.94 },
        { track: "BD", step: 12, velocity: 0.88 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y marca el bombo French House en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo French House activo",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.86 },
        { track: "HC", step: 12, accent: true, velocity: 0.88 },
        { track: "SD", step: 4, velocity: 0.64 },
        { track: "SD", step: 12, velocity: 0.66 },
      ],
      instruction: "Coloca HAND CLAP y SNARE DRUM juntos en 5 y 13 para el chasquido disco.",
      compactInstruction: "HC + SD en 5 y 13",
      confirmLabel: "✓ Clap disco listo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.78 },
        { track: "OH", step: 6, velocity: 0.74 },
        { track: "OH", step: 10, accent: true, velocity: 0.78 },
        { track: "OH", step: 14, velocity: 0.76 },
        { track: "CH", step: 0, velocity: 0.5 },
        { track: "CH", step: 4, velocity: 0.5 },
        { track: "CH", step: 8, velocity: 0.5 },
        { track: "CH", step: 12, velocity: 0.5 },
      ],
      instruction: "Activa OPEN HIHAT en contratiempos (3, 7, 11, 15) y CLOSED HIHAT en 1, 5, 9 y 13.",
      compactInstruction: "OH 3/7/11/15 + CH 1/5/9/13",
      confirmLabel: "✓ Hats French House listos",
    },
    bass: {
      hits: [
        { step: 0, note: 33, accent: true },
        { step: 2, note: 33 },
        { step: 3, note: 36, accent: true },
        { step: 5, note: 40, slide: true },
        { step: 6, note: 43, accent: true },
        { step: 8, note: 41, accent: true },
        { step: 10, note: 38 },
        { step: 11, note: 40, slide: true },
        { step: 13, note: 36 },
        { step: 14, note: 35, accent: true },
        { step: 15, note: 33 },
      ],
      instruction: "Elige BASS y programa el icónico bajo funky de Around the World (1, 3, 4, 6, 7, 9, 11, 12, 14, 15, 16).",
      compactInstruction: "BASS: línea funky Around the World",
      confirmLabel: "✓ Bajo Around the World activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.44, rangeMin: 0.32, rangeMax: 0.64 },
        { knob: "decay", applyValue: 0.48, rangeMin: 0.34, rangeMax: 0.68 },
        { knob: "env_mod", applyValue: 0.58, rangeMin: 0.42, rangeMax: 0.8 },
      ],
      bass: { cutoff: 0.44, resonance: 0.42, decay: 0.48, env_mod: 0.58 },
      instruction: "Ajusta CUTOFF, DECAY y ENV MOD para ese toque de bajo synth-funk elástico.",
      compactInstruction: "Ajusta CUTOFF, DECAY y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD del Bass para sacar el rebote funk.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Bajo synth-funk listo",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.46 },
        { knob: "delay", applyValue: 0.18, rangeMin: 0.08, rangeMax: 0.4 },
      ],
      fx: { reverb_level: 0.24, delay_level: 0.18 },
      instruction: "Añade REVERB y un toque de DELAY para brillo de pista parisina.",
      compactInstruction: "Sube REVERB y toque de DELAY",
      knobHint: {
        instruction: "Gira REVERB o DELAY para dar aire al groove.",
        compactInstruction: "Gira REVERB o DELAY",
      },
      confirmLabel: "✓ Brillo French House listo",
    },
    altoKit: {
      selectTrack: "OH",
      knobGoals: [
        { knob: "oh_decay", applyValue: 0.54, rangeMin: 0.4, rangeMax: 0.72 },
        { knob: "bd_tune", applyValue: 0.5, rangeMin: 0.4, rangeMax: 0.64 },
      ],
      drums: { OH: { decay: 0.54 }, BD: { tune: 0.5, decay: 0.52 } },
      instruction: "Ajusta OH DECAY y BD TUNE en el panel para un punch disco limpio y brillante.",
      compactInstruction: "Ajusta OH DECAY y BD TUNE",
      knobHint: {
        instruction: "Gira DECAY de OPEN HIHAT o TUNE de BASS DRUM.",
        compactInstruction: "Gira OH DECAY o BD TUNE",
      },
      confirmLabel: "✓ Punch disco calibrado",
    },
    altoVariants: {
      tracks: ["CH", "HC"],
      drumHits: [
        { track: "CH", step: 1, velocity: 0.42 },
        { track: "CH", step: 5, velocity: 0.42 },
        { track: "CH", step: 9, velocity: 0.42 },
        { track: "CH", step: 13, velocity: 0.46 },
        { track: "HC", step: 15, velocity: 0.52 },
      ],
      instruction: "Añade shakers de CLOSED HIHAT en 2, 6, 10, 14 y un clap fantasma en 16.",
      compactInstruction: "Variante: CH 2/6/10/14 + HC 16",
      confirmLabel: "✓ Swing French House añadido",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_saw", "bass_od"],
      drums: { BD: { model: "tr909" }, HC: { hc_mode: "hand_clap" } },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.24 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909, 303 SAW y activa BASS Od.On sutil.",
      compactInstruction: "Shapers: TR-909 + SAW + BASS Od.On",
      confirmLabel: "✓ Carácter analógico Daft Punk",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" && p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "shaper_character"],
      drums: { BD: { attack: 0.68 }, HC: { color: 0.6 } },
      fx: {
        sidechain_depth: 0.62,
        sidechain_dg_bass: 0.72,
        sidechain_dg_fx: 0.48,
        delay_sync: true,
      },
      shuffle: 0.18,
      instruction: "Sube Sidechain (SC) fuerte en SOUND SHAPERS para el bombeo French House clásico.",
      compactInstruction: "Shapers: SC fuerte + BD AtK",
      confirmLabel: "✓ Around the World completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.14, 0.42) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },

  // 3. ELECTRO -> Blue Monday (New Order, 1983)
  {
    id: "song-blue-monday",
    kind: "song",
    era: "classic",
    styleId: "electro",
    name: "Blue Monday",
    artist: "New Order (1983)",
    bpm: 130,
    blurb: "El pulso electrónico más famoso de los 80s: bombo en corcheas + bajo octavado",
    presetTagline: "Réplica T-8 · Electro (130 BPM) — pulso de bombo continuo y bajo octavado 80s",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.94 },
        { track: "BD", step: 2, velocity: 0.84 },
        { track: "BD", step: 4, accent: true, velocity: 0.92 },
        { track: "BD", step: 6, velocity: 0.84 },
        { track: "BD", step: 8, accent: true, velocity: 0.94 },
        { track: "BD", step: 10, velocity: 0.84 },
        { track: "BD", step: 12, accent: true, velocity: 0.92 },
        { track: "BD", step: 14, velocity: 0.84 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y dispara el icónico bombo en corcheas: 1, 3, 5, 7, 9, 11, 13 y 15.",
      compactInstruction: "▶ PLAY + BD en todos los impares",
      confirmLabel: "✓ Pulso Blue Monday activo",
    },
    backbeat: {
      tracks: ["SD", "HC"],
      hits: [
        { track: "SD", step: 4, accent: true, velocity: 0.88 },
        { track: "SD", step: 12, accent: true, velocity: 0.88 },
        { track: "HC", step: 4, velocity: 0.72 },
        { track: "HC", step: 12, velocity: 0.72 },
      ],
      instruction: "Activa SNARE DRUM y HAND CLAP en 5 y 13 para la caja mecánica tipo Oberheim DMX.",
      compactInstruction: "SD + HC en 5 y 13",
      confirmLabel: "✓ Caja DMX en marcha",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 0, velocity: 0.6 },
        { track: "CH", step: 2, velocity: 0.56 },
        { track: "CH", step: 4, velocity: 0.6 },
        { track: "CH", step: 6, velocity: 0.56 },
        { track: "CH", step: 8, velocity: 0.6 },
        { track: "CH", step: 10, velocity: 0.56 },
        { track: "CH", step: 12, velocity: 0.6 },
        { track: "CH", step: 14, velocity: 0.56 },
        { track: "OH", step: 6, velocity: 0.62 },
        { track: "OH", step: 14, accent: true, velocity: 0.7 },
      ],
      instruction: "Coloca CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15) y OPEN HIHAT en 7 y 15.",
      compactInstruction: "CH impares + OH en 7 y 15",
      confirmLabel: "✓ Hats electrónicos listos",
    },
    bass: {
      hits: [
        { step: 0, note: 41, accent: true },
        { step: 2, note: 53 },
        { step: 4, note: 36, accent: true },
        { step: 6, note: 48 },
        { step: 8, note: 38, accent: true },
        { step: 10, note: 50 },
        { step: 12, note: 38, accent: true },
        { step: 14, note: 50, accent: true },
      ],
      instruction: "Elige BASS y programa el bajo octavado de Blue Monday (F–C–D) en 1, 3, 5, 7, 9, 11, 13 y 15.",
      compactInstruction: "BASS: octavas Blue Monday (impares)",
      confirmLabel: "✓ Bajo Blue Monday activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.58, rangeMin: 0.44, rangeMax: 0.8 },
        { knob: "env_mod", applyValue: 0.64, rangeMin: 0.46, rangeMax: 0.84 },
        { knob: "decay", applyValue: 0.36, rangeMin: 0.22, rangeMax: 0.52 },
      ],
      bass: { cutoff: 0.58, resonance: 0.36, decay: 0.36, env_mod: 0.64 },
      instruction: "Abre CUTOFF y ENV MOD con DECAY corto para el ataque firme del sinte de 1983.",
      compactInstruction: "CUTOFF + ENV MOD + DECAY corto",
      knobHint: {
        instruction: "Gira CUTOFF o DECAY para un bajo electrónico definido.",
        compactInstruction: "Gira CUTOFF o DECAY",
      },
      confirmLabel: "✓ Sinte 1983 perfilado",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.36, rangeMin: 0.2, rangeMax: 0.62 },
        { knob: "delay", applyValue: 0.24, rangeMin: 0.12, rangeMax: 0.48 },
      ],
      fx: { reverb_level: 0.36, reverb_decay: 0.62, delay_level: 0.24 },
      instruction: "Sube REVERB y DELAY para la clásica sala post-punk / synthpop británica.",
      compactInstruction: "Sube REVERB y DELAY",
      knobHint: {
        instruction: "Gira REVERB o DELAY para dar amplitud ochentera.",
        compactInstruction: "Gira REVERB o DELAY",
      },
      confirmLabel: "✓ Amplitud 80s lista",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_decay", applyValue: 0.42, rangeMin: 0.28, rangeMax: 0.52 },
        { knob: "sd_tune", applyValue: 0.56, rangeMin: 0.46, rangeMax: 0.74 },
      ],
      drums: { BD: { decay: 0.42, tune: 0.48 }, SD: { tune: 0.56, decay: 0.48 } },
      instruction: "Recorta BD DECAY para que el bombo rápido no se amontone y afina SD TUNE.",
      compactInstruction: "Recorta BD DECAY + afina SD TUNE",
      knobHint: {
        instruction: "Gira DECAY de BASS DRUM o TUNE de SNARE DRUM.",
        compactInstruction: "Gira BD DECAY o SD TUNE",
      },
      confirmLabel: "✓ Bombos rápidos limpios",
    },
    altoVariants: {
      tracks: ["BD", "TOM"],
      drumHits: [
        { track: "BD", step: 15, accent: true, velocity: 0.88 },
        { track: "TOM", step: 13, velocity: 0.66 },
        { track: "TOM", step: 15, velocity: 0.74 },
      ],
      instruction: "Agrega el característico remate al cierre: BD en 16 y TOM en 14 y 16.",
      compactInstruction: "Variante: BD 16 + TOM 14/16",
      confirmLabel: "✓ Remate Blue Monday listo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "bass_wave_square"],
      drums: { BD: { model: "tr808" }, SD: { reverb_send: 0.66 } },
      bass: { waveform: "square", overdrive_on: true, overdrive_send: 0.22 },
      instruction: "En SOUND SHAPERS selecciona 303 SQR y BD: TR-808 para el peso clásico del bajo.",
      compactInstruction: "Shapers: 303 SQR + TR-808",
      confirmLabel: "✓ Onda cuadrada + 808 activos",
      check: (p) =>
        p.bass.waveform === "square" && p.kit.voices[trackIndex("BD")].model === "tr808",
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "delay_sync"],
      drums: { BD: { attack: 0.84 }, SD: { snappy: 0.86 } },
      fx: { delay_sync: true, delay_feedback: 0.36, sidechain_depth: 0.28 },
      drumHits: [{ track: "BD", step: 14, accent: true, velocity: 0.9, sub_step: "double" }],
      instruction: "Sube BD AtK y SD SnPy en SOUND SHAPERS para el golpe ametralladora original.",
      compactInstruction: "Shapers: BD AtK + SD SnPy + double",
      confirmLabel: "✓ Blue Monday completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12) ||
        shaperDelta(p.kit.voices[trackIndex("SD")].snappy, base?.sdSnappy, 0.12),
    },
  },

  // 4. JUNGLE / BREAKS -> Firestarter (The Prodigy, 1996)
  {
    id: "song-firestarter",
    kind: "song",
    era: "classic",
    styleId: "jungle-breaks",
    name: "Firestarter",
    artist: "The Prodigy (1996)",
    bpm: 142,
    blurb: "Big Beat / Breakbeat incendiario: break pesado + riff ácido distorsionado",
    presetTagline: "Réplica T-8 · Jungle / Breaks (142 BPM) — breakbeat pesado y bajo ácido con overdrive",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.98 },
        { track: "BD", step: 3, velocity: 0.86 },
        { track: "BD", step: 10, accent: true, velocity: 0.94 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y arma el break pesado en 1, 4 y 11.",
      compactInstruction: "▶ PLAY + BD en 1, 4 y 11",
      confirmLabel: "✓ Bombo Firestarter activo",
    },
    backbeat: {
      tracks: ["SD"],
      hits: [
        { track: "SD", step: 4, accent: true, velocity: 0.95 },
        { track: "SD", step: 12, accent: true, velocity: 0.95 },
        { track: "SD", step: 14, velocity: 0.62 },
      ],
      instruction: "Selecciona SNARE DRUM y golpea fuerte en 5, 13 y fantasma agresivo en 15.",
      compactInstruction: "SD en 5, 13 y fantasma en 15",
      confirmLabel: "✓ Caja Big Beat activa",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        ...Array.from({ length: 16 }, (_, step) => ({
          track: "CH" as const,
          step,
          velocity: step % 2 === 0 ? 0.66 : 0.48,
        })),
        { track: "OH", step: 6, velocity: 0.74 },
        { track: "OH", step: 14, accent: true, velocity: 0.8 },
      ],
      instruction: "Activa CLOSED HIHAT en los 16 pasos y acentúa OPEN HIHAT en 7 y 15.",
      compactInstruction: "CH 16 pasos + OH en 7 y 15",
      confirmLabel: "✓ Hats incendiarios activos",
    },
    bass: {
      hits: [
        { step: 0, note: 30, accent: true },
        { step: 2, note: 30, slide: true },
        { step: 3, note: 31, accent: true },
        { step: 4, note: 30 },
        { step: 6, note: 33, accent: true, slide: true },
        { step: 8, note: 30, accent: true },
        { step: 10, note: 42, accent: true, slide: true },
        { step: 12, note: 33 },
        { step: 14, note: 31, accent: true, slide: true },
        { step: 15, note: 30 },
      ],
      instruction: "Elige BASS y activa el riff ácido agresivo en 1, 3, 4, 5, 7, 9, 11, 13, 15 y 16.",
      compactInstruction: "BASS: riff agresivo Firestarter",
      confirmLabel: "✓ Riff Firestarter activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.64, rangeMin: 0.5, rangeMax: 0.88 },
        { knob: "resonance", applyValue: 0.78, rangeMin: 0.62, rangeMax: 0.94 },
        { knob: "env_mod", applyValue: 0.86, rangeMin: 0.68, rangeMax: 0.96 },
      ],
      bass: { cutoff: 0.64, resonance: 0.78, env_mod: 0.86, decay: 0.52, accent_amount: 0.94 },
      instruction: "Abre CUTOFF, RESO y ENV MOD para lograr el mordisco punzante del riff.",
      compactInstruction: "Abre CUTOFF, RESO y ENV MOD",
      knobHint: {
        instruction: "Sube CUTOFF o RESO del 303 para afilar el riff.",
        compactInstruction: "Sube CUTOFF y RESO",
      },
      confirmLabel: "✓ Riff afilado al máximo",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.26, rangeMin: 0.14, rangeMax: 0.5 },
        { knob: "reverb", applyValue: 0.22, rangeMin: 0.1, rangeMax: 0.45 },
      ],
      fx: { delay_level: 0.26, reverb_level: 0.22 },
      instruction: "Sube DELAY y REVERB lo justo para dar tamaño de estadio sin ablandar el break.",
      compactInstruction: "DELAY y REVERB de estadio",
      knobHint: {
        instruction: "Gira DELAY o REVERB para dar cuerpo al break.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Tamaño de estadio listo",
    },
    altoKit: {
      selectTrack: "SD",
      knobGoals: [
        { knob: "sd_tune", applyValue: 0.58, rangeMin: 0.46, rangeMax: 0.76 },
        { knob: "bd_decay", applyValue: 0.62, rangeMin: 0.5, rangeMax: 0.8 },
      ],
      drums: { SD: { tune: 0.58, decay: 0.48 }, BD: { tune: 0.36, decay: 0.62 } },
      instruction: "Ajusta SD TUNE y BD DECAY en el panel para una batería gorda tipo Big Beat.",
      compactInstruction: "Ajusta SD TUNE y BD DECAY",
      knobHint: {
        instruction: "Gira TUNE de SNARE DRUM o DECAY de BASS DRUM.",
        compactInstruction: "Gira SD TUNE o BD DECAY",
      },
      confirmLabel: "✓ Batería Big Beat moldeada",
    },
    altoVariants: {
      tracks: ["HC", "SD"],
      drumHits: [
        { track: "HC", step: 4, accent: true, velocity: 0.8 },
        { track: "HC", step: 12, accent: true, velocity: 0.82 },
        { track: "SD", step: 7, velocity: 0.56 },
        { track: "SD", step: 9, velocity: 0.6 },
      ],
      instruction: "Refuerza la caja con HAND CLAP en 5 y 13 y suma fantasmas de SNARE en 8 y 10.",
      compactInstruction: "Variante: HC 5/13 + SD 8/10",
      confirmLabel: "✓ Break reforzado listo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_od", "sd_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.46 },
        SD: { overdrive_on: true, overdrive_send: 0.58 },
      },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.84 },
      instruction: "En SOUND SHAPERS activa BASS Od.On y SD Od.On con BD: TR-909 para máxima distorsión.",
      compactInstruction: "Shapers: BASS Od.On + SD Od.On",
      confirmLabel: "✓ Overdrive Firestarter activo",
      check: (p) =>
        p.bass.overdrive_on && p.kit.voices[trackIndex("SD")].overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { BD: { attack: 0.82 }, SD: { snappy: 0.88 } },
      fx: { overdrive_drive: 0.78, sidechain_depth: 0.46 },
      drumHits: [{ track: "SD", step: 14, velocity: 0.72, sub_step: "double" }],
      instruction: "Sube Od.dr y SD SnPy en SOUND SHAPERS para el crujido punk-rave final.",
      compactInstruction: "Shapers: Od.dr + SD SnPy + double",
      confirmLabel: "✓ Firestarter completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.14, 0.55) ||
        shaperDelta(p.kit.voices[trackIndex("SD")].snappy, base?.sdSnappy, 0.12),
    },
  },

  // 5. DUB TECHNO -> Phylyps Trak (Basic Channel, 1993)
  {
    id: "song-phylyps-trak",
    kind: "song",
    era: "classic",
    styleId: "dub-techno",
    name: "Phylyps Trak",
    artist: "Basic Channel (1993)",
    bpm: 124,
    blurb: "Piedra angular del Dub Techno de Berlín: eco hipnótico y pulso subterráneo",
    presetTagline: "Réplica T-8 · Dub Techno (124 BPM) — pulso hipnótico y delay de cinta berlinés",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.92 },
        { track: "BD", step: 4, velocity: 0.86 },
        { track: "BD", step: 8, accent: true, velocity: 0.92 },
        { track: "BD", step: 12, velocity: 0.86 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava el pulso hipnótico en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Pulso Basic Channel activo",
    },
    backbeat: {
      tracks: ["HC"],
      hits: [
        { track: "HC", step: 4, velocity: 0.68 },
        { track: "HC", step: 12, velocity: 0.66 },
      ],
      instruction: "Elige HAND CLAP y coloca dos golpes filtrados en los pasos 5 y 13.",
      compactInstruction: "HC en 5 y 13",
      confirmLabel: "✓ Clap dub listo",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 0, velocity: 0.44 },
        { track: "CH", step: 2, velocity: 0.58 },
        { track: "CH", step: 4, velocity: 0.44 },
        { track: "CH", step: 6, velocity: 0.58 },
        { track: "CH", step: 8, velocity: 0.44 },
        { track: "CH", step: 10, velocity: 0.58 },
        { track: "CH", step: 12, velocity: 0.44 },
        { track: "CH", step: 14, velocity: 0.6 },
        { track: "OH", step: 2, velocity: 0.48 },
        { track: "OH", step: 10, velocity: 0.5 },
      ],
      instruction: "Activa CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15) y OPEN HIHAT en 3 y 11.",
      compactInstruction: "CH impares + OH en 3 y 11",
      confirmLabel: "✓ Hats hipnóticos activos",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 3, note: 39, slide: true },
        { step: 6, note: 43, accent: true },
        { step: 8, note: 36 },
        { step: 11, note: 39 },
        { step: 14, note: 34, slide: true },
      ],
      instruction: "Elige BASS y programa el pulso acorde-dub en 1, 4, 7, 9, 12 y 15.",
      compactInstruction: "BASS dub en 1, 4, 7, 9, 12, 15",
      confirmLabel: "✓ Bajo Phylyps Trak activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.3, rangeMin: 0.18, rangeMax: 0.46 },
        { knob: "resonance", applyValue: 0.54, rangeMin: 0.38, rangeMax: 0.74 },
        { knob: "decay", applyValue: 0.52, rangeMin: 0.38, rangeMax: 0.72 },
      ],
      bass: { cutoff: 0.3, resonance: 0.54, decay: 0.52, env_mod: 0.46 },
      instruction: "Cierra CUTOFF y sube RESO para lograr el stab dub profundo y resonante.",
      compactInstruction: "Cierra CUTOFF + sube RESO",
      knobHint: {
        instruction: "Gira CUTOFF o RESO del 303 para crear el stab dub.",
        compactInstruction: "Gira CUTOFF o RESO",
      },
      confirmLabel: "✓ Stab dub moldeado",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.66, rangeMin: 0.46, rangeMax: 0.9 },
        { knob: "reverb", applyValue: 0.56, rangeMin: 0.36, rangeMax: 0.85 },
      ],
      fx: { delay_level: 0.66, delay_feedback: 0.72, reverb_level: 0.56, reverb_decay: 0.82 },
      instruction: "Abre generosamente DELAY y REVERB para los ecos cavernosos de Basic Channel.",
      compactInstruction: "Abre fuerte DELAY y REVERB",
      knobHint: {
        instruction: "Sube DELAY y REVERB para inundar el espacio.",
        compactInstruction: "Sube DELAY y REVERB",
      },
      confirmLabel: "✓ Ecos de Berlín activos",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.26, rangeMin: 0.14, rangeMax: 0.35 },
        { knob: "hc_tune", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.42 },
      ],
      drums: { BD: { tune: 0.26, decay: 0.72 }, HC: { tune: 0.34 } },
      instruction: "Baja BD TUNE y HC TUNE en el panel para una textura oscura y subterránea.",
      compactInstruction: "Baja BD TUNE y HC TUNE",
      knobHint: {
        instruction: "Baja TUNE en BASS DRUM o en HAND CLAP.",
        compactInstruction: "Baja BD TUNE o HC TUNE",
      },
      confirmLabel: "✓ Textura subterránea lista",
    },
    altoVariants: {
      tracks: ["TOM", "CH"],
      drumHits: [
        { track: "TOM", step: 6, velocity: 0.52 },
        { track: "TOM", step: 14, velocity: 0.58 },
        { track: "CH", step: 15, velocity: 0.44 },
      ],
      instruction: "Añade toques dub de TOM en 7 y 15 y un detalle de CLOSED HIHAT en 16.",
      compactInstruction: "Variante: TOM 7/15 + CH 16",
      confirmLabel: "✓ Detalle hipnótico añadido",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "hc_noise_tom"],
      drums: {
        BD: { model: "tr808", decay: 0.74 },
        HC: { hc_mode: "noise_tom", delay_send: 0.82, reverb_send: 0.72 },
        TOM: { tom_mode: "tom1", delay_send: 0.76 },
      },
      bass: { waveform: "saw", delay_send: 0.74, reverb_send: 0.54 },
      instruction: "En SOUND SHAPERS elige BD: TR-808 y NOISE TOM para el chasquido analógico dub.",
      compactInstruction: "Shapers: TR-808 + NOISE TOM",
      confirmLabel: "✓ Textura analógica 1993 lista",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" &&
        p.kit.voices[trackIndex("HC")].hc_mode === "noise_tom",
    },
    expertoStudio: {
      shaperTargets: ["delay_sync", "sidechain"],
      fx: {
        delay_sync: true,
        delay_division: 8,
        delay_feedback: 0.74,
        delay_reverb_send: 0.62,
        sidechain_depth: 0.48,
        sidechain_dg_fx: 0.56,
      },
      shuffle: 0.2,
      instruction: "Activa d.Syn (8d) y sube Sidechain (SC) en SOUND SHAPERS para que el eco respire.",
      compactInstruction: "Shapers: d.Syn + SC de eco",
      confirmLabel: "✓ Phylyps Trak completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.3) ||
        p.fx.delay_sync !== base?.delaySync,
    },
  },

  // 6. DETROIT TECHNO -> The Bells (Jeff Mills, 1996)
  {
    id: "song-the-bells",
    kind: "song",
    era: "classic",
    styleId: "detroit-techno",
    name: "The Bells",
    artist: "Jeff Mills (1996)",
    bpm: 136,
    blurb: "Clásico inmortal de Detroit: loop 909 imparable + motivo hipnótico de campana",
    presetTagline: "Réplica T-8 · Detroit Techno (136 BPM) — energía TR-909 y motivo repetitivo hipnótico",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.98 },
        { track: "BD", step: 4, velocity: 0.92 },
        { track: "BD", step: 8, accent: true, velocity: 0.98 },
        { track: "BD", step: 12, velocity: 0.92 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y dispara el 909 implacable en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo The Bells activo",
    },
    backbeat: {
      tracks: ["TOM", "HC"],
      hits: [
        { track: "TOM", step: 3, velocity: 0.72 },
        { track: "TOM", step: 11, accent: true, velocity: 0.8 },
        { track: "HC", step: 4, accent: true, velocity: 0.84 },
        { track: "HC", step: 12, accent: true, velocity: 0.84 },
      ],
      instruction: "Activa TOM en 4 y 12 y HAND CLAP en 5 y 13 para el pulso tribal de Detroit.",
      compactInstruction: "TOM 4/12 + HC 5/13",
      confirmLabel: "✓ Pulso tribal activo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.82 },
        { track: "OH", step: 6, velocity: 0.78 },
        { track: "OH", step: 10, accent: true, velocity: 0.82 },
        { track: "OH", step: 14, velocity: 0.8 },
        ...Array.from({ length: 16 }, (_, step) => ({
          track: "CH" as const,
          step,
          velocity: step % 2 === 0 ? 0.56 : 0.44,
        })),
      ],
      instruction: "Activa OPEN HIHAT en 3, 7, 11, 15 y CLOSED HIHAT continuo en los 16 pasos.",
      compactInstruction: "OH 3/7/11/15 + CH 16 pasos",
      confirmLabel: "✓ Hats 909 imparables",
    },
    bass: {
      hits: [
        { step: 0, note: 43, accent: true },
        { step: 3, note: 46, accent: true },
        { step: 6, note: 48, accent: true },
        { step: 9, note: 46 },
        { step: 11, note: 50, accent: true },
        { step: 14, note: 43 },
      ],
      instruction: "Elige BASS y programa el motivo sincopado de The Bells en 1, 4, 7, 10, 12 y 15.",
      compactInstruction: "BASS: motivo hipnótico The Bells",
      confirmLabel: "✓ Motivo The Bells activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.72, rangeMin: 0.56, rangeMax: 0.92 },
        { knob: "resonance", applyValue: 0.66, rangeMin: 0.48, rangeMax: 0.86 },
        { knob: "decay", applyValue: 0.3, rangeMin: 0.16, rangeMax: 0.44 },
      ],
      bass: { cutoff: 0.72, resonance: 0.66, decay: 0.3, env_mod: 0.74 },
      instruction: "Abre CUTOFF y RESO con DECAY corto para el ataque metálico tipo campana.",
      compactInstruction: "CUTOFF alto + RESO + DECAY corto",
      knobHint: {
        instruction: "Sube CUTOFF y acorta DECAY para el ataque percusivo.",
        compactInstruction: "Sube CUTOFF + baja DECAY",
      },
      confirmLabel: "✓ Ataque metálico listo",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.38, rangeMin: 0.22, rangeMax: 0.64 },
        { knob: "reverb", applyValue: 0.28, rangeMin: 0.14, rangeMax: 0.52 },
      ],
      fx: { delay_level: 0.38, reverb_level: 0.28, delay_feedback: 0.46 },
      instruction: "Sube DELAY y REVERB para multiplicar la tensión hipnótica del loop.",
      compactInstruction: "Sube DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para dar tensión de warehouse.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Tensión warehouse lista",
    },
    altoKit: {
      selectTrack: "TOM",
      knobGoals: [
        { knob: "tom_tune", applyValue: 0.74, rangeMin: 0.6, rangeMax: 0.92 },
        { knob: "bass_pitch", applyValue: 5, rangeMin: 2, rangeMax: 12 },
      ],
      drums: { TOM: { tune: 0.74 }, BD: { tune: 0.42, decay: 0.58 } },
      bass: { pitch_offset: 5 },
      instruction: "Sube TOM TUNE y PITCH del Bass en el panel para acercarlo al registro agudo de campana.",
      compactInstruction: "Sube TOM TUNE y BASS PITCH",
      knobHint: {
        instruction: "Gira TUNE del TOM o PITCH del Bass hacia agudos.",
        compactInstruction: "Gira TOM TUNE o BASS PITCH",
      },
      confirmLabel: "✓ Registro de campana afinado",
    },
    altoVariants: {
      tracks: ["SD", "TOM"],
      drumHits: [
        { track: "SD", step: 14, velocity: 0.64 },
        { track: "SD", step: 15, accent: true, velocity: 0.78 },
        { track: "TOM", step: 7, velocity: 0.68 },
      ],
      instruction: "Añade la aceleración de Jeff Mills: TOM en 8 y doble SNARE en 15 y 16.",
      compactInstruction: "Variante: TOM 8 + SD 15/16",
      confirmLabel: "✓ Aceleración Detroit activa",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "tom_mid", "bass_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.32 },
        TOM: { tom_mode: "tom2" },
      },
      bass: { waveform: "square", overdrive_on: true, overdrive_send: 0.42 },
      instruction: "En SOUND SHAPERS selecciona tON2 (MID), BD: TR-909 y activa BASS Od.On.",
      compactInstruction: "Shapers: tON2 + TR-909 + BASS Od.On",
      confirmLabel: "✓ Fuerza 909 de Detroit activa",
      check: (p) =>
        p.kit.voices[trackIndex("TOM")].tom_mode === "tom2" && p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { BD: { attack: 0.86 }, TOM: { color: 0.76 } },
      fx: { overdrive_drive: 0.52, sidechain_depth: 0.44, delay_sync: true },
      instruction: "Sube BD AtK, TOM Colr y Sidechain (SC) en SOUND SHAPERS para el golpe final.",
      compactInstruction: "Shapers: AtK + Colr + SC",
      confirmLabel: "✓ The Bells completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12) ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.3),
    },
  },

  // 7. MINIMAL TECHNO -> Spastik (Plastikman, 1993)
  {
    id: "song-spastik",
    kind: "song",
    era: "classic",
    styleId: "minimal-techno",
    name: "Spastik",
    artist: "Plastikman (1993)",
    bpm: 133,
    blurb: "Obra maestra del Minimal: síncopa quirúrgica 808/909 y redobles hipnóticos",
    presetTagline: "Réplica T-8 · Minimal Techno (133 BPM) — redobles sincopados 808 y precisión quirúrgica",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.94 },
        { track: "BD", step: 4, velocity: 0.88 },
        { track: "BD", step: 8, accent: true, velocity: 0.94 },
        { track: "BD", step: 12, velocity: 0.88 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava el pulso seco 4/4 en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Spastik activo",
    },
    backbeat: {
      tracks: ["SD", "HC"],
      hits: [
        { track: "SD", step: 2, accent: true, velocity: 0.86 },
        { track: "SD", step: 5, velocity: 0.72 },
        { track: "SD", step: 8, velocity: 0.68 },
        { track: "SD", step: 11, accent: true, velocity: 0.88 },
        { track: "SD", step: 14, velocity: 0.78 },
        { track: "HC", step: 4, velocity: 0.7 },
        { track: "HC", step: 12, accent: true, velocity: 0.8 },
      ],
      instruction: "Programa el patrón sincopado de SNARE en 3, 6, 9, 12, 15 y HAND CLAP en 5 y 13.",
      compactInstruction: "SD sincopado 3/6/9/12/15 + HC 5/13",
      confirmLabel: "✓ Síncopa Spastik en marcha",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 0, velocity: 0.56 },
        { track: "CH", step: 3, velocity: 0.62 },
        { track: "CH", step: 6, velocity: 0.56 },
        { track: "CH", step: 9, velocity: 0.62 },
        { track: "CH", step: 12, velocity: 0.56 },
        { track: "CH", step: 15, velocity: 0.68 },
        { track: "OH", step: 6, velocity: 0.54 },
        { track: "OH", step: 14, velocity: 0.58 },
      ],
      instruction: "Activa CLOSED HIHAT en patrón polirrítmico (1, 4, 7, 10, 13, 16) y OPEN HIHAT en 7 y 15.",
      compactInstruction: "CH 1/4/7/10/13/16 + OH 7/15",
      confirmLabel: "✓ Polirritmia de hats lista",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 6, note: 36 },
        { step: 10, note: 34, accent: true },
        { step: 14, note: 36 },
      ],
      instruction: "Elige BASS y coloca solo 4 impulsos sub-percusivos en 1, 7, 11 y 15.",
      compactInstruction: "BASS minimal en 1, 7, 11 y 15",
      confirmLabel: "✓ Sub-pulso minimal activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "decay", applyValue: 0.2, rangeMin: 0.08, rangeMax: 0.32 },
        { knob: "cutoff", applyValue: 0.26, rangeMin: 0.14, rangeMax: 0.42 },
      ],
      bass: { cutoff: 0.26, resonance: 0.36, decay: 0.2, env_mod: 0.34 },
      instruction: "Recorta DECAY y baja CUTOFF para un golpe sub-bajo ultra seco.",
      compactInstruction: "Recorta DECAY + baja CUTOFF",
      knobHint: {
        instruction: "Baja DECAY o CUTOFF del Bass al mínimo funcional.",
        compactInstruction: "Baja DECAY y CUTOFF",
      },
      confirmLabel: "✓ Sub-bajo quirúrgico listo",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.2, rangeMin: 0.08, rangeMax: 0.38 },
        { knob: "reverb", applyValue: 0.14, rangeMin: 0.06, rangeMax: 0.3 },
      ],
      fx: { delay_level: 0.2, reverb_level: 0.14, delay_feedback: 0.32 },
      instruction: "Aplica un toque muy contenido de DELAY y REVERB para mantener la claridad seca.",
      compactInstruction: "Toque seco de DELAY y REVERB",
      knobHint: {
        instruction: "Gira apenas DELAY o REVERB para dar micro-espacio.",
        compactInstruction: "Ajuste fino de DELAY/REVERB",
      },
      confirmLabel: "✓ Micro-espacio listo",
    },
    altoKit: {
      selectTrack: "SD",
      knobGoals: [
        { knob: "sd_tune", applyValue: 0.64, rangeMin: 0.52, rangeMax: 0.84 },
        { knob: "sd_decay", applyValue: 0.26, rangeMin: 0.12, rangeMax: 0.36 },
      ],
      drums: { SD: { tune: 0.64, decay: 0.26 }, CH: { decay: 0.12 } },
      instruction: "Sube SD TUNE y acorta SD DECAY en el panel para el chasquido metálico de Spastik.",
      compactInstruction: "Sube SD TUNE + acorta SD DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY de SNARE DRUM para hacerla seca y cortante.",
        compactInstruction: "Gira SD TUNE o SD DECAY",
      },
      confirmLabel: "✓ Caja Spastik afilada",
    },
    altoVariants: {
      tracks: ["TOM", "SD"],
      drumHits: [
        { track: "TOM", step: 1, velocity: 0.58 },
        { track: "TOM", step: 7, velocity: 0.64 },
        { track: "TOM", step: 13, accent: true, velocity: 0.74 },
        { track: "SD", step: 15, accent: true, velocity: 0.84 },
      ],
      instruction: "Completa la cascada rítmica: TOM en 2, 8, 14 y remate de SNARE en 16.",
      compactInstruction: "Variante: TOM 2/8/14 + SD 16",
      confirmLabel: "✓ Cascada rítmica activa",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "hc_high_tom"],
      drums: {
        BD: { model: "tr808", decay: 0.42 },
        HC: { hc_mode: "high_tom" },
        SD: { overdrive_on: true, overdrive_send: 0.26 },
      },
      bass: { waveform: "square", decay: 0.2 },
      instruction: "En SOUND SHAPERS selecciona BD: TR-808 y HC en modo HIGH TOM.",
      compactInstruction: "Shapers: TR-808 + HIGH TOM",
      confirmLabel: "✓ Kit Plastikman 808 listo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" &&
        p.kit.voices[trackIndex("HC")].hc_mode === "high_tom",
    },
    expertoStudio: {
      shaperTargets: ["shaper_character"],
      drums: { SD: { snappy: 0.94 }, BD: { attack: 0.82 } },
      fx: { overdrive_drive: 0.34, delay_sync: true },
      drumHits: [
        { track: "SD", step: 11, accent: true, velocity: 0.88, sub_step: "flam" },
        { track: "SD", step: 15, accent: true, velocity: 0.86, sub_step: "double" },
      ],
      instruction: "Sube SD SnPy al máximo en SOUND SHAPERS para disparar los redobles flam/double de Spastik.",
      compactInstruction: "Shapers: SD SnPy + flam/double",
      confirmLabel: "✓ Spastik completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("SD")].snappy, base?.sdSnappy, 0.12, 0.78) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },

  // 8. SYNTHWAVE / ITALO -> I Feel Love (Donna Summer / Giorgio Moroder, 1977)
  {
    id: "song-i-feel-love",
    kind: "song",
    era: "classic",
    styleId: "synthwave-italo",
    name: "I Feel Love",
    artist: "Donna Summer / Moroder (1977)",
    bpm: 126,
    blurb: "El arpegio de bajo en semicorcheas que inventó la música electrónica moderna",
    presetTagline: "Réplica T-8 · Synthwave / Italo (126 BPM) — legendario arpegio 16avo de Moroder en Do",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.94 },
        { track: "BD", step: 4, velocity: 0.88 },
        { track: "BD", step: 8, accent: true, velocity: 0.94 },
        { track: "BD", step: 12, velocity: 0.88 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y marca el pulso disco-electrónico en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD en 1, 5, 9 y 13",
      confirmLabel: "✓ Pulso Moroder activo",
    },
    backbeat: {
      tracks: ["SD", "HC"],
      hits: [
        { track: "SD", step: 4, accent: true, velocity: 0.86 },
        { track: "SD", step: 12, accent: true, velocity: 0.86 },
        { track: "HC", step: 4, velocity: 0.72 },
        { track: "HC", step: 12, velocity: 0.72 },
      ],
      instruction: "Activa SNARE DRUM y HAND CLAP en los pasos 5 y 13.",
      compactInstruction: "SD + HC en 5 y 13",
      confirmLabel: "✓ Backbeat disco listo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.78 },
        { track: "OH", step: 6, velocity: 0.74 },
        { track: "OH", step: 10, accent: true, velocity: 0.78 },
        { track: "OH", step: 14, velocity: 0.76 },
        { track: "CH", step: 0, velocity: 0.56 },
        { track: "CH", step: 4, velocity: 0.56 },
        { track: "CH", step: 8, velocity: 0.56 },
        { track: "CH", step: 12, velocity: 0.56 },
      ],
      instruction: "Activa OPEN HIHAT en contratiempos (3, 7, 11, 15) y CLOSED HIHAT en 1, 5, 9 y 13.",
      compactInstruction: "OH 3/7/11/15 + CH 1/5/9/13",
      confirmLabel: "✓ Hats disco-futuristas activos",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 1, note: 36 },
        { step: 2, note: 43, accent: true },
        { step: 3, note: 43 },
        { step: 4, note: 46, accent: true },
        { step: 5, note: 46 },
        { step: 6, note: 48, accent: true },
        { step: 7, note: 46 },
        { step: 8, note: 36, accent: true },
        { step: 9, note: 36 },
        { step: 10, note: 43, accent: true },
        { step: 11, note: 43 },
        { step: 12, note: 46, accent: true },
        { step: 13, note: 46 },
        { step: 14, note: 48, accent: true },
        { step: 15, note: 43 },
      ],
      instruction: "Elige BASS y llena los 16 pasos con el legendario arpegio en Do (C–G–Bb–C) de I Feel Love.",
      compactInstruction: "BASS: arpegio 16avo de I Feel Love",
      confirmLabel: "✓ Arpegio Moroder hipnótico",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.54, rangeMin: 0.4, rangeMax: 0.78 },
        { knob: "env_mod", applyValue: 0.66, rangeMin: 0.48, rangeMax: 0.86 },
        { knob: "decay", applyValue: 0.34, rangeMin: 0.2, rangeMax: 0.48 },
      ],
      bass: { cutoff: 0.54, resonance: 0.48, decay: 0.34, env_mod: 0.66 },
      instruction: "Abre CUTOFF y ENV MOD con DECAY corto para que cada semicorchea brille como un Moog.",
      compactInstruction: "CUTOFF + ENV MOD + DECAY corto",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD para darle brillo analógico al arpegio.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Arpegio Moog brillante",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.42, rangeMin: 0.24, rangeMax: 0.68 },
        { knob: "reverb", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.6 },
      ],
      fx: { delay_level: 0.42, reverb_level: 0.34, delay_feedback: 0.44 },
      instruction: "Sube DELAY y REVERB: el eco estéreo es la magia espacial de Moroder.",
      compactInstruction: "Sube DELAY estéreo y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para multiplicar el arpegio.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Eco Moroder activo",
    },
    altoKit: {
      selectTrack: "OH",
      knobGoals: [
        { knob: "oh_decay", applyValue: 0.56, rangeMin: 0.42, rangeMax: 0.74 },
        { knob: "sd_decay", applyValue: 0.54, rangeMin: 0.42, rangeMax: 0.72 },
      ],
      drums: { OH: { decay: 0.56 }, SD: { decay: 0.54, tune: 0.48 } },
      instruction: "Ajusta OH DECAY y SD DECAY en el panel para el brillo disco de finales de los 70s.",
      compactInstruction: "Ajusta OH DECAY y SD DECAY",
      knobHint: {
        instruction: "Gira DECAY de OPEN HIHAT o SNARE DRUM.",
        compactInstruction: "Gira OH DECAY o SD DECAY",
      },
      confirmLabel: "✓ Kit disco 70s afinado",
    },
    altoVariants: {
      tracks: ["CH", "TOM"],
      drumHits: [
        { track: "CH", step: 1, velocity: 0.46 },
        { track: "CH", step: 5, velocity: 0.46 },
        { track: "CH", step: 9, velocity: 0.46 },
        { track: "CH", step: 13, velocity: 0.48 },
        { track: "TOM", step: 14, velocity: 0.66 },
        { track: "TOM", step: 15, accent: true, velocity: 0.76 },
      ],
      instruction: "Añade pulso 16avo en CLOSED HIHAT (2, 6, 10, 14) y remate de TOM en 15 y 16.",
      compactInstruction: "Variante: CH 2/6/10/14 + TOM 15/16",
      confirmLabel: "✓ Pulso disco al completo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "bass_wave_saw"],
      drums: { BD: { model: "tr808" } },
      bass: { waveform: "saw", delay_send: 0.64, reverb_send: 0.36 },
      instruction: "En SOUND SHAPERS selecciona BD: TR-808 y confirma 303 SAW para el arpegio analógico puro.",
      compactInstruction: "Shapers: TR-808 + 303 SAW",
      confirmLabel: "✓ Sintetizador analógico 1977 listo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" && p.bass.waveform === "saw",
    },
    expertoStudio: {
      shaperTargets: ["delay_sync", "sidechain"],
      fx: {
        delay_sync: true,
        delay_division: 6,
        delay_feedback: 0.48,
        sidechain_depth: 0.38,
        sidechain_dg_bass: 0.44,
      },
      instruction: "Activa d.Syn (delay rítmico) y sube Sidechain (SC) en SOUND SHAPERS.",
      compactInstruction: "Shapers: d.Syn + SC suave",
      confirmLabel: "✓ I Feel Love completo",
      check: (p, base?: ShaperBaseline) =>
        p.fx.delay_sync !== base?.delaySync ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.25),
    },
  },

  // 9. HARD TECHNO -> Born Slippy .NUXX (Underworld, 1995)
  {
    id: "song-born-slippy",
    kind: "song",
    era: "classic",
    styleId: "hard-techno",
    name: "Born Slippy .NUXX",
    artist: "Underworld (1995)",
    bpm: 140,
    blurb: "Himno rave de los 90s: 909 martillante + pulso hipnótico de acordes en Fa#",
    presetTagline: "Réplica T-8 · Hard Techno (140 BPM) — 909 rave imparable y pulso hipnótico en F#m",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 1.0 },
        { track: "BD", step: 4, accent: true, velocity: 0.94 },
        { track: "BD", step: 8, accent: true, velocity: 1.0 },
        { track: "BD", step: 12, accent: true, velocity: 0.94 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y dispara el 909 arrollador de Born Slippy en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD rave en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Born Slippy activo",
    },
    backbeat: {
      tracks: ["SD", "HC"],
      hits: [
        { track: "SD", step: 4, accent: true, velocity: 0.88 },
        { track: "SD", step: 12, accent: true, velocity: 0.9 },
        { track: "HC", step: 4, velocity: 0.8 },
        { track: "HC", step: 12, accent: true, velocity: 0.86 },
      ],
      instruction: "Activa SNARE DRUM y HAND CLAP en 5 y 13 para el latigazo rave noventero.",
      compactInstruction: "SD + HC en 5 y 13",
      confirmLabel: "✓ Backbeat rave listo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.86 },
        { track: "OH", step: 6, velocity: 0.82 },
        { track: "OH", step: 10, accent: true, velocity: 0.86 },
        { track: "OH", step: 14, accent: true, velocity: 0.88 },
        ...Array.from({ length: 16 }, (_, step) => ({
          track: "CH" as const,
          step,
          velocity: step % 2 === 0 ? 0.62 : 0.48,
        })),
      ],
      instruction: "Activa OPEN HIHAT en 3, 7, 11, 15 y CLOSED HIHAT frenético en los 16 pasos.",
      compactInstruction: "OH 3/7/11/15 + CH 16 pasos",
      confirmLabel: "✓ Hats 909 a máxima velocidad",
    },
    bass: {
      hits: [
        { step: 0, note: 42, accent: true },
        { step: 2, note: 42 },
        { step: 4, note: 42, accent: true },
        { step: 6, note: 45, slide: true },
        { step: 8, note: 42, accent: true },
        { step: 10, note: 47 },
        { step: 12, note: 45, accent: true },
        { step: 14, note: 40, slide: true },
        { step: 15, note: 42 },
      ],
      instruction: "Elige BASS y programa el pulso hipnótico de Born Slippy (F#–A–B–E) en 1, 3, 5, 7, 9, 11, 13, 15 y 16.",
      compactInstruction: "BASS: pulso hipnótico Born Slippy",
      confirmLabel: "✓ Pulso Born Slippy activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.62, rangeMin: 0.46, rangeMax: 0.86 },
        { knob: "resonance", applyValue: 0.56, rangeMin: 0.4, rangeMax: 0.78 },
        { knob: "env_mod", applyValue: 0.7, rangeMin: 0.52, rangeMax: 0.9 },
      ],
      bass: { cutoff: 0.62, resonance: 0.56, env_mod: 0.7, decay: 0.46, accent_amount: 0.86 },
      instruction: "Abre CUTOFF, RESO y ENV MOD para el empuje rave brillante del sinte.",
      compactInstruction: "Abre CUTOFF, RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD del 303 para abrir el pulso rave.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Pulso rave brillante",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.42, rangeMin: 0.24, rangeMax: 0.68 },
        { knob: "delay", applyValue: 0.36, rangeMin: 0.2, rangeMax: 0.62 },
      ],
      fx: { reverb_level: 0.42, reverb_decay: 0.72, delay_level: 0.36, delay_feedback: 0.46 },
      instruction: "Sube REVERB y DELAY para la épica sensación de festival británico de 1995.",
      compactInstruction: "Sube REVERB de festival y DELAY",
      knobHint: {
        instruction: "Gira REVERB o DELAY para expandir el himno rave.",
        compactInstruction: "Gira REVERB o DELAY",
      },
      confirmLabel: "✓ Espacio festivalero listo",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.38, rangeMin: 0.24, rangeMax: 0.46 },
        { knob: "oh_decay", applyValue: 0.58, rangeMin: 0.44, rangeMax: 0.76 },
      ],
      drums: { BD: { tune: 0.38, decay: 0.68 }, OH: { decay: 0.58 } },
      instruction: "Ajusta BD TUNE y OH DECAY en el panel para lograr el golpe masivo TR-909.",
      compactInstruction: "Ajusta BD TUNE y OH DECAY",
      knobHint: {
        instruction: "Gira TUNE de BASS DRUM o DECAY de OPEN HIHAT.",
        compactInstruction: "Gira BD TUNE o OH DECAY",
      },
      confirmLabel: "✓ Pegada 909 calibrada",
    },
    altoVariants: {
      tracks: ["TOM", "SD"],
      drumHits: [
        { track: "TOM", step: 11, velocity: 0.74 },
        { track: "TOM", step: 15, accent: true, velocity: 0.84 },
        { track: "SD", step: 14, velocity: 0.64 },
        { track: "SD", step: 15, accent: true, velocity: 0.8 },
      ],
      instruction: "Añade la subida rave: TOM en 12 y 16 más redoble de SNARE en 15 y 16.",
      compactInstruction: "Variante: TOM 12/16 + SD 15/16",
      confirmLabel: "✓ Subida rave activada",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bd_od", "bass_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.54 },
        SD: { overdrive_on: true, overdrive_send: 0.36 },
      },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.58 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909 y activa BD Od.On + BASS Od.On.",
      compactInstruction: "Shapers: TR-909 + BD Od.On + BASS Od.On",
      confirmLabel: "✓ Saturación rave 1995 activa",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" &&
        p.kit.voices[trackIndex("BD")].overdrive_on &&
        p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "shaper_character"],
      drums: { BD: { attack: 0.86 }, SD: { snappy: 0.84 } },
      fx: {
        overdrive_drive: 0.68,
        sidechain_depth: 0.58,
        sidechain_dg_bass: 0.68,
        delay_sync: true,
      },
      drumHits: [{ track: "SD", step: 15, accent: true, velocity: 0.84, sub_step: "double" }],
      instruction: "Sube Sidechain (SC), Od.dr y BD AtK en SOUND SHAPERS para el golpe final de Born Slippy.",
      compactInstruction: "Shapers: SC + Od.dr + BD AtK",
      confirmLabel: "✓ Born Slippy .NUXX completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.14, 0.4) ||
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.14, 0.5) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },
];
