import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BassParams,
  EngineCommand,
  FxParams,
  Pattern,
  SelectedTrack,
} from "../types/t8";
import {
  bassStepValue,
  createTutorialCanvas,
  drumStepValue,
  getLesson,
  readKnobValue,
  targetMatches,
  TutorialKnobId,
  TutorialLesson,
  TutorialStep,
  TutorialStyleId,
  TutorialTarget,
} from "./lessons";
import { resolveTutorialFocus, sameTarget, TutorialFocus } from "./focus";

export type TutorialPhase = "idle" | "select" | "running" | "confirm" | "exit" | "complete";

export interface TutorialSnapshot {
  patternIndex: number;
  pattern: Pattern;
  bpm: number;
}

interface UseTutorialArgs {
  pattern: Pattern;
  patternIndex: number;
  playing: boolean;
  selectedTrack: SelectedTrack;
  sendCommand: (cmd: EngineCommand) => void;
  replacePattern: (index: number, pattern: Pattern) => void;
  onSelectTrack: (track: SelectedTrack) => void;
  onPrepareDeck: () => void;
}

const CONFIRM_MS = 520;

function clonePattern(pattern: Pattern): Pattern {
  return structuredClone(pattern);
}

export function useTutorial({
  pattern,
  patternIndex,
  playing,
  selectedTrack,
  sendCommand,
  replacePattern,
  onSelectTrack,
  onPrepareDeck,
}: UseTutorialArgs) {
  const [phase, setPhase] = useState<TutorialPhase>("idle");
  const [styleId, setStyleId] = useState<TutorialStyleId | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const snapshotRef = useRef<TutorialSnapshot | null>(null);
  const knobBaselineRef = useRef<Partial<Record<TutorialKnobId, number>>>({});
  const confirmTimerRef = useRef<number | null>(null);
  const advancingRef = useRef(false);
  const resumePhaseRef = useRef<TutorialPhase>("idle");
  const patternRef = useRef(pattern);
  patternRef.current = pattern;

  const lesson: TutorialLesson | null = styleId ? getLesson(styleId) : null;
  const step: TutorialStep | null = lesson?.steps[stepIndex] ?? null;
  const active = phase === "running" || phase === "confirm";

  const clearConfirmTimer = () => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const captureKnobBaseline = useCallback((nextStep: TutorialStep | null, source: Pattern) => {
    const baseline: Partial<Record<TutorialKnobId, number>> = {};
    for (const goal of nextStep?.knobGoals ?? []) {
      baseline[goal.knob] = readKnobValue(source, goal.knob);
    }
    knobBaselineRef.current = baseline;
  }, []);

  const finishLesson = useCallback(() => {
    clearConfirmTimer();
    advancingRef.current = false;
    resumePhaseRef.current = "complete";
    setPhase("complete");
  }, []);

  const goToStep = useCallback(
    (nextIndex: number, source: Pattern) => {
      if (!lesson) return;
      if (nextIndex >= lesson.steps.length) {
        finishLesson();
        return;
      }
      advancingRef.current = false;
      setStepIndex(nextIndex);
      setPhase("running");
      captureKnobBaseline(lesson.steps[nextIndex], source);
    },
    [captureKnobBaseline, finishLesson, lesson]
  );

  const beginConfirmThenAdvance = useCallback(() => {
    if (!lesson || advancingRef.current) return;
    advancingRef.current = true;
    setPhase("confirm");
    clearConfirmTimer();
    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null;
      goToStep(stepIndex + 1, patternRef.current);
    }, CONFIRM_MS);
  }, [goToStep, lesson, stepIndex]);

  const openSelector = useCallback(() => {
    clearConfirmTimer();
    advancingRef.current = false;
    setPhase((current) => {
      resumePhaseRef.current = current === "select" ? resumePhaseRef.current : current;
      return "select";
    });
  }, []);

  const startLesson = useCallback(
    (id: TutorialStyleId) => {
      const nextLesson = getLesson(id);
      if (!snapshotRef.current) {
        snapshotRef.current = {
          patternIndex,
          pattern: clonePattern(pattern),
          bpm: pattern.bpm,
        };
      }
      const canvas = createTutorialCanvas(nextLesson);
      replacePattern(patternIndex, canvas);
      sendCommand({ type: "set_bpm", bpm: nextLesson.bpm });
      onPrepareDeck();
      onSelectTrack("BD");
      setStyleId(id);
      setStepIndex(0);
      resumePhaseRef.current = "running";
      setPhase("running");
      advancingRef.current = false;
      captureKnobBaseline(nextLesson.steps[0], canvas);
    },
    [captureKnobBaseline, onPrepareDeck, onSelectTrack, pattern, patternIndex, replacePattern, sendCommand]
  );

  const applyStepMutations = useCallback(
    (current: TutorialStep) => {
      const live = patternRef.current;
      if (current.apply.play && !playing) {
        sendCommand({ type: "set_playing", playing: true });
      }
      if (current.apply.selectTrack) {
        onSelectTrack(current.apply.selectTrack);
      }
      for (const hit of current.apply.drumHits ?? []) {
        sendCommand({
          type: "set_drum_step",
          track: hit.track,
          step: hit.step,
          value: drumStepValue(hit),
        });
      }
      for (const hit of current.apply.bassHits ?? []) {
        sendCommand({
          type: "set_bass_step",
          step: hit.step,
          value: bassStepValue(hit),
        });
      }
      if (current.apply.bass) {
        const nextBass: BassParams = { ...live.bass, ...current.apply.bass };
        sendCommand({ type: "set_bass_params", params: nextBass });
      }
      if (current.apply.fx) {
        const nextFx: FxParams = { ...live.fx, ...current.apply.fx };
        sendCommand({ type: "set_fx_params", params: nextFx });
      }
    },
    [onSelectTrack, playing, sendCommand]
  );

  const applyCurrentStep = useCallback(() => {
    if (!step || (phase !== "running" && phase !== "confirm")) return;
    applyStepMutations(step);
    beginConfirmThenAdvance();
  }, [applyStepMutations, beginConfirmThenAdvance, phase, step]);

  const skipCurrentStep = useCallback(() => {
    if (!lesson || (phase !== "running" && phase !== "confirm")) return;
    clearConfirmTimer();
    goToStep(stepIndex + 1, patternRef.current);
  }, [goToStep, lesson, phase, stepIndex]);

  const requestExit = useCallback(() => {
    if (phase === "idle" || phase === "select") {
      setPhase("idle");
      return;
    }
    clearConfirmTimer();
    advancingRef.current = false;
    setPhase("exit");
  }, [phase]);

  const restoreSnapshot = useCallback(() => {
    const snap = snapshotRef.current;
    if (snap) {
      replacePattern(snap.patternIndex, clonePattern(snap.pattern));
      sendCommand({ type: "set_bpm", bpm: snap.bpm });
    }
    snapshotRef.current = null;
    knobBaselineRef.current = {};
    setStyleId(null);
    setStepIndex(0);
    setPhase("idle");
    advancingRef.current = false;
  }, [replacePattern, sendCommand]);

  const keepWork = useCallback(() => {
    snapshotRef.current = null;
    knobBaselineRef.current = {};
    setStyleId(null);
    setStepIndex(0);
    setPhase("idle");
    advancingRef.current = false;
  }, []);

  const dismissQuietly = useCallback(() => {
    clearConfirmTimer();
    snapshotRef.current = null;
    knobBaselineRef.current = {};
    resumePhaseRef.current = "idle";
    advancingRef.current = false;
    setStyleId(null);
    setStepIndex(0);
    setPhase("idle");
  }, []);

  const continuePlaying = useCallback(() => {
    keepWork();
  }, [keepWork]);

  const tryAnotherStyle = useCallback(() => {
    snapshotRef.current = snapshotRef.current ?? {
      patternIndex,
      pattern: clonePattern(pattern),
      bpm: pattern.bpm,
    };
    resumePhaseRef.current = "complete";
    setPhase("select");
  }, []);

  const closeSelector = useCallback(() => {
    const resume = resumePhaseRef.current;
    if (resume === "complete") {
      setPhase("complete");
      return;
    }
    if (resume === "running" || resume === "confirm") {
      setPhase("running");
      return;
    }
    setPhase("idle");
  }, []);

  useEffect(() => {
    if (phase !== "running" || !step) return;
    const done = step.isComplete({
      pattern,
      playing,
      selectedTrack,
      knobBaseline: knobBaselineRef.current,
    });
    if (done) beginConfirmThenAdvance();
  }, [beginConfirmThenAdvance, pattern, phase, playing, selectedTrack, step]);

  useEffect(() => () => clearConfirmTimer(), []);

  const focus: TutorialFocus | null =
    active && step
      ? resolveTutorialFocus(step, { pattern, playing, selectedTrack })
      : null;

  const isTarget = useCallback(
    (query: { play?: boolean; track?: SelectedTrack; step?: number; knob?: TutorialKnobId }) => {
      if (!focus) return false;
      return focus.targets.some((target) => targetMatches(target, query));
    },
    [focus]
  );

  const isArrowTarget = useCallback(
    (query: { play?: boolean; track?: SelectedTrack; step?: number; knob?: TutorialKnobId }) => {
      if (!focus?.arrow) return false;
      const probe: TutorialTarget | null = query.play
        ? { kind: "play" }
        : query.track
        ? { kind: "track", track: query.track }
        : query.step !== undefined
        ? { kind: "step", step: query.step }
        : query.knob
        ? { kind: "knob", knob: query.knob }
        : null;
      return sameTarget(focus.arrow, probe);
    },
    [focus]
  );

  const hudVisible = phase === "running" || phase === "confirm" || phase === "complete";

  return useMemo(
    () => ({
      phase,
      lesson,
      step,
      stepIndex,
      active,
      focus,
      hudVisible,
      confirming: phase === "confirm",
      snapshot: snapshotRef.current,
      openSelector,
      closeSelector,
      startLesson,
      applyCurrentStep,
      skipCurrentStep,
      requestExit,
      restoreSnapshot,
      keepWork,
      dismissQuietly,
      continuePlaying,
      tryAnotherStyle,
      isTarget,
      isArrowTarget,
    }),
    [
      active,
      focus,
      applyCurrentStep,
      closeSelector,
      continuePlaying,
      hudVisible,
      isArrowTarget,
      isTarget,
      dismissQuietly,
      keepWork,
      lesson,
      openSelector,
      phase,
      requestExit,
      restoreSnapshot,
      skipCurrentStep,
      startLesson,
      step,
      stepIndex,
      tryAnotherStyle,
    ]
  );
}

export type TutorialController = ReturnType<typeof useTutorial>;

