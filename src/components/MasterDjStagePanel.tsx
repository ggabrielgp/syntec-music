import { useEffect, useRef, useState } from "react";
import { RotateCcw, X, Zap } from "lucide-react";
import {
  MasterDjParams,
  PunchInFx,
  ReleaseFx,
  TelemetrySnapshot,
} from "../types/t8";
import "../styles/masterDj.css";

interface MasterDjStagePanelProps {
  masterDj: MasterDjParams;
  telemetry: TelemetrySnapshot;
  onUpdateMasterDj: (patch: Partial<MasterDjParams>) => void;
  onSetPunchInFx: (fx: PunchInFx) => void;
  onTriggerReleaseFx: (fx: ReleaseFx) => void;
  onReset: () => void;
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

function meterPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

function formatFilterReadout(filter: number): string {
  if (Math.abs(filter) < 0.01) return "CENTER";
  const pct = Math.round(Math.abs(filter) * 100);
  return filter < 0 ? `LPF ${pct}%` : `HPF ${pct}%`;
}

export function MasterDjStagePanel({
  masterDj,
  telemetry,
  onUpdateMasterDj,
  onSetPunchInFx,
  onTriggerReleaseFx,
  onReset,
  onClose,
}: MasterDjStagePanelProps) {
  const [heldPad, setHeldPad] = useState<PunchInFx>("off");
  const heldPadRef = useRef<PunchInFx>("off");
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

      {/* PERFORMANCE CONTROLS */}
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
    </section>
  );
}
