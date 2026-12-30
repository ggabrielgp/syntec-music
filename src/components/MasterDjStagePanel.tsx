import { useEffect, useRef, useState } from "react";
import {
  Cable,
  Keyboard,
  Lock,
  Mic,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Snowflake,
  Square,
  Target,
  Trash2,
  Upload,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { DjFader } from "./DjFader";
import { Knob } from "./Knob";
import { PitchPlayPadGrid } from "./PitchPlayPadGrid";
import { SamplerWaveform } from "./SamplerWaveform";
import { XyPerformancePad } from "./XyPerformancePad";
import {
  createInstantPressProps,
  createMultiTouchTapProps,
} from "../livePerformance/multiTouch";
import {
  MIDI_TARGETS,
  MidiBinding,
  MidiLastMessage,
  MidiTargetId,
  XyPadMode,
} from "../livePerformance/types";
import { useMicRecorder } from "../livePerformance/useMicRecorder";
import { UseWebMidiResult } from "../livePerformance/useWebMidi";
import { LiveDjTargetId } from "../liveHelper/engine";
import { TutorialUiTargetId } from "../tutorial/lessons";
import {
  BuiltinLoopPreset,
  ControlAllParams,
  DEFAULT_LOOP_SLOT_PARAMS,
  DEFAULT_PERFORMANCE_SCENE,
  LoopSlotParams,
  MasterDjParams,
  MusicalScale,
  NUM_LOOP_SLOTS,
  PerformanceScene,
  PunchInFx,
  ReleaseFx,
  ScaleLockParams,
  TelemetrySnapshot,
  TransitionLooperParams,
} from "../types/t8";
import "../styles/masterDj.css";

export const STARTER_LOOP_PRESETS: readonly BuiltinLoopPreset[] = [
  "warm_pad",
  "dub_chord",
  "vocal_chop",
  "club_riser",
] as const;

export type StageViewMode = "party" | "sampler" | "pro";

interface MasterDjStagePanelProps {
  masterDj: MasterDjParams;
  telemetry: TelemetrySnapshot;
  sceneA: PerformanceScene;
  sceneB: PerformanceScene;
  crossfader: number;
  controlAll: ControlAllParams;
  looper: TransitionLooperParams;
  scaleLock: ScaleLockParams;
  loopSlots: LoopSlotParams[];
  loopSlotLabels: (string | null)[];
  loopSlotWaveforms: number[][];
  sampleRate: number;
  liveKeysEnabled: boolean;
  onToggleLiveKeys: () => void;
  midi: UseWebMidiResult;
  onUpdateMasterDj: (patch: Partial<MasterDjParams>) => void;
  onSetPunchInFx: (fx: PunchInFx) => void;
  onTriggerReleaseFx: (fx: ReleaseFx) => void;
  onReset: () => void;
  onSetSceneA: (scene: PerformanceScene) => void;
  onSetSceneB: (scene: PerformanceScene) => void;
  onSetCrossfader: (position: number) => void;
  onUpdateControlAll: (patch: Partial<ControlAllParams>) => void;
  onArmDropSnapback: (quantizedToBar: boolean, releaseFx?: ReleaseFx) => void;
  onCancelDropSnapback: () => void;
  onUpdateTransitionLooper: (patch: Partial<TransitionLooperParams>) => void;
  onToggleTransitionFreeze: (bars?: number) => void;
  onUpdateScaleLock: (patch: Partial<ScaleLockParams>) => void;
  onLoadBuiltinLoopSlot: (slot: number, preset: BuiltinLoopPreset) => void;
  onLoadLoopSlotFile: (slot: number, file: File) => void | Promise<void>;
  onLoadLoopSlotSamples: (
    slot: number,
    label: string,
    samplesL: Float32Array | number[],
    samplesR: Float32Array | number[],
    paramsPatch?: Partial<LoopSlotParams>
  ) => void;
  onUpdateLoopSlotParams: (slot: number, patch: Partial<LoopSlotParams>) => void;
  onTriggerLoopSlot: (slot: number) => void;
  onStopLoopSlot: (slot: number, immediate?: boolean) => void;
  onClearLoopSlot: (slot: number) => void;
  onTriggerSlotPitchNote: (slot: number, semitones: number) => void;
  onReleaseSlotPitchNote: (slot: number) => void;
  onArmSlotResample: (slot: number, bars: number) => void;
  onCancelSlotResample: () => void;
  onAcquireMicAudioContext?: () => AudioContext | null;
  onReleaseMicAudioContext?: () => void;
  onSmartTriggerSlot: (slot: number) => void;
  isTutorialTarget?: (ui: TutorialUiTargetId) => boolean;
  isTutorialArrowTarget?: (ui: TutorialUiTargetId) => boolean;
  requestedStageMode?: { mode: StageViewMode; seq: number } | null;
  onStageModeChange?: (mode: StageViewMode) => void;
  isLiveTarget?: (target: LiveDjTargetId) => boolean;
  liveHighlightedTarget?: LiveDjTargetId | null;
  onClose: () => void;
}

const PUNCH_IN_PADS: { id: Exclude<PunchInFx, "off">; label: string }[] = [
  { id: "beat_repeat_quarter", label: "1/4 REP" },
  { id: "beat_repeat_eighth", label: "1/8 REP" },
  { id: "beat_repeat_sixteenth", label: "1/16 REP" },
  { id: "tape_stop", label: "TAPE STOP" },
  { id: "filter_roll", label: "FLT ROLL" },
  { id: "noise_riser", label: "RISER" },
];

const RELEASE_MODES: { id: ReleaseFx; label: string }[] = [
  { id: "off", label: "OFF" },
  { id: "echo_out", label: "ECHO OUT" },
  { id: "backspin", label: "BACKSPIN" },
];

interface ScenePreset {
  id: string;
  label: string;
  scene: PerformanceScene;
}

const SCENE_PRESETS: ScenePreset[] = [
  {
    id: "clean",
    label: "CLEAN",
    scene: { ...DEFAULT_PERFORMANCE_SCENE },
  },
  {
    id: "acid_wash",
    label: "ACID WASH",
    scene: {
      ...DEFAULT_PERFORMANCE_SCENE,
      bass_cutoff: 0.45,
      bass_resonance: 0.35,
      bass_env_mod: 0.3,
      delay_send: 0.45,
      reverb_send: 0.35,
      overdrive_drive: 0.2,
    },
  },
  {
    id: "dub_tension",
    label: "DUB TENSION",
    scene: {
      ...DEFAULT_PERFORMANCE_SCENE,
      bass_cutoff: -0.35,
      bass_decay: 0.35,
      drum_decay: -0.2,
      delay_send: 0.75,
      reverb_send: 0.6,
      dj_filter: 0.28,
      iso_low: -0.45,
    },
  },
  {
    id: "peak_drive",
    label: "PEAK DRIVE",
    scene: {
      ...DEFAULT_PERFORMANCE_SCENE,
      bass_cutoff: 0.3,
      bass_resonance: 0.25,
      drum_decay: 0.15,
      drum_tune: 0.12,
      overdrive_drive: 0.65,
      iso_low: 0.25,
      iso_high: 0.25,
    },
  },
  {
    id: "breakdown",
    label: "BREAKDOWN",
    scene: {
      ...DEFAULT_PERFORMANCE_SCENE,
      bass_cutoff: -0.55,
      drum_decay: -0.35,
      reverb_send: 0.65,
      delay_send: 0.4,
      dj_filter: 0.55,
      iso_low: -0.85,
      iso_mid: 0.15,
    },
  },
];

const PARTY_MOOD_IDS = new Set(["clean", "acid_wash", "dub_tension", "breakdown"]);
const PARTY_MOOD_PRESETS: ScenePreset[] = SCENE_PRESETS.filter((preset) =>
  PARTY_MOOD_IDS.has(preset.id)
);

const SCENE_MACRO_SLIDERS: { key: keyof PerformanceScene; label: string }[] = [
  { key: "bass_cutoff", label: "CUTOFF" },
  { key: "bass_resonance", label: "RESO" },
  { key: "drum_decay", label: "D.DECAY" },
  { key: "drum_tune", label: "D.TUNE" },
  { key: "delay_send", label: "DELAY" },
  { key: "reverb_send", label: "REVERB" },
  { key: "overdrive_drive", label: "DRIVE" },
  { key: "dj_filter", label: "FILTER" },
];

const CONTROL_ALL_SLIDERS: { key: "decay" | "tune" | "filter" | "drive" | "send"; label: string }[] = [
  { key: "decay", label: "DECAY" },
  { key: "tune", label: "TUNE" },
  { key: "filter", label: "FILTER" },
  { key: "drive", label: "DRIVE" },
  { key: "send", label: "SEND" },
];

const SCALE_ROOT_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

const SCALE_OPTIONS: { id: MusicalScale; label: string }[] = [
  { id: "minor", label: "Minor" },
  { id: "phrygian", label: "Phrygian" },
  { id: "dorian", label: "Dorian" },
  { id: "harmonic_minor", label: "Harm. Minor" },
  { id: "minor_pentatonic", label: "Pentatonic" },
  { id: "major", label: "Major" },
  { id: "mixolydian", label: "Mixolydian" },
  { id: "chromatic", label: "Chromatic" },
];

const LOOP_PRESET_CHIPS: { id: BuiltinLoopPreset; shortLabel: string; fullLabel: string }[] = [
  { id: "warm_pad", shortLabel: "PAD", fullLabel: "Warm Pad" },
  { id: "dub_chord", shortLabel: "DUB", fullLabel: "Dub Chord" },
  { id: "vocal_chop", shortLabel: "VOX", fullLabel: "Vocal Chop" },
  { id: "club_riser", shortLabel: "RISER", fullLabel: "Club Riser" },
];

const MIDI_TARGET_LABELS: Record<MidiTargetId, string> = Object.fromEntries(
  MIDI_TARGETS.map((target) => [target.id, target.label])
) as Record<MidiTargetId, string>;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function meterPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

function formatFilterReadout(filter: number): string {
  if (Math.abs(filter) < 0.01) return "CENTER";
  const pct = Math.round(Math.abs(filter) * 100);
  return filter < 0 ? `LPF ${pct}%` : `HPF ${pct}%`;
}

function formatSlotFilterReadout(filter: number): string {
  if (Math.abs(filter) <= 0.01) return "FLAT";
  const pct = Math.round(Math.abs(filter) * 100);
  return filter < 0 ? `LPF ${pct}%` : `HPF ${pct}%`;
}

function formatSignedPct(value: number): string {
  const pct = Math.round(value * 100);
  if (pct === 0) return "0%";
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

function formatPitchSemitones(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (Math.abs(rounded) < 0.05) return "0 st";
  const text = Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
  return `${rounded > 0 ? "+" : ""}${text} st`;
}

function scenesEqual(a: PerformanceScene, b: PerformanceScene): boolean {
  return (
    Object.keys(DEFAULT_PERFORMANCE_SCENE) as (keyof PerformanceScene)[]
  ).every((k) => Math.abs(a[k] - b[k]) < 0.005);
}

function formatMidiBinding(binding?: MidiBinding): string {
  if (!binding) return "—";
  return binding.kind === "cc" ? `CC ${binding.number}` : `Note ${binding.number}`;
}

function formatLastMidiMessage(msg: MidiLastMessage | null): string {
  if (!msg) return "NO SIGNAL";
  const prefix =
    msg.kind === "cc"
      ? `CC ${msg.number}`
      : msg.kind === "note_on"
        ? `NOTE ${msg.number}`
        : `OFF ${msg.number}`;
  const targetLabel = msg.target ? ` → ${MIDI_TARGET_LABELS[msg.target]}` : "";
  return `${prefix} · ${msg.value}${targetLabel}`;
}

function formatMidiStatusText(status: UseWebMidiResult["status"], deviceCount: number): string {
  switch (status) {
    case "connected":
      return deviceCount === 1 ? "1 device connected" : `${deviceCount} devices connected`;
    case "idle":
      return "Ready — click Connect to pair a MIDI controller";
    case "unsupported":
      return "WebMIDI is not available in this browser";
    case "denied":
      return "MIDI permission denied";
    case "error":
      return "Unable to access MIDI devices";
  }
}

export function MasterDjStagePanel({
  masterDj,
  telemetry,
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
  liveKeysEnabled,
  onToggleLiveKeys,
  midi,
  onUpdateMasterDj,
  onSetPunchInFx,
  onTriggerReleaseFx,
  onReset,
  onSetSceneA,
  onSetSceneB,
  onSetCrossfader,
  onUpdateControlAll,
  onArmDropSnapback,
  onCancelDropSnapback,
  onUpdateTransitionLooper,
  onToggleTransitionFreeze,
  onUpdateScaleLock,
  onLoadBuiltinLoopSlot,
  onLoadLoopSlotFile,
  onLoadLoopSlotSamples,
  onUpdateLoopSlotParams,
  onTriggerLoopSlot,
  onStopLoopSlot,
  onClearLoopSlot,
  onTriggerSlotPitchNote,
  onReleaseSlotPitchNote,
  onArmSlotResample,
  onCancelSlotResample,
  onAcquireMicAudioContext,
  onReleaseMicAudioContext,
  onSmartTriggerSlot,
  isTutorialTarget,
  isTutorialArrowTarget,
  requestedStageMode,
  onStageModeChange,
  isLiveTarget,
  liveHighlightedTarget,
  onClose,
}: MasterDjStagePanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const scaleLockBarTargeted = Boolean(isTutorialTarget?.("scale_lock"));
  const scaleLockAnyTargeted =
    scaleLockBarTargeted ||
    Boolean(isTutorialTarget?.("scale_lock_toggle")) ||
    Boolean(isTutorialTarget?.("scale_lock_root")) ||
    Boolean(isTutorialTarget?.("scale_lock_scale"));
  const [stageMode, setStageMode] = useState<StageViewMode>(() =>
    requestedStageMode?.mode ?? (scaleLockAnyTargeted || scaleLock.enabled ? "pro" : "party")
  );
  const prevScaleLockEnabledRef = useRef<boolean>(scaleLock.enabled);
  const onStageModeChangeRef = useRef(onStageModeChange);
  onStageModeChangeRef.current = onStageModeChange;

  useEffect(() => {
    onStageModeChangeRef.current?.(stageMode);
  }, [stageMode]);

  useEffect(() => {
    if (!requestedStageMode) return;
    setStageMode(requestedStageMode.mode);
  }, [requestedStageMode?.mode, requestedStageMode?.seq]);

  useEffect(() => {
    if (scaleLockAnyTargeted && stageMode !== "pro") {
      setStageMode("pro");
    }
  }, [scaleLockAnyTargeted, stageMode]);

  useEffect(() => {
    const wasEnabled = prevScaleLockEnabledRef.current;
    prevScaleLockEnabledRef.current = scaleLock.enabled;
    if (!wasEnabled && scaleLock.enabled && stageMode !== "pro") {
      setStageMode("pro");
    }
  }, [scaleLock.enabled, stageMode]);

  useEffect(() => {
    if (!liveHighlightedTarget) return;
    const raf = window.requestAnimationFrame(() => {
      const targetEl = panelRef.current?.querySelector<HTMLElement>('[data-live-active="true"]');
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [liveHighlightedTarget, stageMode]);

  const tutUiProps = (ui: TutorialUiTargetId) => ({
    ...(isTutorialTarget?.(ui) ? ({ "data-tutorial-active": "true" } as const) : {}),
    ...(isTutorialArrowTarget?.(ui) ? ({ "data-tutorial-arrow": "true" } as const) : {}),
  });

  const liveUiProps = (target: LiveDjTargetId) =>
    isLiveTarget?.(target) ? ({ "data-live-active": "true" } as const) : {};
  const liveClass = (target: LiveDjTargetId) =>
    isLiveTarget?.(target) ? "is-live-target" : "";
  const [selectedSlot, setSelectedSlot] = useState<number>(0);
  const [resampleTargetBars, setResampleTargetBars] = useState<1 | 2>(1);
  const [xyMode, setXyMode] = useState<XyPadMode>("filter_reso");
  const [xyHold, setXyHold] = useState<boolean>(false);
  const [midiDrawerOpen, setMidiDrawerOpen] = useState<boolean>(false);
  const [midiPulse, setMidiPulse] = useState<boolean>(false);

  const [heldPunchSet, setHeldPunchSet] = useState<Set<Exclude<PunchInFx, "off">>>(
    () => new Set()
  );
  const [editSlot, setEditSlot] = useState<"A" | "B">("B");
  const [showSceneEditor, setShowSceneEditor] = useState<boolean>(false);
  const activePunchPointersRef = useRef<Map<number, Exclude<PunchInFx, "off">>>(new Map());
  const fileInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const samplerFileInputRef = useRef<HTMLInputElement | null>(null);
  const recTargetSlotRef = useRef<number>(0);
  const micHoldStartRef = useRef<number | null>(null);
  const micWasRecordingAtDownRef = useRef<boolean>(false);
  const onSetPunchInFxRef = useRef(onSetPunchInFx);
  onSetPunchInFxRef.current = onSetPunchInFx;

  const micRecorder = useMicRecorder({
    targetSampleRate: sampleRate,
    onAcquireAudioContext: onAcquireMicAudioContext,
    onReleaseAudioContext: onReleaseMicAudioContext,
    onRecorded: (samplesL, samplesR, durationSec) => {
      const targetSlot = recTargetSlotRef.current;
      const label = `Mic ${durationSec.toFixed(1)}s`;
      onLoadLoopSlotSamples(targetSlot, label, samplesL, samplesR, {
        level: 1.25,
        drive: 0.2,
        filter: 0,
        fx_send: 0,
        sidechain: 0.15,
        muted: false,
        one_shot: true,
        quantized_launch: false,
        pitch_semitones: 0,
        pitch_mode: "varispeed",
        start_norm: 0,
        end_norm: 1,
        reverse: false,
      });
    },
  });

  const syncHeldPunch = () => {
    setHeldPunchSet(new Set(activePunchPointersRef.current.values()));
  };

  const engagePad = (pointerId: number, fx: Exclude<PunchInFx, "off">) => {
    activePunchPointersRef.current.set(pointerId, fx);
    syncHeldPunch();
    onSetPunchInFxRef.current(fx);
  };

  const releasePadPointer = (pointerId: number) => {
    if (!activePunchPointersRef.current.has(pointerId)) return;
    activePunchPointersRef.current.delete(pointerId);
    syncHeldPunch();
    if (activePunchPointersRef.current.size > 0) {
      const remaining = Array.from(activePunchPointersRef.current.values());
      onSetPunchInFxRef.current(remaining[remaining.length - 1]);
    } else {
      onSetPunchInFxRef.current("off");
    }
  };

  const clearAllPunchPads = () => {
    if (activePunchPointersRef.current.size === 0) return;
    activePunchPointersRef.current.clear();
    syncHeldPunch();
    onSetPunchInFxRef.current("off");
  };

  useEffect(() => {
    const onBlur = () => clearAllPunchPads();
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("blur", onBlur);
      if (activePunchPointersRef.current.size > 0) {
        activePunchPointersRef.current.clear();
        onSetPunchInFxRef.current("off");
      }
    };
  }, []);

  const lastMidiTimestamp = midi.lastMessage?.timestamp ?? null;
  useEffect(() => {
    if (lastMidiTimestamp === null) return;
    setMidiPulse(true);
    const timer = window.setTimeout(() => setMidiPulse(false), 220);
    return () => window.clearTimeout(timer);
  }, [lastMidiTimestamp]);

  const phraseStep = Math.max(1, Math.min(16, telemetry.phrase_step || 1));
  const phraseBar = Math.floor((phraseStep - 1) / 4) + 1;
  const beatInBar = ((phraseStep - 1) % 4) + 1;
  const barNumber = (telemetry.bar_count || 0) + 1;

  const bands: {
    key: "low" | "mid" | "high";
    shortLabel: string;
    label: string;
    value: number;
    killed: boolean;
    meter: number;
    onValue: (v: number) => void;
    onToggleKill: () => void;
  }[] = [
    {
      key: "low",
      shortLabel: "L",
      label: "LOW",
      value: masterDj.iso_low,
      killed: masterDj.kill_low,
      meter: meterPercent(telemetry.band_low),
      onValue: (v) => onUpdateMasterDj({ iso_low: v }),
      onToggleKill: () => onUpdateMasterDj({ kill_low: !masterDj.kill_low }),
    },
    {
      key: "mid",
      shortLabel: "M",
      label: "MID",
      value: masterDj.iso_mid,
      killed: masterDj.kill_mid,
      meter: meterPercent(telemetry.band_mid),
      onValue: (v) => onUpdateMasterDj({ iso_mid: v }),
      onToggleKill: () => onUpdateMasterDj({ kill_mid: !masterDj.kill_mid }),
    },
    {
      key: "high",
      shortLabel: "H",
      label: "HIGH",
      value: masterDj.iso_high,
      killed: masterDj.kill_high,
      meter: meterPercent(telemetry.band_high),
      onValue: (v) => onUpdateMasterDj({ iso_high: v }),
      onToggleKill: () => onUpdateMasterDj({ kill_high: !masterDj.kill_high }),
    },
  ];

  const activeReleaseLabel =
    RELEASE_MODES.find((m) => m.id === masterDj.release_fx)?.label ?? "OFF";
  const editingScene = editSlot === "A" ? sceneA : sceneB;
  const applyEditedScene = (next: PerformanceScene) => {
    if (editSlot === "A") onSetSceneA(next);
    else onSetSceneB(next);
  };
  const crossfaderPct = Math.round(crossfader * 100);
  const looperPhasePct = Math.max(
    0,
    Math.min(100, Math.round((telemetry.looper_phase || 0) * 100))
  );
  const activeScaleLabel =
    SCALE_OPTIONS.find((opt) => opt.id === scaleLock.scale)?.label ?? "Minor";
  const activeRootLabel = SCALE_ROOT_NOTES[scaleLock.root % 12] ?? "C";
  const activeMoodLabel =
    PARTY_MOOD_PRESETS.find((preset) => scenesEqual(sceneB, preset.scene))?.label ??
    SCENE_PRESETS.find((preset) => scenesEqual(sceneB, preset.scene))?.label ??
    "CUSTOM";

  // XY pad axis binding
  const xyValues =
    xyMode === "filter_reso"
      ? { x: clamp(masterDj.filter, -1, 1), y: clamp(masterDj.filter_resonance, 0, 1) }
      : xyMode === "filter_xfade"
        ? { x: clamp(masterDj.filter, -1, 1), y: clamp(crossfader, 0, 1) }
        : {
            x: clamp(crossfader * 2 - 1, -1, 1),
            y: clamp((controlAll.send + 1) / 2, 0, 1),
          };

  const handleXyChange = (nextX: number, nextY: number) => {
    if (xyMode === "filter_reso") {
      onUpdateMasterDj({ filter: nextX, filter_resonance: nextY });
      return;
    }
    if (xyMode === "filter_xfade") {
      onUpdateMasterDj({ filter: nextX });
      onSetCrossfader(nextY);
      return;
    }
    onSetCrossfader((nextX + 1) / 2);
    onUpdateControlAll({ send: nextY * 2 - 1 });
  };

  const handleXyRelease = () => {
    if (xyMode === "filter_reso") {
      onUpdateMasterDj({ filter: 0, filter_resonance: 0.25 });
      return;
    }
    if (xyMode === "filter_xfade") {
      onUpdateMasterDj({ filter: 0 });
      onSetCrossfader(0);
      return;
    }
    onSetCrossfader(0);
    onUpdateControlAll({ send: 0 });
  };

  const midiButtonLabel =
    midi.status === "unsupported"
      ? "MIDI N/A"
      : midi.status === "connected" || midi.devices.length > 0
        ? `MIDI (${midi.devices.length})`
        : "MIDI";

  const stutterActive =
    heldPunchSet.has("beat_repeat_eighth") || masterDj.punch_in === "beat_repeat_eighth";
  const riserActive =
    heldPunchSet.has("noise_riser") || masterDj.punch_in === "noise_riser";
  const freeze1Active = telemetry.looper_frozen && looper.bars === 1;
  const activeSlotParams = loopSlots[selectedSlot] ?? DEFAULT_LOOP_SLOT_PARAMS;
  const activeSlotLoaded = Boolean(telemetry.loop_slot_loaded?.[selectedSlot]);
  const activeSlotPlaying = Boolean(telemetry.loop_slot_playing?.[selectedSlot]);
  const activeSlotPhase = telemetry.loop_slot_phase?.[selectedSlot] ?? 0;
  const activeSlotPeaks = loopSlotWaveforms[selectedSlot] ?? [];
  const resampleActive = telemetry.resample_slot !== null;
  const resampleRecording = telemetry.resample_recording;
  const resampleProgressPct = Math.round(clamp(telemetry.resample_progress || 0, 0, 1) * 100);

  const handleMicPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    micHoldStartRef.current = performance.now();
    micWasRecordingAtDownRef.current = micRecorder.isRecording;
    if (!micRecorder.isRecording) {
      recTargetSlotRef.current = selectedSlot;
      void micRecorder.startRecording();
    }
  };

  const handleMicPointerUp = () => {
    const startMs = micHoldStartRef.current;
    micHoldStartRef.current = null;
    if (startMs === null) return;
    const heldMs = performance.now() - startMs;
    if (micWasRecordingAtDownRef.current || heldMs >= 350) {
      micRecorder.stopRecording();
    }
  };

  const handleMicPointerCancel = () => {
    micHoldStartRef.current = null;
  };

  const handleResampleButton = (bars: 1 | 2) => {
    const isThisArmed =
      resampleActive &&
      telemetry.resample_slot === selectedSlot &&
      resampleTargetBars === bars;
    if (isThisArmed) {
      onCancelSlotResample();
      return;
    }
    setResampleTargetBars(bars);
    onArmSlotResample(selectedSlot, bars);
  };

  return (
    <section
      ref={panelRef}
      className={`dj-stage-panel is-${stageMode}`}
      aria-label="Master DJ Stage"
    >
      <header className="dj-stage-header">
        <div className="dj-stage-title-group">
          <h2 className="dj-stage-title">Master DJ Stage</h2>

          <div
            className="dj-mode-switcher"
            role="group"
            aria-label="DJ stage view mode"
          >
            <button
              type="button"
              aria-pressed={stageMode === "party"}
              className={`dj-switch-btn ${stageMode === "party" ? "is-active" : ""}`}
              {...createMultiTouchTapProps(() => setStageMode("party"))}
            >
              PARTY
            </button>
            <button
              type="button"
              aria-pressed={stageMode === "sampler"}
              className={`dj-switch-btn is-sampler ${stageMode === "sampler" ? "is-active" : ""}`}
              {...createMultiTouchTapProps(() => setStageMode("sampler"))}
            >
              SAMPLER
            </button>
            <button
              type="button"
              aria-pressed={stageMode === "pro"}
              className={`dj-switch-btn ${stageMode === "pro" ? "is-active" : ""} ${liveClass("dj_mode_pro")}`}
              {...liveUiProps("dj_mode_pro")}
              {...createMultiTouchTapProps(() => setStageMode("pro"))}
            >
              PRO
            </button>
          </div>

          {scaleLock.enabled && (
            <button
              type="button"
              className="dj-stage-badge is-active"
              onClick={() => setStageMode("pro")}
              title="Harmonic Scale Lock activo — clic para ver controles en modo PRO"
              style={{ cursor: "pointer" }}
            >
              <Lock size={10} style={{ marginRight: 4, verticalAlign: "-1px" }} />
              {activeRootLabel} {activeScaleLabel}
            </button>
          )}

          {resampleActive && (
            <span className="dj-stage-badge is-armed">
              {resampleRecording
                ? `REC S${(telemetry.resample_slot ?? 0) + 1} · ${resampleProgressPct}%`
                : `RESAMPLE ARMED · S${(telemetry.resample_slot ?? 0) + 1}`}
            </span>
          )}

          {(stageMode === "pro" || telemetry.punch_in_active) && (
            <span
              className={`dj-stage-badge ${telemetry.punch_in_active ? "is-punch" : ""}`}
            >
              {telemetry.punch_in_active ? "PUNCH ACTIVE" : "PUNCH IDLE"}
            </span>
          )}
          {(stageMode === "pro" || telemetry.release_fx_active) && (
            <span
              className={`dj-stage-badge ${telemetry.release_fx_active ? "is-release" : ""}`}
            >
              {telemetry.release_fx_active ? "RELEASE TAIL" : "RELEASE IDLE"}
            </span>
          )}
          {telemetry.snapback_armed && (
            <span className="dj-stage-badge is-armed">DROP ARMED · BAR 1</span>
          )}
          {telemetry.looper_frozen && (
            <span className="dj-stage-badge is-frozen">
              LOOP FROZEN · {looper.bars}B
            </span>
          )}
        </div>

        <div className="dj-stage-header-actions">
          <button
            type="button"
            aria-pressed={liveKeysEnabled}
            className={`dj-btn dj-keys-btn ${liveKeysEnabled ? "is-active" : ""}`}
            onClick={onToggleLiveKeys}
            title="Toggle live keyboard shortcuts (1-4 stems, Q/W/E/R punch-in, F freeze, D drop, A kill low, S center filter)"
          >
            <Keyboard size={11} /> KEYS
          </button>

          <button
            type="button"
            aria-expanded={midiDrawerOpen}
            className={`dj-btn dj-midi-btn ${
              midiDrawerOpen ? "is-open" : ""
            } ${midi.status === "connected" ? "is-connected" : ""} ${
              midi.status === "unsupported" || midi.status === "denied" ? "is-muted" : ""
            }`}
            onClick={() => setMidiDrawerOpen((open) => !open)}
            title={formatMidiStatusText(midi.status, midi.devices.length)}
          >
            <Cable size={11} />
            <span>{midiButtonLabel}</span>
            <span
              className={`dj-midi-led ${
                midiPulse
                  ? "is-pulse"
                  : midi.status === "connected"
                    ? "is-ready"
                    : ""
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            className="dj-btn is-reset"
            onClick={() => {
              activePunchPointersRef.current.clear();
              syncHeldPunch();
              onReset();
            }}
            title="Reset isolator, filter, punch-in, and release FX to neutral"
          >
            <RotateCcw size={11} /> RESET DJ
          </button>
          <button
            type="button"
            className="dj-btn"
            onClick={onClose}
            aria-label="Close Master DJ Stage"
          >
            <X size={12} /> CLOSE
          </button>
        </div>
      </header>

      {/* COLLAPSIBLE MIDI LEARN DRAWER */}
      {midiDrawerOpen && (
        <div
          className="dj-midi-drawer"
          role="region"
          aria-label="MIDI Learn Settings"
        >
          <div className="dj-midi-drawer-head">
            <div className="dj-midi-status-group">
              <span className={`dj-midi-status-pill is-${midi.status}`}>
                {midi.status.toUpperCase()}
              </span>
              <span className="dj-midi-status-text">
                {formatMidiStatusText(midi.status, midi.devices.length)}
              </span>
              {midi.devices.length > 0 && (
                <span className="dj-midi-devices">
                  {midi.devices.map((d) => d.name).join(" · ")}
                </span>
              )}
            </div>

            <div className="dj-midi-drawer-actions">
              <span
                className={`dj-midi-last-msg ${midiPulse ? "is-pulse" : ""}`}
                title="Last received MIDI message"
              >
                {formatLastMidiMessage(midi.lastMessage)}
              </span>
              {(midi.status === "idle" ||
                midi.status === "denied" ||
                midi.status === "error") && (
                <button
                  type="button"
                  className="dj-btn dj-midi-connect-btn"
                  onClick={() => void midi.connect()}
                >
                  {midi.status === "idle" ? "CONNECT" : "RETRY"}
                </button>
              )}
              <button
                type="button"
                className="dj-btn"
                onClick={() => midi.resetMapping()}
              >
                RESET DEFAULTS
              </button>
            </div>
          </div>

          <div className="dj-midi-grid">
            {MIDI_TARGETS.map((target) => {
              const binding = midi.mapping[target.id];
              const isLearning = midi.learningTarget === target.id;
              return (
                <div
                  key={target.id}
                  className={`dj-midi-row ${isLearning ? "is-learning" : ""}`}
                >
                  <span className="dj-midi-target-label">{target.label}</span>
                  <span
                    className={`dj-midi-binding-badge ${binding ? "is-bound" : ""}`}
                  >
                    {formatMidiBinding(binding)}
                  </span>
                  <button
                    type="button"
                    aria-pressed={isLearning}
                    className={`dj-midi-learn-btn ${isLearning ? "is-learning" : ""}`}
                    onClick={() => {
                      if (isLearning) {
                        midi.cancelLearn();
                      } else {
                        midi.startLearn(target.id);
                      }
                    }}
                  >
                    {isLearning ? "WAIT..." : "LEARN"}
                  </button>
                  <button
                    type="button"
                    className="dj-midi-clear-btn"
                    disabled={!binding}
                    aria-label={`Clear ${target.label} MIDI binding`}
                    onClick={() => midi.clearBinding(target.id)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ZONE 1 (SHARED TOP): PHRASE METER + 3-BAND OUTPUT METERS */}
      <div className={`dj-phrase-row ${stageMode !== "pro" ? "is-party" : ""}`}>
        <div className="dj-card dj-phrase-card">
          <div className="dj-card-head">
            <span className="dj-card-label">
              {stageMode !== "pro" ? "Phrase" : "Phrase Meter (4 Bars × 4 Beats)"}
            </span>
            <span className="dj-card-readout">
              BAR {barNumber} · PHR {phraseBar}/4 · BEAT {beatInBar}/4
            </span>
          </div>
          <div className="dj-phrase-bars" role="group" aria-label="16-beat phrase meter">
            {[0, 1, 2, 3].map((barIdx) => (
              <div
                key={barIdx}
                className={`dj-phrase-bar-group ${barIdx === 3 ? "is-turnaround" : ""}`}
              >
                {[1, 2, 3, 4].map((beatOffset) => {
                  const beat = barIdx * 4 + beatOffset;
                  const isActive = beat === phraseStep;
                  const isPassed = beat < phraseStep;
                  const isDownbeat = beatOffset === 1;
                  return (
                    <div
                      key={beat}
                      className={[
                        "dj-beat-cell",
                        isDownbeat ? "is-downbeat" : "",
                        isPassed ? "is-passed" : "",
                        isActive ? "is-active" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-current={isActive ? "step" : undefined}
                    >
                      {isActive && telemetry.playing && (
                        <span
                          className="dj-beat-phase"
                          style={{ transform: `scaleX(${telemetry.beat_phase})` }}
                        />
                      )}
                      <span className="dj-beat-num">{beat}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="dj-card dj-meters-card">
          <div className="dj-card-head">
            <span className="dj-card-label">
              {stageMode !== "pro" ? "Energy" : "3-Band Output"}
            </span>
            <span className="dj-card-readout">
              {stageMode !== "pro" ? "L / M / H" : "24 dB/oct"}
            </span>
          </div>
          <div className="dj-meters">
            {bands.map((band) => (
              <div className="dj-meter-row" key={band.key}>
                <span className="dj-meter-name">
                  {stageMode !== "pro" ? band.shortLabel : band.label}
                </span>
                <div className="dj-meter-track" aria-label={`${band.label} output level`}>
                  <div
                    className={`dj-meter-fill is-${band.key}`}
                    style={{ width: `${band.meter}%` }}
                  />
                </div>
                <span className="dj-meter-pct">{band.meter}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ================================================================
          PARTY VIEW — 5 CALM, TACTILE CLUB-BOOTH ZONES
          ================================================================ */}
      {stageMode === "party" ? (
        <div className="dj-party-layout">
          <div className="dj-party-main-grid">
            {/* ZONE 2: INTERACTIVE XY PERFORMANCE PAD */}
            <div className="dj-card dj-party-xy-card">
              <div className="dj-card-head">
                <span className="dj-card-label">XY Expression Pad</span>
                <span className="dj-card-readout">
                  {xyHold ? "LOCKED" : "SPRING BACK"}
                </span>
              </div>
              <XyPerformancePad
                mode={xyMode}
                onModeChange={setXyMode}
                hold={xyHold}
                onHoldChange={setXyHold}
                x={xyValues.x}
                y={xyValues.y}
                onChange={handleXyChange}
                onRelease={handleXyRelease}
              />
            </div>

            {/* RIGHT COLUMN: ZONE 3 + ZONE 4 */}
            <div className="dj-party-right-col">
              {/* ZONE 3: MOOD CROSSFADER A<->B + QUICK KILL LOW */}
              <div className="dj-card dj-party-mood-card">
                <div className="dj-card-head">
                  <span className="dj-card-label">Mood Crossfader</span>
                  <span className="dj-card-readout">B · {activeMoodLabel}</span>
                </div>

                <div className="dj-party-mood-grid" role="group" aria-label="Scene B moods">
                  {PARTY_MOOD_PRESETS.map((preset) => {
                    const isSelected = scenesEqual(sceneB, preset.scene);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        className={`dj-party-mood-btn ${isSelected ? "is-active" : ""}`}
                        {...createMultiTouchTapProps(() => onSetSceneB({ ...preset.scene }))}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="dj-party-xfade-row">
                  <div className="dj-crossfader-block">
                    <div className="dj-crossfader-labels">
                      <span className={crossfader < 0.05 ? "is-focus-a" : ""}>A</span>
                      <span className="dj-card-readout">MORPH {crossfaderPct}%</span>
                      <span className={crossfader > 0.95 ? "is-focus-b" : ""}>B</span>
                    </div>
                    <DjFader
                      variant="crossfader"
                      accent="orange"
                      min={0}
                      max={1}
                      defaultValue={0}
                      detentValue={0.5}
                      value={crossfader}
                      ariaLabel="Mood crossfader A to B"
                      formatValue={(v) => `MORPH ${Math.round(v * 100)}%`}
                      onChange={onSetCrossfader}
                      title="Drag to morph A to B · pull down for FINE 4× · double-tap to reset to A"
                    />
                  </div>

                  <button
                    type="button"
                    aria-pressed={masterDj.kill_low}
                    className={`dj-party-kill-pill ${masterDj.kill_low ? "is-active" : ""}`}
                    {...createInstantPressProps(() =>
                      onUpdateMasterDj({ kill_low: !masterDj.kill_low })
                    )}
                  >
                    <span>KILL LOW</span>
                    {liveKeysEnabled && <kbd className="dj-keycap">A</kbd>}
                  </button>
                </div>
              </div>

              {/* ZONE 4: 4 BIG ACTION PADS (2x2 GRID) */}
              <div className="dj-card dj-party-actions-card">
                <div className="dj-card-head">
                  <span className="dj-card-label">Action Pads</span>
                  <span className="dj-card-readout">Hold or Tap</span>
                </div>

                <div className="dj-party-action-grid">
                  <button
                    type="button"
                    aria-pressed={stutterActive}
                    className={`dj-party-pad is-hold-pad ${stutterActive ? "is-punch-active" : ""}`}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      if (e.pointerType === "mouse" && e.button !== 0) return;
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore capture errors on synthetic pointer events.
                      }
                      engagePad(e.pointerId, "beat_repeat_eighth");
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                      } catch {
                        // Ignore capture errors on synthetic pointer events.
                      }
                      releasePadPointer(e.pointerId);
                    }}
                    onPointerCancel={(e) => releasePadPointer(e.pointerId)}
                  >
                    {liveKeysEnabled && <kbd className="dj-keycap">Q</kbd>}
                    <span className="dj-party-pad-title">STUTTER 1/8</span>
                    <span className="dj-party-pad-sub">HOLD</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={riserActive}
                    className={`dj-party-pad is-hold-pad ${riserActive ? "is-punch-active" : ""}`}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      if (e.pointerType === "mouse" && e.button !== 0) return;
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // Ignore capture errors on synthetic pointer events.
                      }
                      engagePad(e.pointerId, "noise_riser");
                    }}
                    onPointerUp={(e) => {
                      try {
                        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                      } catch {
                        // Ignore capture errors on synthetic pointer events.
                      }
                      releasePadPointer(e.pointerId);
                    }}
                    onPointerCancel={(e) => releasePadPointer(e.pointerId)}
                  >
                    {liveKeysEnabled && <kbd className="dj-keycap">R</kbd>}
                    <span className="dj-party-pad-title">RISER</span>
                    <span className="dj-party-pad-sub">HOLD</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={freeze1Active}
                    className={`dj-party-pad is-freeze ${freeze1Active ? "is-freeze-active" : ""}`}
                    {...createInstantPressProps(() => onToggleTransitionFreeze(1))}
                  >
                    {liveKeysEnabled && <kbd className="dj-keycap">F</kbd>}
                    <span className="dj-party-pad-title">
                      <Snowflake size={14} /> FREEZE 1B
                    </span>
                    <span className="dj-party-pad-sub">
                      {freeze1Active ? "FROZEN" : "TOGGLE"}
                    </span>
                    <span className="dj-slot-phase-track" aria-hidden="true">
                      <span
                        className={`dj-slot-phase-fill is-freeze ${freeze1Active ? "is-playing" : ""}`}
                        style={{ width: `${freeze1Active ? looperPhasePct : 0}%` }}
                      />
                    </span>
                  </button>

                  <div className="dj-party-drop-wrap">
                    <button
                      type="button"
                      aria-pressed={telemetry.snapback_armed}
                      className={`dj-party-pad is-hero-drop ${
                        telemetry.snapback_armed ? "is-armed" : ""
                      }`}
                      {...createInstantPressProps(() => {
                        if (telemetry.snapback_armed) {
                          onCancelDropSnapback();
                        } else {
                          onArmDropSnapback(true, masterDj.release_fx);
                        }
                      })}
                    >
                      {liveKeysEnabled && <kbd className="dj-keycap">D</kbd>}
                      <span className="dj-party-pad-title">
                        <Target size={14} />
                        {telemetry.snapback_armed ? "CANCEL DROP" : "DROP BAR 1"}
                      </span>
                      <span className="dj-party-pad-sub">
                        {telemetry.snapback_armed ? "ARMED" : "RESET ON 1"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="dj-party-now-btn"
                      {...createInstantPressProps(() => {
                        activePunchPointersRef.current.clear();
                        syncHeldPunch();
                        onArmDropSnapback(false, masterDj.release_fx);
                      })}
                      title="Snap back to clean state immediately"
                    >
                      <Zap size={12} /> NOW
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ZONE 5: 4 MINIMALIST LAYER / STEM PADS */}
          <div
            className="dj-party-stems-strip"
            role="region"
            aria-label="Stem Layer Pads"
          >
            {Array.from({ length: NUM_LOOP_SLOTS }, (_, i) => {
              const presetMeta = LOOP_PRESET_CHIPS[i];
              const loaded = Boolean(telemetry.loop_slot_loaded?.[i]);
              const playing = Boolean(telemetry.loop_slot_playing?.[i]);
              const queued = Boolean(telemetry.loop_slot_queued?.[i]);
              const phasePct = Math.max(
                0,
                Math.min(100, Math.round((telemetry.loop_slot_phase?.[i] || 0) * 100))
              );
              const label = loopSlotLabels[i] ?? presetMeta.fullLabel;

              const statusText =
                playing && queued
                  ? "STOP 1"
                  : playing
                    ? "PLAYING"
                    : queued
                      ? "BAR 1"
                      : loaded
                        ? "READY"
                        : "TAP TO LOAD";
              const statusClass =
                playing && queued
                  ? "is-queued"
                  : playing
                    ? "is-playing"
                    : queued
                      ? "is-queued"
                      : loaded
                        ? "is-ready"
                        : "is-empty";

              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={playing}
                  className={`dj-party-stem-pad ${statusClass}`}
                  {...createInstantPressProps(() => onSmartTriggerSlot(i))}
                >
                  <span className="dj-party-stem-top">
                    <span className="dj-party-stem-name">
                      {presetMeta.shortLabel}
                    </span>
                    <span className={`dj-slot-status ${statusClass}`}>
                      {statusText}
                    </span>
                  </span>
                  <span className="dj-party-stem-label" title={label}>
                    {label}
                  </span>
                  {liveKeysEnabled && (
                    <kbd className="dj-keycap dj-stem-keycap">{i + 1}</kbd>
                  )}
                  <span className="dj-slot-phase-track" aria-hidden="true">
                    <span
                      className={`dj-slot-phase-fill ${playing ? "is-playing" : ""}`}
                      style={{ width: `${playing ? phasePct : 0}%` }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : stageMode === "sampler" ? (
        /* ================================================================
           SAMPLER VIEW — LIVE CAPTURE, RESAMPLING, TRIM & PITCH PLAY
           ================================================================ */
        <div className="dj-sampler-layout">
          {/* 1. 4-SLOT SELECTOR BAR */}
          <div
            className="dj-sampler-slots-bar"
            role="tablist"
            aria-label="Sampler slot selector"
          >
            {Array.from({ length: NUM_LOOP_SLOTS }, (_, i) => {
              const loaded = Boolean(telemetry.loop_slot_loaded?.[i]);
              const playing = Boolean(telemetry.loop_slot_playing?.[i]);
              const queued = Boolean(telemetry.loop_slot_queued?.[i]);
              const phasePct = Math.max(
                0,
                Math.min(100, Math.round((telemetry.loop_slot_phase?.[i] || 0) * 100))
              );
              const isSelected = selectedSlot === i;
              const isResamplingHere = resampleActive && telemetry.resample_slot === i;
              const label = loopSlotLabels[i] ?? (loaded ? "Loaded Audio" : "Empty");

              return (
                <div
                  key={i}
                  role="tab"
                  tabIndex={0}
                  aria-selected={isSelected}
                  className={[
                    "dj-sampler-slot-card",
                    isSelected ? "is-selected" : "",
                    playing ? "is-playing" : "",
                    queued ? "is-queued" : "",
                    isResamplingHere ? "is-resampling" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setSelectedSlot(i)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedSlot(i);
                    }
                  }}
                >
                  <div className="dj-sampler-slot-top">
                    <span className="dj-sampler-slot-id">SLOT {i + 1}</span>
                    <button
                      type="button"
                      disabled={!loaded}
                      aria-label={`${playing ? "Stop" : "Play"} slot ${i + 1}`}
                      className={`dj-sampler-slot-play ${playing ? "is-playing" : ""} ${
                        queued ? "is-queued" : ""
                      }`}
                      {...createInstantPressProps(
                        () => {
                          setSelectedSlot(i);
                          if (playing || queued) {
                            onStopLoopSlot(i, false);
                          } else {
                            onTriggerLoopSlot(i);
                          }
                        },
                        { disabled: !loaded, stopPropagation: true }
                      )}
                    >
                      {playing ? <Square size={11} /> : <Play size={11} />}
                    </button>
                  </div>
                  <div className="dj-sampler-slot-label" title={label}>
                    {isResamplingHere
                      ? resampleRecording
                        ? `REC ${resampleProgressPct}%`
                        : "ARMED..."
                      : label}
                  </div>
                  <span className="dj-slot-phase-track" aria-hidden="true">
                    <span
                      className={`dj-slot-phase-fill ${
                        isResamplingHere ? "is-resample" : playing ? "is-playing" : ""
                      }`}
                      style={{
                        width: `${isResamplingHere ? resampleProgressPct : playing ? phasePct : 0}%`,
                      }}
                    />
                  </span>
                </div>
              );
            })}
          </div>

          {/* 2. CAPTURE BAR */}
          <div className="dj-card dj-sampler-capture-card">
            <div className="dj-sampler-capture-row">
              <button
                type="button"
                aria-pressed={micRecorder.isRecording}
                className={`dj-mic-rec-btn ${micRecorder.isRecording ? "is-recording" : ""} ${
                  !micRecorder.supported ? "is-unsupported" : ""
                }`}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={handleMicPointerDown}
                onPointerUp={handleMicPointerUp}
                onPointerCancel={handleMicPointerCancel}
                onClick={(e) => {
                  // Keyboard activation (detail === 0) toggles cleanly without double-firing pointer events.
                  if (e.detail !== 0) return;
                  if (micRecorder.isRecording) {
                    micRecorder.stopRecording();
                  } else {
                    recTargetSlotRef.current = selectedSlot;
                    void micRecorder.startRecording();
                  }
                }}
                title="Tap to start/stop, or hold to record microphone into selected slot (8s max)"
              >
                <span className="dj-mic-rec-main">
                  <Mic size={15} />
                  <span>{micRecorder.isRecording ? "STOP REC" : "MIC REC"}</span>
                </span>
                <span className="dj-mic-rec-timer">
                  {micRecorder.isRecording
                    ? `${micRecorder.durationSec.toFixed(1)}s / 8.0s`
                    : "TAP OR HOLD"}
                </span>
                {micRecorder.isRecording && (
                  <span className="dj-mic-level-track" aria-hidden="true">
                    <span
                      className="dj-mic-level-fill"
                      style={{ width: `${Math.round(micRecorder.inputLevel * 100)}%` }}
                    />
                  </span>
                )}
              </button>

              {([1, 2] as const).map((bars) => {
                const isThisResample =
                  resampleActive &&
                  telemetry.resample_slot === selectedSlot &&
                  resampleTargetBars === bars;
                return (
                  <button
                    key={bars}
                    type="button"
                    aria-pressed={isThisResample}
                    className={`dj-resample-btn ${
                      isThisResample
                        ? resampleRecording
                          ? "is-recording"
                          : "is-armed"
                        : ""
                    }`}
                    {...createMultiTouchTapProps(() => handleResampleButton(bars))}
                    title={
                      isThisResample
                        ? "Click to cancel resample"
                        : `Resample ${bars} bar${bars > 1 ? "s" : ""} of live master output into Slot ${selectedSlot + 1}`
                    }
                  >
                    <span className="dj-resample-main">
                      <Radio size={13} />
                      <span>RESAMPLE {bars}B</span>
                    </span>
                    <span className="dj-resample-sub">
                      {isThisResample
                        ? resampleRecording
                          ? `REC ${resampleProgressPct}%`
                          : "BAR 1 · TAP CANCEL"
                        : `SLOT ${selectedSlot + 1}`}
                    </span>
                    {isThisResample && (
                      <span className="dj-slot-phase-track" aria-hidden="true">
                        <span
                          className="dj-slot-phase-fill is-resample"
                          style={{ width: `${resampleProgressPct}%` }}
                        />
                      </span>
                    )}
                  </button>
                );
              })}

              <input
                ref={samplerFileInputRef}
                type="file"
                accept="audio/*"
                className="dj-slot-file-input"
                aria-label={`Upload audio file to sampler slot ${selectedSlot + 1}`}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void onLoadLoopSlotFile(selectedSlot, file);
                  }
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className="dj-sampler-util-btn"
                onClick={() => samplerFileInputRef.current?.click()}
              >
                <Upload size={13} /> LOAD
              </button>
              <button
                type="button"
                className="dj-sampler-util-btn is-clear"
                disabled={!activeSlotLoaded && !loopSlotLabels[selectedSlot]}
                onClick={() => onClearLoopSlot(selectedSlot)}
              >
                <Trash2 size={13} /> CLR
              </button>
            </div>

            <div className="dj-sampler-presets-row">
              <span className="dj-sampler-mini-label">PRESETS</span>
              <div className="dj-sampler-preset-chips">
                {LOOP_PRESET_CHIPS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`dj-slot-chip dj-sampler-chip ${
                      loopSlotLabels[selectedSlot] === preset.fullLabel ? "is-active" : ""
                    }`}
                    onClick={() => onLoadBuiltinLoopSlot(selectedSlot, preset.id)}
                  >
                    {preset.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {micRecorder.error && (
              <div className="dj-mic-error-banner" role="alert">
                <span>{micRecorder.error}</span>
                <button
                  type="button"
                  className="dj-mic-error-close"
                  aria-label="Dismiss microphone error"
                  onClick={micRecorder.clearError}
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>

          {/* 3. INTERACTIVE WAVEFORM & TRIM */}
          <div className="dj-card dj-sampler-wf-card">
            <div className="dj-card-head">
              <span className="dj-card-label">
                Slot {selectedSlot + 1} Waveform &amp; Trim
              </span>
              <div className="dj-sampler-wf-head-right">
                <span className="dj-card-readout">
                  {loopSlotLabels[selectedSlot] ?? "EMPTY"}
                </span>
                <button
                  type="button"
                  disabled={!activeSlotLoaded}
                  aria-pressed={activeSlotPlaying}
                  aria-label={`${activeSlotPlaying ? "Stop" : "Play"} selected slot ${selectedSlot + 1}`}
                  className={`dj-sampler-audition-btn ${activeSlotPlaying ? "is-playing" : ""}`}
                  {...createInstantPressProps(
                    () => {
                      const queued = Boolean(telemetry.loop_slot_queued?.[selectedSlot]);
                      if (activeSlotPlaying || queued) {
                        onStopLoopSlot(selectedSlot, true);
                      } else {
                        onTriggerLoopSlot(selectedSlot);
                      }
                    },
                    { disabled: !activeSlotLoaded }
                  )}
                >
                  {activeSlotPlaying ? <Square size={12} /> : <Play size={12} />}
                  <span>{activeSlotPlaying ? "STOP" : "PLAY"}</span>
                </button>
              </div>
            </div>
            <SamplerWaveform
              peaks={activeSlotPeaks}
              startNorm={activeSlotParams.start_norm}
              endNorm={activeSlotParams.end_norm}
              phase={activeSlotPhase}
              playing={activeSlotPlaying}
              reverse={activeSlotParams.reverse}
              loaded={activeSlotLoaded}
              onChangeStart={(value) =>
                onUpdateLoopSlotParams(selectedSlot, { start_norm: value })
              }
              onChangeEnd={(value) =>
                onUpdateLoopSlotParams(selectedSlot, { end_norm: value })
              }
            />
          </div>

          {/* 4. SCULPT STRIP */}
          <div className="dj-card dj-sampler-sculpt-card">
            <div className="dj-sampler-sculpt-grid">
              <div className="dj-sampler-knobs-row">
                <div className="dj-sampler-knob-cell">
                  <Knob
                    label="PITCH"
                    value={activeSlotParams.pitch_semitones}
                    min={-12}
                    max={12}
                    defaultValue={0}
                    collar="orange"
                    variant="halo"
                    formatValue={formatPitchSemitones}
                    onChange={(v) =>
                      onUpdateLoopSlotParams(selectedSlot, { pitch_semitones: v })
                    }
                    title="Slot pitch shift (-12 to +12 semitones · double-tap = 0 st)"
                  />
                  <span className="dj-knob-readout">
                    {formatPitchSemitones(activeSlotParams.pitch_semitones)}
                  </span>
                </div>

                <div className="dj-sampler-knob-cell">
                  <Knob
                    label="DRIVE"
                    value={activeSlotParams.drive}
                    min={0}
                    max={1}
                    defaultValue={0}
                    collar="orange"
                    variant="halo"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onUpdateLoopSlotParams(selectedSlot, { drive: v })
                    }
                    title="Vocal punch / soft-saturation boost (0% to 100% · double-tap = 0%)"
                  />
                  <span className="dj-knob-readout">
                    {Math.round(activeSlotParams.drive * 100)}%
                  </span>
                </div>

                <div className="dj-sampler-knob-cell is-filter">
                  <Knob
                    label="FILTER"
                    value={activeSlotParams.filter}
                    min={-1}
                    max={1}
                    defaultValue={0}
                    collar="none"
                    variant="halo"
                    formatValue={formatSlotFilterReadout}
                    onChange={(v) =>
                      onUpdateLoopSlotParams(selectedSlot, { filter: v })
                    }
                    title="Per-slot bipolar DJ filter (LPF left · FLAT center · HPF right · double-tap = FLAT)"
                  />
                  <span className="dj-knob-readout">
                    {formatSlotFilterReadout(activeSlotParams.filter)}
                  </span>
                </div>

                <div className="dj-sampler-knob-cell is-fx-send">
                  <Knob
                    label="FX SEND"
                    value={activeSlotParams.fx_send}
                    min={0}
                    max={1}
                    defaultValue={0}
                    collar="none"
                    variant="halo"
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onUpdateLoopSlotParams(selectedSlot, { fx_send: v })
                    }
                    title="Send slot stereo output to T-8 delay and reverb (0% to 100% · double-tap = 0%)"
                  />
                  <span className="dj-knob-readout">
                    {Math.round(activeSlotParams.fx_send * 100)}%
                  </span>
                </div>
              </div>

              <div className="dj-sampler-toggles-grid">
                <div className="dj-sampler-pill-group" role="group" aria-label="Pitch mode">
                  <button
                    type="button"
                    aria-pressed={activeSlotParams.pitch_mode === "varispeed"}
                    className={`dj-sampler-toggle-btn ${
                      activeSlotParams.pitch_mode === "varispeed" ? "is-active-cyan" : ""
                    }`}
                    {...createMultiTouchTapProps(() =>
                      onUpdateLoopSlotParams(selectedSlot, { pitch_mode: "varispeed" })
                    )}
                  >
                    VARISPEED
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeSlotParams.pitch_mode === "time_stretch"}
                    className={`dj-sampler-toggle-btn ${
                      activeSlotParams.pitch_mode === "time_stretch" ? "is-active-cyan" : ""
                    }`}
                    {...createMultiTouchTapProps(() =>
                      onUpdateLoopSlotParams(selectedSlot, { pitch_mode: "time_stretch" })
                    )}
                  >
                    SYNC
                  </button>
                </div>

                <button
                  type="button"
                  aria-pressed={activeSlotParams.reverse}
                  className={`dj-sampler-toggle-btn ${
                    activeSlotParams.reverse ? "is-active-amber" : ""
                  }`}
                  {...createMultiTouchTapProps(() =>
                    onUpdateLoopSlotParams(selectedSlot, {
                      reverse: !activeSlotParams.reverse,
                    })
                  )}
                >
                  REV
                </button>

                <button
                  type="button"
                  aria-pressed={activeSlotParams.one_shot}
                  className={`dj-sampler-toggle-btn ${
                    activeSlotParams.one_shot ? "is-active-amber" : ""
                  }`}
                  {...createMultiTouchTapProps(() =>
                    onUpdateLoopSlotParams(selectedSlot, {
                      one_shot: !activeSlotParams.one_shot,
                    })
                  )}
                >
                  {activeSlotParams.one_shot ? "1-SHOT" : "LOOP"}
                </button>

                <button
                  type="button"
                  aria-pressed={activeSlotParams.quantized_launch}
                  className={`dj-sampler-toggle-btn ${
                    activeSlotParams.quantized_launch ? "is-active-cyan" : "is-active-amber"
                  }`}
                  {...createMultiTouchTapProps(() =>
                    onUpdateLoopSlotParams(selectedSlot, {
                      quantized_launch: !activeSlotParams.quantized_launch,
                    })
                  )}
                >
                  {activeSlotParams.quantized_launch ? "QUANT" : "NOW"}
                </button>

                <button
                  type="button"
                  aria-pressed={activeSlotParams.muted}
                  className={`dj-sampler-toggle-btn ${
                    activeSlotParams.muted ? "is-muted" : ""
                  }`}
                  {...createMultiTouchTapProps(() =>
                    onUpdateLoopSlotParams(selectedSlot, {
                      muted: !activeSlotParams.muted,
                    })
                  )}
                >
                  <VolumeX size={11} /> MUTE
                </button>
              </div>

              <div className="dj-sampler-faders">
                <div className="dj-slot-slider-row">
                  <span className="dj-ctrl-name">LVL</span>
                  <DjFader
                    variant="default"
                    accent="emerald"
                    min={0}
                    max={3.0}
                    defaultValue={DEFAULT_LOOP_SLOT_PARAMS.level}
                    detentValue={1.0}
                    value={activeSlotParams.level}
                    ariaLabel={`Sampler slot ${selectedSlot + 1} level`}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onUpdateLoopSlotParams(selectedSlot, { level: v })
                    }
                    title="Slot level (0–300% · detent at 100% · pull down for FINE 4× · double-tap = 85%)"
                  />
                  <span className="dj-band-val">
                    {Math.round(activeSlotParams.level * 100)}%
                  </span>
                </div>
                <div className="dj-slot-slider-row">
                  <span className="dj-ctrl-name">SC</span>
                  <DjFader
                    variant="default"
                    accent="amber"
                    min={0}
                    max={1}
                    defaultValue={DEFAULT_LOOP_SLOT_PARAMS.sidechain}
                    value={activeSlotParams.sidechain}
                    ariaLabel={`Sampler slot ${selectedSlot + 1} sidechain ducking`}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onUpdateLoopSlotParams(selectedSlot, { sidechain: v })
                    }
                    title="Sidechain ducking · pull down for FINE 4× · double-tap = 50%"
                  />
                  <span className="dj-band-val">
                    {Math.round(activeSlotParams.sidechain * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 5. SCALE-LOCKED PITCH PLAY PAD GRID */}
          <PitchPlayPadGrid
            scaleLock={scaleLock}
            loaded={activeSlotLoaded}
            onNoteOn={(semitones) => onTriggerSlotPitchNote(selectedSlot, semitones)}
            onNoteOff={() => onReleaseSlotPitchNote(selectedSlot)}
            onUpdateScaleLock={onUpdateScaleLock}
          />
        </div>
      ) : (
        /* ================================================================
           PRO VIEW — FULL PHASE 1–3 CONTROLS
           ================================================================ */
        <>
          {/* ROW 1: PHASE 1 MASTER DJ CONTROLS */}
          <div className="dj-controls-grid">
            {/* 3-Band Isolator */}
            <div className={`dj-card ${liveClass("dj_isolator")}`} {...liveUiProps("dj_isolator")}>
              <div className="dj-card-head">
                <span className="dj-card-label">3-Band DJ Isolator</span>
                <span className="dj-card-readout">dbl-tap = 100%</span>
              </div>
              <div className="dj-iso-strip">
                {bands.map((band) => {
                  const collar =
                    band.key === "low"
                      ? "orange"
                      : band.key === "mid"
                        ? "yellow"
                        : "white";
                  return (
                    <div className="dj-iso-col" key={band.key}>
                      <div
                        className={`dj-iso-knob-wrap ${
                          band.killed ? "is-killed" : ""
                        }`}
                      >
                        <Knob
                          label={band.label}
                          value={band.value}
                          min={0}
                          max={2}
                          defaultValue={1}
                          collar={collar}
                          variant="halo"
                          formatValue={(v) => `${Math.round(v * 100)}%`}
                          onChange={band.onValue}
                          title={`${band.label} isolator gain (drag · Shift fine · double-tap = 100%)`}
                        />
                      </div>
                      <span
                        className={`dj-iso-val ${
                          band.killed ? "is-killed" : ""
                        }`}
                      >
                        {band.killed
                          ? "KILLED"
                          : `${Math.round(band.value * 100)}%`}
                      </span>
                      <button
                        type="button"
                        aria-pressed={band.killed}
                        className={`dj-kill-btn ${band.killed ? "is-active" : ""} ${
                          band.key === "low" ? liveClass("dj_iso_low_kill") : ""
                        }`}
                        {...(band.key === "low" ? liveUiProps("dj_iso_low_kill") : {})}
                        {...createInstantPressProps(band.onToggleKill)}
                      >
                        KILL
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Master Bipolar Filter */}
            <div
              className={`dj-card ${liveClass("dj_master_filter")}`}
              {...liveUiProps("dj_master_filter")}
            >
              <div className="dj-card-head">
                <span className="dj-card-label">Master Bipolar Filter</span>
                <span className="dj-card-readout">
                  {formatFilterReadout(masterDj.filter)}
                </span>
              </div>
              <div className="dj-filter-block">
                <div className="dj-filter-knobs">
                  <div className="dj-knob-cell">
                    <Knob
                      label="FILTER"
                      value={masterDj.filter}
                      min={-1}
                      max={1}
                      defaultValue={0}
                      collar="orange"
                      variant="halo"
                      formatValue={formatFilterReadout}
                      onChange={(v) => onUpdateMasterDj({ filter: v })}
                      title="Master bipolar filter (LPF left · HPF right · double-tap = center)"
                    />
                    <span className="dj-knob-readout">
                      {formatFilterReadout(masterDj.filter)}
                    </span>
                  </div>
                  <div className="dj-knob-cell">
                    <Knob
                      label="RESO"
                      value={masterDj.filter_resonance}
                      min={0}
                      max={1}
                      defaultValue={0.25}
                      collar="white"
                      variant="halo"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) =>
                        onUpdateMasterDj({ filter_resonance: v })
                      }
                      title="Master filter resonance (double-tap = 25%)"
                    />
                    <span className="dj-knob-readout">
                      {Math.round(masterDj.filter_resonance * 100)}%
                    </span>
                  </div>
                </div>
                <div className="dj-filter-axis">
                  <span>LPF -1.0</span>
                  <span>BYPASS</span>
                  <span>HPF +1.0</span>
                </div>
                <button
                  type="button"
                  className="dj-btn dj-filter-center-btn"
                  onClick={() => onUpdateMasterDj({ filter: 0 })}
                >
                  CENTER
                </button>
              </div>
            </div>

            {/* Momentary Punch-in FX */}
            <div
              className={`dj-card ${liveClass("dj_punch_in")}`}
              {...liveUiProps("dj_punch_in")}
            >
              <div className="dj-card-head">
                <span className="dj-card-label">Punch-in FX</span>
                <span className="dj-card-readout">Hold to engage</span>
              </div>
              <div className="dj-punch-grid">
                {PUNCH_IN_PADS.map((pad) => {
                  const isActive =
                    heldPunchSet.has(pad.id) || masterDj.punch_in === pad.id;
                  return (
                    <button
                      key={pad.id}
                      type="button"
                      aria-pressed={isActive}
                      className={`dj-punch-pad ${isActive ? "is-active" : ""}`}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        if (e.pointerType === "mouse" && e.button !== 0) return;
                        e.preventDefault();
                        try {
                          e.currentTarget.setPointerCapture?.(e.pointerId);
                        } catch {
                          // Ignore capture errors on synthetic pointer events.
                        }
                        engagePad(e.pointerId, pad.id);
                      }}
                      onPointerUp={(e) => {
                        try {
                          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                            e.currentTarget.releasePointerCapture(e.pointerId);
                          }
                        } catch {
                          // Ignore capture errors on synthetic pointer events.
                        }
                        releasePadPointer(e.pointerId);
                      }}
                      onPointerCancel={(e) => releasePadPointer(e.pointerId)}
                    >
                      {pad.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Release FX */}
            <div
              className={`dj-card ${liveClass("dj_release_fx")}`}
              {...liveUiProps("dj_release_fx")}
            >
              <div className="dj-card-head">
                <span className="dj-card-label">Release FX</span>
                <span className="dj-card-readout">{activeReleaseLabel}</span>
              </div>
              <div
                className="dj-release-modes"
                role="radiogroup"
                aria-label="Armed release FX mode"
              >
                {RELEASE_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    role="radio"
                    aria-checked={masterDj.release_fx === mode.id}
                    className={`dj-mode-btn ${
                      masterDj.release_fx === mode.id ? "is-active" : ""
                    }`}
                    onClick={() => onUpdateMasterDj({ release_fx: mode.id })}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="dj-btn dj-trigger-btn"
                disabled={masterDj.release_fx === "off"}
                onClick={() => onTriggerReleaseFx(masterDj.release_fx)}
              >
                <Zap size={12} /> TRIGGER {activeReleaseLabel}
              </button>
              <p className="dj-hint">
                Selected mode auto-fires when you release a Punch-in pad.
              </p>
            </div>
          </div>

          {/* ROW 2: PHASE 2 PERFORMANCE CONTROLS */}
          <div className="dj-phase2-grid">
            {/* Scenes A <-> B & Crossfader */}
            <div
              className={`dj-card dj-card-scenes ${liveClass("dj_crossfader")}`}
              {...liveUiProps("dj_crossfader")}
            >
              <div className="dj-card-head">
                <span className="dj-card-label">Scenes A ↔ B &amp; Crossfader</span>
                <div className="dj-scene-head-actions">
                  <div className="dj-slot-toggle" role="group" aria-label="Scene edit slot">
                    <button
                      type="button"
                      aria-pressed={editSlot === "A"}
                      className={`dj-mini-pill ${editSlot === "A" ? "is-active-a" : ""}`}
                      {...createMultiTouchTapProps(() => setEditSlot("A"))}
                    >
                      SCENE A
                    </button>
                    <button
                      type="button"
                      aria-pressed={editSlot === "B"}
                      className={`dj-mini-pill ${editSlot === "B" ? "is-active-b" : ""}`}
                      {...createMultiTouchTapProps(() => setEditSlot("B"))}
                    >
                      SCENE B
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-expanded={showSceneEditor}
                    className={`dj-mini-pill ${showSceneEditor ? "is-active" : ""}`}
                    onClick={() => setShowSceneEditor((open) => !open)}
                  >
                    {showSceneEditor ? "HIDE MACROS" : "EDIT MACROS"}
                  </button>
                </div>
              </div>

              <div
                className="dj-scene-presets"
                role="group"
                aria-label={`Scene ${editSlot} presets`}
              >
                {SCENE_PRESETS.map((preset) => {
                  const isSelected = scenesEqual(editingScene, preset.scene);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isSelected}
                      className={`dj-preset-btn ${isSelected ? "is-active" : ""}`}
                      onClick={() => applyEditedScene({ ...preset.scene })}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {showSceneEditor && (
                <div className="dj-macro-grid">
                  {SCENE_MACRO_SLIDERS.map((macro) => (
                    <div className="dj-macro-cell" key={macro.key}>
                      <Knob
                        label={macro.label}
                        value={editingScene[macro.key]}
                        min={-1}
                        max={1}
                        defaultValue={0}
                        variant="mini"
                        formatValue={formatSignedPct}
                        onChange={(v) =>
                          applyEditedScene({
                            ...editingScene,
                            [macro.key]: v,
                          })
                        }
                        title={`Scene ${editSlot} ${macro.label} (drag · Shift fine · double-tap = 0%)`}
                      />
                      <span className="dj-knob-readout">
                        {formatSignedPct(editingScene[macro.key])}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="dj-crossfader-block">
                <div className="dj-crossfader-labels">
                  <span className={crossfader < 0.05 ? "is-focus-a" : ""}>SCENE A</span>
                  <span className="dj-card-readout">MORPH {crossfaderPct}%</span>
                  <span className={crossfader > 0.95 ? "is-focus-b" : ""}>SCENE B</span>
                </div>
                <DjFader
                  variant="crossfader"
                  accent="orange"
                  min={0}
                  max={1}
                  defaultValue={0}
                  detentValue={0.5}
                  value={crossfader}
                  ariaLabel="Scene A to B crossfader"
                  formatValue={(v) => `MORPH ${Math.round(v * 100)}%`}
                  onChange={onSetCrossfader}
                  title="Drag to morph Scene A to B · pull down for FINE 4× · double-tap to reset to Scene A"
                />
              </div>
            </div>

            {/* Control All + Safe Kick */}
            <div
              className={`dj-card ${liveClass("dj_control_all")}`}
              {...liveUiProps("dj_control_all")}
            >
              <div className="dj-card-head">
                <span className="dj-card-label">Control All</span>
                <button
                  type="button"
                  aria-pressed={controlAll.safe_kick}
                  className={`dj-safe-kick-badge ${
                    controlAll.safe_kick ? "is-active" : ""
                  }`}
                  {...createMultiTouchTapProps(() =>
                    onUpdateControlAll({ safe_kick: !controlAll.safe_kick })
                  )}
                  title="Protect Bass Drum (BD) tune, decay, overdrive, and sends"
                >
                  <Shield size={10} /> SAFE KICK
                </button>
              </div>
              <div className="dj-ctrl-all-knobs">
                {CONTROL_ALL_SLIDERS.map((item) => (
                  <div className="dj-knob-cell" key={item.key}>
                    <Knob
                      label={item.label}
                      value={controlAll[item.key]}
                      min={-1}
                      max={1}
                      defaultValue={0}
                      variant="mini"
                      formatValue={formatSignedPct}
                      onChange={(v) => onUpdateControlAll({ [item.key]: v })}
                      title={`Control all ${item.label} (drag · Shift fine · double-tap = 0%)`}
                    />
                    <span className="dj-knob-readout">
                      {formatSignedPct(controlAll[item.key])}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Drop Snapback */}
            <div
              className={`dj-card ${liveClass("dj_drop_snapback")}`}
              {...liveUiProps("dj_drop_snapback")}
            >
              <div className="dj-card-head">
                <span className="dj-card-label">Drop Snapback</span>
                <span className="dj-card-readout">
                  {telemetry.snapback_armed ? "ARMED" : "READY"}
                </span>
              </div>
              <div className="dj-snapback-actions">
                <button
                  type="button"
                  aria-pressed={telemetry.snapback_armed}
                  className={`dj-snap-btn is-quantized ${
                    telemetry.snapback_armed ? "is-armed" : ""
                  }`}
                  {...createInstantPressProps(() => {
                    if (telemetry.snapback_armed) {
                      onCancelDropSnapback();
                    } else {
                      onArmDropSnapback(true, masterDj.release_fx);
                    }
                  })}
                >
                  <Target size={12} />
                  {telemetry.snapback_armed ? "CANCEL BAR 1" : "DROP BAR 1"}
                </button>
                <button
                  type="button"
                  className="dj-snap-btn is-instant"
                  {...createInstantPressProps(() => {
                    activePunchPointersRef.current.clear();
                    syncHeldPunch();
                    onArmDropSnapback(false, masterDj.release_fx);
                  })}
                  title="Reset Scenes, Control All, Master DJ Stage, and Looper immediately"
                >
                  <Zap size={12} /> SNAP NOW
                </button>
              </div>
              <p className="dj-hint">
                Resets Scenes, Control All (keeps Safe Kick), Master DJ, and unfreezes loop
                {masterDj.release_fx !== "off" ? ` with ${activeReleaseLabel}.` : "."}
              </p>
            </div>

            {/* Transition Looper / Freeze */}
            <div
              className={`dj-card ${liveClass("dj_looper")}`}
              {...liveUiProps("dj_looper")}
            >
              <div className="dj-card-head">
                <span className="dj-card-label">Transition Looper</span>
                <span className="dj-card-readout">
                  {telemetry.looper_frozen ? `FROZEN ${looper.bars}B` : "CAPTURE"}
                </span>
              </div>
              <div className="dj-looper-freeze-row">
                <button
                  type="button"
                  aria-pressed={telemetry.looper_frozen && looper.bars === 1}
                  className={`dj-freeze-btn ${
                    telemetry.looper_frozen && looper.bars === 1 ? "is-active" : ""
                  }`}
                  {...createInstantPressProps(() => onToggleTransitionFreeze(1))}
                >
                  <Snowflake size={11} /> FREEZE 1B
                </button>
                <button
                  type="button"
                  aria-pressed={telemetry.looper_frozen && looper.bars === 2}
                  className={`dj-freeze-btn ${
                    telemetry.looper_frozen && looper.bars === 2 ? "is-active" : ""
                  }`}
                  {...createInstantPressProps(() => onToggleTransitionFreeze(2))}
                >
                  <Snowflake size={11} /> FREEZE 2B
                </button>
              </div>
              <div className="dj-looper-phase-track" aria-label="Frozen loop phase">
                <div
                  className={`dj-looper-phase-fill ${
                    telemetry.looper_frozen ? "is-frozen" : ""
                  }`}
                  style={{ width: `${telemetry.looper_frozen ? looperPhasePct : 0}%` }}
                />
              </div>
              <div className="dj-looper-mix-block">
                <div className="dj-looper-mix-head">
                  <span className="dj-ctrl-name">LIVE ↔ LOOP</span>
                  <span className="dj-band-val">{Math.round(looper.mix * 100)}%</span>
                </div>
                <DjFader
                  variant="default"
                  accent="cyan"
                  min={0}
                  max={1}
                  defaultValue={1}
                  value={looper.mix}
                  ariaLabel="Transition looper live to loop mix"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdateTransitionLooper({ mix: v })}
                  title="Crossfade live mix and frozen loop · pull down for FINE 4× · double-tap = 100%"
                />
              </div>
              <div className="dj-looper-filter-row">
                <Knob
                  label="LOOP FILTER"
                  value={looper.filter}
                  min={-1}
                  max={1}
                  defaultValue={0}
                  variant="mini"
                  formatValue={formatFilterReadout}
                  onChange={(v) => onUpdateTransitionLooper({ filter: v })}
                  title="Transition looper filter (LPF left · HPF right · double-tap = center)"
                />
                <div className="dj-looper-filter-meta">
                  <span className="dj-card-readout">
                    {formatFilterReadout(looper.filter)}
                  </span>
                  <button
                    type="button"
                    className="dj-mini-pill"
                    onClick={() => onUpdateTransitionLooper({ filter: 0 })}
                  >
                    CENTER
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ROW 3: PHASE 3 HARMONIC SCALE LOCK */}
          <div
            className={`dj-scale-bar ${scaleLockAnyTargeted ? "is-tutorial-target" : ""} ${liveClass("dj_scale_lock")}`}
            role="region"
            aria-label="Harmonic Scale Lock"
            {...tutUiProps("scale_lock")}
            {...liveUiProps("dj_scale_lock")}
          >
            <div className="dj-scale-left">
              <button
                type="button"
                aria-pressed={scaleLock.enabled}
                className={`dj-scale-toggle ${scaleLock.enabled ? "is-active" : ""}`}
                {...tutUiProps("scale_lock_toggle")}
                {...createMultiTouchTapProps(() =>
                  onUpdateScaleLock({ enabled: !scaleLock.enabled })
                )}
              >
                <Lock size={11} /> SCALE LOCK
              </button>
              <span className="dj-card-readout dj-scale-readout">
                {scaleLock.enabled
                  ? `${activeRootLabel} ${activeScaleLabel}`
                  : "BYPASSED"}
              </span>
            </div>

            <div className="dj-scale-controls">
              <label className="dj-scale-field">
                <span className="dj-scale-field-label">ROOT</span>
                <select
                  aria-label="Scale lock root note"
                  className="dj-select"
                  value={scaleLock.root}
                  {...tutUiProps("scale_lock_root")}
                  onChange={(e) =>
                    onUpdateScaleLock({ root: Number(e.target.value) })
                  }
                >
                  {SCALE_ROOT_NOTES.map((note, idx) => (
                    <option key={note} value={idx}>
                      {note}
                    </option>
                  ))}
                </select>
              </label>
              <label className="dj-scale-field">
                <span className="dj-scale-field-label">SCALE</span>
                <select
                  aria-label="Scale lock scale"
                  className="dj-select"
                  value={scaleLock.scale}
                  {...tutUiProps("scale_lock_scale")}
                  onChange={(e) =>
                    onUpdateScaleLock({
                      scale: e.target.value as MusicalScale,
                    })
                  }
                >
                  {SCALE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* ROW 4: PHASE 3 4-SLOT LOOP / STEM DECK */}
          <div
            className="dj-loop-deck-grid"
            role="region"
            aria-label="4-Slot Loop and Stem Deck"
          >
            {Array.from({ length: NUM_LOOP_SLOTS }, (_, i) => {
              const slotParams = loopSlots[i] ?? DEFAULT_LOOP_SLOT_PARAMS;
              const loaded = Boolean(telemetry.loop_slot_loaded?.[i]);
              const playing = Boolean(telemetry.loop_slot_playing?.[i]);
              const queued = Boolean(telemetry.loop_slot_queued?.[i]);
              const phasePct = Math.max(
                0,
                Math.min(100, Math.round((telemetry.loop_slot_phase?.[i] || 0) * 100))
              );
              const label = loopSlotLabels[i] ?? null;

              const statusText =
                playing && queued
                  ? slotParams.one_shot
                    ? "RETRIG BAR 1"
                    : "STOP BAR 1"
                  : playing
                    ? "PLAYING"
                    : queued
                      ? "QUEUED BAR 1"
                      : loaded
                        ? "READY"
                        : "EMPTY";
              const statusClass =
                playing && queued
                  ? "is-queued"
                  : playing
                    ? "is-playing"
                    : queued
                      ? "is-queued"
                      : loaded
                        ? "is-ready"
                        : "is-empty";

              const handlePadClick = () => {
                if (!loaded) return;
                if (!playing && queued) {
                  onStopLoopSlot(i, true);
                } else {
                  onTriggerLoopSlot(i);
                }
              };

              return (
                <div className={`dj-card dj-slot-card ${statusClass}`} key={i}>
                  <div className="dj-card-head">
                    <span className="dj-card-label">SLOT {i + 1}</span>
                    <span className={`dj-slot-status ${statusClass}`}>
                      {statusText}
                    </span>
                  </div>

                  <div className="dj-slot-label" title={label ?? "No stem loaded"}>
                    {label ?? "No stem loaded"}
                  </div>

                  <button
                    type="button"
                    disabled={!loaded}
                    aria-pressed={playing}
                    className={`dj-slot-pad ${statusClass}`}
                    {...createInstantPressProps(handlePadClick, { disabled: !loaded })}
                  >
                    <span className="dj-slot-pad-main">
                      {playing ? (
                        <Square size={12} fill="currentColor" />
                      ) : (
                        <Play size={12} fill="currentColor" />
                      )}
                      <span>{statusText}</span>
                    </span>
                    <span className="dj-slot-pad-sub">
                      {playing
                        ? slotParams.quantized_launch
                          ? "STOP BAR 1"
                          : "STOP NOW"
                        : queued
                          ? "CANCEL QUEUE"
                          : loaded
                            ? slotParams.quantized_launch
                              ? "LAUNCH BAR 1"
                              : "LAUNCH NOW"
                            : "LOAD STEM"}
                    </span>
                    <span className="dj-slot-phase-track" aria-hidden="true">
                      <span
                        className={`dj-slot-phase-fill ${playing ? "is-playing" : ""}`}
                        style={{ width: `${playing ? phasePct : 0}%` }}
                      />
                    </span>
                  </button>

                  <div
                    className="dj-slot-presets"
                    role="group"
                    aria-label={`Slot ${i + 1} starter presets`}
                  >
                    {LOOP_PRESET_CHIPS.map((preset) => {
                      const isActive = loaded && label === preset.fullLabel;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={isActive}
                          className={`dj-slot-chip ${isActive ? "is-active" : ""}`}
                          onClick={() => onLoadBuiltinLoopSlot(i, preset.id)}
                          title={`Load ${preset.fullLabel} synced to BPM and Scale Lock`}
                        >
                          {preset.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div className="dj-slot-file-row">
                    <input
                      ref={(el) => {
                        fileInputRefs.current[i] = el;
                      }}
                      type="file"
                      accept="audio/*"
                      className="dj-slot-file-input"
                      tabIndex={-1}
                      aria-label={`Upload audio file to slot ${i + 1}`}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void onLoadLoopSlotFile(i, file);
                        }
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      className="dj-slot-action-btn"
                      onClick={() => fileInputRefs.current[i]?.click()}
                      title="Load WAV, MP3, or OGG audio into this slot"
                    >
                      <Upload size={10} /> LOAD
                    </button>
                    <button
                      type="button"
                      className="dj-slot-action-btn is-clear"
                      disabled={!loaded && !label}
                      onClick={() => onClearLoopSlot(i)}
                      title="Clear slot"
                    >
                      <Trash2 size={10} /> CLR
                    </button>
                  </div>

                  <div className="dj-slot-sliders">
                    <div className="dj-slot-slider-row">
                      <span className="dj-ctrl-name">LVL</span>
                      <DjFader
                        variant="compact"
                        accent="emerald"
                        min={0}
                        max={3.0}
                        defaultValue={DEFAULT_LOOP_SLOT_PARAMS.level}
                        detentValue={1.0}
                        value={slotParams.level}
                        ariaLabel={`Slot ${i + 1} level`}
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) =>
                          onUpdateLoopSlotParams(i, { level: v })
                        }
                        title="Slot level (0–300% · detent at 100% · pull down for FINE 4× · double-tap = 85%)"
                      />
                      <span className="dj-band-val">
                        {Math.round(slotParams.level * 100)}%
                      </span>
                    </div>
                    <div className="dj-slot-slider-row">
                      <span className="dj-ctrl-name">SC</span>
                      <DjFader
                        variant="compact"
                        accent="amber"
                        min={0}
                        max={1}
                        defaultValue={DEFAULT_LOOP_SLOT_PARAMS.sidechain}
                        value={slotParams.sidechain}
                        ariaLabel={`Slot ${i + 1} sidechain ducking`}
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) =>
                          onUpdateLoopSlotParams(i, { sidechain: v })
                        }
                        title="Sidechain ducking · pull down for FINE 4× · double-tap = 50%"
                      />
                      <span className="dj-band-val">
                        {Math.round(slotParams.sidechain * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="dj-slot-toggles">
                    <button
                      type="button"
                      aria-pressed={slotParams.one_shot}
                      className={`dj-slot-toggle ${slotParams.one_shot ? "is-alt" : ""}`}
                      {...createMultiTouchTapProps(() =>
                        onUpdateLoopSlotParams(i, {
                          one_shot: !slotParams.one_shot,
                        })
                      )}
                    >
                      {slotParams.one_shot ? "1-SHOT" : "LOOP"}
                    </button>
                    <button
                      type="button"
                      aria-pressed={slotParams.quantized_launch}
                      className={`dj-slot-toggle ${
                        slotParams.quantized_launch ? "is-quant" : "is-now"
                      }`}
                      {...createMultiTouchTapProps(() =>
                        onUpdateLoopSlotParams(i, {
                          quantized_launch: !slotParams.quantized_launch,
                        })
                      )}
                    >
                      {slotParams.quantized_launch ? "QUANT" : "NOW"}
                    </button>
                    <button
                      type="button"
                      aria-pressed={slotParams.muted}
                      className={`dj-slot-toggle ${slotParams.muted ? "is-muted" : ""}`}
                      {...createMultiTouchTapProps(() =>
                        onUpdateLoopSlotParams(i, { muted: !slotParams.muted })
                      )}
                      title="Mute slot"
                    >
                      <VolumeX size={10} /> MUTE
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
