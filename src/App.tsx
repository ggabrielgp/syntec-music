import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from "react";
import { Disc3, Download, HelpCircle, Layers, RotateCcw, Save, Settings, SlidersHorizontal, Sparkles } from "lucide-react";
import { Display7Seg } from "./components/Display7Seg";
import { Knob } from "./components/Knob";
import {
  MasterDjStagePanel,
  StageViewMode,
  STARTER_LOOP_PRESETS,
} from "./components/MasterDjStagePanel";
import { SongStudioPanel } from "./components/SongStudioPanel";
import { LiveJamPanel } from "./components/LiveJamPanel";
import "./styles/liveJam.css";
import { DrawerTab, StudioMenuDrawer } from "./components/StudioMenuDrawer";
import { useSongStudio } from "./hooks/useSongStudio";
import {
  BREJCHA_SCALE_LOCK,
  BREJCHA_SCENE_B,
  executeBrejchaStudioAction,
  isBrejchaTutorialStudioAction,
} from "./studio/brejchaFullTrack";
import { GIRLBOSS_SCENE_B } from "./studio/girlbossFullTrack";
import { useT8Engine } from "./hooks/useT8Engine";
import { useViewportLayout } from "./hooks/useViewportLayout";
import { HowItWorksId, isHowItWorksId } from "./howItWorks/catalog";
import { HowItWorksHud, HowItWorksPanel } from "./howItWorks/HowItWorksUI";
import { useHowItWorks } from "./howItWorks/useHowItWorks";
import { LiveHelperHud } from "./liveHelper/LiveHelperUI";
import { DjUndoSnapshot, useLiveHelper } from "./liveHelper/useLiveHelper";
import {
  createInstantPressProps,
  createMultiTouchTapProps,
} from "./livePerformance/multiTouch";
import { LivePerformanceActions } from "./livePerformance/types";
import { useLiveShortcuts } from "./livePerformance/useLiveShortcuts";
import { useWebMidi } from "./livePerformance/useWebMidi";
import { useAppSettings } from "./settings/appSettings";
import {
  bassStepNoteToEncoder,
  cycleBassStepField,
  cycleSubStep,
  delayDivisionToSteps,
  encoderToBassStep,
  formatAccentAmount,
  formatBassStepEdit,
  formatBassStepNoteEncoder,
  formatDelayDivisionDisplay,
  formatProbability,
  formatSend127,
  formatShuffle,
  formatSidechain,
  formatSubStep,
  formatTranspose,
  formatVelocity,
  HeldStepBassField,
  HeldStepRhythmField,
  PanelEditMode,
  SubStepEditState,
} from "./panel/t8PanelCombos";
import { TutorialArrow, TutorialExitDialog, TutorialHud, TutorialSelector } from "./tutorial/TutorialUI";
import { useTutorial } from "./tutorial/useTutorial";
import {
  bassStepValue,
  drumStepValue,
  TutorialKnobId,
  TutorialStudioAction,
} from "./tutorial/lessons";
import { clonePresetPattern, FullTrackPresetLoader, T8Preset } from "./presets/t8Presets";
import {
  BassParams,
  clonePatternScope,
  createEmptyPattern,
  DEFAULT_CONTROL_ALL_PARAMS,
  DEFAULT_PERFORMANCE_SCENE,
  DEFAULT_SCALE_LOCK_PARAMS,
  DEFAULT_TRANSITION_LOOPER_PARAMS,
  DrumTrack,
  DrumVoiceParams,
  FxParams,
  MasterDjParams,
  maybeAutocopySecondPage,
  midiToNoteName,
  MotionParam,
  PatternBank,
  patternCode,
  PatternScope,
  PunchInFx,
  quantizeBpm,
  ReleaseFx,
  SelectedTrack,
  trackIndex,
} from "./types/t8";

type DeckMode = "STEP" | "KYBD" | "PATTERN" | "STEPLOOP";
type AccentPaintMode = "off" | "rhythm_accent" | "bass_accent" | "bass_slide";

const KEY_DEFS: {
  face: string;
  semitone: number | null;
  pcKey: string;
}[] = [
  { face: "C", semitone: 0, pcKey: "a" },
  { face: "C#", semitone: 1, pcKey: "w" },
  { face: "D", semitone: 2, pcKey: "s" },
  { face: "D#", semitone: 3, pcKey: "e" },
  { face: "E", semitone: 4, pcKey: "d" },
  { face: "F", semitone: 5, pcKey: "f" },
  { face: "F#", semitone: 6, pcKey: "t" },
  { face: "G", semitone: 7, pcKey: "g" },
  { face: "G#", semitone: 8, pcKey: "y" },
  { face: "A", semitone: 9, pcKey: "h" },
  { face: "A#", semitone: 10, pcKey: "u" },
  { face: "B", semitone: 11, pcKey: "j" },
  { face: "C", semitone: 12, pcKey: "k" },
  { face: "OCT-", semitone: null, pcKey: "z" },
  { face: "OCT+", semitone: null, pcKey: "x" },
  { face: "SLIDE", semitone: null, pcKey: "" },
];

const PC_KEY_TO_SEMITONE: Record<string, number> = Object.fromEntries(
  KEY_DEFS.filter((k) => k.semitone !== null).map((k) => [k.pcKey, k.semitone as number])
);

const ACID_SCALE = [36, 36, 39, 41, 43, 46, 48, 51, 34, 48];

export default function App() {
  const {
    bank,
    activePattern,
    telemetry,
    masterDj,
    sceneA,
    sceneB,
    crossfader,
    controlAll,
    looper,
    scaleLock,
    loopSlots,
    loopSlotLabels,
    loopSlotWaveforms,
    sampleRate,
    audioDevices,
    activeAudioDevice,
    selectAudioDevice,
    loaded,
    stepLoopLen,
    statusMessage,
    setStatusMessage,
    sendCommand,
    togglePlay,
    setStepLoop,
    saveBankToDisk,
    applyBank,
    resetFactory,
    exportWav,
    loadMixInFile,
    replacePattern,
    updateMasterDj,
    setPunchInFx,
    triggerReleaseFx,
    resetMasterDj,
    setSceneA,
    setSceneB,
    setCrossfader,
    updateControlAll,
    armDropSnapback,
    cancelDropSnapback,
    updateTransitionLooper,
    toggleTransitionFreeze,
    updateScaleLock,
    loadBuiltinLoopSlot,
    loadLoopSlotFile,
    loadLoopSlotSamples,
    updateLoopSlotParams,
    triggerLoopSlot,
    stopLoopSlot,
    clearLoopSlot,
    triggerSlotPitchNote,
    releaseSlotPitchNote,
    armSlotResample,
    cancelSlotResample,
    setSongMode,
    setSongArrangement,
    seekSongBar,
    seekSongPosition,
    loadSongBufferPcm,
    removeSongBuffer,
    armSongCapture,
    cancelSongCapture,
    finishSongCaptureEarly,
    requestSongBufferWaveform,
    requestSongBufferPcm,
    exportSongWav,
    acquireMicAudioContext,
    releaseMicAudioContext,
    isTauri,
  } = useT8Engine();

  const resetLiveDjWorkspace = () => {
    resetMasterDj();
    updateScaleLock({ ...DEFAULT_SCALE_LOCK_PARAMS });
    setCrossfader(0);
    updateControlAll({ ...DEFAULT_CONTROL_ALL_PARAMS });
    setSceneA({ ...DEFAULT_PERFORMANCE_SCENE });
    setSceneB({ ...DEFAULT_PERFORMANCE_SCENE });
    if (looper.frozen) {
      toggleTransitionFreeze();
    }
    updateTransitionLooper({
      bars: DEFAULT_TRANSITION_LOOPER_PARAMS.bars,
      mix: DEFAULT_TRANSITION_LOOPER_PARAMS.mix,
      filter: DEFAULT_TRANSITION_LOOPER_PARAMS.filter,
    });
    if (telemetry.snapback_armed) {
      cancelDropSnapback();
    }
  };

  const songStudio = useSongStudio({
    bank,
    telemetry,
    sampleRate,
    engineReady: loaded,
    engineStatus: statusMessage,
    setSongMode,
    setSongArrangement,
    seekSongBar,
    seekSongPosition,
    loadSongBufferPcm,
    removeSongBuffer,
    armSongCapture,
    cancelSongCapture,
    finishSongCaptureEarly,
    requestSongBufferWaveform,
    requestSongBufferPcm,
    exportSongWav,
    copyPattern: (dest, scope) => sendCommand({ type: "copy_pattern", dest, scope }),
    selectPattern: (index) => sendCommand({ type: "select_pattern", index }),
    replacePattern,
    onConfigureDjForGirlboss: (girlbossSceneB) => {
      resetLiveDjWorkspace();
      updateScaleLock({ enabled: true, root: 10, scale: "minor" });
      setSceneB(girlbossSceneB);
      updateControlAll({ ...DEFAULT_CONTROL_ALL_PARAMS, safe_kick: true });
    },
    onConfigureDjForBrejcha: (brejchaSceneB) => {
      resetLiveDjWorkspace();
      updateScaleLock({ ...BREJCHA_SCALE_LOCK });
      setSceneB(brejchaSceneB);
      updateControlAll({ ...DEFAULT_CONTROL_ALL_PARAMS, safe_kick: true });
    },
    setPlaying: (playing) => sendCommand({ type: "set_playing", playing }),
  });

  const liveFxLastFilterAtRef = useRef<number>(0);
  const liveFxLastCrossAtRef = useRef<number>(0);
  const liveFxLastIsoAtRef = useRef<number>(0);

  const handleMasterDjUpdate = (patch: Partial<MasterDjParams>) => {
    updateMasterDj(patch);
    if (!songStudio.liveFxRecEnabled || !songStudio.songMode || !telemetry.playing) {
      return;
    }
    const now = performance.now();
    if (patch.filter !== undefined && now - liveFxLastFilterAtRef.current >= 110) {
      liveFxLastFilterAtRef.current = now;
      const pct = Math.round(Math.abs(patch.filter) * 100);
      const label = patch.filter >= 0 ? `HPF ${pct}%` : `LPF ${pct}%`;
      songStudio.recordLiveFxAction(
        { kind: "set_master_filter", value: patch.filter, ramp_bars: 0 },
        label
      );
    }
    const killChanged =
      patch.kill_low !== undefined ||
      patch.kill_mid !== undefined ||
      patch.kill_high !== undefined;
    const bandChanged =
      patch.iso_low !== undefined ||
      patch.iso_mid !== undefined ||
      patch.iso_high !== undefined;
    if (killChanged || (bandChanged && now - liveFxLastIsoAtRef.current >= 110)) {
      liveFxLastIsoAtRef.current = now;
      const merged = { ...masterDj, ...patch };
      const label = killChanged
        ? merged.kill_low
          ? "Kill Bass"
          : merged.kill_mid
          ? "Kill Mid"
          : merged.kill_high
          ? "Kill High"
          : "Iso Restore"
        : "Isolator";
      songStudio.recordLiveFxAction(
        {
          kind: "set_isolator",
          low: merged.iso_low,
          mid: merged.iso_mid,
          high: merged.iso_high,
          low_kill: merged.kill_low,
          mid_kill: merged.kill_mid,
          high_kill: merged.kill_high,
        },
        label
      );
    }
  };

  const handleCrossfaderChange = (pos: number) => {
    setCrossfader(pos);
    if (!songStudio.liveFxRecEnabled || !songStudio.songMode || !telemetry.playing) {
      return;
    }
    const now = performance.now();
    if (now - liveFxLastCrossAtRef.current >= 110) {
      liveFxLastCrossAtRef.current = now;
      songStudio.recordLiveFxAction(
        { kind: "set_crossfader", value: pos, ramp_bars: 0 },
        `Scene ${Math.round(pos * 100)}%`
      );
    }
  };

  const handlePunchInFx = (fx: PunchInFx) => {
    setPunchInFx(fx);
    if (songStudio.liveFxRecEnabled && songStudio.songMode && telemetry.playing) {
      songStudio.recordLiveFxAction({ kind: "set_punch_in_fx", fx }, `Punch: ${fx}`);
    }
  };

  const handleTriggerReleaseFx = (fx: ReleaseFx) => {
    triggerReleaseFx(fx);
    if (songStudio.liveFxRecEnabled && songStudio.songMode && telemetry.playing) {
      songStudio.recordLiveFxAction({ kind: "trigger_release_fx", fx }, `Release: ${fx}`);
    }
  };

  const handleArmDropSnapback = (quantized: boolean, releaseFx: ReleaseFx = "off") => {
    armDropSnapback(quantized, releaseFx);
    if (songStudio.liveFxRecEnabled && songStudio.songMode && telemetry.playing) {
      songStudio.recordLiveFxAction(
        { kind: "trigger_drop_snapback", release_fx: releaseFx },
        "DROP Snapback!"
      );
    }
  };

  const handleResetMasterDj = () => {
    resetMasterDj();
    if (songStudio.liveFxRecEnabled && songStudio.songMode && telemetry.playing) {
      songStudio.recordLiveFxAction({ kind: "reset_master_dj" }, "Reset Master DJ");
    }
  };

  const [selectedTrack, setSelectedTrack] = useState<SelectedTrack>("BD");
  const [col4Track, setCol4Track] = useState<"HC" | "TOM">("HC");
  const [col5Track, setCol5Track] = useState<"CH" | "OH">("CH");
  const [deckMode, setDeckMode] = useState<DeckMode>("STEP");
  const [page, setPage] = useState<0 | 1>(0);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [shiftHeld, setShiftHeld] = useState<boolean>(false);
  const [accentPaintMode, setAccentPaintMode] = useState<AccentPaintMode>("off");
  const accentMode = accentPaintMode !== "off";
  const [recMode, setRecMode] = useState<boolean>(false);
  const [kybdEditStep, setKybdEditStep] = useState<number>(0);
  const [loopRange, setLoopRange] = useState<{ start: number; len: number } | null>(null);
  const loopAnchorRef = useRef<number | null>(null);
  const { settings } = useAppSettings();
  const swipeToPaintRef = useRef<boolean>(settings.swipeToPaint);
  swipeToPaintRef.current = settings.swipeToPaint;

  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [djStageOpen, setDjStageOpen] = useState<boolean>(false);
  const [djStageMode, setDjStageMode] = useState<StageViewMode>("party");
  const [djModeRequest, setDjModeRequest] = useState<{
    mode: StageViewMode;
    seq: number;
  } | null>(null);
  const [songStudioOpen, setSongStudioOpen] = useState<boolean>(false);
  const [liveJamOpen, setLiveJamOpen] = useState<boolean>(false);

  const coordinateWorkspaces = (opts: {
    t8?: boolean;
    dj?: "none" | "girlboss" | "brejcha";
    studio?: "none" | "full_track";
    closeUnusedPanels?: boolean;
  }) => {
    const usesT8 = opts.t8 ?? true;
    const djMode = opts.dj ?? "none";
    const studioMode = opts.studio ?? "none";
    const closeUnused = opts.closeUnusedPanels ?? true;

    if (!usesT8) {
      replacePattern(bank.active_pattern, createEmptyPattern("Empty"));
      setPage(0);
      setSelectedStep(0);
    }

    if (studioMode === "none") {
      songStudio.toggleSongMode(false);
      songStudio.seekPosition(0);
      void songStudio.clearSong();
      if (closeUnused) {
        setSongStudioOpen(false);
      }
    }

    resetLiveDjWorkspace();
    if (djMode === "girlboss") {
      updateScaleLock({ enabled: true, root: 10, scale: "minor" });
      setSceneB(GIRLBOSS_SCENE_B);
      updateControlAll({ ...DEFAULT_CONTROL_ALL_PARAMS, safe_kick: true });
    } else if (djMode === "brejcha") {
      updateScaleLock({ ...BREJCHA_SCALE_LOCK });
      setSceneB(BREJCHA_SCENE_B);
      updateControlAll({ ...DEFAULT_CONTROL_ALL_PARAMS, safe_kick: true });
    } else if (closeUnused) {
      setDjStageOpen(false);
    }
  };

  const openDjPro = useCallback(() => {
    setDjStageOpen(true);
    setDjStageMode("pro");
    setDjModeRequest((prev) => ({ mode: "pro", seq: (prev?.seq ?? 0) + 1 }));
  }, []);
  const [linkTransport, setLinkTransport] = useState<boolean>(false);
  const [songWavExported, setSongWavExported] = useState<boolean>(false);

  const handleT8PlayToggle = () => {
    if (linkTransport) {
      togglePlay();
      return;
    }
    if (telemetry.playing && !songStudio.songMode) {
      sendCommand({ type: "set_playing", playing: false });
    } else {
      if (songStudio.songMode) {
        songStudio.toggleSongMode(false);
      }
      sendCommand({ type: "set_playing", playing: true });
    }
  };

  const handleStudioPlayToggle = () => {
    if (linkTransport) {
      togglePlay();
      return;
    }
    if (telemetry.playing && songStudio.songMode) {
      sendCommand({ type: "set_playing", playing: false });
    } else {
      if (!songStudio.songMode) {
        songStudio.toggleSongMode(true);
      }
      sendCommand({ type: "set_playing", playing: true });
    }
  };

  const t8PlayLit = telemetry.playing && (!songStudio.songMode || linkTransport);
  const [quickJumpTarget, setQuickJumpTarget] = useState<"t8" | "dj">("t8");
  const [liveKeysEnabled, setLiveKeysEnabled] = useState<boolean>(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("MIXER");
  const [view3D, setView3D] = useState<boolean>(() => settings.defaultView3D);
  const [viewTilting, setViewTilting] = useState<boolean>(false);
  const viewTiltTimerRef = useRef<number | null>(null);
  const stepPaintRef = useRef<{
    pointerId: number;
    startStep: number;
    lastStep: number;
    targetState: boolean;
    swiping: boolean;
    painted: Set<number>;
  } | null>(null);
  const pageRef = useRef<0 | 1>(page);
  pageRef.current = page;
  const applyStepPaintRef = useRef<(stepIdx: number, targetActive: boolean) => void>(() => {});

  const toggleView3D = () => {
    setViewTilting(true);
    setView3D((v) => !v);
    if (viewTiltTimerRef.current !== null) {
      window.clearTimeout(viewTiltTimerRef.current);
    }
    viewTiltTimerRef.current = window.setTimeout(() => {
      viewTiltTimerRef.current = null;
      setViewTilting(false);
    }, 480);
  };

  useEffect(() => {
    return () => {
      if (viewTiltTimerRef.current !== null) {
        window.clearTimeout(viewTiltTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!djStageOpen) {
      setQuickJumpTarget("t8");
      return;
    }

    const updateTarget = () => {
      const t8El = document.querySelector<HTMLElement>(".t8-stage-slot");
      const djEl = document.querySelector<HTMLElement>(".dj-stage-panel");
      if (!t8El || !djEl) return;
      const t8Rect = t8El.getBoundingClientRect();
      const djRect = djEl.getBoundingClientRect();
      const viewportMid = window.innerHeight * 0.5;
      const djTopVisible = djRect.top >= -40;
      const viewingT8 = !djTopVisible && (t8Rect.top <= viewportMid || djRect.bottom < viewportMid);
      setQuickJumpTarget(viewingT8 ? "dj" : "t8");
    };

    updateTarget();
    let rafId = 0;
    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateTarget();
      });
    };

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.visualViewport?.addEventListener("resize", onScrollOrResize, { passive: true });

    let observer: IntersectionObserver | null = null;
    const t8El = document.querySelector<HTMLElement>(".t8-stage-slot");
    const djEl = document.querySelector<HTMLElement>(".dj-stage-panel");
    if (typeof IntersectionObserver !== "undefined" && (t8El || djEl)) {
      observer = new IntersectionObserver(updateTarget, {
        threshold: [0, 0.15, 0.35, 0.5, 0.75, 1],
      });
      if (t8El) observer.observe(t8El);
      if (djEl) observer.observe(djEl);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      window.visualViewport?.removeEventListener("resize", onScrollOrResize);
      observer?.disconnect();
    };
  }, [djStageOpen]);

  const handleQuickJump = () => {
    const selector = quickJumpTarget === "t8" ? ".t8-stage-slot" : ".dj-stage-panel";
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) return;
    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
  };
  const handleApplyStudioTutorialAction = (action: TutorialStudioAction) => {
    const sr = sampleRate || 48000;
    if (isBrejchaTutorialStudioAction(action)) {
      executeBrejchaStudioAction(action, {
        activePatternIndex: bank.active_pattern,
        activePattern,
        sampleRate: sr,
        applyStarterTemplate: songStudio.applyStarterTemplate,
        setSongName: songStudio.setSongName,
        setTotalBars: songStudio.setTotalBars,
        setLoopRegion: songStudio.setLoopRegion,
        addPatternClip: songStudio.addPatternClip,
        updatePatternClip: songStudio.updatePatternClip,
        makePatternClipUnique: songStudio.makePatternClipUnique,
        updateTrackParams: songStudio.updateTrackParams,
        importPcmAsAudioClip: songStudio.importPcmAsAudioClip,
        updateAudioClip: songStudio.updateAudioClip,
        deleteAudioClip: songStudio.deleteAudioClip,
        stretchAudioClip: songStudio.stretchAudioClip,
        addAutomationEvent: songStudio.addAutomationEvent,
        deleteAutomationEvent: songStudio.deleteAutomationEvent,
        toggleSongMode: songStudio.toggleSongMode,
        seekPosition: songStudio.seekPosition,
        setStudioStatus: songStudio.setStudioStatus,
        arrangement: songStudio.arrangement,
        configureDjForBrejcha: (brejchaSceneB) => {
          resetLiveDjWorkspace();
          updateScaleLock({ ...BREJCHA_SCALE_LOCK });
          setSceneB(brejchaSceneB);
          updateControlAll({ ...DEFAULT_CONTROL_ALL_PARAMS, safe_kick: true });
        },
        setBassCutoffAndReso: (cutoff, resonance) => {
          sendCommand({
            type: "set_bass_params",
            params: { ...activePattern.bass, cutoff, resonance },
          });
        },
        addClimaxKickFill: () => {
          sendCommand({
            type: "set_drum_step",
            track: "BD",
            step: 14,
            value: drumStepValue({ track: "BD", step: 14, accent: true, velocity: 0.96 }),
          });
          sendCommand({
            type: "set_drum_step",
            track: "BD",
            step: 15,
            value: drumStepValue({ track: "BD", step: 15, accent: true, velocity: 1.0 }),
          });
        },
        setPlaying: (playing) => sendCommand({ type: "set_playing", playing }),
      });
      return;
    }

    const bpm = activePattern.bpm || 160;
    const barSec = (60 / Math.max(40, bpm)) * 4;

    const stretchLayer2Warp = () => {
      const targetClip =
        songStudio.arrangement.audio_clips.find((c) => c.track_index === 1) ??
        songStudio.arrangement.audio_clips[songStudio.arrangement.audio_clips.length - 1];
      if (!targetClip) return;
      songStudio.updateAudioClip(targetClip.id, { stretch_mode: "time_stretch" });
      if (Math.abs(targetClip.playback_rate - 1) <= 0.01) {
        const nextLen = Math.min(4, Math.max(0.5, targetClip.length_bars * 2));
        songStudio.stretchAudioClip(targetClip.id, nextLen);
      }
    };

    if (action === "setup_girlboss_arrangement") {
      songStudio.applyStarterTemplate("blank");
      songStudio.setSongName("GIRLBOSS · Sara Landry");
      songStudio.setTotalBars(16);
      songStudio.setLoopRegion(true, 0, 16);
      const p0 = bank.active_pattern;
      const c1 = songStudio.addPatternClip(0, p0, 4);
      songStudio.updatePatternClip(c1.id, {
        label: "Intro",
        drum_mute_mask: (1 << 1) | (1 << 3),
        bass_muted: true,
      });
      const c2 = songStudio.addPatternClip(4, p0, 4);
      songStudio.updatePatternClip(c2.id, { label: "Groove" });
      const c3 = songStudio.addPatternClip(8, p0, 4);
      songStudio.updatePatternClip(c3.id, { label: "Drop 1" });
      const c4 = songStudio.addPatternClip(12, p0, 4);
      songStudio.updatePatternClip(c4.id, { label: "Drop 1B" });
      songStudio.toggleSongMode(true);
      songStudio.setStudioStatus(
        "Estructura GIRLBOSS (16B): Intro (-SD/-HC/-303) → Groove → Drop 1 → Drop 1B"
      );
      return;
    }

    if (action === "record_rumble_layer") {
      for (const existing of songStudio.arrangement.audio_clips) {
        if (existing.track_index === 0) {
          songStudio.deleteAudioClip(existing.id);
        }
      }
      songStudio.updateTrackParams(0, {
        name: "Rumble Sub-Kick",
        filter: -0.62,
        sidechain: 0.85,
        level: 0.92,
        fx_send: 0.18,
      });
      const bars = 2;
      const totalSamples = Math.max(1, Math.round(barSec * bars * sr));
      const samplesL = new Float32Array(totalSamples);
      const samplesR = new Float32Array(totalSamples);
      const beatSec = barSec / 4;
      for (let i = 0; i < totalSamples; i++) {
        const t = i / sr;
        const beatPos = (t % beatSec) / beatSec;
        const env = Math.sin(Math.PI * Math.min(1, beatPos * 1.15)) * Math.exp(-beatPos * 2.2);
        const sub = Math.sin(2 * Math.PI * 58.27 * t) * 0.65;
        const rumble = Math.sin(2 * Math.PI * 116.54 * t + Math.sin(2 * Math.PI * 29.14 * t)) * 0.25;
        const val = Math.tanh((sub + rumble) * 1.4) * env * 0.72;
        samplesL[i] = val;
        samplesR[i] = val * 0.98;
      }
      void songStudio
        .importPcmAsAudioClip({
          trackIndex: 0,
          startBar: 4,
          bars,
          samplesL,
          samplesR,
          sampleRate: sr,
          loopBuffer: true,
          label: "Rumble 909 Sub",
        })
        .then((clip) => {
          songStudio.updateAudioClip(clip.id, { length_bars: 12 });
        });
      return;
    }

    if (action === "record_acid_layer") {
      for (const existing of songStudio.arrangement.audio_clips) {
        if (existing.track_index === 1) {
          songStudio.deleteAudioClip(existing.id);
        }
      }
      songStudio.updateTrackParams(1, {
        name: "Acid Lead 303",
        filter: 0.12,
        sidechain: 0.55,
        level: 0.86,
        fx_send: 0.32,
      });
      const bars = 1;
      const totalSamples = Math.max(1, Math.round(barSec * bars * sr));
      const samplesL = new Float32Array(totalSamples);
      const samplesR = new Float32Array(totalSamples);
      const notesHz = [116.54, 116.54, 138.59, 185.0, 174.61, 138.59, 116.54, 185.0];
      const stepSec = barSec / notesHz.length;
      for (let i = 0; i < totalSamples; i++) {
        const t = i / sr;
        const stepIdx = Math.min(notesHz.length - 1, Math.floor(t / stepSec));
        const localT = t - stepIdx * stepSec;
        const freq = notesHz[stepIdx];
        const env = Math.exp(-localT * 10);
        const phase = (t * freq) % 1;
        const saw = (2 * phase - 1) * 0.55 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.25;
        const val = Math.tanh(saw * (1.2 + env * 1.8)) * env * 0.62;
        samplesL[i] = val;
        samplesR[i] = val;
      }
      void songStudio.importPcmAsAudioClip({
        trackIndex: 1,
        startBar: 8,
        bars,
        samplesL,
        samplesR,
        sampleRate: sr,
        loopBuffer: true,
        label: "Acid 303 Lead",
      });
      return;
    }

    if (action === "make_unique_post_drop") {
      const clips = songStudio.arrangement.pattern_clips;
      const targetClip = clips.find((c) => c.start_bar >= 12) ?? clips[clips.length - 1];
      if (!targetClip) return;
      const dest = songStudio.makePatternClipUnique(targetClip.id);
      if (dest !== null) {
        sendCommand({
          type: "set_bass_params",
          params: { ...activePattern.bass, cutoff: 0.62, resonance: 0.82 },
        });
        sendCommand({
          type: "set_drum_step",
          track: "BD",
          step: 14,
          value: drumStepValue({ track: "BD", step: 14, accent: true, velocity: 0.96 }),
        });
        sendCommand({
          type: "set_drum_step",
          track: "BD",
          step: 15,
          value: drumStepValue({ track: "BD", step: 15, accent: true, velocity: 1.0 }),
        });
      }
      return;
    }

    if (action === "apply_girlboss_fx_regions") {
      const targetKeys = new Set([
        "4:0:set_master_filter",
        "6:0:set_isolator",
        "7:3:set_punch_in_fx",
        "8:0:trigger_drop_snapback",
      ]);
      for (const existing of songStudio.arrangement.automation_events) {
        const key = `${existing.bar}:${existing.beat}:${existing.action.kind}`;
        if (targetKeys.has(key)) {
          songStudio.deleteAutomationEvent(existing.id);
        }
      }
      songStudio.addAutomationEvent({
        bar: 4,
        beat: 0,
        duration_bars: 4,
        label: "Filter ↑ (4B)",
        action: { kind: "set_master_filter", value: 0.72, ramp_bars: 4 },
      });
      songStudio.addAutomationEvent({
        bar: 6,
        beat: 0,
        duration_bars: 2,
        label: "Kill Bass (7–8)",
        action: {
          kind: "set_isolator",
          low: 0,
          mid: 1,
          high: 1,
          low_kill: true,
          mid_kill: false,
          high_kill: false,
        },
      });
      songStudio.addAutomationEvent({
        bar: 7,
        beat: 3,
        duration_bars: 0.25,
        label: "Tape Stop",
        action: { kind: "set_punch_in_fx", fx: "tape_stop" },
      });
      songStudio.addAutomationEvent({
        bar: 8,
        beat: 0,
        duration_bars: 0,
        label: "⚡ DROP",
        action: { kind: "trigger_drop_snapback", release_fx: "off" },
      });
      stretchLayer2Warp();
      songStudio.setStudioStatus(
        "Regiones GIRLBOSS listas: Filter ↑ (5–8), Kill Bass (7–8), Tape Stop (8.75), ⚡ DROP (9) + Warp"
      );
      return;
    }

    if (action === "stretch_layer2_warp") {
      stretchLayer2Warp();
      return;
    }

    if (action === "preview_drop") {
      songStudio.toggleSongMode(true);
      songStudio.seekPosition(6);
      sendCommand({ type: "set_playing", playing: true });
      songStudio.setStudioStatus(
        "Audición GIRLBOSS desde compás 7 (Kill Bass → Tape Stop → ⚡ DROP en compás 9)"
      );
    }
  };

  const { portraitLock, compactLandscape } = useViewportLayout(menuOpen);
  const tutorial = useTutorial({
    pattern: activePattern,
    patternIndex: bank.active_pattern,
    playing: telemetry.playing,
    selectedTrack,
    djStageOpen,
    scaleLock,
    songStudioOpen,
    songMode: songStudio.songMode,
    songArrangement: songStudio.arrangement,
    songWavExported,
    songCaptureRecording: telemetry.song_capture_recording,
    sendCommand,
    replacePattern,
    onSelectTrack: (track) => {
      setSelectedTrack(track);
      if (track === "HC" || track === "TOM") setCol4Track(track);
      if (track === "CH" || track === "OH") setCol5Track(track);
    },
    onPrepareDeck: () => {
      setDeckMode("STEP");
      setPage(0);
      setSelectedStep(0);
      setShiftHeld(false);
      setAccentPaintMode("off");
      setMenuOpen(false);
      setSongWavExported(false);
      coordinateWorkspaces({ t8: true, dj: "none", studio: "none", closeUnusedPanels: true });
      sendCommand({ type: "set_playing", playing: false });
    },
    onOpenDrawerTab: (tab) => {
      if (tab === "shapers") {
        setDrawerTab("SOUND");
        setMenuOpen(true);
        window.setTimeout(() => {
          document
            .querySelector<HTMLElement>(".t8-menu-drawer")
            ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }, 60);
      }
    },
    onOpenDjStage: (open) => setDjStageOpen(open),
    onUpdateScaleLock: (patch) => updateScaleLock(patch),
    onOpenSongStudio: (open) => setSongStudioOpen(open),
    onToggleSongMode: (enabled) => songStudio.toggleSongMode(enabled),
    onApplyStudioTutorialAction: handleApplyStudioTutorialAction,
  });

  useEffect(() => {
    if (tutorial.phase === "idle" || (tutorial.phase === "running" && tutorial.stepIndex === 0)) {
      setSongWavExported(false);
    }
  }, [tutorial.phase, tutorial.stepIndex]);

  const tutPlay = tutorial.isTarget({ play: true });
  const tutAttr = (on: boolean, arrow = false) => ({
    ...(on ? ({ "data-tutorial-active": "true" } as const) : {}),
    ...(arrow ? ({ "data-tutorial-arrow": "true" } as const) : {}),
  });
  const howItWorks = useHowItWorks({
    pattern: activePattern,
    patternIndex: bank.active_pattern,
    bpm: activePattern.bpm,
    playing: telemetry.playing,
    selectedTrack,
    col4Track,
    col5Track,
    page,
    deckMode,
    accentMode,
    shiftHeld,
    recMode,
    sendCommand,
    replacePattern,
    onApplyDeck: (deck) => {
      if (deck.selectedTrack !== undefined) setSelectedTrack(deck.selectedTrack);
      if (deck.col4Track !== undefined) setCol4Track(deck.col4Track);
      if (deck.col5Track !== undefined) setCol5Track(deck.col5Track);
      if (deck.page !== undefined) setPage(deck.page);
      if (deck.deckMode !== undefined) setDeckMode(deck.deckMode);
      if (deck.accentMode !== undefined) {
        const nextTrack = deck.selectedTrack ?? selectedTrack;
        setAccentPaintMode(
          deck.accentMode ? (nextTrack === "BASS" ? "bass_accent" : "rhythm_accent") : "off"
        );
      }
      if (deck.shiftHeld !== undefined) setShiftHeld(deck.shiftHeld);
      if (deck.recMode !== undefined) setRecMode(deck.recMode);
    },
    onBeforeEnter: () => {
      if (tutorial.phase !== "idle") {
        tutorial.dismissQuietly();
      }
      setMenuOpen(false);
    },
  });
  const hwAttr = (id: HowItWorksId) => ({
    "data-howitworks": id,
    ...(howItWorks.active && howItWorks.selectedId === id
      ? ({ "data-howitworks-selected": "true" } as const)
      : {}),
  });
  const handleHowItWorksInspectCapture = (e: SyntheticEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    const match = target?.closest<HTMLElement>("[data-howitworks]");
    e.preventDefault();
    e.stopPropagation();
    if (!match) return;
    const id = match.getAttribute("data-howitworks");
    if (id && isHowItWorksId(id)) {
      howItWorks.inspect(id);
    }
  };
  const handleHowItWorksBlockCapture = (e: SyntheticEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const [patternBankIdx, setPatternBankIdx] = useState<number>(0);
  const [flashingTrack, setFlashingTrack] = useState<SelectedTrack | null>(null);
  const [heldLoopStep, setHeldLoopStep] = useState<number | null>(null);
  const [displayOverride, setDisplayOverride] = useState<string | null>(null);
  const [exportBars, setExportBars] = useState<number>(4);

  // Roland T-8 v1.02 modal edit modes & hold-to-edit state (S3-S5)
  const [panelEditMode, setPanelEditMode] = useState<PanelEditMode | null>(null);
  const [mixInSend, setMixInSend] = useState<{ delay: number; reverb: number }>({
    delay: 0,
    reverb: 0,
  });

  const savedBankRef = useRef<PatternBank>(structuredClone(bank));
  const userMutatedRef = useRef<boolean>(false);

  const patternHeldRef = useRef<boolean>(false);
  const patternPointerIdRef = useRef<number | null>(null);
  const patternComboUsedRef = useRef<boolean>(false);
  const [patternHeld, setPatternHeld] = useState<boolean>(false);

  const heldInstRef = useRef<SelectedTrack | null>(null);
  const heldInstPointerIdRef = useRef<number | null>(null);
  const heldInstComboUsedRef = useRef<boolean>(false);
  const heldInstPointersRef = useRef<
    Map<number, { track: SelectedTrack; comboUsed: boolean }>
  >(new Map());
  const [heldInst, setHeldInst] = useState<SelectedTrack | null>(null);

  const heldStepRef = useRef<number | null>(null);
  const heldStepPointerIdRef = useRef<number | null>(null);
  const heldStepComboUsedRef = useRef<boolean>(false);
  const activeStepPointersRef = useRef<
    Map<number, { stepIdx: number; targetState: boolean; comboUsed: boolean }>
  >(new Map());
  const [heldStep, setHeldStep] = useState<number | null>(null);
  const [heldStepRhythmField, setHeldStepRhythmField] = useState<HeldStepRhythmField>("prob");
  const [heldStepBassField, setHeldStepBassField] = useState<HeldStepBassField>("note");

  const accentHeldRef = useRef<boolean>(false);
  const accentPointerIdRef = useRef<number | null>(null);
  const accentComboUsedRef = useRef<boolean>(false);
  const [accentHeld, setAccentHeld] = useState<boolean>(false);

  const kybdHeldRef = useRef<boolean>(false);
  const kybdPointerIdRef = useRef<number | null>(null);
  const kybdComboUsedRef = useRef<boolean>(false);
  const kybdPointersRef = useRef<Map<number, number>>(new Map());
  const [kybdHeld, setKybdHeld] = useState<boolean>(false);

  const markHeldInstComboUsed = (pointerId?: number | null) => {
    heldInstComboUsedRef.current = true;
    const pid = pointerId ?? heldInstPointerIdRef.current;
    if (pid !== null && pid !== undefined) {
      const entry = heldInstPointersRef.current.get(pid);
      if (entry) entry.comboUsed = true;
    }
  };

  const markHeldStepComboUsed = (pointerId?: number | null) => {
    heldStepComboUsedRef.current = true;
    const pid = pointerId ?? heldStepPointerIdRef.current;
    if (pid !== null && pid !== undefined) {
      const entry = activeStepPointersRef.current.get(pid);
      if (entry) entry.comboUsed = true;
    }
  };

  const subStepEditRef = useRef<SubStepEditState | null>(null);
  const [subStepEdit, setSubStepEdit] = useState<SubStepEditState | null>(null);

  const shiftDetentRef = useRef<number>(0);
  const shiftLastLabelRef = useRef<string>("SH.+1");
  const [shiftDetent, setShiftDetent] = useState<number>(0);

  // Adapt/reset accent paint mode when switching between drum tracks and BASS
  useEffect(() => {
    if (selectedTrack === "BASS" && accentPaintMode === "rhythm_accent") {
      setAccentPaintMode("off");
    } else if (
      selectedTrack !== "BASS" &&
      (accentPaintMode === "bass_accent" || accentPaintMode === "bass_slide")
    ) {
      setAccentPaintMode("off");
    }
  }, [selectedTrack, accentPaintMode]);

  // Keep kybdEditStep within active bass_last_step bounds
  useEffect(() => {
    if (kybdEditStep >= activePattern.bass_last_step) {
      setKybdEditStep(0);
    }
  }, [activePattern.bass_last_step, kybdEditStep]);

  // Keep savedBankRef synced to initial async bank hydration until first user mutation
  useEffect(() => {
    if (!userMutatedRef.current) {
      savedBankRef.current = structuredClone(bank);
    }
  }, [bank]);

  // Global pointer release / window blur cleanup for hold-to-edit gestures
  useEffect(() => {
    const releaseByPointer = (pointerId: number) => {
      if (patternPointerIdRef.current === pointerId) {
        patternPointerIdRef.current = null;
        patternHeldRef.current = false;
        setPatternHeld(false);
      }
      if (heldInstPointersRef.current.has(pointerId)) {
        heldInstPointersRef.current.delete(pointerId);
        if (heldInstPointerIdRef.current === pointerId) {
          const remaining = Array.from(heldInstPointersRef.current.entries());
          if (remaining.length > 0) {
            const [nextPid, nextEntry] = remaining[remaining.length - 1];
            heldInstPointerIdRef.current = nextPid;
            heldInstRef.current = nextEntry.track;
            setHeldInst(nextEntry.track);
          } else {
            heldInstPointerIdRef.current = null;
            heldInstRef.current = null;
            setHeldInst(null);
            subStepEditRef.current = null;
            setSubStepEdit(null);
          }
        }
      } else if (heldInstPointerIdRef.current === pointerId) {
        heldInstPointerIdRef.current = null;
        heldInstRef.current = null;
        setHeldInst(null);
        subStepEditRef.current = null;
        setSubStepEdit(null);
      }
      if (activeStepPointersRef.current.has(pointerId)) {
        activeStepPointersRef.current.delete(pointerId);
        if (heldStepPointerIdRef.current === pointerId) {
          const remaining = Array.from(activeStepPointersRef.current.entries());
          if (remaining.length > 0) {
            const [nextPid, nextEntry] = remaining[remaining.length - 1];
            heldStepPointerIdRef.current = nextPid;
            heldStepRef.current = nextEntry.stepIdx;
            setHeldStep(nextEntry.stepIdx);
          } else {
            heldStepPointerIdRef.current = null;
            heldStepRef.current = null;
            setHeldStep(null);
          }
        }
      } else if (heldStepPointerIdRef.current === pointerId) {
        heldStepPointerIdRef.current = null;
        heldStepRef.current = null;
        setHeldStep(null);
      }
      if (kybdPointersRef.current.has(pointerId)) {
        kybdPointersRef.current.delete(pointerId);
        const remaining = Array.from(kybdPointersRef.current.values());
        setPressedMidis(remaining);
        if (remaining.length > 0) {
          const lastMidi = remaining[remaining.length - 1];
          setDisplayOverride(midiToNoteName(lastMidi));
          sendCommand({
            type: "trigger_bass_note",
            note: lastMidi,
            accent: false,
            slide: false,
          });
        } else {
          setDisplayOverride(null);
          sendCommand({ type: "release_bass_note" });
        }
      }
      if (accentPointerIdRef.current === pointerId) {
        accentPointerIdRef.current = null;
        accentHeldRef.current = false;
        setAccentHeld(false);
      }
      if (kybdPointerIdRef.current === pointerId) {
        kybdPointerIdRef.current = null;
        kybdHeldRef.current = false;
        setKybdHeld(false);
      }
      if (loopAnchorRef.current !== null) {
        loopAnchorRef.current = null;
        setHeldLoopStep(null);
      }
    };
    const onPointerUp = (e: PointerEvent) => releaseByPointer(e.pointerId);
    const onBlur = () => {
      patternPointerIdRef.current = null;
      patternHeldRef.current = false;
      setPatternHeld(false);
      heldInstPointersRef.current.clear();
      heldInstPointerIdRef.current = null;
      heldInstRef.current = null;
      setHeldInst(null);
      subStepEditRef.current = null;
      setSubStepEdit(null);
      activeStepPointersRef.current.clear();
      heldStepPointerIdRef.current = null;
      heldStepRef.current = null;
      setHeldStep(null);
      if (kybdPointersRef.current.size > 0) {
        kybdPointersRef.current.clear();
        setPressedMidis([]);
        setDisplayOverride(null);
        sendCommand({ type: "release_bass_note" });
      }
      accentPointerIdRef.current = null;
      accentHeldRef.current = false;
      setAccentHeld(false);
      kybdPointerIdRef.current = null;
      kybdHeldRef.current = false;
      setKybdHeld(false);
      loopAnchorRef.current = null;
      setHeldLoopStep(null);
    };
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // KYBD live play state
  const [kybdOctave, setKybdOctave] = useState<number>(2);
  const [kybdSlide, setKybdSlide] = useState<boolean>(false);
  const [pressedMidis, setPressedMidis] = useState<number[]>([]);
  const pressedMidi =
    pressedMidis.length > 0 ? pressedMidis[pressedMidis.length - 1] : null;

  const isBass = selectedTrack === "BASS";
  const bdParams = activePattern.kit.voices[trackIndex("BD")];
  const sdParams = activePattern.kit.voices[trackIndex("SD")];
  const col4Params = activePattern.kit.voices[trackIndex(col4Track)];
  const col5Params = activePattern.kit.voices[trackIndex(col5Track)];
  const baseMidi = (kybdOctave + 1) * 12;

  const maybeRecordMotion = (param: MotionParam, value: number) => {
    if (recMode && telemetry.playing) {
      sendCommand({
        type: "set_motion_step",
        step: telemetry.current_step,
        param,
        value,
      });
    }
  };

  const updateDrumVoice = (track: DrumTrack, patch: Partial<DrumVoiceParams>) => {
    userMutatedRef.current = true;
    const current = activePattern.kit.voices[trackIndex(track)];
    sendCommand({ type: "set_drum_voice", track, params: { ...current, ...patch } });
    if (track === "BD" && patch.tune !== undefined) maybeRecordMotion("bd_tune", patch.tune);
    if (track === "BD" && patch.decay !== undefined) maybeRecordMotion("bd_decay", patch.decay);
    if (track === "SD" && patch.tune !== undefined) maybeRecordMotion("sd_tune", patch.tune);
    if (track === "SD" && patch.decay !== undefined) maybeRecordMotion("sd_decay", patch.decay);
  };

  const updateBass = (patch: Partial<BassParams>) => {
    userMutatedRef.current = true;
    sendCommand({ type: "set_bass_params", params: { ...activePattern.bass, ...patch } });
    if (patch.cutoff !== undefined) maybeRecordMotion("cutoff", patch.cutoff);
    if (patch.resonance !== undefined) maybeRecordMotion("resonance", patch.resonance);
    if (patch.env_mod !== undefined) maybeRecordMotion("env_mod", patch.env_mod);
    if (patch.decay !== undefined) maybeRecordMotion("bass_decay", patch.decay);
  };

  const updateFx = (patch: Partial<FxParams>) => {
    userMutatedRef.current = true;
    sendCommand({ type: "set_fx_params", params: { ...activePattern.fx, ...patch } });
    if (patch.delay_level !== undefined) maybeRecordMotion("delay_level", patch.delay_level);
    if (patch.reverb_level !== undefined) maybeRecordMotion("reverb_level", patch.reverb_level);
  };

  const liveHelperDjState = useMemo(
    () => ({
      djStageOpen,
      djStageMode,
      masterDj,
      crossfader,
      scaleLock,
      looper,
      controlAll,
      snapbackArmed: telemetry.snapback_armed,
    }),
    [
      controlAll,
      crossfader,
      djStageMode,
      djStageOpen,
      looper,
      masterDj,
      scaleLock,
      telemetry.snapback_armed,
    ]
  );

  const handleRestoreDjState = (snap: DjUndoSnapshot) => {
    handleMasterDjUpdate(snap.masterDj);
    handleCrossfaderChange(snap.crossfader);
    updateScaleLock(snap.scaleLock);
    updateControlAll(snap.controlAll);
    updateTransitionLooper({
      bars: snap.looper.bars,
      mix: snap.looper.mix,
      filter: snap.looper.filter,
    });
    if (looper.frozen !== snap.looper.frozen) {
      toggleTransitionFreeze(snap.looper.bars);
    }
  };

  const liveHelper = useLiveHelper({
    pattern: activePattern,
    patternIndex: bank.active_pattern,
    playing: telemetry.playing,
    currentStep: telemetry.current_step,
    telemetryBarCount: telemetry.bar_count,
    selectedTrack,
    shiftHeld,
    settings,
    sendCommand,
    replacePattern,
    updateDrumVoice,
    updateBass,
    updateFx,
    onSelectTrack: (track) => {
      setSelectedTrack(track);
      if (track === "HC" || track === "TOM") setCol4Track(track);
      if (track === "CH" || track === "OH") setCol5Track(track);
    },
    djState: liveHelperDjState,
    onOpenDjPro: openDjPro,
    onUpdateMasterDj: handleMasterDjUpdate,
    onSetPunchInFx: handlePunchInFx,
    onTriggerReleaseFx: handleTriggerReleaseFx,
    onSetCrossfader: handleCrossfaderChange,
    onArmDropSnapback: handleArmDropSnapback,
    onToggleTransitionFreeze: toggleTransitionFreeze,
    onUpdateScaleLock: updateScaleLock,
    onUpdateControlAll: updateControlAll,
    onRestoreDjState: handleRestoreDjState,
  });

  const tutTrack = (track: SelectedTrack) =>
    tutorial.isTarget({ track }) || liveHelper.isHighlightedTrack(track);
  const tutStep = (step: number) =>
    tutorial.isTarget({ step }) || liveHelper.isHighlightedStep(step);
  const tutKnob = (knob: TutorialKnobId) =>
    tutorial.isTarget({ knob }) || liveHelper.isHighlightedKnob(knob);
  const tutKnobGoal = (knob: TutorialKnobId) => {
    if (tutorial.active) {
      const goal = tutorial.step?.knobGoals?.find((g) => g.knob === knob);
      if (!goal) return null;
      return {
        target: goal.applyValue,
        rangeMin: goal.rangeMin,
        rangeMax: goal.rangeMax,
      };
    }
    return liveHelper.getKnobGoal(knob);
  };

  const getSendValue = (kind: "delay_send" | "reverb_send", target: SelectedTrack | "MIX_IN"): number => {
    if (target === "MIX_IN") {
      return kind === "delay_send" ? mixInSend.delay : mixInSend.reverb;
    }
    if (target === "BASS") {
      return kind === "delay_send" ? activePattern.bass.delay_send : activePattern.bass.reverb_send;
    }
    const voice = activePattern.kit.voices[trackIndex(target)];
    return kind === "delay_send" ? voice.delay_send : voice.reverb_send;
  };

  const setSendValue = (
    kind: "delay_send" | "reverb_send",
    target: SelectedTrack | "MIX_IN",
    value: number
  ) => {
    const clamped = Math.max(0, Math.min(1, value));
    if (target === "MIX_IN") {
      setMixInSend((prev) =>
        kind === "delay_send" ? { ...prev, delay: clamped } : { ...prev, reverb: clamped }
      );
      return;
    }
    if (target === "BASS") {
      updateBass(kind === "delay_send" ? { delay_send: clamped } : { reverb_send: clamped });
      return;
    }
    updateDrumVoice(target, kind === "delay_send" ? { delay_send: clamped } : { reverb_send: clamped });
  };

  const handleSaveBank = () => {
    savedBankRef.current = structuredClone(bank);
    void saveBankToDisk();
  };

  const handleConfirmWrite = (scope: "Ptn" | "ALL") => {
    if (scope === "Ptn") {
      const nextSaved = structuredClone(savedBankRef.current);
      nextSaved.patterns[bank.active_pattern] = structuredClone(activePattern);
      savedBankRef.current = nextSaved;
    } else {
      savedBankRef.current = structuredClone(bank);
    }
    void saveBankToDisk();
    setPanelEditMode(null);
    flashDisplay("SAVE");
    setStatusMessage(
      scope === "Ptn"
        ? `Saved pattern ${patternCode(bank.active_pattern)}`
        : "Saved all 64 patterns in bank"
    );
  };

  const handleReloadScope = (scope: PatternScope) => {
    const saved = savedBankRef.current.patterns[bank.active_pattern];
    if (!saved) return;
    userMutatedRef.current = true;
    const reloaded = clonePatternScope(saved, activePattern, scope);
    sendCommand({ type: "load_pattern", index: bank.active_pattern, pattern: reloaded });
    const label = scope === "rhythm" ? "rLdr" : scope === "bass" ? "rLdb" : "rLod";
    flashDisplay(label);
    setStatusMessage(`Reloaded ${scope} for ${patternCode(bank.active_pattern)}`);
  };

  const handleExtendSecondPage = () => {
    userMutatedRef.current = true;
    if (isBass) {
      if (activePattern.bass_last_step <= 16) {
        const extended = maybeAutocopySecondPage(
          { ...activePattern, bass_last_step: 32 },
          activePattern.bass_last_step,
          32,
          true
        );
        sendCommand({ type: "load_pattern", index: bank.active_pattern, pattern: extended });
      }
    } else if (activePattern.last_step <= 16) {
      const extended = maybeAutocopySecondPage(
        { ...activePattern, last_step: 32 },
        activePattern.last_step,
        32,
        false
      );
      sendCommand({ type: "load_pattern", index: bank.active_pattern, pattern: extended });
    }
    setPage(1);
    setSelectedStep(16 + (selectedStep % 16));
    flashDisplay("17-32");
  };

  const beginInstHold = (track: SelectedTrack, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    heldInstPointersRef.current.set(e.pointerId, { track, comboUsed: false });
    heldInstRef.current = track;
    heldInstPointerIdRef.current = e.pointerId;
    heldInstComboUsedRef.current = false;
    setHeldInst(track);
    subStepEditRef.current = null;
    setSubStepEdit(null);
    shiftDetentRef.current = 0;
    setShiftDetent(0);
  };

  const endInstHold = (
    e: ReactPointerEvent<HTMLButtonElement>,
    onSelect: () => void
  ) => {
    const entry = heldInstPointersRef.current.get(e.pointerId);
    heldInstPointersRef.current.delete(e.pointerId);
    if (heldInstPointerIdRef.current === e.pointerId) {
      const remaining = Array.from(heldInstPointersRef.current.entries());
      if (remaining.length > 0) {
        const [nextPid, nextEntry] = remaining[remaining.length - 1];
        heldInstPointerIdRef.current = nextPid;
        heldInstRef.current = nextEntry.track;
        heldInstComboUsedRef.current = nextEntry.comboUsed;
        setHeldInst(nextEntry.track);
      } else {
        heldInstPointerIdRef.current = null;
        heldInstRef.current = null;
        setHeldInst(null);
        subStepEditRef.current = null;
        setSubStepEdit(null);
      }
    }
    if (entry && !entry.comboUsed) {
      heldInstComboUsedRef.current = false;
      onSelect();
    }
  };

  const cancelInstHold = (e: ReactPointerEvent<HTMLButtonElement>) => {
    heldInstPointersRef.current.delete(e.pointerId);
    if (heldInstPointerIdRef.current === e.pointerId) {
      const remaining = Array.from(heldInstPointersRef.current.entries());
      if (remaining.length > 0) {
        const [nextPid, nextEntry] = remaining[remaining.length - 1];
        heldInstPointerIdRef.current = nextPid;
        heldInstRef.current = nextEntry.track;
        heldInstComboUsedRef.current = nextEntry.comboUsed;
        setHeldInst(nextEntry.track);
      } else {
        heldInstPointerIdRef.current = null;
        heldInstRef.current = null;
        setHeldInst(null);
        subStepEditRef.current = null;
        setSubStepEdit(null);
      }
    }
  };

  const flashDisplay = (text: string, ms = 900) => {
    setDisplayOverride(text);
    window.setTimeout(() => {
      setDisplayOverride((cur) => (cur === text ? null : cur));
    }, ms);
  };

  const triggerTrackFlash = (track: SelectedTrack) => {
    setFlashingTrack(track);
    window.setTimeout(() => {
      setFlashingTrack((cur) => (cur === track ? null : cur));
    }, 110);
  };

  const drumButtonClass = (track: DrumTrack) => {
    const idx = trackIndex(track);
    const muted = activePattern.kit.voices[idx].muted;
    const isSel = selectedTrack === track;
    const hasSteps = activePattern.drum_steps[idx]
      .slice(0, activePattern.last_step)
      .some((s) => s.active);
    const isHitting =
      !muted &&
      (flashingTrack === track ||
        (telemetry.playing && Boolean(activePattern.drum_steps[idx][telemetry.current_step]?.active)));

    return [
      "t8-rubber-btn",
      muted ? "is-muted" : "",
      !muted && hasSteps && !isSel ? "is-armed" : "",
      !muted && isSel ? "is-lit-orange" : "",
      isHitting ? "is-hitting" : "",
    ]
      .filter(Boolean)
      .join(" ");
  };

  const bassButtonClass = () => {
    const muted = activePattern.bass.muted;
    const hasSteps = activePattern.bass_steps
      .slice(0, activePattern.bass_last_step)
      .some((s) => s.active);
    const isHitting =
      !muted &&
      (pressedMidi !== null ||
        flashingTrack === "BASS" ||
        (telemetry.playing && Boolean(activePattern.bass_steps[telemetry.bass_step]?.active)));

    return [
      "t8-rubber-btn",
      muted ? "is-muted" : "",
      !muted && hasSteps && !isBass ? "is-armed" : "",
      !muted && isBass ? "is-lit-orange" : "",
      isHitting ? "is-hitting" : "",
    ]
      .filter(Boolean)
      .join(" ");
  };

  const triggerKybdNote = (semitone: number, pointerId?: number) => {
    const midi = Math.max(12, Math.min(96, baseMidi + semitone));
    const kybdAccent = accentPaintMode === "bass_accent";
    if (pointerId !== undefined) {
      kybdPointersRef.current.set(pointerId, midi);
      setPressedMidis(Array.from(kybdPointersRef.current.values()));
    } else {
      setPressedMidis([midi]);
    }
    setDisplayOverride(midiToNoteName(midi));
    sendCommand({ type: "trigger_bass_note", note: midi, accent: kybdAccent, slide: kybdSlide });
    if (recMode) {
      userMutatedRef.current = true;
      const bassLen = Math.max(1, activePattern.bass_last_step);
      const targetStep = telemetry.playing ? telemetry.bass_step : kybdEditStep % bassLen;
      const cur = activePattern.bass_steps[targetStep];
      sendCommand({
        type: "set_bass_step",
        step: targetStep,
        value: {
          ...cur,
          active: true,
          tie: false,
          note: midi,
          accent: kybdAccent,
          slide: kybdSlide,
          gate: kybdSlide ? 0.95 : 0.55,
        },
      });
      if (!telemetry.playing) {
        const nextStep = (targetStep + 1) % bassLen;
        setKybdEditStep(nextStep);
        setSelectedStep(nextStep);
      }
    }
  };

  const releaseKybdNote = () => {
    kybdPointersRef.current.clear();
    setPressedMidis([]);
    setDisplayOverride(null);
    sendCommand({ type: "release_bass_note" });
  };

  const releaseKybdPointer = (pointerId: number) => {
    if (!kybdPointersRef.current.has(pointerId)) return;
    kybdPointersRef.current.delete(pointerId);
    const remaining = Array.from(kybdPointersRef.current.values());
    setPressedMidis(remaining);
    if (remaining.length > 0) {
      const lastMidi = remaining[remaining.length - 1];
      setDisplayOverride(midiToNoteName(lastMidi));
      sendCommand({
        type: "trigger_bass_note",
        note: lastMidi,
        accent: accentPaintMode === "bass_accent",
        slide: kybdSlide,
      });
    } else {
      setDisplayOverride(null);
      sendCommand({ type: "release_bass_note" });
    }
  };

  const smartTriggerSlot = (slot: number) => {
    const idx = Math.max(0, Math.min(STARTER_LOOP_PRESETS.length - 1, slot));
    const loaded = Boolean(telemetry.loop_slot_loaded?.[idx]);
    if (!loaded) {
      loadBuiltinLoopSlot(idx, STARTER_LOOP_PRESETS[idx]);
      triggerLoopSlot(idx);
      return;
    }
    const playing = Boolean(telemetry.loop_slot_playing?.[idx]);
    const queued = Boolean(telemetry.loop_slot_queued?.[idx]);
    if (!playing && queued) {
      stopLoopSlot(idx, true);
    } else {
      triggerLoopSlot(idx);
    }
  };

  const livePerformanceActions: LivePerformanceActions = {
    masterDj,
    snapbackArmed: telemetry.snapback_armed,
    controlAll,
    looper,
    loopSlotLoaded: telemetry.loop_slot_loaded ?? [false, false, false, false],
    updateMasterDj: handleMasterDjUpdate,
    setPunchInFx: handlePunchInFx,
    setCrossfader: handleCrossfaderChange,
    updateControlAll,
    armDropSnapback: handleArmDropSnapback,
    cancelDropSnapback,
    updateTransitionLooper,
    toggleTransitionFreeze,
    smartTriggerSlot,
  };

  useLiveShortcuts({
    enabled: djStageOpen && liveKeysEnabled,
    actions: livePerformanceActions,
  });

  const webMidi = useWebMidi({ actions: livePerformanceActions });

  useEffect(() => {
    const liveShortcutsActive = djStageOpen && liveKeysEnabled;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
        return;
      }
      if (deckMode === "KYBD" && !liveShortcutsActive) {
        const k = e.key.toLowerCase();
        if (k === "z") {
          setKybdOctave((o) => Math.max(0, o - 1));
          return;
        }
        if (k === "x") {
          setKybdOctave((o) => Math.min(7, o + 1));
          return;
        }
        if (k in PC_KEY_TO_SEMITONE) {
          triggerKybdNote(PC_KEY_TO_SEMITONE[k], -(1000 + PC_KEY_TO_SEMITONE[k]));
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (deckMode === "KYBD" && !liveShortcutsActive && e.key.toLowerCase() in PC_KEY_TO_SEMITONE) {
        releaseKybdPointer(-(1000 + PC_KEY_TO_SEMITONE[e.key.toLowerCase()]));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

  const handleSelectBass = () => {
    if (heldInstComboUsedRef.current) {
      heldInstComboUsedRef.current = false;
      return;
    }
    if (
      panelEditMode &&
      (panelEditMode.kind === "delay_send" || panelEditMode.kind === "reverb_send")
    ) {
      setPanelEditMode({ kind: panelEditMode.kind, target: "BASS" });
      flashDisplay(formatSend127(getSendValue(panelEditMode.kind, "BASS")));
      setStatusMessage(
        `${panelEditMode.kind === "delay_send" ? "Delay" : "Reverb"} send target: BASS`
      );
      return;
    }
    if (shiftHeld) {
      updateBass({ muted: !activePattern.bass.muted });
      flashDisplay(!activePattern.bass.muted ? "MUTE" : "BASS");
    } else {
      setSelectedTrack("BASS");
      triggerTrackFlash("BASS");
      if (deckMode === "PATTERN") setDeckMode("STEP");
      if (recMode && telemetry.playing && deckMode !== "KYBD") {
        userMutatedRef.current = true;
        const s = telemetry.bass_step;
        const prev = activePattern.bass_steps[s];
        const isAcc = accentPaintMode === "bass_accent";
        const isSld = accentPaintMode === "bass_slide";
        sendCommand({
          type: "set_bass_step",
          step: s,
          value: {
            ...prev,
            active: true,
            tie: false,
            note: 36,
            accent: isAcc ? true : prev.accent,
            slide: isSld ? true : prev.slide,
            gate: isSld ? 0.95 : prev.gate || 0.55,
          },
        });
        sendCommand({
          type: "trigger_bass_note",
          note: 36,
          accent: isAcc,
          slide: isSld,
        });
        window.setTimeout(() => {
          sendCommand({ type: "release_bass_note" });
        }, 120);
      }
    }
  };

  const handleSelectDrum = (track: DrumTrack) => {
    if (heldInstComboUsedRef.current) {
      heldInstComboUsedRef.current = false;
      return;
    }
    if (panelEditMode && (panelEditMode.kind === "delay_send" || panelEditMode.kind === "reverb_send")) {
      setPanelEditMode({ kind: panelEditMode.kind, target: track });
      flashDisplay(formatSend127(getSendValue(panelEditMode.kind, track)));
      setStatusMessage(
        `${panelEditMode.kind === "delay_send" ? "Delay" : "Reverb"} send target: ${track}`
      );
      return;
    }
    if (shiftHeld) {
      const cur = activePattern.kit.voices[trackIndex(track)];
      updateDrumVoice(track, { muted: !cur.muted });
      flashDisplay(!cur.muted ? "MUTE" : track);
      setStatusMessage(`${track} ${!cur.muted ? "muted" : "unmuted"}`);
      return;
    }
    setSelectedTrack(track);
    if (track === "HC" || track === "TOM") setCol4Track(track);
    if (track === "CH" || track === "OH") setCol5Track(track);
    if (deckMode === "KYBD") setDeckMode("STEP");
    triggerTrackFlash(track);
    sendCommand({
      type: "trigger_drum",
      track,
      velocity: 0.94,
      accent: accentPaintMode === "rhythm_accent",
    });

    if (recMode && telemetry.playing) {
      userMutatedRef.current = true;
      const s = telemetry.current_step;
      const prev = activePattern.drum_steps[trackIndex(track)][s];
      sendCommand({
        type: "set_drum_step",
        track,
        step: s,
        value: {
          ...prev,
          active: true,
          velocity: 0.9,
          accent: accentPaintMode === "rhythm_accent" ? true : prev.accent,
        },
      });
    }
  };

  const handleRandomRhythm = () => {
    const next = structuredClone(activePattern);
    const len = next.last_step;
    for (let s = 0; s < len; s++) {
      next.drum_steps[0][s].active = s % 4 === 0 || (s === 14 && Math.random() > 0.55);
      next.drum_steps[0][s].accent = s === 0 || s === 8;
      next.drum_steps[1][s].active = s % 8 === 4 || (s % 4 === 3 && Math.random() > 0.78);
      next.drum_steps[2][s].active = Math.random() > 0.88;
      next.drum_steps[3][s].active = s % 8 === 4 && Math.random() > 0.35;
      next.drum_steps[4][s].active = s % 2 === 0 ? Math.random() > 0.15 : Math.random() > 0.72;
      next.drum_steps[5][s].active = s % 4 === 2 && Math.random() > 0.45;
    }
    replacePattern(bank.active_pattern, next);
    flashDisplay("R.RHY");
    setStatusMessage("Generated random TR rhythm pattern");
  };

  const handleRandomBass = () => {
    const next = structuredClone(activePattern);
    const len = next.bass_last_step;
    for (let s = 0; s < len; s++) {
      const active = Math.random() > 0.32;
      const note = ACID_SCALE[Math.floor(Math.random() * ACID_SCALE.length)];
      const accent = active && Math.random() > 0.62;
      const slide = active && Math.random() > 0.7;
      next.bass_steps[s] = {
        active,
        note,
        accent,
        slide,
        probability: 100,
        gate: slide ? 0.95 : 0.55,
        tie: false,
      };
    }
    replacePattern(bank.active_pattern, next);
    flashDisplay("R.BAS");
    setStatusMessage("Generated random TB-303 acid bassline");
  };

  const handleClearAll = () => {
    const empty = createEmptyPattern(`Pattern ${(bank.active_pattern + 1).toString().padStart(2, "0")}`);
    empty.bpm = activePattern.bpm;
    empty.kit = structuredClone(activePattern.kit);
    empty.bass = structuredClone(activePattern.bass);
    empty.fx = structuredClone(activePattern.fx);
    replacePattern(bank.active_pattern, empty);
    flashDisplay("CL.AL");
    setStatusMessage(`Cleared all tracks in ${patternCode(bank.active_pattern)}`);
  };

  const handleClearInst = () => {
    const next = structuredClone(activePattern);
    if (isBass) {
      next.bass_steps = next.bass_steps.map((s) => ({ ...s, active: false, accent: false, slide: false }));
    } else {
      const idx = trackIndex(selectedTrack);
      next.drum_steps[idx] = next.drum_steps[idx].map((s) => ({ ...s, active: false, accent: false }));
    }
    replacePattern(bank.active_pattern, next);
    flashDisplay("CL.IN");
    setStatusMessage(`Cleared ${selectedTrack} steps`);
  };

  const closeTutorialForBankChange = () => {
    if (tutorial.phase !== "idle") {
      tutorial.dismissQuietly();
    }
    if (howItWorks.active) {
      howItWorks.dismissQuietly();
    }
  };

  const handleRestoreBank = (nextBank: typeof bank) => {
    savedBankRef.current = structuredClone(nextBank);
    applyBank(nextBank, "Backup importado y sincronizado con el motor");
  };

  const handleFactoryResetFromDrawer = () => {
    userMutatedRef.current = false;
    void resetFactory();
  };

  const handleLoadPreset = (preset: T8Preset) => {
    const ws = preset.workspaces ?? { t8: true, dj: "none", studio: "none" };
    const usesT8 = ws.t8 ?? true;
    coordinateWorkspaces({
      t8: usesT8,
      dj: ws.dj ?? "none",
      studio: "none",
      closeUnusedPanels: true,
    });
    if (usesT8) {
      const next = clonePresetPattern(preset);
      replacePattern(bank.active_pattern, next);
      if (next.last_step <= 16) {
        setPage(0);
        setSelectedStep((s) => s % 16);
      }
      flashDisplay(next.bpm.toFixed(1));
      setStatusMessage(
        `Loaded ${preset.name} · ${preset.bpm} BPM into ${patternCode(bank.active_pattern)}`
      );
    } else {
      flashDisplay("CLr");
      setStatusMessage(`Loaded ${preset.name} · T-8 workspace cleared`);
    }
  };

  const handleLoadFullTrackPreset = (loader: FullTrackPresetLoader) => {
    if (loader === "girlboss") {
      void songStudio.loadGirlbossFullTrack();
    } else {
      void songStudio.loadBrejchaFullTrack();
    }
    setSongStudioOpen(true);
    setMenuOpen(false);
  };

  const handleStepKeyDown = (localIdx: number, pointerId?: number, shiftKey = false) => {
    // S3: PATTERN held + STEP combinations
    if (patternHeldRef.current) {
      patternComboUsedRef.current = true;
      if (localIdx >= 0 && localIdx <= 3) {
        const slot = bank.active_pattern % 16;
        const nextIdx = localIdx * 16 + slot;
        setPatternBankIdx(localIdx);
        sendCommand({ type: "select_pattern", index: nextIdx });
        flashDisplay(`bAn.${localIdx + 1}`);
        setStatusMessage(`Bank ${["A", "B", "C", "D"][localIdx]} · ${patternCode(nextIdx)}`);
        return;
      }
      if (localIdx === 9) {
        // STEP 10: Overdrive toggle for selected track or bass
        if (isBass) {
          const nextOn = !activePattern.bass.overdrive_on;
          updateBass({ overdrive_on: nextOn });
          flashDisplay(nextOn ? "Od.On" : "Od.OF");
          setStatusMessage(`BASS Overdrive ${nextOn ? "ON" : "OFF"}`);
        } else {
          const cur = activePattern.kit.voices[trackIndex(selectedTrack)];
          const nextOn = !cur.overdrive_on;
          updateDrumVoice(selectedTrack, { overdrive_on: nextOn });
          flashDisplay(nextOn ? "Od.On" : "Od.OF");
          setStatusMessage(`${selectedTrack} Overdrive ${nextOn ? "ON" : "OFF"}`);
        }
        return;
      }
      if (localIdx === 10) {
        // STEP 11: Bass waveform SAW <-> SQR
        const nextWave = activePattern.bass.waveform === "saw" ? "square" : "saw";
        updateBass({ waveform: nextWave });
        flashDisplay(nextWave === "saw" ? "SAw" : "Sqr");
        setStatusMessage(`Bass waveform: ${nextWave.toUpperCase()}`);
        return;
      }
      if (localIdx === 11) {
        // STEP 12: Direct Sidechain edit
        setPanelEditMode({ kind: "sidechain" });
        flashDisplay("SC");
        setStatusMessage("Sidechain edit: turn TEMPO/VALUE (0=OFF..100), STEP 1 to exit");
        return;
      }
      if (localIdx === 13) {
        // STEP 14: Reload rhythm
        handleReloadScope("rhythm");
        return;
      }
      if (localIdx === 14) {
        // STEP 15: Reload bass
        handleReloadScope("bass");
        return;
      }
      if (localIdx === 15) {
        // STEP 16: Reload full pattern
        handleReloadScope("all");
        return;
      }
      return;
    }

    // S5: Hold Drum Instrument (BD..OH) + STEP 1-16 cycles sub_step
    if (heldInstRef.current !== null && heldInstRef.current !== "BASS") {
      markHeldInstComboUsed();
      userMutatedRef.current = true;
      const track = heldInstRef.current;
      const stepIdx = page * 16 + localIdx;
      const prev = activePattern.drum_steps[trackIndex(track)][stepIdx];
      const nextSub = cycleSubStep(prev.sub_step);
      sendCommand({
        type: "set_drum_step",
        track,
        step: stepIdx,
        value: { ...prev, sub_step: nextSub },
      });
      const nextSubState: SubStepEditState = { track, step: stepIdx, probMode: false };
      subStepEditRef.current = nextSubState;
      setSubStepEdit(nextSubState);
      flashDisplay(formatSubStep(nextSub));
      setStatusMessage(`${track} step ${stepIdx + 1} sub-step: ${formatSubStep(nextSub)}`);
      return;
    }

    // Modal PanelEditMode EXIT (STEP 1) / ENTER (STEP 2) handling
    if (panelEditMode !== null) {
      if (localIdx === 0) {
        setPanelEditMode(null);
        setShiftHeld(false);
        flashDisplay("STEP");
        setStatusMessage("Exited edit mode");
        return;
      }
      if (localIdx === 1 && panelEditMode.kind === "write") {
        handleConfirmWrite(panelEditMode.scope);
        setShiftHeld(false);
        return;
      }
      if (!shiftHeld) {
        return;
      }
    }

    // Authentic T-8 SHIFT + bottom silkscreen functions
    if (shiftHeld) {
      switch (localIdx) {
        case 0: // EXIT
          setPanelEditMode(null);
          setDeckMode("STEP");
          setStepLoop(0);
          setLoopRange(null);
          setHeldLoopStep(null);
          loopAnchorRef.current = null;
          setShiftHeld(false);
          setMenuOpen(false);
          return;
        case 1: // ENTER
          setShiftHeld(false);
          return;
        case 2: { // SHUFFLE modal edit
          setPanelEditMode({ kind: "shuffle" });
          setShiftHeld(false);
          flashDisplay(formatShuffle(activePattern.shuffle));
          setStatusMessage("Shuffle edit: turn TEMPO/VALUE (-50..50), STEP 1 to exit");
          return;
        }
        case 3: { // LAST STEP (independent for Bass when Bass selected!)
          userMutatedRef.current = true;
          const curLen = isBass ? activePattern.bass_last_step : activePattern.last_step;
          const nextLen = curLen === 16 ? 32 : curLen === 32 ? 12 : curLen === 12 ? 8 : 16;
          sendCommand(
            isBass
              ? { type: "set_bass_last_step", last_step: nextLen }
              : { type: "set_last_step", last_step: nextLen }
          );
          flashDisplay(`L.${nextLen}`);
          return;
        }
        case 4: // STEP 1-16
          setPage(0);
          setSelectedStep(selectedStep % 16);
          flashDisplay("1-16");
          return;
        case 5: // STEP 17-32 (auto-extend & copy 1-16 -> 17-32 when page 2 empty)
          handleExtendSecondPage();
          return;
        case 6: // FILL TRG (fires real Fill-In pattern until end of bar!)
          sendCommand({ type: "trigger_fill" });
          flashDisplay("FILL");
          setShiftHeld(false);
          return;
        case 7: // FILL PTN (opens Fill & Chain drawer)
          setDrawerTab("SONG");
          setMenuOpen(true);
          setShiftHeld(false);
          flashDisplay("F.PTN");
          return;
        case 8: // RANDOM RHYTHM
          userMutatedRef.current = true;
          handleRandomRhythm();
          return;
        case 9: // RANDOM BASS
          userMutatedRef.current = true;
          handleRandomBass();
          return;
        case 10: // PTN CLEAR ALL
          userMutatedRef.current = true;
          handleClearAll();
          return;
        case 11: // PTN CLEAR INST
          userMutatedRef.current = true;
          handleClearInst();
          return;
        case 12: // DELAY SEND modal edit
          setPanelEditMode({ kind: "delay_send", target: selectedTrack });
          setShiftHeld(false);
          flashDisplay("d.Snd");
          setStatusMessage(`Delay Send (${selectedTrack}): turn TEMPO/VALUE, press track/ACCENT for target, STEP 1 to exit`);
          return;
        case 13: // REVERB SEND modal edit
          setPanelEditMode({ kind: "reverb_send", target: selectedTrack });
          setShiftHeld(false);
          flashDisplay("r.Snd");
          setStatusMessage(`Reverb Send (${selectedTrack}): turn TEMPO/VALUE, press track/ACCENT for target, STEP 1 to exit`);
          return;
        case 14: // MENU toggle
          setMenuOpen((o) => !o);
          setShiftHeld(false);
          return;
        case 15: // WRITE modal (Ptn / ALL)
          setPanelEditMode({ kind: "write", scope: "Ptn" });
          setShiftHeld(false);
          flashDisplay("Ptn");
          setStatusMessage("WRITE: turn TEMPO/VALUE (Ptn/ALL), STEP 2 (ENTER) to save, STEP 1 (EXIT) to cancel");
          return;
      }
    }

    // STEP LOOP mode: single press = 1-step loop; hold 1st + press 2nd (or Shift+click) = multi-step range
    if (deckMode === "STEPLOOP") {
      const stepIdx = page * 16 + localIdx;
      const anchor =
        loopAnchorRef.current !== null && loopAnchorRef.current !== stepIdx
          ? loopAnchorRef.current
          : shiftKey && loopRange !== null
          ? loopRange.start
          : null;
      if (anchor !== null) {
        const start = Math.min(anchor, stepIdx);
        const end = Math.max(anchor, stepIdx);
        const len = end - start + 1;
        setLoopRange({ start, len });
        setStepLoop(len, start);
        flashDisplay(len === 1 ? `LP.${start + 1}` : `LP.${start + 1}-${end + 1}`);
        setStatusMessage(
          len === 1
            ? `Step Loop: paso ${start + 1}`
            : `Step Loop: pasos ${start + 1}–${end + 1} (${len} pasos)`
        );
        return;
      }
      loopAnchorRef.current = stepIdx;
      setHeldLoopStep(stepIdx);
      setLoopRange({ start: stepIdx, len: 1 });
      setStepLoop(1, stepIdx);
      flashDisplay(`LP.${stepIdx + 1}`);
      setStatusMessage(
        `Step Loop: paso ${stepIdx + 1} (mantén + otro paso o Shift+clic para rango · PATTERN sale)`
      );
      return;
    }

    // PATTERN mode: 16 keys pick pattern 01..16 inside active Bank A–D
    if (deckMode === "PATTERN") {
      const idx = patternBankIdx * 16 + localIdx;
      sendCommand({ type: "select_pattern", index: idx });
      flashDisplay(patternCode(idx));
      setStatusMessage(`Pattern ${patternCode(idx)} · ${bank.patterns[idx]?.name ?? ""}`);
      return;
    }

    // KYBD mode: exact T-8 chromatic acid keys + OCT- / OCT+ / SLIDE (KYBD+SLIDE = Tie)
    if (deckMode === "KYBD") {
      const def = KEY_DEFS[localIdx];
      if (def.semitone !== null) {
        triggerKybdNote(def.semitone, pointerId);
      } else if (localIdx === 13) {
        setKybdOctave((o) => {
          const n = Math.max(0, o - 1);
          flashDisplay(`OC.${n}`);
          return n;
        });
      } else if (localIdx === 14) {
        setKybdOctave((o) => {
          const n = Math.min(7, o + 1);
          flashDisplay(`OC.${n}`);
          return n;
        });
      } else if (localIdx === 15) {
        if (kybdHeldRef.current) {
          kybdComboUsedRef.current = true;
          userMutatedRef.current = true;
          const bassLen = Math.max(1, activePattern.bass_last_step);
          const targetStep =
            telemetry.playing && recMode ? telemetry.bass_step : kybdEditStep % bassLen;
          const cur = activePattern.bass_steps[targetStep];
          const nextTie = !cur.tie;
          sendCommand({
            type: "set_bass_step",
            step: targetStep,
            value: {
              ...cur,
              active: true,
              tie: nextTie,
              slide: false,
              gate: nextTie ? 0.98 : 0.55,
            },
          });
          flashDisplay(nextTie ? "n.tIE" : "n.oFF");
          setStatusMessage(
            `BASS paso ${targetStep + 1}: ${nextTie ? "TIE activado" : "TIE desactivado"}`
          );
          if (!telemetry.playing && recMode && nextTie) {
            const nextStep = (targetStep + 1) % bassLen;
            setKybdEditStep(nextStep);
            setSelectedStep(nextStep);
          }
          return;
        }
        setKybdSlide((s) => {
          flashDisplay(!s ? "SL.ON" : "SL.OF");
          return !s;
        });
      }
      return;
    }

    // STEP mode: begin hold-to-edit OR swipe-to-paint across the 16-step row
    const stepIdx = page * 16 + localIdx;
    setSelectedStep(stepIdx);
    heldStepRef.current = stepIdx;
    heldStepPointerIdRef.current = pointerId ?? null;
    heldStepComboUsedRef.current = false;
    setHeldStep(stepIdx);
    setHeldStepRhythmField("prob");
    setHeldStepBassField("note");

    const currentState = (() => {
      if (accentPaintMode === "rhythm_accent" && !isBass) {
        return Boolean(activePattern.rhythm_accent_steps?.[stepIdx]);
      }
      if (accentPaintMode === "bass_accent" && isBass) {
        return Boolean(activePattern.bass_steps[stepIdx]?.accent);
      }
      if (accentPaintMode === "bass_slide" && isBass) {
        return Boolean(activePattern.bass_steps[stepIdx]?.slide);
      }
      if (isBass) {
        return Boolean(activePattern.bass_steps[stepIdx]?.active);
      }
      return Boolean(activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx]?.active);
    })();

    const targetState = !currentState;
    if (pointerId !== undefined) {
      activeStepPointersRef.current.set(pointerId, {
        stepIdx,
        targetState,
        comboUsed: false,
      });
    }

    stepPaintRef.current = {
      pointerId: pointerId ?? -1,
      startStep: stepIdx,
      lastStep: stepIdx,
      targetState,
      swiping: false,
      painted: new Set<number>(),
    };
  };

  const applyStepPaint = (stepIdx: number, targetActive: boolean) => {
    userMutatedRef.current = true;
    if (accentPaintMode === "rhythm_accent" && !isBass) {
      sendCommand({ type: "set_rhythm_accent_step", step: stepIdx, accent: targetActive });
      flashDisplay("r.ACC");
      return;
    }
    if (accentPaintMode === "bass_accent" && isBass) {
      const prev = activePattern.bass_steps[stepIdx];
      sendCommand({ type: "set_bass_step", step: stepIdx, value: { ...prev, accent: targetActive } });
      flashDisplay("b.ACC");
      return;
    }
    if (accentPaintMode === "bass_slide" && isBass) {
      const prev = activePattern.bass_steps[stepIdx];
      sendCommand({
        type: "set_bass_step",
        step: stepIdx,
        value: { ...prev, slide: targetActive, gate: targetActive ? 0.95 : 0.55 },
      });
      flashDisplay("b.SLd");
      return;
    }

    if (isBass) {
      const prev = activePattern.bass_steps[stepIdx];
      const tutHit =
        targetActive && tutorial.active
          ? tutorial.step?.bassHits?.find((hit) => hit.step === stepIdx)
          : undefined;
      const nextStep = tutHit
        ? bassStepValue(tutHit)
        : { ...prev, active: targetActive, tie: false };
      sendCommand({
        type: "set_bass_step",
        step: stepIdx,
        value: nextStep,
      });
      if (tutHit) {
        flashDisplay(
          tutHit.tie
            ? "n.tIE"
            : `${tutHit.accent ? "A." : "n."}${midiToNoteName(tutHit.note)}`
        );
      }
    } else {
      const prev = activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
      const tutHit =
        targetActive && tutorial.active
          ? tutorial.step?.drumHits?.find(
              (hit) => hit.track === selectedTrack && hit.step === stepIdx
            )
          : undefined;
      sendCommand({
        type: "set_drum_step",
        track: selectedTrack,
        step: stepIdx,
        value: tutHit ? drumStepValue(tutHit) : { ...prev, active: targetActive },
      });
    }
  };
  applyStepPaintRef.current = applyStepPaint;

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!swipeToPaintRef.current) return;
      const drag = stepPaintRef.current;
      if (!drag || (drag.pointerId !== -1 && e.pointerId !== drag.pointerId)) return;
      const el = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>("[data-step-local]");
      if (!el) return;
      const localAttr = Number(el.dataset.stepLocal);
      if (!Number.isInteger(localAttr)) return;
      const hoveredIdx = pageRef.current * 16 + localAttr;

      if (!drag.swiping) {
        if (hoveredIdx === drag.startStep) return;
        drag.swiping = true;
        // Cancel hold-to-edit so releasing after swipe will not re-toggle the start step.
        markHeldStepComboUsed(drag.pointerId !== -1 ? drag.pointerId : undefined);
        heldStepRef.current = null;
        heldStepPointerIdRef.current = null;
        setHeldStep(null);
        applyStepPaintRef.current(drag.startStep, drag.targetState);
        drag.painted.add(drag.startStep);
        drag.lastStep = drag.startStep;
      }

      // Interpolate between lastStep and hoveredIdx so fast swipes never skip steps.
      const dir = hoveredIdx >= drag.lastStep ? 1 : -1;
      for (let s = drag.lastStep + dir; dir > 0 ? s <= hoveredIdx : s >= hoveredIdx; s += dir) {
        if (!drag.painted.has(s)) {
          applyStepPaintRef.current(s, drag.targetState);
          drag.painted.add(s);
        }
      }
      drag.lastStep = hoveredIdx;
    };

    const onPointerEnd = (e: PointerEvent) => {
      const drag = stepPaintRef.current;
      if (!drag || (drag.pointerId !== -1 && e.pointerId !== drag.pointerId)) return;
      stepPaintRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
    };
  }, []);

  const handleStepKeyRelease = (localIdx: number, pointerId?: number) => {
    if (deckMode === "KYBD" && KEY_DEFS[localIdx].semitone !== null) {
      if (pointerId !== undefined) {
        releaseKybdPointer(pointerId);
      } else {
        releaseKybdNote();
      }
      return;
    }
    if (deckMode === "STEPLOOP") {
      const stepIdx = page * 16 + localIdx;
      if (loopAnchorRef.current === stepIdx) {
        loopAnchorRef.current = null;
        setHeldLoopStep(null);
      }
      return;
    }
    if (deckMode === "STEP") {
      const stepIdx = page * 16 + localIdx;
      const paintDrag = stepPaintRef.current;
      const matchesPaintDrag =
        paintDrag !== null &&
        (pointerId === undefined ||
          paintDrag.pointerId === -1 ||
          paintDrag.pointerId === pointerId);
      const wasSwiping = matchesPaintDrag && Boolean(paintDrag?.swiping);
      if (matchesPaintDrag) {
        stepPaintRef.current = null;
      }

      const pointerEntry =
        pointerId !== undefined
          ? activeStepPointersRef.current.get(pointerId)
          : undefined;
      if (pointerId !== undefined) {
        activeStepPointersRef.current.delete(pointerId);
      }

      const wasHeld = heldStepRef.current === stepIdx;
      const comboUsed = pointerEntry?.comboUsed ?? heldStepComboUsedRef.current;
      if (
        pointerId !== undefined
          ? heldStepPointerIdRef.current === pointerId
          : wasHeld
      ) {
        const remaining = Array.from(activeStepPointersRef.current.entries());
        if (remaining.length > 0) {
          const [nextPid, nextEntry] = remaining[remaining.length - 1];
          heldStepPointerIdRef.current = nextPid;
          heldStepRef.current = nextEntry.stepIdx;
          heldStepComboUsedRef.current = nextEntry.comboUsed;
          setHeldStep(nextEntry.stepIdx);
        } else {
          heldStepRef.current = null;
          heldStepPointerIdRef.current = null;
          heldStepComboUsedRef.current = false;
          setHeldStep(null);
        }
      }

      if (pointerEntry) {
        if (wasSwiping || pointerEntry.comboUsed) return;
        applyStepPaint(pointerEntry.stepIdx, pointerEntry.targetState);
        return;
      }
      if (wasSwiping || !wasHeld || comboUsed) return;

      const targetActive = paintDrag ? paintDrag.targetState : (() => {
        if (accentPaintMode === "rhythm_accent" && !isBass) {
          return !Boolean(activePattern.rhythm_accent_steps?.[stepIdx]);
        }
        if (accentPaintMode === "bass_accent" && isBass) {
          return !activePattern.bass_steps[stepIdx].accent;
        }
        if (accentPaintMode === "bass_slide" && isBass) {
          return !activePattern.bass_steps[stepIdx].slide;
        }
        if (isBass) return !activePattern.bass_steps[stepIdx].active;
        return !activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx].active;
      })();

      applyStepPaint(stepIdx, targetActive);
    }
  };

  const handleStepKeyCancel = (localIdx: number, pointerId: number) => {
    if (deckMode === "KYBD" && KEY_DEFS[localIdx].semitone !== null) {
      releaseKybdPointer(pointerId);
      return;
    }
    if (deckMode === "STEP") {
      activeStepPointersRef.current.delete(pointerId);
      if (heldStepPointerIdRef.current === pointerId) {
        const remaining = Array.from(activeStepPointersRef.current.entries());
        if (remaining.length > 0) {
          const [nextPid, nextEntry] = remaining[remaining.length - 1];
          heldStepPointerIdRef.current = nextPid;
          heldStepRef.current = nextEntry.stepIdx;
          heldStepComboUsedRef.current = nextEntry.comboUsed;
          setHeldStep(nextEntry.stepIdx);
        } else {
          heldStepRef.current = null;
          heldStepPointerIdRef.current = null;
          heldStepComboUsedRef.current = false;
          setHeldStep(null);
        }
      }
      if (stepPaintRef.current?.pointerId === pointerId) {
        stepPaintRef.current = null;
      }
    }
  };

  const bassTransposeHeld = (kybdHeld && isBass) || (kybdHeld && heldInst === "BASS");
  const isKybdStepEdit = !telemetry.playing && deckMode === "KYBD" && recMode;

  // Compute live TEMPO/VALUE knob routing (hold combos -> panelEditMode -> SHIFT -> PATTERN -> BPM)
  const tempoKnobConfig = (() => {
    if (patternHeld) {
      return {
        min: 0,
        max: 100,
        defaultValue: 100,
        value: activePattern.fx.master_probability,
        formatValue: formatProbability,
        onChange: (v: number) => {
          patternComboUsedRef.current = true;
          userMutatedRef.current = true;
          sendCommand({ type: "set_master_probability", probability: Math.round(v) });
        },
      };
    }

    if (heldStep !== null) {
      if (isBass) {
        const step = activePattern.bass_steps[heldStep];
        if (heldStepBassField === "note") {
          return {
            min: 0,
            max: 86,
            defaultValue: 25,
            value: bassStepNoteToEncoder(step),
            formatValue: formatBassStepNoteEncoder,
            onChange: (v: number) => {
              markHeldStepComboUsed();
              userMutatedRef.current = true;
              sendCommand({
                type: "set_bass_step",
                step: heldStep,
                value: encoderToBassStep(step, v),
              });
            },
          };
        }
        if (heldStepBassField === "accent") {
          return {
            min: 0,
            max: 1,
            defaultValue: 0,
            value: step.accent ? 1 : 0,
            formatValue: (v: number) => (v >= 0.5 ? "A.On" : "A.OF"),
            onChange: (v: number) => {
              markHeldStepComboUsed();
              userMutatedRef.current = true;
              sendCommand({
                type: "set_bass_step",
                step: heldStep,
                value: { ...step, accent: v >= 0.5 },
              });
            },
          };
        }
        return {
          min: 0,
          max: 1,
          defaultValue: 0,
          value: step.slide ? 1 : 0,
          formatValue: (v: number) => (v >= 0.5 ? "S.On" : "S.OF"),
          onChange: (v: number) => {
            markHeldStepComboUsed();
            userMutatedRef.current = true;
            sendCommand({
              type: "set_bass_step",
              step: heldStep,
              value: { ...step, slide: v >= 0.5, gate: v >= 0.5 ? 0.95 : 0.55 },
            });
          },
        };
      }

      const step = activePattern.drum_steps[trackIndex(selectedTrack)][heldStep];
      if (heldStepRhythmField === "prob") {
        return {
          min: 0,
          max: 100,
          defaultValue: 100,
          value: step.probability,
          formatValue: formatProbability,
          onChange: (v: number) => {
            markHeldStepComboUsed();
            userMutatedRef.current = true;
            sendCommand({
              type: "set_drum_step",
              track: selectedTrack,
              step: heldStep,
              value: { ...step, probability: Math.round(v) },
            });
          },
        };
      }
      return {
        min: 0,
        max: 10,
        defaultValue: 8,
        value: Math.round(step.velocity * 10),
        formatValue: formatVelocity,
        onChange: (v: number) => {
          markHeldStepComboUsed();
          userMutatedRef.current = true;
          sendCommand({
            type: "set_drum_step",
            track: selectedTrack,
            step: heldStep,
            value: { ...step, velocity: Math.round(Math.max(0, Math.min(10, v))) / 10 },
          });
        },
      };
    }

    if (bassTransposeHeld) {
      return {
        min: -12,
        max: 12,
        defaultValue: 0,
        value: activePattern.bass_transpose,
        formatValue: formatTranspose,
        onChange: (v: number) => {
          kybdComboUsedRef.current = true;
          if (heldInstRef.current === "BASS") markHeldInstComboUsed();
          userMutatedRef.current = true;
          const semi = Math.round(Math.max(-12, Math.min(12, v)));
          sendCommand({ type: "set_bass_transpose", semitones: semi });
        },
      };
    }

    if (heldInst !== null && subStepEdit?.probMode) {
      const step = activePattern.drum_steps[trackIndex(subStepEdit.track)][subStepEdit.step];
      return {
        min: 0,
        max: 100,
        defaultValue: 100,
        value: step.sub_step_probability,
        formatValue: formatProbability,
        onChange: (v: number) => {
          markHeldInstComboUsed();
          userMutatedRef.current = true;
          sendCommand({
            type: "set_drum_step",
            track: subStepEdit.track,
            step: subStepEdit.step,
            value: { ...step, sub_step_probability: Math.round(v) },
          });
        },
      };
    }

    if (heldInst !== null) {
      return {
        min: -16,
        max: 16,
        defaultValue: 0,
        value: shiftDetent,
        formatValue: (v: number) => {
          const delta = Math.round(v) - shiftDetentRef.current;
          if (delta > 0) return "SH.+1";
          if (delta < 0) return "SH.-1";
          return shiftLastLabelRef.current;
        },
        onChange: (v: number) => {
          const rounded = Math.round(v);
          const delta = rounded - shiftDetentRef.current;
          if (delta === 0) return;
          markHeldInstComboUsed();
          userMutatedRef.current = true;
          shiftDetentRef.current = rounded;
          setShiftDetent(rounded);
          const label = delta > 0 ? "SH.+1" : "SH.-1";
          shiftLastLabelRef.current = label;
          sendCommand({
            type: "shift_track_steps",
            track: heldInst === "BASS" ? null : heldInst,
            steps: delta,
          });
          flashDisplay(label);
        },
      };
    }

    if (accentHeld) {
      if (isBass) {
        return {
          min: 0,
          max: 255,
          defaultValue: Math.round(0.65 * 255),
          value: Math.round(activePattern.bass.accent_amount * 255),
          formatValue: formatAccentAmount,
          onChange: (v: number) => {
            accentComboUsedRef.current = true;
            updateBass({ accent_amount: Math.max(0, Math.min(255, Math.round(v))) / 255 });
          },
        };
      }
      return {
        min: 0,
        max: 255,
        defaultValue: 180,
        value: activePattern.kit.rhythm_accent,
        formatValue: formatAccentAmount,
        onChange: (v: number) => {
          accentComboUsedRef.current = true;
          userMutatedRef.current = true;
          sendCommand({
            type: "set_kit_params",
            params: { ...activePattern.kit, rhythm_accent: Math.max(0, Math.min(255, Math.round(v))) },
          });
        },
      };
    }

    if (panelEditMode !== null) {
      if (panelEditMode.kind === "shuffle") {
        return {
          min: -0.5,
          max: 0.5,
          defaultValue: 0,
          value: activePattern.shuffle,
          formatValue: formatShuffle,
          onChange: (v: number) => {
            userMutatedRef.current = true;
            sendCommand({ type: "set_shuffle", shuffle: Math.round(v * 100) / 100 });
          },
        };
      }
      if (panelEditMode.kind === "sidechain") {
        return {
          min: 0,
          max: 1,
          defaultValue: 0.42,
          value: activePattern.fx.sidechain_depth,
          formatValue: formatSidechain,
          onChange: (v: number) => {
            updateFx({ sidechain_depth: Math.round(v * 100) / 100 });
          },
        };
      }
      if (panelEditMode.kind === "delay_send" || panelEditMode.kind === "reverb_send") {
        return {
          min: 0,
          max: 1,
          defaultValue: 0.2,
          value: getSendValue(panelEditMode.kind, panelEditMode.target),
          formatValue: formatSend127,
          onChange: (v: number) => setSendValue(panelEditMode.kind, panelEditMode.target, v),
        };
      }
      return {
        min: 0,
        max: 1,
        defaultValue: 0,
        value: panelEditMode.scope === "ALL" ? 1 : 0,
        formatValue: (v: number) => (v >= 0.5 ? "ALL" : "Ptn"),
        onChange: (v: number) => {
          setPanelEditMode({ kind: "write", scope: v >= 0.5 ? "ALL" : "Ptn" });
        },
      };
    }

    if (shiftHeld) {
      return {
        min: 40,
        max: 300,
        defaultValue: 124,
        value: activePattern.bpm,
        formatValue: (v: number) => quantizeBpm(v).toFixed(1),
        onChange: (v: number) => {
          userMutatedRef.current = true;
          sendCommand({ type: "set_bpm", bpm: quantizeBpm(v) });
        },
      };
    }

    if (isKybdStepEdit) {
      const maxStep = Math.max(1, activePattern.bass_last_step);
      return {
        min: 1,
        max: maxStep,
        defaultValue: 1,
        value: Math.min(maxStep, kybdEditStep + 1),
        formatValue: (v: number) => {
          const s = Math.round(Math.max(1, Math.min(maxStep, v)));
          return `St.${s < 10 ? " " : ""}${s}`;
        },
        onChange: (v: number) => {
          const s = Math.round(Math.max(1, Math.min(maxStep, v))) - 1;
          setKybdEditStep(s);
          setSelectedStep(s);
        },
      };
    }

    if (deckMode === "PATTERN") {
      return {
        min: 0,
        max: 100,
        defaultValue: 100,
        value: activePattern.fx.master_probability,
        formatValue: formatProbability,
        onChange: (v: number) => {
          userMutatedRef.current = true;
          sendCommand({ type: "set_master_probability", probability: Math.round(v) });
        },
      };
    }

    return {
      min: 40,
      max: 300,
      defaultValue: 124,
      value: activePattern.bpm,
      formatValue: (v: number) => Math.round(Math.max(40, Math.min(300, v))).toFixed(1),
      onChange: (v: number) => {
        userMutatedRef.current = true;
        sendCommand({ type: "set_bpm", bpm: Math.round(Math.max(40, Math.min(300, v))) });
      },
    };
  })();

  const liveHoldOrEditDisplay = (() => {
    if (heldStep !== null) {
      if (isBass) {
        return formatBassStepEdit(activePattern.bass_steps[heldStep], heldStepBassField);
      }
      const st = activePattern.drum_steps[trackIndex(selectedTrack)][heldStep];
      return heldStepRhythmField === "prob"
        ? formatProbability(st.probability)
        : formatVelocity(Math.round(st.velocity * 10));
    }
    if (bassTransposeHeld) {
      return formatTranspose(activePattern.bass_transpose);
    }
    if (heldInst !== null && subStepEdit?.probMode) {
      const st = activePattern.drum_steps[trackIndex(subStepEdit.track)][subStepEdit.step];
      return formatProbability(st.sub_step_probability);
    }
    if (accentHeld) {
      return isBass ? "b.ACC" : "r.ACC";
    }
    if (panelEditMode !== null) {
      if (panelEditMode.kind === "shuffle") return formatShuffle(activePattern.shuffle);
      if (panelEditMode.kind === "sidechain") return formatSidechain(activePattern.fx.sidechain_depth);
      if (panelEditMode.kind === "delay_send" || panelEditMode.kind === "reverb_send") {
        return formatSend127(getSendValue(panelEditMode.kind, panelEditMode.target));
      }
      return panelEditMode.scope;
    }
    return null;
  })();

  const displayText =
    displayOverride ??
    liveHoldOrEditDisplay ??
    (telemetry.fill_active
      ? "FILL"
      : isKybdStepEdit
      ? `St.${kybdEditStep + 1 < 10 ? " " : ""}${kybdEditStep + 1}`
      : deckMode === "STEPLOOP"
      ? loopRange
        ? loopRange.len === 1
          ? `LP.${loopRange.start + 1}`
          : `LP.${loopRange.start + 1}-${loopRange.start + loopRange.len}`
        : "LOOP"
      : deckMode === "PATTERN"
      ? patternCode(bank.active_pattern)
      : activePattern.bpm.toFixed(1));

  return (
    <div
      className={`t8-desk ${compactLandscape ? "is-compact-landscape" : ""} ${portraitLock ? "is-portrait-lock" : ""} ${djStageOpen ? "is-dj-open" : ""}`}
      data-engine-bpm={telemetry.bpm.toFixed(1)}
      data-engine-pattern={String(telemetry.active_pattern)}
      data-engine-playing={telemetry.playing ? "1" : "0"}
      data-pattern-name={activePattern.name}
      data-pattern-bpm={activePattern.bpm.toFixed(1)}
      data-bd-step0={activePattern.drum_steps[0][0]?.active ? "1" : "0"}
    >
      <div className="t8-studio-vignette" aria-hidden="true" />
      <div className="t8-studio-grain" aria-hidden="true" />
      {portraitLock && (
        <div className="t8-rotate-overlay" role="dialog" aria-label="Rotate to landscape">
          <div className="t8-rotate-card">
            <div className="t8-rotate-phone" aria-hidden="true">
              <span />
            </div>
            <h1>Rotate to landscape</h1>
            <p>Syntec T-8 is a hardware panel. Turn your phone sideways to play the full mixer, knobs, and 16 step keys.</p>
          </div>
        </div>
      )}
      {/* SUBTLE DESK UTILITY BAR */}
      <div
        className={`t8-top-status ${tutorial.hudVisible || tutorial.phase === "exit" ? "is-tutorial-hud" : ""} ${howItWorks.active ? "is-howitworks-hud" : ""} ${liveHelper.active ? "is-live-hud" : ""}`}
      >
        <div className="t8-top-status-left">
          {tutorial.hudVisible ? (
            <TutorialHud
              tutorial={tutorial}
              compact={compactLandscape}
              onExplorePresets={() => {
                tutorial.keepWork();
                setDrawerTab("PRESETS");
                setMenuOpen(true);
              }}
              onUpgradeDifficulty={tutorial.upgradeDifficulty}
            />
          ) : howItWorks.active ? (
            <HowItWorksHud controller={howItWorks} compact={compactLandscape} />
          ) : liveHelper.active ? (
            <LiveHelperHud
              helper={liveHelper}
              settings={settings}
              compact={compactLandscape}
              playing={telemetry.playing}
              bpm={activePattern.bpm}
              currentStep={telemetry.current_step}
              lastStep={activePattern.last_step}
            />
          ) : (
            <>
              <span
                className={`t8-status-chip ${/error|warn|fail/i.test(statusMessage) ? "is-alert" : ""}`}
                title={`${statusMessage} · ${patternCode(bank.active_pattern)} (${activePattern.name}) · RHY ${activePattern.last_step}S / BAS ${activePattern.bass_last_step}S${isTauri ? ` · ${Math.round(sampleRate)} Hz` : ""}`}
              >
                <span className="t8-status-dot" aria-hidden="true" />
                {/error|warn|fail/i.test(statusMessage)
                  ? statusMessage
                  : `${patternCode(bank.active_pattern)} · ${activePattern.name}`}
              </span>
              {songStudio.songMode &&
                (songStudio.arrangement.t8_muted ||
                  songStudio.arrangement.tracks.some(
                    (t) => t.solo && !songStudio.arrangement.t8_solo
                  )) && (
                  <button
                    className="t8-desk-pill"
                    onClick={() => {
                      songStudio.setT8Muted(false);
                      songStudio.arrangement.tracks.forEach((t, idx) => {
                        if (t.solo) songStudio.updateTrackParams(idx, { solo: false });
                      });
                    }}
                    title="T-8 está silenciado por Song Studio (Mute o Solo en una capa). Clic para reactivar el sonido del T-8."
                    style={{
                      background: "rgba(245, 158, 11, 0.22)",
                      borderColor: "rgba(245, 158, 11, 0.75)",
                      color: "#fbbf24",
                      fontWeight: 700,
                    }}
                  >
                    T-8 MUTE (STUDIO)
                  </button>
                )}
              {isTauri && (
                <select
                  className="t8-desk-select"
                  value={activeAudioDevice}
                  onChange={(e) => {
                    void selectAudioDevice(e.target.value);
                  }}
                  title={
                    activeAudioDevice
                      ? `Salida de audio: ${activeAudioDevice}`
                      : "Seleccionar salida de audio"
                  }
                  style={{ maxWidth: 185 }}
                >
                  {activeAudioDevice && !audioDevices.includes(activeAudioDevice) && (
                    <option value={activeAudioDevice}>🔊 {activeAudioDevice}</option>
                  )}
                  {audioDevices.map((dev) => (
                    <option key={dev} value={dev}>
                      🔊 {dev}
                    </option>
                  ))}
                </select>
              )}
              {isTauri && (() => {
                const peakLevel = Math.min(1, (telemetry.peak_left + telemetry.peak_right) * 0.5);
                const pct = Math.round(peakLevel * 100);
                return (
                  <span
                    className="t8-desk-pill"
                    title={`Nivel de salida: L ${Math.round(telemetry.peak_left * 100)}% / R ${Math.round(telemetry.peak_right * 100)}%`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      cursor: "default",
                      padding: "3px 7px",
                    }}
                  >
                    <span
                      style={{
                        width: 30,
                        height: 6,
                        borderRadius: 3,
                        background: "rgba(255,255,255,0.12)",
                        overflow: "hidden",
                        display: "inline-block",
                      }}
                    >
                      <span
                        style={{
                          display: "block",
                          height: "100%",
                          width: `${pct}%`,
                          background:
                            peakLevel > 0.85
                              ? "#ef4444"
                              : peakLevel > 0.02
                                ? "#22c55e"
                                : "transparent",
                          transition: "width 60ms linear",
                        }}
                      />
                    </span>
                    <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 10, opacity: 0.78 }}>
                      {pct}%
                    </span>
                  </span>
                );
              })()}
            </>
          )}
        </div>
        <div className="t8-top-status-right">
          <button
            className={`t8-desk-pill t8-studio-entry ${songStudioOpen ? "is-active" : ""} ${
              songStudio.songMode ? "is-song-on" : ""
            } ${tutorial.isTarget({ ui: "open_studio" }) ? "is-tutorial-target" : ""}`}
            aria-expanded={songStudioOpen}
            onClick={() => setSongStudioOpen((open) => !open)}
            title="Abrir Song Studio (Playlist multi-capa, variaciones de patrón, drops y exportación WAV)"
            {...tutAttr(
              tutorial.isTarget({ ui: "open_studio" }),
              tutorial.isArrowTarget({ ui: "open_studio" })
            )}
          >
            <Layers size={11} /> STUDIO
            {songStudio.songMode && <span className="t8-studio-dot" aria-label="Modo SONG activo" />}
          </button>
          <button
            className={`t8-desk-pill lj-entry-btn ${liveJamOpen ? "is-active" : ""}`}
            aria-expanded={liveJamOpen}
            onClick={() => setLiveJamOpen((open) => !open)}
            title="Toggle SYNTEC T-8+ Live Jam Panel (BD Machines & P-Locks, 8-Pad Punch-In FX + XY Pad + FX Seq, Chord & Lead Synths)"
          >
            ★ LIVE JAM
          </button>
          <button
            className={`t8-desk-pill t8-dj-entry ${djStageOpen ? "is-active" : ""} ${
              tutorial.isTarget({ ui: "open_dj" }) ? "is-tutorial-target" : ""
            } ${liveHelper.isHighlightedDjTarget("open_dj_pro") ? "is-live-target" : ""}`}
            aria-expanded={djStageOpen}
            onClick={() => setDjStageOpen((open) => !open)}
            title="Toggle Master DJ Stage (Isolator, Bipolar Filter, Punch-in & Release FX)"
            {...tutAttr(
              tutorial.isTarget({ ui: "open_dj" }),
              tutorial.isArrowTarget({ ui: "open_dj" })
            )}
            {...(liveHelper.isHighlightedDjTarget("open_dj_pro")
              ? { "data-live-active": "true" }
              : {})}
          >
            <Disc3 size={11} /> LIVE DJ
          </button>
          <button
            className={`t8-desk-pill t8-live-entry ${liveHelper.active ? "is-active" : ""}`}
            onClick={() => {
              if (howItWorks.active) howItWorks.exit();
              if (tutorial.phase !== "idle") tutorial.keepWork();
              liveHelper.toggle();
            }}
            title="Activar/desactivar copiloto de sesión en vivo: sugiere variaciones, breakdowns y drops adaptados a tu mezcla"
          >
            <Sparkles size={11} /> LIVE HELPER
          </button>
          <button
            className={`t8-desk-pill t8-hiw-entry ${howItWorks.active ? "is-active" : ""}`}
            data-howitworks-toggle="true"
            onClick={() => {
              if (liveHelper.active) liveHelper.exit();
              howItWorks.toggle();
            }}
            title="Haz clic en cualquier botón o perilla para ver qué hace con un ejemplo Antes / Después"
          >
            <HelpCircle size={11} /> ¿CÓMO FUNCIONA?
          </button>
          <button
            className={`t8-desk-pill t8-tutorial-entry ${tutorial.phase !== "idle" ? "is-active" : ""}`}
            onClick={() => {
              if (howItWorks.active) {
                howItWorks.exit();
              }
              if (liveHelper.active) {
                liveHelper.exit();
              }
              if (
                tutorial.phase === "running" ||
                tutorial.phase === "hold" ||
                tutorial.phase === "confirm" ||
                tutorial.phase === "complete"
              ) {
                tutorial.requestExit();
                return;
              }
              tutorial.openSelector();
            }}
            title="Abrir el tutorial interactivo"
          >
            TUTORIAL
          </button>
          <button
            className={`t8-desk-pill t8-view-toggle ${view3D ? "is-active" : ""}`}
            onClick={toggleView3D}
            title="Alternar entre perspectiva 3D diagonal y vista superior plana"
          >
            {view3D ? "3D VIEW" : "TOP VIEW"}
          </button>
          <button
            className={`t8-desk-pill ${menuOpen && drawerTab !== "CONFIG" ? "is-active" : ""}`}
            onClick={() => {
              if (menuOpen && drawerTab !== "CONFIG") {
                setMenuOpen(false);
              } else {
                if (drawerTab === "CONFIG") setDrawerTab("MIXER");
                setMenuOpen(true);
              }
            }}
          >
            <SlidersHorizontal size={11} /> MIXER / MENU
          </button>
          <button
            className={`t8-desk-pill ${menuOpen && drawerTab === "CONFIG" ? "is-active" : ""}`}
            onClick={() => {
              if (menuOpen && drawerTab === "CONFIG") {
                setMenuOpen(false);
              } else {
                setDrawerTab("CONFIG");
                setMenuOpen(true);
              }
            }}
            title="Configuración (barra de perillas, Live Helper, vista e interacción)"
          >
            <Settings size={11} /> CONFIG
          </button>
          <span className="t8-export-cluster">
            {!songStudioOpen && (
              <>
                <select
                  className="t8-desk-select"
                  value={exportBars}
                  onChange={(e) => setExportBars(Number(e.target.value))}
                  title="Compases a exportar a WAV"
                >
                  {[1, 2, 4, 8].map((b) => (
                    <option key={b} value={b}>
                      {b}B
                    </option>
                  ))}
                </select>
                <button className="t8-desk-pill" onClick={() => exportWav(exportBars)}>
                  <Download size={11} /> WAV
                </button>
              </>
            )}
            <button className="t8-desk-pill" onClick={handleSaveBank} title="Guardar banco de 64 patrones">
              <Save size={11} /> WRITE
            </button>
            <button
              className="t8-desk-pill"
              onClick={() => {
                if (howItWorks.active) howItWorks.dismissQuietly();
                userMutatedRef.current = false;
                void resetFactory();
              }}
              title="Restaurar presets de fábrica"
            >
              <RotateCcw size={11} />
            </button>
          </span>
        </div>
      </div>

      {songStudioOpen && (
        <SongStudioPanel
          studio={songStudio}
          bank={bank}
          telemetry={telemetry}
          sampleRate={sampleRate}
          linkTransport={linkTransport}
          onToggleLinkTransport={() => setLinkTransport((v) => !v)}
          onStudioPlayToggle={handleStudioPlayToggle}
          onSetPlaying={(playing) => sendCommand({ type: "set_playing", playing })}
          onAcquireMicAudioContext={acquireMicAudioContext}
          onReleaseMicAudioContext={releaseMicAudioContext}
          isTutorialTarget={(ui) => tutorial.isTarget({ ui })}
          isTutorialArrowTarget={(ui) => tutorial.isArrowTarget({ ui })}
          onExportedWav={() => setSongWavExported(true)}
          onClose={() => setSongStudioOpen(false)}
        />
      )}

      {liveJamOpen && (
        <LiveJamPanel
          pattern={activePattern}
          telemetry={telemetry}
          masterDj={masterDj}
          sendCommand={sendCommand}
          onClose={() => setLiveJamOpen(false)}
        />
      )}

      {djStageOpen && (
        <MasterDjStagePanel
          masterDj={masterDj}
          telemetry={telemetry}
          sceneA={sceneA}
          sceneB={sceneB}
          crossfader={crossfader}
          controlAll={controlAll}
          looper={looper}
          scaleLock={scaleLock}
          loopSlots={loopSlots}
          loopSlotLabels={loopSlotLabels}
          loopSlotWaveforms={loopSlotWaveforms}
          sampleRate={sampleRate}
          onUpdateMasterDj={handleMasterDjUpdate}
          onSetPunchInFx={handlePunchInFx}
          onTriggerReleaseFx={handleTriggerReleaseFx}
          onReset={handleResetMasterDj}
          onSetSceneA={setSceneA}
          onSetSceneB={setSceneB}
          onSetCrossfader={handleCrossfaderChange}
          onUpdateControlAll={updateControlAll}
          onArmDropSnapback={handleArmDropSnapback}
          onCancelDropSnapback={cancelDropSnapback}
          onUpdateTransitionLooper={updateTransitionLooper}
          onToggleTransitionFreeze={toggleTransitionFreeze}
          onUpdateScaleLock={updateScaleLock}
          onLoadBuiltinLoopSlot={loadBuiltinLoopSlot}
          onLoadLoopSlotFile={loadLoopSlotFile}
          onLoadLoopSlotSamples={loadLoopSlotSamples}
          onUpdateLoopSlotParams={updateLoopSlotParams}
          onTriggerLoopSlot={triggerLoopSlot}
          onStopLoopSlot={stopLoopSlot}
          onClearLoopSlot={clearLoopSlot}
          onTriggerSlotPitchNote={triggerSlotPitchNote}
          onReleaseSlotPitchNote={releaseSlotPitchNote}
          onArmSlotResample={armSlotResample}
          onCancelSlotResample={cancelSlotResample}
          onAcquireMicAudioContext={acquireMicAudioContext}
          onReleaseMicAudioContext={releaseMicAudioContext}
          onSmartTriggerSlot={smartTriggerSlot}
          liveKeysEnabled={liveKeysEnabled}
          onToggleLiveKeys={() => setLiveKeysEnabled((on) => !on)}
          midi={webMidi}
          isTutorialTarget={(ui) => tutorial.isTarget({ ui })}
          isTutorialArrowTarget={(ui) => tutorial.isArrowTarget({ ui })}
          requestedStageMode={djModeRequest}
          onStageModeChange={setDjStageMode}
          isLiveTarget={liveHelper.isHighlightedDjTarget}
          liveHighlightedTarget={liveHelper.highlightedDjTarget}
          onClose={() => setDjStageOpen(false)}
        />
      )}

      {/* ================================================================
          3D STUDIO STAGE — PHOTOREALISTIC ROLAND AIRA COMPACT T-8
          ================================================================ */}
      <div className="t8-stage-slot">
      <div className={`t8-stage ${view3D ? "is-3d" : "is-flat"} ${viewTilting ? "is-tilting" : ""}`}>
        <div
          className="t8-rig"
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget && e.propertyName === "transform") {
              setViewTilting(false);
            }
          }}
        >
          <div className="t8-desk-shadow" aria-hidden="true" />
          <main
            className="t8-hardware"
            {...(tutorial.active ? { "data-tutorial-focus": "true" } : {})}
            {...(howItWorks.active ? { "data-howitworks-active": "true" } : {})}
            onPointerDownCapture={howItWorks.active ? handleHowItWorksInspectCapture : undefined}
            onClickCapture={howItWorks.active ? handleHowItWorksInspectCapture : undefined}
            onContextMenuCapture={howItWorks.active ? handleHowItWorksBlockCapture : undefined}
            onWheelCapture={howItWorks.active ? handleHowItWorksBlockCapture : undefined}
          >
            <span className="t8-chassis-grain" aria-hidden="true" />
            {/* TOP HEADER BEZEL */}
            <header className="t8-bezel-header">
              <div className="t8-brand-mark">
                <div className="t8-roland-row">
                  <span className="t8-roland-glyph">S</span>
                  <span className="t8-roland-word">Syntec</span>
                </div>
                <span className="t8-model-name">T-8</span>
              </div>

              <div className="t8-charge-indicator" title="Motor DSP activo">
                <span className="t8-charge-led" />
                <span className="t8-charge-label">CHARGE</span>
              </div>

              <div className="t8-jacks-bank" aria-hidden="true">
                <div className="t8-jack-pair">
                  <div className="t8-jack-sockets">
                    <div className="t8-trs-jack"><div className="t8-trs-hole" /></div>
                    <div className="t8-trs-jack"><div className="t8-trs-hole" /></div>
                  </div>
                  <span className="t8-jack-caption">IN — SYNC — OUT</span>
                </div>

                <div className="t8-jack-pair">
                  <div className="t8-jack-sockets">
                    <div
                      className="t8-trs-jack"
                      style={{ cursor: "pointer", pointerEvents: "auto" }}
                      onClick={() => {
                        setDrawerTab("SONG");
                        setMenuOpen(true);
                      }}
                      title="Abrir MIX IN para cargar audio externo"
                    >
                      <div className="t8-trs-hole" />
                    </div>
                    <div className="t8-trs-jack"><div className="t8-trs-hole" /></div>
                  </div>
                  <span className="t8-jack-caption">
                    IN — MIX — OUT <span className="t8-headphone-icon">🎧</span>
                  </span>
                </div>
              </div>

              <div className="t8-volume-slot" {...hwAttr("volume")}>
                <Knob
                  label="VOLUME"
                  variant="mini"
                  value={activePattern.fx.master_volume}
                  defaultValue={0.85}
                  onChange={(v) => updateFx({ master_volume: v })}
                  onPreview={setDisplayOverride}
                />
              </div>
            </header>

            {/* RECESSED JET-BLACK INNER FACEPLATE */}
            <div className="t8-faceplate">
              <span className="t8-face-grain" aria-hidden="true" />
              <div className="t8-columns-grid">
                {/* COL 1: DISPLAY + TEMPO + TRANSPORT */}
                <div className="t8-col t8-col-transport">
                  <Display7Seg value={displayText} />

                  <div className="t8-hw-slot" {...hwAttr("tempo")}>
                    <Knob
                      label="TEMPO / VALUE"
                      variant="encoder"
                      min={tempoKnobConfig.min}
                      max={tempoKnobConfig.max}
                      defaultValue={tempoKnobConfig.defaultValue}
                      value={tempoKnobConfig.value}
                      formatValue={tempoKnobConfig.formatValue}
                      onChange={tempoKnobConfig.onChange}
                      onPreview={setDisplayOverride}
                    />
                  </div>

                  <div className="t8-transport-2x2">
                    <div className="t8-btn-cell">
                      <button
                        className={`t8-rubber-btn ${shiftHeld ? "is-lit-orange" : ""}`}
                        {...createMultiTouchTapProps(() => setShiftHeld((s) => !s))}
                        title="SHIFT: funciones secundarias, FILL, RANDOM, CLEAR, MUTE"
                        {...tutAttr(liveHelper.isHighlightedShift)}
                        {...hwAttr("shift")}
                      >
                        <span className="t8-btn-led" />
                        SHIFT
                      </button>
                    </div>

                    <div className="t8-btn-cell" {...hwAttr("pattern")}>
                      <button
                        className={`t8-rubber-btn ${
                          deckMode === "PATTERN" || deckMode === "STEPLOOP" || stepLoopLen > 0
                            ? "is-lit-orange"
                            : ""
                        }`}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          patternHeldRef.current = true;
                          patternPointerIdRef.current = e.pointerId;
                          patternComboUsedRef.current = false;
                          setPatternHeld(true);
                        }}
                        onClick={() => {
                          if (patternComboUsedRef.current) {
                            patternComboUsedRef.current = false;
                            return;
                          }
                          if (deckMode === "STEPLOOP") {
                            setDeckMode("STEP");
                            setStepLoop(0);
                            setLoopRange(null);
                            setHeldLoopStep(null);
                            loopAnchorRef.current = null;
                            setShiftHeld(false);
                            flashDisplay("STEP");
                            setStatusMessage("Step Loop desactivado · Modo TR-REC");
                            return;
                          }
                          if (shiftHeld) {
                            setDeckMode("STEPLOOP");
                            setStepLoop(0);
                            setLoopRange(null);
                            setHeldLoopStep(null);
                            loopAnchorRef.current = null;
                            setShiftHeld(false);
                            flashDisplay("LOOP");
                            setStatusMessage(
                              "STEP LOOP activo: pulsa un paso (1 paso) o mantén + 2º paso / Shift+clic para rango · PATTERN sale"
                            );
                          } else {
                            setDeckMode((m) => (m === "PATTERN" ? "STEP" : "PATTERN"));
                          }
                        }}
                        title="PATTERN (mantén + STEP 1-4/10/11/12/14-16 o TEMPO/VALUE; con SHIFT activa STEP LOOP)"
                      >
                        <span className="t8-btn-led" />
                        PATTERN
                      </button>
                      <span className="t8-sub-caption">STEP LOOP</span>
                    </div>

                    <div className="t8-btn-cell">
                      <button
                        className={`t8-rubber-btn ${t8PlayLit ? "is-lit-green" : ""}`}
                        style={{ touchAction: "none" }}
                        {...createInstantPressProps(handleT8PlayToggle)}
                        title={
                          linkTransport
                            ? "Play / Stop compartido (Espacio)"
                            : "Play / Stop solo patrón T-8 (sin capas de STUDIO)"
                        }
                        {...tutAttr(tutPlay, tutorial.isArrowTarget({ play: true }))}
                        {...hwAttr("play")}
                      >
                        <span className="t8-btn-led" />
                        <span className={`t8-play-tri ${t8PlayLit ? "is-playing" : ""}`} />
                      </button>
                    </div>

                    <div className="t8-btn-cell">
                      <button
                        className={`t8-rubber-btn ${recMode ? "is-lit-red" : ""}`}
                        {...createMultiTouchTapProps(() => {
                          setRecMode((r) => !r);
                          flashDisplay(!recMode ? "REC" : "STOP");
                          setStatusMessage(
                            !recMode
                              ? "REC activo: toca pads/KYBD o mueve perillas durante PLAY para grabar Motion"
                              : "REC desactivado"
                          );
                        })}
                        title="Grabación en vivo de golpes, notas 303 y Motion de perillas"
                        {...hwAttr("rec")}
                      >
                        <span className="t8-btn-led" />
                        <span className={`t8-rec-dot ${recMode ? "is-rec" : ""}`} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* COL 2: BASS DRUM (RED HALO) */}
                <div className="t8-col">
                  <div className="t8-hw-slot" {...hwAttr("bd_level")}>
                    <Knob
                      label="LEVEL"
                      variant="halo"
                      collar="red"
                      value={bdParams.level}
                      defaultValue={0.9}
                      onChange={(v) => updateDrumVoice("BD", { level: v })}
                      onPreview={setDisplayOverride}
                    />
                  </div>
                  <div className="t8-hw-slot" {...hwAttr("bd_tune")}>
                    <Knob
                      label="TUNE"
                      variant="mini"
                      value={bdParams.tune}
                      defaultValue={0.42}
                      onChange={(v) => updateDrumVoice("BD", { tune: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("bd_tune")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "bd_tune" })}
                      tutorialGoal={tutKnobGoal("bd_tune")}
                    />
                  </div>
                  <div className="t8-hw-slot" {...hwAttr("bd_decay")}>
                    <Knob
                      label="DECAY"
                      variant="decay-dial"
                      value={bdParams.decay}
                      defaultValue={0.55}
                      onChange={(v) => updateDrumVoice("BD", { decay: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("bd_decay")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "bd_decay" })}
                      tutorialGoal={tutKnobGoal("bd_decay")}
                    />
                  </div>
                  <button
                    className={drumButtonClass("BD")}
                    style={{ touchAction: "none" }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => beginInstHold("BD", e)}
                    onPointerUp={(e) => endInstHold(e, () => handleSelectDrum("BD"))}
                    onPointerCancel={cancelInstHold}
                    onClick={(e) => {
                      if (e.detail === 0) handleSelectDrum("BD");
                    }}
                    {...tutAttr(tutTrack("BD"), tutorial.isArrowTarget({ track: "BD" }))}
                    {...hwAttr("bd_track")}
                  >
                    <span className="t8-btn-led" />
                    BASS<br />DRUM
                  </button>
                </div>

                {/* COL 3: SNARE DRUM (ORANGE HALO) */}
                <div className="t8-col">
                  <div className="t8-hw-slot" {...hwAttr("sd_level")}>
                    <Knob
                      label="LEVEL"
                      variant="halo"
                      collar="orange"
                      value={sdParams.level}
                      defaultValue={0.8}
                      onChange={(v) => updateDrumVoice("SD", { level: v })}
                      onPreview={setDisplayOverride}
                    />
                  </div>
                  <div className="t8-hw-slot" {...hwAttr("sd_tune")}>
                    <Knob
                      label="TUNE"
                      variant="mini"
                      value={sdParams.tune}
                      defaultValue={0.5}
                      onChange={(v) => updateDrumVoice("SD", { tune: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("sd_tune")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "sd_tune" })}
                      tutorialGoal={tutKnobGoal("sd_tune")}
                    />
                  </div>
                  <div className="t8-hw-slot" {...hwAttr("sd_decay")}>
                    <Knob
                      label="DECAY"
                      variant="decay-dial"
                      value={sdParams.decay}
                      defaultValue={0.45}
                      onChange={(v) => updateDrumVoice("SD", { decay: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("sd_decay")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "sd_decay" })}
                      tutorialGoal={tutKnobGoal("sd_decay")}
                    />
                  </div>
                  <button
                    className={drumButtonClass("SD")}
                    style={{ touchAction: "none" }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => beginInstHold("SD", e)}
                    onPointerUp={(e) => endInstHold(e, () => handleSelectDrum("SD"))}
                    onPointerCancel={cancelInstHold}
                    onClick={(e) => {
                      if (e.detail === 0) handleSelectDrum("SD");
                    }}
                    {...tutAttr(tutTrack("SD"), tutorial.isArrowTarget({ track: "SD" }))}
                    {...hwAttr("sd_track")}
                  >
                    <span className="t8-btn-led" />
                    SNARE<br />DRUM
                  </button>
                </div>

                {/* COL 4: HAND CLAP / TOM (YELLOW HALO) */}
                <div className="t8-col">
                  <div className="t8-hw-slot" {...hwAttr("hctom_level")}>
                    <Knob
                      label="LEVEL"
                      variant="halo"
                      collar="yellow"
                      value={col4Params.level}
                      defaultValue={0.74}
                      onChange={(v) => {
                        if (shiftHeld) {
                          updateDrumVoice("HC", { level: v });
                          updateDrumVoice("TOM", { level: v });
                        } else {
                          updateDrumVoice(col4Track, { level: v });
                        }
                      }}
                      onPreview={setDisplayOverride}
                      title={`LEVEL (${shiftHeld ? "HC + TOM" : col4Track})`}
                    />
                  </div>
                  <div className="t8-hw-slot" {...hwAttr("hctom_tune")}>
                    <Knob
                      label="TUNE"
                      variant="mini"
                      value={col4Params.tune}
                      defaultValue={0.48}
                      onChange={(v) => updateDrumVoice(col4Track, { tune: v })}
                      onPreview={setDisplayOverride}
                      title={`TUNE (${col4Track})`}
                      tutorialActive={tutKnob("tom_tune") || tutKnob("hc_tune")}
                      tutorialArrow={
                        tutorial.isArrowTarget({ knob: "tom_tune" }) ||
                        tutorial.isArrowTarget({ knob: "hc_tune" })
                      }
                      tutorialGoal={tutKnobGoal(col4Track === "TOM" ? "tom_tune" : "hc_tune")}
                    />
                  </div>
                  <button
                    className={drumButtonClass("HC")}
                    style={{ touchAction: "none" }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => beginInstHold("HC", e)}
                    onPointerUp={(e) => endInstHold(e, () => handleSelectDrum("HC"))}
                    onPointerCancel={cancelInstHold}
                    onClick={(e) => {
                      if (e.detail === 0) handleSelectDrum("HC");
                    }}
                    {...tutAttr(tutTrack("HC"), tutorial.isArrowTarget({ track: "HC" }))}
                    {...hwAttr("hc_track")}
                  >
                    <span className="t8-btn-led" />
                    HAND<br />CLAP
                  </button>
                  <button
                    className={drumButtonClass("TOM")}
                    style={{ touchAction: "none" }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => beginInstHold("TOM", e)}
                    onPointerUp={(e) => endInstHold(e, () => handleSelectDrum("TOM"))}
                    onPointerCancel={cancelInstHold}
                    onClick={(e) => {
                      if (e.detail === 0) handleSelectDrum("TOM");
                    }}
                    {...tutAttr(tutTrack("TOM"), tutorial.isArrowTarget({ track: "TOM" }))}
                    {...hwAttr("tom_track")}
                  >
                    <span className="t8-btn-led" />
                    TOM
                  </button>
                </div>

                {/* COL 5: CLOSED HIHAT / OPEN HIHAT (WHITE HALO) */}
                <div className="t8-col">
                  <div className="t8-hw-slot" {...hwAttr("hat_level")}>
                    <Knob
                      label="LEVEL"
                      variant="halo"
                      collar="white"
                      value={col5Params.level}
                      defaultValue={0.64}
                      onChange={(v) => {
                        if (shiftHeld) {
                          updateDrumVoice("CH", { level: v });
                          updateDrumVoice("OH", { level: v });
                        } else {
                          updateDrumVoice(col5Track, { level: v });
                        }
                      }}
                      onPreview={setDisplayOverride}
                      title={`LEVEL (${shiftHeld ? "CH + OH" : col5Track})`}
                    />
                  </div>
                  <div className="t8-hw-slot" {...hwAttr("hat_decay")}>
                    <Knob
                      label="DECAY"
                      variant="mini"
                      value={col5Params.decay}
                      defaultValue={col5Track === "CH" ? 0.22 : 0.6}
                      onChange={(v) => updateDrumVoice(col5Track, { decay: v })}
                      onPreview={setDisplayOverride}
                      title={`DECAY (${col5Track})`}
                      tutorialActive={tutKnob("ch_decay") || tutKnob("oh_decay")}
                      tutorialArrow={
                        tutorial.isArrowTarget({ knob: "ch_decay" }) ||
                        tutorial.isArrowTarget({ knob: "oh_decay" })
                      }
                      tutorialGoal={tutKnobGoal(col5Track === "CH" ? "ch_decay" : "oh_decay")}
                    />
                  </div>
                  <button
                    className={drumButtonClass("CH")}
                    style={{ touchAction: "none" }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => beginInstHold("CH", e)}
                    onPointerUp={(e) => endInstHold(e, () => handleSelectDrum("CH"))}
                    onPointerCancel={cancelInstHold}
                    onClick={(e) => {
                      if (e.detail === 0) handleSelectDrum("CH");
                    }}
                    {...tutAttr(tutTrack("CH"), tutorial.isArrowTarget({ track: "CH" }))}
                    {...hwAttr("ch_track")}
                  >
                    <span className="t8-btn-led" />
                    CLOSED<br />HIHAT
                  </button>
                  <button
                    className={drumButtonClass("OH")}
                    style={{ touchAction: "none" }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => beginInstHold("OH", e)}
                    onPointerUp={(e) => endInstHold(e, () => handleSelectDrum("OH"))}
                    onPointerCancel={cancelInstHold}
                    onClick={(e) => {
                      if (e.detail === 0) handleSelectDrum("OH");
                    }}
                    {...tutAttr(tutTrack("OH"), tutorial.isArrowTarget({ track: "OH" }))}
                    {...hwAttr("oh_track")}
                  >
                    <span className="t8-btn-led" />
                    OPEN<br />HIHAT
                  </button>
                </div>

                {/* COL 6-7: BASS TB-303 */}
                <div className="t8-col t8-col-bass">
                  <div className="t8-bass-inner-grid">
                    <div className="t8-hw-slot" {...hwAttr("bass_level")}>
                      <Knob
                        label="LEVEL"
                        variant="halo"
                        collar="white"
                        value={activePattern.bass.level}
                        defaultValue={0.78}
                        onChange={(v) => updateBass({ level: v })}
                        onPreview={setDisplayOverride}
                      />
                    </div>
                    <div className="t8-hw-slot" {...hwAttr("bass_cutoff")}>
                      <Knob
                        label="CUTOFF"
                        variant="mini"
                        value={activePattern.bass.cutoff}
                        defaultValue={0.36}
                        onChange={(v) => updateBass({ cutoff: v })}
                        onPreview={setDisplayOverride}
                        tutorialActive={tutKnob("cutoff")}
                        tutorialArrow={tutorial.isArrowTarget({ knob: "cutoff" })}
                        tutorialGoal={tutKnobGoal("cutoff")}
                      />
                    </div>

                    <div className="t8-hw-slot" {...hwAttr("bass_pitch")}>
                      <Knob
                        label="PITCH"
                        variant="mini"
                        min={-12}
                        max={12}
                        defaultValue={0}
                        value={activePattern.bass.pitch_offset}
                        formatValue={(v) => `${v >= 0 ? "+" : ""}${v.toFixed(0)}`}
                        onChange={(v) => updateBass({ pitch_offset: v })}
                        onPreview={setDisplayOverride}
                        tutorialActive={tutKnob("bass_pitch")}
                        tutorialArrow={tutorial.isArrowTarget({ knob: "bass_pitch" })}
                        tutorialGoal={tutKnobGoal("bass_pitch")}
                      />
                    </div>
                    <div className="t8-hw-slot" {...hwAttr("bass_reso")}>
                      <Knob
                        label="RESO"
                        variant="mini"
                        value={activePattern.bass.resonance}
                        defaultValue={0.62}
                        onChange={(v) => updateBass({ resonance: v })}
                        onPreview={setDisplayOverride}
                        tutorialActive={tutKnob("resonance")}
                        tutorialArrow={tutorial.isArrowTarget({ knob: "resonance" })}
                        tutorialGoal={tutKnobGoal("resonance")}
                      />
                    </div>

                    <div className="t8-hw-slot" {...hwAttr("bass_decay")}>
                      <Knob
                        label="DECAY"
                        variant="mini"
                        value={activePattern.bass.decay}
                        defaultValue={0.45}
                        onChange={(v) => updateBass({ decay: v })}
                        onPreview={setDisplayOverride}
                        tutorialActive={tutKnob("decay")}
                        tutorialArrow={tutorial.isArrowTarget({ knob: "decay" })}
                        tutorialGoal={tutKnobGoal("decay")}
                      />
                    </div>
                    <div className="t8-hw-slot" {...hwAttr("bass_env_mod")}>
                      <Knob
                        label="ENV MOD"
                        variant="mini"
                        value={activePattern.bass.env_mod}
                        defaultValue={0.68}
                        onChange={(v) => updateBass({ env_mod: v })}
                        onPreview={setDisplayOverride}
                        tutorialActive={tutKnob("env_mod")}
                        tutorialArrow={tutorial.isArrowTarget({ knob: "env_mod" })}
                        tutorialGoal={tutKnobGoal("env_mod")}
                      />
                    </div>

                    <div className="t8-bass-bottom-pair">
                      <button
                        className={bassButtonClass()}
                        style={{ touchAction: "none" }}
                        onContextMenu={(e) => e.preventDefault()}
                        {...tutAttr(tutTrack("BASS"), tutorial.isArrowTarget({ track: "BASS" }))}
                        {...hwAttr("bass_track")}
                        onPointerDown={(e) => beginInstHold("BASS", e)}
                        onPointerUp={(e) => endInstHold(e, handleSelectBass)}
                        onPointerCancel={cancelInstHold}
                        onClick={(e) => {
                          if (e.detail === 0) handleSelectBass();
                        }}
                      >
                        <span className="t8-btn-led" />
                        BASS
                      </button>
                      <button
                        className={`t8-rubber-btn is-outlined ${deckMode === "KYBD" ? "is-lit-orange" : ""}`}
                        {...hwAttr("kybd")}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          kybdHeldRef.current = true;
                          kybdPointerIdRef.current = e.pointerId;
                          kybdComboUsedRef.current = false;
                          setKybdHeld(true);
                        }}
                        onClick={() => {
                          if (kybdComboUsedRef.current) {
                            kybdComboUsedRef.current = false;
                            return;
                          }
                          setSelectedTrack("BASS");
                          setDeckMode((m) => (m === "KYBD" ? "STEP" : "KYBD"));
                        }}
                      >
                        <span className="t8-btn-led" />
                        KYBD
                      </button>
                    </div>
                  </div>
                </div>

                {/* COL 8: DELAY + REVERB + ACCENT */}
                <div className="t8-col">
                  <div className="t8-hw-slot" {...hwAttr("delay")}>
                    <Knob
                      label={shiftHeld ? "DLY TM" : "DELAY"}
                      variant="mini"
                      min={shiftHeld ? (activePattern.fx.delay_sync ? 0 : 20) : 0}
                      max={shiftHeld ? (activePattern.fx.delay_sync ? 15 : 1800) : 1}
                      defaultValue={shiftHeld ? (activePattern.fx.delay_sync ? 8 : 250) : 0.3}
                      value={
                        shiftHeld
                          ? activePattern.fx.delay_sync
                            ? activePattern.fx.delay_division
                            : activePattern.fx.delay_time_ms
                          : activePattern.fx.delay_level
                      }
                      formatValue={(v) =>
                        shiftHeld
                          ? activePattern.fx.delay_sync
                            ? formatDelayDivisionDisplay(Math.round(v))
                            : `${Math.round(v)}`
                          : `${Math.round(v * 100)}`
                      }
                      onChange={(v) => {
                        if (!shiftHeld) {
                          updateFx({ delay_level: v });
                        } else if (activePattern.fx.delay_sync) {
                          const idx = Math.max(0, Math.min(15, Math.round(v)));
                          updateFx({
                            delay_division: idx,
                            delay_time_steps: delayDivisionToSteps(idx),
                          });
                        } else {
                          updateFx({ delay_time_ms: Math.round(Math.max(20, Math.min(1800, v))) });
                        }
                      }}
                      onPreview={setDisplayOverride}
                      tutorialActive={!shiftHeld && tutKnob("delay")}
                      tutorialArrow={!shiftHeld && tutorial.isArrowTarget({ knob: "delay" })}
                      tutorialGoal={!shiftHeld ? tutKnobGoal("delay") : null}
                    />
                  </div>
                  <div className="t8-hw-slot" {...hwAttr("reverb")}>
                    <Knob
                      label={shiftHeld ? "REV DC" : "REVERB"}
                      variant="mini"
                      defaultValue={shiftHeld ? 0.52 : 0.26}
                      value={shiftHeld ? activePattern.fx.reverb_decay : activePattern.fx.reverb_level}
                      onChange={(v) =>
                        shiftHeld ? updateFx({ reverb_decay: v }) : updateFx({ reverb_level: v })
                      }
                      onPreview={setDisplayOverride}
                      tutorialActive={!shiftHeld && tutKnob("reverb")}
                      tutorialArrow={!shiftHeld && tutorial.isArrowTarget({ knob: "reverb" })}
                      tutorialGoal={!shiftHeld ? tutKnobGoal("reverb") : null}
                    />
                  </div>
                  <div style={{ flex: 1 }} />
                  <button
                    className={`t8-rubber-btn ${
                      accentPaintMode === "bass_slide"
                        ? "is-lit-slide"
                        : accentMode
                        ? "is-lit-orange"
                        : ""
                    }`}
                    {...hwAttr("accent")}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      // S5: STEP held + ACCENT toggles prob/vel (rhythm) or cycles note/accent/slide (bass)
                      if (heldStepRef.current !== null) {
                        markHeldStepComboUsed();
                        accentComboUsedRef.current = true;
                        const sIdx = heldStepRef.current;
                        if (isBass) {
                          const nextField = cycleBassStepField(heldStepBassField);
                          setHeldStepBassField(nextField);
                          flashDisplay(formatBassStepEdit(activePattern.bass_steps[sIdx], nextField));
                        } else {
                          const nextField: HeldStepRhythmField =
                            heldStepRhythmField === "prob" ? "vel" : "prob";
                          setHeldStepRhythmField(nextField);
                          const st = activePattern.drum_steps[trackIndex(selectedTrack)][sIdx];
                          flashDisplay(
                            nextField === "prob"
                              ? formatProbability(st.probability)
                              : formatVelocity(Math.round(st.velocity * 10))
                          );
                        }
                        return;
                      }
                      // S5: Instrument held after sub-step edit + ACCENT switches to sub-step probability
                      if (heldInstRef.current !== null && subStepEditRef.current !== null) {
                        markHeldInstComboUsed();
                        accentComboUsedRef.current = true;
                        const cur = subStepEditRef.current;
                        const nextState: SubStepEditState = { ...cur, probMode: !cur.probMode };
                        subStepEditRef.current = nextState;
                        setSubStepEdit(nextState);
                        const st = activePattern.drum_steps[trackIndex(cur.track)][cur.step];
                        flashDisplay(
                          nextState.probMode
                            ? formatProbability(st.sub_step_probability)
                            : formatSubStep(st.sub_step)
                        );
                        return;
                      }
                      // S4: Delay/Reverb Send mode + ACCENT selects MIX_IN target
                      if (
                        panelEditMode &&
                        (panelEditMode.kind === "delay_send" || panelEditMode.kind === "reverb_send")
                      ) {
                        accentComboUsedRef.current = true;
                        setPanelEditMode({ kind: panelEditMode.kind, target: "MIX_IN" });
                        flashDisplay("M.In");
                        setStatusMessage(
                          `${panelEditMode.kind === "delay_send" ? "Delay" : "Reverb"} send target: MIX IN`
                        );
                        return;
                      }
                      accentHeldRef.current = true;
                      accentPointerIdRef.current = e.pointerId;
                      accentComboUsedRef.current = false;
                      setAccentHeld(true);
                    }}
                    onClick={() => {
                      if (accentComboUsedRef.current) {
                        accentComboUsedRef.current = false;
                        return;
                      }
                      if (isBass) {
                        if (deckMode === "KYBD") {
                          const next: AccentPaintMode =
                            accentPaintMode === "bass_accent" ? "off" : "bass_accent";
                          setAccentPaintMode(next);
                          flashDisplay(next === "bass_accent" ? "b.ACC" : "A.OF");
                          return;
                        }
                        if (accentPaintMode === "off") {
                          setAccentPaintMode("bass_accent");
                          flashDisplay("b.ACC");
                          setStatusMessage("Bass ACCENT: activa/desactiva acentos en pasos 1–16");
                        } else if (accentPaintMode === "bass_accent") {
                          setAccentPaintMode("bass_slide");
                          flashDisplay("b.SLd");
                          setStatusMessage("Bass SLIDE: activa/desactiva slide en pasos 1–16");
                        } else {
                          setAccentPaintMode("off");
                          flashDisplay("STEP");
                          setStatusMessage("Modo TR-REC");
                        }
                      } else {
                        const next: AccentPaintMode =
                          accentPaintMode === "rhythm_accent" ? "off" : "rhythm_accent";
                        setAccentPaintMode(next);
                        flashDisplay(next === "rhythm_accent" ? "r.ACC" : "STEP");
                        setStatusMessage(
                          next === "rhythm_accent"
                            ? "Rhythm ACCENT global (r.ACC): pasos 1–16 acentúan toda la batería"
                            : "Modo TR-REC"
                        );
                      }
                    }}
                    title="ACCENT: en batería alterna r.ACC global · en BASS cicla b.ACC → b.SLd → STEP · mantener + TEMPO/VALUE edita nivel"
                  >
                    <span className="t8-btn-led" />
                    ACCENT
                  </button>
                </div>
              </div>

              {/* 3 PARALLEL HORIZONTAL STRIPES */}
              <div className="t8-stripes" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              {/* 16 ICONIC TRANSLUCENT BACKLIT SILICONE STEP KEYS */}
              <div className="t8-keys-row">
                {KEY_DEFS.map((kdef, localIdx) => {
                  const stepIdx = page * 16 + localIdx;
                  const patIdx = patternBankIdx * 16 + localIdx;

                  let litClass = "";
                  let isPlayhead = false;
                  let isOut = false;
                  let isFocused = false;
                  let badge = "";
                  let faceText = kdef.face;

                  if (deckMode === "PATTERN") {
                    faceText = `${(localIdx + 1).toString().padStart(2, "0")}`;
                    const p = bank.patterns[patIdx];
                    const hasData =
                      p &&
                      (p.drum_steps.some((r) => r.some((s) => s.active)) ||
                        p.bass_steps.some((s) => s.active));
                    if (bank.active_pattern === patIdx) litClass = "is-accent";
                    else if (hasData) litClass = "is-orange";
                  } else if (deckMode === "KYBD") {
                    const midi =
                      kdef.semitone !== null ? Math.max(12, Math.min(96, baseMidi + kdef.semitone)) : null;
                    const isPressed = midi !== null && pressedMidis.includes(midi);
                    if (isPressed || (localIdx === 15 && kybdSlide)) {
                      litClass = "is-orange is-pressed";
                    }
                  } else if (deckMode === "STEPLOOP") {
                    isPlayhead = telemetry.playing && telemetry.current_step === stepIdx;
                    const inLoop =
                      loopRange !== null &&
                      stepIdx >= loopRange.start &&
                      stepIdx < loopRange.start + loopRange.len;
                    if (inLoop || heldLoopStep === stepIdx) {
                      litClass = "is-accent is-pressed";
                    }
                  } else {
                    const activePlayStep = isBass ? telemetry.bass_step : telemetry.current_step;
                    const trackLast = isBass ? activePattern.bass_last_step : activePattern.last_step;
                    isPlayhead = telemetry.playing && activePlayStep === stepIdx;
                    isOut = stepIdx >= trackLast;
                    isFocused = menuOpen && selectedStep === stepIdx;

                    if (isBass) {
                      const st = activePattern.bass_steps[stepIdx];
                      if (accentPaintMode === "bass_accent") {
                        if (st.accent) {
                          litClass = "is-accent";
                          badge = "A";
                        }
                      } else if (accentPaintMode === "bass_slide") {
                        if (st.slide) {
                          litClass = "is-lit-slide";
                          badge = "S";
                        }
                      } else {
                        if (st.tie) {
                          litClass = "is-tie-dim";
                          badge = "T";
                        } else if (st.active) {
                          litClass = st.accent ? "is-accent" : "is-orange";
                        }
                        if (st.slide) badge = "S";
                        else if (st.accent && !st.tie) badge = "A";
                      }
                    } else if (accentPaintMode === "rhythm_accent") {
                      const rAcc = Boolean(activePattern.rhythm_accent_steps?.[stepIdx]);
                      if (rAcc) {
                        litClass = "is-accent";
                        badge = "A";
                      }
                    } else {
                      const st = activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
                      const rAcc = Boolean(activePattern.rhythm_accent_steps?.[stepIdx]);
                      if (st.active) litClass = st.accent || rAcc ? "is-accent" : "is-orange";
                      if (st.sub_step !== "off") badge = st.sub_step.slice(0, 1).toUpperCase();
                      else if (st.accent || rAcc) badge = "A";
                    }
                  }

                  return (
                    <div key={localIdx} className="t8-key-slot">
                      <span
                        className={`t8-key-num ${localIdx % 4 === 0 ? "is-downbeat" : ""} ${
                          isPlayhead ? "is-playhead" : ""
                        }`}
                        aria-hidden="true"
                      >
                        {stepIdx + 1}
                      </span>
                      <button
                        data-step-local={localIdx}
                        style={
                          deckMode === "KYBD"
                            ? { touchAction: "none" }
                            : undefined
                        }
                        className={[
                          "t8-silicone-key",
                          litClass,
                          isPlayhead ? "is-playhead" : "",
                          isFocused ? "is-focused" : "",
                          isOut ? "is-out" : "",
                        ].join(" ")}
                        {...tutAttr(
                          page === 0 && tutStep(stepIdx),
                          page === 0 && tutorial.isArrowTarget({ step: stepIdx })
                        )}
                        {...hwAttr("step_keys")}
                        onPointerDown={(e) => {
                          if (e.pointerType === "mouse" && e.button !== 0) return;
                          handleStepKeyDown(localIdx, e.pointerId, e.shiftKey);
                        }}
                        onPointerUp={(e) => {
                          if (e.pointerType === "mouse" && e.button !== 0) return;
                          handleStepKeyRelease(localIdx, e.pointerId);
                        }}
                        onPointerCancel={(e) => {
                          handleStepKeyCancel(localIdx, e.pointerId);
                        }}
                        onPointerLeave={() => {
                          if (deckMode === "STEPLOOP" && heldLoopStep !== null) {
                            handleStepKeyRelease(localIdx);
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setSelectedStep(stepIdx);
                          setDrawerTab("STEP");
                          setMenuOpen(true);
                        }}
                        title={
                          deckMode === "STEPLOOP"
                            ? `Mantén pulsado para Step Loop en paso ${stepIdx + 1}`
                            : deckMode === "STEP"
                            ? `Paso ${stepIdx + 1} (clic izq: activar · clic der: editar)`
                            : deckMode === "KYBD"
                            ? `Nota ${kdef.face} (tecla ${kdef.pcKey.toUpperCase()})`
                            : `Patrón ${patternCode(patIdx)}`
                        }
                      >
                        {badge && <span className="t8-key-badge-dot">{badge}</span>}
                        <span className="t8-key-face-note">{faceText}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* EXACT SILKSCREEN LABELS & BRACKETS UNDER THE 16 KEYS */}
              <div className="t8-bracket-row">
                <span className="t8-bracket-single" {...hwAttr("shift_exit_enter")}>EXIT</span>
                <span className="t8-bracket-single" {...hwAttr("shift_exit_enter")}>ENTER</span>
                <span className="t8-bracket-single" {...hwAttr("shift_shuffle")}>SHUFFLE</span>
                <span className="t8-bracket-single" {...hwAttr("shift_last")}>LAST</span>
                <div className="t8-bracket-span" {...hwAttr("shift_step_pages")}>STEP</div>
                <div className="t8-bracket-span" {...hwAttr("shift_fill")}>FILL</div>
                <div className="t8-bracket-span" {...hwAttr("shift_random")}>RANDOM</div>
                <div className="t8-bracket-span" {...hwAttr("shift_clear")}>PTN CLEAR</div>
                <span className="t8-bracket-single" {...hwAttr("shift_fx_toggle")}>DELAY</span>
                <span className="t8-bracket-single" {...hwAttr("shift_fx_toggle")}>REVERB</span>
                <span className="t8-bracket-single" {...hwAttr("shift_menu")}>MENU</span>
                <span className="t8-bracket-single" {...hwAttr("shift_write")}>WRITE</span>
              </div>

              <div className="t8-bracket-row" style={{ marginTop: -6 }}>
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span
                  className="t8-key-sublabel"
                  {...hwAttr("shift_step_pages")}
                  style={{ color: page === 0 ? "#ff7b1c" : undefined, cursor: "pointer" }}
                  onClick={() => {
                    setPage(0);
                    setSelectedStep(selectedStep % 16);
                  }}
                >
                  1-16
                </span>
                <span
                  className="t8-key-sublabel"
                  {...hwAttr("shift_step_pages")}
                  style={{ color: page === 1 ? "#ff7b1c" : undefined, cursor: "pointer" }}
                  onClick={handleExtendSecondPage}
                >
                  17-32
                </span>
                <span
                  className="t8-key-sublabel"
                  {...hwAttr("shift_fill")}
                  style={{
                    color: telemetry.fill_active ? "#ff7b1c" : undefined,
                    cursor: "pointer",
                    touchAction: "none",
                  }}
                  {...createInstantPressProps<HTMLSpanElement>(() => {
                    sendCommand({ type: "trigger_fill" });
                    flashDisplay("FILL");
                  })}
                >
                  TRG
                </span>
                <span
                  className="t8-key-sublabel"
                  {...hwAttr("shift_fill")}
                  style={{ cursor: "pointer" }}
                  onClick={() => {
                    setDrawerTab("SONG");
                    setMenuOpen(true);
                  }}
                >
                  PTN
                </span>
                <span className="t8-key-sublabel" {...hwAttr("shift_random")} style={{ cursor: "pointer" }} onClick={handleRandomRhythm}>
                  RHYTHM
                </span>
                <span className="t8-key-sublabel" {...hwAttr("shift_random")} style={{ cursor: "pointer" }} onClick={handleRandomBass}>
                  BASS
                </span>
                <span className="t8-key-sublabel" {...hwAttr("shift_clear")} style={{ cursor: "pointer" }} onClick={handleClearAll}>
                  ALL
                </span>
                <span className="t8-key-sublabel" {...hwAttr("shift_clear")} style={{ cursor: "pointer" }} onClick={handleClearInst}>
                  INST
                </span>
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
              </div>
            </div>
          </main>
          <div className="t8-orange-base" aria-hidden="true">
            <span className="t8-base-grain" />
          </div>
        </div>
      </div>
      </div>

      {/* TABBED STUDIO MENU DRAWER (MIXER / STEP & MOTION / SOUND SHAPERS / FILL, CHAIN & MIX IN) */}
      {menuOpen && (
        <StudioMenuDrawer
          tab={drawerTab}
          onChangeTab={setDrawerTab}
          bank={bank}
          pattern={activePattern}
          telemetry={telemetry}
          selectedTrack={selectedTrack}
          onSelectTrack={setSelectedTrack}
          page={page}
          selectedStep={selectedStep}
          onSelectStep={setSelectedStep}
          patternBankIdx={patternBankIdx}
          onSelectPatternBank={setPatternBankIdx}
          onEnterPatternMode={() => setDeckMode("PATTERN")}
          sendCommand={sendCommand}
          updateDrumVoice={updateDrumVoice}
          updateBass={updateBass}
          updateFx={updateFx}
          onLoadMixIn={loadMixInFile}
          onLoadPreset={handleLoadPreset}
          onLoadFullTrackPreset={handleLoadFullTrackPreset}
          onOpenTutorial={() => {
            if (howItWorks.active) howItWorks.exit();
            setMenuOpen(false);
            tutorial.openSelector();
          }}
          onRestoreBank={handleRestoreBank}
          onFactoryReset={handleFactoryResetFromDrawer}
          onBeforeBackupMutate={closeTutorialForBankChange}
          isShaperTarget={(shaper) => tutorial.isTarget({ shaper })}
          isShaperArrowTarget={(shaper) => tutorial.isArrowTarget({ shaper })}
          onClose={() => setMenuOpen(false)}
        />
      )}

      <TutorialArrow
        enabled={tutorial.active}
        badge={tutorial.focus?.arrowBadge}
        token={`${tutorial.stepIndex}-${JSON.stringify(tutorial.focus?.arrow ?? null)}-${tutorial.focus?.arrowBadge?.direction ?? ""}-${tutorial.focus?.arrowBadge?.label ?? ""}-${tutorial.focus?.instruction ?? ""}-${selectedTrack}-${telemetry.playing}-${view3D}-${menuOpen}-${drawerTab}-${djStageOpen}-${scaleLock.enabled}-${scaleLock.root}-${scaleLock.scale}-${songStudioOpen}-${songStudio.songMode}-${telemetry.song_capture_recording}-${songStudio.arrangement.pattern_clips.length}-${songStudio.arrangement.audio_clips.length}-${songStudio.arrangement.automation_events.length}-${Math.round((songStudio.arrangement.tracks[0]?.filter ?? 0) * 100)}-${activePattern.kit.voices[trackIndex("BD")].model}-${activePattern.kit.voices[trackIndex("BD")].overdrive_on}-${Math.round(activePattern.kit.voices[trackIndex("BD")].attack * 100)}-${activePattern.kit.voices[trackIndex("HC")].hc_mode}-${activePattern.kit.voices[trackIndex("TOM")].tom_mode}-${activePattern.bass.waveform}-${activePattern.bass.overdrive_on}-${Math.round(activePattern.fx.sidechain_depth * 100)}-${Math.round(activePattern.fx.overdrive_drive * 100)}-${Math.round(activePattern.fx.delay_feedback * 100)}-${activePattern.fx.delay_sync}`}
      />

      <HowItWorksPanel controller={howItWorks} />

      <TutorialSelector
        open={tutorial.phase === "select"}
        difficulty={tutorial.difficulty}
        onSelectDifficulty={tutorial.setDifficulty}
        onSelect={(id, diff) => tutorial.startLesson(id, diff)}
        onClose={tutorial.closeSelector}
      />
      {tutorial.phase === "exit" && (
        <TutorialExitDialog onRestore={tutorial.restoreSnapshot} onKeep={tutorial.keepWork} />
      )}

      {djStageOpen && (
        <button
          type="button"
          className={`dj-quick-jump-pill ${quickJumpTarget === "dj" ? "is-to-dj" : "is-to-t8"}`}
          onClick={handleQuickJump}
          aria-label={
            quickJumpTarget === "t8" ? "Scroll down to T-8 desk" : "Scroll up to Live DJ stage"
          }
        >
          <span className="dj-quick-jump-arrow" aria-hidden="true">
            {quickJumpTarget === "t8" ? "↓" : "↑"}
          </span>
          <span>{quickJumpTarget === "t8" ? "T-8" : "LIVE DJ"}</span>
        </button>
      )}
    </div>
  );
}
