import { useCallback, useEffect, useRef, useState } from "react";
import {
  arrayBufferToFloat32,
  clearStoredSongProject,
  computeStereoWaveformPeaks,
  deleteStoredSongBuffer,
  downloadWavBytes,
  float32ToArrayBuffer,
  loadAllStoredSongBuffers,
  loadStoredSongProject,
  normalizeSongArrangement,
  pruneUnusedSongBuffers,
  saveStoredSongArrangement,
  saveStoredSongBuffer,
  StoredSongBufferRecord,
} from "../storage/songProjectStorage";
import {
  BREJCHA_SCENE_B,
  buildBrejchaFullArrangement,
  buildBrejchaPatterns,
  synthBrejchaImpactPcm,
  synthBrejchaMaskPadPcm,
  synthBrejchaMinimalTopPcm,
  synthBrejchaPluckArpPcm,
  synthBrejchaRiserPcm,
  synthBrejchaRolling303Pcm,
  synthBrejchaSubPulsePcm,
} from "../studio/brejchaFullTrack";
import {
  buildGirlbossFullArrangement,
  buildGirlbossPatterns,
  GIRLBOSS_SCENE_B,
  synthGirlbossAcidLeadPcm,
  synthGirlbossDarkDronePcm,
  synthGirlbossImpactPcm,
  synthGirlbossRiserPcm,
  synthGirlbossRumblePcm,
} from "../studio/girlbossFullTrack";
import {
  ArmSongCaptureParams,
  createDefaultSongArrangement,
  MAX_SONG_AUDIO_TRACKS,
  MAX_SONG_BARS,
  Pattern,
  PatternBank,
  patternCode,
  PatternScope,
  PerformanceScene,
  SongArrangement,
  SongAudioClip,
  SongAutomationAction,
  SongAutomationEvent,
  SongCaptureSource,
  SongPatternClip,
  SongTrackParams,
  TelemetrySnapshot,
} from "../types/t8";

export type DropPresetId =
  | "filter_sweep_up"
  | "filter_dive"
  | "kill_bass"
  | "scene_build"
  | "tape_stop"
  | "echo_out"
  | "backspin"
  | "drop_impact"
  | "reset_dj";

export type SongTemplateId = "club_drop" | "blank";

export type SongClipboardItem =
  | { kind: "pattern"; clip: Omit<SongPatternClip, "id"> }
  | { kind: "audio"; clip: Omit<SongAudioClip, "id"> }
  | { kind: "automation"; event: Omit<SongAutomationEvent, "id"> };

export interface UseSongStudioOptions {
  bank: PatternBank;
  telemetry: TelemetrySnapshot;
  sampleRate: number;
  engineReady?: boolean;
  engineStatus?: string;
  setSongMode: (enabled: boolean) => void;
  setSongArrangement: (arrangement: SongArrangement) => void;
  seekSongBar: (bar: number) => void;
  seekSongPosition: (barPos: number) => void;
  loadSongBufferPcm: (
    bufferId: number,
    samplesL: Float32Array | number[],
    samplesR: Float32Array | number[]
  ) => void;
  removeSongBuffer: (bufferId: number) => void;
  armSongCapture: (params: ArmSongCaptureParams) => void;
  cancelSongCapture: () => void;
  finishSongCaptureEarly: () => void;
  requestSongBufferWaveform: (bufferId: number, bins?: number) => Promise<number[]>;
  requestSongBufferPcm: (
    bufferId: number
  ) => Promise<{ samplesL: Float32Array; samplesR: Float32Array }>;
  exportSongWav: (fileName?: string) => Promise<Uint8Array>;
  copyPattern: (dest: number, scope: PatternScope) => void;
  selectPattern: (index: number) => void;
  replacePattern?: (index: number, pattern: Pattern) => void;
  onConfigureDjForGirlboss?: (sceneB: PerformanceScene) => void;
  onConfigureDjForBrejcha?: (sceneB: PerformanceScene) => void;
  setPlaying: (playing: boolean) => void;
}

export interface ArmLayerCaptureOptions {
  trackIndex: number;
  startBar: number;
  bars: number;
  source: SongCaptureSource;
  label?: string;
  autoPlay?: boolean;
}

export interface ImportPcmClipOptions {
  trackIndex: number;
  startBar: number;
  bars: number;
  samplesL: Float32Array;
  samplesR: Float32Array;
  label: string;
  sampleRate?: number;
  loopBuffer?: boolean;
}

interface PendingCaptureMeta {
  trackIndex: number;
  startBar: number;
  bars: number;
  source: SongCaptureSource;
  bufferId: number;
  clipId: number;
  label: string;
}

const AUTOSAVE_DEBOUNCE_MS = 350;
const MAX_UNDO_HISTORY = 30;
const OVERLAP_EPS = 1e-4;

function findNonOverlappingPatternStart(
  others: SongPatternClip[],
  desiredStart: number,
  lengthBars: number,
  fallbackStart: number
): number {
  const maxStart = Math.max(0, MAX_SONG_BARS - lengthBars);
  const target = clamp(desiredStart, 0, maxStart);
  const sorted = others
    .slice()
    .sort((a, b) => a.start_bar - b.start_bar || a.id - b.id);

  const overlapsAny = (start: number) =>
    sorted.some(
      (o) =>
        start < o.start_bar + o.length_bars - OVERLAP_EPS &&
        start + lengthBars > o.start_bar + OVERLAP_EPS
    );

  if (!overlapsAny(target)) {
    return target;
  }

  const gaps: { start: number; end: number }[] = [];
  let cursor = 0;
  for (const o of sorted) {
    if (o.start_bar - cursor >= lengthBars - OVERLAP_EPS) {
      gaps.push({ start: cursor, end: o.start_bar - lengthBars });
    }
    cursor = Math.max(cursor, o.start_bar + o.length_bars);
  }
  if (MAX_SONG_BARS - cursor >= lengthBars - OVERLAP_EPS) {
    gaps.push({ start: cursor, end: MAX_SONG_BARS - lengthBars });
  }

  if (gaps.length === 0) {
    return clamp(fallbackStart, 0, maxStart);
  }

  let bestStart = clamp(fallbackStart, 0, maxStart);
  let bestDist = Infinity;
  for (const gap of gaps) {
    const candidate = clamp(target, gap.start, Math.max(gap.start, gap.end));
    const snapped = clamp(snapQuarterBar(candidate), gap.start, Math.max(gap.start, gap.end));
    const dist = Math.abs(snapped - target);
    if (dist < bestDist) {
      bestDist = dist;
      bestStart = snapped;
    }
  }
  return bestStart;
}

const CAPTURE_SOURCE_LABELS: Record<SongCaptureSource, string> = {
  live_t8_no_song: "T-8 Mix",
  drums_only: "Drums Only",
  bass_only: "Bass 303",
  full_mix: "Full Mix",
};

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clampTrackIndex(index: number): number {
  return clamp(Math.floor(finiteOr(index, 0)), 0, MAX_SONG_AUDIO_TRACKS - 1);
}

function clampPatternIndex(index: number): number {
  return clamp(Math.floor(finiteOr(index, 0)), 0, 63);
}

function clampBar(bar: number, maxBar = MAX_SONG_BARS - 1): number {
  return clamp(Math.floor(finiteOr(bar, 0)), 0, Math.max(0, maxBar));
}

function snapQuarterBar(value: number): number {
  return Math.round(value * 4) / 4;
}

function clampFractionalBar(bar: number, maxBar = MAX_SONG_BARS - 0.25): number {
  return clamp(finiteOr(bar, 0), 0, Math.max(0, maxBar));
}

function clampClipLength(lengthBars: number, startBar: number, minLength = 0.25): number {
  const maxLen = Math.max(minLength, MAX_SONG_BARS - startBar);
  return clamp(finiteOr(lengthBars, 4), minLength, maxLen);
}

function clampBeat(beat: number): number {
  return clamp(Math.floor(finiteOr(beat, 0)), 0, 3);
}

function sortAutomationEvents(events: SongAutomationEvent[]): SongAutomationEvent[] {
  return events
    .slice()
    .sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.id - b.id);
}

function expandArrangementForRange(
  arrangement: SongArrangement,
  endBar: number
): SongArrangement {
  const needed = clamp(Math.ceil(endBar), 1, MAX_SONG_BARS);
  if (needed <= arrangement.total_bars) {
    return arrangement;
  }
  const loopMatchedEnd = arrangement.loop_end_bar === arrangement.total_bars;
  return {
    ...arrangement,
    total_bars: needed,
    loop_end_bar: loopMatchedEnd ? needed : Math.min(arrangement.loop_end_bar, needed),
  };
}

function buildDropPresetEvent(
  presetId: DropPresetId,
  bar: number,
  beat: number
): Omit<SongAutomationEvent, "id"> {
  const safeBar = clampBar(bar);
  const safeBeat = clampBeat(beat);

  switch (presetId) {
    case "filter_sweep_up":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 2,
        label: "HPF Sweep Up",
        action: { kind: "set_master_filter", value: 0.72, ramp_bars: 2 },
      };
    case "filter_dive":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 2,
        label: "LPF Filter Dive",
        action: { kind: "set_master_filter", value: -0.78, ramp_bars: 2 },
      };
    case "kill_bass":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 2,
        label: "Kill Bass",
        action: {
          kind: "set_isolator",
          low: 0,
          mid: 1,
          high: 1,
          low_kill: true,
          mid_kill: false,
          high_kill: false,
        },
      };
    case "scene_build":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 2,
        label: "Scene B Build",
        action: { kind: "set_crossfader", value: 1, ramp_bars: 2 },
      };
    case "tape_stop":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 1,
        label: "Tape Stop",
        action: { kind: "set_punch_in_fx", fx: "tape_stop" },
      };
    case "echo_out":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 0,
        label: "Echo Out",
        action: { kind: "trigger_release_fx", fx: "echo_out" },
      };
    case "backspin":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 0,
        label: "Backspin",
        action: { kind: "trigger_release_fx", fx: "backspin" },
      };
    case "drop_impact":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 0,
        label: "DROP Impact!",
        action: { kind: "trigger_drop_snapback", release_fx: "off" },
      };
    case "reset_dj":
      return {
        bar: safeBar,
        beat: safeBeat,
        duration_bars: 0,
        label: "Reset Master DJ",
        action: { kind: "reset_master_dj" },
      };
  }
}

export function useSongStudio(opts: UseSongStudioOptions) {
  const {
    bank,
    telemetry,
    sampleRate,
    engineReady = true,
    engineStatus,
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
    copyPattern,
    selectPattern,
    replacePattern,
    onConfigureDjForGirlboss,
    onConfigureDjForBrejcha,
    setPlaying,
  } = opts;

  const [arrangement, setArrangementState] = useState<SongArrangement>(() =>
    createDefaultSongArrangement()
  );
  const [songMode, setSongModeState] = useState<boolean>(false);
  const [waveforms, setWaveforms] = useState<Record<number, number[]>>({});
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [liveFxRecEnabled, setLiveFxRecEnabled] = useState<boolean>(false);
  const [exportingWav, setExportingWav] = useState<boolean>(false);
  const [studioStatus, setStudioStatus] = useState<string>("Song Studio listo");
  const [canUndo, setCanUndo] = useState<boolean>(false);

  const arrangementRef = useRef<SongArrangement>(arrangement);
  arrangementRef.current = arrangement;
  const undoStackRef = useRef<SongArrangement[]>([]);
  const bankRef = useRef<PatternBank>(bank);
  bankRef.current = bank;
  const telemetryRef = useRef<TelemetrySnapshot>(telemetry);
  telemetryRef.current = telemetry;
  const sampleRateRef = useRef<number>(sampleRate);
  sampleRateRef.current = sampleRate;
  const songModeRef = useRef<boolean>(songMode);
  songModeRef.current = songMode;
  const liveFxRecRef = useRef<boolean>(liveFxRecEnabled);
  liveFxRecRef.current = liveFxRecEnabled;

  const nextPatternClipIdRef = useRef<number>(1);
  const nextAudioClipIdRef = useRef<number>(1);
  const nextBufferIdRef = useRef<number>(1);
  const nextAutomationIdRef = useRef<number>(1);

  const pendingCaptureRef = useRef<PendingCaptureMeta | null>(null);
  const lastHandledCaptureKeyRef = useRef<string | null>(null);
  const hydratedBuffersRef = useRef<StoredSongBufferRecord[]>([]);
  const autosaveTimerRef = useRef<number | null>(null);
  const exportingWavRef = useRef<boolean>(false);
  const hasHydratedRef = useRef<boolean>(false);
  const prevEngineReadyRef = useRef<boolean>(false);
  const prevEngineStatusRef = useRef<string | undefined>(engineStatus);

  const scheduleAutosave = useCallback((next: SongArrangement) => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void saveStoredSongArrangement(next);
    }, AUTOSAVE_DEBOUNCE_MS);
  }, []);

  const commitArrangement = useCallback(
    (
      updater: SongArrangement | ((prev: SongArrangement) => SongArrangement),
      options?: { skipHistory?: boolean }
    ): SongArrangement => {
      const prev = arrangementRef.current;
      const rawNext = typeof updater === "function" ? updater(prev) : updater;
      const next = normalizeSongArrangement(rawNext);
      if (!options?.skipHistory) {
        const stack = undoStackRef.current;
        stack.push(structuredClone(prev));
        if (stack.length > MAX_UNDO_HISTORY) {
          stack.splice(0, stack.length - MAX_UNDO_HISTORY);
        }
        setCanUndo(stack.length > 0);
      }
      arrangementRef.current = next;
      setArrangementState(next);
      setSongArrangement(next);
      scheduleAutosave(next);
      return next;
    },
    [scheduleAutosave, setSongArrangement]
  );

  const undo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const previous = stack.pop();
    setCanUndo(stack.length > 0);
    if (!previous) return;
    commitArrangement(previous, { skipHistory: true });
    setStudioStatus("Acción deshecha (Ctrl+Z)");
  }, [commitArrangement]);

  const syncIdCounters = useCallback(
    (arr: SongArrangement, buffers: StoredSongBufferRecord[]) => {
      const maxPatternId = arr.pattern_clips.reduce((acc, c) => Math.max(acc, c.id), 0);
      const maxAudioId = arr.audio_clips.reduce((acc, c) => Math.max(acc, c.id), 0);
      const maxAutoId = arr.automation_events.reduce((acc, e) => Math.max(acc, e.id), 0);
      const maxClipBufId = arr.audio_clips.reduce((acc, c) => Math.max(acc, c.buffer_id), 0);
      const maxStoredBufId = buffers.reduce((acc, b) => Math.max(acc, b.bufferId), 0);

      nextPatternClipIdRef.current = Math.max(nextPatternClipIdRef.current, maxPatternId + 1);
      nextAudioClipIdRef.current = Math.max(nextAudioClipIdRef.current, maxAudioId + 1);
      nextAutomationIdRef.current = Math.max(nextAutomationIdRef.current, maxAutoId + 1);
      nextBufferIdRef.current = Math.max(
        nextBufferIdRef.current,
        Math.max(maxClipBufId, maxStoredBufId) + 1
      );
    },
    []
  );

  const pushBuffersAndArrangementToEngine = useCallback(
    (arr: SongArrangement, buffers: StoredSongBufferRecord[]) => {
      for (const rec of buffers) {
        const samplesL = arrayBufferToFloat32(rec.samplesL);
        const samplesR = arrayBufferToFloat32(rec.samplesR);
        if (samplesL.length > 0 || samplesR.length > 0) {
          loadSongBufferPcm(rec.bufferId, samplesL, samplesR);
        }
      }
      setSongArrangement(arr);
    },
    [loadSongBufferPcm, setSongArrangement]
  );

  // Hydrate arrangement + stored PCM buffers from IndexedDB on mount
  useEffect(() => {
    let active = true;
    Promise.all([loadStoredSongProject(), loadAllStoredSongBuffers()])
      .then(([storedProject, storedBuffers]) => {
        if (!active) return;

        const rawHydratedArrangement = storedProject
          ? normalizeSongArrangement(storedProject.arrangement)
          : arrangementRef.current;

        const storedBufferIds = new Set(storedBuffers.map((b) => b.bufferId));
        const filteredAudioClips = rawHydratedArrangement.audio_clips.filter((c) =>
          storedBufferIds.has(c.buffer_id)
        );
        const removedOrphans =
          rawHydratedArrangement.audio_clips.length - filteredAudioClips.length;
        const hydratedArrangement =
          removedOrphans > 0
            ? normalizeSongArrangement({
                ...rawHydratedArrangement,
                audio_clips: filteredAudioClips,
              })
            : rawHydratedArrangement;

        if (removedOrphans > 0) {
          void saveStoredSongArrangement(hydratedArrangement);
        }

        hydratedBuffersRef.current = storedBuffers;
        syncIdCounters(hydratedArrangement, storedBuffers);

        const nextWaveforms: Record<number, number[]> = {};
        for (const rec of storedBuffers) {
          if (rec.waveform.length > 0) {
            nextWaveforms[rec.bufferId] = rec.waveform;
          } else {
            const samplesL = arrayBufferToFloat32(rec.samplesL);
            const samplesR = arrayBufferToFloat32(rec.samplesR);
            nextWaveforms[rec.bufferId] = computeStereoWaveformPeaks(samplesL, samplesR, 64);
          }
        }

        arrangementRef.current = hydratedArrangement;
        setArrangementState(hydratedArrangement);
        setWaveforms((prev) => ({ ...nextWaveforms, ...prev }));
        hasHydratedRef.current = true;
        setHydrated(true);

        if (engineReady) {
          pushBuffersAndArrangementToEngine(hydratedArrangement, storedBuffers);
        }

        if (storedProject) {
          setStudioStatus(
            `Proyecto restaurado: "${hydratedArrangement.name}" (${storedBuffers.length} capas)`
          );
        }
      })
      .catch(() => {
        if (!active) return;
        hasHydratedRef.current = true;
        setHydrated(true);
      });

    return () => {
      active = false;
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
    // Hydrate once on mount; engineReady transitions are handled by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-push hydrated buffers & arrangement when engine becomes ready
  useEffect(() => {
    const becameReady = engineReady && !prevEngineReadyRef.current;
    const statusChanged =
      engineReady &&
      engineStatus !== undefined &&
      engineStatus !== prevEngineStatusRef.current &&
      /ready|started|running|audio/i.test(engineStatus);

    prevEngineReadyRef.current = engineReady;
    prevEngineStatusRef.current = engineStatus;

    if (!hasHydratedRef.current) return;
    if (becameReady || statusChanged) {
      pushBuffersAndArrangementToEngine(arrangementRef.current, hydratedBuffersRef.current);
    }
  }, [engineReady, engineStatus, pushBuffersAndArrangementToEngine]);

  // Detect completed internal T-8 capture from telemetry
  const lastCapturedBufferId = telemetry.song_last_captured_buffer_id;
  const lastCapturedClipId = telemetry.song_last_captured_clip_id;

  useEffect(() => {
    if (lastCapturedBufferId === null || lastCapturedClipId === null) {
      return;
    }

    const captureKey = `${lastCapturedBufferId}:${lastCapturedClipId}`;
    if (lastHandledCaptureKeyRef.current === captureKey) {
      return;
    }
    lastHandledCaptureKeyRef.current = captureKey;

    const pending = pendingCaptureRef.current;
    const matchedPending =
      pending &&
      pending.bufferId === lastCapturedBufferId &&
      pending.clipId === lastCapturedClipId
        ? pending
        : null;

    if (matchedPending) {
      pendingCaptureRef.current = null;
    }

    const trackIdx = matchedPending ? clampTrackIndex(matchedPending.trackIndex) : 0;
    const startBar = matchedPending ? clampFractionalBar(matchedPending.startBar) : 0;
    const fallbackBars =
      matchedPending && matchedPending.bars > 0 ? clamp(matchedPending.bars, 0.125, 16) : 4;
    const label = matchedPending?.label || `T-8 Capture #${lastCapturedClipId}`;

    let cancelled = false;

    Promise.all([
      requestSongBufferPcm(lastCapturedBufferId).catch(() => ({
        samplesL: new Float32Array(0),
        samplesR: new Float32Array(0),
      })),
      requestSongBufferWaveform(lastCapturedBufferId, 64).catch(() => [] as number[]),
    ]).then(([pcm, engineWaveform]) => {
      if (cancelled) return;

      const peaks =
        engineWaveform.length > 0
          ? engineWaveform
          : computeStereoWaveformPeaks(pcm.samplesL, pcm.samplesR, 64);

      if (peaks.length > 0) {
        setWaveforms((prev) => ({
          ...prev,
          [lastCapturedBufferId]: peaks,
        }));
      }

      const activeBpm =
        telemetryRef.current.bpm ||
        bankRef.current.patterns[bankRef.current.active_pattern]?.bpm ||
        124;
      const sr = sampleRateRef.current || 48000;
      const samplesPerBar = (60 / Math.max(40, activeBpm)) * 4 * sr;
      const pcmLen = Math.max(pcm.samplesL.length, pcm.samplesR.length);
      const capturedBars =
        pcmLen > 0 && samplesPerBar > 0
          ? clamp(
              Math.max(0.125, Math.round((pcmLen / samplesPerBar) * 16) / 16),
              0.125,
              Math.max(0.125, MAX_SONG_BARS - startBar)
            )
          : fallbackBars;

      const clip: SongAudioClip = {
        id: lastCapturedClipId,
        track_index: trackIdx,
        buffer_id: lastCapturedBufferId,
        start_bar: startBar,
        length_bars: capturedBars,
        gain: 1,
        muted: false,
        loop_buffer: capturedBars >= 0.95,
        label,
        playback_rate: 1,
        stretch_mode: "varispeed",
        source_bars: capturedBars,
      };

      const nextArr = commitArrangement((prev) => {
        const exists = prev.audio_clips.some((c) => c.id === lastCapturedClipId);
        const audioClips = exists
          ? prev.audio_clips.map((c) => (c.id === lastCapturedClipId ? { ...c, ...clip } : c))
          : [...prev.audio_clips, clip];

        return expandArrangementForRange(
          {
            ...prev,
            audio_clips: audioClips,
          },
          startBar + capturedBars
        );
      });

      if (pcm.samplesL.length > 0 || pcm.samplesR.length > 0) {
        const bufferRecord: StoredSongBufferRecord = {
          bufferId: lastCapturedBufferId,
          samplesL: float32ToArrayBuffer(pcm.samplesL),
          samplesR: float32ToArrayBuffer(pcm.samplesR),
          sampleRate: sampleRateRef.current || 48000,
          waveform: peaks,
        };
        hydratedBuffersRef.current = [
          ...hydratedBuffersRef.current.filter((b) => b.bufferId !== lastCapturedBufferId),
          bufferRecord,
        ];
        void saveStoredSongBuffer(bufferRecord);
      }

      const trackName = nextArr.tracks[trackIdx]?.name ?? `Layer ${trackIdx + 1}`;
      setStudioStatus(
        `Capa grabada: "${label}" (${capturedBars} ${capturedBars === 1 ? "compás" : "compases"} en ${trackName})`
      );
    });

    return () => {
      cancelled = true;
    };
  }, [
    commitArrangement,
    lastCapturedBufferId,
    lastCapturedClipId,
    requestSongBufferPcm,
    requestSongBufferWaveform,
  ]);

  // ---------- Pattern Lane Helpers ----------

  const addPatternClip = useCallback(
    (bar: number, patternIndex?: number, lengthBars = 4): SongPatternClip => {
      const patIdx = clampPatternIndex(patternIndex ?? bankRef.current.active_pattern);
      const startBar = clampFractionalBar(snapQuarterBar(bar));
      const safeLength = clampClipLength(snapQuarterBar(lengthBars), startBar, 0.25);
      const patName = bankRef.current.patterns[patIdx]?.name || `Pattern ${patIdx + 1}`;
      const id = nextPatternClipIdRef.current++;

      const existingAtBar = arrangementRef.current.pattern_clips.find(
        (c) => startBar >= c.start_bar && startBar < c.start_bar + c.length_bars
      );
      if (existingAtBar) {
        return existingAtBar;
      }

      const nextClipStart = arrangementRef.current.pattern_clips
        .filter((c) => c.start_bar > startBar)
        .reduce((minStart, c) => Math.min(minStart, c.start_bar), MAX_SONG_BARS);
      const boundedLength = Math.max(0.25, Math.min(safeLength, nextClipStart - startBar));

      const clip: SongPatternClip = {
        id,
        start_bar: startBar,
        length_bars: boundedLength,
        pattern_index: patIdx,
        muted: false,
        drum_mute_mask: 0,
        bass_muted: false,
        label: `${patternCode(patIdx)} · ${patName}`,
      };

      commitArrangement((prev) =>
        expandArrangementForRange(
          {
            ...prev,
            pattern_clips: [...prev.pattern_clips, clip],
          },
          startBar + boundedLength
        )
      );

      return clip;
    },
    [commitArrangement]
  );

  const updatePatternClip = useCallback(
    (id: number, patch: Partial<Omit<SongPatternClip, "id">>) => {
      commitArrangement((prev) => {
        let maxEnd = prev.total_bars;
        const patternClips = prev.pattern_clips.map((clip) => {
          if (clip.id !== id) return clip;
          const startBar =
            patch.start_bar !== undefined ? clampFractionalBar(patch.start_bar) : clip.start_bar;
          const lengthBars =
            patch.length_bars !== undefined
              ? clampClipLength(patch.length_bars, startBar, 0.25)
              : Math.min(clip.length_bars, Math.max(0.25, MAX_SONG_BARS - startBar));
          const patternIndex =
            patch.pattern_index !== undefined
              ? clampPatternIndex(patch.pattern_index)
              : clip.pattern_index;

          maxEnd = Math.max(maxEnd, startBar + lengthBars);

          return {
            ...clip,
            ...patch,
            id: clip.id,
            start_bar: startBar,
            length_bars: lengthBars,
            pattern_index: patternIndex,
            drum_mute_mask:
              patch.drum_mute_mask !== undefined
                ? Math.max(0, Math.floor(finiteOr(patch.drum_mute_mask, clip.drum_mute_mask))) & 0x3f
                : clip.drum_mute_mask,
          };
        });

        return expandArrangementForRange({ ...prev, pattern_clips: patternClips }, maxEnd);
      });
    },
    [commitArrangement]
  );

  const movePatternClip = useCallback(
    (id: number, newStartBar: number) => {
      const currentArr = arrangementRef.current;
      const clip = currentArr.pattern_clips.find((c) => c.id === id);
      if (!clip) return;
      const others = currentArr.pattern_clips.filter((c) => c.id !== id);
      const snapped = clampFractionalBar(snapQuarterBar(newStartBar));
      const safeStart = findNonOverlappingPatternStart(
        others,
        snapped,
        clip.length_bars,
        clip.start_bar
      );
      if (Math.abs(safeStart - clip.start_bar) <= OVERLAP_EPS) return;
      updatePatternClip(id, { start_bar: safeStart });
    },
    [updatePatternClip]
  );

  const resizePatternClip = useCallback(
    (id: number, newLengthBars: number) => {
      const currentArr = arrangementRef.current;
      const clip = currentArr.pattern_clips.find((c) => c.id === id);
      if (!clip) return;
      const nextClipStart = currentArr.pattern_clips
        .filter((c) => c.id !== id && c.start_bar >= clip.start_bar + OVERLAP_EPS)
        .reduce((minStart, c) => Math.min(minStart, c.start_bar), MAX_SONG_BARS);
      const maxLen = Math.max(0.25, nextClipStart - clip.start_bar);
      const snapped = clamp(Math.max(0.25, snapQuarterBar(finiteOr(newLengthBars, 1))), 0.25, maxLen);
      if (Math.abs(snapped - clip.length_bars) <= OVERLAP_EPS) return;
      updatePatternClip(id, { length_bars: snapped });
    },
    [updatePatternClip]
  );

  const duplicatePatternClip = useCallback(
    (id: number): SongPatternClip | null => {
      const currentArr = arrangementRef.current;
      const source = currentArr.pattern_clips.find((c) => c.id === id);
      if (!source) return null;

      const desiredStart = clampFractionalBar(source.start_bar + source.length_bars);
      const startBar = findNonOverlappingPatternStart(
        currentArr.pattern_clips,
        desiredStart,
        source.length_bars,
        desiredStart
      );
      const nextClipStart = currentArr.pattern_clips
        .filter((c) => c.start_bar >= startBar + OVERLAP_EPS)
        .reduce((minStart, c) => Math.min(minStart, c.start_bar), MAX_SONG_BARS);
      const lengthBars = clamp(
        clampClipLength(source.length_bars, startBar, 0.25),
        0.25,
        Math.max(0.25, nextClipStart - startBar)
      );
      const newClip: SongPatternClip = {
        ...source,
        id: nextPatternClipIdRef.current++,
        start_bar: startBar,
        length_bars: lengthBars,
      };

      commitArrangement((prev) =>
        expandArrangementForRange(
          {
            ...prev,
            pattern_clips: [...prev.pattern_clips, newClip],
          },
          startBar + lengthBars
        )
      );

      return newClip;
    },
    [commitArrangement]
  );

  const deletePatternClip = useCallback(
    (id: number) => {
      commitArrangement((prev) => ({
        ...prev,
        pattern_clips: prev.pattern_clips.filter((c) => c.id !== id),
      }));
    },
    [commitArrangement]
  );

  const makePatternClipUnique = useCallback(
    (id: number): number | null => {
      const currentArr = arrangementRef.current;
      const clip = currentArr.pattern_clips.find((c) => c.id === id);
      if (!clip) return null;

      const usedPatterns = new Set<number>(
        currentArr.pattern_clips.map((c) => clampPatternIndex(c.pattern_index))
      );

      let dest: number | null = null;
      for (let offset = 1; offset <= 64; offset++) {
        const candidate = (clip.pattern_index + offset) % 64;
        if (!usedPatterns.has(candidate)) {
          dest = candidate;
          break;
        }
      }
      if (dest === null) {
        dest = (clip.pattern_index + 1) % 64;
      }

      selectPattern(clip.pattern_index);
      copyPattern(dest, "all");
      selectPattern(dest);

      const srcName = bankRef.current.patterns[clip.pattern_index]?.name || `Pattern ${clip.pattern_index + 1}`;
      const nextLabel = `${patternCode(dest)} · ${srcName} Var`;

      commitArrangement((prev) => ({
        ...prev,
        pattern_clips: prev.pattern_clips.map((c) =>
          c.id === id ? { ...c, pattern_index: dest, label: nextLabel } : c
        ),
      }));

      setStudioStatus(
        `Variación única creada en ${patternCode(dest)} — edita el T-8 para este bloque`
      );
      return dest;
    },
    [commitArrangement, copyPattern, selectPattern]
  );

  // ---------- Multi-Layer Audio Track Helpers ----------

  const updateTrackParams = useCallback(
    (trackIndex: number, patch: Partial<SongTrackParams>) => {
      const idx = clampTrackIndex(trackIndex);
      commitArrangement((prev) => {
        const tracks = prev.tracks.map((track, i) => {
          if (i !== idx) return track;
          return {
            ...track,
            ...patch,
            level:
              patch.level !== undefined ? clamp(finiteOr(patch.level, track.level), 0, 2) : track.level,
            pan:
              patch.pan !== undefined ? clamp(finiteOr(patch.pan, track.pan), -1, 1) : track.pan,
            filter:
              patch.filter !== undefined
                ? clamp(finiteOr(patch.filter, track.filter), -1, 1)
                : track.filter,
            sidechain:
              patch.sidechain !== undefined
                ? clamp(finiteOr(patch.sidechain, track.sidechain), 0, 1)
                : track.sidechain,
            fx_send:
              patch.fx_send !== undefined
                ? clamp(finiteOr(patch.fx_send, track.fx_send), 0, 1)
                : track.fx_send,
          };
        });
        return { ...prev, tracks };
      });
    },
    [commitArrangement]
  );

  const armLayerCapture = useCallback(
    (captureOpts: ArmLayerCaptureOptions): { bufferId: number; clipId: number } => {
      const trackIdx = clampTrackIndex(captureOpts.trackIndex);
      const startBar = clampFractionalBar(captureOpts.startBar);
      const rawBars = finiteOr(captureOpts.bars, 4);
      const durationBars = rawBars <= 0 ? 0 : clamp(rawBars, 0.25, 16);
      const legacyBars = durationBars === 0 ? 0 : clamp(Math.max(1, Math.round(durationBars)), 1, 16);
      const bufferId = nextBufferIdRef.current++;
      const clipId = nextAudioClipIdRef.current++;
      const sourceLabel = CAPTURE_SOURCE_LABELS[captureOpts.source] ?? "T-8 Layer";
      const label =
        captureOpts.label && captureOpts.label.trim().length > 0
          ? captureOpts.label.trim()
          : `${sourceLabel} B${Math.floor(startBar) + 1}`;

      const isT8Source =
        captureOpts.source === "live_t8_no_song" ||
        captureOpts.source === "drums_only" ||
        captureOpts.source === "bass_only";

      if (isT8Source) {
        const cur = arrangementRef.current;
        const needsUnmute = cur.t8_muted || cur.tracks.some((t) => t.solo);
        if (needsUnmute) {
          commitArrangement((prev) => ({
            ...prev,
            t8_muted: false,
            tracks: prev.tracks.map((t) => (t.solo ? { ...t, solo: false } : t)),
          }));
        }
      }

      pendingCaptureRef.current = {
        trackIndex: trackIdx,
        startBar,
        bars: durationBars,
        source: captureOpts.source,
        bufferId,
        clipId,
        label,
      };

      if (captureOpts.autoPlay !== false) {
        setSongArrangement(arrangementRef.current);
        if (!songModeRef.current) {
          songModeRef.current = true;
          setSongModeState(true);
        }
        setSongMode(true);
        if (Number.isInteger(startBar)) {
          seekSongBar(startBar);
        } else {
          seekSongPosition(startBar);
        }
      }

      armSongCapture({
        track_index: trackIdx,
        start_bar: startBar,
        bars: legacyBars,
        duration_bars: durationBars,
        source: captureOpts.source,
        buffer_id: bufferId,
        clip_id: clipId,
        label,
      });

      if (captureOpts.autoPlay !== false) {
        setPlaying(true);
      }

      const trackName = arrangementRef.current.tracks[trackIdx]?.name ?? `Layer ${trackIdx + 1}`;
      setStudioStatus(
        durationBars === 0
          ? `Grabando "${label}" (LIBRE en ${trackName})...`
          : `Grabando "${label}" (${durationBars} ${durationBars === 1 ? "compás" : "compases"} en ${trackName})...`
      );

      return { bufferId, clipId };
    },
    [
      armSongCapture,
      commitArrangement,
      seekSongBar,
      seekSongPosition,
      setPlaying,
      setSongArrangement,
      setSongMode,
    ]
  );

  const cancelLayerCapture = useCallback(() => {
    pendingCaptureRef.current = null;
    cancelSongCapture();
    setStudioStatus("Grabación de capa cancelada");
  }, [cancelSongCapture]);

  const finishLayerCaptureEarly = useCallback(() => {
    finishSongCaptureEarly();
    setStudioStatus("Finalizando grabación y guardando capa...");
  }, [finishSongCaptureEarly]);

  const importPcmAsAudioClip = useCallback(
    async (importOpts: ImportPcmClipOptions): Promise<SongAudioClip> => {
      const trackIdx = clampTrackIndex(importOpts.trackIndex);
      const startBar = clampFractionalBar(importOpts.startBar);
      const bars = clampClipLength(importOpts.bars, startBar, 0.125);
      const bufferId = nextBufferIdRef.current++;
      const clipId = nextAudioClipIdRef.current++;
      const label = importOpts.label.trim() || `Audio ${clipId}`;

      loadSongBufferPcm(bufferId, importOpts.samplesL, importOpts.samplesR);

      const peaks = computeStereoWaveformPeaks(importOpts.samplesL, importOpts.samplesR, 64);
      setWaveforms((prev) => ({ ...prev, [bufferId]: peaks }));

      const bufferRecord: StoredSongBufferRecord = {
        bufferId,
        samplesL: float32ToArrayBuffer(importOpts.samplesL),
        samplesR: float32ToArrayBuffer(importOpts.samplesR),
        sampleRate: importOpts.sampleRate || sampleRateRef.current || 48000,
        waveform: peaks,
      };
      hydratedBuffersRef.current = [
        ...hydratedBuffersRef.current.filter((b) => b.bufferId !== bufferId),
        bufferRecord,
      ];
      await saveStoredSongBuffer(bufferRecord);

      const clip: SongAudioClip = {
        id: clipId,
        track_index: trackIdx,
        buffer_id: bufferId,
        start_bar: startBar,
        length_bars: bars,
        gain: 1,
        muted: false,
        loop_buffer: Boolean(importOpts.loopBuffer),
        label,
        playback_rate: 1,
        stretch_mode: "varispeed",
        source_bars: bars,
      };

      const nextArr = commitArrangement((prev) =>
        expandArrangementForRange(
          {
            ...prev,
            audio_clips: [...prev.audio_clips, clip],
          },
          startBar + bars
        )
      );

      const trackName = nextArr.tracks[trackIdx]?.name ?? `Layer ${trackIdx + 1}`;
      setStudioStatus(`Audio añadido: "${label}" en ${trackName}`);
      return clip;
    },
    [commitArrangement, loadSongBufferPcm]
  );

  const updateAudioClip = useCallback(
    (id: number, patch: Partial<Omit<SongAudioClip, "id">>) => {
      commitArrangement((prev) => {
        let maxEnd = prev.total_bars;
        const audioClips = prev.audio_clips.map((clip) => {
          if (clip.id !== id) return clip;
          const startBar =
            patch.start_bar !== undefined ? clampFractionalBar(patch.start_bar) : clip.start_bar;
          const lengthBars =
            patch.length_bars !== undefined
              ? clampClipLength(patch.length_bars, startBar, 0.125)
              : Math.min(clip.length_bars, Math.max(0.125, MAX_SONG_BARS - startBar));
          const trackIndex =
            patch.track_index !== undefined ? clampTrackIndex(patch.track_index) : clip.track_index;
          const gain =
            patch.gain !== undefined ? clamp(finiteOr(patch.gain, clip.gain), 0, 2.5) : clip.gain;
          const playbackRate =
            patch.playback_rate !== undefined
              ? clamp(finiteOr(patch.playback_rate, clip.playback_rate), 0.25, 4)
              : clip.playback_rate;
          const stretchMode =
            patch.stretch_mode === "time_stretch"
              ? "time_stretch"
              : patch.stretch_mode === "varispeed"
                ? "varispeed"
                : clip.stretch_mode;
          const sourceBars =
            patch.source_bars !== undefined
              ? clamp(finiteOr(patch.source_bars, clip.source_bars), 0.0625, MAX_SONG_BARS)
              : clip.source_bars;

          maxEnd = Math.max(maxEnd, startBar + lengthBars);

          return {
            ...clip,
            ...patch,
            id: clip.id,
            track_index: trackIndex,
            start_bar: startBar,
            length_bars: lengthBars,
            gain,
            playback_rate: playbackRate,
            stretch_mode: stretchMode,
            source_bars: sourceBars,
          };
        });

        return expandArrangementForRange({ ...prev, audio_clips: audioClips }, maxEnd);
      });
    },
    [commitArrangement]
  );

  const moveAudioClip = useCallback(
    (id: number, newStartBar: number, newTrackIndex?: number) => {
      const snapped = clampFractionalBar(snapQuarterBar(newStartBar));
      updateAudioClip(id, {
        start_bar: snapped,
        ...(newTrackIndex !== undefined ? { track_index: clampTrackIndex(newTrackIndex) } : {}),
      });
    },
    [updateAudioClip]
  );

  const resizeAudioClip = useCallback(
    (id: number, newLengthBars: number) => {
      const snapped = Math.max(0.25, snapQuarterBar(finiteOr(newLengthBars, 1)));
      updateAudioClip(id, { length_bars: snapped });
    },
    [updateAudioClip]
  );

  const stretchAudioClip = useCallback(
    (id: number, newLengthBars: number) => {
      commitArrangement((prev) => {
        let maxEnd = prev.total_bars;
        const audioClips = prev.audio_clips.map((clip) => {
          if (clip.id !== id) return clip;
          const sourceBars = clip.source_bars > 0 ? clip.source_bars : clip.length_bars;
          const maxLen = Math.max(0.25, MAX_SONG_BARS - clip.start_bar);
          const requestedLen = clamp(
            Math.max(0.25, snapQuarterBar(finiteOr(newLengthBars, clip.length_bars))),
            0.25,
            maxLen
          );
          const playbackRate = clamp(sourceBars / requestedLen, 0.25, 4);
          const effectiveLen = clamp(sourceBars / playbackRate, 0.125, maxLen);

          maxEnd = Math.max(maxEnd, clip.start_bar + effectiveLen);

          return {
            ...clip,
            length_bars: effectiveLen,
            playback_rate: playbackRate,
            source_bars: sourceBars,
          };
        });

        return expandArrangementForRange({ ...prev, audio_clips: audioClips }, maxEnd);
      });
    },
    [commitArrangement]
  );

  const duplicateAudioClip = useCallback(
    (id: number): SongAudioClip | null => {
      const source = arrangementRef.current.audio_clips.find((c) => c.id === id);
      if (!source) return null;

      const startBar = clampFractionalBar(source.start_bar + source.length_bars);
      const lengthBars = clampClipLength(source.length_bars, startBar, 0.125);
      const copy: SongAudioClip = {
        ...source,
        id: nextAudioClipIdRef.current++,
        start_bar: startBar,
        length_bars: lengthBars,
      };

      commitArrangement((prev) =>
        expandArrangementForRange(
          {
            ...prev,
            audio_clips: [...prev.audio_clips, copy],
          },
          startBar + lengthBars
        )
      );

      return copy;
    },
    [commitArrangement]
  );

  const deleteAudioClip = useCallback(
    (id: number) => {
      const target = arrangementRef.current.audio_clips.find((c) => c.id === id);
      if (!target) return;

      const nextArr = commitArrangement((prev) => ({
        ...prev,
        audio_clips: prev.audio_clips.filter((c) => c.id !== id),
      }));

      const usedIds = new Set<number>(nextArr.audio_clips.map((c) => c.buffer_id));
      for (const snap of undoStackRef.current) {
        for (const c of snap.audio_clips) {
          usedIds.add(c.buffer_id);
        }
      }
      if (!usedIds.has(target.buffer_id)) {
        removeSongBuffer(target.buffer_id);
        hydratedBuffersRef.current = hydratedBuffersRef.current.filter(
          (b) => b.bufferId !== target.buffer_id
        );
        setWaveforms((prev) => {
          const next = { ...prev };
          delete next[target.buffer_id];
          return next;
        });
        void deleteStoredSongBuffer(target.buffer_id);
        void pruneUnusedSongBuffers(usedIds);
      }
    },
    [commitArrangement, removeSongBuffer]
  );

  // ---------- Drops & FX Automation Helpers ----------

  const addAutomationEvent = useCallback(
    (
      event: Omit<SongAutomationEvent, "id" | "duration_bars"> & { duration_bars?: number }
    ): SongAutomationEvent => {
      const created: SongAutomationEvent = {
        id: nextAutomationIdRef.current++,
        bar: clampBar(event.bar),
        beat: clampBeat(event.beat),
        duration_bars: clamp(finiteOr(event.duration_bars, 0), 0, MAX_SONG_BARS),
        label: event.label.trim() || "FX Event",
        action: event.action,
      };

      const rangeEnd = Math.max(
        created.bar + 1,
        created.bar + created.beat * 0.25 + created.duration_bars
      );

      commitArrangement((prev) =>
        expandArrangementForRange(
          {
            ...prev,
            automation_events: sortAutomationEvents([...prev.automation_events, created]),
          },
          rangeEnd
        )
      );

      return created;
    },
    [commitArrangement]
  );

  const addDropPreset = useCallback(
    (presetId: DropPresetId, bar: number, beat = 0): SongAutomationEvent => {
      const event = buildDropPresetEvent(presetId, bar, beat);
      const created = addAutomationEvent(event);
      setStudioStatus(`Automatización "${created.label}" en compás ${created.bar + 1}`);
      return created;
    },
    [addAutomationEvent]
  );

  const updateAutomationEvent = useCallback(
    (id: number, patch: Partial<Omit<SongAutomationEvent, "id">>) => {
      commitArrangement((prev) => {
        let maxEnd = prev.total_bars;
        const updated = prev.automation_events.map((evt) => {
          if (evt.id !== id) return evt;
          const bar = patch.bar !== undefined ? clampBar(patch.bar) : evt.bar;
          const beat = patch.beat !== undefined ? clampBeat(patch.beat) : evt.beat;
          const durationBars =
            patch.duration_bars !== undefined
              ? clamp(finiteOr(patch.duration_bars, evt.duration_bars), 0, MAX_SONG_BARS)
              : evt.duration_bars;
          maxEnd = Math.max(maxEnd, bar + 1, bar + beat * 0.25 + durationBars);
          return {
            ...evt,
            ...patch,
            id: evt.id,
            bar,
            beat,
            duration_bars: durationBars,
          };
        });
        return expandArrangementForRange(
          {
            ...prev,
            automation_events: sortAutomationEvents(updated),
          },
          maxEnd
        );
      });
    },
    [commitArrangement]
  );

  const moveAutomationEvent = useCallback(
    (id: number, newStartBarFloat: number) => {
      const snapped = clampFractionalBar(snapQuarterBar(newStartBarFloat));
      const totalBeats = Math.round(snapped * 4);
      const bar = clampBar(Math.floor(totalBeats / 4));
      const beat = clampBeat(totalBeats % 4);
      updateAutomationEvent(id, { bar, beat });
    },
    [updateAutomationEvent]
  );

  const resizeAutomationEvent = useCallback(
    (id: number, newDurationBars: number) => {
      commitArrangement((prev) => {
        let maxEnd = prev.total_bars;
        const updated = prev.automation_events.map((evt) => {
          if (evt.id !== id) return evt;
          const startPos = evt.bar + evt.beat * 0.25;
          const raw = finiteOr(newDurationBars, evt.duration_bars);
          const durationBars =
            raw <= 0
              ? 0
              : clamp(snapQuarterBar(raw), 0.25, Math.max(0.25, MAX_SONG_BARS - startPos));
          maxEnd = Math.max(maxEnd, startPos + durationBars);
          return {
            ...evt,
            duration_bars: durationBars,
          };
        });
        return expandArrangementForRange(
          {
            ...prev,
            automation_events: sortAutomationEvents(updated),
          },
          maxEnd
        );
      });
    },
    [commitArrangement]
  );

  const deleteAutomationEvent = useCallback(
    (id: number) => {
      commitArrangement((prev) => ({
        ...prev,
        automation_events: prev.automation_events.filter((e) => e.id !== id),
      }));
    },
    [commitArrangement]
  );

  const duplicateAutomationEvent = useCallback(
    (id: number): SongAutomationEvent | null => {
      const source = arrangementRef.current.automation_events.find((e) => e.id === id);
      if (!source) return null;

      const sourceStart = source.bar + source.beat * 0.25;
      const offset = source.duration_bars > 0 ? source.duration_bars : 1;
      const nextPos = clampFractionalBar(snapQuarterBar(sourceStart + offset));
      const totalBeats = Math.round(nextPos * 4);
      const bar = clampBar(Math.floor(totalBeats / 4));
      const beat = clampBeat(totalBeats % 4);
      const maxDur = Math.max(0, MAX_SONG_BARS - (bar + beat * 0.25));
      const durationBars = source.duration_bars > 0 ? clamp(source.duration_bars, 0.25, Math.max(0.25, maxDur)) : 0;

      const created: SongAutomationEvent = {
        ...source,
        id: nextAutomationIdRef.current++,
        bar,
        beat,
        duration_bars: durationBars,
      };

      const rangeEnd = Math.max(bar + 1, bar + beat * 0.25 + durationBars);
      commitArrangement((prev) =>
        expandArrangementForRange(
          {
            ...prev,
            automation_events: sortAutomationEvents([...prev.automation_events, created]),
          },
          rangeEnd
        )
      );

      return created;
    },
    [commitArrangement]
  );

  const pasteItem = useCallback(
    (
      clipboardItem: SongClipboardItem,
      targetBar: number
    ): { kind: "pattern" | "audio" | "automation"; id: number } | null => {
      const snappedTarget = clampFractionalBar(snapQuarterBar(targetBar));

      if (clipboardItem.kind === "pattern") {
        const currentArr = arrangementRef.current;
        const desiredLen = Math.max(0.25, clipboardItem.clip.length_bars);
        const startBar = findNonOverlappingPatternStart(
          currentArr.pattern_clips,
          snappedTarget,
          desiredLen,
          snappedTarget
        );
        const nextClipStart = currentArr.pattern_clips
          .filter((c) => c.start_bar >= startBar + OVERLAP_EPS)
          .reduce((minStart, c) => Math.min(minStart, c.start_bar), MAX_SONG_BARS);
        const lengthBars = clamp(
          clampClipLength(desiredLen, startBar, 0.25),
          0.25,
          Math.max(0.25, nextClipStart - startBar)
        );
        const newClip: SongPatternClip = {
          ...clipboardItem.clip,
          id: nextPatternClipIdRef.current++,
          start_bar: startBar,
          length_bars: lengthBars,
        };
        commitArrangement((prev) =>
          expandArrangementForRange(
            {
              ...prev,
              pattern_clips: [...prev.pattern_clips, newClip],
            },
            startBar + lengthBars
          )
        );
        setStudioStatus(`Pegado patrón "${newClip.label}" en compás ${Math.floor(startBar) + 1}`);
        return { kind: "pattern", id: newClip.id };
      }

      if (clipboardItem.kind === "audio") {
        const lengthBars = clampClipLength(clipboardItem.clip.length_bars, snappedTarget, 0.125);
        const newClip: SongAudioClip = {
          ...clipboardItem.clip,
          id: nextAudioClipIdRef.current++,
          start_bar: snappedTarget,
          length_bars: lengthBars,
        };
        commitArrangement((prev) =>
          expandArrangementForRange(
            {
              ...prev,
              audio_clips: [...prev.audio_clips, newClip],
            },
            snappedTarget + lengthBars
          )
        );
        setStudioStatus(`Pegado audio "${newClip.label}" en compás ${Math.floor(snappedTarget) + 1}`);
        return { kind: "audio", id: newClip.id };
      }

      const totalBeats = Math.round(snappedTarget * 4);
      const bar = clampBar(Math.floor(totalBeats / 4));
      const beat = clampBeat(totalBeats % 4);
      const maxDur = Math.max(0, MAX_SONG_BARS - (bar + beat * 0.25));
      const durationBars =
        clipboardItem.event.duration_bars > 0
          ? clamp(clipboardItem.event.duration_bars, 0.25, Math.max(0.25, maxDur))
          : 0;
      const newEvt: SongAutomationEvent = {
        ...clipboardItem.event,
        id: nextAutomationIdRef.current++,
        bar,
        beat,
        duration_bars: durationBars,
      };
      const rangeEnd = Math.max(bar + 1, bar + beat * 0.25 + durationBars);
      commitArrangement((prev) =>
        expandArrangementForRange(
          {
            ...prev,
            automation_events: sortAutomationEvents([...prev.automation_events, newEvt]),
          },
          rangeEnd
        )
      );
      setStudioStatus(`Pegado FX "${newEvt.label}" en compás ${bar + 1}`);
      return { kind: "automation", id: newEvt.id };
    },
    [commitArrangement]
  );

  const recordLiveFxAction = useCallback(
    (action: SongAutomationAction, label: string): SongAutomationEvent | null => {
      const snap = telemetryRef.current;
      if (!liveFxRecRef.current || !songModeRef.current || !snap.playing) {
        return null;
      }
      return addAutomationEvent({
        bar: clampBar(snap.song_bar),
        beat: clampBeat(snap.song_beat),
        label,
        action,
      });
    },
    [addAutomationEvent]
  );

  // ---------- Transport & Song Helpers ----------

  const toggleSongMode = useCallback(
    (enabled?: boolean) => {
      const next = enabled !== undefined ? Boolean(enabled) : !songModeRef.current;
      songModeRef.current = next;
      setSongModeState(next);
      if (next) {
        setSongArrangement(arrangementRef.current);
      }
      setSongMode(next);
    },
    [setSongArrangement, setSongMode]
  );

  const setTotalBars = useCallback(
    (bars: number) => {
      const total = clamp(Math.floor(finiteOr(bars, 16)), 1, MAX_SONG_BARS);
      commitArrangement((prev) => {
        const loopStart = clamp(prev.loop_start_bar, 0, Math.max(0, total - 1));
        const loopEnd = clamp(
          prev.loop_end_bar === prev.total_bars ? total : prev.loop_end_bar,
          Math.min(total, loopStart + 1),
          total
        );
        return {
          ...prev,
          total_bars: total,
          loop_start_bar: loopStart,
          loop_end_bar: loopEnd,
        };
      });
    },
    [commitArrangement]
  );

  const setLoopRegion = useCallback(
    (enabled: boolean, startBar: number, endBar: number) => {
      commitArrangement((prev) => {
        const start = clamp(Math.floor(finiteOr(startBar, 0)), 0, Math.max(0, prev.total_bars - 1));
        const end = clamp(
          Math.floor(finiteOr(endBar, prev.total_bars)),
          Math.min(prev.total_bars, start + 1),
          prev.total_bars
        );
        return {
          ...prev,
          loop_enabled: Boolean(enabled),
          loop_start_bar: start,
          loop_end_bar: end,
        };
      });
    },
    [commitArrangement]
  );

  const seekBar = useCallback(
    (bar: number) => {
      const clamped = clampBar(bar, Math.max(0, arrangementRef.current.total_bars - 1));
      seekSongBar(clamped);
    },
    [seekSongBar]
  );

  const seekPosition = useCallback(
    (barPos: number) => {
      const maxPos = Math.max(0, arrangementRef.current.total_bars - 0.25);
      const clamped = clamp(finiteOr(barPos, 0), 0, maxPos);
      seekSongPosition(clamped);
    },
    [seekSongPosition]
  );

  const setT8Muted = useCallback(
    (muted: boolean) => {
      commitArrangement((prev) => ({
        ...prev,
        t8_muted: Boolean(muted),
      }));
    },
    [commitArrangement]
  );

  const setT8Solo = useCallback(
    (solo: boolean) => {
      commitArrangement((prev) => ({
        ...prev,
        t8_solo: Boolean(solo),
      }));
    },
    [commitArrangement]
  );

  const setSongName = useCallback(
    (name: string) => {
      commitArrangement((prev) => ({
        ...prev,
        name: name.trim().length > 0 ? name : "Untitled Track",
      }));
    },
    [commitArrangement]
  );

  const purgeSongBuffers = useCallback(() => {
    const prevBufferIds = new Set<number>(
      arrangementRef.current.audio_clips.map((c) => c.buffer_id)
    );
    for (const rec of hydratedBuffersRef.current) {
      prevBufferIds.add(rec.bufferId);
    }
    for (const bufferId of prevBufferIds) {
      removeSongBuffer(bufferId);
    }
    pendingCaptureRef.current = null;
    hydratedBuffersRef.current = [];
    undoStackRef.current = [];
    setCanUndo(false);
    setWaveforms({});
  }, [removeSongBuffer]);

  const applyStarterTemplate = useCallback(
    (templateId: SongTemplateId) => {
      purgeSongBuffers();
      void pruneUnusedSongBuffers(new Set());

      if (templateId === "blank") {
        const blank = createDefaultSongArrangement("Untitled Track");
        commitArrangement(blank, { skipHistory: true });
        setStudioStatus("Plantilla vacía lista (16 compases)");
        return;
      }

      const p0 = clampPatternIndex(bankRef.current.active_pattern);
      const p1 = (p0 + 1) % 64;
      const p0Code = patternCode(p0);
      const p1Code = patternCode(p1);

      const patClips: SongPatternClip[] = [
        {
          id: nextPatternClipIdRef.current++,
          start_bar: 0,
          length_bars: 4,
          pattern_index: p0,
          muted: false,
          drum_mute_mask: (1 << 1) | (1 << 3), // Mute SD + HC for stripped-back Intro
          bass_muted: true,
          label: `Intro · ${p0Code}`,
        },
        {
          id: nextPatternClipIdRef.current++,
          start_bar: 4,
          length_bars: 4,
          pattern_index: p0,
          muted: false,
          drum_mute_mask: 0,
          bass_muted: false,
          label: `Build-up · ${p0Code}`,
        },
        {
          id: nextPatternClipIdRef.current++,
          start_bar: 8,
          length_bars: 4,
          pattern_index: p0,
          muted: false,
          drum_mute_mask: 0,
          bass_muted: false,
          label: `DROP · ${p0Code}`,
        },
        {
          id: nextPatternClipIdRef.current++,
          start_bar: 12,
          length_bars: 4,
          pattern_index: p1,
          muted: false,
          drum_mute_mask: 0,
          bass_muted: false,
          label: `Variation · ${p1Code}`,
        },
      ];

      const autoEvents: SongAutomationEvent[] = [
        {
          id: nextAutomationIdRef.current++,
          bar: 0,
          beat: 0,
          duration_bars: 0,
          label: "Clean Intro",
          action: { kind: "reset_master_dj" },
        },
        {
          id: nextAutomationIdRef.current++,
          bar: 4,
          beat: 0,
          duration_bars: 4,
          label: "HPF Build Sweep",
          action: { kind: "set_master_filter", value: 0.68, ramp_bars: 4 },
        },
        {
          id: nextAutomationIdRef.current++,
          bar: 6,
          beat: 0,
          duration_bars: 2,
          label: "Kill Bass Pre-Drop",
          action: {
            kind: "set_isolator",
            low: 0,
            mid: 1,
            high: 1,
            low_kill: true,
            mid_kill: false,
            high_kill: false,
          },
        },
        {
          id: nextAutomationIdRef.current++,
          bar: 8,
          beat: 0,
          duration_bars: 0,
          label: "DROP Snapback!",
          action: { kind: "trigger_drop_snapback", release_fx: "off" },
        },
        {
          id: nextAutomationIdRef.current++,
          bar: 15,
          beat: 2,
          duration_bars: 0,
          label: "Outro Echo",
          action: { kind: "trigger_release_fx", fx: "echo_out" },
        },
      ];

      const base = createDefaultSongArrangement("Club Drop Template");
      commitArrangement(
        {
          ...base,
          total_bars: 16,
          loop_enabled: true,
          loop_start_bar: 0,
          loop_end_bar: 16,
          pattern_clips: patClips,
          automation_events: sortAutomationEvents(autoEvents),
        },
        { skipHistory: true }
      );

      setStudioStatus("Plantilla Club Drop cargada (Intro -> Build-up -> Drop -> Variation)");
    },
    [commitArrangement, purgeSongBuffers]
  );

  const loadGirlbossFullTrack = useCallback(async () => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    purgeSongBuffers();
    await clearStoredSongProject();

    const base = clamp(Math.floor(bankRef.current.active_pattern), 0, 58);
    const patterns = buildGirlbossPatterns();
    for (let i = 0; i < patterns.length; i++) {
      replacePattern?.(base + i, patterns[i]);
    }
    selectPattern(base);
    onConfigureDjForGirlboss?.(GIRLBOSS_SCENE_B);

    const sr = sampleRateRef.current || 48000;
    const synthesized = [
      { key: "rumble" as const, pcm: synthGirlbossRumblePcm(sr) },
      { key: "acid" as const, pcm: synthGirlbossAcidLeadPcm(sr) },
      { key: "impact" as const, pcm: synthGirlbossImpactPcm(sr) },
      { key: "riser" as const, pcm: synthGirlbossRiserPcm(sr) },
      { key: "drone" as const, pcm: synthGirlbossDarkDronePcm(sr) },
    ];

    const bufferIds = { rumble: 0, acid: 0, impact: 0, riser: 0, drone: 0 };
    const nextWaveforms: Record<number, number[]> = {};
    const newRecords: StoredSongBufferRecord[] = [];

    for (const item of synthesized) {
      const bufferId = nextBufferIdRef.current++;
      bufferIds[item.key] = bufferId;
      loadSongBufferPcm(bufferId, item.pcm.samplesL, item.pcm.samplesR);
      const peaks = computeStereoWaveformPeaks(item.pcm.samplesL, item.pcm.samplesR, 64);
      nextWaveforms[bufferId] = peaks;
      newRecords.push({
        bufferId,
        samplesL: float32ToArrayBuffer(item.pcm.samplesL),
        samplesR: float32ToArrayBuffer(item.pcm.samplesR),
        sampleRate: sr,
        waveform: peaks,
      });
    }

    setWaveforms(nextWaveforms);
    hydratedBuffersRef.current = newRecords;
    await Promise.all(newRecords.map((rec) => saveStoredSongBuffer(rec)));

    const fullArr = buildGirlbossFullArrangement(base, bufferIds);
    syncIdCounters(fullArr, hydratedBuffersRef.current);
    commitArrangement(fullArr, { skipHistory: true });
    toggleSongMode(true);
    seekPosition(0);

    setStudioStatus(
      `⚡ GIRLBOSS Full (64B · 160 BPM · B♭m) cargado en ${patternCode(base)}–${patternCode(base + 5)} · 4 capas + Drops`
    );
  }, [
    commitArrangement,
    loadSongBufferPcm,
    onConfigureDjForGirlboss,
    purgeSongBuffers,
    replacePattern,
    seekPosition,
    selectPattern,
    syncIdCounters,
    toggleSongMode,
  ]);

  const loadBrejchaFullTrack = useCallback(async () => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    purgeSongBuffers();
    await clearStoredSongProject();

    const base = clamp(Math.floor(bankRef.current.active_pattern), 0, 58);
    const patterns = buildBrejchaPatterns();
    for (let i = 0; i < patterns.length; i++) {
      replacePattern?.(base + i, patterns[i]);
    }
    selectPattern(base);
    onConfigureDjForBrejcha?.(BREJCHA_SCENE_B);

    const sr = sampleRateRef.current || 48000;
    const synthesized = [
      { key: "subPulse" as const, pcm: synthBrejchaSubPulsePcm(sr) },
      { key: "rolling303" as const, pcm: synthBrejchaRolling303Pcm(sr) },
      { key: "pluckArp" as const, pcm: synthBrejchaPluckArpPcm(sr) },
      { key: "maskPad" as const, pcm: synthBrejchaMaskPadPcm(sr) },
      { key: "riser" as const, pcm: synthBrejchaRiserPcm(sr) },
      { key: "impact" as const, pcm: synthBrejchaImpactPcm(sr) },
      { key: "minimalTop" as const, pcm: synthBrejchaMinimalTopPcm(sr) },
    ];

    const bufferIds = {
      subPulse: 0,
      rolling303: 0,
      pluckArp: 0,
      maskPad: 0,
      riser: 0,
      impact: 0,
      minimalTop: 0,
    };
    const nextWaveforms: Record<number, number[]> = {};
    const newRecords: StoredSongBufferRecord[] = [];

    for (const item of synthesized) {
      const bufferId = nextBufferIdRef.current++;
      bufferIds[item.key] = bufferId;
      loadSongBufferPcm(bufferId, item.pcm.samplesL, item.pcm.samplesR);
      const peaks = computeStereoWaveformPeaks(item.pcm.samplesL, item.pcm.samplesR, 64);
      nextWaveforms[bufferId] = peaks;
      newRecords.push({
        bufferId,
        samplesL: float32ToArrayBuffer(item.pcm.samplesL),
        samplesR: float32ToArrayBuffer(item.pcm.samplesR),
        sampleRate: sr,
        waveform: peaks,
      });
    }

    setWaveforms(nextWaveforms);
    hydratedBuffersRef.current = newRecords;
    await Promise.all(newRecords.map((rec) => saveStoredSongBuffer(rec)));

    const fullArr = buildBrejchaFullArrangement(base, bufferIds);
    syncIdCounters(fullArr, hydratedBuffersRef.current);
    commitArrangement(fullArr, { skipHistory: true });
    toggleSongMode(true);
    seekPosition(0);

    setStudioStatus(
      `🎭 BREJCHA Full (64B · 125 BPM · Fm / 4A) cargado en ${patternCode(base)}–${patternCode(base + 5)} · 6 capas separadas + Drops`
    );
  }, [
    commitArrangement,
    loadSongBufferPcm,
    onConfigureDjForBrejcha,
    purgeSongBuffers,
    replacePattern,
    seekPosition,
    selectPattern,
    syncIdCounters,
    toggleSongMode,
  ]);

  const downloadSongWav = useCallback(async () => {
    if (exportingWavRef.current) return;
    exportingWavRef.current = true;
    setExportingWav(true);
    setStudioStatus("Renderizando track completo a WAV...");

    try {
      const current = arrangementRef.current;
      setSongArrangement(current);
      const slug =
        current.name
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, "-")
          .replace(/^-+|-+$/g, "") || "syntec-song";
      const fileName = `${slug}-${current.total_bars}bars.wav`;

      const bytes = await exportSongWav();
      downloadWavBytes(bytes, fileName);
      setStudioStatus(`WAV exportado: ${fileName}`);
    } catch (err) {
      setStudioStatus(`Error al exportar WAV: ${String(err)}`);
    } finally {
      exportingWavRef.current = false;
      setExportingWav(false);
    }
  }, [exportSongWav, setSongArrangement]);

  const clearSong = useCallback(async () => {
    purgeSongBuffers();

    const fresh = createDefaultSongArrangement("Untitled Track");
    arrangementRef.current = fresh;
    setArrangementState(fresh);
    setSongArrangement(fresh);

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    await clearStoredSongProject();
    setStudioStatus("Proyecto Song Studio limpiado");
  }, [purgeSongBuffers, setSongArrangement]);

  return {
    arrangement,
    songMode,
    waveforms,
    hydrated,
    studioStatus,
    setStudioStatus,
    exportingWav,
    liveFxRecEnabled,
    setLiveFxRecEnabled,
    canUndo,
    undo,
    pasteItem,
    // Pattern lane
    addPatternClip,
    updatePatternClip,
    movePatternClip,
    resizePatternClip,
    duplicatePatternClip,
    deletePatternClip,
    makePatternClipUnique,
    // Multi-layer audio tracks
    updateTrackParams,
    armLayerCapture,
    cancelLayerCapture,
    finishLayerCaptureEarly,
    importPcmAsAudioClip,
    updateAudioClip,
    moveAudioClip,
    resizeAudioClip,
    stretchAudioClip,
    duplicateAudioClip,
    deleteAudioClip,
    // Drops & FX automation
    addAutomationEvent,
    addDropPreset,
    updateAutomationEvent,
    moveAutomationEvent,
    resizeAutomationEvent,
    duplicateAutomationEvent,
    deleteAutomationEvent,
    recordLiveFxAction,
    // Transport & song
    toggleSongMode,
    setTotalBars,
    setLoopRegion,
    seekBar,
    seekPosition,
    setT8Muted,
    setT8Solo,
    setSongName,
    applyStarterTemplate,
    loadGirlbossFullTrack,
    loadBrejchaFullTrack,
    downloadSongWav,
    clearSong,
  };
}
