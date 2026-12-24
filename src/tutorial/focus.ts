import { Pattern, SelectedTrack, trackIndex } from "../types/t8";
import { DrumHitSpec, TutorialStep, TutorialTarget } from "./lessons";

export interface TutorialFocus {
  targets: TutorialTarget[];
  arrow: TutorialTarget | null;
  instruction: string;
  compactInstruction: string;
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

export function resolveTutorialFocus(
  step: TutorialStep,
  ctx: { pattern: Pattern; playing: boolean; selectedTrack: SelectedTrack }
): TutorialFocus {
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
    const first = knobs[0];
    return withCopy(
      {
        targets: knobs.map((knob) => ({ kind: "knob" as const, knob })),
        arrow: first ? { kind: "knob", knob: first } : null,
      },
      knobCopy(step)
    );
  }

  if (step.shaperTargets && step.shaperTargets.length > 0) {
    const targets: TutorialTarget[] = step.shaperTargets.map((shaper) => ({
      kind: "shaper" as const,
      shaper,
    }));
    return {
      targets,
      arrow: targets[0] ?? null,
      instruction: step.shaperHint?.instruction ?? step.instruction,
      compactInstruction: step.shaperHint?.compactInstruction ?? step.compactInstruction,
    };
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
  return false;
}
