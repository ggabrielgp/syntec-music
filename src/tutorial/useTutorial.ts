import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BassParams,
  DrumTrack,
  DrumVoiceParams,
  EngineCommand,
  FxParams,
  Pattern,
  ScaleLockParams,
  SelectedTrack,
  SongArrangement,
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
  TutorialStudioAction,
  TutorialTarget,
  TutorialUiTargetId,
} from "./lessons";
import { resolveTutorialFocus, sameTarget, TutorialFocus } from "./focus";

export type TutorialPhase = "idle" | "select" | "running" | "hold" | "confirm" | "exit" | "complete";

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
  djStageOpen?: boolean;
  scaleLock?: ScaleLockParams;
  songStudioOpen?: boolean;
  songMode?: boolean;
  songArrangement?: SongArrangement;
  songWavExported?: boolean;
  songCaptureRecording?: boolean;
  sendCommand: (cmd: EngineCommand) => void;
  replacePattern: (index: number, pattern: Pattern) => void;
  onSelectTrack: (track: SelectedTrack) => void;
  onPrepareDeck: () => void;
  onOpenDrawerTab?: (tab: "shapers") => void;
  onOpenDjStage?: (open: boolean) => void;
  onUpdateScaleLock?: (patch: Partial<ScaleLockParams>) => void;
  onOpenSongStudio?: (open: boolean) => void;
  onToggleSongMode?: (enabled: boolean) => void;
  onApplyStudioTutorialAction?: (action: TutorialStudioAction) => void;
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

const TUTORIAL_DIFFICULTY_STORAGE_KEY = "syntec_t8_tutorial_difficulty";

function loadStoredDifficulty(): TutorialDifficulty {
  try {
    const raw = window.localStorage.getItem(TUTORIAL_DIFFICULTY_STORAGE_KEY);
    if (raw === "facil" || raw === "medio" || raw === "alto" || raw === "experto") {
      return raw;
    }
  } catch {
    // Ignore storage errors (private browsing / restricted environments)
  }
  return "medio";
}

function saveStoredDifficulty(value: TutorialDifficulty): void {
  try {
    window.localStorage.setItem(TUTORIAL_DIFFICULTY_STORAGE_KEY, value);
  } catch {
    // Ignore storage errors
  }
}

export function useTutorial({
  pattern,
  patternIndex,
  playing,
  selectedTrack,
  djStageOpen,
  scaleLock,
  songStudioOpen,
  songMode,
  songArrangement,
  songWavExported,
  songCaptureRecording,
  sendCommand,
  replacePattern,
  onSelectTrack,
  onPrepareDeck,
  onOpenDrawerTab,
  onOpenDjStage,
  onUpdateScaleLock,
  onOpenSongStudio,
  onToggleSongMode,
  onApplyStudioTutorialAction,
}: UseTutorialArgs) {
  const [phase, setPhase] = useState<TutorialPhase>("idle");
  const [lessonId, setLessonId] = useState<TutorialLessonId | null>(null);
  const [difficulty, setDifficultyState] = useState<TutorialDifficulty>(loadStoredDifficulty);
  const difficultyRef = useRef<TutorialDifficulty>(difficulty);
  difficultyRef.current = difficulty;

  const setDifficulty = useCallback((next: TutorialDifficulty) => {
    difficultyRef.current = next;
    saveStoredDifficulty(next);
    setDifficultyState(next);
  }, []);
  const [stepIndex, setStepIndex] = useState(0);
  const [holdRemainingMs, setHoldRemainingMs] = useState<number | null>(null);
  const [holdTotalMs, setHoldTotalMs] = useState<number>(0);
  const snapshotRef = useRef<TutorialSnapshot | null>(null);
  const knobBaselineRef = useRef<Partial<Record<TutorialKnobId, number>>>({});
  const shaperBaselineRef = useRef<ShaperBaseline | undefined>(undefined);
  const confirmTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const advancingRef = useRef(false);
  const resumePhaseRef = useRef<TutorialPhase>("idle");
  const patternRef = useRef(pattern);
  patternRef.current = pattern;

  const lesson: TutorialLesson | null = useMemo(
    () => (lessonId ? getLesson(lessonId, difficulty) : null),
    [lessonId, difficulty]
  );
  const step: TutorialStep | null = lesson?.steps[stepIndex] ?? null;
  const active = phase === "running" || phase === "hold" || phase === "confirm";

  const clearConfirmTimer = () => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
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
    clearHoldTimer();
    setHoldRemainingMs(null);
    setHoldTotalMs(0);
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
      clearHoldTimer();
      setHoldRemainingMs(null);
      setHoldTotalMs(0);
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
    clearHoldTimer();
    setHoldRemainingMs(null);
    setHoldTotalMs(0);
    advancingRef.current = true;
    setPhase("confirm");
    clearConfirmTimer();
    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null;
      goToStep(stepIndex + 1, patternRef.current);
    }, CONFIRM_MS);
  }, [goToStep, lesson, stepIndex]);

  const beginHoldOrAdvance = useCallback(
    (current: TutorialStep) => {
      if (!lesson || advancingRef.current) return;
      const secs = current.holdSeconds ?? 0;
      if (secs > 0) {
        clearHoldTimer();
        const totalMs = secs * 1000;
        setHoldTotalMs(totalMs);
        setHoldRemainingMs(totalMs);
        setPhase("hold");
        return;
      }
      beginConfirmThenAdvance();
    },
    [beginConfirmThenAdvance, lesson]
  );

  const openSelector = useCallback(() => {
    clearConfirmTimer();
    clearHoldTimer();
    setHoldRemainingMs(null);
    setHoldTotalMs(0);
    advancingRef.current = false;
    setPhase((current) => {
      resumePhaseRef.current = current === "select" ? resumePhaseRef.current : current;
      return "select";
    });
  }, []);

  const startLesson = useCallback(
    (id: TutorialLessonId, nextDifficulty?: TutorialDifficulty) => {
      const effectiveDifficulty = nextDifficulty ?? difficultyRef.current;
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
      onSelectTrack(nextLesson.steps[0]?.apply.selectTrack ?? "BD");
      clearConfirmTimer();
      clearHoldTimer();
      setHoldRemainingMs(null);
      setHoldTotalMs(0);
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
      enterStepEffects,
      onPrepareDeck,
      onSelectTrack,
      pattern,
      patternIndex,
      replacePattern,
      sendCommand,
      setDifficulty,
    ]
  );

  const upgradeDifficulty = useCallback(() => {
    const next = NEXT_DIFFICULTY[difficultyRef.current];
    if (!next || !lessonId) return;
    startLesson(lessonId, next);
  }, [lessonId, startLesson]);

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
      if (current.apply.openDjStage !== undefined) {
        onOpenDjStage?.(current.apply.openDjStage);
      }
      if (current.apply.scaleLock) {
        onUpdateScaleLock?.(current.apply.scaleLock);
      }
      if (current.apply.openSongStudio !== undefined) {
        onOpenSongStudio?.(current.apply.openSongStudio);
      }
      if (current.apply.enableSongMode !== undefined) {
        onToggleSongMode?.(current.apply.enableSongMode);
      }
      if (current.apply.studioAction) {
        onApplyStudioTutorialAction?.(current.apply.studioAction);
      }
    },
    [
      onApplyStudioTutorialAction,
      onOpenDjStage,
      onOpenSongStudio,
      onSelectTrack,
      onToggleSongMode,
      onUpdateScaleLock,
      playing,
      sendCommand,
    ]
  );

  const applyCurrentStep = useCallback(() => {
    if (!step || (phase !== "running" && phase !== "confirm" && phase !== "hold")) return;
    if (phase === "hold") {
      clearHoldTimer();
      setHoldRemainingMs(null);
      setHoldTotalMs(0);
      goToStep(stepIndex + 1, patternRef.current);
      return;
    }
    applyStepMutations(step);
    beginHoldOrAdvance(step);
  }, [applyStepMutations, beginHoldOrAdvance, goToStep, phase, step, stepIndex]);

  const skipCurrentStep = useCallback(() => {
    if (!lesson || (phase !== "running" && phase !== "confirm" && phase !== "hold")) return;
    clearConfirmTimer();
    clearHoldTimer();
    setHoldRemainingMs(null);
    setHoldTotalMs(0);
    goToStep(stepIndex + 1, patternRef.current);
  }, [goToStep, lesson, phase, stepIndex]);

  const requestExit = useCallback(() => {
    if (phase === "idle" || phase === "select") {
      setPhase("idle");
      return;
    }
    clearConfirmTimer();
    clearHoldTimer();
    setHoldRemainingMs(null);
    setHoldTotalMs(0);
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
      djStageOpen,
      scaleLock,
      songStudioOpen,
      songMode,
      songArrangement,
      songWavExported,
      songCaptureRecording,
    });
    if (done) beginHoldOrAdvance(step);
  }, [
    beginHoldOrAdvance,
    djStageOpen,
    pattern,
    phase,
    playing,
    scaleLock,
    selectedTrack,
    songArrangement,
    songCaptureRecording,
    songMode,
    songStudioOpen,
    songWavExported,
    step,
  ]);

  useEffect(() => {
    if (phase !== "hold" || !playing) {
      clearHoldTimer();
      return;
    }
    clearHoldTimer();
    let lastTick = performance.now();
    holdTimerRef.current = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.max(0, now - lastTick);
      lastTick = now;
      setHoldRemainingMs((prev) => {
        if (prev === null) return null;
        return Math.max(0, prev - dt);
      });
    }, 100);
    return () => clearHoldTimer();
  }, [phase, playing]);

  useEffect(() => {
    if (phase === "hold" && holdRemainingMs !== null && holdRemainingMs <= 0) {
      beginConfirmThenAdvance();
    }
  }, [beginConfirmThenAdvance, holdRemainingMs, phase]);

  const holdRemaining =
    holdRemainingMs !== null ? Math.max(0, Math.ceil(holdRemainingMs / 1000)) : null;
  const holdProgress =
    holdTotalMs > 0 && holdRemainingMs !== null
      ? Math.max(0, Math.min(1, 1 - holdRemainingMs / holdTotalMs))
      : 0;

  useEffect(
    () => () => {
      clearConfirmTimer();
      clearHoldTimer();
    },
    []
  );

  const focus: TutorialFocus | null =
    phase === "hold"
      ? !playing
        ? {
            targets: [{ kind: "play" }],
            arrow: { kind: "play" },
            instruction: "Pulsa PLAY para continuar la cuenta regresiva.",
            compactInstruction: "Pulsa PLAY para seguir.",
          }
        : null
      : active && step
        ? resolveTutorialFocus(step, {
            pattern,
            playing,
            selectedTrack,
            djStageOpen,
            scaleLock,
            songStudioOpen,
            songMode,
            songArrangement,
            songWavExported,
            songCaptureRecording,
          })
        : null;

  const isTarget = useCallback(
    (query: {
      play?: boolean;
      track?: SelectedTrack;
      step?: number;
      knob?: TutorialKnobId;
      shaper?: TutorialShaperId;
      ui?: TutorialUiTargetId;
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
      ui?: TutorialUiTargetId;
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
        : query.ui
        ? { kind: "ui", ui: query.ui }
        : null;
      return sameTarget(focus.arrow, probe);
    },
    [focus]
  );

  const hudVisible =
    phase === "running" || phase === "hold" || phase === "confirm" || phase === "complete";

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
      holding: phase === "hold",
      holdRemaining,
      holdProgress,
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
      holdProgress,
      holdRemaining,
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

