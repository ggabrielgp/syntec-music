import { useEffect, useRef, useState } from "react";
import {
  Lock,
  Play,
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
  onUpdateLoopSlotParams: (slot: number, patch: Partial<LoopSlotParams>) => void;
  onTriggerLoopSlot: (slot: number) => void;
  onStopLoopSlot: (slot: number, immediate?: boolean) => void;
  onClearLoopSlot: (slot: number) => void;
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

function meterPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

function formatFilterReadout(filter: number): string {
  if (Math.abs(filter) < 0.01) return "CENTER";
  const pct = Math.round(Math.abs(filter) * 100);
  return filter < 0 ? `LPF ${pct}%` : `HPF ${pct}%`;
}

function formatSignedPct(value: number): string {
  const pct = Math.round(value * 100);
  if (pct === 0) return "0%";
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

function scenesEqual(a: PerformanceScene, b: PerformanceScene): boolean {
  return (
    Object.keys(DEFAULT_PERFORMANCE_SCENE) as (keyof PerformanceScene)[]
  ).every((k) => Math.abs(a[k] - b[k]) < 0.005);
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
  onUpdateLoopSlotParams,
  onTriggerLoopSlot,
  onStopLoopSlot,
  onClearLoopSlot,
  onClose,
}: MasterDjStagePanelProps) {
  const [heldPad, setHeldPad] = useState<PunchInFx>("off");
  const [editSlot, setEditSlot] = useState<"A" | "B">("B");
  const [showSceneEditor, setShowSceneEditor] = useState<boolean>(false);
  const heldPadRef = useRef<PunchInFx>("off");
  const fileInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const onSetPunchInFxRef = useRef(onSetPunchInFx);
  onSetPunchInFxRef.current = onSetPunchInFx;

  const engagePad = (fx: PunchInFx) => {
    heldPadRef.current = fx;
    setHeldPad(fx);
    onSetPunchInFxRef.current(fx);
  };

  const releasePad = () => {
    if (heldPadRef.current === "off") return;
    heldPadRef.current = "off";
    setHeldPad("off");
    onSetPunchInFxRef.current("off");
  };

  useEffect(() => {
    const onBlur = () => releasePad();
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("blur", onBlur);
      if (heldPadRef.current !== "off") {
        heldPadRef.current = "off";
        onSetPunchInFxRef.current("off");
      }
    };
  }, []);

  const phraseStep = Math.max(1, Math.min(16, telemetry.phrase_step || 1));
  const phraseBar = Math.floor((phraseStep - 1) / 4) + 1;
  const beatInBar = ((phraseStep - 1) % 4) + 1;
  const barNumber = (telemetry.bar_count || 0) + 1;

  const bands: {
    key: "low" | "mid" | "high";
    label: string;
    value: number;
    killed: boolean;
    meter: number;
    onValue: (v: number) => void;
    onToggleKill: () => void;
  }[] = [
    {
      key: "low",
      label: "LOW",
      value: masterDj.iso_low,
      killed: masterDj.kill_low,
      meter: meterPercent(telemetry.band_low),
      onValue: (v) => onUpdateMasterDj({ iso_low: v }),
      onToggleKill: () => onUpdateMasterDj({ kill_low: !masterDj.kill_low }),
    },
    {
      key: "mid",
      label: "MID",
      value: masterDj.iso_mid,
      killed: masterDj.kill_mid,
      meter: meterPercent(telemetry.band_mid),
      onValue: (v) => onUpdateMasterDj({ iso_mid: v }),
      onToggleKill: () => onUpdateMasterDj({ kill_mid: !masterDj.kill_mid }),
    },
    {
      key: "high",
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
  const looperPhasePct = Math.max(0, Math.min(100, Math.round((telemetry.looper_phase || 0) * 100)));
  const activeScaleLabel =
    SCALE_OPTIONS.find((opt) => opt.id === scaleLock.scale)?.label ?? "Minor";
  const activeRootLabel = SCALE_ROOT_NOTES[scaleLock.root % 12] ?? "C";

  return (
    <section className="dj-stage-panel" aria-label="Master DJ Stage">
      <header className="dj-stage-header">
        <div className="dj-stage-title-group">
          <h2 className="dj-stage-title">Master DJ Stage</h2>
          <span
            className={`dj-stage-badge ${telemetry.punch_in_active ? "is-punch" : ""}`}
          >
            {telemetry.punch_in_active ? "PUNCH ACTIVE" : "PUNCH IDLE"}
          </span>
          <span
            className={`dj-stage-badge ${telemetry.release_fx_active ? "is-release" : ""}`}
          >
            {telemetry.release_fx_active ? "RELEASE TAIL" : "RELEASE IDLE"}
          </span>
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
            className="dj-btn is-reset"
            onClick={() => {
              heldPadRef.current = "off";
              setHeldPad("off");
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

      {/* PHRASE METER + 3-BAND OUTPUT METERS */}
      <div className="dj-phrase-row">
        <div className="dj-card">
          <div className="dj-card-head">
            <span className="dj-card-label">Phrase Meter (4 Bars × 4 Beats)</span>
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

        <div className="dj-card">
          <div className="dj-card-head">
            <span className="dj-card-label">3-Band Output</span>
            <span className="dj-card-readout">24 dB/oct</span>
          </div>
          <div className="dj-meters">
            {bands.map((band) => (
              <div className="dj-meter-row" key={band.key}>
                <span className="dj-meter-name">{band.label}</span>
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

      {/* ROW 1: PHASE 1 MASTER DJ CONTROLS */}
      <div className="dj-controls-grid">
        {/* 3-Band Isolator */}
        <div className="dj-card">
          <div className="dj-card-head">
            <span className="dj-card-label">3-Band DJ Isolator</span>
            <span className="dj-card-readout">dbl-click = 100%</span>
          </div>
          <div className="dj-iso-bands">
            {bands.map((band) => (
              <div className="dj-iso-row" key={band.key}>
                <span className="dj-band-name">{band.label}</span>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.01}
                  value={band.value}
                  aria-label={`${band.label} isolator gain`}
                  className={`dj-slider ${band.killed ? "is-killed" : ""}`}
                  onChange={(e) => band.onValue(Number(e.target.value))}
                  onDoubleClick={() => band.onValue(1)}
                />
                <span className="dj-band-val">{Math.round(band.value * 100)}%</span>
                <button
                  type="button"
                  aria-pressed={band.killed}
                  className={`dj-kill-btn ${band.killed ? "is-active" : ""}`}
                  onClick={band.onToggleKill}
                >
                  KILL
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Master Bipolar Filter */}
        <div className="dj-card">
          <div className="dj-card-head">
            <span className="dj-card-label">Master Bipolar Filter</span>
            <span className="dj-card-readout">{formatFilterReadout(masterDj.filter)}</span>
          </div>
          <div className="dj-filter-block">
            <div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.01}
                value={masterDj.filter}
                aria-label="Master bipolar filter"
                className="dj-slider is-bipolar"
                onChange={(e) => onUpdateMasterDj({ filter: Number(e.target.value) })}
                onDoubleClick={() => onUpdateMasterDj({ filter: 0 })}
              />
              <div className="dj-filter-axis">
                <span>LPF -1.0</span>
                <span>BYPASS</span>
                <span>HPF +1.0</span>
              </div>
            </div>
            <div className="dj-filter-subrow">
              <span className="dj-band-name">RESO</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={masterDj.filter_resonance}
                aria-label="Master filter resonance"
                className="dj-slider"
                onChange={(e) =>
                  onUpdateMasterDj({ filter_resonance: Number(e.target.value) })
                }
                onDoubleClick={() => onUpdateMasterDj({ filter_resonance: 0.25 })}
              />
              <span className="dj-band-val">
                {Math.round(masterDj.filter_resonance * 100)}%
              </span>
            </div>
            <button
              type="button"
              className="dj-btn"
              onClick={() => onUpdateMasterDj({ filter: 0 })}
            >
              CENTER
            </button>
          </div>
        </div>

        {/* Momentary Punch-in FX */}
        <div className="dj-card">
          <div className="dj-card-head">
            <span className="dj-card-label">Punch-in FX</span>
            <span className="dj-card-readout">Hold to engage</span>
          </div>
          <div className="dj-punch-grid">
            {PUNCH_IN_PADS.map((pad) => {
              const isActive = heldPad === pad.id || masterDj.punch_in === pad.id;
              return (
                <button
                  key={pad.id}
                  type="button"
                  aria-pressed={isActive}
                  className={`dj-punch-pad ${isActive ? "is-active" : ""}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engagePad(pad.id);
                  }}
                  onPointerUp={releasePad}
                  onPointerLeave={releasePad}
                  onPointerCancel={releasePad}
                >
                  {pad.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Release FX */}
        <div className="dj-card">
          <div className="dj-card-head">
            <span className="dj-card-label">Release FX</span>
            <span className="dj-card-readout">{activeReleaseLabel}</span>
          </div>
          <div className="dj-release-modes" role="radiogroup" aria-label="Armed release FX mode">
            {RELEASE_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={masterDj.release_fx === mode.id}
                className={`dj-mode-btn ${masterDj.release_fx === mode.id ? "is-active" : ""}`}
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
        <div className="dj-card dj-card-scenes">
          <div className="dj-card-head">
            <span className="dj-card-label">Scenes A ↔ B &amp; Crossfader</span>
            <div className="dj-scene-head-actions">
              <div className="dj-slot-toggle" role="group" aria-label="Scene edit slot">
                <button
                  type="button"
                  aria-pressed={editSlot === "A"}
                  className={`dj-mini-pill ${editSlot === "A" ? "is-active-a" : ""}`}
                  onClick={() => setEditSlot("A")}
                >
                  SCENE A
                </button>
                <button
                  type="button"
                  aria-pressed={editSlot === "B"}
                  className={`dj-mini-pill ${editSlot === "B" ? "is-active-b" : ""}`}
                  onClick={() => setEditSlot("B")}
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

          <div className="dj-scene-presets" role="group" aria-label={`Scene ${editSlot} presets`}>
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
                  <div className="dj-macro-label-row">
                    <span className="dj-macro-name">{macro.label}</span>
                    <span className="dj-band-val">
                      {formatSignedPct(editingScene[macro.key])}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.01}
                    value={editingScene[macro.key]}
                    aria-label={`Scene ${editSlot} ${macro.label}`}
                    className="dj-slider is-bipolar"
                    onChange={(e) =>
                      applyEditedScene({
                        ...editingScene,
                        [macro.key]: Number(e.target.value),
                      })
                    }
                    onDoubleClick={() =>
                      applyEditedScene({ ...editingScene, [macro.key]: 0 })
                    }
                  />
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
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={crossfader}
              aria-label="Scene A to B crossfader"
              className="dj-crossfader"
              onChange={(e) => onSetCrossfader(Number(e.target.value))}
              onDoubleClick={() => onSetCrossfader(0)}
              title="Double-click to snap back to Scene A"
            />
          </div>
        </div>

        {/* Control All + Safe Kick */}
        <div className="dj-card">
          <div className="dj-card-head">
            <span className="dj-card-label">Control All</span>
            <button
              type="button"
              aria-pressed={controlAll.safe_kick}
              className={`dj-safe-kick-badge ${controlAll.safe_kick ? "is-active" : ""}`}
              onClick={() => onUpdateControlAll({ safe_kick: !controlAll.safe_kick })}
              title="Protect Bass Drum (BD) tune, decay, overdrive, and sends"
            >
              <Shield size={10} /> SAFE KICK
            </button>
          </div>
          <div className="dj-ctrl-all-list">
            {CONTROL_ALL_SLIDERS.map((item) => (
              <div className="dj-ctrl-all-row" key={item.key}>
                <span className="dj-ctrl-name">{item.label}</span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.01}
                  value={controlAll[item.key]}
                  aria-label={`Control all ${item.label}`}
                  className="dj-slider is-bipolar"
                  onChange={(e) =>
                    onUpdateControlAll({ [item.key]: Number(e.target.value) })
                  }
                  onDoubleClick={() => onUpdateControlAll({ [item.key]: 0 })}
                />
                <span className="dj-band-val">
                  {formatSignedPct(controlAll[item.key])}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Drop Snapback */}
        <div className="dj-card">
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
              className={`dj-snap-btn is-quantized ${telemetry.snapback_armed ? "is-armed" : ""}`}
              onClick={() => {
                if (telemetry.snapback_armed) {
                  onCancelDropSnapback();
                } else {
                  onArmDropSnapback(true, masterDj.release_fx);
                }
              }}
            >
              <Target size={12} />
              {telemetry.snapback_armed ? "CANCEL BAR 1" : "DROP BAR 1"}
            </button>
            <button
              type="button"
              className="dj-snap-btn is-instant"
              onClick={() => {
                heldPadRef.current = "off";
                setHeldPad("off");
                onArmDropSnapback(false, masterDj.release_fx);
              }}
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
        <div className="dj-card">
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
              onClick={() => onToggleTransitionFreeze(1)}
            >
              <Snowflake size={11} /> FREEZE 1B
            </button>
            <button
              type="button"
              aria-pressed={telemetry.looper_frozen && looper.bars === 2}
              className={`dj-freeze-btn ${
                telemetry.looper_frozen && looper.bars === 2 ? "is-active" : ""
              }`}
              onClick={() => onToggleTransitionFreeze(2)}
            >
              <Snowflake size={11} /> FREEZE 2B
            </button>
          </div>
          <div className="dj-looper-phase-track" aria-label="Frozen loop phase">
            <div
              className={`dj-looper-phase-fill ${telemetry.looper_frozen ? "is-frozen" : ""}`}
              style={{ width: `${telemetry.looper_frozen ? looperPhasePct : 0}%` }}
            />
          </div>
          <div className="dj-ctrl-all-row">
            <span className="dj-ctrl-name">MIX</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={looper.mix}
              aria-label="Transition looper live to loop mix"
              className="dj-slider"
              onChange={(e) => onUpdateTransitionLooper({ mix: Number(e.target.value) })}
              onDoubleClick={() => onUpdateTransitionLooper({ mix: 1 })}
            />
            <span className="dj-band-val">{Math.round(looper.mix * 100)}%</span>
          </div>
          <div className="dj-ctrl-all-row">
            <span className="dj-ctrl-name">FILTER</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.01}
              value={looper.filter}
              aria-label="Transition looper filter"
              className="dj-slider is-bipolar"
              onChange={(e) =>
                onUpdateTransitionLooper({ filter: Number(e.target.value) })
              }
              onDoubleClick={() => onUpdateTransitionLooper({ filter: 0 })}
            />
            <span className="dj-band-val">{formatFilterReadout(looper.filter)}</span>
          </div>
        </div>
      </div>

      {/* ROW 3: PHASE 3 HARMONIC SCALE LOCK */}
      <div className="dj-scale-bar" role="region" aria-label="Harmonic Scale Lock">
        <div className="dj-scale-left">
          <button
            type="button"
            aria-pressed={scaleLock.enabled}
            className={`dj-scale-toggle ${scaleLock.enabled ? "is-active" : ""}`}
            onClick={() => onUpdateScaleLock({ enabled: !scaleLock.enabled })}
          >
            <Lock size={11} /> SCALE LOCK
          </button>
          <span className="dj-card-readout dj-scale-readout">
            {scaleLock.enabled ? `${activeRootLabel} ${activeScaleLabel}` : "BYPASSED"}
          </span>
        </div>

        <div className="dj-scale-controls">
          <label className="dj-scale-field">
            <span className="dj-scale-field-label">ROOT</span>
            <select
              aria-label="Scale lock root note"
              className="dj-select"
              value={scaleLock.root}
              onChange={(e) => onUpdateScaleLock({ root: Number(e.target.value) })}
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
              onChange={(e) => onUpdateScaleLock({ scale: e.target.value as MusicalScale })}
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
      <div className="dj-loop-deck-grid" role="region" aria-label="4-Slot Loop and Stem Deck">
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
                <span className={`dj-slot-status ${statusClass}`}>{statusText}</span>
              </div>

              <div className="dj-slot-label" title={label ?? "No stem loaded"}>
                {label ?? "No stem loaded"}
              </div>

              <button
                type="button"
                disabled={!loaded}
                aria-pressed={playing}
                className={`dj-slot-pad ${statusClass}`}
                onClick={handlePadClick}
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

              <div className="dj-slot-presets" role="group" aria-label={`Slot ${i + 1} starter presets`}>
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
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.01}
                    value={slotParams.level}
                    aria-label={`Slot ${i + 1} level`}
                    className="dj-slider"
                    onChange={(e) =>
                      onUpdateLoopSlotParams(i, { level: Number(e.target.value) })
                    }
                    onDoubleClick={() =>
                      onUpdateLoopSlotParams(i, { level: DEFAULT_LOOP_SLOT_PARAMS.level })
                    }
                  />
                  <span className="dj-band-val">{Math.round(slotParams.level * 100)}%</span>
                </div>
                <div className="dj-slot-slider-row">
                  <span className="dj-ctrl-name">SC</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={slotParams.sidechain}
                    aria-label={`Slot ${i + 1} sidechain ducking`}
                    className="dj-slider"
                    onChange={(e) =>
                      onUpdateLoopSlotParams(i, { sidechain: Number(e.target.value) })
                    }
                    onDoubleClick={() =>
                      onUpdateLoopSlotParams(i, { sidechain: DEFAULT_LOOP_SLOT_PARAMS.sidechain })
                    }
                  />
                  <span className="dj-band-val">{Math.round(slotParams.sidechain * 100)}%</span>
                </div>
              </div>

              <div className="dj-slot-toggles">
                <button
                  type="button"
                  aria-pressed={slotParams.one_shot}
                  className={`dj-slot-toggle ${slotParams.one_shot ? "is-alt" : ""}`}
                  onClick={() =>
                    onUpdateLoopSlotParams(i, { one_shot: !slotParams.one_shot })
                  }
                >
                  {slotParams.one_shot ? "1-SHOT" : "LOOP"}
                </button>
                <button
                  type="button"
                  aria-pressed={slotParams.quantized_launch}
                  className={`dj-slot-toggle ${slotParams.quantized_launch ? "is-quant" : "is-now"}`}
                  onClick={() =>
                    onUpdateLoopSlotParams(i, {
                      quantized_launch: !slotParams.quantized_launch,
                    })
                  }
                >
                  {slotParams.quantized_launch ? "QUANT" : "NOW"}
                </button>
                <button
                  type="button"
                  aria-pressed={slotParams.muted}
                  className={`dj-slot-toggle ${slotParams.muted ? "is-muted" : ""}`}
                  onClick={() =>
                    onUpdateLoopSlotParams(i, { muted: !slotParams.muted })
                  }
                  title="Mute slot"
                >
                  <VolumeX size={10} /> MUTE
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
