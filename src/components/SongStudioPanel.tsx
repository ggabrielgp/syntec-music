import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Copy,
  Download,
  Layers,
  Mic,
  Play,
  Plus,
  Radio,
  Repeat,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  VolumeX,
  X,
} from "lucide-react";
import {
  DropPresetId,
  SongClipboardItem,
  SongTemplateId,
  useSongStudio,
} from "../hooks/useSongStudio";
import { useMicRecorder } from "../livePerformance/useMicRecorder";
import { TutorialUiTargetId } from "../tutorial/lessons";
import {
  DRUM_TRACKS,
  MAX_SONG_AUDIO_TRACKS,
  MAX_SONG_BARS,
  PatternBank,
  patternCode,
  SongAudioClip,
  SongAutomationEvent,
  SongCaptureSource,
  SongPatternClip,
  TelemetrySnapshot,
} from "../types/t8";

type SongStudioController = ReturnType<typeof useSongStudio>;
type CaptureSourceChoice = SongCaptureSource | "mic";
type PlaylistEdgeMode = "trim" | "stretch";
type Selection =
  | { kind: "pattern"; id: number }
  | { kind: "audio"; id: number }
  | { kind: "automation"; id: number }
  | null;

interface DragSession {
  kind: "pattern" | "audio" | "automation";
  mode: "move" | "resize";
  id: number;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  origStartBar: number;
  origLengthBars: number;
  origTrackIdx: number;
  rowHeight: number;
  hasMoved: boolean;
  lastKey: string;
}

const BAR_WIDTH_PX = 86;
const DRAG_THRESHOLD_PX = 4;
const MIC_FREE_MAX_MS = 30_000;
const TOTAL_BAR_PRESETS = [8, 16, 32, 64] as const;
const CAPTURE_LENGTH_PRESETS: { value: number; label: string }[] = [
  { value: 0.25, label: "1/4B" },
  { value: 0.5, label: "1/2B" },
  { value: 1, label: "1B" },
  { value: 2, label: "2B" },
  { value: 4, label: "4B" },
  { value: 8, label: "8B" },
  { value: 0, label: "LIBRE" },
];

const TRACK_COLORS = [
  "#38e8ff",
  "#a855f7",
  "#22c55e",
  "#f59e0b",
  "#ec4899",
  "#3b82f6",
  "#14b8a6",
  "#fb7185",
];

const SOURCE_CHIPS: { id: CaptureSourceChoice; label: string }[] = [
  { id: "live_t8_no_song", label: "T-8 Mix" },
  { id: "drums_only", label: "Solo Drums" },
  { id: "bass_only", label: "Solo 303" },
  { id: "full_mix", label: "Full + DJ FX" },
  { id: "mic", label: "Mic" },
];

const DROP_PRESET_BUTTONS: { id: DropPresetId; label: string; isDrop?: boolean }[] = [
  { id: "filter_sweep_up", label: "Filter ↑" },
  { id: "filter_dive", label: "Filter ↓" },
  { id: "kill_bass", label: "Kill Bass" },
  { id: "scene_build", label: "Scene A→B" },
  { id: "tape_stop", label: "Tape Stop" },
  { id: "echo_out", label: "Echo Out" },
  { id: "backspin", label: "Backspin" },
  { id: "drop_impact", label: "⚡ DROP", isDrop: true },
  { id: "reset_dj", label: "Reset DJ" },
];

export interface SongStudioPanelProps {
  studio: SongStudioController;
  bank: PatternBank;
  telemetry: TelemetrySnapshot;
  sampleRate: number;
  linkTransport: boolean;
  onToggleLinkTransport: () => void;
  onStudioPlayToggle: () => void;
  onSetPlaying?: (playing: boolean) => void;
  onAcquireMicAudioContext?: () => AudioContext | null;
  onReleaseMicAudioContext?: () => void;
  isTutorialTarget?: (ui: TutorialUiTargetId) => boolean;
  isTutorialArrowTarget?: (ui: TutorialUiTargetId) => boolean;
  onExportedWav?: () => void;
  onClose: () => void;
}

function assignSubLanes(
  items: { id: number; start: number; end: number }[]
): { rowById: Map<number, number>; rowCount: number } {
  const sorted = items
    .slice()
    .sort((a, b) => a.start - b.start || a.end - b.end || a.id - b.id);
  const rowEnds: number[] = [];
  const rowById = new Map<number, number>();
  const EPS = 1e-4;
  for (const item of sorted) {
    let assignedRow = -1;
    for (let r = 0; r < rowEnds.length; r++) {
      if (rowEnds[r] <= item.start + EPS) {
        assignedRow = r;
        rowEnds[r] = Math.max(item.end, item.start + 0.05);
        break;
      }
    }
    if (assignedRow === -1) {
      assignedRow = rowEnds.length;
      rowEnds.push(Math.max(item.end, item.start + 0.05));
    }
    rowById.set(item.id, assignedRow);
  }
  return { rowById, rowCount: Math.max(1, rowEnds.length) };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function formatBars(v: number): string {
  return String(Number(v.toFixed(2)));
}

function snapQuarterBar(v: number): number {
  return Math.round(v * 4) / 4;
}

function buildWaveformPath(peaks: number[] | undefined): string {
  if (!peaks || peaks.length === 0) {
    return "M 0 12 L 100 12";
  }
  const n = peaks.length;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = (i / Math.max(1, n - 1)) * 100;
    const amp = clamp(peaks[i] ?? 0, 0.04, 1) * 11;
    parts.push(`M ${x.toFixed(2)} ${(12 - amp).toFixed(2)} L ${x.toFixed(2)} ${(12 + amp).toFixed(2)}`);
  }
  return parts.join(" ");
}

function getDrumMuteLabels(mask: number, bassMuted: boolean): string[] {
  const labels: string[] = [];
  DRUM_TRACKS.forEach((tr, idx) => {
    if ((mask & (1 << idx)) !== 0) labels.push(tr);
  });
  if (bassMuted) labels.push("303");
  return labels;
}

export function SongStudioPanel({
  studio,
  bank,
  telemetry,
  sampleRate,
  linkTransport,
  onToggleLinkTransport,
  onStudioPlayToggle,
  onAcquireMicAudioContext,
  onReleaseMicAudioContext,
  isTutorialTarget,
  isTutorialArrowTarget,
  onExportedWav,
  onClose,
}: SongStudioPanelProps) {
  const { arrangement, waveforms } = studio;
  const [selectedBar, setSelectedBar] = useState<number>(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [clipboard, setClipboard] = useState<SongClipboardItem | null>(null);
  const [captureSource, setCaptureSource] = useState<CaptureSourceChoice>("live_t8_no_song");
  const [captureBars, setCaptureBars] = useState<number>(4);
  const [captureTrack, setCaptureTrack] = useState<number>(0);
  const [showAllLayers, setShowAllLayers] = useState<boolean>(false);
  const [edgeMode, setEdgeMode] = useState<PlaylistEdgeMode>("trim");
  const [activeCaptureFree, setActiveCaptureFree] = useState<boolean>(false);
  const [activeDrag, setActiveDrag] = useState<{
    kind: DragSession["kind"];
    id: number;
    mode: DragSession["mode"];
  } | null>(null);

  const tutUiProps = (...uis: TutorialUiTargetId[]) => ({
    ...(uis.some((ui) => isTutorialTarget?.(ui))
      ? ({ "data-tutorial-active": "true" } as const)
      : {}),
    ...(uis.some((ui) => isTutorialArrowTarget?.(ui))
      ? ({ "data-tutorial-arrow": "true" } as const)
      : {}),
  });
  const tutUiClass = (...uis: TutorialUiTargetId[]) =>
    uis.some((ui) => isTutorialTarget?.(ui)) ? "is-tutorial-target" : "";

  const recDrumsL1Targeted = Boolean(isTutorialTarget?.("studio_rec_drums_l1"));
  useEffect(() => {
    if (!recDrumsL1Targeted) return;
    setCaptureSource("drums_only");
    setCaptureTrack(0);
    setCaptureBars(2);
    setSelectedBar(0);
  }, [recDrumsL1Targeted]);

  const rec303L2Targeted = Boolean(isTutorialTarget?.("studio_rec_303_l2"));
  useEffect(() => {
    if (!rec303L2Targeted) return;
    setCaptureSource("bass_only");
    setCaptureTrack(1);
    setCaptureBars(1);
    setSelectedBar(8);
  }, [rec303L2Targeted]);

  const makeUniqueTargeted = Boolean(isTutorialTarget?.("studio_make_unique"));
  useEffect(() => {
    if (!makeUniqueTargeted) return;
    const clips = arrangement.pattern_clips;
    if (clips.length === 0) return;
    if (selection?.kind === "pattern" && clips.some((c) => c.id === selection.id)) return;
    const targetClip = clips.find((c) => c.start_bar >= 12) ?? clips[clips.length - 1];
    if (targetClip) {
      setSelection({ kind: "pattern", id: targetClip.id });
    }
  }, [arrangement.pattern_clips, makeUniqueTargeted, selection]);

  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const scrubbingPointerIdRef = useRef<number | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const edgeModeRef = useRef<PlaylistEdgeMode>(edgeMode);
  edgeModeRef.current = edgeMode;
  const studioRef = useRef<SongStudioController>(studio);
  studioRef.current = studio;
  const selectionRef = useRef<Selection>(selection);
  selectionRef.current = selection;
  const clipboardRef = useRef<SongClipboardItem | null>(clipboard);
  clipboardRef.current = clipboard;
  const selectedBarRef = useRef<number>(selectedBar);
  selectedBarRef.current = selectedBar;
  const telemetryRef = useRef<TelemetrySnapshot>(telemetry);
  telemetryRef.current = telemetry;
  const micAutoStopTimerRef = useRef<number | null>(null);
  const micTargetRef = useRef<{ trackIndex: number; startBar: number; bars: number }>({
    trackIndex: 0,
    startBar: 0,
    bars: 4,
  });
  const micCancelledRef = useRef<boolean>(false);

  const activePattern = bank.patterns[bank.active_pattern] ?? bank.patterns[0];
  const bpm = activePattern?.bpm ?? telemetry.bpm ?? 124;

  const clearMicAutoStopTimer = () => {
    if (micAutoStopTimerRef.current !== null) {
      window.clearTimeout(micAutoStopTimerRef.current);
      micAutoStopTimerRef.current = null;
    }
  };

  const micRecorder = useMicRecorder({
    targetSampleRate: sampleRate || 48000,
    onAcquireAudioContext: onAcquireMicAudioContext,
    onReleaseAudioContext: onReleaseMicAudioContext,
    onRecorded: (samplesL, samplesR, durationSec) => {
      clearMicAutoStopTimer();
      setActiveCaptureFree(false);
      if (micCancelledRef.current) {
        micCancelledRef.current = false;
        studio.setStudioStatus("Grabación de micrófono cancelada");
        return;
      }
      const target = micTargetRef.current;
      const sr = sampleRate || 48000;
      const barSec = (60 / Math.max(40, bpm)) * 4;
      const samplesPerBar = barSec * sr;
      const pcmLen = Math.max(samplesL.length, samplesR.length);
      const exactBars =
        pcmLen > 0 && samplesPerBar > 0
          ? clamp(Math.max(0.125, Math.round((pcmLen / samplesPerBar) * 16) / 16), 0.125, 16)
          : clamp(
              Math.max(0.125, Math.round((durationSec / Math.max(0.25, barSec)) * 16) / 16),
              0.125,
              16
            );
      void studio
        .importPcmAsAudioClip({
          trackIndex: target.trackIndex,
          startBar: target.startBar,
          bars: exactBars,
          samplesL,
          samplesR,
          sampleRate: sr,
          loopBuffer: exactBars >= 0.95,
          label: `Mic ${durationSec.toFixed(1)}s`,
        })
        .then((clip) => {
          setSelection({ kind: "audio", id: clip.id });
        });
    },
  });

  const visibleTrackIndices = useMemo(() => {
    const indices: number[] = [];
    for (let i = 0; i < MAX_SONG_AUDIO_TRACKS; i++) {
      const hasClips = arrangement.audio_clips.some((c) => c.track_index === i);
      if (showAllLayers || i < 4 || hasClips || captureTrack === i) {
        indices.push(i);
      }
    }
    return indices;
  }, [arrangement.audio_clips, captureTrack, showAllLayers]);

  const visibleTrackIndicesRef = useRef<number[]>(visibleTrackIndices);
  visibleTrackIndicesRef.current = visibleTrackIndices;

  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const drag = dragSessionRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;

      if (!drag.hasMoved) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        drag.hasMoved = true;
        suppressNextClickRef.current = true;
        setActiveDrag({ kind: drag.kind, id: drag.id, mode: drag.mode });
      }

      e.preventDefault();
      const deltaBars = dx / BAR_WIDTH_PX;
      const ctrl = studioRef.current;

      if (drag.kind === "pattern") {
        if (drag.mode === "move") {
          const targetStart = clamp(
            snapQuarterBar(drag.origStartBar + deltaBars),
            0,
            Math.max(0, MAX_SONG_BARS - 0.25)
          );
          const key = `pm:${targetStart}`;
          if (drag.lastKey !== key) {
            drag.lastKey = key;
            ctrl.movePatternClip(drag.id, targetStart);
            setSelectedBar(Math.floor(targetStart));
          }
        } else {
          const targetLen = clamp(
            Math.max(0.25, snapQuarterBar(drag.origLengthBars + deltaBars)),
            0.25,
            Math.max(0.25, MAX_SONG_BARS - drag.origStartBar)
          );
          const key = `pr:${targetLen}`;
          if (drag.lastKey !== key) {
            drag.lastKey = key;
            ctrl.resizePatternClip(drag.id, targetLen);
          }
        }
        return;
      }

      if (drag.kind === "audio") {
        if (drag.mode === "move") {
          const targetStart = clamp(
            snapQuarterBar(drag.origStartBar + deltaBars),
            0,
            Math.max(0, MAX_SONG_BARS - 0.25)
          );
          const vis = visibleTrackIndicesRef.current;
          const origVisPos = vis.indexOf(drag.origTrackIdx);
          const rowDelta = Math.round(dy / Math.max(36, drag.rowHeight));
          const targetTrackIdx =
            origVisPos >= 0
              ? vis[clamp(origVisPos + rowDelta, 0, Math.max(0, vis.length - 1))] ?? drag.origTrackIdx
              : clamp(drag.origTrackIdx + rowDelta, 0, MAX_SONG_AUDIO_TRACKS - 1);
          const key = `am:${targetStart}:${targetTrackIdx}`;
          if (drag.lastKey !== key) {
            drag.lastKey = key;
            ctrl.moveAudioClip(drag.id, targetStart, targetTrackIdx);
            setCaptureTrack(targetTrackIdx);
            setSelectedBar(Math.floor(targetStart));
          }
        } else {
          const targetLen = clamp(
            Math.max(0.25, snapQuarterBar(drag.origLengthBars + deltaBars)),
            0.25,
            Math.max(0.25, MAX_SONG_BARS - drag.origStartBar)
          );
          const useStretch = edgeModeRef.current === "stretch" || e.shiftKey;
          const key = `ar:${useStretch ? "s" : "t"}:${targetLen}`;
          if (drag.lastKey !== key) {
            drag.lastKey = key;
            if (useStretch) {
              ctrl.stretchAudioClip(drag.id, targetLen);
            } else {
              ctrl.resizeAudioClip(drag.id, targetLen);
            }
          }
        }
        return;
      }

      if (drag.kind === "automation") {
        if (drag.mode === "move") {
          const targetPos = clamp(
            snapQuarterBar(drag.origStartBar + deltaBars),
            0,
            Math.max(0, MAX_SONG_BARS - 0.25)
          );
          const key = `fm:${targetPos}`;
          if (drag.lastKey !== key) {
            drag.lastKey = key;
            ctrl.moveAutomationEvent(drag.id, targetPos);
            setSelectedBar(Math.floor(targetPos));
          }
        } else {
          const targetDur = clamp(
            Math.max(0.25, snapQuarterBar(drag.origLengthBars + deltaBars)),
            0.25,
            Math.max(0.25, MAX_SONG_BARS - drag.origStartBar)
          );
          const key = `fr:${targetDur}`;
          if (drag.lastKey !== key) {
            drag.lastKey = key;
            ctrl.resizeAutomationEvent(drag.id, targetDur);
          }
        }
      }
    };

    const handleWindowPointerEnd = (e: PointerEvent) => {
      const drag = dragSessionRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const moved = drag.hasMoved;
      dragSessionRef.current = null;
      setActiveDrag(null);
      if (moved) {
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener("pointermove", handleWindowPointerMove, { passive: false });
    window.addEventListener("pointerup", handleWindowPointerEnd);
    window.addEventListener("pointercancel", handleWindowPointerEnd);
    return () => {
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerEnd);
      window.removeEventListener("pointercancel", handleWindowPointerEnd);
    };
  }, []);

  useEffect(() => {
    return () => {
      clearMicAutoStopTimer();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const ctrl = studioRef.current;
      const sel = selectionRef.current;

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        ctrl.undo();
        return;
      }

      if (mod && key === "c") {
        if (!sel) return;
        const arr = ctrl.arrangement;
        if (sel.kind === "pattern") {
          const clip = arr.pattern_clips.find((c) => c.id === sel.id);
          if (!clip) return;
          const { id: _id, ...rest } = clip;
          setClipboard({ kind: "pattern", clip: rest });
          ctrl.setStudioStatus(`Copiado: ${clip.label}`);
          e.preventDefault();
        } else if (sel.kind === "audio") {
          const clip = arr.audio_clips.find((c) => c.id === sel.id);
          if (!clip) return;
          const { id: _id, ...rest } = clip;
          setClipboard({ kind: "audio", clip: rest });
          ctrl.setStudioStatus(`Copiado: ${clip.label}`);
          e.preventDefault();
        } else {
          const evt = arr.automation_events.find((ev) => ev.id === sel.id);
          if (!evt) return;
          const { id: _id, ...rest } = evt;
          setClipboard({ kind: "automation", event: rest });
          ctrl.setStudioStatus(`Copiado: ${evt.label}`);
          e.preventDefault();
        }
        return;
      }

      if (mod && key === "v") {
        const item = clipboardRef.current;
        if (!item) return;
        e.preventDefault();
        const snap = telemetryRef.current;
        const targetBar =
          snap.playing && ctrl.songMode ? snap.song_bar : selectedBarRef.current;
        const pasted = ctrl.pasteItem(item, targetBar);
        if (pasted) {
          setSelection(pasted);
        }
        return;
      }

      if (mod && key === "d") {
        if (!sel) return;
        e.preventDefault();
        if (sel.kind === "pattern") {
          const copy = ctrl.duplicatePatternClip(sel.id);
          if (copy) {
            setSelection({ kind: "pattern", id: copy.id });
            setSelectedBar(Math.floor(copy.start_bar));
            ctrl.setStudioStatus(`Duplicado: ${copy.label}`);
          }
        } else if (sel.kind === "audio") {
          const copy = ctrl.duplicateAudioClip(sel.id);
          if (copy) {
            setSelection({ kind: "audio", id: copy.id });
            setSelectedBar(Math.floor(copy.start_bar));
            ctrl.setStudioStatus(`Duplicado: ${copy.label}`);
          }
        } else {
          const copy = ctrl.duplicateAutomationEvent(sel.id);
          if (copy) {
            setSelection({ kind: "automation", id: copy.id });
            setSelectedBar(copy.bar);
            ctrl.setStudioStatus(`Duplicado: ${copy.label}`);
          }
        }
        return;
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        if (!sel) return;
        e.preventDefault();
        if (sel.kind === "pattern") {
          ctrl.deletePatternClip(sel.id);
        } else if (sel.kind === "audio") {
          ctrl.deleteAudioClip(sel.id);
        } else {
          ctrl.deleteAutomationEvent(sel.id);
        }
        setSelection(null);
        ctrl.setStudioStatus("Elemento eliminado (Ctrl+Z para deshacer)");
        return;
      }

      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (!sel) return;
        e.preventDefault();
        const delta = (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 1 : 0.25);
        const arr = ctrl.arrangement;
        if (sel.kind === "pattern") {
          const clip = arr.pattern_clips.find((c) => c.id === sel.id);
          if (!clip) return;
          const nextStart = clamp(
            snapQuarterBar(clip.start_bar + delta),
            0,
            Math.max(0, MAX_SONG_BARS - 0.25)
          );
          ctrl.movePatternClip(clip.id, nextStart);
          setSelectedBar(Math.floor(nextStart));
        } else if (sel.kind === "audio") {
          const clip = arr.audio_clips.find((c) => c.id === sel.id);
          if (!clip) return;
          const nextStart = clamp(
            snapQuarterBar(clip.start_bar + delta),
            0,
            Math.max(0, MAX_SONG_BARS - 0.25)
          );
          ctrl.moveAudioClip(clip.id, nextStart, clip.track_index);
          setSelectedBar(Math.floor(nextStart));
        } else {
          const evt = arr.automation_events.find((ev) => ev.id === sel.id);
          if (!evt) return;
          const nextPos = clamp(
            snapQuarterBar(evt.bar + evt.beat * 0.25 + delta),
            0,
            Math.max(0, MAX_SONG_BARS - 0.25)
          );
          ctrl.moveAutomationEvent(evt.id, nextPos);
          setSelectedBar(Math.floor(nextPos));
        }
        return;
      }

      if (e.key === "Escape") {
        if (sel) {
          e.preventDefault();
          setSelection(null);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const beginDrag = (
    e: ReactPointerEvent<HTMLElement>,
    params: {
      kind: DragSession["kind"];
      mode: DragSession["mode"];
      id: number;
      origStartBar: number;
      origLengthBars: number;
      origTrackIdx?: number;
    }
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    const rowEl = e.currentTarget.closest(".ss-row");
    const rowHeight = rowEl ? rowEl.getBoundingClientRect().height : 63;
    dragSessionRef.current = {
      kind: params.kind,
      mode: params.mode,
      id: params.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origStartBar: params.origStartBar,
      origLengthBars: params.origLengthBars,
      origTrackIdx: params.origTrackIdx ?? 0,
      rowHeight,
      hasMoved: false,
      lastKey: "",
    };
    setSelectedBar(Math.floor(params.origStartBar));
    setSelection({ kind: params.kind, id: params.id });
    if (params.kind === "audio" && params.origTrackIdx !== undefined) {
      setCaptureTrack(params.origTrackIdx);
    }
  };

  const selectedPatternClip: SongPatternClip | null =
    selection?.kind === "pattern"
      ? arrangement.pattern_clips.find((c) => c.id === selection.id) ?? null
      : null;

  const selectedAudioClip: SongAudioClip | null =
    selection?.kind === "audio"
      ? arrangement.audio_clips.find((c) => c.id === selection.id) ?? null
      : null;

  const selectedAutomationEvent: SongAutomationEvent | null =
    selection?.kind === "automation"
      ? arrangement.automation_events.find((e) => e.id === selection.id) ?? null
      : null;

  const totalWidthPx = arrangement.total_bars * BAR_WIDTH_PX;
  const playheadX = clamp(telemetry.song_playhead_bars, 0, arrangement.total_bars) * BAR_WIDTH_PX;
  const currentBarDisplay = String(telemetry.song_bar + 1).padStart(2, "0");
  const currentBeatDisplay = Math.min(4, Math.floor(telemetry.song_beat) + 1);

  const isInternalArmed = telemetry.song_capture_armed && !telemetry.song_capture_recording;
  const isInternalRecording = telemetry.song_capture_recording;
  const isCapturingAny = isInternalArmed || isInternalRecording || micRecorder.isRecording;

  const handleFinishCaptureEarly = () => {
    if (micRecorder.isRecording) {
      clearMicAutoStopTimer();
      micCancelledRef.current = false;
      micRecorder.stopRecording();
      return;
    }
    if (isInternalRecording) {
      studio.finishLayerCaptureEarly();
    }
  };

  const handleTriggerCapture = (overrideTrack?: number) => {
    const trackIdx = overrideTrack !== undefined ? overrideTrack : captureTrack;
    if (overrideTrack !== undefined) {
      setCaptureTrack(overrideTrack);
    }

    if (captureSource === "mic") {
      if (micRecorder.isRecording) {
        handleFinishCaptureEarly();
        return;
      }
      clearMicAutoStopTimer();
      micCancelledRef.current = false;
      setActiveCaptureFree(captureBars === 0);
      micTargetRef.current = {
        trackIndex: trackIdx,
        startBar: clamp(selectedBar, 0, Math.max(0, arrangement.total_bars - 1)),
        bars: captureBars,
      };
      studio.setStudioStatus(
        captureBars === 0
          ? `Grabando micrófono LIBRE en ${arrangement.tracks[trackIdx]?.name ?? `Layer ${trackIdx + 1}`}...`
          : `Grabando micrófono (${formatBars(captureBars)}B) en ${arrangement.tracks[trackIdx]?.name ?? `Layer ${trackIdx + 1}`}...`
      );
      void micRecorder.startRecording().then((started) => {
        if (!started) {
          setActiveCaptureFree(false);
          return;
        }
        const barSec = (60 / Math.max(40, bpm)) * 4;
        const limitMs =
          captureBars === 0
            ? MIC_FREE_MAX_MS
            : Math.max(350, Math.round(captureBars * barSec * 1000));
        micAutoStopTimerRef.current = window.setTimeout(() => {
          micAutoStopTimerRef.current = null;
          micCancelledRef.current = false;
          micRecorder.stopRecording();
        }, limitMs);
      });
      return;
    }

    if (isInternalRecording) {
      studio.finishLayerCaptureEarly();
      return;
    }

    if (isInternalArmed) {
      setActiveCaptureFree(false);
      studio.cancelLayerCapture();
      return;
    }

    setActiveCaptureFree(captureBars === 0);
    const { clipId } = studio.armLayerCapture({
      trackIndex: trackIdx,
      startBar: clamp(selectedBar, 0, Math.max(0, arrangement.total_bars - 1)),
      bars: captureBars,
      source: captureSource,
      autoPlay: true,
    });
    setSelection({ kind: "audio", id: clipId });
  };

  const handleCancelCapture = () => {
    clearMicAutoStopTimer();
    setActiveCaptureFree(false);
    if (micRecorder.isRecording) {
      micCancelledRef.current = true;
      micRecorder.stopRecording();
      return;
    }
    studio.cancelLayerCapture();
  };

  const handleImportAudioFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      studio.setStudioStatus(`Decodificando "${file.name}"...`);
      const arrayBuf = await file.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const decodeCtx = new AudioCtx({ sampleRate: sampleRate || 48000 });
      try {
        const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
        const ch0 = decoded.getChannelData(0);
        const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : ch0;
        const samplesL = new Float32Array(ch0);
        const samplesR = new Float32Array(ch1);
        const barSec = (60 / Math.max(40, bpm)) * 4;
        const estBars = clamp(
          Math.max(1, Math.round(decoded.duration / Math.max(0.25, barSec))),
          1,
          32
        );
        const cleanName = file.name.replace(/\.[^.]+$/, "").slice(0, 28) || "Audio Import";
        const clip = await studio.importPcmAsAudioClip({
          trackIndex: captureTrack,
          startBar: clamp(selectedBar, 0, Math.max(0, arrangement.total_bars - 1)),
          bars: estBars,
          samplesL,
          samplesR,
          sampleRate: decoded.sampleRate,
          label: cleanName,
        });
        setSelection({ kind: "audio", id: clip.id });
      } finally {
        await decodeCtx.close().catch(() => {});
      }
    } catch (err) {
      studio.setStudioStatus(`Error al importar audio: ${String(err)}`);
    }
  };

  const scrubFromClientX = (clientX: number) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left;
    const maxPos = Math.max(0, arrangement.total_bars - 0.25);
    const barPos = clamp(Math.round((relX / BAR_WIDTH_PX) * 4) / 4, 0, maxPos);
    setSelectedBar(Math.floor(barPos));
    studio.seekPosition(barPos);
  };

  const handleRulerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    scrubbingPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubFromClientX(e.clientX);
  };

  const handleRulerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (scrubbingPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    scrubFromClientX(e.clientX);
  };

  const handleRulerPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (scrubbingPointerIdRef.current !== e.pointerId) return;
    scrubbingPointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const studioPlaying = telemetry.playing && (studio.songMode || linkTransport);

  const fxSubLanes = useMemo(
    () =>
      assignSubLanes(
        arrangement.automation_events
          .filter((evt) => evt.duration_bars > 0)
          .map((evt) => {
            const start = evt.bar + evt.beat / 4;
            return { id: evt.id, start, end: start + evt.duration_bars };
          })
      ),
    [arrangement.automation_events]
  );

  const handleSeekStart = () => {
    setSelectedBar(0);
    studio.seekPosition(0);
  };

  const handleStepBar = (delta: number) => {
    const currentBar = Math.floor(telemetry.song_playhead_bars);
    const nextBar = clamp(currentBar + delta, 0, Math.max(0, arrangement.total_bars - 1));
    setSelectedBar(nextBar);
    studio.seekPosition(nextBar);
  };

  const handlePatternCellClick = (barIdx: number) => {
    setSelectedBar(barIdx);
    const desiredLen = captureBars > 0 ? captureBars : 4;
    const clipLen = Math.min(desiredLen, Math.max(0.25, arrangement.total_bars - barIdx));
    const clip = studio.addPatternClip(barIdx, bank.active_pattern, clipLen);
    setSelection({ kind: "pattern", id: clip.id });
  };

  const handleAddDropPreset = (presetId: DropPresetId) => {
    const targetBar = telemetry.playing && studio.songMode ? telemetry.song_bar : selectedBar;
    const evt = studio.addDropPreset(presetId, targetBar, 0);
    setSelection({ kind: "automation", id: evt.id });
  };

  const handleApplyTemplate = (id: SongTemplateId) => {
    studio.applyStarterTemplate(id);
    setSelection(null);
  };

  return (
    <section className="song-studio-panel" aria-label="Song Studio Playlist">
      {/* HEADER & TRANSPORT BAR */}
      <div className="ss-header">
        <div className="ss-header-left">
          <span className="ss-title-badge">STUDIO · PLAYLIST</span>
          <input
            type="text"
            className="ss-name-input"
            value={arrangement.name}
            onChange={(e) => studio.setSongName(e.target.value)}
            aria-label="Nombre del track"
            placeholder="Nombre del track..."
          />

          <div className="ss-mode-toggle" role="group" aria-label="Modo Pattern o Song">
            <button
              type="button"
              className={`ss-mode-btn ${!studio.songMode ? "is-pattern-on" : ""}`}
              onClick={() => studio.toggleSongMode(false)}
            >
              PATTERN
            </button>
            <button
              type="button"
              className={`ss-mode-btn ${studio.songMode ? "is-song-on" : ""} ${tutUiClass("studio_song_mode")}`}
              onClick={() => studio.toggleSongMode(true)}
              {...tutUiProps("studio_song_mode")}
            >
              SONG
            </button>
          </div>

          <div className="ss-nav-group" role="group" aria-label="Navegación de transporte">
            <button
              type="button"
              className="ss-btn ss-nav-btn"
              onClick={handleSeekStart}
              title="Inicio (compás 1)"
              aria-label="Ir al inicio (compás 1)"
            >
              |◄
            </button>
            <button
              type="button"
              className="ss-btn ss-nav-btn"
              onClick={() => handleStepBar(-1)}
              title="Retroceder 1 compás"
              aria-label="Retroceder 1 compás"
            >
              ◄
            </button>
            <button
              type="button"
              className={`ss-btn is-play ${studioPlaying ? "is-playing" : ""}`}
              onClick={onStudioPlayToggle}
              title={
                linkTransport
                  ? "Play / Stop compartido (Espacio)"
                  : "Play / Stop STUDIO Playlist (independiente del PLAY del T-8)"
              }
            >
              {studioPlaying ? <Square size={11} /> : <Play size={11} />}
              {studioPlaying ? "STOP STUDIO" : "PLAY STUDIO"}
            </button>
            <button
              type="button"
              className={`ss-btn ss-link-btn ${linkTransport ? "is-linked" : "is-separate"}`}
              onClick={onToggleLinkTransport}
              title={
                linkTransport
                  ? "Transporte sincronizado: T-8 PLAY y PLAY STUDIO comparten modo"
                  : "Transporte separado: T-8 PLAY toca solo patrón; PLAY STUDIO toca el Playlist"
              }
            >
              {linkTransport ? "🔗 Sync" : "SEPARADO"}
            </button>
            <button
              type="button"
              className="ss-btn ss-nav-btn"
              onClick={() => handleStepBar(1)}
              title="Avanzar 1 compás"
              aria-label="Avanzar 1 compás"
            >
              ►
            </button>
          </div>

          <div className="ss-led-readout" aria-live="off">
            <span>
              BAR {currentBarDisplay} · B{currentBeatDisplay}
            </span>
            <span className="ss-led-bpm">{bpm.toFixed(1)} BPM</span>
          </div>
        </div>

        <div className="ss-header-mid">
          <div className="ss-chip-group" role="group" aria-label="Compases totales">
            {TOTAL_BAR_PRESETS.map((bars) => (
              <button
                key={bars}
                type="button"
                className={`ss-chip ${arrangement.total_bars === bars ? "is-active" : ""}`}
                onClick={() => studio.setTotalBars(bars)}
              >
                {bars}B
              </button>
            ))}
          </div>

          <div className="ss-loop-cluster">
            <button
              type="button"
              className={`ss-chip ${arrangement.loop_enabled ? "is-active" : ""}`}
              onClick={() =>
                studio.setLoopRegion(
                  !arrangement.loop_enabled,
                  arrangement.loop_start_bar,
                  arrangement.loop_end_bar
                )
              }
              title="Activar/desactivar loop de región"
            >
              <Repeat size={10} /> LOOP
            </button>
            <input
              type="number"
              className="ss-mini-num"
              min={1}
              max={arrangement.total_bars}
              value={arrangement.loop_start_bar + 1}
              onChange={(e) => {
                const start = Math.max(0, Number(e.target.value) - 1);
                studio.setLoopRegion(
                  arrangement.loop_enabled,
                  start,
                  Math.max(start + 1, arrangement.loop_end_bar)
                );
              }}
              aria-label="Compás inicio de loop"
            />
            <span>–</span>
            <input
              type="number"
              className="ss-mini-num"
              min={arrangement.loop_start_bar + 1}
              max={arrangement.total_bars}
              value={arrangement.loop_end_bar}
              onChange={(e) => {
                const end = Math.max(arrangement.loop_start_bar + 1, Number(e.target.value));
                studio.setLoopRegion(arrangement.loop_enabled, arrangement.loop_start_bar, end);
              }}
              aria-label="Compás fin de loop"
            />
          </div>

          <button
            type="button"
            className={`ss-btn is-rec-fx ${studio.liveFxRecEnabled ? "is-active" : ""}`}
            onClick={() => studio.setLiveFxRecEnabled((v) => !v)}
            title="Grabar movimientos de Master DJ (Filtro, Crossfader, Kills, Drops) en vivo durante SONG"
          >
            <Radio size={11} /> REC FX
          </button>
        </div>

        <div className="ss-header-right">
          <button
            type="button"
            className="ss-btn"
            disabled={!studio.canUndo}
            onClick={() => studio.undo()}
            title="Deshacer último cambio en STUDIO (Ctrl+Z)"
          >
            ↶ Deshacer
          </button>
          <button
            type="button"
            className="ss-btn is-accent"
            onClick={() => handleApplyTemplate("club_drop")}
            title="Cargar estructura Intro → Build-up → DROP → Variación de 16 compases"
          >
            <Sparkles size={11} /> Plantilla Drop 16B
          </button>
          <button
            type="button"
            className="ss-btn is-accent"
            style={{
              borderColor: "#f59e0b",
              color: "#fde68a",
              background:
                "linear-gradient(135deg, rgba(245, 158, 11, 0.24), rgba(236, 72, 153, 0.24))",
              fontWeight: 700,
            }}
            onClick={() => {
              void studio.loadGirlbossFullTrack();
              setSelection(null);
              setSelectedBar(0);
            }}
            title="Cargar el track completo de 64 compases Sara Landry — GIRLBOSS (160 BPM · B♭m): 6 variaciones T-8 + Scale Lock + Scene B + 4 capas + Drops"
          >
            ⚡ GIRLBOSS FULL (64B)
          </button>
          <button
            type="button"
            className="ss-btn is-accent"
            style={{
              borderColor: "#a855f7",
              color: "#e9d5ff",
              background:
                "linear-gradient(135deg, rgba(168, 85, 247, 0.26), rgba(34, 211, 238, 0.22))",
              fontWeight: 700,
            }}
            onClick={() => {
              void studio.loadBrejchaFullTrack();
              setSelection(null);
              setSelectedBar(0);
            }}
            title="Cargar el track completo de 64 compases Boris Brejcha — Purple Noise (125 BPM · Fm / 4A): 6 variaciones T-8 + Scale Lock Fm + Scene B + 6 capas de audio separadas + Drops"
          >
            🎭 BREJCHA FULL (64B)
          </button>
          <button
            type="button"
            className={`ss-btn is-cyan ${tutUiClass("studio_export")}`}
            disabled={studio.exportingWav}
            onClick={() => {
              onExportedWav?.();
              void studio.downloadSongWav();
            }}
            title="Renderizar todo el track multi-capa + FX a WAV"
            {...tutUiProps("studio_export")}
          >
            <Download size={11} />
            {studio.exportingWav ? "Exportando..." : "Exportar Track WAV"}
          </button>
          <button
            type="button"
            className="ss-btn"
            onClick={onClose}
            aria-label="Cerrar Song Studio"
            title="Cerrar Song Studio"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* MULTI-LAYER CAPTURE BAR ("GRABAR CAPA") */}
      <div className="ss-capture-bar">
        <div className="ss-capture-section">
          <span className="ss-section-tag">GRABAR CAPA</span>
          <div className="ss-chip-group" role="group" aria-label="Fuente de grabación">
            {SOURCE_CHIPS.map((src) => (
              <button
                key={src.id}
                type="button"
                className={`ss-chip ${captureSource === src.id ? "is-active" : ""}`}
                onClick={() => setCaptureSource(src.id)}
              >
                {src.id === "mic" ? <Mic size={10} style={{ marginRight: 3, verticalAlign: -1 }} /> : null}
                {src.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="ss-btn"
            onClick={() => audioFileInputRef.current?.click()}
            title="Importar archivo WAV / MP3 a la capa seleccionada"
          >
            <Upload size={11} /> Importar Audio
          </button>
          <input
            ref={audioFileInputRef}
            type="file"
            accept="audio/*,.wav,.mp3,.ogg,.m4a,.flac"
            style={{ display: "none" }}
            onChange={(e) => void handleImportAudioFile(e)}
          />
        </div>

        <div className="ss-capture-section">
          <div className="ss-chip-group" role="group" aria-label="Duración en compases">
            {CAPTURE_LENGTH_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`ss-chip ${preset.value === 0 ? "is-free-chip" : ""} ${
                  captureBars === preset.value ? "is-active" : ""
                }`}
                onClick={() => setCaptureBars(preset.value)}
                title={
                  preset.value === 0
                    ? "Grabación libre: detén en cualquier instante con PARAR Y GUARDAR"
                    : `Grabar ${preset.label}`
                }
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="ss-field">
            <span>Capa</span>
            <select
              className="ss-select"
              value={captureTrack}
              onChange={(e) => setCaptureTrack(Number(e.target.value))}
            >
              {arrangement.tracks.map((tr, idx) => (
                <option key={idx} value={idx}>
                  {idx + 1}. {tr.name}
                </option>
              ))}
            </select>
          </label>

          <label className="ss-field">
            <span>Compás</span>
            <input
              type="number"
              className="ss-mini-num"
              min={1}
              max={arrangement.total_bars}
              value={selectedBar + 1}
              onChange={(e) =>
                setSelectedBar(clamp(Number(e.target.value) - 1, 0, arrangement.total_bars - 1))
              }
            />
          </label>

          <button
            type="button"
            className={`ss-rec-btn ${
              isInternalRecording || micRecorder.isRecording
                ? "is-recording"
                : isInternalArmed
                ? "is-armed"
                : ""
            } ${tutUiClass("studio_rec", "studio_rec_drums_l1", "studio_rec_303_l2")}`}
            onClick={() => handleTriggerCapture()}
            {...tutUiProps("studio_rec", "studio_rec_drums_l1", "studio_rec_303_l2")}
          >
            {micRecorder.isRecording
              ? activeCaptureFree
                ? `● GRABANDO LIBRE (${micRecorder.durationSec.toFixed(1)}s)`
                : `● MIC (${micRecorder.durationSec.toFixed(1)}s)`
              : isInternalRecording
              ? activeCaptureFree
                ? "● GRABANDO LIBRE..."
                : `● GRABANDO ${Math.round(telemetry.song_capture_progress * 100)}%`
              : isInternalArmed
              ? "● ESPERANDO COMPÁS..."
              : "● REC CAPA"}
          </button>

          {isInternalRecording && (
            <div
              className={`ss-rec-progress-track ${activeCaptureFree ? "is-free" : ""}`}
              aria-label="Progreso de grabación"
            >
              <div
                className={`ss-rec-progress-fill ${activeCaptureFree ? "is-free" : ""}`}
                style={
                  activeCaptureFree
                    ? undefined
                    : { width: `${Math.round(clamp(telemetry.song_capture_progress, 0, 1) * 100)}%` }
                }
              />
            </div>
          )}

          {micRecorder.isRecording && (
            <div className="ss-mic-meter" aria-label="Nivel de micrófono">
              <div
                className="ss-mic-meter-fill"
                style={{ width: `${Math.round(clamp(micRecorder.inputLevel, 0, 1) * 100)}%` }}
              />
            </div>
          )}

          {(isInternalRecording || micRecorder.isRecording) && (
            <button
              type="button"
              className={`ss-btn is-save-capture ${tutUiClass("studio_stop_save")}`}
              onClick={handleFinishCaptureEarly}
              title="Detener inmediatamente y guardar el audio grabado hasta ahora"
              {...tutUiProps("studio_stop_save")}
            >
              ■ PARAR Y GUARDAR
            </button>
          )}

          {isCapturingAny && (
            <button type="button" className="ss-btn is-danger" onClick={handleCancelCapture}>
              Cancelar
            </button>
          )}
        </div>
      </div>

      {/* DROPS & DJ FX QUICK-ADD PRESET BAR + PLAYLIST EDGE MODE TOGGLE */}
      <div className="ss-fx-preset-strip">
        <div className="ss-edge-mode-cluster">
          <div className="ss-edge-toggle" role="group" aria-label="Modo de borde de clips">
            <button
              type="button"
              className={`ss-edge-btn ${edgeMode === "trim" ? "is-trim-on" : ""}`}
              onClick={() => setEdgeMode("trim")}
              title="Arrastrar el borde derecho recorta o repite (loop) el clip sin cambiar su velocidad"
            >
              ✂ RECORTAR
            </button>
            <button
              type="button"
              className={`ss-edge-btn ${edgeMode === "stretch" ? "is-stretch-on" : ""} ${tutUiClass("studio_edge_stretch")}`}
              onClick={() => setEdgeMode("stretch")}
              title="Arrastrar el borde derecho estira o encoge el audio cambiando su velocidad/BPM"
              {...tutUiProps("studio_edge_stretch")}
            >
              ↔ ESTIRAR (BPM)
            </button>
          </div>
          <span className="ss-edge-hint" title="Mantén Shift mientras arrastras cualquier borde para estirar (BPM)">
            Shift + borde
          </span>
        </div>

        <div
          className={`ss-fx-presets-group ${tutUiClass("studio_fx_bar")}`}
          {...tutUiProps("studio_fx_bar")}
        >
          <span className="ss-fx-preset-label">DROPS &amp; DJ FX (Compás {selectedBar + 1}):</span>
          {DROP_PRESET_BUTTONS.map((p) => {
            const presetUi: TutorialUiTargetId | null =
              p.id === "filter_sweep_up"
                ? "studio_fx_filter_up"
                : p.id === "kill_bass"
                  ? "studio_fx_kill_bass"
                  : p.id === "drop_impact"
                    ? "studio_fx_drop"
                    : null;
            return (
              <button
                key={p.id}
                type="button"
                className={`ss-preset-pill ${p.isDrop ? "is-drop" : ""} ${
                  presetUi ? tutUiClass(presetUi) : ""
                }`}
                onClick={() => handleAddDropPreset(p.id)}
                {...(presetUi ? tutUiProps(presetUi) : {})}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* INTERACTIVE PLAYLIST GRID */}
      <div className="ss-playlist-wrap">
        <div className="ss-playlist-inner">
          {/* BAR RULER ROW */}
          <div className="ss-row">
            <div className="ss-row-header is-ruler-corner">
              <span>PISTAS / COMPASES</span>
              <span>{arrangement.total_bars}B</span>
            </div>
            <div
              ref={rulerRef}
              className="ss-lane-canvas ss-ruler-canvas ss-ruler-track"
              style={{ width: totalWidthPx }}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              onPointerCancel={handleRulerPointerUp}
              title="Haz clic o arrastra para mover el playhead"
            >
              {arrangement.loop_enabled && (
                <div
                  className="ss-loop-overlay"
                  style={{
                    left: arrangement.loop_start_bar * BAR_WIDTH_PX,
                    width:
                      Math.max(1, arrangement.loop_end_bar - arrangement.loop_start_bar) *
                      BAR_WIDTH_PX,
                  }}
                />
              )}
              {Array.from({ length: arrangement.total_bars }, (_, barIdx) => (
                <div
                  key={barIdx}
                  className={`ss-ruler-bar ${barIdx % 4 === 0 ? "is-phrase" : ""} ${
                    selectedBar === barIdx ? "is-selected" : ""
                  }`}
                  style={{ width: BAR_WIDTH_PX }}
                >
                  <span>{barIdx + 1}</span>
                </div>
              ))}
              <div className="ss-playhead" style={{ left: playheadX }}>
                <span className="ss-playhead-cap" />
              </div>
            </div>
          </div>

          {/* LANE 0 — T-8 PATTERNS */}
          <div className="ss-row">
            <div className="ss-row-header">
              <div className="ss-lane-title-row">
                <span className="ss-lane-badge is-pattern">T-8 PATTERNS</span>
                <div className="ss-t8-ms-group">
                  <span className="ss-lane-sub">{patternCode(bank.active_pattern)}</span>
                  <button
                    type="button"
                    className={`ss-mini-toggle is-mute ${arrangement.t8_muted ? "is-on" : ""}`}
                    onClick={() => studio.setT8Muted(!arrangement.t8_muted)}
                    title="Silenciar T-8 para escuchar solo las capas grabadas"
                    aria-label="Silenciar T-8"
                  >
                    M
                  </button>
                  <button
                    type="button"
                    className={`ss-mini-toggle is-solo ${arrangement.t8_solo ? "is-on" : ""}`}
                    onClick={() => studio.setT8Solo(!arrangement.t8_solo)}
                    title="Solo T-8"
                    aria-label="Solo T-8"
                  >
                    S
                  </button>
                </div>
              </div>
              <span className="ss-lane-sub">Clic en celda vacía para insertar patrón</span>
            </div>
            <div className="ss-lane-canvas ss-lane-pattern" style={{ width: totalWidthPx }}>
              {Array.from({ length: arrangement.total_bars }, (_, barIdx) => {
                const cellUis: TutorialUiTargetId[] =
                  barIdx === 0
                    ? ["studio_pattern_bar_0", "studio_pattern_lane"]
                    : barIdx === 4
                      ? ["studio_pattern_bar_4"]
                      : barIdx === 8
                        ? ["studio_pattern_bar_8"]
                        : barIdx === 12
                          ? ["studio_pattern_bar_12"]
                          : [];
                return (
                  <div
                    key={barIdx}
                    className={`ss-bar-cell ${barIdx % 4 === 0 ? "is-phrase" : ""} ${
                      cellUis.length > 0 ? tutUiClass(...cellUis) : ""
                    }`}
                    style={{ width: BAR_WIDTH_PX }}
                    onClick={() => handlePatternCellClick(barIdx)}
                    title={`Añadir patrón ${patternCode(bank.active_pattern)} en compás ${barIdx + 1}`}
                    {...(cellUis.length > 0 ? tutUiProps(...cellUis) : {})}
                  />
                );
              })}

              {arrangement.pattern_clips.map((clip) => {
                const isSel = selection?.kind === "pattern" && selection.id === clip.id;
                const isDragging = activeDrag?.kind === "pattern" && activeDrag.id === clip.id;
                const mutes = getDrumMuteLabels(clip.drum_mute_mask, clip.bass_muted);
                return (
                  <div
                    key={clip.id}
                    className={`ss-clip ss-pattern-clip ${isSel ? "is-selected" : ""} ${
                      clip.muted || arrangement.t8_muted ? "is-muted" : ""
                    } ${isDragging ? "is-dragging" : ""}`}
                    style={{
                      left: clip.start_bar * BAR_WIDTH_PX + 2,
                      width: Math.max(24, clip.length_bars * BAR_WIDTH_PX - 4),
                    }}
                    onPointerDown={(e) =>
                      beginDrag(e, {
                        kind: "pattern",
                        mode: "move",
                        id: clip.id,
                        origStartBar: clip.start_bar,
                        origLengthBars: clip.length_bars,
                      })
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (suppressNextClickRef.current) return;
                      setSelectedBar(Math.floor(clip.start_bar));
                      setSelection({ kind: "pattern", id: clip.id });
                    }}
                    title={`${clip.label} (${formatBars(clip.length_bars)}B) — Arrastra para mover, borde derecho para redimensionar`}
                  >
                    <div className="ss-clip-top">
                      <span className="ss-clip-title">
                        {patternCode(clip.pattern_index)} · {clip.label}
                      </span>
                      <span className="ss-clip-len">{formatBars(clip.length_bars)}B</span>
                    </div>
                    {mutes.length > 0 && (
                      <div className="ss-clip-mutes">
                        {mutes.map((m) => (
                          <span key={m} className="ss-mute-chip">
                            -{m}
                          </span>
                        ))}
                      </div>
                    )}
                    <div
                      className="ss-resize-handle"
                      onPointerDown={(e) =>
                        beginDrag(e, {
                          kind: "pattern",
                          mode: "resize",
                          id: clip.id,
                          origStartBar: clip.start_bar,
                          origLengthBars: clip.length_bars,
                        })
                      }
                      onClick={(e) => e.stopPropagation()}
                      title="Arrastrar para cambiar duración del patrón"
                    />
                  </div>
                );
              })}

              <div className="ss-playhead" style={{ left: playheadX }} />
            </div>
          </div>

          {/* LANE 1 — DROPS & DJ FX */}
          <div className="ss-row">
            <div className="ss-row-header">
              <div className="ss-lane-title-row">
                <span className="ss-lane-badge is-fx">DROPS &amp; DJ FX</span>
                <span className="ss-lane-sub">{arrangement.automation_events.length} ev</span>
              </div>
              <span className="ss-lane-sub">Regiones WYSIWYG (arrastra o redimensiona)</span>
            </div>
            <div
              className="ss-lane-canvas ss-lane-fx"
              style={{
                width: totalWidthPx,
                height: Math.max(46, fxSubLanes.rowCount * 30 + 12),
              }}
            >
              {Array.from({ length: arrangement.total_bars }, (_, barIdx) => (
                <div
                  key={barIdx}
                  className={`ss-bar-cell ${barIdx % 4 === 0 ? "is-phrase" : ""}`}
                  style={{ width: BAR_WIDTH_PX }}
                  onClick={() => setSelectedBar(barIdx)}
                  title={`Seleccionar compás ${barIdx + 1} para insertar FX`}
                />
              ))}

              {arrangement.automation_events.map((evt) => {
                const startBarPos = evt.bar + evt.beat / 4;
                const posX = startBarPos * BAR_WIDTH_PX;
                const isSel = selection?.kind === "automation" && selection.id === evt.id;
                const isDragging = activeDrag?.kind === "automation" && activeDrag.id === evt.id;
                const isDrop = evt.action.kind === "trigger_drop_snapback";
                const isRamp =
                  evt.action.kind === "set_master_filter" ||
                  evt.action.kind === "set_crossfader";
                const isKill = evt.action.kind === "set_isolator";
                const isPunch = evt.action.kind === "set_punch_in_fx";

                if (evt.duration_bars > 0) {
                  const subRow = fxSubLanes.rowById.get(evt.id) ?? 0;
                  return (
                    <div
                      key={evt.id}
                      className={`ss-fx-region ${
                        isRamp ? "is-ramp" : isKill ? "is-sustained is-kill" : isPunch ? "is-sustained is-punch" : "is-sustained"
                      } ${isSel ? "is-selected" : ""} ${isDragging ? "is-dragging" : ""}`}
                      style={{
                        left: posX,
                        width: Math.max(24, evt.duration_bars * BAR_WIDTH_PX),
                        top: 6 + subRow * 30,
                        height: 26,
                        bottom: "auto",
                      }}
                      onPointerDown={(e) =>
                        beginDrag(e, {
                          kind: "automation",
                          mode: "move",
                          id: evt.id,
                          origStartBar: startBarPos,
                          origLengthBars: evt.duration_bars,
                        })
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        if (suppressNextClickRef.current) return;
                        setSelectedBar(evt.bar);
                        setSelection({ kind: "automation", id: evt.id });
                      }}
                      title={`${evt.label} · Compás ${evt.bar + 1}.${evt.beat + 1} · Duración ${formatBars(evt.duration_bars)}B (aplica solo dentro de esta región)`}
                    >
                      <div className="ss-fx-region-inner">
                        <span className="ss-fx-region-label">{evt.label}</span>
                        <span className="ss-fx-region-dur">{formatBars(evt.duration_bars)}B</span>
                      </div>
                      <div
                        className="ss-resize-handle is-fx-handle"
                        onPointerDown={(e) =>
                          beginDrag(e, {
                            kind: "automation",
                            mode: "resize",
                            id: evt.id,
                            origStartBar: startBarPos,
                            origLengthBars: evt.duration_bars,
                          })
                        }
                        onClick={(e) => e.stopPropagation()}
                        title="Arrastrar para cambiar la duración de esta región FX"
                      />
                    </div>
                  );
                }

                return (
                  <div
                    key={evt.id}
                    className={`ss-fx-flag ${isDrop ? "is-drop" : ""} ${
                      isSel ? "is-selected" : ""
                    } ${isDragging ? "is-dragging" : ""}`}
                    style={{ left: posX }}
                    onPointerDown={(e) =>
                      beginDrag(e, {
                        kind: "automation",
                        mode: "move",
                        id: evt.id,
                        origStartBar: startBarPos,
                        origLengthBars: 0,
                      })
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (suppressNextClickRef.current) return;
                      setSelectedBar(evt.bar);
                      setSelection({ kind: "automation", id: evt.id });
                    }}
                    title={`${evt.label} (Disparo instantáneo · Compás ${evt.bar + 1}.${evt.beat + 1})`}
                  >
                    <span className="ss-fx-flag-stem" aria-hidden="true" />
                    <span className="ss-fx-flag-pill">{evt.label}</span>
                  </div>
                );
              })}

              <div className="ss-playhead" style={{ left: playheadX }} />
            </div>
          </div>

          {/* LANES 2..N — MULTI-LAYER AUDIO TRACKS */}
          {visibleTrackIndices.map((trackIdx) => {
            const track = arrangement.tracks[trackIdx];
            const color = TRACK_COLORS[trackIdx % TRACK_COLORS.length];
            const trackClips = arrangement.audio_clips.filter((c) => c.track_index === trackIdx);
            const audioSubLanes = assignSubLanes(
              trackClips.map((c) => ({
                id: c.id,
                start: c.start_bar,
                end: c.start_bar + c.length_bars,
              }))
            );
            const isStacked = audioSubLanes.rowCount > 1;
            const audioLaneHeight = isStacked ? audioSubLanes.rowCount * 46 + 8 : 62;
            const isTarget = captureTrack === trackIdx;
            return (
              <div key={trackIdx} className="ss-row">
                <div
                  className={`ss-row-header ${isTarget ? "is-target-layer" : ""}`}
                  onClick={() => setCaptureTrack(trackIdx)}
                >
                  <div className="ss-track-top">
                    <span className="ss-track-swatch" style={{ background: color }} />
                    <input
                      type="text"
                      className="ss-track-name-input"
                      value={track.name}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => studio.updateTrackParams(trackIdx, { name: e.target.value })}
                      aria-label={`Nombre de pista ${trackIdx + 1}`}
                    />
                    <button
                      type="button"
                      className={`ss-mini-toggle is-mute ${track.muted ? "is-on" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        studio.updateTrackParams(trackIdx, { muted: !track.muted });
                      }}
                      title="Mute"
                    >
                      M
                    </button>
                    <button
                      type="button"
                      className={`ss-mini-toggle is-solo ${track.solo ? "is-on" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        studio.updateTrackParams(trackIdx, { solo: !track.solo });
                      }}
                      title="Solo"
                    >
                      S
                    </button>
                    <button
                      type="button"
                      className={`ss-mini-toggle is-arm ${isTarget ? "is-on" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTriggerCapture(trackIdx);
                      }}
                      title={`Grabar capa en ${track.name}`}
                    >
                      ●
                    </button>
                  </div>

                  <div className="ss-track-sliders" onClick={(e) => e.stopPropagation()}>
                    <label className="ss-slider-cell" title={`Volumen ${Math.round(track.level * 100)}%`}>
                      <span className="ss-slider-label">
                        <span>VOL</span>
                        <span>{Math.round(track.level * 100)}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.01}
                        value={track.level}
                        onChange={(e) =>
                          studio.updateTrackParams(trackIdx, { level: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label
                      className={`ss-slider-cell ${
                        trackIdx === 0 ? tutUiClass("studio_layer1_flt") : ""
                      }`}
                      title={`Filtro bipolar ${Math.round(track.filter * 100)}%`}
                      {...(trackIdx === 0 ? tutUiProps("studio_layer1_flt") : {})}
                    >
                      <span className="ss-slider-label">
                        <span>FLT</span>
                        <span>{Math.round(track.filter * 100)}</span>
                      </span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.01}
                        value={track.filter}
                        onChange={(e) =>
                          studio.updateTrackParams(trackIdx, { filter: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="ss-slider-cell" title={`Sidechain kick ${Math.round(track.sidechain * 100)}%`}>
                      <span className="ss-slider-label">
                        <span>SC</span>
                        <span>{Math.round(track.sidechain * 100)}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={track.sidechain}
                        onChange={(e) =>
                          studio.updateTrackParams(trackIdx, { sidechain: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="ss-slider-cell" title={`Envío FX Delay/Reverb ${Math.round(track.fx_send * 100)}%`}>
                      <span className="ss-slider-label">
                        <span>FX</span>
                        <span>{Math.round(track.fx_send * 100)}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={track.fx_send}
                        onChange={(e) =>
                          studio.updateTrackParams(trackIdx, { fx_send: Number(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                </div>

                <div
                  className="ss-lane-canvas ss-lane-audio"
                  style={{ width: totalWidthPx, height: audioLaneHeight }}
                >
                  {Array.from({ length: arrangement.total_bars }, (_, barIdx) => (
                    <div
                      key={barIdx}
                      className={`ss-bar-cell ${barIdx % 4 === 0 ? "is-phrase" : ""}`}
                      style={{ width: BAR_WIDTH_PX }}
                      onClick={() => {
                        setCaptureTrack(trackIdx);
                        setSelectedBar(barIdx);
                      }}
                      title={`Seleccionar ${track.name} · Compás ${barIdx + 1}`}
                    />
                  ))}

                  {trackClips.map((clip) => {
                    const isSel = selection?.kind === "audio" && selection.id === clip.id;
                    const isDragging = activeDrag?.kind === "audio" && activeDrag.id === clip.id;
                    const isStretched = Math.abs(clip.playback_rate - 1) > 0.01;
                    const effectiveBpm = Math.round(bpm * clip.playback_rate);
                    const wavePath = buildWaveformPath(waveforms[clip.buffer_id]);
                    const subRow = audioSubLanes.rowById.get(clip.id) ?? 0;
                    return (
                      <div
                        key={clip.id}
                        className={`ss-clip ss-audio-clip ${isSel ? "is-selected" : ""} ${
                          clip.muted || track.muted ? "is-muted" : ""
                        } ${isDragging ? "is-dragging" : ""}`}
                        style={{
                          left: clip.start_bar * BAR_WIDTH_PX + 2,
                          width: Math.max(24, clip.length_bars * BAR_WIDTH_PX - 4),
                          borderColor: color,
                          top: 4 + subRow * 46,
                          height: isStacked ? 42 : 54,
                          bottom: "auto",
                        }}
                        onPointerDown={(e) =>
                          beginDrag(e, {
                            kind: "audio",
                            mode: "move",
                            id: clip.id,
                            origStartBar: clip.start_bar,
                            origLengthBars: clip.length_bars,
                            origTrackIdx: trackIdx,
                          })
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          if (suppressNextClickRef.current) return;
                          setCaptureTrack(trackIdx);
                          setSelectedBar(Math.floor(clip.start_bar));
                          setSelection({ kind: "audio", id: clip.id });
                        }}
                        title={`${clip.label} (${formatBars(clip.length_bars)}B${
                          isStretched ? ` · ${clip.playback_rate.toFixed(2)}× · ${effectiveBpm} BPM` : ""
                        }) — Arrastra para mover horizontal/vertical, borde derecho para ${
                          edgeMode === "stretch" ? "estirar (BPM)" : "recortar/loop (Shift = estirar)"
                        }`}
                      >
                        <div className="ss-clip-top">
                          <span className="ss-clip-title">
                            {clip.loop_buffer ? "↻ " : ""}
                            {clip.label}
                          </span>
                          <span className="ss-clip-len">{formatBars(clip.length_bars)}B</span>
                        </div>
                        {isStretched && (
                          <div className="ss-clip-badges">
                            <span
                              className={`ss-stretch-badge ${
                                clip.stretch_mode === "time_stretch" ? "is-warp" : ""
                              }`}
                            >
                              {clip.playback_rate.toFixed(2)}× · {effectiveBpm} BPM
                              {clip.stretch_mode === "time_stretch" ? " · WARP" : ""}
                            </span>
                          </div>
                        )}
                        <svg
                          className="ss-waveform-svg"
                          viewBox="0 0 100 24"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          <path
                            d={wavePath}
                            stroke={color}
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </svg>
                        <div
                          className={`ss-resize-handle ${
                            edgeMode === "stretch" ? "is-stretch-mode" : ""
                          }`}
                          onPointerDown={(e) =>
                            beginDrag(e, {
                              kind: "audio",
                              mode: "resize",
                              id: clip.id,
                              origStartBar: clip.start_bar,
                              origLengthBars: clip.length_bars,
                              origTrackIdx: trackIdx,
                            })
                          }
                          onClick={(e) => e.stopPropagation()}
                          title={
                            edgeMode === "stretch"
                              ? "Arrastrar para estirar/encoger velocidad (BPM)"
                              : "Arrastrar para recortar/loop · Shift + arrastrar para estirar (BPM)"
                          }
                        />
                      </div>
                    );
                  })}

                  <div className="ss-playhead" style={{ left: playheadX }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* EXPAND LAYERS & PROJECT ACTIONS */}
      <div className="ss-layers-footer">
        <button
          type="button"
          className="ss-btn"
          onClick={() => setShowAllLayers((v) => !v)}
        >
          {showAllLayers ? <Layers size={11} /> : <Plus size={11} />}
          {showAllLayers ? "Ocultar capas vacías (5–8)" : "Mostrar 8 Capas"}
        </button>

        <button
          type="button"
          className="ss-btn is-danger"
          onClick={() => {
            setSelection(null);
            void studio.clearSong();
          }}
          title="Limpiar todos los clips y capas del proyecto actual"
        >
          <Trash2 size={11} /> Limpiar Proyecto
        </button>
      </div>

      {/* COMPACT SELECTION INSPECTOR */}
      {selectedPatternClip && (
        <div className="ss-inspector">
          <div className="ss-inspector-head">
            <span className="ss-inspector-title">
              INSPECTOR · PATRÓN T-8 ({patternCode(selectedPatternClip.pattern_index)})
            </span>
            <div className="ss-capture-section">
              <button
                type="button"
                className={`ss-btn is-accent ${tutUiClass("studio_make_unique")}`}
                onClick={() => studio.makePatternClipUnique(selectedPatternClip.id)}
                title="Clona este patrón a un slot libre del banco T-8 para editar una variación única"
                {...tutUiProps("studio_make_unique")}
              >
                ★ Make Unique (Variación)
              </button>
              <button
                type="button"
                className="ss-btn"
                onClick={() => {
                  const copy = studio.duplicatePatternClip(selectedPatternClip.id);
                  if (copy) setSelection({ kind: "pattern", id: copy.id });
                }}
              >
                <Copy size={11} /> Duplicar
              </button>
              <button
                type="button"
                className={`ss-btn ${selectedPatternClip.muted ? "is-accent" : ""}`}
                onClick={() =>
                  studio.updatePatternClip(selectedPatternClip.id, {
                    muted: !selectedPatternClip.muted,
                  })
                }
              >
                <VolumeX size={11} /> {selectedPatternClip.muted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                className="ss-btn is-danger"
                onClick={() => {
                  studio.deletePatternClip(selectedPatternClip.id);
                  setSelection(null);
                }}
              >
                <Trash2 size={11} /> Eliminar
              </button>
            </div>
          </div>

          <div className="ss-inspector-fields">
            <label className="ss-field">
              <span>Patrón</span>
              <select
                className="ss-select"
                value={selectedPatternClip.pattern_index}
                onChange={(e) => {
                  const patIdx = Number(e.target.value);
                  const patName = bank.patterns[patIdx]?.name || `Pattern ${patIdx + 1}`;
                  studio.updatePatternClip(selectedPatternClip.id, {
                    pattern_index: patIdx,
                    label: `${patternCode(patIdx)} · ${patName}`,
                  });
                }}
              >
                {bank.patterns.map((p, idx) => (
                  <option key={idx} value={idx}>
                    {patternCode(idx)} · {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="ss-field">
              <span>Inicio</span>
              <input
                type="number"
                className="ss-mini-num"
                min={1}
                max={arrangement.total_bars}
                step={0.25}
                value={Number((selectedPatternClip.start_bar + 1).toFixed(2))}
                onChange={(e) =>
                  studio.updatePatternClip(selectedPatternClip.id, {
                    start_bar: Math.max(0, Number(e.target.value) - 1),
                  })
                }
              />
            </label>

            <label className="ss-field">
              <span>Compases</span>
              <input
                type="number"
                className="ss-mini-num"
                min={0.25}
                max={32}
                step={0.25}
                value={Number(selectedPatternClip.length_bars.toFixed(2))}
                onChange={(e) =>
                  studio.updatePatternClip(selectedPatternClip.id, {
                    length_bars: Math.max(0.25, Number(e.target.value)),
                  })
                }
              />
            </label>

            <div className="ss-field">
              <span>Mutes del bloque:</span>
              <div className="ss-mute-pills">
                {DRUM_TRACKS.map((tr, idx) => {
                  const isMuted = (selectedPatternClip.drum_mute_mask & (1 << idx)) !== 0;
                  return (
                    <button
                      key={tr}
                      type="button"
                      className={`ss-inst-pill ${isMuted ? "is-muted" : ""}`}
                      onClick={() =>
                        studio.updatePatternClip(selectedPatternClip.id, {
                          drum_mute_mask: selectedPatternClip.drum_mute_mask ^ (1 << idx),
                        })
                      }
                    >
                      {tr}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={`ss-inst-pill ${selectedPatternClip.bass_muted ? "is-muted" : ""}`}
                  onClick={() =>
                    studio.updatePatternClip(selectedPatternClip.id, {
                      bass_muted: !selectedPatternClip.bass_muted,
                    })
                  }
                >
                  303
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedAudioClip && (
        <div className="ss-inspector">
          <div className="ss-inspector-head">
            <span className="ss-inspector-title">INSPECTOR · CLIP DE AUDIO</span>
            <div className="ss-capture-section">
              <button
                type="button"
                className={`ss-btn ${selectedAudioClip.loop_buffer ? "is-cyan" : ""}`}
                onClick={() =>
                  studio.updateAudioClip(selectedAudioClip.id, {
                    loop_buffer: !selectedAudioClip.loop_buffer,
                  })
                }
              >
                <Repeat size={11} /> Loop
              </button>
              <button
                type="button"
                className="ss-btn"
                onClick={() => {
                  const copy = studio.duplicateAudioClip(selectedAudioClip.id);
                  if (copy) setSelection({ kind: "audio", id: copy.id });
                }}
              >
                <Copy size={11} /> Duplicar
              </button>
              <button
                type="button"
                className={`ss-btn ${selectedAudioClip.muted ? "is-accent" : ""}`}
                onClick={() =>
                  studio.updateAudioClip(selectedAudioClip.id, {
                    muted: !selectedAudioClip.muted,
                  })
                }
              >
                <VolumeX size={11} /> {selectedAudioClip.muted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                className="ss-btn is-danger"
                onClick={() => {
                  studio.deleteAudioClip(selectedAudioClip.id);
                  setSelection(null);
                }}
              >
                <Trash2 size={11} /> Eliminar
              </button>
            </div>
          </div>

          <div className="ss-inspector-fields">
            <label className="ss-field">
              <span>Nombre</span>
              <input
                type="text"
                className="ss-name-input"
                value={selectedAudioClip.label}
                onChange={(e) =>
                  studio.updateAudioClip(selectedAudioClip.id, { label: e.target.value })
                }
              />
            </label>

            <label className="ss-field">
              <span>Capa</span>
              <select
                className="ss-select"
                value={selectedAudioClip.track_index}
                onChange={(e) =>
                  studio.updateAudioClip(selectedAudioClip.id, {
                    track_index: Number(e.target.value),
                  })
                }
              >
                {arrangement.tracks.map((tr, idx) => (
                  <option key={idx} value={idx}>
                    {idx + 1}. {tr.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="ss-field">
              <span>Inicio</span>
              <input
                type="number"
                className="ss-mini-num"
                min={1}
                max={arrangement.total_bars}
                step={0.25}
                value={Number((selectedAudioClip.start_bar + 1).toFixed(2))}
                onChange={(e) =>
                  studio.updateAudioClip(selectedAudioClip.id, {
                    start_bar: Math.max(0, Number(e.target.value) - 1),
                  })
                }
              />
            </label>

            <label className="ss-field">
              <span>Compases</span>
              <input
                type="number"
                className="ss-mini-num"
                min={0.25}
                max={32}
                step={0.25}
                value={Number(selectedAudioClip.length_bars.toFixed(2))}
                onChange={(e) =>
                  studio.updateAudioClip(selectedAudioClip.id, {
                    length_bars: Math.max(0.25, Number(e.target.value)),
                  })
                }
              />
            </label>

            <label className="ss-field">
              <span>Gain {Math.round(selectedAudioClip.gain * 100)}%</span>
              <input
                type="range"
                min={0}
                max={2.5}
                step={0.02}
                value={selectedAudioClip.gain}
                onChange={(e) =>
                  studio.updateAudioClip(selectedAudioClip.id, { gain: Number(e.target.value) })
                }
              />
            </label>

            <div className="ss-field ss-speed-field">
              <span>
                Velocidad / BPM{" "}
                <strong className="ss-speed-readout">
                  {selectedAudioClip.playback_rate.toFixed(2)}× ·{" "}
                  {Math.round(bpm * selectedAudioClip.playback_rate)} BPM
                </strong>
              </span>
              <input
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={selectedAudioClip.playback_rate}
                onChange={(e) => {
                  const nextRate = clamp(Number(e.target.value), 0.25, 4);
                  const srcBars =
                    selectedAudioClip.source_bars > 0
                      ? selectedAudioClip.source_bars
                      : selectedAudioClip.length_bars;
                  const maxLen = Math.max(0.125, MAX_SONG_BARS - selectedAudioClip.start_bar);
                  const nextLen = clamp(srcBars / nextRate, 0.125, maxLen);
                  studio.updateAudioClip(selectedAudioClip.id, {
                    playback_rate: nextRate,
                    length_bars: nextLen,
                    source_bars: srcBars,
                  });
                }}
              />
              <button
                type="button"
                className="ss-chip"
                onClick={() => {
                  const srcBars =
                    selectedAudioClip.source_bars > 0
                      ? selectedAudioClip.source_bars
                      : selectedAudioClip.length_bars;
                  const maxLen = Math.max(0.125, MAX_SONG_BARS - selectedAudioClip.start_bar);
                  studio.updateAudioClip(selectedAudioClip.id, {
                    playback_rate: 1,
                    length_bars: clamp(srcBars, 0.125, maxLen),
                    source_bars: srcBars,
                  });
                }}
                title="Restablecer velocidad original (1.00×)"
              >
                <RotateCcw size={9} style={{ marginRight: 2, verticalAlign: -1 }} />
                1×
              </button>
            </div>

            <div className="ss-field">
              <span>Stretch</span>
              <div className="ss-chip-group" role="group" aria-label="Modo de time-stretch">
                <button
                  type="button"
                  className={`ss-chip ${
                    selectedAudioClip.stretch_mode === "varispeed" ? "is-active" : ""
                  }`}
                  onClick={() =>
                    studio.updateAudioClip(selectedAudioClip.id, { stretch_mode: "varispeed" })
                  }
                >
                  Varispeed (Tono)
                </button>
                <button
                  type="button"
                  className={`ss-chip ${
                    selectedAudioClip.stretch_mode === "time_stretch" ? "is-active" : ""
                  }`}
                  onClick={() =>
                    studio.updateAudioClip(selectedAudioClip.id, { stretch_mode: "time_stretch" })
                  }
                >
                  Warp (Mismo Tono)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedAutomationEvent && (
        <div className="ss-inspector">
          <div className="ss-inspector-head">
            <span className="ss-inspector-title">INSPECTOR · AUTOMATIZACIÓN FX / DROP</span>
            <button
              type="button"
              className="ss-btn is-danger"
              onClick={() => {
                studio.deleteAutomationEvent(selectedAutomationEvent.id);
                setSelection(null);
              }}
            >
              <Trash2 size={11} /> Eliminar
            </button>
          </div>

          <div className="ss-inspector-fields">
            <label className="ss-field">
              <span>Etiqueta</span>
              <input
                type="text"
                className="ss-name-input"
                value={selectedAutomationEvent.label}
                onChange={(e) =>
                  studio.updateAutomationEvent(selectedAutomationEvent.id, {
                    label: e.target.value,
                  })
                }
              />
            </label>

            <label className="ss-field">
              <span>Compás</span>
              <input
                type="number"
                className="ss-mini-num"
                min={1}
                max={arrangement.total_bars}
                value={selectedAutomationEvent.bar + 1}
                onChange={(e) =>
                  studio.updateAutomationEvent(selectedAutomationEvent.id, {
                    bar: Math.max(0, Number(e.target.value) - 1),
                  })
                }
              />
            </label>

            <label className="ss-field">
              <span>Beat (1–4)</span>
              <input
                type="number"
                className="ss-mini-num"
                min={1}
                max={4}
                step={1}
                value={Math.floor(selectedAutomationEvent.beat) + 1}
                onChange={(e) =>
                  studio.updateAutomationEvent(selectedAutomationEvent.id, {
                    beat: clamp(Math.round(Number(e.target.value)) - 1, 0, 3),
                  })
                }
              />
            </label>

            {selectedAutomationEvent.duration_bars > 0 && (
              <label className="ss-field">
                <span>Duración (compases)</span>
                <input
                  type="number"
                  className="ss-mini-num"
                  min={0.25}
                  max={arrangement.total_bars}
                  step={0.25}
                  value={Number(selectedAutomationEvent.duration_bars.toFixed(2))}
                  onChange={(e) =>
                    studio.resizeAutomationEvent(
                      selectedAutomationEvent.id,
                      Math.max(0.25, Number(e.target.value))
                    )
                  }
                />
              </label>
            )}

            {(selectedAutomationEvent.action.kind === "set_master_filter" ||
              selectedAutomationEvent.action.kind === "set_crossfader") && (
              <>
                <label className="ss-field">
                  <span>Rampa (compases)</span>
                  <input
                    type="number"
                    className="ss-mini-num"
                    min={0}
                    max={16}
                    step={1}
                    value={Math.round(selectedAutomationEvent.action.ramp_bars)}
                    onChange={(e) => {
                      const act = selectedAutomationEvent.action;
                      if (act.kind === "set_master_filter" || act.kind === "set_crossfader") {
                        studio.updateAutomationEvent(selectedAutomationEvent.id, {
                          action: {
                            ...act,
                            ramp_bars: clamp(Math.round(Number(e.target.value)), 0, 16),
                          },
                        });
                      }
                    }}
                  />
                </label>

                <label className="ss-field">
                  <span>
                    Objetivo{" "}
                    {selectedAutomationEvent.action.kind === "set_master_filter"
                      ? `${Math.round(selectedAutomationEvent.action.value * 100)}%`
                      : `${Math.round(selectedAutomationEvent.action.value * 100)}%`}
                  </span>
                  <input
                    type="range"
                    min={selectedAutomationEvent.action.kind === "set_master_filter" ? -1 : 0}
                    max={1}
                    step={0.02}
                    value={selectedAutomationEvent.action.value}
                    onChange={(e) => {
                      const act = selectedAutomationEvent.action;
                      if (act.kind === "set_master_filter" || act.kind === "set_crossfader") {
                        studio.updateAutomationEvent(selectedAutomationEvent.id, {
                          action: {
                            ...act,
                            value: Number(e.target.value),
                          },
                        });
                      }
                    }}
                  />
                </label>
              </>
            )}
          </div>
        </div>
      )}

      {/* STATUS FEEDBACK BANNER */}
      <div className="ss-status-banner">
        <span>{studio.studioStatus}</span>
        {micRecorder.error && <span className="ss-status-error">{micRecorder.error}</span>}
      </div>

      {/* KEYBOARD SHORTCUT LEGEND */}
      <div className="ss-shortcut-legend" aria-label="Atajos de teclado de Song Studio">
        Ctrl+C/V Copiar/Pegar · Ctrl+D Duplicar · Supr Eliminar · Ctrl+Z Deshacer · ←/→ Mover
      </div>
    </section>
  );
}
