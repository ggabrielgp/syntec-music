import {
  createEmptyPattern,
  normalizePattern,
  trackIndex,
  type DrumTrack,
  type Pattern,
  type SelectedTrack,
} from "../types/t8.ts";

export type HowItWorksDeckMode = "STEP" | "KYBD" | "PATTERN" | "STEPLOOP";

export type HowItWorksId =
  | "volume"
  | "tempo"
  | "shift"
  | "pattern"
  | "play"
  | "rec"
  | "bd_level"
  | "bd_tune"
  | "bd_decay"
  | "bd_track"
  | "sd_level"
  | "sd_tune"
  | "sd_decay"
  | "sd_track"
  | "hctom_level"
  | "hctom_tune"
  | "hc_track"
  | "tom_track"
  | "hat_level"
  | "hat_decay"
  | "ch_track"
  | "oh_track"
  | "bass_level"
  | "bass_cutoff"
  | "bass_pitch"
  | "bass_reso"
  | "bass_decay"
  | "bass_env_mod"
  | "bass_track"
  | "kybd"
  | "delay"
  | "reverb"
  | "accent"
  | "step_keys"
  | "shift_exit_enter"
  | "shift_shuffle"
  | "shift_last"
  | "shift_step_pages"
  | "shift_fill"
  | "shift_random"
  | "shift_clear"
  | "shift_fx_toggle"
  | "shift_menu"
  | "shift_write";

export interface HowItWorksDemoDeck {
  selectedTrack?: SelectedTrack;
  col4Track?: "HC" | "TOM";
  col5Track?: "CH" | "OH";
  page?: 0 | 1;
  accentMode?: boolean;
  deckMode?: HowItWorksDeckMode;
  shiftHeld?: boolean;
  recMode?: boolean;
}

export interface HowItWorksDemo {
  before: Pattern;
  after: Pattern;
  bpm: number;
  beforeDeck?: HowItWorksDemoDeck;
  afterDeck?: HowItWorksDemoDeck;
}

export interface HowItWorksItem {
  id: HowItWorksId;
  label: string;
  category: string;
  summary: string;
  howToUse: string;
  demoTitle: string;
  beforeLabel: string;
  afterLabel: string;
  beforeHint: string;
  afterHint: string;
  buildDemo: () => HowItWorksDemo;
}

export interface HowItWorksSnapshot {
  patternIndex: number;
  pattern: Pattern;
  bpm: number;
  playing: boolean;
  selectedTrack: SelectedTrack;
  col4Track: "HC" | "TOM";
  col5Track: "CH" | "OH";
  page: 0 | 1;
  deckMode: HowItWorksDeckMode;
  accentMode: boolean;
  shiftHeld: boolean;
  recMode: boolean;
}

export function cloneHowItWorksPattern(pattern: Pattern): Pattern {
  return normalizePattern(structuredClone(pattern));
}

export function createHowItWorksSnapshot(input: HowItWorksSnapshot): HowItWorksSnapshot {
  return {
    ...input,
    pattern: cloneHowItWorksPattern(input.pattern),
  };
}

function setDrumSteps(
  pat: Pattern,
  track: DrumTrack,
  steps: number[],
  opts?: { accentSteps?: number[]; velocity?: number }
): void {
  const row = pat.drum_steps[trackIndex(track)];
  const accentSet = new Set(opts?.accentSteps ?? []);
  for (const s of steps) {
    if (s >= 0 && s < 32) {
      row[s].active = true;
      row[s].accent = accentSet.has(s);
      if (opts?.velocity !== undefined) {
        row[s].velocity = opts.velocity;
      }
    }
  }
}

function setBassLine(
  pat: Pattern,
  entries: ReadonlyArray<readonly [number, number, boolean?, boolean?]>
): void {
  for (const [step, note, accent = false, slide = false] of entries) {
    if (step >= 0 && step < 32) {
      pat.bass_steps[step] = {
        active: true,
        note,
        accent,
        slide,
        probability: 100,
        gate: slide ? 0.95 : 0.55,
        tie: false,
      };
    }
  }
}

function makeSimpleGroove(
  name: string,
  opts?: {
    bpm?: number;
    withSnare?: boolean;
    withHat?: boolean;
    withBass?: boolean;
    dry?: boolean;
  }
): Pattern {
  const pat = createEmptyPattern(name);
  pat.bpm = opts?.bpm ?? 120;
  pat.shuffle = 0;
  pat.last_step = 16;
  pat.bass_last_step = 16;
  pat.motion_enabled = false;

  if (opts?.dry !== false) {
    pat.fx.delay_level = 0;
    pat.fx.reverb_level = 0;
  }
  pat.fx.master_volume = 0.85;

  setDrumSteps(pat, "BD", [0, 4, 8, 12]);
  if (opts?.withSnare !== false) {
    setDrumSteps(pat, "SD", [4, 12]);
  }
  if (opts?.withHat !== false) {
    setDrumSteps(pat, "CH", [0, 2, 4, 6, 8, 10, 12, 14]);
  }
  if (opts?.withBass) {
    pat.bass.cutoff = 0.42;
    pat.bass.resonance = 0.52;
    pat.bass.decay = 0.45;
    pat.bass.env_mod = 0.58;
    setBassLine(pat, [
      [0, 36, false, false],
      [3, 36, false, false],
      [6, 39, false, false],
      [8, 43, false, false],
      [11, 41, false, false],
      [14, 39, false, false],
    ]);
  }

  return normalizePattern(pat);
}

function makePair(
  name: string,
  bpm: number,
  configure: (before: Pattern, after: Pattern) => void,
  decks?: { beforeDeck?: HowItWorksDemoDeck; afterDeck?: HowItWorksDemoDeck },
  baseOpts?: { withSnare?: boolean; withHat?: boolean; withBass?: boolean; dry?: boolean }
): HowItWorksDemo {
  const before = makeSimpleGroove(`${name} · Antes`, { bpm, ...baseOpts });
  const after = cloneHowItWorksPattern(before);
  after.name = `${name} · Después`;
  configure(before, after);
  return {
    before: normalizePattern(before),
    after: normalizePattern(after),
    bpm,
    beforeDeck: decks?.beforeDeck,
    afterDeck: decks?.afterDeck,
  };
}

export const HOW_IT_WORKS_CATALOG: readonly HowItWorksItem[] = [
  {
    id: "volume",
    label: "VOLUME",
    category: "Salida general",
    summary: "Controla el volumen maestro de toda la mezcla: batería, bajo TB-303 y efectos.",
    howToUse: "Arrastra hacia arriba o abajo para ajustar el nivel general. Haz doble clic para volver al valor por defecto.",
    demoTitle: "Nivel de salida maestro",
    beforeLabel: "Volumen bajo",
    afterLabel: "Volumen óptimo",
    beforeHint: "La mezcla completa suena muy suave (35%).",
    afterHint: "La misma pista recupera presencia completa (92%).",
    buildDemo: () =>
      makePair(
        "Volume",
        120,
        (before, after) => {
          before.fx.master_volume = 0.35;
          after.fx.master_volume = 0.92;
        },
        {
          beforeDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
          afterDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
        },
        { withBass: true }
      ),
  },
  {
    id: "tempo",
    label: "TEMPO / VALUE",
    category: "Transporte",
    summary: "Ajusta la velocidad del patrón en BPM (pulsos por minuto). Con SHIFT ajusta el Shuffle.",
    howToUse: "Gira esta perilla para acelerar o frenar el groove. En modo PATTERN controla la probabilidad global.",
    demoTitle: "Cambio de velocidad (BPM)",
    beforeLabel: "96 BPM (lento)",
    afterLabel: "136 BPM (enérgico)",
    beforeHint: "El mismo ritmo camina lento y relajado a 96 BPM.",
    afterHint: "Al subir a 136 BPM se vuelve un groove electrónico rápido.",
    buildDemo: () =>
      makePair(
        "Tempo",
        120,
        (before, after) => {
          before.bpm = 96;
          after.bpm = 136;
        },
        {
          beforeDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
          afterDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
        },
        { withBass: true }
      ),
  },
  {
    id: "shift",
    label: "SHIFT",
    category: "Transporte",
    summary: "Activa las funciones secundarias impresas debajo de las teclas 1–16 y permite silenciar pistas.",
    howToUse: "Activa SHIFT y luego pulsa un botón de pista para silenciarla (MUTE) o una tecla 1–16 para lanzar Shuffle, Fill, Random o Clear.",
    demoTitle: "Silenciar pista con SHIFT + TRACK",
    beforeLabel: "Todas las pistas activas",
    afterLabel: "Bajo silenciado (MUTE)",
    beforeHint: "Escuchas batería y línea de bajo sonando juntas.",
    afterHint: "Con SHIFT + BASS el bajo queda en mute y solo queda la batería.",
    buildDemo: () =>
      makePair(
        "Shift Mute",
        122,
        (before, after) => {
          before.bass.muted = false;
          after.bass.muted = true;
        },
        {
          beforeDeck: { selectedTrack: "BASS", shiftHeld: false, deckMode: "STEP" },
          afterDeck: { selectedTrack: "BASS", shiftHeld: true, deckMode: "STEP" },
        },
        { withBass: true }
      ),
  },
  {
    id: "pattern",
    label: "PATTERN / STEP LOOP",
    category: "Transporte",
    summary: "Cambia entre los 64 patrones del banco. Combinado con SHIFT entra en STEP LOOP para repetir un paso en vivo.",
    howToUse: "Pulsa PATTERN y elige una tecla 1–16 para cargar otro patrón al instante sin frenar la música.",
    demoTitle: "Cambio de patrón A01 → A02",
    beforeLabel: "Patrón base simple",
    afterLabel: "Patrón alternativo con más movimiento",
    beforeHint: "Ritmo recto de 4 negras con bombo y caja básicos.",
    afterHint: "Al cambiar de patrón entra una variación con síncopas y bajo más activo.",
    buildDemo: () =>
      makePair(
        "Pattern",
        124,
        (_before, after) => {
          setDrumSteps(after, "BD", [0, 3, 8, 10, 14]);
          setDrumSteps(after, "HC", [4, 12, 15]);
          setDrumSteps(after, "OH", [2, 6, 10, 14]);
          setBassLine(after, [
            [0, 36, true, false],
            [2, 48, false, true],
            [5, 43, true, false],
            [8, 36, false, false],
            [10, 39, true, true],
            [13, 46, true, false],
            [15, 43, false, false],
          ]);
        },
        {
          beforeDeck: { selectedTrack: "BD", deckMode: "STEP" },
          afterDeck: { selectedTrack: "BD", deckMode: "PATTERN" },
        },
        { withBass: true }
      ),
  },
  {
    id: "play",
    label: "PLAY / STOP",
    category: "Transporte",
    summary: "Inicia o detiene la reproducción del secuenciador. También responde a la barra espaciadora.",
    howToUse: "Pulsa PLAY para escuchar tu patrón en bucle mientras programas pasos o mueves perillas en tiempo real.",
    demoTitle: "Secuencia mínima vs groove completo",
    beforeLabel: "Solo pulso de bombo",
    afterLabel: "Groove completo corriendo",
    beforeHint: "Solo marca el pulso básico del bombo en 1, 5, 9 y 13.",
    afterHint: "Entran caja, hi-hats y bajo sincronizados al reloj del secuenciador.",
    buildDemo: () =>
      makePair(
        "Play",
        120,
        (before, after) => {
          before.drum_steps[trackIndex("SD")].forEach((s) => (s.active = false));
          before.drum_steps[trackIndex("CH")].forEach((s) => (s.active = false));
          before.bass_steps.forEach((s) => (s.active = false));
          setDrumSteps(after, "SD", [4, 12]);
          setDrumSteps(after, "CH", [0, 2, 4, 6, 8, 10, 12, 14]);
          setBassLine(after, [
            [0, 36, true, false],
            [4, 39, false, false],
            [8, 43, true, false],
            [12, 41, false, false],
          ]);
        },
        {
          beforeDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
          afterDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
        }
      ),
  },
  {
    id: "rec",
    label: "REC (Grabación y Motion)",
    category: "Transporte",
    summary: "Graba en vivo golpes de batería, notas del teclado KYBD y automatizaciones de perillas (Motion) paso a paso.",
    howToUse: "Activa REC con PLAY sonando y gira CUTOFF u otra perilla: el T-8 memoriza ese movimiento en cada paso.",
    demoTitle: "Filtro fijo vs Motion grabado en REC",
    beforeLabel: "Sin Motion (filtro estático)",
    afterLabel: "Con Motion (barrido automático)",
    beforeHint: "El bajo mantiene el filtro CUTOFF fijo durante todo el compás.",
    afterHint: "Con Motion grabado, el filtro se abre y se cierra solo en cada paso.",
    buildDemo: () =>
      makePair(
        "Motion Rec",
        124,
        (before, after) => {
          before.motion_enabled = false;
          before.bass.cutoff = 0.28;
          before.bass.resonance = 0.72;
          after.motion_enabled = true;
          after.bass.cutoff = 0.28;
          after.bass.resonance = 0.72;
          const sweep = [
            0.18, 0.22, 0.28, 0.36, 0.48, 0.62, 0.76, 0.88,
            0.94, 0.84, 0.7, 0.56, 0.42, 0.32, 0.24, 0.2,
          ];
          sweep.forEach((val, idx) => {
            after.motion_steps[idx] = { cutoff: val };
          });
        },
        {
          beforeDeck: { selectedTrack: "BASS", recMode: false, deckMode: "STEP" },
          afterDeck: { selectedTrack: "BASS", recMode: true, deckMode: "STEP" },
        },
        { withBass: true }
      ),
  },
  {
    id: "bd_level",
    label: "BASS DRUM · LEVEL",
    category: "Batería · Bombo",
    summary: "Controla el volumen individual del bombo (Bass Drum) dentro de la mezcla.",
    howToUse: "Súbelo para que el bombo lidere el ritmo o bájalo para dejar espacio al bajo y a los platillos.",
    demoTitle: "Presencia del bombo",
    beforeLabel: "Bombo muy bajo",
    afterLabel: "Bombo al frente",
    beforeHint: "El bombo casi desaparece detrás de la caja y el hi-hat.",
    afterHint: "El bombo empuja el groove con peso claro en cada tiempo.",
    buildDemo: () =>
      makePair(
        "BD Level",
        122,
        (before, after) => {
          before.kit.voices[trackIndex("BD")].level = 0.14;
          after.kit.voices[trackIndex("BD")].level = 0.96;
        },
        {
          beforeDeck: { selectedTrack: "BD" },
          afterDeck: { selectedTrack: "BD" },
        }
      ),
  },
  {
    id: "bd_tune",
    label: "BASS DRUM · TUNE",
    category: "Batería · Bombo",
    summary: "Cambia la afinación del bombo, desde un golpe subgrave profundo hasta un ataque más agudo y seco.",
    howToUse: "Gira hacia la izquierda para un bombo más grave o hacia la derecha para que corte mejor en la mezcla.",
    demoTitle: "Afinación grave vs aguda del bombo",
    beforeLabel: "TUNE grave (0.18)",
    afterLabel: "TUNE agudo (0.86)",
    beforeHint: "El bombo suena profundo y oscuro.",
    afterHint: "El mismo patrón suena mucho más alto y percusivo.",
    buildDemo: () =>
      makePair(
        "BD Tune",
        120,
        (before, after) => {
          before.kit.voices[trackIndex("BD")].tune = 0.18;
          after.kit.voices[trackIndex("BD")].tune = 0.86;
        },
        {
          beforeDeck: { selectedTrack: "BD" },
          afterDeck: { selectedTrack: "BD" },
        },
        { withSnare: false, withHat: true }
      ),
  },
  {
    id: "bd_decay",
    label: "BASS DRUM · DECAY",
    category: "Batería · Bombo",
    summary: "Define cuánto dura la cola del bombo: corta y seca para techno rápido o larga para un subgrave tipo 808.",
    howToUse: "Acórtalo para ritmos limpios y rápidos; alárgalo cuando quieras un bombo con cuerpo prolongado.",
    demoTitle: "Cola corta vs cola larga del bombo",
    beforeLabel: "DECAY corto (0.12)",
    afterLabel: "DECAY largo (0.92)",
    beforeHint: "Cada golpe es seco, corto y muy ajustado.",
    afterHint: "El bombo se extiende con una cola grave que llena el espacio.",
    buildDemo: () =>
      makePair(
        "BD Decay",
        116,
        (before, after) => {
          before.kit.voices[trackIndex("BD")].decay = 0.12;
          after.kit.voices[trackIndex("BD")].decay = 0.92;
        },
        {
          beforeDeck: { selectedTrack: "BD" },
          afterDeck: { selectedTrack: "BD" },
        },
        { withSnare: false, withHat: true }
      ),
  },
  {
    id: "bd_track",
    label: "BASS DRUM (Pista BD)",
    category: "Batería · Bombo",
    summary: "Selecciona la pista de bombo para editar sus pasos en las teclas 1–16 y dispara un golpe de prueba al pulsar.",
    howToUse: "Pulsa BASS DRUM y luego enciende o apaga las teclas 1–16 para dibujar dónde golpea el bombo.",
    demoTitle: "Agregar el bombo a un ritmo",
    beforeLabel: "Sin bombo",
    afterLabel: "Con bombo en 1, 5, 9 y 13",
    beforeHint: "Solo suenan la caja y el hi-hat sin base grave.",
    afterHint: "Al programar los pasos de BD aparece el pulso sólido del track.",
    buildDemo: () =>
      makePair(
        "BD Track",
        122,
        (before, after) => {
          before.drum_steps[trackIndex("BD")].forEach((s) => (s.active = false));
          setDrumSteps(after, "BD", [0, 4, 8, 12], { accentSteps: [0, 8] });
        },
        {
          beforeDeck: { selectedTrack: "BD", page: 0 },
          afterDeck: { selectedTrack: "BD", page: 0 },
        }
      ),
  },
  {
    id: "sd_level",
    label: "SNARE DRUM · LEVEL",
    category: "Batería · Caja",
    summary: "Regula el volumen de la caja (Snare Drum) en la mezcla general.",
    howToUse: "Ajústalo hasta que los golpes en los tiempos 2 y 4 (pasos 5 y 13) tengan el equilibrio adecuado.",
    demoTitle: "Nivel de la caja",
    beforeLabel: "Caja muy suave",
    afterLabel: "Caja con pegada",
    beforeHint: "La caja apenas se distingue sobre el bombo.",
    afterHint: "La caja marca el contratiempo con claridad y fuerza.",
    buildDemo: () =>
      makePair(
        "SD Level",
        122,
        (before, after) => {
          before.kit.voices[trackIndex("SD")].level = 0.14;
          after.kit.voices[trackIndex("SD")].level = 0.94;
        },
        {
          beforeDeck: { selectedTrack: "SD" },
          afterDeck: { selectedTrack: "SD" },
        }
      ),
  },
  {
    id: "sd_tune",
    label: "SNARE DRUM · TUNE",
    category: "Batería · Caja",
    summary: "Modifica el tono de la caja, desde una caja gorda y grave hasta una aguda y brillante.",
    howToUse: "Muévelo mientras el ritmo suena para encajar la caja con el carácter del estilo que buscas.",
    demoTitle: "Caja grave vs caja aguda",
    beforeLabel: "TUNE bajo (0.16)",
    afterLabel: "TUNE alto (0.88)",
    beforeHint: "La caja suena oscura y pesada.",
    afterHint: "La caja sube de tono y suena más tensa y brillante.",
    buildDemo: () =>
      makePair(
        "SD Tune",
        120,
        (before, after) => {
          before.kit.voices[trackIndex("SD")].tune = 0.16;
          after.kit.voices[trackIndex("SD")].tune = 0.88;
        },
        {
          beforeDeck: { selectedTrack: "SD" },
          afterDeck: { selectedTrack: "SD" },
        }
      ),
  },
  {
    id: "sd_decay",
    label: "SNARE DRUM · DECAY",
    category: "Batería · Caja",
    summary: "Controla la duración del sonido de la caja, desde un golpe ultracorto hasta un barrido de ruido largo.",
    howToUse: "Úsalo corto para grooves secos o largo para cajas clásicas con más cola.",
    demoTitle: "Caja seca vs caja larga",
    beforeLabel: "DECAY corto (0.12)",
    afterLabel: "DECAY largo (0.9)",
    beforeHint: "La caja corta rápido como un chasquido breve.",
    afterHint: "La caja deja una cola de ruido mucho más larga.",
    buildDemo: () =>
      makePair(
        "SD Decay",
        118,
        (before, after) => {
          before.kit.voices[trackIndex("SD")].decay = 0.12;
          after.kit.voices[trackIndex("SD")].decay = 0.9;
        },
        {
          beforeDeck: { selectedTrack: "SD" },
          afterDeck: { selectedTrack: "SD" },
        }
      ),
  },
  {
    id: "sd_track",
    label: "SNARE DRUM (Pista SD)",
    category: "Batería · Caja",
    summary: "Selecciona la pista de caja para programar sus pasos en las teclas 1–16 y audicionar su sonido.",
    howToUse: "Pulsa SNARE DRUM y activa los pasos 5 y 13 para lograr el clásico backbeat.",
    demoTitle: "Añadir la caja al patrón",
    beforeLabel: "Sin caja",
    afterLabel: "Caja en pasos 5 y 13",
    beforeHint: "El ritmo tiene bombo y hi-hat pero falta respuesta en los tiempos 2 y 4.",
    afterHint: "Al activar SD en 5 y 13 aparece el pulso clásico de batería.",
    buildDemo: () =>
      makePair(
        "SD Track",
        122,
        (before, after) => {
          before.drum_steps[trackIndex("SD")].forEach((s) => (s.active = false));
          setDrumSteps(after, "SD", [4, 12]);
        },
        {
          beforeDeck: { selectedTrack: "SD" },
          afterDeck: { selectedTrack: "SD" },
        }
      ),
  },
  {
    id: "hctom_level",
    label: "HC / TOM · LEVEL",
    category: "Batería · Clap y Tom",
    summary: "Ajusta el volumen de Hand Clap o Tom, según cuál de las dos pistas tengas seleccionada en esta columna.",
    howToUse: "Selecciona HAND CLAP o TOM abajo y gira LEVEL. Mantén SHIFT si quieres mover ambos niveles a la vez.",
    demoTitle: "Presencia del Hand Clap",
    beforeLabel: "Clap casi inaudible",
    afterLabel: "Clap bien presente",
    beforeHint: "Las palmas en los pasos 5 y 13 apenas se oyen.",
    afterHint: "Las palmas destacan con claridad sobre el ritmo.",
    buildDemo: () =>
      makePair(
        "HC/TOM Level",
        122,
        (before, after) => {
          setDrumSteps(before, "HC", [4, 12]);
          setDrumSteps(after, "HC", [4, 12]);
          before.kit.voices[trackIndex("HC")].level = 0.12;
          after.kit.voices[trackIndex("HC")].level = 0.94;
        },
        {
          beforeDeck: { selectedTrack: "HC", col4Track: "HC" },
          afterDeck: { selectedTrack: "HC", col4Track: "HC" },
        },
        { withSnare: false }
      ),
  },
  {
    id: "hctom_tune",
    label: "HC / TOM · TUNE",
    category: "Batería · Clap y Tom",
    summary: "Afina el tono del Tom o del Hand Clap según la pista activa en la columna 4.",
    howToUse: "Selecciona TOM (o HAND CLAP) y gira TUNE para pasar de un tom grave a uno más melódico y agudo.",
    demoTitle: "Afinación del Tom",
    beforeLabel: "Tom grave (0.18)",
    afterLabel: "Tom agudo (0.85)",
    beforeHint: "Los golpes de tom suenan graves y profundos.",
    afterHint: "Los mismos golpes suenan altos y resonantes.",
    buildDemo: () =>
      makePair(
        "HC/TOM Tune",
        122,
        (before, after) => {
          setDrumSteps(before, "TOM", [2, 7, 10, 14, 15]);
          setDrumSteps(after, "TOM", [2, 7, 10, 14, 15]);
          before.kit.voices[trackIndex("TOM")].level = 0.88;
          after.kit.voices[trackIndex("TOM")].level = 0.88;
          before.kit.voices[trackIndex("TOM")].tune = 0.18;
          after.kit.voices[trackIndex("TOM")].tune = 0.85;
        },
        {
          beforeDeck: { selectedTrack: "TOM", col4Track: "TOM" },
          afterDeck: { selectedTrack: "TOM", col4Track: "TOM" },
        }
      ),
  },
  {
    id: "hc_track",
    label: "HAND CLAP (Pista HC)",
    category: "Batería · Clap y Tom",
    summary: "Selecciona las palmas electrónicas (Hand Clap) para programar pasos y dirigir las perillas de la columna 4 hacia HC.",
    howToUse: "Pulsa HAND CLAP y enciende los pasos 5 y 13 para sumar unas palmas estilo house o electro.",
    demoTitle: "Sumar Hand Clap al groove",
    beforeLabel: "Sin Hand Clap",
    afterLabel: "Con Hand Clap en 5 y 13",
    beforeHint: "Solo suenan bombo y hi-hat cerrado.",
    afterHint: "Entran las palmas en los tiempos fuertes y el beat cobra vida.",
    buildDemo: () =>
      makePair(
        "HC Track",
        124,
        (before, after) => {
          before.drum_steps[trackIndex("HC")].forEach((s) => (s.active = false));
          setDrumSteps(after, "HC", [4, 12, 15]);
          after.kit.voices[trackIndex("HC")].level = 0.88;
        },
        {
          beforeDeck: { selectedTrack: "HC", col4Track: "HC" },
          afterDeck: { selectedTrack: "HC", col4Track: "HC" },
        },
        { withSnare: false }
      ),
  },
  {
    id: "tom_track",
    label: "TOM (Pista TOM)",
    category: "Batería · Clap y Tom",
    summary: "Selecciona el tambor Tom para crear rellenos rítmicos y dirigir LEVEL y TUNE de la columna 4 hacia TOM.",
    howToUse: "Pulsa TOM y coloca golpes en los últimos pasos del compás o en síncopas para dar movimiento.",
    demoTitle: "Agregar figuras de Tom",
    beforeLabel: "Sin Tom",
    afterLabel: "Con síncopas de Tom",
    beforeHint: "Ritmo recto solo con bombo, caja y hi-hat.",
    afterHint: "Aparecen golpes de tom que añaden textura tribal al compás.",
    buildDemo: () =>
      makePair(
        "TOM Track",
        122,
        (before, after) => {
          before.drum_steps[trackIndex("TOM")].forEach((s) => (s.active = false));
          setDrumSteps(after, "TOM", [3, 6, 11, 14, 15]);
          after.kit.voices[trackIndex("TOM")].level = 0.9;
        },
        {
          beforeDeck: { selectedTrack: "TOM", col4Track: "TOM" },
          afterDeck: { selectedTrack: "TOM", col4Track: "TOM" },
        }
      ),
  },
  {
    id: "hat_level",
    label: "CH / OH · LEVEL",
    category: "Batería · Hi-Hats",
    summary: "Controla el volumen del Hi-Hat cerrado (CH) o abierto (OH) según la pista seleccionada en la columna 5.",
    howToUse: "Elige CLOSED HIHAT o OPEN HIHAT abajo y ajusta LEVEL para dar más o menos brillo rítmico.",
    demoTitle: "Nivel del Hi-Hat cerrado",
    beforeLabel: "Hi-Hat muy bajo",
    afterLabel: "Hi-Hat brillante y presente",
    beforeHint: "El pulso rápido de corcheas apenas se percibe.",
    afterHint: "El hi-hat marca con claridad la energía del compás.",
    buildDemo: () =>
      makePair(
        "Hat Level",
        124,
        (before, after) => {
          before.kit.voices[trackIndex("CH")].level = 0.1;
          after.kit.voices[trackIndex("CH")].level = 0.9;
        },
        {
          beforeDeck: { selectedTrack: "CH", col5Track: "CH" },
          afterDeck: { selectedTrack: "CH", col5Track: "CH" },
        }
      ),
  },
  {
    id: "hat_decay",
    label: "CH / OH · DECAY",
    category: "Batería · Hi-Hats",
    summary: "Ajusta cuán corto o abierto suena el Hi-Hat seleccionado (CH u OH).",
    howToUse: "Selecciona OPEN HIHAT y sube DECAY para un platillo abierto largo, o bájalo para un chasquido corto.",
    demoTitle: "Hi-Hat corto vs abierto largo",
    beforeLabel: "DECAY corto (0.14)",
    afterLabel: "DECAY largo (0.9)",
    beforeHint: "El hi-hat en contratiempo se corta de inmediato.",
    afterHint: "El platillo abierto respira y llena el espacio entre bombos.",
    buildDemo: () =>
      makePair(
        "Hat Decay",
        124,
        (before, after) => {
          setDrumSteps(before, "OH", [2, 6, 10, 14]);
          setDrumSteps(after, "OH", [2, 6, 10, 14]);
          before.kit.voices[trackIndex("OH")].level = 0.85;
          after.kit.voices[trackIndex("OH")].level = 0.85;
          before.kit.voices[trackIndex("OH")].decay = 0.14;
          after.kit.voices[trackIndex("OH")].decay = 0.9;
        },
        {
          beforeDeck: { selectedTrack: "OH", col5Track: "OH" },
          afterDeck: { selectedTrack: "OH", col5Track: "OH" },
        },
        { withHat: false }
      ),
  },
  {
    id: "ch_track",
    label: "CLOSED HIHAT (Pista CH)",
    category: "Batería · Hi-Hats",
    summary: "Selecciona el Hi-Hat cerrado para programar subdivisiones rápidas y controlar su nivel y decay.",
    howToUse: "Pulsa CLOSED HIHAT y activa pasos pares (o todos los 16) para dar sensación de velocidad.",
    demoTitle: "Agregar Hi-Hat cerrado",
    beforeLabel: "Sin Hi-Hat cerrado",
    afterLabel: "Con Hi-Hat en semicorcheas",
    beforeHint: "Solo suenan bombo y caja, con sensación más espaciada.",
    afterHint: "Al activar CH aparece un pulso constante que impulsa el ritmo.",
    buildDemo: () =>
      makePair(
        "CH Track",
        124,
        (before, after) => {
          before.drum_steps[trackIndex("CH")].forEach((s) => (s.active = false));
          setDrumSteps(after, "CH", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], {
            accentSteps: [2, 6, 10, 14],
          });
          after.kit.voices[trackIndex("CH")].level = 0.82;
        },
        {
          beforeDeck: { selectedTrack: "CH", col5Track: "CH" },
          afterDeck: { selectedTrack: "CH", col5Track: "CH" },
        }
      ),
  },
  {
    id: "oh_track",
    label: "OPEN HIHAT (Pista OH)",
    category: "Batería · Hi-Hats",
    summary: "Selecciona el Hi-Hat abierto, clásico en los contratiempos del house y el techno.",
    howToUse: "Pulsa OPEN HIHAT y activa los pasos 3, 7, 11 y 15 para el clásico rebote disco/house.",
    demoTitle: "Agregar Hi-Hat abierto en contratiempo",
    beforeLabel: "Sin Hi-Hat abierto",
    afterLabel: "Con OH en pasos 3, 7, 11 y 15",
    beforeHint: "Solo suena el beat seco de bombo, caja y CH.",
    afterHint: "El hi-hat abierto en contratiempo da el clásico empuje bailable.",
    buildDemo: () =>
      makePair(
        "OH Track",
        124,
        (before, after) => {
          before.drum_steps[trackIndex("OH")].forEach((s) => (s.active = false));
          setDrumSteps(after, "OH", [2, 6, 10, 14]);
          after.kit.voices[trackIndex("OH")].level = 0.84;
          after.kit.voices[trackIndex("OH")].decay = 0.65;
        },
        {
          beforeDeck: { selectedTrack: "OH", col5Track: "OH" },
          afterDeck: { selectedTrack: "OH", col5Track: "OH" },
        }
      ),
  },
  {
    id: "bass_level",
    label: "BASS · LEVEL",
    category: "Sintetizador TB-303",
    summary: "Regula el volumen de la línea de bajo sintetizado TB-303 frente a la batería.",
    howToUse: "Súbelo para que el bajo acid sea el protagonista o bájalo para dejarlo como acompañamiento sutil.",
    demoTitle: "Presencia del bajo TB-303",
    beforeLabel: "Bajo muy bajo",
    afterLabel: "Bajo protagonista",
    beforeHint: "La línea de bajo apenas se oye debajo de la batería.",
    afterHint: "El bajo 303 aparece con cuerpo y claridad al frente.",
    buildDemo: () =>
      makePair(
        "Bass Level",
        124,
        (before, after) => {
          before.bass.level = 0.14;
          after.bass.level = 0.92;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "bass_cutoff",
    label: "BASS · CUTOFF",
    category: "Sintetizador TB-303",
    summary: "Abre o cierra el filtro paso-bajo del sintetizador: cerrado suena grave y suave; abierto suena brillante y ácido.",
    howToUse: "Gíralo lentamente mientras suena el patrón para crear subidas de tensión y energía.",
    demoTitle: "Filtro cerrado vs filtro abierto",
    beforeLabel: "CUTOFF cerrado (0.14)",
    afterLabel: "CUTOFF abierto (0.86)",
    beforeHint: "El bajo suena oscuro, redondo y contenido.",
    afterHint: "El filtro se abre y deja pasar todos los armónicos brillantes.",
    buildDemo: () =>
      makePair(
        "Bass Cutoff",
        124,
        (before, after) => {
          before.bass.cutoff = 0.14;
          before.bass.resonance = 0.65;
          after.bass.cutoff = 0.86;
          after.bass.resonance = 0.65;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "bass_pitch",
    label: "BASS · PITCH",
    category: "Sintetizador TB-303",
    summary: "Transpone la afinación de toda la línea de bajo hasta ±12 semitonos (una octava arriba o abajo).",
    howToUse: "Úsalo para cambiar la tonalidad del bajo al vuelo sin editar nota por nota.",
    demoTitle: "Transposición de afinación (+7 semitonos)",
    beforeLabel: "PITCH original (0 st)",
    afterLabel: "PITCH +7 semitonos (quinta arriba)",
    beforeHint: "La secuencia suena en su registro grave original.",
    afterHint: "La misma secuencia sube 7 semitonos y cambia por completo de color.",
    buildDemo: () =>
      makePair(
        "Bass Pitch",
        124,
        (before, after) => {
          before.bass.pitch_offset = 0;
          after.bass.pitch_offset = 7;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "bass_reso",
    label: "BASS · RESO",
    category: "Sintetizador TB-303",
    summary: "Enfatiza la frecuencia exacta del filtro CUTOFF, produciendo el clásico chillido líquido del sonido Acid 303.",
    howToUse: "Sube RESO por encima de la mitad y luego mueve CUTOFF para escuchar el efecto ácido clásico.",
    demoTitle: "Sin resonancia vs Acid resonante",
    beforeLabel: "RESO baja (0.08)",
    afterLabel: "RESO alta (0.94)",
    beforeHint: "El filtro suena limpio y suave, sin pico nasal.",
    afterHint: "Aparece el carácter líquido y agudo típico de una TB-303.",
    buildDemo: () =>
      makePair(
        "Bass Reso",
        124,
        (before, after) => {
          before.bass.cutoff = 0.34;
          before.bass.env_mod = 0.78;
          before.bass.resonance = 0.08;
          after.bass.cutoff = 0.34;
          after.bass.env_mod = 0.78;
          after.bass.resonance = 0.94;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "bass_decay",
    label: "BASS · DECAY",
    category: "Sintetizador TB-303",
    summary: "Define cuánto tarda en cerrarse el filtro tras cada nota de bajo: corto suena punzante; largo suena suave y sostenido.",
    howToUse: "Bájalo para notas secas tipo staccato o súbelo para notas que se funden entre sí.",
    demoTitle: "Notas cortas vs notas largas",
    beforeLabel: "DECAY corto (0.1)",
    afterLabel: "DECAY largo (0.92)",
    beforeHint: "Cada nota del bajo golpea corta y seca.",
    afterHint: "El filtro tarda más en bajar y las notas suenan amplias y suaves.",
    buildDemo: () =>
      makePair(
        "Bass Decay",
        122,
        (before, after) => {
          before.bass.cutoff = 0.25;
          before.bass.env_mod = 0.85;
          before.bass.resonance = 0.62;
          before.bass.decay = 0.1;
          after.bass.cutoff = 0.25;
          after.bass.env_mod = 0.85;
          after.bass.resonance = 0.62;
          after.bass.decay = 0.92;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "bass_env_mod",
    label: "BASS · ENV MOD",
    category: "Sintetizador TB-303",
    summary: "Controla cuánta fuerza tiene la envolvente sobre el filtro en cada nota: da el golpe 'wow / squelch' al ataque.",
    howToUse: "Con CUTOFF bajo, sube ENV MOD para que cada nota abra el filtro de golpe y vuelva a cerrarlo.",
    demoTitle: "Sin envolvente vs golpe ácido",
    beforeLabel: "ENV MOD bajo (0.05)",
    afterLabel: "ENV MOD alto (0.96)",
    beforeHint: "Todas las notas suenan planas y oscuras.",
    afterHint: "Cada nota dispara un latigazo brillante y expresivo en el filtro.",
    buildDemo: () =>
      makePair(
        "Bass Env Mod",
        124,
        (before, after) => {
          before.bass.cutoff = 0.2;
          before.bass.resonance = 0.72;
          before.bass.decay = 0.48;
          before.bass.env_mod = 0.05;
          after.bass.cutoff = 0.2;
          after.bass.resonance = 0.72;
          after.bass.decay = 0.48;
          after.bass.env_mod = 0.96;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "bass_track",
    label: "BASS (Pista de Bajo)",
    category: "Sintetizador TB-303",
    summary: "Selecciona la pista del sintetizador de bajo para editar sus pasos en las teclas 1–16.",
    howToUse: "Pulsa BASS y enciende pasos en las teclas 1–16. Haz clic derecho en un paso para cambiar su nota o activar Slide.",
    demoTitle: "Añadir la línea de bajo al ritmo",
    beforeLabel: "Solo batería",
    afterLabel: "Batería + línea de bajo 303",
    beforeHint: "Escuchas únicamente la base rítmica de batería.",
    afterHint: "Entra la melodía de bajo 303 y el patrón toma forma musical.",
    buildDemo: () =>
      makePair(
        "Bass Track",
        124,
        (before, after) => {
          before.bass_steps.forEach((s) => (s.active = false));
          setBassLine(after, [
            [0, 36, true, false],
            [2, 36, false, true],
            [3, 48, true, false],
            [6, 39, false, false],
            [8, 43, true, true],
            [11, 41, false, false],
            [14, 39, true, false],
          ]);
        },
        {
          beforeDeck: { selectedTrack: "BASS", deckMode: "STEP" },
          afterDeck: { selectedTrack: "BASS", deckMode: "STEP" },
        }
      ),
  },
  {
    id: "kybd",
    label: "KYBD (Teclado cromático)",
    category: "Sintetizador TB-303",
    summary: "Convierte las 16 teclas inferiores en un teclado musical (C a C, OCT-, OCT+ y SLIDE) para tocar o grabar melodías.",
    howToUse: "Pulsa KYBD y toca las teclas 1–13 (o tu teclado de PC A–K). Activa REC si quieres grabar las notas en el patrón.",
    demoTitle: "Nota fija vs melodía con Slide",
    beforeLabel: "Una sola nota repetida",
    afterLabel: "Melodía cromática con Slide",
    beforeHint: "El bajo repite siempre la misma nota Do grave.",
    afterHint: "Con KYBD y SLIDE la línea sube, baja y desliza entre notas.",
    buildDemo: () =>
      makePair(
        "KYBD",
        124,
        (before, after) => {
          setBassLine(before, [
            [0, 36, false, false],
            [3, 36, false, false],
            [6, 36, false, false],
            [8, 36, false, false],
            [11, 36, false, false],
            [14, 36, false, false],
          ]);
          setBassLine(after, [
            [0, 36, true, false],
            [3, 43, false, true],
            [6, 48, true, false],
            [8, 46, false, true],
            [11, 43, true, false],
            [14, 39, false, true],
          ]);
        },
        {
          beforeDeck: { selectedTrack: "BASS", deckMode: "STEP" },
          afterDeck: { selectedTrack: "BASS", deckMode: "KYBD" },
        }
      ),
  },
  {
    id: "delay",
    label: "DELAY",
    category: "Efectos y expresión",
    summary: "Añade repeticiones rítmicas (eco) sincronizadas al tempo sobre las pistas con envío de delay.",
    howToUse: "Gira DELAY para subir el nivel del eco. Con SHIFT mantenido ajustas el tiempo entre repeticiones.",
    demoTitle: "Mezcla seca vs eco rítmico",
    beforeLabel: "Sin Delay (seco)",
    afterLabel: "Con Delay sincronizado",
    beforeHint: "Los golpes y el bajo terminan en seco sin repeticiones.",
    afterHint: "Aparecen ecos rítmicos que rebotan a tiempo con el compás.",
    buildDemo: () =>
      makePair(
        "Delay",
        122,
        (before, after) => {
          before.fx.delay_level = 0;
          before.fx.reverb_level = 0;
          after.fx.delay_level = 0.72;
          after.fx.delay_time_steps = 3;
          after.fx.delay_feedback = 0.56;
          after.kit.voices[trackIndex("SD")].delay_send = 0.65;
          after.kit.voices[trackIndex("HC")].delay_send = 0.65;
          after.bass.delay_send = 0.65;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "reverb",
    label: "REVERB",
    category: "Efectos y expresión",
    summary: "Agrega reverberación espacial para que la batería y el bajo suenen dentro de una sala amplia.",
    howToUse: "Sube REVERB para dar profundidad atmosférica. Con SHIFT mantenido ajustas el tamaño (decay) de la sala.",
    demoTitle: "Sonido seco vs sala con Reverb",
    beforeLabel: "Sin Reverb (seco)",
    afterLabel: "Con Reverb ambiental",
    beforeHint: "Todos los instrumentos suenan muy cerca y secos.",
    afterHint: "Una cola envolvente de reverberación da profundidad y espacio.",
    buildDemo: () =>
      makePair(
        "Reverb",
        120,
        (before, after) => {
          before.fx.reverb_level = 0;
          before.fx.delay_level = 0;
          after.fx.reverb_level = 0.76;
          after.fx.reverb_decay = 0.8;
          after.kit.voices[trackIndex("SD")].reverb_send = 0.78;
          after.kit.voices[trackIndex("CH")].reverb_send = 0.5;
          after.bass.reverb_send = 0.62;
        },
        {
          beforeDeck: { selectedTrack: "SD" },
          afterDeck: { selectedTrack: "SD" },
        },
        { withBass: true }
      ),
  },
  {
    id: "accent",
    label: "ACCENT",
    category: "Efectos y expresión",
    summary: "Activa el modo acento para marcar pasos con más volumen, pegada y apertura extra de filtro en el bajo.",
    howToUse: "Pulsa ACCENT y luego toca pasos ya encendidos en 1–16 para darles énfasis dinámico.",
    demoTitle: "Dinámica plana vs pasos acentuados",
    beforeLabel: "Sin acentos (plano)",
    afterLabel: "Con acentos marcados",
    beforeHint: "Todos los golpes del bajo y la batería suenan con la misma fuerza.",
    afterHint: "Los pasos acentuados saltan con más pegada y brillo de filtro.",
    buildDemo: () =>
      makePair(
        "Accent",
        124,
        (before, after) => {
          before.bass.cutoff = 0.3;
          before.bass.resonance = 0.72;
          before.bass.accent_amount = 0.9;
          after.bass.cutoff = 0.3;
          after.bass.resonance = 0.72;
          after.bass.accent_amount = 0.9;
          after.kit.rhythm_accent = 240;
          setDrumSteps(after, "BD", [0, 4, 8, 12], { accentSteps: [0, 8] });
          setDrumSteps(after, "SD", [4, 12], { accentSteps: [4, 12] });
          setBassLine(after, [
            [0, 36, true, false],
            [3, 36, false, false],
            [6, 39, true, false],
            [8, 43, true, false],
            [11, 41, false, false],
            [14, 39, true, false],
          ]);
        },
        {
          beforeDeck: { selectedTrack: "BASS", accentMode: false },
          afterDeck: { selectedTrack: "BASS", accentMode: true },
        },
        { withBass: true }
      ),
  },
  {
    id: "step_keys",
    label: "TECLAS DE PASO (1–16)",
    category: "Secuenciador por pasos",
    summary: "Son los 16 pasos de un compás en semicorcheas. Cada botón enciende o apaga un golpe de la pista seleccionada.",
    howToUse: "Elige una pista arriba (por ejemplo BD o BASS) y pulsa los pasos que quieras activar. Haz clic derecho para opciones avanzadas.",
    demoTitle: "Ritmo básico vs patrón programado en 1–16",
    beforeLabel: "Solo paso 1 encendido",
    afterLabel: "Secuencia completa en los 16 pasos",
    beforeHint: "Solo suena un golpe de bombo al comienzo del compás.",
    afterHint: "Al encender varios pasos se arma un groove completo y continuo.",
    buildDemo: () =>
      makePair(
        "Step Keys",
        122,
        (before, after) => {
          before.drum_steps.forEach((row) => row.forEach((s) => (s.active = false)));
          before.bass_steps.forEach((s) => (s.active = false));
          setDrumSteps(before, "BD", [0]);
          setDrumSteps(after, "BD", [0, 4, 8, 12]);
          setDrumSteps(after, "SD", [4, 12]);
          setDrumSteps(after, "CH", [0, 2, 4, 6, 8, 10, 12, 14]);
          setDrumSteps(after, "OH", [2, 10]);
        },
        {
          beforeDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
          afterDeck: { selectedTrack: "BD", page: 0, deckMode: "STEP" },
        }
      ),
  },
  {
    id: "shift_exit_enter",
    label: "SHIFT + EXIT / ENTER",
    category: "Funciones SHIFT",
    summary: "EXIT sale del modo actual (PATTERN, STEP LOOP o menú) y vuelve al secuenciador normal; ENTER confirma y suelta SHIFT.",
    howToUse: "Si estás explorando patrones o menús y quieres volver rápido a programar pasos, pulsa SHIFT + EXIT.",
    demoTitle: "Volver al modo de edición de pasos",
    beforeLabel: "Vista de selección de patrón",
    afterLabel: "De vuelta al secuenciador STEP",
    beforeHint: "Patrón simple en modo PATTERN.",
    afterHint: "De vuelta en modo STEP con un groove listo para editar paso a paso.",
    buildDemo: () =>
      makePair(
        "Shift Exit/Enter",
        120,
        (before, after) => {
          before.drum_steps[trackIndex("CH")].forEach((s) => (s.active = false));
          setDrumSteps(after, "CH", [0, 2, 4, 6, 8, 10, 12, 14]);
          setDrumSteps(after, "HC", [4, 12]);
        },
        {
          beforeDeck: { selectedTrack: "BD", deckMode: "PATTERN", shiftHeld: true },
          afterDeck: { selectedTrack: "BD", deckMode: "STEP", shiftHeld: false },
        }
      ),
  },
  {
    id: "shift_shuffle",
    label: "SHIFT + SHUFFLE",
    category: "Funciones SHIFT",
    summary: "Añade swing al ritmo retrasando ligeramente las semicorcheas pares para que suene más humano y bailable.",
    howToUse: "Pulsa SHIFT + tecla 3 (SHUFFLE) para alternar niveles de swing, o mantén SHIFT y gira TEMPO / VALUE.",
    demoTitle: "Ritmo recto vs groove con Shuffle",
    beforeLabel: "SHUFFLE 0% (recto)",
    afterLabel: "SHUFFLE 24% (con swing)",
    beforeHint: "Todas las semicorcheas caen exactamente a máquina.",
    afterHint: "El hi-hat y el bajo ganan un rebote con swing inconfundible.",
    buildDemo: () =>
      makePair(
        "Shuffle",
        122,
        (before, after) => {
          setDrumSteps(before, "CH", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
          setDrumSteps(after, "CH", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
          before.shuffle = 0;
          after.shuffle = 0.24;
        },
        {
          beforeDeck: { selectedTrack: "CH", shiftHeld: false },
          afterDeck: { selectedTrack: "CH", shiftHeld: true },
        },
        { withBass: true }
      ),
  },
  {
    id: "shift_last",
    label: "SHIFT + LAST (Último paso)",
    category: "Funciones SHIFT",
    summary: "Cambia cuántos pasos dura el bucle (8, 12, 16 o 32). Incluso puedes dar al bajo una longitud distinta para crear polirritmias.",
    howToUse: "Pulsa SHIFT + tecla 4 (LAST) para acortar o alargar la pista activa. Si seleccionas BASS, cambias solo la longitud del bajo.",
    demoTitle: "Bucle de 16 pasos vs polirritmia de 12 pasos",
    beforeLabel: "16 pasos (cuadrado)",
    afterLabel: "Bajo de 12 pasos (polirritmia)",
    beforeHint: "Batería y bajo se repiten exactamente cada 16 pasos.",
    afterHint: "El bajo cicla cada 12 pasos sobre la batería de 16, creando un ciclo hipnótico.",
    buildDemo: () =>
      makePair(
        "Last Step",
        124,
        (before, after) => {
          before.last_step = 16;
          before.bass_last_step = 16;
          after.last_step = 16;
          after.bass_last_step = 12;
        },
        {
          beforeDeck: { selectedTrack: "BASS", page: 0 },
          afterDeck: { selectedTrack: "BASS", page: 0 },
        },
        { withBass: true }
      ),
  },
  {
    id: "shift_step_pages",
    label: "STEP 1–16 / 17–32",
    category: "Funciones SHIFT",
    summary: "Alterna entre la página 1 (pasos 1–16, primer compás) y la página 2 (pasos 17–32, segundo compás) para patrones de 2 compases.",
    howToUse: "Haz clic en 1-16 o 17-32 (o usa SHIFT + teclas 5 y 6). Al entrar en 17–32 el patrón se amplía automáticamente a 32 pasos.",
    demoTitle: "1 compás (16 pasos) vs 2 compases con remate (32 pasos)",
    beforeLabel: "Página 1–16 (1 compás)",
    afterLabel: "Página 17–32 (2 compases + remate)",
    beforeHint: "El bucle repite siempre los mismos 16 pasos sin variación.",
    afterHint: "El patrón dura 32 pasos y añade un remate claro de caja y toms al final del segundo compás.",
    buildDemo: () =>
      makePair(
        "Step Pages",
        124,
        (before, after) => {
          before.last_step = 16;
          before.bass_last_step = 16;
          after.last_step = 32;
          after.bass_last_step = 32;
          // Copy bar 1 to bar 2
          for (let r = 0; r < 6; r++) {
            for (let s = 0; s < 16; s++) {
              after.drum_steps[r][s + 16] = { ...after.drum_steps[r][s] };
            }
          }
          for (let s = 0; s < 16; s++) {
            after.bass_steps[s + 16] = { ...after.bass_steps[s] };
          }
          // Unmistakable bar-2 fill in steps 24..31 (17-32 page)
          setDrumSteps(after, "SD", [24, 26, 28, 29, 30, 31], { accentSteps: [28, 30, 31] });
          setDrumSteps(after, "TOM", [25, 27, 29, 31]);
          after.kit.voices[trackIndex("TOM")].level = 0.88;
        },
        {
          beforeDeck: { selectedTrack: "SD", page: 0, deckMode: "STEP" },
          afterDeck: { selectedTrack: "SD", page: 1, deckMode: "STEP" },
        },
        { withBass: true }
      ),
  },
  {
    id: "shift_fill",
    label: "FILL · TRG / PTN",
    category: "Funciones SHIFT",
    summary: "TRG dispara un redoble (Fill-In) hasta el final del compás para preparar un cambio; PTN abre el menú para elegir qué patrón actúa como Fill.",
    howToUse: "Pulsa TRG (o SHIFT + tecla 7) justo antes de cambiar de sección para lanzar un redoble automático.",
    demoTitle: "Groove estable vs redoble de Fill-In",
    beforeLabel: "Groove normal",
    afterLabel: "Con Fill-In de caja y bombo",
    beforeHint: "El compás mantiene su ritmo estable sin quiebre.",
    afterHint: "Al disparar el Fill entra un redoble acelerado de caja hacia el final del compás.",
    buildDemo: () =>
      makePair(
        "Fill",
        124,
        (_before, after) => {
          setDrumSteps(after, "SD", [4, 8, 10, 12, 13, 14, 15], { accentSteps: [12, 14, 15] });
          setDrumSteps(after, "HC", [12, 14, 15]);
        },
        {
          beforeDeck: { selectedTrack: "SD" },
          afterDeck: { selectedTrack: "SD" },
        }
      ),
  },
  {
    id: "shift_random",
    label: "RANDOM · RHYTHM / BASS",
    category: "Funciones SHIFT",
    summary: "Genera al instante un ritmo nuevo de batería (RHYTHM) o una línea ácida TB-303 (BASS) para inspirarte rápido.",
    howToUse: "Haz clic en RHYTHM o BASS debajo de RANDOM (o usa SHIFT + teclas 9 y 10) hasta encontrar una idea que te guste.",
    demoTitle: "Idea básica vs variación generada por RANDOM",
    beforeLabel: "Ritmo mínimo inicial",
    afterLabel: "Groove ácido generado al instante",
    beforeHint: "Solo tienes un bombo básico sin melodía.",
    afterHint: "RANDOM rellena síncopas de batería y una línea 303 con acentos y slides.",
    buildDemo: () =>
      makePair(
        "Random",
        126,
        (before, after) => {
          before.drum_steps[trackIndex("SD")].forEach((s) => (s.active = false));
          before.drum_steps[trackIndex("CH")].forEach((s) => (s.active = false));
          before.bass_steps.forEach((s) => (s.active = false));
          setDrumSteps(after, "BD", [0, 4, 8, 12, 14]);
          setDrumSteps(after, "SD", [4, 11, 12]);
          setDrumSteps(after, "CH", [0, 2, 4, 5, 6, 8, 10, 12, 14, 15]);
          setDrumSteps(after, "OH", [2, 10]);
          setBassLine(after, [
            [0, 36, true, false],
            [2, 48, false, true],
            [4, 39, false, false],
            [6, 43, true, true],
            [9, 46, true, false],
            [11, 41, false, true],
            [14, 34, true, false],
          ]);
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        }
      ),
  },
  {
    id: "shift_clear",
    label: "PTN CLEAR · ALL / INST",
    category: "Funciones SHIFT",
    summary: "Borra los pasos de todas las pistas del patrón (ALL) o solo los de la pista seleccionada actualmente (INST).",
    howToUse: "Selecciona una pista (por ejemplo BASS) y pulsa INST para limpiarla manteniendo intacta la batería.",
    demoTitle: "Limpiar solo la pista seleccionada (INST)",
    beforeLabel: "Batería + bajo activos",
    afterLabel: "Bajo borrado, batería intacta",
    beforeHint: "El patrón tiene batería y bajo sonando juntos.",
    afterHint: "PTN CLEAR INST deja solo la batería limpia, lista para escribir un bajo nuevo.",
    buildDemo: () =>
      makePair(
        "Clear Inst",
        122,
        (_before, after) => {
          after.bass_steps.forEach((s) => {
            s.active = false;
            s.accent = false;
            s.slide = false;
          });
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "shift_fx_toggle",
    label: "SHIFT + DELAY / REVERB",
    category: "Funciones SHIFT",
    summary: "Activa o apaga al instante el Delay (tecla 13) o la Reverb (tecla 14) sin perder tus ajustes.",
    howToUse: "Mantén SHIFT y pulsa tecla 13 (DELAY) o tecla 14 (REVERB) para cortar o activar los efectos en un golpe.",
    demoTitle: "Corte rápido de efectos (FX On / Off)",
    beforeLabel: "FX apagados (seco)",
    afterLabel: "Delay + Reverb activados",
    beforeHint: "El patrón suena completamente seco y directo.",
    afterHint: "Con un clic se activan eco y sala al mismo tiempo.",
    buildDemo: () =>
      makePair(
        "FX Toggle",
        122,
        (before, after) => {
          before.fx.delay_level = 0;
          before.fx.reverb_level = 0;
          after.fx.delay_level = 0.56;
          after.fx.reverb_level = 0.52;
          after.kit.voices[trackIndex("SD")].delay_send = 0.55;
          after.kit.voices[trackIndex("SD")].reverb_send = 0.65;
          after.bass.delay_send = 0.55;
          after.bass.reverb_send = 0.45;
        },
        {
          beforeDeck: { selectedTrack: "SD" },
          afterDeck: { selectedTrack: "SD" },
        },
        { withBass: true }
      ),
  },
  {
    id: "shift_menu",
    label: "SHIFT + MENU",
    category: "Funciones SHIFT",
    summary: "Abre el panel de estudio (MIXER, STEP & MOTION, SOUND SHAPERS, SONG y PRESETS) para edición profunda.",
    howToUse: "Pulsa SHIFT + tecla 15 (MENU) o el botón MIXER / MENU arriba para cambiar modelos TR-909/808/606, overdrive o sidechain.",
    demoTitle: "Sonido estándar vs Sound Shapers del MENU",
    beforeLabel: "Ajuste neutro",
    afterLabel: "Con Overdrive y forma de onda Square",
    beforeHint: "El bajo usa onda saw limpia y sin distorsión.",
    afterHint: "Desde MENU activas onda square y overdrive para un bajo mucho más agresivo.",
    buildDemo: () =>
      makePair(
        "Menu",
        126,
        (before, after) => {
          before.bass.waveform = "saw";
          before.bass.overdrive = 0;
          before.bass.overdrive_on = false;
          before.fx.overdrive_drive = 0;
          after.bass.waveform = "square";
          after.bass.overdrive = 0.78;
          after.bass.overdrive_on = true;
          after.bass.overdrive_send = 0.78;
          after.fx.overdrive_drive = 0.68;
          after.bass.cutoff = 0.58;
        },
        {
          beforeDeck: { selectedTrack: "BASS" },
          afterDeck: { selectedTrack: "BASS" },
        },
        { withBass: true }
      ),
  },
  {
    id: "shift_write",
    label: "SHIFT + WRITE",
    category: "Funciones SHIFT",
    summary: "Guarda tus cambios en el banco de 64 patrones para que no se pierdan al cerrar la app.",
    howToUse: "Cuando te guste tu patrón, pulsa SHIFT + tecla 16 (WRITE) o el botón WRITE en la barra superior.",
    demoTitle: "Borrador simple vs patrón terminado listo para WRITE",
    beforeLabel: "Borrador inicial",
    afterLabel: "Patrón completo listo para guardar",
    beforeHint: "Esqueleto mínimo de bombo y hi-hat.",
    afterHint: "Patrón completo con caja, bajo ácido y toque de delay listo para guardar con WRITE.",
    buildDemo: () =>
      makePair(
        "Write",
        124,
        (before, after) => {
          before.drum_steps[trackIndex("SD")].forEach((s) => (s.active = false));
          before.bass_steps.forEach((s) => (s.active = false));
          setDrumSteps(after, "SD", [4, 12]);
          setDrumSteps(after, "OH", [2, 10]);
          setBassLine(after, [
            [0, 36, true, false],
            [3, 39, false, false],
            [6, 43, true, true],
            [8, 36, false, false],
            [11, 46, true, false],
            [14, 43, false, false],
          ]);
          after.fx.delay_level = 0.34;
        },
        {
          beforeDeck: { selectedTrack: "BD" },
          afterDeck: { selectedTrack: "BASS" },
        }
      ),
  },
];

const CATALOG_MAP = new Map<HowItWorksId, HowItWorksItem>(
  HOW_IT_WORKS_CATALOG.map((item) => [item.id, item])
);

export function getHowItWorksItem(id: HowItWorksId): HowItWorksItem | undefined {
  return CATALOG_MAP.get(id);
}

export function isHowItWorksId(value: string): value is HowItWorksId {
  return CATALOG_MAP.has(value as HowItWorksId);
}
