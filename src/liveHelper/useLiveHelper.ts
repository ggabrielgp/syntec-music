import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BassParams,
  ControlAllParams,
  DrumTrack,
  DrumVoiceParams,
  EngineCommand,
  FxParams,
  MasterDjParams,
  Pattern,
  PunchInFx,
  ReleaseFx,
  ScaleLockParams,
  SelectedTrack,
  TransitionLooperParams,
} from "../types/t8";
import { AppSettings } from "../settings/appSettings";
import { TutorialKnobId } from "../tutorial/lessons";
import {
  analyzeLivePattern,
  buildLiveSuggestions,
  captureLiveBaseline,
  LiveAnalysis,
  LiveBaseline,
  LiveDjState,
  LiveDjTargetId,
  LiveKnobGoal,
  LiveSuggestion,
  pickDiverseOrbs,
  resolveLiveSuggestionHighlight,
} from "./engine";

export interface DjUndoSnapshot {
  masterDj: MasterDjParams;
  crossfader: number;
  scaleLock: ScaleLockParams;
  looper: TransitionLooperParams;
  controlAll: ControlAllParams;
}

interface UseLiveHelperArgs {
  pattern: Pattern;
  patternIndex: number;
  playing: boolean;
  currentStep: number;
  telemetryBarCount?: number;
  selectedTrack: SelectedTrack;
  shiftHeld: boolean;
  settings: AppSettings;
  sendCommand: (cmd: EngineCommand) => void;
  replacePattern: (index: number, pattern: Pattern) => void;
  updateDrumVoice: (track: DrumTrack, patch: Partial<DrumVoiceParams>) => void;
  updateBass: (patch: Partial<BassParams>) => void;
  updateFx: (patch: Partial<FxParams>) => void;
  onSelectTrack: (track: SelectedTrack) => void;
  djState?: LiveDjState;
  onOpenDjPro?: () => void;
  onUpdateMasterDj?: (patch: Partial<MasterDjParams>) => void;
  onSetPunchInFx?: (fx: PunchInFx) => void;
  onTriggerReleaseFx?: (fx: ReleaseFx) => void;
  onSetCrossfader?: (value: number) => void;
  onArmDropSnapback?: (quantizedToBar: boolean, releaseFx?: ReleaseFx) => void;
  onToggleTransitionFreeze?: (bars?: number) => void;
  onUpdateScaleLock?: (patch: Partial<ScaleLockParams>) => void;
  onUpdateControlAll?: (patch: Partial<ControlAllParams>) => void;
  onRestoreDjState?: (snapshot: DjUndoSnapshot) => void;
}

function quickDjFingerprint(dj?: LiveDjState): string {
  if (!dj) return "";
  const m = dj.masterDj;
  const c = dj.controlAll;
  return [
    dj.djStageOpen ? 1 : 0,
    dj.djStageMode,
    m.kill_low ? 1 : 0,
    m.kill_mid ? 1 : 0,
    m.kill_high ? 1 : 0,
    Math.round(m.filter * 20),
    m.punch_in,
    m.release_fx,
    Math.round(dj.crossfader * 20),
    dj.scaleLock.enabled ? 1 : 0,
    dj.scaleLock.root,
    dj.scaleLock.scale,
    dj.looper.frozen ? 1 : 0,
    dj.looper.bars,
    Math.round(c.decay * 20),
    Math.round(c.tune * 20),
    Math.round(c.filter * 20),
    Math.round(c.drive * 20),
    Math.round(c.send * 20),
    c.safe_kick ? 1 : 0,
    dj.snapbackArmed ? 1 : 0,
  ].join(":");
}

function quickPatternFingerprint(pattern: Pattern): string {
  const bdM = pattern.kit.voices[0]?.muted ? 1 : 0;
  const ohM = pattern.kit.voices[5]?.muted ? 1 : 0;
  const cut = Math.round(pattern.bass.cutoff * 20);
  const res = Math.round(pattern.bass.resonance * 20);
  const dly = Math.round(pattern.fx.delay_level * 20);
  const rev = Math.round(pattern.fx.reverb_level * 20);
  const drumActive = pattern.drum_steps.reduce(
    (acc, row) => acc + row.slice(0, 16).filter((s) => s.active).length,
    0
  );
  const bassActive = pattern.bass_steps
    .slice(0, 16)
    .map((s) => (s.active ? `${s.note}${s.accent ? "A" : ""}` : "."))
    .join("");
  return `${bdM}:${ohM}:${cut}:${res}:${dly}:${rev}:${drumActive}:${bassActive}`;
}

export function useLiveHelper({
  pattern,
  patternIndex,
  playing,
  currentStep,
  telemetryBarCount,
  selectedTrack,
  shiftHeld,
  settings,
  sendCommand,
  replacePattern,
  updateDrumVoice,
  updateBass,
  updateFx,
  onSelectTrack,
  djState,
  onOpenDjPro,
  onUpdateMasterDj,
  onSetPunchInFx,
  onTriggerReleaseFx,
  onSetCrossfader,
  onArmDropSnapback,
  onToggleTransitionFreeze,
  onUpdateScaleLock,
  onUpdateControlAll,
  onRestoreDjState,
}: UseLiveHelperArgs) {
  const [active, setActive] = useState(false);
  const [barCount, setBarCount] = useState(1);
  const [staleBars, setStaleBars] = useState(0);
  const [skipIndex, setSkipIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [armedSuggestionId, setArmedSuggestionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    patternIndex: number;
    pattern: Pattern;
    dj?: DjUndoSnapshot;
  } | null>(null);

  const prevStepRef = useRef<number>(currentStep);
  const prevBarCountRef = useRef<number | undefined>(telemetryBarCount);
  const dspBarClockSeenRef = useRef<boolean>(false);
  const lastFingerprintRef = useRef<string>("");
  const baselineRef = useRef<LiveBaseline>(captureLiveBaseline(pattern));
  const baselineDjRef = useRef<LiveDjState | undefined>(
    djState ? structuredClone(djState) : undefined
  );
  const patternRef = useRef<Pattern>(pattern);
  patternRef.current = pattern;
  const djStateRef = useRef<LiveDjState | undefined>(djState);
  djStateRef.current = djState;
  const feedbackTimerRef = useRef<number | null>(null);

  const flashFeedback = useCallback((msg: string) => {
    setFeedback(msg);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      feedbackTimerRef.current = null;
      setFeedback(null);
    }, 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const analysis: LiveAnalysis = useMemo(() => analyzeLivePattern(pattern), [pattern]);

  const suggestions: LiveSuggestion[] = useMemo(
    () =>
      buildLiveSuggestions(
        pattern,
        analysis,
        staleBars,
        settings.liveHelperPhraseBars,
        recentIds,
        djState
      ),
    [analysis, djState, pattern, recentIds, settings.liveHelperPhraseBars, staleBars]
  );

  const orbs: LiveSuggestion[] = useMemo(
    () => pickDiverseOrbs(suggestions, skipIndex, 3),
    [skipIndex, suggestions]
  );

  const currentSuggestion: LiveSuggestion | null = orbs[0] ?? null;

  const suggestionKey = currentSuggestion?.id ?? "";

  // Reset baseline whenever the active suggestion changes
  useEffect(() => {
    if (!active) return;
    baselineRef.current = captureLiveBaseline(patternRef.current);
    baselineDjRef.current = djStateRef.current
      ? structuredClone(djStateRef.current)
      : undefined;
  }, [active, suggestionKey]);

  // Track user mutations to measure real musical stagnation in bars
  const fingerprint = useMemo(
    () => `${quickPatternFingerprint(pattern)}|${quickDjFingerprint(djState)}`,
    [djState, pattern]
  );
  useEffect(() => {
    if (!active) return;
    if (lastFingerprintRef.current && lastFingerprintRef.current !== fingerprint) {
      setStaleBars(0);
    }
    lastFingerprintRef.current = fingerprint;
  }, [active, fingerprint]);

  // Execute a suggestion (storing undo snapshot when supported)
  const runSuggestionNow = useCallback(
    (suggestion: LiveSuggestion) => {
      const livePat = patternRef.current;
      const liveDj = djStateRef.current;
      if (suggestion.supportsUndo) {
        setUndoSnapshot({
          patternIndex,
          pattern: structuredClone(livePat),
          dj: liveDj
            ? {
                masterDj: structuredClone(liveDj.masterDj),
                crossfader: liveDj.crossfader,
                scaleLock: structuredClone(liveDj.scaleLock),
                looper: structuredClone(liveDj.looper),
                controlAll: structuredClone(liveDj.controlAll),
              }
            : undefined,
        });
      }
      suggestion.execute(livePat, {
        sendCommand,
        updateDrumVoice,
        updateBass,
        updateFx,
        onSelectTrack,
        openDjPro: onOpenDjPro,
        updateMasterDj: onUpdateMasterDj,
        setPunchInFx: onSetPunchInFx,
        triggerReleaseFx: onTriggerReleaseFx,
        setCrossfader: onSetCrossfader,
        armDropSnapback: onArmDropSnapback,
        toggleTransitionFreeze: onToggleTransitionFreeze,
        updateScaleLock: onUpdateScaleLock,
        updateControlAll: onUpdateControlAll,
      });
      setArmedSuggestionId(null);
      setStaleBars(0);
      setSkipIndex(0);
      setRecentIds((prev) => [suggestion.id, ...prev.filter((id) => id !== suggestion.id)].slice(0, 5));
      flashFeedback(`✓ ${suggestion.label}`);
    },
    [
      flashFeedback,
      onArmDropSnapback,
      onOpenDjPro,
      onSelectTrack,
      onSetCrossfader,
      onSetPunchInFx,
      onToggleTransitionFreeze,
      onTriggerReleaseFx,
      onUpdateControlAll,
      onUpdateMasterDj,
      onUpdateScaleLock,
      patternIndex,
      sendCommand,
      updateBass,
      updateDrumVoice,
      updateFx,
    ]
  );

  // Track bar boundaries from sample-accurate DSP Phrase Clock (`telemetry.bar_count`),
  // falling back to sequencer step-0 wrap when an older WASM build does not emit it.
  useEffect(() => {
    if (!active || !playing) {
      prevStepRef.current = currentStep;
      prevBarCountRef.current = telemetryBarCount;
      dspBarClockSeenRef.current = false;
      return;
    }

    const prevStep = prevStepRef.current;
    prevStepRef.current = currentStep;

    const prevBar = prevBarCountRef.current;
    prevBarCountRef.current = telemetryBarCount;

    let boundaryReached = false;

    if (typeof telemetryBarCount === "number" && typeof prevBar === "number") {
      if (telemetryBarCount > prevBar) {
        dspBarClockSeenRef.current = true;
        boundaryReached = true;
      } else if (telemetryBarCount < prevBar) {
        // Transport restarted or reset; re-anchor without firing a spurious bar advance.
        dspBarClockSeenRef.current = false;
        return;
      }
    }

    if (!boundaryReached && !dspBarClockSeenRef.current && currentStep < prevStep) {
      boundaryReached = true;
    }

    if (!boundaryReached) return;

    setBarCount((b) => b + 1);
    setStaleBars((s) => s + 1);

    if (armedSuggestionId && currentSuggestion && currentSuggestion.id === armedSuggestionId) {
      runSuggestionNow(currentSuggestion);
    }
  }, [
    active,
    armedSuggestionId,
    currentStep,
    currentSuggestion,
    playing,
    runSuggestionNow,
    telemetryBarCount,
  ]);

  // Auto-detect when the user manually fulfills the current suggestion!
  useEffect(() => {
    if (!active || !currentSuggestion || armedSuggestionId) return;
    const fulfilled =
      currentSuggestion.isFulfilledDj && djState
        ? currentSuggestion.isFulfilledDj(djState, baselineDjRef.current)
        : currentSuggestion.isFulfilled(
            pattern,
            baselineRef.current,
            djState,
            baselineDjRef.current
          );
    if (fulfilled) {
      setStaleBars(0);
      setSkipIndex(0);
      setRecentIds((prev) =>
        [currentSuggestion.id, ...prev.filter((id) => id !== currentSuggestion.id)].slice(0, 5)
      );
      flashFeedback(`✓ ${currentSuggestion.label} hecho`);
    }
  }, [active, armedSuggestionId, currentSuggestion, djState, flashFeedback, pattern]);

  const toggle = useCallback(() => {
    setActive((prev) => {
      const next = !prev;
      if (next) {
        setBarCount(1);
        setStaleBars(0);
        setSkipIndex(0);
        setArmedSuggestionId(null);
        setFeedback(null);
        lastFingerprintRef.current = `${quickPatternFingerprint(patternRef.current)}|${quickDjFingerprint(djStateRef.current)}`;
        baselineRef.current = captureLiveBaseline(patternRef.current);
        baselineDjRef.current = djStateRef.current
          ? structuredClone(djStateRef.current)
          : undefined;
      } else {
        setArmedSuggestionId(null);
        setFeedback(null);
      }
      return next;
    });
  }, []);

  const exit = useCallback(() => {
    setActive(false);
    setArmedSuggestionId(null);
    setFeedback(null);
  }, []);

  const nextIdea = useCallback(() => {
    setArmedSuggestionId(null);
    setSkipIndex((i) => i + 1);
  }, []);

  const selectSuggestion = useCallback(
    (id: string) => {
      const idx = suggestions.findIndex((s) => s.id === id);
      if (idx >= 0) {
        setArmedSuggestionId(null);
        setSkipIndex(idx);
      }
    },
    [suggestions]
  );

  const triggerSuggestionAction = useCallback(() => {
    if (!currentSuggestion) return;
    if (armedSuggestionId === currentSuggestion.id) {
      setArmedSuggestionId(null);
      return;
    }
    if (currentSuggestion.quantizeToBar1 && playing) {
      setArmedSuggestionId(currentSuggestion.id);
      return;
    }
    runSuggestionNow(currentSuggestion);
  }, [armedSuggestionId, currentSuggestion, playing, runSuggestionNow]);

  const undoLastVariation = useCallback(() => {
    if (!undoSnapshot) return;
    replacePattern(undoSnapshot.patternIndex, structuredClone(undoSnapshot.pattern));
    if (undoSnapshot.dj && onRestoreDjState) {
      onRestoreDjState(structuredClone(undoSnapshot.dj));
    }
    setUndoSnapshot(null);
    setArmedSuggestionId(null);
    flashFeedback("↩ Variación revertida");
  }, [flashFeedback, onRestoreDjState, replacePattern, undoSnapshot]);

  const phraseBar = ((barCount - 1) % settings.liveHelperPhraseBars) + 1;
  const barsToPhraseEnd = settings.liveHelperPhraseBars - phraseBar;
  const isArmed = Boolean(armedSuggestionId && currentSuggestion?.id === armedSuggestionId);

  const highlightEnabled = active && settings.liveHelperHighlight && !feedback;

  const liveHighlight = useMemo(
    () =>
      highlightEnabled
        ? resolveLiveSuggestionHighlight(currentSuggestion, {
            pattern,
            selectedTrack,
            shiftHeld,
            dj: djState,
          })
        : {
            shift: false,
            track: null,
            steps: [],
            knobGoal: null,
            microCue: null,
            djTarget: null,
          },
    [currentSuggestion, djState, highlightEnabled, pattern, selectedTrack, shiftHeld]
  );

  const isHighlightedShift = highlightEnabled && liveHighlight.shift;
  const highlightedDjTarget: LiveDjTargetId | null = highlightEnabled
    ? liveHighlight.djTarget ?? null
    : null;
  const djProOpen = Boolean(djState?.djStageOpen && djState?.djStageMode === "pro");

  const isHighlightedDjTarget = useCallback(
    (target: LiveDjTargetId) =>
      highlightEnabled && liveHighlight.djTarget === target,
    [highlightEnabled, liveHighlight]
  );

  const isHighlightedKnob = useCallback(
    (knob: TutorialKnobId) =>
      highlightEnabled && liveHighlight.knobGoal?.knob === knob,
    [highlightEnabled, liveHighlight]
  );

  const getKnobGoal = useCallback(
    (knob: TutorialKnobId): LiveKnobGoal | null => {
      if (!highlightEnabled || liveHighlight.knobGoal?.knob !== knob) return null;
      return liveHighlight.knobGoal;
    },
    [highlightEnabled, liveHighlight]
  );

  const isHighlightedTrack = useCallback(
    (track: SelectedTrack) =>
      highlightEnabled && liveHighlight.track === track,
    [highlightEnabled, liveHighlight]
  );

  const isHighlightedStep = useCallback(
    (step: number) =>
      highlightEnabled && liveHighlight.steps.includes(step),
    [highlightEnabled, liveHighlight]
  );

  return useMemo(
    () => ({
      active,
      analysis,
      barCount,
      phraseBar,
      phraseBars: settings.liveHelperPhraseBars,
      barsToPhraseEnd,
      staleBars,
      suggestion: currentSuggestion,
      orbs,
      microCue: liveHighlight.microCue,
      suggestionCount: suggestions.length,
      isArmed,
      feedback,
      canUndo: undoSnapshot !== null,
      djProOpen,
      openDjPro: onOpenDjPro,
      toggle,
      exit,
      nextIdea,
      selectSuggestion,
      triggerSuggestionAction,
      undoLastVariation,
      isHighlightedShift,
      highlightedDjTarget,
      isHighlightedDjTarget,
      isHighlightedKnob,
      getKnobGoal,
      isHighlightedTrack,
      isHighlightedStep,
    }),
    [
      active,
      analysis,
      barCount,
      barsToPhraseEnd,
      currentSuggestion,
      djProOpen,
      exit,
      feedback,
      getKnobGoal,
      highlightedDjTarget,
      isArmed,
      isHighlightedDjTarget,
      isHighlightedKnob,
      isHighlightedShift,
      isHighlightedStep,
      isHighlightedTrack,
      liveHighlight.microCue,
      nextIdea,
      onOpenDjPro,
      orbs,
      phraseBar,
      selectSuggestion,
      settings.liveHelperPhraseBars,
      staleBars,
      suggestions.length,
      toggle,
      triggerSuggestionAction,
      undoLastVariation,
      undoSnapshot,
    ]
  );
}

export type LiveHelperController = ReturnType<typeof useLiveHelper>;
