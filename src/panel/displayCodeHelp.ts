export interface DisplayCodeExplanation {
  code: string;
  title: string;
  meaning: string;
  tip?: string;
  category: string;
  isAbbreviation: boolean;
}

export interface DisplayGlossaryEntry {
  code: string;
  meaning: string;
}

export interface DisplayGlossaryGroup {
  category: string;
  items: readonly DisplayGlossaryEntry[];
}

const BANK_LETTERS = ["A", "B", "C", "D"] as const;

const DELAY_SYNC_LABELS: Record<string, { label: string; extra?: string }> = {
  "1-32": { label: "1/32 (fusa)" },
  "16t": { label: "Tresillo de semicorchea (16t)" },
  "32d": { label: "Fusa con puntillo (32d)" },
  "1-16": {
    label: "Página 1 (Pasos 1–16) o Delay 1/16",
    extra:
      "Al navegar pasos indica la primera página (1–16). Al girar SHIFT + DELAY indica división sincronizada de semicorchea (1/16).",
  },
  "8t": { label: "Tresillo de corchea (8t)" },
  "16d": { label: "Semicorchea con puntillo (16d)" },
  "1-8": { label: "1/8 (corchea)" },
  "4t": { label: "Tresillo de negra (4t)" },
  "8d": { label: "Corchea con puntillo (8d)" },
  "1-4": {
    label: "Delay 1/4 (negra) o Sub-paso cuádruple",
    extra:
      "En SHIFT + DELAY ajusta repeticiones cada negra (1/4). En edición de sub-paso divide un paso en 4 golpes.",
  },
  "2t": { label: "Tresillo de blanca (2t)" },
  "4d": { label: "Negra con puntillo (4d)" },
  "1-2": {
    label: "Delay 1/2 (blanca) o Sub-paso doble",
    extra:
      "En SHIFT + DELAY ajusta repeticiones cada blanca (1/2). En edición de sub-paso divide un paso en 2 golpes.",
  },
  "1t": { label: "Tresillo de redonda (1t)" },
  "2d": { label: "Blanca con puntillo (2d)" },
  "1-1": { label: "1/1 (redonda completa)" },
};

const EXACT_CODES: Record<string, Omit<DisplayCodeExplanation, "code">> = {
  // Accent & Slide modes
  "R.ACC": {
    title: "Acento global de batería",
    meaning:
      "Activa el modo de acento para la batería: los pasos encendidos enfatizan con más pegada todos los golpes de ese paso.",
    tip: "Mantén ACCENT y gira TEMPO/VALUE para ajustar la intensidad global (0–255).",
    category: "Ritmo y Acento",
    isAbbreviation: true,
  },
  "B.ACC": {
    title: "Acento de bajo (303)",
    meaning:
      "Modo para pintar acentos en los pasos del bajo: añade más volumen y mordida resonante estilo TB-303.",
    tip: "Pulsa ACCENT de nuevo en BASS para alternar entre b.ACC, b.SLd y STEP.",
    category: "Bajo 303",
    isAbbreviation: true,
  },
  "B.SLD": {
    title: "Slide / Glissando de bajo (303)",
    meaning:
      "Modo para pintar slides en los pasos del bajo: desliza suavemente el tono hacia la siguiente nota sin re-disparar el ataque.",
    tip: "Enciende pasos en el secuenciador para crear líneas ácidas con deslizamiento.",
    category: "Bajo 303",
    isAbbreviation: true,
  },
  ACC: {
    title: "Modo Acento",
    meaning: "Indica que el modo de edición de acentos está activo.",
    tip: "Usa los botones de paso 1–16 para encender o apagar acentos.",
    category: "Ritmo y Acento",
    isAbbreviation: true,
  },

  // FX Sends & Toggles
  "D.SND": {
    title: "Envío de Delay por pista",
    meaning:
      "Ajusta cuánta señal de la pista actual se envía al efecto Delay (eco).",
    tip: "Gira TEMPO/VALUE para subir o bajar el envío (0–127) y pulsa otra pista o ACCENT (M.In) para cambiar de destino.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "R.SND": {
    title: "Envío de Reverb por pista",
    meaning:
      "Ajusta cuánta señal de la pista actual se envía al efecto Reverb (espacio/sala).",
    tip: "Gira TEMPO/VALUE para ajustar el envío (0–127). Pulsa STEP 1 para salir.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "M.IN": {
    title: "Destino Mix In (Entrada auxiliar)",
    meaning:
      "Selecciona la entrada externa Mix In como destino para el envío de Delay o Reverb.",
    tip: "Gira TEMPO/VALUE para controlar el envío de la entrada auxiliar.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "D.ON": {
    title: "Delay activado",
    meaning: "El efecto Delay (eco) está encendido en el patrón.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "D.OF": {
    title: "Delay desactivado",
    meaning: "El efecto Delay (eco) está apagado.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "R.ON": {
    title: "Reverb activada",
    meaning: "El efecto Reverb (reverberación) está encendido en el patrón.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "R.OF": {
    title: "Reverb desactivada",
    meaning: "El efecto Reverb (reverberación) está apagado.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "OD.ON": {
    title: "Overdrive activado",
    meaning:
      "La saturación/distorsión Overdrive está activa, dando más agresividad y armónicos al sonido.",
    tip: "Puedes alternar Overdrive con SHIFT + botón de Overdrive/Distorsión.",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  "OD.OF": {
    title: "Overdrive desactivado",
    meaning: "La saturación Overdrive está apagada (señal limpia).",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },
  SC: {
    title: "Sidechain (bombeo del bajo)",
    meaning:
      "Comprime automáticamente el bajo cuando golpea el bombo para dejar espacio en la mezcla.",
    tip: "Gira TEMPO/VALUE: OFF lo apaga, 1–50 ajusta la profundidad (depth) y 51–100 ajusta el sostenimiento (sustain).",
    category: "Efectos (FX)",
    isAbbreviation: true,
  },

  // Bass waveform & slide
  SAW: {
    title: "Onda Diente de Sierra (Sawtooth)",
    meaning:
      "Oscilador del bajo 303 en forma Saw: brillante, rica en armónicos y clásica para techno y acid.",
    tip: "Alterna entre SAw y Sqr para cambiar el carácter del bajo.",
    category: "Bajo 303",
    isAbbreviation: true,
  },
  SQR: {
    title: "Onda Cuadrada (Square)",
    meaning:
      "Oscilador del bajo 303 en forma Square: más hueca, redonda y profunda en graves.",
    tip: "Alterna entre Sqr y SAw para comparar ambos timbres.",
    category: "Bajo 303",
    isAbbreviation: true,
  },
  "SL.ON": {
    title: "Slide activado en el paso",
    meaning: "El deslizamiento de tono (glissando) está encendido para este paso del bajo.",
    category: "Bajo 303",
    isAbbreviation: true,
  },
  "SL.OF": {
    title: "Slide desactivado en el paso",
    meaning: "El deslizamiento de tono está apagado en este paso del bajo.",
    category: "Bajo 303",
    isAbbreviation: true,
  },

  // Step editing flags
  "N.OFF": {
    title: "Paso de bajo apagado",
    meaning: "Este paso del secuenciador de bajo está en silencio (sin nota).",
    tip: "Gira TEMPO/VALUE o toca una tecla del piano para asignar una nota.",
    category: "Edición de pasos",
    isAbbreviation: true,
  },
  "N.TIE": {
    title: "Nota ligada (Tie)",
    meaning:
      "Prolonga la nota del paso anterior sin volver a disparar el ataque, creando notas más largas.",
    tip: "Úsalo junto con Slide para fraseos fluidos de sintetizador 303.",
    category: "Edición de pasos",
    isAbbreviation: true,
  },
  "A.ON": {
    title: "Acento del paso activado",
    meaning: "El paso seleccionado tiene el acento encendido (golpe más fuerte y brillante).",
    category: "Edición de pasos",
    isAbbreviation: true,
  },
  "A.OF": {
    title: "Acento del paso desactivado",
    meaning: "El paso seleccionado no tiene acento.",
    category: "Edición de pasos",
    isAbbreviation: true,
  },
  "S.ON": {
    title: "Slide del paso activado",
    meaning: "El paso seleccionado deslizará su tono hacia la siguiente nota.",
    category: "Edición de pasos",
    isAbbreviation: true,
  },
  "S.OF": {
    title: "Slide del paso desactivado",
    meaning: "El paso seleccionado suena sin deslizamiento de tono.",
    category: "Edición de pasos",
    isAbbreviation: true,
  },

  // Sub-steps
  OFF: {
    title: "Desactivado (OFF)",
    meaning: "La función o sub-paso actual está apagada (valor 0).",
    category: "Secuenciador",
    isAbbreviation: true,
  },
  "1_2": {
    title: "Sub-paso doble (1/2)",
    meaning: "Divide este paso de batería en 2 golpes seguidos (redoble doble).",
    tip: "Mantén la pista y pulsa el paso para ciclar: OFF → 1_2 → 1_3 → 1_4 → FLAn.",
    category: "Sub-pasos",
    isAbbreviation: true,
  },
  "1_3": {
    title: "Sub-paso tresillo (1/3)",
    meaning: "Divide este paso de batería en 3 golpes rápidos (tresillo).",
    tip: "Ideal para redobles de hi-hat, caja o fills modernos.",
    category: "Sub-pasos",
    isAbbreviation: true,
  },
  "1-3": {
    title: "Sub-paso tresillo (1/3)",
    meaning: "Divide este paso de batería en 3 golpes rápidos (tresillo).",
    tip: "Ideal para redobles de hi-hat, caja o fills modernos.",
    category: "Sub-pasos",
    isAbbreviation: true,
  },
  "1_4": {
    title: "Sub-paso cuádruple (1/4)",
    meaning: "Divide este paso de batería en 4 golpes rápidos (redoble cuádruple).",
    tip: "Excelente para rolls de snare o hi-hats acelerados.",
    category: "Sub-pasos",
    isAbbreviation: true,
  },
  FLAN: {
    title: "Flam (redoble doble rápido)",
    meaning:
      "Dispara una nota de adorno muy pegada antes del golpe principal, dando efecto de dos baquetas.",
    tip: "Muy usado en cajas (SD) y toms para dar un toque humano.",
    category: "Sub-pasos",
    isAbbreviation: true,
  },

  // Pattern & Sequencer operations
  "17-32": {
    title: "Página 2 (Pasos 17–32)",
    meaning:
      "Muestra y edita la segunda mitad de un patrón de 32 pasos (compás 2).",
    tip: "Pulsa el selector de página para volver a los pasos 1–16.",
    category: "Secuenciador",
    isAbbreviation: true,
  },
  FILL: {
    title: "Fill en vivo (Redoble)",
    meaning:
      "Dispara un patrón de relleno/redoble temporal mientras está activo para crear transiciones.",
    category: "Secuenciador",
    isAbbreviation: true,
  },
  "F.PTN": {
    title: "Patrón de Fill",
    meaning: "Selecciona o activa el modo de patrón de relleno (Fill Pattern).",
    category: "Secuenciador",
    isAbbreviation: true,
  },
  LOOP: {
    title: "Modo Step Loop",
    meaning:
      "Permite repetir en bucle un solo paso o un rango de pasos mientras suena el patrón.",
    tip: "Pulsa o arrastra entre dos botones de paso para fijar el rango del bucle.",
    category: "Secuenciador",
    isAbbreviation: true,
  },
  "R.RHY": {
    title: "Ritmo aleatorio (Random Rhythm)",
    meaning: "Genera automáticamente una nueva secuencia de batería aleatoria.",
    tip: "Si quieres volver a la versión guardada, usa Reload (rLdr o rLod).",
    category: "Patrones",
    isAbbreviation: true,
  },
  "R.BAS": {
    title: "Bajo aleatorio (Random Bass)",
    meaning:
      "Genera automáticamente una nueva línea de bajo 303 aleatoria con notas, acentos y slides.",
    tip: "Si quieres recuperar el bajo guardado, usa Reload Bass (rLdb).",
    category: "Patrones",
    isAbbreviation: true,
  },
  "CL.AL": {
    title: "Borrar todo el patrón (Clear All)",
    meaning: "Limpia todos los pasos de batería y de bajo del patrón actual.",
    tip: "Usa Reload (rLod) si lo presionaste por error y tenías el patrón guardado.",
    category: "Patrones",
    isAbbreviation: true,
  },
  "CL.IN": {
    title: "Borrar pista actual (Clear Instrument)",
    meaning: "Borra únicamente los pasos del instrumento seleccionado.",
    category: "Patrones",
    isAbbreviation: true,
  },
  RLOD: {
    title: "Recargar patrón completo (Reload)",
    meaning:
      "Restaura batería y bajo del patrón actual a su última versión guardada.",
    category: "Patrones",
    isAbbreviation: true,
  },
  RLDR: {
    title: "Recargar solo batería (Reload Rhythm)",
    meaning: "Restaura únicamente las pistas de batería a la última versión guardada.",
    category: "Patrones",
    isAbbreviation: true,
  },
  RLDB: {
    title: "Recargar solo bajo (Reload Bass)",
    meaning: "Restaura únicamente la secuencia de bajo 303 a la última versión guardada.",
    category: "Patrones",
    isAbbreviation: true,
  },
  PTN: {
    title: "Guardar solo el patrón actual",
    meaning:
      "En modo WRITE, guarda únicamente los cambios del patrón activo.",
    tip: "Gira TEMPO/VALUE para elegir entre Ptn y ALL; pulsa STEP 2 (ENTER) para confirmar.",
    category: "Patrones",
    isAbbreviation: true,
  },
  ALL: {
    title: "Guardar todo el banco (64 patrones)",
    meaning: "En modo WRITE, guarda los 64 patrones completos del banco en memoria.",
    tip: "Pulsa STEP 2 (ENTER) para confirmar o STEP 1 (EXIT) para cancelar.",
    category: "Patrones",
    isAbbreviation: true,
  },
  SAVE: {
    title: "Guardado exitoso",
    meaning: "Los cambios del patrón o banco se guardaron correctamente.",
    category: "Patrones",
    isAbbreviation: true,
  },
  WRIT: {
    title: "Modo Guardar (Write)",
    meaning: "Prepara el guardado del patrón actual o de todo el banco.",
    tip: "Elige Ptn o ALL con TEMPO/VALUE y confirma con STEP 2.",
    category: "Patrones",
    isAbbreviation: true,
  },
  REC: {
    title: "Grabación activa",
    meaning:
      "Graba en tiempo real los golpes de batería o notas de bajo que toques mientras corre el secuenciador.",
    category: "Transporte",
    isAbbreviation: true,
  },
  STOP: {
    title: "Detenido",
    meaning: "Se detuvo la grabación en tiempo real o la reproducción.",
    category: "Transporte",
    isAbbreviation: true,
  },
  STEP: {
    title: "Modo edición de pasos",
    meaning:
      "Los 16 botones inferiores controlan directamente qué pasos se encienden o apagan.",
    category: "Secuenciador",
    isAbbreviation: true,
  },
  MUTE: {
    title: "Pista silenciada (Mute)",
    meaning:
      "La pista seleccionada está silenciada y no sonará hasta que la reactives.",
    tip: "Mantén SHIFT y pulsa el botón de la pista para activar o quitar el silencio.",
    category: "Mezcla",
    isAbbreviation: true,
  },

  // Track names
  BD: {
    title: "Bombo (Bass Drum)",
    meaning: "Pista de bombo electrónico tipo TR-808/909 seleccionada o des-silenciada.",
    category: "Pistas",
    isAbbreviation: true,
  },
  SD: {
    title: "Caja / Redoblante (Snare Drum)",
    meaning: "Pista de caja/redoblante seleccionada o des-silenciada.",
    category: "Pistas",
    isAbbreviation: true,
  },
  HC: {
    title: "Palmas (Hand Clap)",
    meaning: "Pista de palmas electrónicas (Clap) seleccionada o des-silenciada.",
    category: "Pistas",
    isAbbreviation: true,
  },
  TOM: {
    title: "Tom de batería",
    meaning: "Pista de tom electrónico seleccionada o des-silenciada.",
    category: "Pistas",
    isAbbreviation: true,
  },
  CH: {
    title: "Hi-Hat cerrado (Closed Hat)",
    meaning: "Pista de platillo charles cerrado seleccionada o des-silenciada.",
    category: "Pistas",
    isAbbreviation: true,
  },
  OH: {
    title: "Hi-Hat abierto (Open Hat)",
    meaning: "Pista de platillo charles abierto seleccionada o des-silenciada.",
    category: "Pistas",
    isAbbreviation: true,
  },
  BASS: {
    title: "Sintetizador de Bajo (TB-303)",
    meaning: "Pista del sintetizador monofónico de bajo seleccionada o des-silenciada.",
    category: "Pistas",
    isAbbreviation: true,
  },
};

export function explainDisplayCode(rawValue: string): DisplayCodeExplanation {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return {
      code: "---",
      title: "Pantalla en espera",
      meaning: "No hay ningún código activo en este momento.",
      category: "Pantalla",
      isAbbreviation: false,
    };
  }

  const upper = trimmed.toUpperCase();

  // 1. BPM (e.g. 124.0, 160.0, 95.5)
  if (/^\d{2,3}\.\d$/.test(trimmed)) {
    return {
      code: trimmed,
      title: "Tempo actual (BPM)",
      meaning: `Velocidad de reproducción: ${trimmed} pulsaciones por minuto (BPM).`,
      tip: "Gira TEMPO/VALUE para cambiar la velocidad. Mantén SHIFT mientras giras para ajustar en pasos de 0.1 BPM.",
      category: "Transporte",
      isAbbreviation: false,
    };
  }

  // 2. Pattern code (A01 - D16)
  const patMatch = /^([A-D])(0[1-9]|1[0-6])$/.exec(upper);
  if (patMatch) {
    const [, bankLetter, slot] = patMatch;
    return {
      code: upper,
      title: `Banco ${bankLetter} · Patrón ${slot}`,
      meaning: `Patrón activo en memoria: ranura ${slot} de 16 dentro del Banco ${bankLetter}.`,
      tip: "En modo PATTERN, pulsa los pasos 1–16 para cambiar de patrón o mantén PATTERN + 1–4 para cambiar de banco.",
      category: "Patrones",
      isAbbreviation: false,
    };
  }

  // 3. Exact lookup
  const exact = EXACT_CODES[upper];
  if (exact) {
    return { code: trimmed, ...exact };
  }

  // 4. Delay sync divisions (e.g. 1-32, 16t, 32d, 1-16, 8t, 16d, 1-8, 4t, 8d, 1-4, 2t, 4d, 1-2, 1t, 2d, 1-1)
  const normalizedDiv = trimmed.toLowerCase().replace("_", "-");
  const delayDiv = DELAY_SYNC_LABELS[normalizedDiv];
  if (delayDiv) {
    return {
      code: trimmed,
      title: delayDiv.extra ? delayDiv.label : `División de Delay: ${delayDiv.label}`,
      meaning:
        delayDiv.extra ??
        `Sincroniza el tiempo del eco (Delay) al tempo del patrón en subdivisión ${delayDiv.label}.`,
      tip: "Ajusta este valor girando SHIFT + DELAY cuando el sincronismo al tempo está activo.",
      category: "Efectos (FX)",
      isAbbreviation: true,
    };
  }

  // 5. Bank switch (bAn.1 - bAn.4)
  const bankMatch = /^BAN\.([1-4])$/.exec(upper);
  if (bankMatch) {
    const idx = Number(bankMatch[1]) - 1;
    const bankLetter = BANK_LETTERS[idx] ?? "A";
    return {
      code: trimmed,
      title: `Cambio de banco (Banco ${bankLetter})`,
      meaning: `Se seleccionó el Banco ${bankLetter} (patrones ${bankLetter}01 a ${bankLetter}16).`,
      tip: "Mantén PATTERN y pulsa los botones 1, 2, 3 o 4 para saltar entre los bancos A, B, C y D.",
      category: "Patrones",
      isAbbreviation: true,
    };
  }

  // 6. Octave (OC.1 - OC.7)
  const octMatch = /^OC\.([1-7])$/.exec(upper);
  if (octMatch) {
    const oct = octMatch[1];
    return {
      code: trimmed,
      title: `Octava del teclado (${oct})`,
      meaning: `El teclado de bajo ahora toca en la octava ${oct} (más bajo = más grave, más alto = más agudo).`,
      tip: "Usa los botones de octava para subir o bajar el registro de las notas 303.",
      category: "Bajo 303",
      isAbbreviation: true,
    };
  }

  // 7. Transpose (tr.+3, tr.-2, tr.0)
  const trMatch = /^TR\.([+-]?\d{1,2})$/.exec(upper);
  if (trMatch) {
    const semi = trMatch[1];
    return {
      code: trimmed,
      title: `Transposición de bajo (${semi} st)`,
      meaning: `Desplaza todas las notas del patrón de bajo ${semi} semitonos hacia arriba o abajo.`,
      tip: "Ideal para cambiar la tonalidad del bajo en vivo sin reprogramar los pasos.",
      category: "Bajo 303",
      isAbbreviation: true,
    };
  }

  // 8. Probability (P.0 - P.100)
  const probMatch = /^P\.(\d{1,3})$/.exec(upper);
  if (probMatch) {
    const pct = Number(probMatch[1]);
    return {
      code: trimmed,
      title: `Probabilidad (${pct}%)`,
      meaning: `Define qué porcentaje de veces (${pct}%) sonará este paso o patrón al reproducirse.`,
      tip: "Valores entre 50% y 85% generan variaciones orgánicas y menos repetitivas.",
      category: "Edición de pasos",
      isAbbreviation: true,
    };
  }

  // 9. Velocity (v.0 - v.10)
  const velMatch = /^V\.(\d{1,2})$/.exec(upper);
  if (velMatch) {
    const vel = Number(velMatch[1]);
    return {
      code: trimmed,
      title: `Velocidad / Intensidad (${vel}/10)`,
      meaning: `Controla qué tan fuerte suena este paso de batería (${vel} de 10).`,
      tip: "Usa valores bajos (3–6) para notas fantasma (ghost notes) y 9–10 para golpes principales.",
      category: "Edición de pasos",
      isAbbreviation: true,
    };
  }

  // 10. Step note (n.C0 - n.C7)
  const stepNoteMatch = /^N\.([A-G]#?[0-7])$/.exec(upper);
  if (stepNoteMatch) {
    const note = stepNoteMatch[1];
    return {
      code: trimmed,
      title: `Nota del paso (${note})`,
      meaning: `El paso seleccionado del bajo disparará la nota musical ${note}.`,
      tip: "Gira TEMPO/VALUE para cambiar de nota, silenciar (n.oFF) o ligar (n.tIE).",
      category: "Bajo 303",
      isAbbreviation: true,
    };
  }

  // 11. Keyboard step edit cursor (St. 1 - St.32)
  const stMatch = /^ST\.\s*(\d{1,2})$/.exec(upper);
  if (stMatch) {
    const stepNum = Number(stMatch[1]);
    return {
      code: trimmed,
      title: `Paso de bajo #${stepNum}`,
      meaning: `Estás editando el paso ${stepNum} de la secuencia de bajo desde el teclado.`,
      tip: "Toca una nota para grabarla en este paso y avanzar automáticamente, o gira TEMPO/VALUE para moverte.",
      category: "Bajo 303",
      isAbbreviation: true,
    };
  }

  // 12. Shuffle / Track step shift (SH.+1, SH.-1, SH.0..SH.50, SH.-50)
  const shShiftMatch = /^SH\.([+-])1$/.exec(upper);
  if (shShiftMatch) {
    const dir = shShiftMatch[1];
    return {
      code: trimmed,
      title:
        dir === "+"
          ? "Desplazar pista (+1 paso)"
          : "Desplazar pista (-1 paso) / Shuffle -1%",
      meaning:
        dir === "+"
          ? "Rota todos los pasos de la pista seleccionada 1 posición hacia adelante."
          : "Rota la pista 1 paso hacia atrás (o ajusta el Shuffle/Swing a -1% si estás en modo Shuffle).",
      tip: "Mantén un botón de instrumento y gira TEMPO/VALUE para rotar su ritmo.",
      category: "Secuenciador",
      isAbbreviation: true,
    };
  }

  const shMatch = /^SH\.(-?\d{1,2})$/.exec(upper);
  if (shMatch) {
    const pct = Number(shMatch[1]);
    return {
      code: trimmed,
      title: `Shuffle / Swing (${pct}%)`,
      meaning:
        pct === 0
          ? "Ritmo completamente recto (sin swing)."
          : `Aplica un ${pct}% de swing desplazando los pasos pares para dar más groove.`,
      tip: "Valores entre 10% y 30% dan un groove clásico de house y electro.",
      category: "Secuenciador",
      isAbbreviation: true,
    };
  }

  // 13. Pattern length (L.16, L.32, L.1..L.32)
  const lenMatch = /^L\.(\d{1,2})$/.exec(upper);
  if (lenMatch) {
    const steps = Number(lenMatch[1]);
    return {
      code: trimmed,
      title: `Longitud del patrón (${steps} pasos)`,
      meaning: `El patrón actual dura ${steps} pasos (${steps <= 16 ? "1 compás" : "2 compases"}) antes de repetirse.`,
      tip: "Usa 32 pasos para crear frases más largas con variaciones en el segundo compás.",
      category: "Patrones",
      isAbbreviation: true,
    };
  }

  // 14. Step Loop range (LP.1, LP.1-4)
  const lpMatch = /^LP\.(\d{1,2})(?:-(\d{1,2}))?$/.exec(upper);
  if (lpMatch) {
    const start = Number(lpMatch[1]);
    const end = lpMatch[2] ? Number(lpMatch[2]) : null;
    return {
      code: trimmed,
      title: end ? `Step Loop (pasos ${start}–${end})` : `Step Loop (paso ${start})`,
      meaning: end
        ? `Repite en bucle únicamente desde el paso ${start} hasta el paso ${end}.`
        : `Repite en bucle continuamente solo el paso ${start} (efecto stutter/redoble).`,
      tip: "Sal del modo LOOP para que el patrón continúe normalmente.",
      category: "Secuenciador",
      isAbbreviation: true,
    };
  }

  // 15. Standalone musical note name (e.g. C#3, A2, F4)
  if (/^[A-G]#?[0-8]$/.test(upper)) {
    return {
      code: upper,
      title: `Nota ${upper}`,
      meaning: `Nota musical ${upper} tocada o previsualizada en el sintetizador de bajo.`,
      category: "Bajo 303",
      isAbbreviation: false,
    };
  }

  // 16. Signed pitch / tuning (+5, -12, +0)
  if (/^[+-]\d{1,2}$/.test(trimmed)) {
    return {
      code: trimmed,
      title: `Afinación / Pitch (${trimmed})`,
      meaning: `Ajuste de afinación de ${trimmed} semitonos respecto al tono base.`,
      category: "Síntesis",
      isAbbreviation: false,
    };
  }

  // 17. Plain integer values (knob 0–100, send 0–127, accent 0–255, delay ms 20–1800)
  if (/^\d{1,4}$/.test(trimmed)) {
    const num = Number(trimmed);
    if (num <= 100) {
      return {
        code: trimmed,
        title: `Valor de parámetro (${num})`,
        meaning: `Nivel actual de la perilla o ajuste (${num} de 100). En modo Sidechain: 1–50 regula profundidad y 51–100 regula sostenimiento.`,
        category: "Parámetro",
        isAbbreviation: false,
      };
    }
    if (num <= 255) {
      return {
        code: trimmed,
        title: `Nivel / Tiempo (${num})`,
        meaning: `Valor numérico activo (${num}): puede corresponder a envío FX (0–127), intensidad de acento (0–255) o tiempo de Delay (${num} ms).`,
        category: "Parámetro",
        isAbbreviation: false,
      };
    }
    return {
      code: trimmed,
      title: `Tiempo de Delay (${num} ms)`,
      meaning: `Retardo libre del eco ajustado a ${num} milisegundos.`,
      tip: "Ajusta con SHIFT + DELAY cuando el sincronismo al tempo está desactivado.",
      category: "Efectos (FX)",
      isAbbreviation: false,
    };
  }

  // 18. Fallback
  return {
    code: trimmed,
    title: "Código de pantalla T-8",
    meaning: `Indicador de estado actual mostrado en la pantalla LED: "${trimmed}".`,
    category: "Pantalla",
    isAbbreviation: true,
  };
}

export const DISPLAY_CODE_GLOSSARY: readonly DisplayGlossaryGroup[] = [
  {
    category: "Efectos y Envíos (FX)",
    items: [
      { code: "d.Snd", meaning: "Envío de Delay por pista (0–127)" },
      { code: "r.Snd", meaning: "Envío de Reverb por pista (0–127)" },
      { code: "M.In", meaning: "Destino Mix In (entrada auxiliar)" },
      { code: "Od.On / Od.OF", meaning: "Overdrive (distorsión) encendido / apagado" },
      { code: "SC", meaning: "Sidechain (1–50 depth, 51–100 sustain)" },
      { code: "D.ON / R.ON", meaning: "Delay / Reverb activado (D.OF / R.OF apagado)" },
      { code: "1-32 .. 1-1", meaning: "División sincronizada de Delay (t = tresillo, d = puntillo)" },
    ],
  },
  {
    category: "Bajo 303 (TB-303)",
    items: [
      { code: "b.ACC", meaning: "Modo pintar acentos en el bajo" },
      { code: "b.SLd", meaning: "Modo pintar slides (glissando) en el bajo" },
      { code: "SAw / Sqr", meaning: "Forma de onda: diente de sierra / cuadrada" },
      { code: "OC.1 – OC.7", meaning: "Octava activa del teclado de bajo" },
      { code: "n.oFF / n.tIE", meaning: "Paso en silencio / nota ligada al paso anterior" },
      { code: "A.On / S.On", meaning: "Acento / Slide activado en el paso (OF = apagado)" },
      { code: "St. 1 – St.32", meaning: "Número de paso editado desde el teclado" },
      { code: "tr.+3 / tr.-2", meaning: "Transposición del bajo en semitonos" },
    ],
  },
  {
    category: "Ritmo, Pasos y Secuenciador",
    items: [
      { code: "r.ACC", meaning: "Acento global de batería por paso" },
      { code: "P.0 – P.100", meaning: "Probabilidad de disparo del paso (%)" },
      { code: "v.0 – v.10", meaning: "Velocidad / intensidad del golpe de batería" },
      { code: "1_2 / 1_3 / 1_4", meaning: "Sub-pasos (redoble doble, tresillo o cuádruple)" },
      { code: "FLAn", meaning: "Flam (doble golpe rápido tipo baqueta)" },
      { code: "SH.0 / SH.+1", meaning: "Shuffle/Swing (%) o rotar pista ±1 paso" },
      { code: "FILL / F.PTN", meaning: "Redoble en vivo / patrón de Fill" },
      { code: "LOOP / LP.1-4", meaning: "Bucle de paso o rango de pasos (Step Loop)" },
    ],
  },
  {
    category: "Patrones, Bancos y Memoria",
    items: [
      { code: "A01 – D16", meaning: "Banco (A–D) y número de patrón activo (01–16)" },
      { code: "bAn.1 – bAn.4", meaning: "Cambio de banco (1=A, 2=B, 3=C, 4=D)" },
      { code: "L.16 / L.32", meaning: "Longitud del patrón (16 o 32 pasos)" },
      { code: "1-16 / 17-32", meaning: "Página visible del secuenciador (compás 1 o 2)" },
      { code: "R.RHY / R.BAS", meaning: "Generar ritmo o bajo aleatorio (Random)" },
      { code: "CL.AL / CL.IN", meaning: "Borrar todo el patrón / borrar pista actual" },
      { code: "rLod / rLdr / rLdb", meaning: "Recargar guardado: todo / batería / bajo" },
      { code: "Ptn / ALL / SAVE", meaning: "Guardar patrón actual / todo el banco / listo" },
    ],
  },
];
