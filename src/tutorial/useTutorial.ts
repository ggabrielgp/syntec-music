import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BassParams,
  DrumTrack,
  DrumVoiceParams,
  EngineCommand,
  FxParams,
  Pattern,
  SelectedTrack,
  trackIndex,
} from "../types/t8";
import {
  bassStepValue,
  createTutorialCanvas,
  drumStepValue,
  getLesson,
  NEXT_DIFFICULTY,
  readKnobValue,
  readShaperBaseline,
  ShaperBaseline,
  targetMatches,
  TutorialDifficulty,
  TutorialKnobId,
  TutorialLesson,
  TutorialLessonId,
  TutorialShaperId,
  TutorialStep,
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
  onOpenDrawerTab?: (tab: "shapers") => void;
}

const CONFIRM_MS = 520;
const BD_MODEL_SHAPERS: readonly TutorialShaperId[] = [
  "bd_model_909",
  "bd_model_808",
  "bd_model_606",
];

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
  onOpenDrawerTab,
}: UseTutorialArgs) {
  const [phase, setPhase] = useState<TutorialPhase>("idle");
  const [lessonId, setLessonId] = useState<TutorialLessonId | null>(null);
  const [difficulty, setDifficulty] = useState<TutorialDifficulty>("medio");
  const [stepIndex, setStepIndex] = useState(0);
  const snapshotRef = useRef<TutorialSnapshot | null>(null);
  const knobBaselineRef = useRef<Partial<Record<TutorialKnobId, number>>>({});
  const shaperBaselineRef = useRef<ShaperBaseline | undefined>(undefined);
  const confirmTimerRef = useRef<number | null>(null);
  const advancingRef = useRef(false);
  const resumePhaseRef = useRef<TutorialPhase>("idle");
  const patternRef = useRef(pattern);
  patternRef.current = pattern;

  const lesson: TutorialLesson | null = useMemo(
    () => (lessonId ? getLesson(lessonId, difficulty) : null),
    [lessonId, difficulty]
  );
  const step: TutorialStep | null = lesson?.steps[stepIndex] ?? null;
  const active = phase === "running" || phase === "confirm";

  const clearConfirmTimer = () => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const captureBaselines = useCallback((nextStep: TutorialStep | null, source: Pattern) => {
    const baseline: Partial<Record<TutorialKnobId, number>> = {};
    for (const goal of nextStep?.knobGoals ?? []) {
      baseline[goal.knob] = readKnobValue(source, goal.knob);
    }
    knobBaselineRef.current = baseline;
    shaperBaselineRef.current = readShaperBaseline(source);
  }, []);

  const enterStepEffects = useCallback(
    (nextStep: TutorialStep | null) => {
      if (!nextStep) return;
      if (nextStep.knobGoals?.length && nextStep.apply.selectTrack) {
        onSelectTrack(nextStep.apply.selectTrack);
      } else if (
        nextStep.shaperTargets?.some((shaper) => BD_MODEL_SHAPERS.includes(shaper))
      ) {
        onSelectTrack("BD");
      }
      if (nextStep.openDrawerTab) {
        onOpenDrawerTab?.(nextStep.openDrawerTab);
      }
    },
    [onOpenDrawerTab, onSelectTrack]
  );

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
      const nextStep = lesson.steps[nextIndex];
      advancingRef.current = false;
      setStepIndex(nextIndex);
      setPhase("running");
      captureBaselines(nextStep, source);
      enterStepEffects(nextStep);
    },
    [captureBaselines, enterStepEffects, finishLesson, lesson]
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
    (id: TutorialLessonId, nextDifficulty?: TutorialDifficulty) => {
      const effectiveDifficulty = nextDifficulty ?? difficulty;
      if (nextDifficulty !== undefined) {
        setDifficulty(nextDifficulty);
      }
      const nextLesson = getLesson(id, effectiveDifficulty);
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
      setLessonId(id);
      setStepIndex(0);
      resumePhaseRef.current = "running";
      setPhase("running");
      advancingRef.current = false;
      captureBaselines(nextLesson.steps[0], canvas);
      enterStepEffects(nextLesson.steps[0]);
    },
    [
      captureBaselines,
      difficulty,
      enterStepEffects,
      onPrepareDeck,
      onSelectTrack,
      pattern,
      patternIndex,
      replacePattern,
      sendCommand,
    ]
  );

  const upgradeDifficulty = useCallback(() => {
    const next = NEXT_DIFFICULTY[difficulty];
    if (!next || !lessonId) return;
    startLesson(lessonId, next);
  }, [difficulty, lessonId, startLesson]);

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
      if (current.apply.drums) {
        for (const [track, patch] of Object.entries(current.apply.drums) as [
          DrumTrack,
          Partial<DrumVoiceParams> | undefined,
        ][]) {
          if (!patch) continue;
          const currentVoice = live.kit.voices[trackIndex(track)];
          sendCommand({
            type: "set_drum_voice",
            track,
            params: { ...currentVoice, ...patch },
          });
        }
      }
      if (current.apply.bass) {
        const nextBass: BassParams = { ...live.bass, ...current.apply.bass };
        sendCommand({ type: "set_bass_params", params: nextBass });
      }
      if (current.apply.fx) {
        const nextFx: FxParams = { ...live.fx, ...current.apply.fx };
        sendCommand({ type: "set_fx_params", params: nextFx });
      }
      if (current.apply.shuffle !== undefined) {
        sendCommand({ type: "set_shuffle", shuffle: current.apply.shuffle });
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
    shaperBaselineRef.current = undefined;
    setLessonId(null);
    setStepIndex(0);
    setPhase("idle");
    advancingRef.current = false;
  }, [replacePattern, sendCommand]);

  const keepWork = useCallback(() => {
    snapshotRef.current = null;
    knobBaselineRef.current = {};
    shaperBaselineRef.current = undefined;
    setLessonId(null);
    setStepIndex(0);
    setPhase("idle");
    advancingRef.current = false;
  }, []);

  const dismissQuietly = useCallback(() => {
    clearConfirmTimer();
    snapshotRef.current = null;
    knobBaselineRef.current = {};
    shaperBaselineRef.current = undefined;
    resumePhaseRef.current = "idle";
    advancingRef.current = false;
    setLessonId(null);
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
  }, [pattern, patternIndex]);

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
      shaperBaseline: shaperBaselineRef.current,
    });
    if (done) beginConfirmThenAdvance();
  }, [beginConfirmThenAdvance, pattern, phase, playing, selectedTrack, step]);

  useEffect(() => () => clearConfirmTimer(), []);

  const focus: TutorialFocus | null =
    active && step
      ? resolveTutorialFocus(step, { pattern, playing, selectedTrack })
      : null;

  const isTarget = useCallback(
    (query: {
      play?: boolean;
      track?: SelectedTrack;
      step?: number;
      knob?: TutorialKnobId;
      shaper?: TutorialShaperId;
    }) => {
      if (!focus) return false;
      return focus.targets.some((target) => targetMatches(target, query));
    },
    [focus]
  );

  const isArrowTarget = useCallback(
    (query: {
      play?: boolean;
      track?: SelectedTrack;
      step?: number;
      knob?: TutorialKnobId;
      shaper?: TutorialShaperId;
    }) => {
      if (!focus?.arrow) return false;
      const probe: TutorialTarget | null = query.play
        ? { kind: "play" }
        : query.track
        ? { kind: "track", track: query.track }
        : query.step !== undefined
        ? { kind: "step", step: query.step }
        : query.knob
        ? { kind: "knob", knob: query.knob }
        : query.shaper
        ? { kind: "shaper", shaper: query.shaper }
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
      difficulty,
      setDifficulty,
      upgradeDifficulty,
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
      difficulty,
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
      upgradeDifficulty,
    ]
  );
}

export type TutorialController = ReturnType<typeof useTutorial>;

