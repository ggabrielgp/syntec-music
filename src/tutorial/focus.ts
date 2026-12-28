import { Pattern, ScaleLockParams, SelectedTrack, SongArrangement, trackIndex } from "../types/t8";
import {
  DrumHitSpec,
  KnobGoal,
  readKnobValue,
  TutorialArrowBadgeSpec,
  TutorialCheckContext,
  TutorialKnobId,
  TutorialShaperId,
  TutorialStep,
  TutorialTarget,
} from "./lessons";

export type TutorialArrowBadge = TutorialArrowBadgeSpec;

export interface TutorialFocus {
  targets: TutorialTarget[];
  arrow: TutorialTarget | null;
  arrowBadge?: TutorialArrowBadge | null;
  instruction: string;
  compactInstruction: string;
}

const KNOB_LABELS: Record<TutorialKnobId, string> = {
  cutoff: "CUTOFF",
  resonance: "RESO",
  decay: "DECAY",
  env_mod: "ENV MOD",
  delay: "DELAY",
  reverb: "REVERB",
  bd_tune: "BD TUNE",
  bd_decay: "BD DECAY",
  sd_tune: "SD TUNE",
  sd_decay: "SD DECAY",
  tom_tune: "TOM TUNE",
  hc_tune: "HC TUNE",
  ch_decay: "CH DECAY",
  oh_decay: "OH DECAY",
  bass_pitch: "BASS PITCH",
};

type KnobDirection = "up" | "down" | "done";

interface EvaluatedKnobGoal {
  goal: KnobGoal;
  label: string;
  currentText: string;
  targetText: string;
  direction: KnobDirection;
  outOfRange: boolean;
}

function formatKnobValue(knob: TutorialKnobId, value: number): string {
  if (knob === "bass_pitch") {
    const rounded = Math.round(value);
    return rounded > 0 ? `+${rounded} st` : `${rounded} st`;
  }
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return `${pct}%`;
}

function evaluateKnobGoal(pattern: Pattern, goal: KnobGoal): EvaluatedKnobGoal {
  const current = readKnobValue(pattern, goal.knob);
  const tolerance = goal.knob === "bass_pitch" ? 0.5 : 0.04;
  const hasRange = goal.rangeMin !== undefined || goal.rangeMax !== undefined;
  const belowMin = goal.rangeMin !== undefined && current < goal.rangeMin - 1e-6;
  const aboveMax = goal.rangeMax !== undefined && current > goal.rangeMax + 1e-6;
  const outOfRange = hasRange ? belowMin || aboveMax : Math.abs(current - goal.applyValue) > tolerance;

  let direction: KnobDirection;
  if (belowMin) {
    direction = "up";
  } else if (aboveMax) {
    direction = "down";
  } else if (hasRange) {
    direction = "done";
  } else if (Math.abs(current - goal.applyValue) <= tolerance) {
    direction = "done";
  } else {
    direction = current < goal.applyValue ? "up" : "down";
  }

  return {
    goal,
    label: KNOB_LABELS[goal.knob],
    currentText: formatKnobValue(goal.knob, current),
    targetText: formatKnobValue(goal.knob, goal.applyValue),
    direction,
    outOfRange,
  };
}

function buildKnobGuidance(
  pattern: Pattern,
  goals: KnobGoal[]
): {
  copy: FocusCopy;
  arrowGoal: EvaluatedKnobGoal | null;
  arrowBadge: TutorialArrowBadge | null;
} {
  const evaluated = goals.map((goal) => evaluateKnobGoal(pattern, goal));
  const pending = evaluated.filter((item) => item.direction !== "done");
  const doneCount = evaluated.length - pending.length;

  const arrowGoal = pending[0] ?? evaluated[0] ?? null;
  const arrowBadge: TutorialArrowBadge | null =
    arrowGoal?.direction === "up"
      ? { label: "↑ +", direction: "up" }
      : arrowGoal?.direction === "down"
        ? { label: "↓ -", direction: "down" }
        : null;

  if (pending.length === 0 && arrowGoal) {
    return {
      copy: {
        instruction: `Mueve ligeramente ${arrowGoal.label} (actual ${arrowGoal.currentText}) para confirmar el ajuste`,
        compactInstruction: `Ajusta ${arrowGoal.label} (${arrowGoal.currentText})`,
      },
      arrowGoal,
      arrowBadge,
    };
  }

  const active = pending[0];
  const rest = pending.slice(1);
  const actionFull =
    active.direction === "up"
      ? `Sube (+) ${active.label} hacia ~${active.targetText} (actual ${active.currentText})`
      : `Baja (-) ${active.label} hacia ~${active.targetText} (actual ${active.currentText})`;
  const actionCompact =
    active.direction === "up"
      ? `${active.label} ↑+ ~${active.targetText} (${active.currentText})`
      : `${active.label} ↓- ~${active.targetText} (${active.currentText})`;

  const progressTag = evaluated.length > 1 ? ` [${doneCount + 1}/${evaluated.length}]` : "";
  const restSummary =
    rest.length > 0
      ? ` · Luego: ${rest.map((item) => `${item.label} ${item.direction === "up" ? "↑+" : "↓-"}`).join(", ")}`
      : "";
  const restCompact =
    rest.length > 0
      ? ` · +${rest.map((item) => item.label).join(", ")}`
      : "";

  return {
    copy: {
      instruction: `${actionFull}${progressTag}${restSummary}`,
      compactInstruction: `${actionCompact}${restCompact}`,
    },
    arrowGoal,
    arrowBadge,
  };
}

interface FocusCopy {
  instruction: string;
  compactInstruction: string;
}

const TRACK_COPY: Record<
  SelectedTrack,
  { select: FocusCopy; keys: FocusCopy }
> = {
  BD: {
    select: {
      instruction: "Selecciona BD: bombo que marca el pulso.",
      compactInstruction: "Elige BD: bombo del pulso.",
    },
    keys: {
      instruction: "Pulsa las teclas del bombo (marca el pulso).",
      compactInstruction: "Marca teclas del bombo (pulso).",
    },
  },
  SD: {
    select: {
      instruction: "Selecciona SD: caja del contragolpe.",
      compactInstruction: "Elige SD: caja del contragolpe.",
    },
    keys: {
      instruction: "Marca las teclas de caja (contragolpe).",
      compactInstruction: "Marca caja (contragolpe).",
    },
  },
  HC: {
    select: {
      instruction: "Selecciona HC: palma del contragolpe.",
      compactInstruction: "Elige HC: palma del contragolpe.",
    },
    keys: {
      instruction: "Marca las teclas de palma (contragolpe).",
      compactInstruction: "Marca palma (contragolpe).",
    },
  },
  TOM: {
    select: {
      instruction: "Selecciona TOM: toms que dan empuje al groove.",
      compactInstruction: "Elige TOM: empuje al groove.",
    },
    keys: {
      instruction: "Marca las teclas de tom (empuje al groove).",
      compactInstruction: "Marca tom (empuje al groove).",
    },
  },
  CH: {
    select: {
      instruction: "Selecciona CH: platillo que da movimiento.",
      compactInstruction: "Elige CH: platillo cerrado.",
    },
    keys: {
      instruction: "Marca las teclas de hat cerrado (movimiento).",
      compactInstruction: "Marca hat cerrado (movimiento).",
    },
  },
  OH: {
    select: {
      instruction: "Selecciona OH: platillo que da movimiento.",
      compactInstruction: "Elige OH: platillo abierto.",
    },
    keys: {
      instruction: "Marca las teclas de hat abierto (movimiento).",
      compactInstruction: "Marca hat abierto (movimiento).",
    },
  },
  BASS: {
    select: {
      instruction: "Selecciona BASS: bajo sintetizado 303.",
      compactInstruction: "Elige BASS: bajo 303.",
    },
    keys: {
      instruction: "Pulsa las teclas del bajo 303.",
      compactInstruction: "Marca teclas del bajo 303.",
    },
  },
};

function remainingDrumSteps(pattern: Pattern, hits: DrumHitSpec[], track: SelectedTrack): number[] {
  if (track === "BASS") return [];
  return hits
    .filter((hit) => hit.track === track && !pattern.drum_steps[trackIndex(hit.track)]?.[hit.step]?.active)
    .map((hit) => hit.step);
}

function remainingBassSteps(pattern: Pattern, step: TutorialStep): number[] {
  return (step.bassHits ?? [])
    .filter((hit) => !pattern.bass_steps[hit.step]?.active)
    .map((hit) => hit.step);
}

function unique(steps: number[]): number[] {
  return [...new Set(steps)];
}

function withCopy(focus: Omit<TutorialFocus, "instruction" | "compactInstruction">, copy: FocusCopy): TutorialFocus {
  return { ...focus, instruction: copy.instruction, compactInstruction: copy.compactInstruction };
}

function stepKeyFocus(steps: number[], copy: FocusCopy): TutorialFocus {
  const keys = unique(steps);
  return withCopy(
    {
      targets: keys.map((step) => ({ kind: "step" as const, step })),
      arrow: keys.length ? { kind: "step", step: keys[0] } : null,
    },
    copy
  );
}

function trackFocus(tracks: SelectedTrack[], copy: FocusCopy): TutorialFocus {
  return withCopy(
    {
      targets: tracks.map((track) => ({ kind: "track" as const, track })),
      arrow: tracks[0] ? { kind: "track", track: tracks[0] } : null,
    },
    copy
  );
}

function selectCopy(tracks: SelectedTrack[]): FocusCopy {
  if (tracks.length === 1) return TRACK_COPY[tracks[0]].select;
  if (tracks.includes("SD") && tracks.includes("HC")) {
    return {
      instruction: "Selecciona SD o HC: caja o palma del contragolpe.",
      compactInstruction: "Elige SD/HC: contragolpe.",
    };
  }
  if (tracks.includes("CH") && tracks.includes("OH")) {
    return {
      instruction: "Selecciona CH o OH: platillos que dan movimiento.",
      compactInstruction: "Elige CH/OH: platillos.",
    };
  }
  return {
    instruction: `Selecciona ${tracks.join(" o ")}.`,
    compactInstruction: `Elige ${tracks.join("/")}.`,
  };
}

function knobCopy(step: TutorialStep): FocusCopy {
  if (step.knobHint) return step.knobHint;
  const knobs = (step.knobGoals ?? []).map((goal) => goal.knob);
  const has = (id: (typeof knobs)[number]) => knobs.includes(id);
  if (has("cutoff") && has("resonance")) {
    return {
      instruction: "Gira CUTOFF (brillo) o RESO (filo ácido).",
      compactInstruction: "CUTOFF brillo o RESO filo.",
    };
  }
  if (has("cutoff") && has("decay")) {
    return {
      instruction: "Gira CUTOFF (brillo) o DECAY (largo).",
      compactInstruction: "CUTOFF brillo o DECAY largo.",
    };
  }
  if (has("cutoff") && has("env_mod")) {
    return {
      instruction: "Gira CUTOFF (brillo) o ENV MOD (abre el filtro).",
      compactInstruction: "CUTOFF brillo o ENV MOD.",
    };
  }
  if (has("decay") && has("resonance")) {
    return {
      instruction: "Gira DECAY (qué tan largo) o RESO (filo).",
      compactInstruction: "DECAY largo o RESO filo.",
    };
  }
  if (has("env_mod")) {
    return {
      instruction: "Gira ENV MOD: abre el filtro en cada nota.",
      compactInstruction: "ENV MOD abre el filtro.",
    };
  }
  if (has("decay")) {
    return {
      instruction: "Gira DECAY: qué tan largo suena.",
      compactInstruction: "DECAY: qué tan largo suena.",
    };
  }
  if (has("delay") && has("reverb")) {
    return {
      instruction: "Sube DELAY (eco) o REVERB (espacio).",
      compactInstruction: "DELAY eco o REVERB espacio.",
    };
  }
  if (has("delay")) {
    return {
      instruction: "Sube DELAY: eco y rebote.",
      compactInstruction: "Sube DELAY: eco.",
    };
  }
  if (has("reverb")) {
    return {
      instruction: "Sube REVERB: sensación de espacio.",
      compactInstruction: "Sube REVERB: espacio.",
    };
  }
  return { instruction: step.instruction, compactInstruction: step.compactInstruction };
}

interface EvaluatedShaper {
  shaper: TutorialShaperId;
  done: boolean;
  badge: TutorialArrowBadge;
  instruction: string;
  compactInstruction: string;
  shortLabel: string;
}

function evaluateShaperTarget(
  pattern: Pattern,
  step: TutorialStep,
  shaper: TutorialShaperId
): EvaluatedShaper {
  const bd = pattern.kit.voices[trackIndex("BD")];
  const sd = pattern.kit.voices[trackIndex("SD")];
  const tom = pattern.kit.voices[trackIndex("TOM")];
  const hc = pattern.kit.voices[trackIndex("HC")];
  const explicitGoal = step.shaperGoals?.[shaper];

  const evalSlider = (
    name: string,
    currentVal: number,
    targetVal: number,
    scaleMax: number,
    toleranceUnits: number
  ): EvaluatedShaper => {
    const cur = Math.round(Math.max(0, Math.min(1, currentVal)) * scaleMax);
    const tgt = Math.round(Math.max(0, Math.min(1, targetVal)) * scaleMax);
    const diff = tgt - cur;
    const done = Math.abs(diff) <= toleranceUnits;
    const dir: "up" | "down" = diff >= 0 ? "up" : "down";
    const arrow = dir === "up" ? "▲ Sube" : "▼ Baja";
    return {
      shaper,
      done,
      badge: {
        label: done ? `${name} ${cur}` : `${arrow} ${name} ${cur} → ${tgt}`,
        direction: dir,
      },
      instruction:
        dir === "up"
          ? `Sube ${name} de ${cur} hacia ${tgt} en Sound Shapers.`
          : `Baja ${name} de ${cur} hacia ${tgt} en Sound Shapers.`,
      compactInstruction: `${arrow} ${name} ${cur} → ${tgt}`,
      shortLabel: `${name} ${tgt}`,
    };
  };

  switch (shaper) {
    case "bd_model_909":
      return {
        shaper,
        done: bd.model === "tr909",
        badge: { label: "Pulsa TR-909", direction: "action" },
        instruction: "En Sound Shapers, pulsa BD: TR-909 para seleccionar el motor 909.",
        compactInstruction: "Pulsa BD: TR-909",
        shortLabel: "TR-909",
      };
    case "bd_model_808":
      return {
        shaper,
        done: bd.model === "tr808",
        badge: { label: "Pulsa TR-808", direction: "action" },
        instruction: "En Sound Shapers, pulsa BD: TR-808 para seleccionar el motor 808.",
        compactInstruction: "Pulsa BD: TR-808",
        shortLabel: "TR-808",
      };
    case "bd_model_606":
      return {
        shaper,
        done: bd.model === "tr606",
        badge: { label: "Pulsa TR-606", direction: "action" },
        instruction: "En Sound Shapers, pulsa BD: TR-606 para seleccionar el motor 606.",
        compactInstruction: "Pulsa BD: TR-606",
        shortLabel: "TR-606",
      };
    case "hc_clap":
      return {
        shaper,
        done: hc.hc_mode === "hand_clap",
        badge: { label: "Pulsa CLAP", direction: "action" },
        instruction: "En Sound Shapers, pulsa CLAP para el modo de HC.",
        compactInstruction: "Pulsa CLAP",
        shortLabel: "CLAP",
      };
    case "hc_noise_tom":
      return {
        shaper,
        done: hc.hc_mode === "noise_tom",
        badge: { label: "Pulsa NOISE TOM", direction: "action" },
        instruction: "En Sound Shapers, pulsa NOISE TOM para cambiar el carácter de HC.",
        compactInstruction: "Pulsa NOISE TOM",
        shortLabel: "NOISE TOM",
      };
    case "hc_high_tom":
      return {
        shaper,
        done: hc.hc_mode === "high_tom",
        badge: { label: "Pulsa HIGH TOM", direction: "action" },
        instruction: "En Sound Shapers, pulsa HIGH TOM para el modo de HC.",
        compactInstruction: "Pulsa HIGH TOM",
        shortLabel: "HIGH TOM",
      };
    case "tom_low":
      return {
        shaper,
        done: tom.tom_mode === "tom1",
        badge: { label: "Pulsa tON1 (LOW)", direction: "action" },
        instruction: "En Sound Shapers, pulsa tON1 (LOW) para el modo de TOM.",
        compactInstruction: "Pulsa tON1 (LOW)",
        shortLabel: "tON1",
      };
    case "tom_mid":
      return {
        shaper,
        done: tom.tom_mode === "tom2",
        badge: { label: "Pulsa tON2 (MID)", direction: "action" },
        instruction: "En Sound Shapers, pulsa tON2 (MID) para el modo de TOM.",
        compactInstruction: "Pulsa tON2 (MID)",
        shortLabel: "tON2",
      };
    case "bass_wave_saw":
      return {
        shaper,
        done: pattern.bass.waveform === "saw",
        badge: { label: "Pulsa 303 SAW", direction: "action" },
        instruction: "En Sound Shapers, pulsa 303 SAW para seleccionar onda diente de sierra.",
        compactInstruction: "Pulsa 303 SAW",
        shortLabel: "303 SAW",
      };
    case "bass_wave_square":
      return {
        shaper,
        done: pattern.bass.waveform === "square",
        badge: { label: "Pulsa 303 SQR", direction: "action" },
        instruction: "En Sound Shapers, pulsa 303 SQR para seleccionar onda cuadrada.",
        compactInstruction: "Pulsa 303 SQR",
        shortLabel: "303 SQR",
      };
    case "bd_od":
      return {
        shaper,
        done: Boolean(bd.overdrive_on),
        badge: { label: "Activa BD Od.On", direction: "action" },
        instruction: "En Sound Shapers, pulsa BD Od.On para activar el Overdrive del bombo.",
        compactInstruction: "Activa BD Od.On",
        shortLabel: "BD Od.On",
      };
    case "sd_od":
      return {
        shaper,
        done: Boolean(sd.overdrive_on),
        badge: { label: "Activa SD Od.On", direction: "action" },
        instruction: "En Sound Shapers, pulsa SD Od.On para activar el Overdrive de caja.",
        compactInstruction: "Activa SD Od.On",
        shortLabel: "SD Od.On",
      };
    case "bass_od":
      return {
        shaper,
        done: Boolean(pattern.bass.overdrive_on),
        badge: { label: "Activa BASS Od.On", direction: "action" },
        instruction: "En Sound Shapers, pulsa BASS Od.On para saturar el bajo 303.",
        compactInstruction: "Activa BASS Od.On",
        shortLabel: "BASS Od.On",
      };
    case "delay_sync":
      return {
        shaper,
        done: Boolean(pattern.fx.delay_sync),
        badge: { label: "Activa d.Syn", direction: "action" },
        instruction: "En Sound Shapers, pulsa d.Syn para sincronizar el Delay al tempo.",
        compactInstruction: "Activa d.Syn",
        shortLabel: "d.Syn",
      };
    case "sidechain":
      return evalSlider(
        "SC",
        pattern.fx.sidechain_depth,
        explicitGoal ?? step.apply.fx?.sidechain_depth ?? 0.5,
        100,
        5
      );
    case "bd_attack":
    case "shaper_character":
      return evalSlider(
        "BD AtK",
        bd.attack,
        explicitGoal ?? step.apply.drums?.BD?.attack ?? 0.72,
        255,
        12
      );
    case "sd_snappy":
      return evalSlider(
        "SD SnPy",
        sd.snappy,
        explicitGoal ?? step.apply.drums?.SD?.snappy ?? 0.7,
        255,
        12
      );
    case "tom_color":
      return evalSlider(
        "TOM CoLr",
        tom.color,
        explicitGoal ?? step.apply.drums?.TOM?.color ?? 0.65,
        100,
        5
      );
    case "hc_color":
      return evalSlider(
        "HC CoLr",
        hc.color,
        explicitGoal ?? step.apply.drums?.HC?.color ?? 0.65,
        100,
        5
      );
    case "od_drive":
      return evalSlider(
        "Od.dr",
        pattern.fx.overdrive_drive,
        explicitGoal ?? step.apply.fx?.overdrive_drive ?? 0.55,
        127,
        6
      );
    case "delay_feedback":
      return evalSlider(
        "DLY FB",
        pattern.fx.delay_feedback,
        explicitGoal ?? step.apply.fx?.delay_feedback ?? 0.45,
        100,
        5
      );
  }
}

function buildShaperGuidance(
  pattern: Pattern,
  step: TutorialStep
): TutorialFocus {
  const shapers = step.shaperTargets ?? [];
  const evaluated = shapers.map((shaper) => evaluateShaperTarget(pattern, step, shaper));
  const pending = evaluated.filter((item) => !item.done);
  const doneCount = evaluated.length - pending.length;
  const active = pending[0] ?? evaluated[0];
  const rest = pending.slice(1);

  if (!active) {
    return {
      targets: [],
      arrow: null,
      instruction: step.shaperHint?.instruction ?? step.instruction,
      compactInstruction: step.shaperHint?.compactInstruction ?? step.compactInstruction,
    };
  }

  const target: TutorialTarget = { kind: "shaper", shaper: active.shaper };
  const progressTag = evaluated.length > 1 ? ` [${Math.min(doneCount + 1, evaluated.length)}/${evaluated.length}]` : "";
  const restSummary =
    rest.length > 0
      ? ` · Luego: ${rest.map((item) => item.shortLabel).join(", ")}`
      : "";
  const restCompact =
    rest.length > 0 ? ` · +${rest.map((item) => item.shortLabel).join(", ")}` : "";

  return {
    targets: [target],
    arrow: target,
    arrowBadge: active.badge,
    instruction: `${active.instruction}${progressTag}${restSummary}`,
    compactInstruction: `${active.compactInstruction}${restCompact}`,
  };
}

export function resolveTutorialFocus(
  step: TutorialStep,
  ctx: {
    pattern: Pattern;
    playing: boolean;
    selectedTrack: SelectedTrack;
    djStageOpen?: boolean;
    scaleLock?: ScaleLockParams;
    songStudioOpen?: boolean;
    songMode?: boolean;
    songArrangement?: SongArrangement;
    songWavExported?: boolean;
    songCaptureRecording?: boolean;
  }
): TutorialFocus {
  const checkCtx: TutorialCheckContext = {
    pattern: ctx.pattern,
    playing: ctx.playing,
    selectedTrack: ctx.selectedTrack,
    knobBaseline: {},
    djStageOpen: ctx.djStageOpen,
    scaleLock: ctx.scaleLock,
    songStudioOpen: ctx.songStudioOpen,
    songMode: ctx.songMode,
    songArrangement: ctx.songArrangement,
    songWavExported: ctx.songWavExported,
    songCaptureRecording: ctx.songCaptureRecording,
  };

  if (step.resolveUiFocus) {
    const resolved = step.resolveUiFocus(checkCtx);
    if (resolved) {
      const target: TutorialTarget = { kind: "ui", ui: resolved.ui };
      return {
        targets: [target],
        arrow: target,
        arrowBadge: resolved.badge ?? null,
        instruction: resolved.instruction ?? step.instruction,
        compactInstruction: resolved.compactInstruction ?? step.compactInstruction,
      };
    }
  }

  if (step.resolveUiTarget) {
    const resolvedUi = step.resolveUiTarget(checkCtx);
    if (resolvedUi) {
      const target: TutorialTarget = { kind: "ui", ui: resolvedUi };
      return {
        targets: [target],
        arrow: target,
        instruction: step.instruction,
        compactInstruction: step.compactInstruction,
      };
    }
  }

  if (step.index === 0) {
    if (!ctx.playing) {
      return withCopy(
        {
          targets: [{ kind: "play" }],
          arrow: { kind: "play" },
        },
        {
          instruction: "Pulsa PLAY para arrancar el ritmo.",
          compactInstruction: "Pulsa PLAY: arranca el ritmo.",
        }
      );
    }
    if ((step.drumHits?.length ?? 0) > 0 && (step.requireTracks?.includes("BD") ?? true)) {
      if (ctx.selectedTrack !== "BD") {
        return trackFocus(["BD"], TRACK_COPY.BD.select);
      }
      const remaining = remainingDrumSteps(ctx.pattern, step.drumHits ?? [], "BD");
      const keys = remaining.length ? remaining : (step.drumHits ?? []).map((hit) => hit.step);
      const copy =
        keys.length === 4
          ? {
              instruction: "Pulsa las 4 teclas del bombo (marca el pulso).",
              compactInstruction: "Marca las 4 teclas del bombo.",
            }
          : TRACK_COPY.BD.keys;
      return stepKeyFocus(keys, copy);
    }
  }

  const drumHits = step.drumHits ?? [];
  const bassHits = step.bassHits ?? [];
  if (drumHits.length > 0 || bassHits.length > 0) {
    if (drumHits.length > 0) {
      const reqDrumTracks = (step.requireTracks ?? []).filter(
        (track): track is Exclude<SelectedTrack, "BASS"> => track !== "BASS"
      );
      const hitDrumTracks = [...new Set(drumHits.map((hit) => hit.track))];
      const drumTracks = reqDrumTracks.length > 0 ? reqDrumTracks : hitDrumTracks;
      const pendingDrumTracks = drumTracks.filter(
        (track) => remainingDrumSteps(ctx.pattern, drumHits, track).length > 0
      );

      if (pendingDrumTracks.length > 0) {
        if (pendingDrumTracks.includes(ctx.selectedTrack as Exclude<SelectedTrack, "BASS">)) {
          const remaining = remainingDrumSteps(ctx.pattern, drumHits, ctx.selectedTrack);
          return stepKeyFocus(remaining, TRACK_COPY[ctx.selectedTrack].keys);
        }
        return trackFocus(pendingDrumTracks, selectCopy(pendingDrumTracks));
      }

      if (bassHits.length === 0) {
        if (drumTracks.includes(ctx.selectedTrack as Exclude<SelectedTrack, "BASS">)) {
          return stepKeyFocus([], TRACK_COPY[ctx.selectedTrack].keys);
        }
        return trackFocus(drumTracks, selectCopy(drumTracks));
      }
    }

    if (bassHits.length > 0) {
      if (ctx.selectedTrack !== "BASS") {
        return trackFocus(["BASS"], TRACK_COPY.BASS.select);
      }
      return stepKeyFocus(remainingBassSteps(ctx.pattern, step), TRACK_COPY.BASS.keys);
    }
  }

  if (step.knobGoals && step.knobGoals.length > 0) {
    const knobs = step.knobGoals.map((goal) => goal.knob);
    const { copy, arrowGoal, arrowBadge } = buildKnobGuidance(
      ctx.pattern,
      step.knobGoals
    );
    const fallbackCopy = knobCopy(step);
    return withCopy(
      {
        targets: knobs.map((knob) => ({ kind: "knob" as const, knob })),
        arrow: arrowGoal
          ? { kind: "knob", knob: arrowGoal.goal.knob }
          : knobs[0]
            ? { kind: "knob", knob: knobs[0] }
            : null,
        arrowBadge,
      },
      copy.instruction ? copy : fallbackCopy
    );
  }

  if (step.shaperTargets && step.shaperTargets.length > 0) {
    return buildShaperGuidance(ctx.pattern, step);
  }

  return {
    targets: step.targets,
    arrow: step.targets[0] ?? null,
    instruction: step.instruction,
    compactInstruction: step.compactInstruction,
  };
}

export function sameTarget(a: TutorialTarget | null, b: TutorialTarget | null): boolean {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === "play") return true;
  if (a.kind === "track" && b.kind === "track") return a.track === b.track;
  if (a.kind === "step" && b.kind === "step") return a.step === b.step;
  if (a.kind === "knob" && b.kind === "knob") return a.knob === b.knob;
  if (a.kind === "shaper" && b.kind === "shaper") return a.shaper === b.shaper;
  if (a.kind === "ui" && b.kind === "ui") return a.ui === b.ui;
  return false;
}
