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
// 9 CANCIONES DE DJS ACTUALES REPLICADAS (1 por cada estilo · era: "modern")
// ============================================================================

export const MODERN_SONG_RECIPES: readonly LessonRecipe[] = [
  // 1. ACID TECHNO -> 5 Mins of Acid (KI/KI, 2024)
  {
    id: "song-kiki-5mins",
    kind: "song",
    era: "modern",
    styleId: "acid-techno",
    name: "5 Mins of Acid",
    artist: "KI/KI (2024)",
    bpm: 144,
    blurb: "Acid rave moderno a 144 BPM: 303 chillón con slides y 909 imparable",
    presetTagline: "Réplica T-8 · Acid Techno (144 BPM) — 303 chillón con overdrive y delay sincronizado",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.98 },
        { track: "BD", step: 4, velocity: 0.92 },
        { track: "BD", step: 8, accent: true, velocity: 0.98 },
        { track: "BD", step: 12, velocity: 0.92 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y dispara el 909 rave a 144 BPM en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD rave en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo 909 a 144 BPM",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.88 },
        { track: "HC", step: 12, accent: true, velocity: 0.9 },
        { track: "SD", step: 4, velocity: 0.7 },
        { track: "SD", step: 12, velocity: 0.72 },
      ],
      instruction: "Activa HAND CLAP y SNARE DRUM en los pasos 5 y 13 para el latigazo rave.",
      compactInstruction: "HC + SD en 5 y 13",
      confirmLabel: "✓ Backbeat ácido listo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.86 },
        { track: "OH", step: 6, velocity: 0.82 },
        { track: "OH", step: 10, accent: true, velocity: 0.86 },
        { track: "OH", step: 14, accent: true, velocity: 0.88 },
        { track: "CH", step: 0, velocity: 0.6 },
        { track: "CH", step: 4, velocity: 0.6 },
        { track: "CH", step: 8, velocity: 0.6 },
        { track: "CH", step: 12, velocity: 0.6 },
      ],
      instruction: "Activa OPEN HIHAT cortantes en contratiempos (3, 7, 11, 15) y CLOSED HIHAT en 1, 5, 9 y 13.",
      compactInstruction: "OH 3/7/11/15 + CH 1/5/9/13",
      confirmLabel: "✓ Hats rave listos",
    },
    bass: {
      hits: [
        { step: 0, note: 38, accent: true },
        { step: 1, note: 50, slide: true },
        { step: 2, note: 45, accent: true },
        { step: 3, note: 38 },
        { step: 4, note: 41, accent: true, slide: true },
        { step: 6, note: 50, accent: true },
        { step: 7, note: 48, slide: true },
        { step: 8, note: 38, accent: true },
        { step: 9, note: 45 },
        { step: 10, note: 53, accent: true, slide: true },
        { step: 11, note: 50 },
        { step: 12, note: 45, accent: true },
        { step: 14, note: 41, slide: true },
        { step: 15, note: 38, accent: true },
      ],
      instruction: "Elige BASS y activa la línea 303 vertiginosa con slides y acentos (1-5, 7-13, 15 y 16).",
      compactInstruction: "BASS: línea 303 ácida de KI/KI",
      confirmLabel: "✓ Secuencia 303 de 5 Mins of Acid",
    },
    medioSynth: {
      knobGoals: [
        { knob: "resonance", applyValue: 0.92, rangeMin: 0.76, rangeMax: 0.98 },
        { knob: "cutoff", applyValue: 0.58, rangeMin: 0.44, rangeMax: 0.86 },
        { knob: "env_mod", applyValue: 0.94, rangeMin: 0.76, rangeMax: 0.98 },
      ],
      bass: { cutoff: 0.58, resonance: 0.92, env_mod: 0.94, decay: 0.58, accent_amount: 0.94 },
      instruction: "Lleva RESO y ENV MOD arriba y abre CUTOFF para desatar el grito ácido moderno.",
      compactInstruction: "RESO + ENV MOD altos + CUTOFF",
      knobHint: {
        instruction: "Sube RESO o ENV MOD del 303 hasta escuchar el filtro morder.",
        compactInstruction: "Sube RESO y ENV MOD (303)",
      },
      confirmLabel: "✓ Squelch 303 al rojo vivo",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.4, rangeMin: 0.22, rangeMax: 0.66 },
        { knob: "reverb", applyValue: 0.26, rangeMin: 0.14, rangeMax: 0.52 },
      ],
      fx: { delay_level: 0.4, delay_feedback: 0.52, reverb_level: 0.26 },
      instruction: "Sube DELAY y REVERB para multiplicar la cola hipnótica del 303 en pista.",
      compactInstruction: "Sube DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para dar espacio de rave al 303.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Cola rave sincronizada",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.36, rangeMin: 0.22, rangeMax: 0.44 },
        { knob: "oh_decay", applyValue: 0.56, rangeMin: 0.42, rangeMax: 0.76 },
      ],
      drums: { BD: { tune: 0.36, decay: 0.66 }, OH: { decay: 0.56 } },
      instruction: "Ajusta BD TUNE y OH DECAY en el panel para lograr el filo 909 de Ámsterdam.",
      compactInstruction: "Ajusta BD TUNE y OH DECAY",
      knobHint: {
        instruction: "Gira TUNE de BASS DRUM o DECAY de OPEN HIHAT.",
        compactInstruction: "Gira BD TUNE o OH DECAY",
      },
      confirmLabel: "✓ Kit 909 afilado",
    },
    altoVariants: {
      tracks: ["CH", "TOM"],
      drumHits: [
        { track: "CH", step: 1, velocity: 0.5 },
        { track: "CH", step: 5, velocity: 0.5 },
        { track: "CH", step: 9, velocity: 0.5 },
        { track: "CH", step: 13, velocity: 0.54 },
        { track: "TOM", step: 15, accent: true, velocity: 0.8 },
      ],
      instruction: "Añade galope 16avo de CLOSED HIHAT (2, 6, 10, 14) y un golpe de TOM en 16.",
      compactInstruction: "Variante: CH 2/6/10/14 + TOM 16",
      confirmLabel: "✓ Galope rave activado",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_saw", "bass_od"],
      drums: { BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.38 } },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.82 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909, 303 SAW y activa BASS Od.On para saturar el ácido.",
      compactInstruction: "Shapers: TR-909 + SAW + BASS Od.On",
      confirmLabel: "✓ 303 saturado al máximo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" && p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["delay_sync", "shaper_character"],
      drums: { BD: { attack: 0.82 } },
      fx: {
        overdrive_drive: 0.68,
        delay_sync: true,
        delay_division: 6,
        delay_feedback: 0.54,
        sidechain_depth: 0.5,
      },
      instruction: "Activa d.Syn y sube Od.dr o BD AtK en SOUND SHAPERS para el golpe final de club.",
      compactInstruction: "Shapers: d.Syn + Od.dr + BD AtK",
      confirmLabel: "✓ 5 Mins of Acid completo",
      check: (p, base?: ShaperBaseline) =>
        p.fx.delay_sync !== base?.delaySync ||
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.12, 0.52) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },

  // 2. CLASSIC HOUSE -> Losing It (FISHER, 2018)
  {
    id: "song-fisher-losing-it",
    kind: "song",
    era: "modern",
    styleId: "classic-house",
    name: "Losing It",
    artist: "FISHER (2018)",
    bpm: 125,
    blurb: "Himno Tech-House moderno: bombo 4/4 con pegada, clap seco y drop grave hipnótico",
    presetTagline: "Réplica T-8 · Classic / Tech House (125 BPM) — bajo drop repetitivo y sidechain potente",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.98 },
        { track: "BD", step: 4, velocity: 0.92 },
        { track: "BD", step: 8, accent: true, velocity: 0.98 },
        { track: "BD", step: 12, velocity: 0.92 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava el bombo tech-house en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD tech-house en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Losing It activo",
    },
    backbeat: {
      tracks: ["HC"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.9 },
        { track: "HC", step: 12, accent: true, velocity: 0.92 },
      ],
      instruction: "Elige HAND CLAP y coloca el clap seco y contundente en los pasos 5 y 13.",
      compactInstruction: "HC seco en 5 y 13",
      confirmLabel: "✓ Clap tech-house listo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.82 },
        { track: "OH", step: 6, velocity: 0.78 },
        { track: "OH", step: 10, accent: true, velocity: 0.82 },
        { track: "OH", step: 14, accent: true, velocity: 0.86 },
        { track: "CH", step: 0, velocity: 0.52 },
        { track: "CH", step: 4, velocity: 0.52 },
        { track: "CH", step: 8, velocity: 0.52 },
        { track: "CH", step: 12, velocity: 0.52 },
      ],
      instruction: "Activa OPEN HIHAT afilado en contratiempos (3, 7, 11, 15) y CLOSED HIHAT en 1, 5, 9 y 13.",
      compactInstruction: "OH 3/7/11/15 + CH 1/5/9/13",
      confirmLabel: "✓ Hats tech-house activos",
    },
    bass: {
      hits: [
        { step: 0, note: 30, accent: true },
        { step: 2, note: 30 },
        { step: 3, note: 31, accent: true, slide: true },
        { step: 6, note: 30, accent: true },
        { step: 8, note: 30, accent: true },
        { step: 10, note: 30 },
        { step: 11, note: 33, accent: true, slide: true },
        { step: 14, note: 31, slide: true },
        { step: 15, note: 30 },
      ],
      instruction: "Elige BASS y programa el drop grave y repetitivo de Losing It (1, 3, 4, 7, 9, 11, 12, 15, 16).",
      compactInstruction: "BASS: drop grave de Losing It",
      confirmLabel: "✓ Drop de Losing It activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.36, rangeMin: 0.24, rangeMax: 0.56 },
        { knob: "resonance", applyValue: 0.62, rangeMin: 0.44, rangeMax: 0.84 },
        { knob: "decay", applyValue: 0.56, rangeMin: 0.4, rangeMax: 0.78 },
      ],
      bass: { cutoff: 0.36, resonance: 0.62, decay: 0.56, env_mod: 0.68, accent_amount: 0.84 },
      instruction: "Ajusta CUTOFF grave, RESO y DECAY para ese gruñido tech-house estilo bocina.",
      compactInstruction: "CUTOFF grave + RESO + DECAY",
      knobHint: {
        instruction: "Gira CUTOFF o RESO del Bass para sacar el peso del drop.",
        compactInstruction: "Gira CUTOFF o RESO",
      },
      confirmLabel: "✓ Bajo tech-house moldeado",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.22, rangeMin: 0.1, rangeMax: 0.44 },
        { knob: "delay", applyValue: 0.2, rangeMin: 0.08, rangeMax: 0.42 },
      ],
      fx: { reverb_level: 0.22, delay_level: 0.2 },
      instruction: "Aplica REVERB y DELAY controlados para mantener el groove de club ultra limpio.",
      compactInstruction: "REVERB y DELAY controlados",
      knobHint: {
        instruction: "Gira REVERB o DELAY con moderación para no ensuciar el drop.",
        compactInstruction: "Ajuste fino de REVERB/DELAY",
      },
      confirmLabel: "✓ Mezcla de club limpia",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_decay", applyValue: 0.48, rangeMin: 0.34, rangeMax: 0.6 },
        { knob: "oh_decay", applyValue: 0.42, rangeMin: 0.28, rangeMax: 0.56 },
      ],
      drums: { BD: { tune: 0.44, decay: 0.48 }, OH: { decay: 0.42 } },
      instruction: "Recorta BD DECAY y OH DECAY en el panel para un punch tech-house quirúrgico.",
      compactInstruction: "Recorta BD DECAY y OH DECAY",
      knobHint: {
        instruction: "Gira DECAY de BASS DRUM o OPEN HIHAT en el panel frontal.",
        compactInstruction: "Gira BD DECAY o OH DECAY",
      },
      confirmLabel: "✓ Punch tech-house calibrado",
    },
    altoVariants: {
      tracks: ["CH", "SD"],
      drumHits: [
        { track: "CH", step: 1, velocity: 0.46 },
        { track: "CH", step: 5, velocity: 0.46 },
        { track: "CH", step: 9, velocity: 0.46 },
        { track: "CH", step: 13, velocity: 0.5 },
        { track: "SD", step: 15, velocity: 0.62 },
      ],
      instruction: "Suma groove 16avo con CLOSED HIHAT en 2, 6, 10, 14 y un golpe de SNARE en 16.",
      compactInstruction: "Variante: CH 2/6/10/14 + SD 16",
      confirmLabel: "✓ Groove tech-house completo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_square", "bass_od"],
      drums: { BD: { model: "tr909" }, HC: { hc_mode: "hand_clap" } },
      bass: { waveform: "square", overdrive_on: true, overdrive_send: 0.42 },
      instruction: "En SOUND SHAPERS selecciona 303 SQR, activa BASS Od.On y confirma BD: TR-909.",
      compactInstruction: "Shapers: 303 SQR + BASS Od.On + TR-909",
      confirmLabel: "✓ Bajo grueso de festival listo",
      check: (p) =>
        p.bass.waveform === "square" &&
        p.bass.overdrive_on &&
        p.kit.voices[trackIndex("BD")].model === "tr909",
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "shaper_character"],
      drums: { BD: { attack: 0.8 }, HC: { color: 0.66 } },
      fx: {
        sidechain_depth: 0.72,
        sidechain_dg_bass: 0.82,
        overdrive_drive: 0.44,
        delay_sync: true,
      },
      shuffle: 0.22,
      instruction: "Sube fuerte Sidechain (SC) y BD AtK en SOUND SHAPERS para el bombeo masivo de FISHER.",
      compactInstruction: "Shapers: SC masivo + BD AtK",
      confirmLabel: "✓ Losing It completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.14, 0.46) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },

  // 3. ELECTRO -> Pursuit (Gesaffelstein, 2013)
  {
    id: "song-gesaffelstein-pursuit",
    kind: "song",
    era: "modern",
    styleId: "electro",
    name: "Pursuit",
    artist: "Gesaffelstein (2013)",
    bpm: 118,
    blurb: "Electro industrial oscuro a medio tiempo: toms pesados y riff 303 amenazante",
    presetTagline: "Réplica T-8 · Electro Industrial (118 BPM) — groove oscuro y riff cuadrado con overdrive",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.98 },
        { track: "BD", step: 3, velocity: 0.84 },
        { track: "BD", step: 6, accent: true, velocity: 0.92 },
        { track: "BD", step: 8, velocity: 0.86 },
        { track: "BD", step: 14, accent: true, velocity: 0.9 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y programa el pulso industrial sincopado en 1, 4, 7, 9 y 15.",
      compactInstruction: "▶ PLAY + BD oscuro en 1, 4, 7, 9 y 15",
      confirmLabel: "✓ Bombo industrial activo",
    },
    backbeat: {
      tracks: ["SD", "TOM"],
      hits: [
        { track: "SD", step: 4, accent: true, velocity: 0.94 },
        { track: "SD", step: 12, accent: true, velocity: 0.96 },
        { track: "TOM", step: 10, accent: true, velocity: 0.84 },
        { track: "TOM", step: 15, accent: true, velocity: 0.88 },
      ],
      instruction: "Activa SNARE DRUM pesada en 5 y 13 y golpes metálicos de TOM en 11 y 16.",
      compactInstruction: "SD 5/13 + TOM 11/16",
      confirmLabel: "✓ Caja y toms industriales listos",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 0, velocity: 0.6 },
        { track: "CH", step: 2, velocity: 0.66 },
        { track: "CH", step: 4, velocity: 0.6 },
        { track: "CH", step: 6, velocity: 0.66 },
        { track: "CH", step: 8, velocity: 0.6 },
        { track: "CH", step: 10, velocity: 0.66 },
        { track: "CH", step: 12, velocity: 0.6 },
        { track: "CH", step: 14, velocity: 0.7 },
        { track: "OH", step: 6, velocity: 0.68 },
        { track: "OH", step: 14, accent: true, velocity: 0.78 },
      ],
      instruction: "Activa CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15) y OPEN HIHAT en 7 y 15.",
      compactInstruction: "CH impares + OH en 7 y 15",
      confirmLabel: "✓ Hats industriales activos",
    },
    bass: {
      hits: [
        { step: 0, note: 28, accent: true },
        { step: 2, note: 28 },
        { step: 3, note: 29, accent: true, slide: true },
        { step: 5, note: 28 },
        { step: 6, note: 31, accent: true },
        { step: 8, note: 28, accent: true },
        { step: 10, note: 35, slide: true },
        { step: 11, note: 31, accent: true },
        { step: 13, note: 29 },
        { step: 14, note: 28, accent: true },
      ],
      instruction: "Elige BASS y programa el riff amenazante de Pursuit (1, 3, 4, 6, 7, 9, 11, 12, 14 y 15).",
      compactInstruction: "BASS: riff industrial de Pursuit",
      confirmLabel: "✓ Riff de Pursuit activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.54, rangeMin: 0.4, rangeMax: 0.78 },
        { knob: "resonance", applyValue: 0.7, rangeMin: 0.52, rangeMax: 0.9 },
        { knob: "env_mod", applyValue: 0.8, rangeMin: 0.62, rangeMax: 0.95 },
      ],
      bass: { cutoff: 0.54, resonance: 0.7, env_mod: 0.8, decay: 0.44, accent_amount: 0.92 },
      instruction: "Abre CUTOFF, RESO y ENV MOD para un ataque cortante y siniestro.",
      compactInstruction: "Abre CUTOFF, RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD del 303 para darle filo industrial.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Sinte amenazante listo",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.6 },
        { knob: "delay", applyValue: 0.28, rangeMin: 0.14, rangeMax: 0.54 },
      ],
      fx: { reverb_level: 0.34, reverb_decay: 0.66, delay_level: 0.28 },
      instruction: "Sube REVERB metálica y un toque de DELAY para espacio industrial oscuro.",
      compactInstruction: "Sube REVERB oscura y DELAY",
      knobHint: {
        instruction: "Gira REVERB o DELAY para dar amplitud cinematográfica.",
        compactInstruction: "Gira REVERB o DELAY",
      },
      confirmLabel: "✓ Espacio oscuro configurado",
    },
    altoKit: {
      selectTrack: "SD",
      knobGoals: [
        { knob: "sd_tune", applyValue: 0.38, rangeMin: 0.22, rangeMax: 0.46 },
        { knob: "tom_tune", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.44 },
      ],
      drums: { SD: { tune: 0.38, decay: 0.54 }, TOM: { tune: 0.34 }, BD: { tune: 0.34, decay: 0.64 } },
      instruction: "Baja SD TUNE y TOM TUNE en el panel para percusión industrial grave y pesada.",
      compactInstruction: "Baja SD TUNE y TOM TUNE",
      knobHint: {
        instruction: "Gira TUNE de SNARE DRUM o TOM hacia registros graves.",
        compactInstruction: "Gira SD TUNE o TOM TUNE",
      },
      confirmLabel: "✓ Percusión pesada afinada",
    },
    altoVariants: {
      tracks: ["HC", "TOM"],
      drumHits: [
        { track: "HC", step: 4, accent: true, velocity: 0.82 },
        { track: "HC", step: 12, accent: true, velocity: 0.86 },
        { track: "TOM", step: 7, velocity: 0.72 },
      ],
      instruction: "Refuerza la pegada con HAND CLAP en 5 y 13 y un golpe extra de TOM en 8.",
      compactInstruction: "Variante: HC 5/13 + TOM 8",
      confirmLabel: "✓ Pegada industrial reforzada",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "bass_wave_square", "bass_od"],
      drums: {
        BD: { model: "tr808", overdrive_on: true, overdrive_send: 0.48 },
        HC: { hc_mode: "noise_tom" },
      },
      bass: { waveform: "square", overdrive_on: true, overdrive_send: 0.8 },
      instruction: "En SOUND SHAPERS selecciona 303 SQR, activa BASS Od.On y elige BD: TR-808.",
      compactInstruction: "Shapers: 303 SQR + BASS Od.On + TR-808",
      confirmLabel: "✓ Onda cuadrada saturada lista",
      check: (p) =>
        p.bass.waveform === "square" &&
        p.bass.overdrive_on &&
        p.kit.voices[trackIndex("BD")].model === "tr808",
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { BD: { attack: 0.86 }, SD: { snappy: 0.88 } },
      fx: { overdrive_drive: 0.76, sidechain_depth: 0.52, delay_sync: true },
      instruction: "Sube Od.dr, BD AtK y Sidechain (SC) en SOUND SHAPERS para el golpe final de Pursuit.",
      compactInstruction: "Shapers: Od.dr + BD AtK + SC",
      confirmLabel: "✓ Pursuit completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.14, 0.56) ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.34),
    },
  },

  // 4. JUNGLE / BREAKS -> Baddadan (Chase & Status, 2023)
  {
    id: "song-chase-baddadan",
    kind: "song",
    era: "modern",
    styleId: "jungle-breaks",
    name: "Baddadan",
    artist: "Chase & Status (2023)",
    bpm: 174,
    blurb: "DnB / Jungle moderno a 174 BPM: breakstep demoledor, caja aguda y sub rolling",
    presetTagline: "Réplica T-8 · DnB / Jungle (174 BPM) — breakstep pesado con redobles y sub-bajo rolling",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 1.0 },
        { track: "BD", step: 10, accent: true, velocity: 0.96 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava el two-step DnB a 174 BPM en 1 y 11.",
      compactInstruction: "▶ PLAY + BD two-step en 1 y 11",
      confirmLabel: "✓ Bombo two-step a 174 BPM",
    },
    backbeat: {
      tracks: ["SD"],
      hits: [
        { track: "SD", step: 4, accent: true, velocity: 0.98 },
        { track: "SD", step: 12, accent: true, velocity: 0.98 },
        { track: "SD", step: 14, velocity: 0.64 },
      ],
      instruction: "Elige SNARE DRUM y dispara el látigo DnB en 5, 13 y fantasma en 15.",
      compactInstruction: "SD látigo en 5, 13 y 15",
      confirmLabel: "✓ Caja Baddadan activa",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        ...Array.from({ length: 16 }, (_, step) => ({
          track: "CH" as const,
          step,
          velocity: step % 2 === 0 ? 0.66 : 0.48,
        })),
        { track: "OH", step: 2, velocity: 0.64 },
        { track: "OH", step: 10, accent: true, velocity: 0.72 },
      ],
      instruction: "Activa CLOSED HIHAT en los 16 pasos y OPEN HIHAT en 3 y 11 para máxima tracción.",
      compactInstruction: "CH 16 pasos + OH en 3 y 11",
      confirmLabel: "✓ Hats 174 BPM rodando",
    },
    bass: {
      hits: [
        { step: 0, note: 29, accent: true },
        { step: 2, note: 29, slide: true },
        { step: 4, note: 32 },
        { step: 6, note: 34, accent: true, slide: true },
        { step: 8, note: 29, accent: true },
        { step: 10, note: 36, slide: true },
        { step: 12, note: 32, accent: true },
        { step: 14, note: 31, slide: true },
        { step: 15, note: 29 },
      ],
      instruction: "Elige BASS y activa el sub-bajo rolling de Baddadan en 1, 3, 5, 7, 9, 11, 13, 15 y 16.",
      compactInstruction: "BASS: sub rolling de Baddadan",
      confirmLabel: "✓ Sub-bajo DnB activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.46 },
        { knob: "decay", applyValue: 0.68, rangeMin: 0.52, rangeMax: 0.88 },
        { knob: "resonance", applyValue: 0.48, rangeMin: 0.34, rangeMax: 0.7 },
      ],
      bass: { cutoff: 0.28, resonance: 0.48, decay: 0.68, env_mod: 0.42 },
      instruction: "Cierra CUTOFF y alarga DECAY para un sub-bajo denso que tiemble en el club.",
      compactInstruction: "CUTOFF grave + DECAY largo",
      knobHint: {
        instruction: "Gira CUTOFF o DECAY del Bass para engordar el sub-grave.",
        compactInstruction: "Gira CUTOFF o DECAY",
      },
      confirmLabel: "✓ Sub-bajo masivo listo",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.22, rangeMin: 0.1, rangeMax: 0.44 },
        { knob: "reverb", applyValue: 0.18, rangeMin: 0.08, rangeMax: 0.4 },
      ],
      fx: { delay_level: 0.22, reverb_level: 0.18 },
      instruction: "Añade un toque limpio de DELAY y REVERB para mantener el break súper definido.",
      compactInstruction: "Toque limpio de DELAY y REVERB",
      knobHint: {
        instruction: "Gira apenas DELAY o REVERB sin perder pegada.",
        compactInstruction: "Ajuste fino de DELAY/REVERB",
      },
      confirmLabel: "✓ Espacio DnB calibrado",
    },
    altoKit: {
      selectTrack: "SD",
      knobGoals: [
        { knob: "sd_tune", applyValue: 0.72, rangeMin: 0.58, rangeMax: 0.9 },
        { knob: "sd_decay", applyValue: 0.3, rangeMin: 0.16, rangeMax: 0.42 },
      ],
      drums: { SD: { tune: 0.72, decay: 0.3 }, BD: { tune: 0.4, decay: 0.46 }, CH: { decay: 0.14 } },
      instruction: "Sube SD TUNE y recorta SD DECAY en el panel para la caja aguda de DnB moderno.",
      compactInstruction: "Sube SD TUNE + recorta SD DECAY",
      knobHint: {
        instruction: "Gira TUNE hacia agudos o recorta DECAY en SNARE DRUM.",
        compactInstruction: "Gira SD TUNE o SD DECAY",
      },
      confirmLabel: "✓ Caja DnB afilada",
    },
    altoVariants: {
      tracks: ["SD", "HC"],
      drumHits: [
        { track: "SD", step: 7, velocity: 0.56 },
        { track: "SD", step: 9, velocity: 0.62 },
        { track: "HC", step: 4, accent: true, velocity: 0.8 },
        { track: "HC", step: 12, accent: true, velocity: 0.84 },
      ],
      instruction: "Suma fantasmas de SNARE en 8 y 10 y refuerza los impactos con HAND CLAP en 5 y 13.",
      compactInstruction: "Variante: SD 8/10 + HC 5/13",
      confirmLabel: "✓ Breakstep reforzado",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "sd_od", "bass_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.36 },
        SD: { overdrive_on: true, overdrive_send: 0.56 },
      },
      bass: { waveform: "square", overdrive_on: true, overdrive_send: 0.46 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909 y activa SD Od.On + BASS Od.On.",
      compactInstruction: "Shapers: TR-909 + SD Od.On + BASS Od.On",
      confirmLabel: "✓ Saturación DnB lista",
      check: (p) =>
        p.kit.voices[trackIndex("SD")].overdrive_on && p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { SD: { snappy: 0.94 }, BD: { attack: 0.84 } },
      fx: { overdrive_drive: 0.62, sidechain_depth: 0.52, sidechain_dg_bass: 0.64 },
      drumHits: [
        { track: "SD", step: 14, velocity: 0.72, sub_step: "double" },
        { track: "SD", step: 15, accent: true, velocity: 0.8, sub_step: "flam" },
      ],
      instruction: "Sube SD SnPy, Od.dr y Sidechain (SC) en SOUND SHAPERS para disparar los redobles finales.",
      compactInstruction: "Shapers: SD SnPy + Od.dr + SC",
      confirmLabel: "✓ Baddadan completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("SD")].snappy, base?.sdSnappy, 0.12, 0.78) ||
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.12, 0.46) ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.34),
    },
  },

  // 5. DUB TECHNO -> Singularity (Stephan Bodzin, 2015)
  {
    id: "song-bodzin-singularity",
    kind: "song",
    era: "modern",
    styleId: "dub-techno",
    name: "Singularity",
    artist: "Stephan Bodzin (2015)",
    bpm: 122,
    blurb: "Techno melódico / dub hipnótico: línea analógica estilo Moog y ecos inmersivos",
    presetTagline: "Réplica T-8 · Melodic / Dub Techno (122 BPM) — bajo analógico rolling y delay espacial",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.94 },
        { track: "BD", step: 4, velocity: 0.88 },
        { track: "BD", step: 8, accent: true, velocity: 0.94 },
        { track: "BD", step: 12, velocity: 0.88 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y marca el pulso profundo en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD profundo en 1, 5, 9 y 13",
      confirmLabel: "✓ Pulso Singularity activo",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, velocity: 0.72 },
        { track: "HC", step: 12, accent: true, velocity: 0.78 },
        { track: "SD", step: 12, velocity: 0.64 },
      ],
      instruction: "Activa HAND CLAP atmosférico en 5 y 13 y refuerza el 13 con SNARE DRUM.",
      compactInstruction: "HC 5/13 + SD en 13",
      confirmLabel: "✓ Backbeat hipnótico listo",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 2, velocity: 0.54 },
        { track: "CH", step: 6, velocity: 0.56 },
        { track: "CH", step: 10, velocity: 0.54 },
        { track: "CH", step: 14, velocity: 0.58 },
        { track: "OH", step: 6, velocity: 0.5 },
        { track: "OH", step: 14, velocity: 0.56 },
      ],
      instruction: "Activa CLOSED HIHAT en 3, 7, 11, 15 y OPEN HIHAT suave en 7 y 15.",
      compactInstruction: "CH 3/7/11/15 + OH 7/15",
      confirmLabel: "✓ Textura de hats lista",
    },
    bass: {
      hits: [
        { step: 0, note: 36, accent: true },
        { step: 1, note: 36 },
        { step: 2, note: 39, slide: true },
        { step: 4, note: 43, accent: true },
        { step: 6, note: 46, slide: true },
        { step: 7, note: 43 },
        { step: 8, note: 36, accent: true },
        { step: 9, note: 39 },
        { step: 10, note: 48, accent: true, slide: true },
        { step: 12, note: 43 },
        { step: 14, note: 39, slide: true },
        { step: 15, note: 34 },
      ],
      instruction: "Elige BASS y programa la secuencia analógica hipnótica de Singularity (1-3, 5, 7-11, 13, 15-16).",
      compactInstruction: "BASS: secuencia Moog de Singularity",
      confirmLabel: "✓ Secuencia Singularity activa",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.42, rangeMin: 0.28, rangeMax: 0.66 },
        { knob: "resonance", applyValue: 0.52, rangeMin: 0.36, rangeMax: 0.74 },
        { knob: "env_mod", applyValue: 0.6, rangeMin: 0.42, rangeMax: 0.82 },
      ],
      bass: { cutoff: 0.42, resonance: 0.52, env_mod: 0.6, decay: 0.58 },
      instruction: "Ajusta CUTOFF, RESO y ENV MOD para ese filtro cálido y expresivo estilo Sub 37.",
      compactInstruction: "Ajusta CUTOFF, RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o ENV MOD para que respire la melodía analógica.",
        compactInstruction: "Gira CUTOFF o ENV MOD",
      },
      confirmLabel: "✓ Filtro analógico expresivo",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.58, rangeMin: 0.38, rangeMax: 0.84 },
        { knob: "reverb", applyValue: 0.54, rangeMin: 0.36, rangeMax: 0.82 },
      ],
      fx: { delay_level: 0.58, delay_feedback: 0.62, reverb_level: 0.54, reverb_decay: 0.8 },
      instruction: "Abre generosamente DELAY y REVERB para envolver el sinte en un paisaje épico.",
      compactInstruction: "Sube fuerte DELAY y REVERB",
      knobHint: {
        instruction: "Sube DELAY y REVERB para abrir el paisaje sonoro.",
        compactInstruction: "Sube DELAY y REVERB",
      },
      confirmLabel: "✓ Paisaje espacial activo",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.38 },
        { knob: "bd_decay", applyValue: 0.68, rangeMin: 0.56, rangeMax: 0.86 },
      ],
      drums: { BD: { tune: 0.28, decay: 0.68 }, HC: { tune: 0.4 } },
      instruction: "Baja BD TUNE y alarga BD DECAY en el panel para un bombo oscuro y profundo.",
      compactInstruction: "Baja BD TUNE + sube BD DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY de BASS DRUM hacia graves cálidos.",
        compactInstruction: "Gira BD TUNE o BD DECAY",
      },
      confirmLabel: "✓ Bombo oscuro calibrado",
    },
    altoVariants: {
      tracks: ["TOM", "CH"],
      drumHits: [
        { track: "TOM", step: 3, velocity: 0.58 },
        { track: "TOM", step: 11, velocity: 0.64 },
        { track: "CH", step: 15, velocity: 0.5 },
      ],
      instruction: "Añade toques melódicos de TOM en 4 y 12 y un cierre de CLOSED HIHAT en 16.",
      compactInstruction: "Variante: TOM 4/12 + CH 16",
      confirmLabel: "✓ Detalles hipnóticos añadidos",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "bass_wave_saw"],
      drums: {
        BD: { model: "tr808", decay: 0.72 },
        TOM: { tom_mode: "tom1", delay_send: 0.68, reverb_send: 0.6 },
      },
      bass: { waveform: "saw", delay_send: 0.72, reverb_send: 0.58 },
      instruction: "En SOUND SHAPERS elige BD: TR-808 y confirma 303 SAW para máxima riqueza armónica.",
      compactInstruction: "Shapers: TR-808 + 303 SAW",
      confirmLabel: "✓ Timbre analógico Bodzin listo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" && p.bass.waveform === "saw",
    },
    expertoStudio: {
      shaperTargets: ["delay_sync", "sidechain"],
      fx: {
        delay_sync: true,
        delay_division: 8,
        delay_feedback: 0.64,
        delay_reverb_send: 0.58,
        sidechain_depth: 0.46,
        sidechain_dg_bass: 0.52,
        sidechain_dg_fx: 0.54,
      },
      instruction: "Activa d.Syn (8d) y sube Sidechain (SC) en SOUND SHAPERS para que el eco respire con el bombo.",
      compactInstruction: "Shapers: d.Syn + SC inmersivo",
      confirmLabel: "✓ Singularity completo",
      check: (p, base?: ShaperBaseline) =>
        p.fx.delay_sync !== base?.delaySync ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.3),
    },
  },

  // 6. DETROIT TECHNO -> Doppler (Charlotte de Witte, 2021)
  {
    id: "song-charlotte-doppler",
    kind: "song",
    era: "modern",
    styleId: "detroit-techno",
    name: "Doppler",
    artist: "Charlotte de Witte (2021)",
    bpm: 140,
    blurb: "Peak-time KNTXT a 140 BPM: 909 incansable, toms hipnóticos y 303 tenso",
    presetTagline: "Réplica T-8 · Peak-Time Techno (140 BPM) — 909 afilado, toms y riff 303 con overdrive",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 1.0 },
        { track: "BD", step: 4, velocity: 0.94 },
        { track: "BD", step: 8, accent: true, velocity: 1.0 },
        { track: "BD", step: 12, velocity: 0.94 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava el 909 peak-time en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD peak-time en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Doppler activo",
    },
    backbeat: {
      tracks: ["TOM", "HC"],
      hits: [
        { track: "TOM", step: 2, velocity: 0.74 },
        { track: "TOM", step: 6, velocity: 0.7 },
        { track: "TOM", step: 10, accent: true, velocity: 0.82 },
        { track: "TOM", step: 14, velocity: 0.76 },
        { track: "HC", step: 4, accent: true, velocity: 0.84 },
        { track: "HC", step: 12, accent: true, velocity: 0.86 },
      ],
      instruction: "Activa TOM hipnótico en 3, 7, 11, 15 y HAND CLAP seco en 5 y 13.",
      compactInstruction: "TOM 3/7/11/15 + HC 5/13",
      confirmLabel: "✓ Toms y clap KNTXT activos",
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
          velocity: step % 2 === 0 ? 0.58 : 0.44,
        })),
      ],
      instruction: "Activa OPEN HIHAT afilado en 3, 7, 11, 15 y CLOSED HIHAT continuo en los 16 pasos.",
      compactInstruction: "OH 3/7/11/15 + CH 16 pasos",
      confirmLabel: "✓ Hats peak-time en marcha",
    },
    bass: {
      hits: [
        { step: 0, note: 33, accent: true },
        { step: 2, note: 33, slide: true },
        { step: 3, note: 36, accent: true },
        { step: 5, note: 33 },
        { step: 6, note: 40, accent: true, slide: true },
        { step: 8, note: 33, accent: true },
        { step: 10, note: 39 },
        { step: 11, note: 36, accent: true, slide: true },
        { step: 14, note: 34, accent: true },
        { step: 15, note: 33 },
      ],
      instruction: "Elige BASS y programa el riff tenso y oscuro de Doppler (1, 3, 4, 6, 7, 9, 11, 12, 15 y 16).",
      compactInstruction: "BASS: riff tenso de Doppler",
      confirmLabel: "✓ Riff 303 de Doppler activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.56, rangeMin: 0.42, rangeMax: 0.82 },
        { knob: "resonance", applyValue: 0.8, rangeMin: 0.64, rangeMax: 0.94 },
        { knob: "env_mod", applyValue: 0.84, rangeMin: 0.66, rangeMax: 0.96 },
      ],
      bass: { cutoff: 0.56, resonance: 0.8, env_mod: 0.84, decay: 0.44, accent_amount: 0.9 },
      instruction: "Sube RESO, ENV MOD y CUTOFF para la tensión resonante de festival.",
      compactInstruction: "RESO + ENV MOD + CUTOFF",
      knobHint: {
        instruction: "Gira RESO o CUTOFF del 303 para tensar el riff.",
        compactInstruction: "Gira RESO o CUTOFF",
      },
      confirmLabel: "✓ Tensión resonante lista",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.36, rangeMin: 0.2, rangeMax: 0.62 },
        { knob: "reverb", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.6 },
      ],
      fx: { delay_level: 0.36, delay_feedback: 0.5, reverb_level: 0.34, reverb_decay: 0.68 },
      instruction: "Sube DELAY y REVERB para darle profundidad de gran escenario techno.",
      compactInstruction: "Sube DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB para expandir el loop.",
        compactInstruction: "Gira DELAY o REVERB",
      },
      confirmLabel: "✓ Espacio KNTXT listo",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.36, rangeMin: 0.22, rangeMax: 0.44 },
        { knob: "tom_tune", applyValue: 0.58, rangeMin: 0.46, rangeMax: 0.78 },
      ],
      drums: { BD: { tune: 0.36, decay: 0.62 }, TOM: { tune: 0.58 }, OH: { decay: 0.46 } },
      instruction: "Ajusta BD TUNE y TOM TUNE en el panel para clavar el balance de pista.",
      compactInstruction: "Ajusta BD TUNE y TOM TUNE",
      knobHint: {
        instruction: "Gira TUNE de BASS DRUM o TOM en el panel frontal.",
        compactInstruction: "Gira BD TUNE o TOM TUNE",
      },
      confirmLabel: "✓ Balance de pista calibrado",
    },
    altoVariants: {
      tracks: ["SD", "BD"],
      drumHits: [
        { track: "SD", step: 14, velocity: 0.64 },
        { track: "SD", step: 15, accent: true, velocity: 0.8 },
        { track: "BD", step: 15, velocity: 0.7 },
      ],
      instruction: "Añade remate peak-time: doble SNARE en 15-16 y un bombo de empuje en 16.",
      compactInstruction: "Variante: SD 15/16 + BD 16",
      confirmLabel: "✓ Remate peak-time listo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "tom_mid", "bass_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.44 },
        TOM: { tom_mode: "tom2" },
      },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.72 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909, elige tON2 (MID) y activa BASS Od.On.",
      compactInstruction: "Shapers: TR-909 + tON2 + BASS Od.On",
      confirmLabel: "✓ Motor peak-time activo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" &&
        p.kit.voices[trackIndex("TOM")].tom_mode === "tom2" &&
        p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["shaper_character", "sidechain"],
      drums: { BD: { attack: 0.88 }, TOM: { color: 0.72 } },
      fx: { overdrive_drive: 0.64, sidechain_depth: 0.56, sidechain_dg_bass: 0.66, delay_sync: true },
      instruction: "Sube BD AtK, Od.dr y Sidechain (SC) en SOUND SHAPERS para el golpe final de Doppler.",
      compactInstruction: "Shapers: BD AtK + Od.dr + SC",
      confirmLabel: "✓ Doppler completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12) ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.14, 0.38),
    },
  },

  // 7. MINIMAL TECHNO -> Purple Noise (Boris Brejcha, 2015)
  {
    id: "song-brejcha-purple-noise",
    kind: "song",
    era: "modern",
    styleId: "minimal-techno",
    name: "Purple Noise",
    artist: "Boris Brejcha (2015)",
    bpm: 125,
    blurb: "High-Tech Minimal: bombo quirúrgico, claps secos y bajo rolling 16avo con saltos",
    presetTagline: "Réplica T-8 · High-Tech Minimal (125 BPM) — bajo rolling 16avo y precisión quirúrgica",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.96 },
        { track: "BD", step: 4, velocity: 0.9 },
        { track: "BD", step: 8, accent: true, velocity: 0.96 },
        { track: "BD", step: 12, velocity: 0.9 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y clava el pulso High-Tech Minimal en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD quirúrgico en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Purple Noise activo",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.84 },
        { track: "HC", step: 12, accent: true, velocity: 0.86 },
        { track: "SD", step: 4, velocity: 0.62 },
        { track: "SD", step: 12, velocity: 0.64 },
      ],
      instruction: "Activa HAND CLAP y SNARE DRUM muy secos en los pasos 5 y 13.",
      compactInstruction: "HC + SD secos en 5 y 13",
      confirmLabel: "✓ Backbeat minimal listo",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 0, velocity: 0.5 },
        { track: "CH", step: 2, velocity: 0.62 },
        { track: "CH", step: 4, velocity: 0.5 },
        { track: "CH", step: 6, velocity: 0.62 },
        { track: "CH", step: 8, velocity: 0.5 },
        { track: "CH", step: 10, velocity: 0.62 },
        { track: "CH", step: 12, velocity: 0.5 },
        { track: "CH", step: 14, velocity: 0.64 },
        { track: "OH", step: 2, velocity: 0.58 },
        { track: "OH", step: 10, velocity: 0.6 },
      ],
      instruction: "Activa CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15) y OPEN HIHAT seco en 3 y 11.",
      compactInstruction: "CH impares + OH en 3 y 11",
      confirmLabel: "✓ Hats High-Tech activos",
    },
    bass: {
      hits: [
        { step: 1, note: 33 },
        { step: 2, note: 33, accent: true },
        { step: 3, note: 45 },
        { step: 5, note: 33 },
        { step: 6, note: 36, accent: true },
        { step: 7, note: 40 },
        { step: 9, note: 33 },
        { step: 10, note: 33, accent: true },
        { step: 11, note: 43, slide: true },
        { step: 13, note: 36 },
        { step: 14, note: 31, accent: true },
        { step: 15, note: 33 },
      ],
      instruction: "Elige BASS y programa el rolling minimal de Purple Noise entre bombos (2-4, 6-8, 10-12, 14-16).",
      compactInstruction: "BASS: rolling 16avo de Purple Noise",
      confirmLabel: "✓ Bajo Purple Noise activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "decay", applyValue: 0.28, rangeMin: 0.16, rangeMax: 0.42 },
        { knob: "cutoff", applyValue: 0.46, rangeMin: 0.32, rangeMax: 0.68 },
        { knob: "env_mod", applyValue: 0.68, rangeMin: 0.5, rangeMax: 0.88 },
      ],
      bass: { cutoff: 0.46, resonance: 0.44, decay: 0.28, env_mod: 0.68, accent_amount: 0.78 },
      instruction: "Acorta DECAY y abre CUTOFF + ENV MOD para el plink elástico característico de Brejcha.",
      compactInstruction: "DECAY corto + CUTOFF y ENV MOD",
      knobHint: {
        instruction: "Gira DECAY hacia corto y abre ENV MOD para definir cada salto.",
        compactInstruction: "Gira DECAY y ENV MOD",
      },
      confirmLabel: "✓ Bajo High-Tech definido",
    },
    medioFx: {
      knobGoals: [
        { knob: "delay", applyValue: 0.26, rangeMin: 0.14, rangeMax: 0.48 },
        { knob: "reverb", applyValue: 0.2, rangeMin: 0.08, rangeMax: 0.42 },
      ],
      fx: { delay_level: 0.26, delay_feedback: 0.36, reverb_level: 0.2 },
      instruction: "Sube un toque limpio de DELAY y REVERB sin perder la nitidez minimal.",
      compactInstruction: "Toque nítido de DELAY y REVERB",
      knobHint: {
        instruction: "Gira DELAY o REVERB suavemente para dar aire estéreo.",
        compactInstruction: "Ajuste fino de DELAY/REVERB",
      },
      confirmLabel: "✓ Aire High-Tech listo",
    },
    altoKit: {
      selectTrack: "CH",
      knobGoals: [
        { knob: "ch_decay", applyValue: 0.14, rangeMin: 0.05, rangeMax: 0.24 },
        { knob: "bd_decay", applyValue: 0.38, rangeMin: 0.24, rangeMax: 0.5 },
      ],
      drums: { CH: { decay: 0.14 }, BD: { decay: 0.38, tune: 0.46 } },
      instruction: "Recorta CH DECAY y BD DECAY en el panel para lograr el clic limpio High-Tech Minimal.",
      compactInstruction: "Recorta CH DECAY y BD DECAY",
      knobHint: {
        instruction: "Baja DECAY de CLOSED HIHAT o BASS DRUM.",
        compactInstruction: "Baja CH DECAY o BD DECAY",
      },
      confirmLabel: "✓ Transientes quirúrgicos",
    },
    altoVariants: {
      tracks: ["TOM", "HC"],
      drumHits: [
        { track: "TOM", step: 7, velocity: 0.62 },
        { track: "TOM", step: 15, accent: true, velocity: 0.72 },
        { track: "HC", step: 15, velocity: 0.54 },
      ],
      instruction: "Añade micro-acentos de TOM en 8 y 16 y un toque sutil de HAND CLAP en 16.",
      compactInstruction: "Variante: TOM 8/16 + HC 16",
      confirmLabel: "✓ Micro-acentos activos",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bass_wave_saw"],
      drums: { BD: { model: "tr909" }, HC: { hc_mode: "hand_clap" } },
      bass: { waveform: "saw", delay_send: 0.38 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909 y 303 SAW para el brillo cortante del bajo.",
      compactInstruction: "Shapers: TR-909 + 303 SAW",
      confirmLabel: "✓ Timbre High-Tech listo",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" && p.bass.waveform === "saw",
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "shaper_character"],
      drums: { BD: { attack: 0.84 }, HC: { color: 0.7 } },
      fx: {
        sidechain_depth: 0.58,
        sidechain_dg_bass: 0.72,
        delay_sync: true,
        delay_feedback: 0.34,
      },
      instruction: "Sube Sidechain (SC) limpio y BD AtK en SOUND SHAPERS para que el rolling rebote.",
      compactInstruction: "Shapers: SC limpio + BD AtK",
      confirmLabel: "✓ Purple Noise completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.14, 0.38) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },

  // 8. SYNTHWAVE / ITALO -> Innerbloom (RÜFÜS DU SOL, 2015)
  {
    id: "song-rufus-innerbloom",
    kind: "song",
    era: "modern",
    styleId: "synthwave-italo",
    name: "Innerbloom",
    artist: "RÜFÜS DU SOL (2015)",
    bpm: 122,
    blurb: "Pulso melódico emotivo: arpegio hipnótico en Sol menor / Mi♭ con reverb panorámica",
    presetTagline: "Réplica T-8 · Melodic Synth (122 BPM) — arpegio analógico en Gm/Eb y espacio cinematográfico",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 0.92 },
        { track: "BD", step: 4, velocity: 0.86 },
        { track: "BD", step: 8, accent: true, velocity: 0.92 },
        { track: "BD", step: 12, velocity: 0.86 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y marca el pulso cálido 4/4 en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD cálido en 1, 5, 9 y 13",
      confirmLabel: "✓ Pulso Innerbloom activo",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, velocity: 0.74 },
        { track: "HC", step: 12, accent: true, velocity: 0.8 },
        { track: "SD", step: 4, velocity: 0.62 },
        { track: "SD", step: 12, velocity: 0.66 },
      ],
      instruction: "Combina HAND CLAP y SNARE DRUM suaves en los pasos 5 y 13.",
      compactInstruction: "HC + SD cálidos en 5 y 13",
      confirmLabel: "✓ Backbeat emotivo listo",
    },
    hats: {
      tracks: ["CH", "OH"],
      hits: [
        { track: "CH", step: 0, velocity: 0.52 },
        { track: "CH", step: 2, velocity: 0.6 },
        { track: "CH", step: 4, velocity: 0.52 },
        { track: "CH", step: 6, velocity: 0.6 },
        { track: "CH", step: 8, velocity: 0.52 },
        { track: "CH", step: 10, velocity: 0.6 },
        { track: "CH", step: 12, velocity: 0.52 },
        { track: "CH", step: 14, velocity: 0.62 },
        { track: "OH", step: 2, velocity: 0.56 },
        { track: "OH", step: 10, velocity: 0.58 },
        { track: "OH", step: 14, velocity: 0.64 },
      ],
      instruction: "Activa CLOSED HIHAT en impares (1, 3, 5, 7, 9, 11, 13, 15) y OPEN HIHAT en 3, 11 y 15.",
      compactInstruction: "CH impares + OH en 3, 11 y 15",
      confirmLabel: "✓ Hats atmosféricos activos",
    },
    bass: {
      hits: [
        { step: 0, note: 31, accent: true },
        { step: 2, note: 38 },
        { step: 3, note: 43, slide: true },
        { step: 4, note: 31 },
        { step: 6, note: 38, accent: true },
        { step: 8, note: 39, accent: true },
        { step: 10, note: 46 },
        { step: 11, note: 43, slide: true },
        { step: 12, note: 34, accent: true },
        { step: 14, note: 41 },
        { step: 15, note: 38 },
      ],
      instruction: "Elige BASS y programa el arpegio emotivo en Gm/Eb (1, 3, 4, 5, 7, 9, 11, 12, 13, 15 y 16).",
      compactInstruction: "BASS: arpegio emotivo Innerbloom",
      confirmLabel: "✓ Arpegio Innerbloom activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.48, rangeMin: 0.34, rangeMax: 0.72 },
        { knob: "env_mod", applyValue: 0.58, rangeMin: 0.42, rangeMax: 0.8 },
        { knob: "decay", applyValue: 0.54, rangeMin: 0.38, rangeMax: 0.74 },
      ],
      bass: { cutoff: 0.48, resonance: 0.38, decay: 0.54, env_mod: 0.58 },
      instruction: "Abre suavemente CUTOFF, ENV MOD y DECAY para un sinte cálido y cinematográfico.",
      compactInstruction: "CUTOFF + ENV MOD + DECAY cálido",
      knobHint: {
        instruction: "Gira CUTOFF o DECAY del Bass para redondear el arpegio.",
        compactInstruction: "Gira CUTOFF o DECAY",
      },
      confirmLabel: "✓ Timbre analógico emotivo",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.58, rangeMin: 0.38, rangeMax: 0.86 },
        { knob: "delay", applyValue: 0.46, rangeMin: 0.28, rangeMax: 0.74 },
      ],
      fx: { reverb_level: 0.58, reverb_decay: 0.82, delay_level: 0.46, delay_feedback: 0.52 },
      instruction: "Sube fuerte REVERB panorámica y DELAY estéreo para la atmósfera soñadora de Innerbloom.",
      compactInstruction: "Sube fuerte REVERB y DELAY",
      knobHint: {
        instruction: "Sube REVERB y DELAY para abrir el horizonte emotivo.",
        compactInstruction: "Sube REVERB y DELAY",
      },
      confirmLabel: "✓ Atmósfera soñadora lista",
    },
    altoKit: {
      selectTrack: "SD",
      knobGoals: [
        { knob: "sd_decay", applyValue: 0.56, rangeMin: 0.42, rangeMax: 0.74 },
        { knob: "oh_decay", applyValue: 0.52, rangeMin: 0.38, rangeMax: 0.7 },
      ],
      drums: { SD: { decay: 0.56, tune: 0.44 }, OH: { decay: 0.52 }, BD: { tune: 0.4, decay: 0.58 } },
      instruction: "Alarga SD DECAY y OH DECAY en el panel para una batería suave y orgánica.",
      compactInstruction: "Ajusta SD DECAY y OH DECAY",
      knobHint: {
        instruction: "Gira DECAY de SNARE DRUM o OPEN HIHAT.",
        compactInstruction: "Gira SD DECAY o OH DECAY",
      },
      confirmLabel: "✓ Batería orgánica calibrada",
    },
    altoVariants: {
      tracks: ["TOM", "CH"],
      drumHits: [
        { track: "TOM", step: 14, velocity: 0.64 },
        { track: "TOM", step: 15, accent: true, velocity: 0.74 },
        { track: "CH", step: 1, velocity: 0.42 },
        { track: "CH", step: 9, velocity: 0.42 },
      ],
      instruction: "Añade textura sutil con CLOSED HIHAT en 2 y 10 y un fill suave de TOM en 15 y 16.",
      compactInstruction: "Variante: CH 2/10 + TOM 15/16",
      confirmLabel: "✓ Textura orgánica completada",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_808", "bass_wave_saw"],
      drums: { BD: { model: "tr808" }, SD: { reverb_send: 0.74 } },
      bass: { waveform: "saw", delay_send: 0.7, reverb_send: 0.64 },
      instruction: "En SOUND SHAPERS selecciona BD: TR-808 y confirma 303 SAW para calidez analógica pura.",
      compactInstruction: "Shapers: TR-808 + 303 SAW",
      confirmLabel: "✓ Calidez analógica lista",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr808" && p.bass.waveform === "saw",
    },
    expertoStudio: {
      shaperTargets: ["delay_sync", "sidechain"],
      fx: {
        delay_sync: true,
        delay_division: 8,
        delay_feedback: 0.56,
        delay_reverb_send: 0.62,
        sidechain_depth: 0.44,
        sidechain_dg_bass: 0.54,
        sidechain_dg_fx: 0.48,
      },
      instruction: "Activa d.Syn estéreo y sube Sidechain (SC) en SOUND SHAPERS para el pulso hipnótico final.",
      compactInstruction: "Shapers: d.Syn + SC emotivo",
      confirmLabel: "✓ Innerbloom completo",
      check: (p, base?: ShaperBaseline) =>
        p.fx.delay_sync !== base?.delaySync ||
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.12, 0.28),
    },
  },

  // 9. HARD TECHNO -> Legacy (Sara Landry, 2023)
  {
    id: "song-sara-legacy",
    kind: "song",
    era: "modern",
    styleId: "hard-techno",
    name: "Legacy",
    artist: "Sara Landry (2023)",
    bpm: 150,
    blurb: "Hard Techno brutal a 150 BPM: 909 distorsionado, rumble oscuro y tensión demoníaca",
    presetTagline: "Réplica T-8 · Hard Techno (150 BPM) — 909 con overdrive, rumble 303 y sidechain extremo",
    bd: {
      hits: [
        { track: "BD", step: 0, accent: true, velocity: 1.0 },
        { track: "BD", step: 4, accent: true, velocity: 0.98 },
        { track: "BD", step: 8, accent: true, velocity: 1.0 },
        { track: "BD", step: 12, accent: true, velocity: 0.98 },
      ],
      instruction: "Pulsa PLAY (▶), elige BASS DRUM y dispara el martillo 909 a 150 BPM en 1, 5, 9 y 13.",
      compactInstruction: "▶ PLAY + BD brutal en 1, 5, 9 y 13",
      confirmLabel: "✓ Bombo Legacy a 150 BPM",
    },
    backbeat: {
      tracks: ["HC", "SD"],
      hits: [
        { track: "HC", step: 4, accent: true, velocity: 0.92 },
        { track: "HC", step: 12, accent: true, velocity: 0.94 },
        { track: "SD", step: 4, velocity: 0.8 },
        { track: "SD", step: 12, accent: true, velocity: 0.86 },
      ],
      instruction: "Activa HAND CLAP metálico y SNARE DRUM duros en los pasos 5 y 13.",
      compactInstruction: "HC + SD metálicos en 5 y 13",
      confirmLabel: "✓ Backbeat industrial activo",
    },
    hats: {
      tracks: ["OH", "CH"],
      hits: [
        { track: "OH", step: 2, accent: true, velocity: 0.9 },
        { track: "OH", step: 6, velocity: 0.84 },
        { track: "OH", step: 10, accent: true, velocity: 0.9 },
        { track: "OH", step: 14, accent: true, velocity: 0.92 },
        { track: "CH", step: 0, velocity: 0.66 },
        { track: "CH", step: 4, velocity: 0.66 },
        { track: "CH", step: 8, velocity: 0.66 },
        { track: "CH", step: 12, velocity: 0.66 },
      ],
      instruction: "Activa OPEN HIHAT abrasivos en contratiempos (3, 7, 11, 15) y CLOSED HIHAT en 1, 5, 9 y 13.",
      compactInstruction: "OH abrasivos 3/7/11/15 + CH 1/5/9/13",
      confirmLabel: "✓ Hats abrasivos en marcha",
    },
    bass: {
      hits: [
        { step: 1, note: 28, accent: true },
        { step: 2, note: 28, slide: true },
        { step: 3, note: 29, accent: true },
        { step: 5, note: 28 },
        { step: 6, note: 31, accent: true, slide: true },
        { step: 7, note: 28 },
        { step: 9, note: 28, accent: true },
        { step: 10, note: 28, slide: true },
        { step: 11, note: 29, accent: true },
        { step: 13, note: 28 },
        { step: 14, note: 34, accent: true, slide: true },
        { step: 15, note: 28 },
      ],
      instruction: "Elige BASS y programa el sub-rumble oscuro de Legacy entre cada bombo (2-4, 6-8, 10-12, 14-16).",
      compactInstruction: "BASS: rumble oscuro de Legacy",
      confirmLabel: "✓ Rumble Legacy activo",
    },
    medioSynth: {
      knobGoals: [
        { knob: "cutoff", applyValue: 0.32, rangeMin: 0.18, rangeMax: 0.52 },
        { knob: "resonance", applyValue: 0.78, rangeMin: 0.6, rangeMax: 0.94 },
        { knob: "env_mod", applyValue: 0.84, rangeMin: 0.64, rangeMax: 0.96 },
      ],
      bass: { cutoff: 0.32, resonance: 0.78, env_mod: 0.84, decay: 0.64, accent_amount: 0.94 },
      instruction: "Mantén CUTOFF oscuro y sube RESO + ENV MOD para un rumble subterráneo agresivo.",
      compactInstruction: "CUTOFF oscuro + RESO y ENV MOD",
      knobHint: {
        instruction: "Gira CUTOFF o RESO del 303 para afilar el rumble oscuro.",
        compactInstruction: "Gira CUTOFF o RESO (303)",
      },
      confirmLabel: "✓ Rumble agresivo listo",
    },
    medioFx: {
      knobGoals: [
        { knob: "reverb", applyValue: 0.46, rangeMin: 0.28, rangeMax: 0.74 },
        { knob: "delay", applyValue: 0.34, rangeMin: 0.18, rangeMax: 0.6 },
      ],
      fx: { reverb_level: 0.46, reverb_decay: 0.78, delay_level: 0.34, delay_feedback: 0.52 },
      instruction: "Sube REVERB cavernosa y DELAY para el aura ritual de warehouse.",
      compactInstruction: "Sube REVERB cavernosa y DELAY",
      knobHint: {
        instruction: "Gira REVERB o DELAY para expandir la presión industrial.",
        compactInstruction: "Gira REVERB o DELAY",
      },
      confirmLabel: "✓ Presión de warehouse lista",
    },
    altoKit: {
      selectTrack: "BD",
      knobGoals: [
        { knob: "bd_tune", applyValue: 0.3, rangeMin: 0.16, rangeMax: 0.4 },
        { knob: "bd_decay", applyValue: 0.78, rangeMin: 0.64, rangeMax: 0.94 },
      ],
      drums: { BD: { tune: 0.3, decay: 0.78 }, HC: { tune: 0.66 }, OH: { decay: 0.42 } },
      instruction: "Baja BD TUNE y alarga BD DECAY en el panel para un sub-golpe demoledor.",
      compactInstruction: "Baja BD TUNE + sube BD DECAY",
      knobHint: {
        instruction: "Gira TUNE o DECAY de BASS DRUM para máxima contundencia.",
        compactInstruction: "Gira BD TUNE o BD DECAY",
      },
      confirmLabel: "✓ Sub-golpe calibrado",
    },
    altoVariants: {
      tracks: ["TOM", "BD"],
      drumHits: [
        { track: "TOM", step: 7, velocity: 0.78 },
        { track: "TOM", step: 15, accent: true, velocity: 0.88 },
        { track: "BD", step: 14, velocity: 0.76 },
        { track: "BD", step: 15, accent: true, velocity: 0.9 },
      ],
      instruction: "Suma el remate brutal: TOM en 8 y 16 más doble BASS DRUM en 15 y 16.",
      compactInstruction: "Variante: TOM 8/16 + BD 15/16",
      confirmLabel: "✓ Remate brutal activo",
    },
    expertoVoices: {
      shaperTargets: ["bd_model_909", "bd_od", "hc_noise_tom", "bass_od"],
      drums: {
        BD: { model: "tr909", overdrive_on: true, overdrive_send: 0.84 },
        HC: { hc_mode: "noise_tom" },
      },
      bass: { waveform: "saw", overdrive_on: true, overdrive_send: 0.82 },
      instruction: "En SOUND SHAPERS confirma BD: TR-909, cambia HC a NOISE TOM y activa BD Od.On + BASS Od.On.",
      compactInstruction: "Shapers: TR-909 + NOISE TOM + Od.On",
      confirmLabel: "✓ Distorsión Hard Techno activa",
      check: (p) =>
        p.kit.voices[trackIndex("BD")].model === "tr909" &&
        p.kit.voices[trackIndex("BD")].overdrive_on &&
        p.bass.overdrive_on,
    },
    expertoStudio: {
      shaperTargets: ["sidechain", "shaper_character"],
      drums: { BD: { attack: 0.94 }, SD: { snappy: 0.9 } },
      fx: {
        overdrive_drive: 0.86,
        sidechain_depth: 0.78,
        sidechain_dg_bass: 0.88,
        sidechain_dg_fx: 0.66,
        delay_sync: true,
      },
      instruction: "Lleva Sidechain (SC), Od.dr y BD AtK al límite en SOUND SHAPERS para el acabado Legacy.",
      compactInstruction: "Shapers: SC extremo + Od.dr + BD AtK",
      confirmLabel: "✓ Legacy completo",
      check: (p, base?: ShaperBaseline) =>
        shaperDelta(p.fx.sidechain_depth, base?.sidechainDepth, 0.14, 0.5) ||
        shaperDelta(p.fx.overdrive_drive, base?.odDrive, 0.14, 0.6) ||
        shaperDelta(p.kit.voices[trackIndex("BD")].attack, base?.bdAttack, 0.12),
    },
  },
];
