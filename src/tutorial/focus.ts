import { Pattern, SelectedTrack, trackIndex } from "../types/t8";
import { DrumHitSpec, TutorialStep, TutorialTarget } from "./lessons";

export interface TutorialFocus {
  targets: TutorialTarget[];
  arrow: TutorialTarget | null;
  instruction: string;
}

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

function stepKeyFocus(steps: number[], instruction: string): TutorialFocus {
  const keys = unique(steps);
  return {
    targets: keys.map((step) => ({ kind: "step" as const, step })),
    arrow: keys.length ? { kind: "step", step: keys[0] } : null,
    instruction,
  };
}

function trackFocus(tracks: SelectedTrack[], instruction: string): TutorialFocus {
  return {
    targets: tracks.map((track) => ({ kind: "track" as const, track })),
    arrow: tracks[0] ? { kind: "track", track: tracks[0] } : null,
    instruction,
  };
}

export function resolveTutorialFocus(
  step: TutorialStep,
  ctx: { pattern: Pattern; playing: boolean; selectedTrack: SelectedTrack }
): TutorialFocus {
  if (step.index === 0) {
    if (!ctx.playing) {
      return {
        targets: [{ kind: "play" }],
        arrow: { kind: "play" },
        instruction: "Pulsa PLAY primero para arrancar el audio.",
      };
    }
    if (ctx.selectedTrack !== "BD") {
      return trackFocus(["BD"], "Ahora selecciona BASS DRUM.");
    }
    const remaining = remainingDrumSteps(ctx.pattern, step.drumHits ?? [], "BD");
    return stepKeyFocus(
      remaining.length ? remaining : (step.drumHits ?? []).map((hit) => hit.step),
      "Pulsa las teclas del kick que faltan."
    );
  }

  if (step.index === 1 || step.index === 2) {
    const allowed = step.requireTracks ?? [];
    const hits = step.drumHits ?? [];
    const selectedAllowed = allowed.includes(ctx.selectedTrack);
    if (!selectedAllowed) {
      const pending = allowed.filter((track) => remainingDrumSteps(ctx.pattern, hits, track).length > 0);
      return trackFocus(
        pending.length ? pending : allowed,
        allowed.length > 1
          ? `Selecciona ${allowed.join(" o ")}.`
          : `Selecciona ${allowed[0] ?? "la pista"}.`
      );
    }
    const remaining = remainingDrumSteps(ctx.pattern, hits, ctx.selectedTrack);
    if (remaining.length === 0) {
      const nextTrack = allowed.find(
        (track) => track !== ctx.selectedTrack && remainingDrumSteps(ctx.pattern, hits, track).length > 0
      );
      if (nextTrack) return trackFocus([nextTrack], `Ahora selecciona ${nextTrack}.`);
    }
    return stepKeyFocus(remaining, "Pulsa las teclas iluminadas de esta pista.");
  }

  if (step.index === 3) {
    if (ctx.selectedTrack !== "BASS") {
      return trackFocus(["BASS"], "Selecciona BASS para programar la línea 303.");
    }
    return stepKeyFocus(remainingBassSteps(ctx.pattern, step), "Pulsa las teclas de la línea de bajo.");
  }

  const knobs = (step.knobGoals ?? []).map((goal) => goal.knob);
  const first = knobs[0];
  return {
    targets: knobs.map((knob) => ({ kind: "knob" as const, knob })),
    arrow: first ? { kind: "knob", knob: first } : null,
    instruction: step.instruction,
  };
}

export function sameTarget(a: TutorialTarget | null, b: TutorialTarget | null): boolean {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === "play") return true;
  if (a.kind === "track" && b.kind === "track") return a.track === b.track;
  if (a.kind === "step" && b.kind === "step") return a.step === b.step;
  if (a.kind === "knob" && b.kind === "knob") return a.knob === b.knob;
  return false;
}
