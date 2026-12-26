import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BassParams,
  DrumTrack,
  DrumVoiceParams,
  EngineCommand,
  FxParams,
  Pattern,
  SelectedTrack,
} from "../types/t8";
import { AppSettings } from "../settings/appSettings";
import { TutorialKnobId } from "../tutorial/lessons";
import {
  analyzeLivePattern,
  buildLiveSuggestions,
  captureLiveBaseline,
  LiveAnalysis,
  LiveBaseline,
  LiveKnobGoal,
  LiveSuggestion,
  pickDiverseOrbs,
  resolveLiveSuggestionHighlight,
} from "./engine";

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
  } | null>(null);

  const prevStepRef = useRef<number>(currentStep);
  const prevBarCountRef = useRef<number | undefined>(telemetryBarCount);
  const dspBarClockSeenRef = useRef<boolean>(false);
  const lastFingerprintRef = useRef<string>("");
  const baselineRef = useRef<LiveBaseline>(captureLiveBaseline(pattern));
  const patternRef = useRef<Pattern>(pattern);
  patternRef.current = pattern;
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
        recentIds
      ),
    [analysis, pattern, recentIds, settings.liveHelperPhraseBars, staleBars]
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
  }, [active, suggestionKey]);

  // Track user mutations to measure real musical stagnation in bars
  const fingerprint = useMemo(() => quickPatternFingerprint(pattern), [pattern]);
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
      if (suggestion.supportsUndo) {
        setUndoSnapshot({
          patternIndex,
          pattern: structuredClone(livePat),
        });
      }
      suggestion.execute(livePat, {
        sendCommand,
        updateDrumVoice,
        updateBass,
        updateFx,
        onSelectTrack,
      });
      setArmedSuggestionId(null);
      setStaleBars(0);
      setSkipIndex(0);
      setRecentIds((prev) => [suggestion.id, ...prev.filter((id) => id !== suggestion.id)].slice(0, 5));
      flashFeedback(`✓ ${suggestion.label}`);
    },
    [
      flashFeedback,
      onSelectTrack,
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
    if (currentSuggestion.isFulfilled(pattern, baselineRef.current)) {
      setStaleBars(0);
      setSkipIndex(0);
      setRecentIds((prev) =>
        [currentSuggestion.id, ...prev.filter((id) => id !== currentSuggestion.id)].slice(0, 5)
      );
      flashFeedback(`✓ ${currentSuggestion.label} hecho`);
    }
  }, [active, armedSuggestionId, currentSuggestion, flashFeedback, pattern]);

  const toggle = useCallback(() => {
    setActive((prev) => {
      const next = !prev;
      if (next) {
        setBarCount(1);
        setStaleBars(0);
        setSkipIndex(0);
        setArmedSuggestionId(null);
        setFeedback(null);
        lastFingerprintRef.current = quickPatternFingerprint(patternRef.current);
        baselineRef.current = captureLiveBaseline(patternRef.current);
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
    setUndoSnapshot(null);
    setArmedSuggestionId(null);
    flashFeedback("↩ Variación revertida");
  }, [flashFeedback, replacePattern, undoSnapshot]);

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
          })
        : { shift: false, track: null, steps: [], knobGoal: null, microCue: null },
    [currentSuggestion, highlightEnabled, pattern, selectedTrack, shiftHeld]
  );

  const isHighlightedShift = highlightEnabled && liveHighlight.shift;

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
      toggle,
      exit,
      nextIdea,
      selectSuggestion,
      triggerSuggestionAction,
      undoLastVariation,
      isHighlightedShift,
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
      exit,
      feedback,
      getKnobGoal,
      isArmed,
      isHighlightedKnob,
      isHighlightedShift,
      isHighlightedStep,
      isHighlightedTrack,
      liveHighlight.microCue,
      nextIdea,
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
