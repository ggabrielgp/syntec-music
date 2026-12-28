import { useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  Copy,
  Download,
  Layers,
  Mic,
  Play,
  Plus,
  Radio,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  Upload,
  VolumeX,
  X,
} from "lucide-react";
import {
  DropPresetId,
  SongTemplateId,
  useSongStudio,
} from "../hooks/useSongStudio";
import { useMicRecorder } from "../livePerformance/useMicRecorder";
import {
  DRUM_TRACKS,
  MAX_SONG_AUDIO_TRACKS,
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
type Selection =
  | { kind: "pattern"; id: number }
  | { kind: "audio"; id: number }
  | { kind: "automation"; id: number }
  | null;

const BAR_WIDTH_PX = 86;
const TOTAL_BAR_PRESETS = [8, 16, 32, 64] as const;
const CAPTURE_LENGTH_PRESETS = [1, 2, 4, 8] as const;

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
  onSetPlaying: (playing: boolean) => void;
  onAcquireMicAudioContext?: () => AudioContext | null;
  onReleaseMicAudioContext?: () => void;
  onClose: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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
  onSetPlaying,
  onAcquireMicAudioContext,
  onReleaseMicAudioContext,
  onClose,
}: SongStudioPanelProps) {
  const { arrangement, waveforms } = studio;
  const [selectedBar, setSelectedBar] = useState<number>(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [captureSource, setCaptureSource] = useState<CaptureSourceChoice>("live_t8_no_song");
  const [captureBars, setCaptureBars] = useState<number>(4);
  const [captureTrack, setCaptureTrack] = useState<number>(0);
  const [showAllLayers, setShowAllLayers] = useState<boolean>(false);

  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const scrubbingPointerIdRef = useRef<number | null>(null);
  const micTargetRef = useRef<{ trackIndex: number; startBar: number; bars: number }>({
    trackIndex: 0,
    startBar: 0,
    bars: 4,
  });
  const micCancelledRef = useRef<boolean>(false);

  const activePattern = bank.patterns[bank.active_pattern] ?? bank.patterns[0];
  const bpm = activePattern?.bpm ?? telemetry.bpm ?? 124;

  const micRecorder = useMicRecorder({
    targetSampleRate: sampleRate || 48000,
    onAcquireAudioContext: onAcquireMicAudioContext,
    onReleaseAudioContext: onReleaseMicAudioContext,
    onRecorded: (samplesL, samplesR, durationSec) => {
      if (micCancelledRef.current) {
        micCancelledRef.current = false;
        studio.setStudioStatus("Grabación de micrófono cancelada");
        return;
      }
      const target = micTargetRef.current;
      const barSec = (60 / Math.max(40, bpm)) * 4;
      const estBars = clamp(Math.max(1, Math.round(durationSec / Math.max(0.25, barSec))), 1, 16);
      void studio
        .importPcmAsAudioClip({
          trackIndex: target.trackIndex,
          startBar: target.startBar,
          bars: estBars,
          samplesL,
          samplesR,
          sampleRate: sampleRate || 48000,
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

  const handleTriggerCapture = (overrideTrack?: number) => {
    const trackIdx = overrideTrack !== undefined ? overrideTrack : captureTrack;
    if (overrideTrack !== undefined) {
      setCaptureTrack(overrideTrack);
    }

    if (captureSource === "mic") {
      if (micRecorder.isRecording) {
        micCancelledRef.current = false;
        micRecorder.stopRecording();
        return;
      }
      micCancelledRef.current = false;
      micTargetRef.current = {
        trackIndex: trackIdx,
        startBar: clamp(selectedBar, 0, Math.max(0, arrangement.total_bars - 1)),
        bars: captureBars,
      };
      studio.setStudioStatus(
        `Grabando micrófono en ${arrangement.tracks[trackIdx]?.name ?? `Layer ${trackIdx + 1}`}...`
      );
      void micRecorder.startRecording();
      return;
    }

    if (isInternalArmed || isInternalRecording) {
      studio.cancelLayerCapture();
      return;
    }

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

  const handleStudioPlayToggle = () => {
    if (telemetry.playing) {
      onSetPlaying(false);
      return;
    }
    if (!studio.songMode) {
      studio.toggleSongMode(true);
    }
    onSetPlaying(true);
  };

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
    const clipLen = Math.min(captureBars, Math.max(1, arrangement.total_bars - barIdx));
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
              className={`ss-mode-btn ${studio.songMode ? "is-song-on" : ""}`}
              onClick={() => studio.toggleSongMode(true)}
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
              className={`ss-btn is-play ${telemetry.playing ? "is-playing" : ""}`}
              onClick={handleStudioPlayToggle}
              title="Play / Stop (Espacio)"
            >
              {telemetry.playing ? <Square size={11} /> : <Play size={11} />}
              {telemetry.playing ? "STOP" : "PLAY"}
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
            className="ss-btn is-accent"
            onClick={() => handleApplyTemplate("club_drop")}
            title="Cargar estructura Intro → Build-up → DROP → Variación de 16 compases"
          >
            <Sparkles size={11} /> Plantilla Drop 16B
          </button>
          <button
            type="button"
            className="ss-btn is-cyan"
            disabled={studio.exportingWav}
            onClick={() => void studio.downloadSongWav()}
            title="Renderizar todo el track multi-capa + FX a WAV"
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
            {CAPTURE_LENGTH_PRESETS.map((len) => (
              <button
                key={len}
                type="button"
                className={`ss-chip ${captureBars === len ? "is-active" : ""}`}
                onClick={() => setCaptureBars(len)}
              >
                {len}B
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
            }`}
            onClick={() => handleTriggerCapture()}
          >
            {micRecorder.isRecording
              ? `■ PARAR MIC (${micRecorder.durationSec.toFixed(1)}s)`
              : isInternalRecording
              ? `● GRABANDO ${Math.round(telemetry.song_capture_progress * 100)}%`
              : isInternalArmed
              ? "● ESPERANDO COMPÁS..."
              : "● REC CAPA"}
          </button>

          {isInternalRecording && (
            <div className="ss-rec-progress-track" aria-label="Progreso de grabación">
              <div
                className="ss-rec-progress-fill"
                style={{ width: `${Math.round(clamp(telemetry.song_capture_progress, 0, 1) * 100)}%` }}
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

          {isCapturingAny && (
            <button type="button" className="ss-btn is-danger" onClick={handleCancelCapture}>
              Cancelar
            </button>
          )}
        </div>
      </div>

      {/* DROPS & DJ FX QUICK-ADD PRESET BAR */}
      <div className="ss-fx-preset-strip">
        <span className="ss-fx-preset-label">DROPS &amp; DJ FX (Compás {selectedBar + 1}):</span>
        {DROP_PRESET_BUTTONS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`ss-preset-pill ${p.isDrop ? "is-drop" : ""}`}
            onClick={() => handleAddDropPreset(p.id)}
          >
            {p.label}
          </button>
        ))}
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
              {Array.from({ length: arrangement.total_bars }, (_, barIdx) => (
                <div
                  key={barIdx}
                  className={`ss-bar-cell ${barIdx % 4 === 0 ? "is-phrase" : ""}`}
                  style={{ width: BAR_WIDTH_PX }}
                  onClick={() => handlePatternCellClick(barIdx)}
                  title={`Añadir patrón ${patternCode(bank.active_pattern)} en compás ${barIdx + 1}`}
                />
              ))}

              {arrangement.pattern_clips.map((clip) => {
                const isSel = selection?.kind === "pattern" && selection.id === clip.id;
                const mutes = getDrumMuteLabels(clip.drum_mute_mask, clip.bass_muted);
                return (
                  <div
                    key={clip.id}
                    className={`ss-clip ss-pattern-clip ${isSel ? "is-selected" : ""} ${
                      clip.muted || arrangement.t8_muted ? "is-muted" : ""
                    }`}
                    style={{
                      left: clip.start_bar * BAR_WIDTH_PX + 2,
                      width: Math.max(24, clip.length_bars * BAR_WIDTH_PX - 4),
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedBar(clip.start_bar);
                      setSelection({ kind: "pattern", id: clip.id });
                    }}
                    title={`${clip.label} (${clip.length_bars}B)`}
                  >
                    <div className="ss-clip-top">
                      <span className="ss-clip-title">
                        {patternCode(clip.pattern_index)} · {clip.label}
                      </span>
                      <span className="ss-clip-len">{clip.length_bars}B</span>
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
              <span className="ss-lane-sub">Sweeps, Kills, Tape Stop y Drops</span>
            </div>
            <div className="ss-lane-canvas ss-lane-fx" style={{ width: totalWidthPx }}>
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
                const posX = (evt.bar + evt.beat / 4) * BAR_WIDTH_PX;
                const rampBars =
                  evt.action.kind === "set_master_filter" || evt.action.kind === "set_crossfader"
                    ? evt.action.ramp_bars
                    : 0;
                const isSel = selection?.kind === "automation" && selection.id === evt.id;
                const isDrop = evt.action.kind === "trigger_drop_snapback";
                return (
                  <div key={evt.id}>
                    {rampBars > 0 && (
                      <div
                        className="ss-fx-ramp"
                        style={{
                          left: posX,
                          width: Math.max(12, rampBars * BAR_WIDTH_PX),
                        }}
                      />
                    )}
                    <button
                      type="button"
                      className={`ss-fx-marker ${isDrop ? "is-drop" : ""} ${
                        isSel ? "is-selected" : ""
                      }`}
                      style={{ left: posX }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBar(evt.bar);
                        setSelection({ kind: "automation", id: evt.id });
                      }}
                      title={`${evt.label} (Compás ${evt.bar + 1}, Beat ${(evt.beat + 1).toFixed(1)})`}
                    >
                      {evt.label}
                    </button>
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
                    <label className="ss-slider-cell" title={`Filtro bipolar ${Math.round(track.filter * 100)}%`}>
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

                <div className="ss-lane-canvas ss-lane-audio" style={{ width: totalWidthPx }}>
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
                    const wavePath = buildWaveformPath(waveforms[clip.buffer_id]);
                    return (
                      <div
                        key={clip.id}
                        className={`ss-clip ss-audio-clip ${isSel ? "is-selected" : ""} ${
                          clip.muted || track.muted ? "is-muted" : ""
                        }`}
                        style={{
                          left: clip.start_bar * BAR_WIDTH_PX + 2,
                          width: Math.max(28, clip.length_bars * BAR_WIDTH_PX - 4),
                          borderColor: color,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setCaptureTrack(trackIdx);
                          setSelectedBar(clip.start_bar);
                          setSelection({ kind: "audio", id: clip.id });
                        }}
                        title={`${clip.label} (${clip.length_bars}B)`}
                      >
                        <div className="ss-clip-top">
                          <span className="ss-clip-title">
                            {clip.loop_buffer ? "↻ " : ""}
                            {clip.label}
                          </span>
                          <span className="ss-clip-len">{clip.length_bars}B</span>
                        </div>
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
                className="ss-btn is-accent"
                onClick={() => studio.makePatternClipUnique(selectedPatternClip.id)}
                title="Clona este patrón a un slot libre del banco T-8 para editar una variación única"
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
                value={selectedPatternClip.start_bar + 1}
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
                min={1}
                max={32}
                value={selectedPatternClip.length_bars}
                onChange={(e) =>
                  studio.updatePatternClip(selectedPatternClip.id, {
                    length_bars: Math.max(1, Number(e.target.value)),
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
                value={selectedAudioClip.start_bar + 1}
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
                min={1}
                max={32}
                value={selectedAudioClip.length_bars}
                onChange={(e) =>
                  studio.updateAudioClip(selectedAudioClip.id, {
                    length_bars: Math.max(1, Number(e.target.value)),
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
    </section>
  );
}
