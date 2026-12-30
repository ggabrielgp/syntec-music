import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BassParams,
  DRUM_TRACKS,
  DrumTrack,
  DrumVoiceModel,
  DrumVoiceParams,
  EngineCommand,
  FxParams,
  HcMode,
  Pattern,
  SelectedTrack,
  TomMode,
  trackIndex,
} from "../types/t8";
import { TutorialShaperId } from "../tutorial/lessons";
import "../styles/abletonShapers.css";

export interface ShaperTutorialAttrs {
  "data-tutorial-active"?: "true";
  "data-tutorial-arrow"?: "true";
}

export interface AbletonSoundShapersProps {
  pattern: Pattern;
  selectedTrack: SelectedTrack;
  onSelectTrack: (track: SelectedTrack) => void;
  sendCommand: (cmd: EngineCommand) => void;
  updateDrumVoice: (track: DrumTrack, patch: Partial<DrumVoiceParams>) => void;
  updateBass: (patch: Partial<BassParams>) => void;
  updateFx: (patch: Partial<FxParams>) => void;
  shaperAttr: (id: TutorialShaperId, allowArrow?: boolean) => ShaperTutorialAttrs;
  shaperMultiAttr: (
    primary: TutorialShaperId,
    fallback?: TutorialShaperId,
    fallbackArrow?: boolean
  ) => ShaperTutorialAttrs;
  isShaperTarget?: (id: TutorialShaperId) => boolean;
  isShaperArrowTarget?: (id: TutorialShaperId) => boolean;
  DELAY_DIVISIONS: readonly string[];
  TOM_MODES: readonly { id: TomMode; label: string }[];
  HC_MODES: readonly { id: HcMode; label: string }[];
  VOICE_MODELS: readonly { id: DrumVoiceModel; label: string }[];
}

type DialAccent = "amber" | "cyan" | "emerald" | "violet";

const ACCENT_HEX: Record<DialAccent, string> = {
  amber: "#f5a623",
  cyan: "#29d4ff",
  emerald: "#2ee68c",
  violet: "#b980ff",
};

const PAD_ITEMS: readonly { id: SelectedTrack; padLabel: string; fullName: string }[] = [
  { id: "BD", padLabel: "BD", fullName: "BASS DRUM (BD)" },
  { id: "SD", padLabel: "SD", fullName: "SNARE DRUM (SD)" },
  { id: "TOM", padLabel: "TOM", fullName: "TOM" },
  { id: "HC", padLabel: "HC", fullName: "HAND CLAP (HC)" },
  { id: "CH", padLabel: "CH", fullName: "CLOSED HIHAT (CH)" },
  { id: "OH", padLabel: "OH", fullName: "OPEN HIHAT (OH)" },
  { id: "BASS", padLabel: "303 BASS", fullName: "TB-303 BASS" },
];

const VOICE_SHAPER_IDS: Record<SelectedTrack, readonly TutorialShaperId[]> = {
  BD: ["bd_model_909", "bd_model_808", "bd_model_606", "bd_attack", "bd_od", "shaper_character"],
  SD: ["sd_snappy", "sd_od", "shaper_character"],
  TOM: ["tom_low", "tom_mid", "tom_color", "shaper_character"],
  HC: ["hc_clap", "hc_noise_tom", "hc_high_tom", "hc_color", "shaper_character"],
  CH: [],
  OH: [],
  BASS: ["bass_wave_saw", "bass_wave_square", "bass_od"],
};

const ARROW_VOICE_MAP: readonly { track: SelectedTrack; ids: readonly TutorialShaperId[] }[] = [
  { track: "BD", ids: ["bd_model_909", "bd_model_808", "bd_model_606", "bd_attack", "bd_od"] },
  { track: "SD", ids: ["sd_snappy", "sd_od"] },
  { track: "TOM", ids: ["tom_low", "tom_mid", "tom_color"] },
  { track: "HC", ids: ["hc_clap", "hc_noise_tom", "hc_high_tom", "hc_color"] },
  { track: "BASS", ids: ["bass_wave_saw", "bass_wave_square", "bass_od"] },
];

const CHARACTER_TRACKS: readonly SelectedTrack[] = ["BD", "SD", "TOM", "HC"];

interface AbletonDialProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  displayValue: string;
  accent?: DialAccent;
  bipolar?: boolean;
  disabled?: boolean;
  size?: "sm" | "md";
  hint?: string;
  title?: string;
  tutorialAttrs?: ShaperTutorialAttrs;
  onChange: (next: number) => void;
}

const DIAL_START_DEG = -135;
const DIAL_SWEEP_DEG = 270;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const delta = endDeg - startDeg;
  if (Math.abs(delta) < 0.01) return "";
  const sweepFlag = delta >= 0 ? 1 : 0;
  const largeArcFlag = Math.abs(delta) > 180 ? 1 : 0;
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, endDeg);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function quantize(v: number, min: number, max: number, step: number) {
  const clamped = clamp(v, min, max);
  const steps = Math.round((clamped - min) / step);
  const snapped = min + steps * step;
  const decimals = step < 1 ? Math.max(1, String(step).split(".")[1]?.length ?? 1) : 0;
  return Number(clamp(snapped, min, max).toFixed(decimals));
}

export const AbletonDial: React.FC<AbletonDialProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  displayValue,
  accent = "amber",
  bipolar = false,
  disabled = false,
  size = "md",
  hint,
  title,
  tutorialAttrs,
  onChange,
}) => {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);

  const range = Math.max(1e-6, max - min);
  const norm = clamp((value - min) / range, 0, 1);
  const angleDeg = DIAL_START_DEG + norm * DIAL_SWEEP_DEG;

  const cx = 24;
  const cy = 24;
  const radius = 17.5;

  const trackPath = useMemo(
    () => describeArc(cx, cy, radius, DIAL_START_DEG, DIAL_START_DEG + DIAL_SWEEP_DEG),
    []
  );

  const activePath = useMemo(() => {
    if (bipolar) {
      const zeroNorm = clamp((0 - min) / range, 0, 1);
      const zeroDeg = DIAL_START_DEG + zeroNorm * DIAL_SWEEP_DEG;
      return describeArc(cx, cy, radius, zeroDeg, angleDeg);
    }
    return describeArc(cx, cy, radius, DIAL_START_DEG, angleDeg);
  }, [bipolar, min, range, angleDeg]);

  const needleStart = polarToCartesian(cx, cy, 4.5, angleDeg);
  const needleEnd = polarToCartesian(cx, cy, 14.5, angleDeg);
  const accentColor = ACCENT_HEX[accent];

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    dragRef.current = { startY: e.clientY, startVal: value };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 360 : 130;
    const nextVal = quantize(dragRef.current.startVal + (dy / sensitivity) * range, min, max, step);
    if (nextVal !== value) {
      onChange(nextVal);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      setDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    const fineStep = e.shiftKey ? step : Math.max(step, Math.round(range / 40) * step || step);
    const nextVal = quantize(value + dir * fineStep, min, max, step);
    if (nextVal !== value) {
      onChange(nextVal);
    }
  };

  const handleDoubleClick = () => {
    if (disabled || defaultValue === undefined) return;
    const resetVal = quantize(defaultValue, min, max, step);
    if (resetVal !== value) {
      onChange(resetVal);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const coarse = Math.max(step, Math.round(range / 12) * step || step);
    let nextVal: number | null = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") {
      nextVal = quantize(value + (e.shiftKey ? step : Math.max(step, coarse / 2)), min, max, step);
    } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
      nextVal = quantize(value - (e.shiftKey ? step : Math.max(step, coarse / 2)), min, max, step);
    } else if (e.key === "PageUp") {
      nextVal = quantize(value + coarse, min, max, step);
    } else if (e.key === "PageDown") {
      nextVal = quantize(value - coarse, min, max, step);
    } else if (e.key === "Home") {
      nextVal = min;
    } else if (e.key === "End") {
      nextVal = max;
    } else if ((e.key === "Backspace" || e.key === "Delete") && defaultValue !== undefined) {
      nextVal = quantize(defaultValue, min, max, step);
    }
    if (nextVal !== null) {
      e.preventDefault();
      if (nextVal !== value) onChange(nextVal);
    }
  };

  return (
    <div
      className={`abl-dial t8-shaper-slider is-${accent} is-${size}${dragging ? " is-dragging" : ""}${
        disabled ? " is-disabled" : ""
      }`}
      title={title ?? `${label}: ${displayValue} (arrastra ↑↓, rueda o doble clic para reset)`}
      {...tutorialAttrs}
    >
      <span className="abl-dial-label">{label}</span>
      <div
        className="abl-dial-control"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={displayValue}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
      >
        <svg viewBox="0 0 48 48" className="abl-dial-svg" aria-hidden="true">
          <circle cx={cx} cy={cy} r={14.5} className="abl-dial-body" />
          <path d={trackPath} className="abl-dial-track" />
          {bipolar && <line x1={cx} y1={4} x2={cx} y2={8} className="abl-dial-zero-tick" />}
          {activePath && (
            <path
              d={activePath}
              className="abl-dial-arc"
              style={{ stroke: disabled ? "#4a5260" : accentColor }}
            />
          )}
          <line
            x1={needleStart.x}
            y1={needleStart.y}
            x2={needleEnd.x}
            y2={needleEnd.y}
            className="abl-dial-needle"
            style={{ stroke: disabled ? "#646d7a" : "#eef2f8" }}
          />
        </svg>
      </div>
      <span className="abl-dial-value">{displayValue}</span>
      {hint && <span className="abl-dial-hint">{hint}</span>}
    </div>
  );
};

/* ============================================================
   LIVE SVG VISUALIZERS (Per-Voice & Global Ableton Matte Screens)
   ============================================================ */

const DrumVoiceScreen: React.FC<{
  track: DrumTrack;
  voice: DrumVoiceParams;
  ohTempoSync: boolean;
}> = ({ track, voice, ohTempoSync }) => {
  const { primaryPath, fillPath, subPath, tag } = useMemo(() => {
    const w = 240;
    const baseY = 44;
    const midY = 26;
    const pts: string[] = [];
    const subPts: string[] = [];

    if (track === "BD") {
      const attackSharp = 0.02 + (1 - voice.attack) * 0.12;
      const decayRate = 1.6 + (1 - voice.decay) * 4.2;
      const freq = 3.5 + voice.tune * 7.5;
      for (let i = 0; i <= 56; i++) {
        const t = i / 56;
        const x = 4 + t * (w - 8);
        const env =
          t < attackSharp
            ? t / Math.max(0.01, attackSharp)
            : Math.exp(-(t - attackSharp) * decayRate);
        const click = voice.attack * 0.45 * Math.exp(-t * 30);
        const amp = clamp(env * 0.72 + click, 0, 1);
        pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(baseY - amp * 36).toFixed(1)}`);

        const pitchSweep = Math.sin(t * Math.PI * 2 * freq * Math.exp(-t * 2.2)) * env * 14;
        subPts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(midY - pitchSweep).toFixed(1)}`);
      }
      const line = pts.join(" ");
      return {
        primaryPath: line,
        fillPath: `${line} L ${(w - 4).toFixed(1)} ${baseY} L 4 ${baseY} Z`,
        subPath: subPts.join(" "),
        tag: "BD TRANSIENT",
      };
    }

    if (track === "SD") {
      const decayRate = 2.0 + (1 - voice.decay) * 4.5;
      const pitch = 5 + voice.tune * 9;
      for (let i = 0; i <= 56; i++) {
        const t = i / 56;
        const x = 4 + t * (w - 8);
        const bodyEnv = Math.exp(-t * (decayRate + 1.4));
        const noiseEnv = Math.exp(-t * decayRate) * (0.25 + voice.snappy * 0.75);
        const body = Math.sin(t * Math.PI * 2 * pitch) * bodyEnv * 14;
        pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(midY - body).toFixed(1)}`);

        const burst =
          (Math.sin(i * 19.3) * 0.6 + Math.cos(i * 7.7) * 0.4) * noiseEnv * 18;
        subPts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(midY - burst).toFixed(1)}`);
      }
      const line = pts.join(" ");
      return {
        primaryPath: line,
        fillPath: `${line} L ${(w - 4).toFixed(1)} ${midY} L 4 ${midY} Z`,
        subPath: subPts.join(" "),
        tag: "SD SNAPPY",
      };
    }

    if (track === "TOM") {
      const decayRate = 1.6 + (1 - voice.decay) * 3.8;
      const baseFreq = (voice.tom_mode === "tom2" ? 7.5 : 4.5) + voice.tune * 6;
      const colorHarm = 0.25 + voice.color * 0.85;
      for (let i = 0; i <= 56; i++) {
        const t = i / 56;
        const x = 4 + t * (w - 8);
        const env = Math.exp(-t * decayRate);
        const wave =
          (Math.sin(t * Math.PI * 2 * baseFreq * (1 + 0.65 * Math.exp(-t * 5))) +
            0.35 * colorHarm * Math.sin(t * Math.PI * 4 * baseFreq)) *
          env *
          14;
        pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(midY - wave).toFixed(1)}`);
        subPts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(baseY - env * 34).toFixed(1)}`);
      }
      const line = pts.join(" ");
      return {
        primaryPath: line,
        fillPath: `${subPts.join(" ")} L ${(w - 4).toFixed(1)} ${baseY} L 4 ${baseY} Z`,
        subPath: subPts.join(" "),
        tag: `TOM BODY · ${voice.tom_mode === "tom2" ? "MID" : "LOW"}`,
      };
    }

    if (track === "HC") {
      const decayRate = 2.2 + (1 - voice.decay) * 4.0;
      const harmonic = 0.6 + voice.color * 1.4;
      const isClap = voice.hc_mode === "hand_clap";
      for (let i = 0; i <= 56; i++) {
        const t = i / 56;
        const x = 4 + t * (w - 8);
        const clapBurst = isClap
          ? (t < 0.08 || (t > 0.12 && t < 0.2) || (t > 0.24 && t < 0.32) ? 1.0 : 0.45)
          : 1.0;
        const env = Math.exp(-t * decayRate) * clapBurst;
        const grit = Math.abs(Math.sin(i * 15.1 * harmonic) * Math.cos(i * 6.3)) * env;
        const y = baseY - clamp(env * 0.55 + grit * 0.55, 0, 1) * 36;
        pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
        subPts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(baseY - env * 22).toFixed(1)}`);
      }
      const line = pts.join(" ");
      return {
        primaryPath: line,
        fillPath: `${line} L ${(w - 4).toFixed(1)} ${baseY} L 4 ${baseY} Z`,
        subPath: subPts.join(" "),
        tag: "HC BURST",
      };
    }

    // CH & OH Metallic Shimmer
    const isOpen = track === "OH";
    const decayRate = isOpen
      ? 1.1 + (1 - voice.decay) * 2.6
      : 4.5 + (1 - voice.decay) * 6.5;
    const freq = 14 + voice.tune * 16;
    for (let i = 0; i <= 56; i++) {
      const t = i / 56;
      const x = 4 + t * (w - 8);
      const env = Math.exp(-t * decayRate);
      const shimmer =
        (Math.sin(i * freq * 0.7) * 0.55 + Math.cos(i * freq * 1.13) * 0.45) * env * 17;
      pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(midY - shimmer).toFixed(1)}`);
      subPts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(baseY - env * 34).toFixed(1)}`);
    }
    const line = pts.join(" ");
    return {
      primaryPath: line,
      fillPath: `${subPts.join(" ")} L ${(w - 4).toFixed(1)} ${baseY} L 4 ${baseY} Z`,
      subPath: subPts.join(" "),
      tag: isOpen
        ? `OH METALLIC${ohTempoSync ? " · SYNC" : ""}`
        : "CH METALLIC",
    };
  }, [track, voice.attack, voice.snappy, voice.color, voice.decay, voice.tune, voice.tom_mode, voice.hc_mode, ohTempoSync]);

  return (
    <div className="abl-screen abl-screen--inspector">
      <svg viewBox="0 0 240 50" preserveAspectRatio="none" className="abl-screen-svg">
        <line x1="0" y1="16" x2="240" y2="16" className="abl-grid-line" />
        <line x1="0" y1="32" x2="240" y2="32" className="abl-grid-line" />
        <line x1="60" y1="0" x2="60" y2="50" className="abl-grid-line" />
        <line x1="120" y1="0" x2="120" y2="50" className="abl-grid-line" />
        <line x1="180" y1="0" x2="180" y2="50" className="abl-grid-line" />
        <path d={fillPath} className="abl-curve-fill is-amber" />
        <path d={subPath} className="abl-curve-sub is-cyan" />
        <path d={primaryPath} className="abl-curve-stroke is-amber" />
      </svg>
      <span className="abl-screen-tag">{tag}</span>
    </div>
  );
};

const BassOscScreen: React.FC<{
  waveform: "saw" | "square";
  accent: number;
  transpose: number;
}> = ({ waveform, accent, transpose }) => {
  const { wavePath, fillPath } = useMemo(() => {
    const w = 240;
    const midY = 25;
    const amp = 11 + accent * 7;
    const cycles = 4;
    const cycleW = (w - 8) / cycles;
    const pts: string[] = [];

    if (waveform === "saw") {
      for (let c = 0; c < cycles; c++) {
        const x0 = 4 + c * cycleW;
        const x1 = x0 + cycleW;
        pts.push(`${c === 0 ? "M" : "L"} ${x0.toFixed(1)} ${(midY + amp).toFixed(1)}`);
        pts.push(`L ${(x1 - 1.5).toFixed(1)} ${(midY - amp).toFixed(1)}`);
        pts.push(`L ${x1.toFixed(1)} ${(midY + amp).toFixed(1)}`);
      }
    } else {
      for (let c = 0; c < cycles; c++) {
        const x0 = 4 + c * cycleW;
        const xm = x0 + cycleW * 0.5;
        const x1 = x0 + cycleW;
        pts.push(`${c === 0 ? "M" : "L"} ${x0.toFixed(1)} ${(midY - amp).toFixed(1)}`);
        pts.push(`L ${xm.toFixed(1)} ${(midY - amp).toFixed(1)}`);
        pts.push(`L ${xm.toFixed(1)} ${(midY + amp).toFixed(1)}`);
        pts.push(`L ${x1.toFixed(1)} ${(midY + amp).toFixed(1)}`);
      }
    }

    const line = pts.join(" ");
    const fill = `${line} L ${(w - 4).toFixed(1)} ${midY} L 4 ${midY} Z`;
    return { wavePath: line, fillPath: fill };
  }, [waveform, accent]);

  const stLabel = transpose === 0 ? "0 st" : `${transpose > 0 ? "+" : ""}${transpose} st`;

  return (
    <div className="abl-screen abl-screen--inspector">
      <svg viewBox="0 0 240 50" preserveAspectRatio="none" className="abl-screen-svg">
        <line x1="0" y1="25" x2="240" y2="25" className="abl-grid-line is-center" />
        <line x1="60" y1="0" x2="60" y2="50" className="abl-grid-line" />
        <line x1="120" y1="0" x2="120" y2="50" className="abl-grid-line" />
        <line x1="180" y1="0" x2="180" y2="50" className="abl-grid-line" />
        <path d={fillPath} className="abl-curve-fill is-violet" />
        <path d={wavePath} className="abl-curve-stroke is-violet" />
      </svg>
      <span className="abl-screen-tag">
        TB-303 OSC · {waveform === "saw" ? "SAW" : "SQR"} · {stLabel}
      </span>
    </div>
  );
};

const OverdriveCurveScreen: React.FC<{ drive: number; activeCount: number }> = ({
  drive,
  activeCount,
}) => {
  const curvePath = useMemo(() => {
    const w = 160;
    const h = 48;
    const gain = 1 + drive * 6.5;
    const normMax = Math.tanh(gain);
    const pts: string[] = [];
    for (let i = 0; i <= 32; i++) {
      const u = (i / 32) * 2 - 1;
      const yNorm = Math.tanh(u * gain) / Math.max(0.001, normMax);
      const x = 10 + ((u + 1) / 2) * (w - 20);
      const y = h / 2 - yNorm * 18;
      pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(" ");
  }, [drive]);

  return (
    <div className="abl-screen">
      <svg viewBox="0 0 160 48" preserveAspectRatio="none" className="abl-screen-svg">
        <line x1="0" y1="24" x2="160" y2="24" className="abl-grid-line is-center" />
        <line x1="80" y1="0" x2="80" y2="48" className="abl-grid-line is-center" />
        <line x1="10" y1="42" x2="150" y2="6" className="abl-grid-ref" />
        <path d={curvePath} className="abl-curve-stroke is-amber" />
      </svg>
      <span className="abl-screen-tag">
        TANH · {activeCount > 0 ? `${activeCount} CH ON` : "BYPASS"}
      </span>
    </div>
  );
};

const SidechainDuckScreen: React.FC<{
  depth: number;
  timeRatio: number;
  source: DrumTrack;
}> = ({ depth, timeRatio, source }) => {
  const { curvePath, fillPath } = useMemo(() => {
    const w = 180;
    const topY = 8;
    const botY = 42;
    const depthPct = Math.round(depth * 100);
    const dipStrength = clamp(depthPct / 50, 0, 1);
    const sustainHold = clamp((depthPct - 50) / 50, 0, 1);
    const releaseSpan = clamp(0.24 * timeRatio + sustainHold * 0.28, 0.16, 0.82);

    const pts: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = 4 + t * (w - 8);
      let gain = 1;
      if (depthPct > 0) {
        if (t < 0.06) {
          gain = 1 - (t / 0.06) * dipStrength * 0.92;
        } else if (t < 0.06 + sustainHold * 0.24) {
          gain = 1 - dipStrength * 0.92;
        } else {
          const rt = (t - (0.06 + sustainHold * 0.24)) / Math.max(0.08, releaseSpan);
          const rec = clamp(rt, 0, 1);
          gain = 1 - dipStrength * 0.92 * Math.pow(1 - rec, 1.85);
        }
      }
      const y = botY - gain * (botY - topY);
      pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    const line = pts.join(" ");
    const fill = `${line} L ${(w - 4).toFixed(1)} ${topY} L 4 ${topY} Z`;
    return { curvePath: line, fillPath: fill };
  }, [depth, timeRatio]);

  return (
    <div className="abl-screen">
      <svg viewBox="0 0 180 48" preserveAspectRatio="none" className="abl-screen-svg">
        <line x1="0" y1="16" x2="180" y2="16" className="abl-grid-line" />
        <line x1="0" y1="32" x2="180" y2="32" className="abl-grid-line" />
        <line x1="60" y1="0" x2="60" y2="48" className="abl-grid-line" />
        <line x1="120" y1="0" x2="120" y2="48" className="abl-grid-line" />
        <path d={fillPath} className="abl-curve-fill is-emerald" />
        <path d={curvePath} className="abl-curve-stroke is-emerald" />
      </svg>
      <span className="abl-screen-tag">
        TRIG {source} · {Math.round(depth * 100) === 0 ? "OFF" : `${Math.round(depth * 100)}%`}
      </span>
    </div>
  );
};

const DelayEchoScreen: React.FC<{
  feedback: number;
  sync: boolean;
  divisionIdx: number;
  divisionLabel: string;
  timeMs: number;
}> = ({ feedback, sync, divisionIdx, divisionLabel, timeMs }) => {
  const taps = useMemo(() => {
    const spacingNorm = sync
      ? clamp((divisionIdx + 1) / 16, 0.14, 1)
      : clamp((timeMs - 20) / 1780, 0.12, 1);
    const stepPx = 11 + spacingNorm * 17;
    const fb = clamp(feedback, 0.04, 0.92);
    const bars: { x: number; h: number; opacity: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const x = 10 + i * stepPx;
      if (x > 168) break;
      const amp = i === 0 ? 1 : Math.pow(fb, i);
      if (amp < 0.04) break;
      bars.push({
        x,
        h: Math.max(3, amp * 32),
        opacity: clamp(0.32 + amp * 0.68, 0.25, 1),
      });
    }
    return bars;
  }, [feedback, sync, divisionIdx, timeMs]);

  return (
    <div className="abl-screen">
      <svg viewBox="0 0 180 48" preserveAspectRatio="none" className="abl-screen-svg">
        <line x1="0" y1="24" x2="180" y2="24" className="abl-grid-line" />
        <line x1="0" y1="42" x2="180" y2="42" className="abl-grid-line is-center" />
        {taps.map((tap, idx) => (
          <rect
            key={idx}
            x={tap.x}
            y={42 - tap.h}
            width={4.5}
            height={tap.h}
            rx={1}
            className="abl-echo-bar"
            style={{ opacity: tap.opacity }}
          />
        ))}
      </svg>
      <span className="abl-screen-tag">
        {sync ? `SYNC ${divisionLabel}` : `${Math.round(timeMs)} ms`}
      </span>
    </div>
  );
};

/* ============================================================
   MAIN ABLETON LIVE 12 DEVICE RACK COMPONENT
   Zone 1: SONIDO SELECCIONADO (Per-Sound Device Inspector)
   Zone 2: GLOBAL · KIT & MASTER FX (Master & Bus FX)
   ============================================================ */

export const AbletonSoundShapers: React.FC<AbletonSoundShapersProps> = ({
  pattern,
  selectedTrack,
  onSelectTrack,
  sendCommand,
  updateDrumVoice,
  updateBass,
  updateFx,
  shaperAttr,
  shaperMultiAttr,
  isShaperTarget,
  isShaperArrowTarget,
  DELAY_DIVISIONS,
  TOM_MODES,
  HC_MODES,
  VOICE_MODELS,
}) => {
  // Automatic Tutorial Voice Focus: switch to the exact voice targeted by the tutorial arrow
  useEffect(() => {
    if (!isShaperArrowTarget) return;
    let arrowVoice: SelectedTrack | null = null;
    for (const entry of ARROW_VOICE_MAP) {
      if (entry.ids.some((id) => isShaperArrowTarget(id))) {
        arrowVoice = entry.track;
        break;
      }
    }
    if (
      !arrowVoice &&
      isShaperArrowTarget("shaper_character") &&
      !CHARACTER_TRACKS.includes(selectedTrack)
    ) {
      arrowVoice = "BD";
    }
    if (arrowVoice && arrowVoice !== selectedTrack) {
      onSelectTrack(arrowVoice);
    }
  }, [isShaperArrowTarget, selectedTrack, onSelectTrack]);

  const isBass = selectedTrack === "BASS";
  const activeDrumTrack: DrumTrack | null = isBass ? null : selectedTrack;
  const activeDrumParams = activeDrumTrack ? pattern.kit.voices[trackIndex(activeDrumTrack)] : null;
  const activePadMeta = PAD_ITEMS.find((p) => p.id === selectedTrack) ?? PAD_ITEMS[0];

  const odActiveCount =
    DRUM_TRACKS.filter((tr) => pattern.kit.voices[trackIndex(tr)].overdrive_on).length +
    (pattern.bass.overdrive_on ? 1 : 0);
  const odActive = odActiveCount > 0;
  const scActive = Math.round(pattern.fx.sidechain_depth * 100) > 0;
  const dlyActive = pattern.fx.delay_level > 0 || pattern.fx.delay_feedback > 0;

  const rAccVal = pattern.kit.rhythm_accent ?? 180;
  const bAccVal = Math.round(pattern.bass.accent_amount * 255);
  const bassTranspose = pattern.bass_transpose ?? 0;
  const bassOdLv = Math.round((pattern.bass.overdrive_send ?? pattern.bass.overdrive) * 127);
  const scDepthPct = Math.round(pattern.fx.sidechain_depth * 100);
  const scTimeRatio = Number(pattern.fx.sidechain_time_ratio ?? 1);
  const delayDivIdx = pattern.fx.delay_division ?? 8;
  const delayDivLabel = DELAY_DIVISIONS[delayDivIdx] ?? "8d";
  const delayTimeMs = Math.round(pattern.fx.delay_time_ms ?? 250);
  const delayFbPct = Math.round(pattern.fx.delay_feedback * 100);
  const delayRevSend = Math.round((pattern.fx.delay_reverb_send ?? 0.15) * 127);
  const odDriveVal = Math.round(pattern.fx.overdrive_drive * 127);

  const sidechainDestinations: {
    key: string;
    label: string;
    val: number;
    onChange: (next50: number) => void;
  }[] = [
    ...DRUM_TRACKS.map((track, idx) => ({
      key: track,
      label: track,
      val: Math.round((pattern.fx.sidechain_dg_drums?.[idx] ?? 0) * 50),
      onChange: (next50: number) => {
        const next = [...(pattern.fx.sidechain_dg_drums ?? [0, 0, 0, 0, 0, 0])];
        next[idx] = next50 / 50;
        updateFx({ sidechain_dg_drums: next });
      },
    })),
    {
      key: "BASS",
      label: "BASS",
      val: Math.round((pattern.fx.sidechain_dg_bass ?? 0.42) * 50),
      onChange: (next50: number) => updateFx({ sidechain_dg_bass: next50 / 50 }),
    },
    {
      key: "FX",
      label: "FX",
      val: Math.round((pattern.fx.sidechain_dg_fx ?? 0) * 50),
      onChange: (next50: number) => updateFx({ sidechain_dg_fx: next50 / 50 }),
    },
    {
      key: "MIX_IN",
      label: "MIX IN",
      val: Math.round((pattern.fx.sidechain_dg_mix_in ?? 0.42) * 50),
      onChange: (next50: number) => updateFx({ sidechain_dg_mix_in: next50 / 50 }),
    },
  ];

  const renderVoiceOverdriveBlock = () => {
    if (isBass) {
      return (
        <div className={`abl-voice-od is-violet${pattern.bass.overdrive_on ? " is-active" : ""}`}>
          <span className="abl-micro-label">DRIVE</span>
          <button
            type="button"
            className={`abl-od-power t8-shaper-pill is-violet${
              pattern.bass.overdrive_on ? " is-on" : ""
            }`}
            onClick={() => updateBass({ overdrive_on: !pattern.bass.overdrive_on })}
            title="BASS Od.On"
            {...shaperAttr("bass_od")}
          >
            <span className="abl-od-dot" aria-hidden="true" />
            BASS Od.On
          </button>
          <div className="abl-voice-od-bar">
            <span className="abl-micro-label">Od.Lv</span>
            <div className="abl-bar-wrap">
              <div
                className="abl-bar-fill is-violet"
                style={{ width: `${(bassOdLv / 127) * 100}%` }}
              />
              <input
                type="range"
                className="abl-bar-input"
                aria-label="BASS Od.Lv"
                min={0}
                max={127}
                value={bassOdLv}
                onChange={(e) => updateBass({ overdrive_send: Number(e.target.value) / 127 })}
              />
            </div>
            <span className="abl-strip-val">{bassOdLv}</span>
          </div>
        </div>
      );
    }

    if (!activeDrumTrack || !activeDrumParams) return null;
    const drumOdLv = Math.round((activeDrumParams.overdrive_send ?? 0) * 127);
    const drumOdShaper =
      activeDrumTrack === "BD"
        ? shaperAttr("bd_od")
        : activeDrumTrack === "SD"
        ? shaperAttr("sd_od")
        : {};

    return (
      <div className={`abl-voice-od is-amber${activeDrumParams.overdrive_on ? " is-active" : ""}`}>
        <span className="abl-micro-label">DRIVE</span>
        <button
          type="button"
          className={`abl-od-power t8-shaper-pill${activeDrumParams.overdrive_on ? " is-on" : ""}`}
          onClick={() =>
            updateDrumVoice(activeDrumTrack, { overdrive_on: !activeDrumParams.overdrive_on })
          }
          title={`${activeDrumTrack} Od.On`}
          {...drumOdShaper}
        >
          <span className="abl-od-dot" aria-hidden="true" />
          {activeDrumTrack} Od.On
        </button>
        <div className="abl-voice-od-bar">
          <span className="abl-micro-label">Od.Lv</span>
          <div className="abl-bar-wrap">
            <div
              className="abl-bar-fill is-amber"
              style={{ width: `${(drumOdLv / 127) * 100}%` }}
            />
            <input
              type="range"
              className="abl-bar-input"
              aria-label={`${activeDrumTrack} Od.Lv`}
              min={0}
              max={127}
              value={drumOdLv}
              onChange={(e) =>
                updateDrumVoice(activeDrumTrack, {
                  overdrive_send: Number(e.target.value) / 127,
                })
              }
            />
          </div>
          <span className="abl-strip-val">{drumOdLv}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="abl-shapers-root">
      {/* =====================================================================
          ZONE 1 — SONIDO SELECCIONADO (Per-Sound Ableton Device Inspector)
          Shows ONLY controls belonging to the currently selected sound.
         ===================================================================== */}
      <section
        className={`abl-zone abl-zone--voice${isBass ? " is-violet" : " is-amber"}`}
        aria-label="Configuración del sonido seleccionado"
      >
        <header className="abl-zone-header">
          <span className={`abl-zone-badge${isBass ? " is-violet" : " is-amber"}`}>
            PISTA SELECCIONADA
          </span>
          <strong className="abl-zone-title">{activePadMeta.fullName}</strong>
          <span className="abl-zone-subtitle">Solo parámetros de este sonido</span>
        </header>

        {/* Unified 7-Pad Selector Bar */}
        <div
          className="abl-pad-strip abl-pad-strip--7"
          role="group"
          aria-label="Seleccionar sonido a editar"
        >
          {PAD_ITEMS.map((pad) => {
            const isSel = selectedTrack === pad.id;
            const hasTutorialTarget = Boolean(
              isShaperTarget && VOICE_SHAPER_IDS[pad.id].some((id) => isShaperTarget(id))
            );
            return (
              <button
                key={pad.id}
                type="button"
                className={`abl-pad-btn${pad.id === "BASS" ? " is-bass" : ""}${
                  isSel ? " is-selected" : ""
                }`}
                onClick={() => onSelectTrack(pad.id)}
                title={`Editar solo ${pad.fullName}`}
              >
                <span>{pad.padLabel}</span>
                {hasTutorialTarget && <span className="abl-pad-tut-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {/* Single Focused Ableton Device Card for the Selected Sound */}
        {!isBass && activeDrumTrack && activeDrumParams && (
          <article className="abl-device abl-device--inspector is-amber">
            <header className="abl-device-header">
              <span className="abl-led is-on is-amber" aria-hidden="true" />
              <span className="abl-device-title">{activePadMeta.fullName} · VOICE INSPECTOR</span>
              <span className="abl-device-tag">{activeDrumTrack} ONLY</span>
            </header>

            <div className="abl-device-body abl-inspector-body">
              {/* Top Row: Voice Model + Voice-Specific Mode/Sync Toggle */}
              <div className="abl-inspector-top">
                <div className="abl-inspector-control-group">
                  <span className="abl-micro-label">MODEL</span>
                  <div
                    className="abl-seg-group"
                    role="group"
                    aria-label={`Modelo de voz ${activeDrumTrack}`}
                  >
                    {VOICE_MODELS.map((m) => {
                      const modelAttr =
                        activeDrumTrack === "BD"
                          ? shaperAttr(
                              m.id === "tr909"
                                ? "bd_model_909"
                                : m.id === "tr808"
                                ? "bd_model_808"
                                : "bd_model_606"
                            )
                          : {};
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`abl-seg-btn t8-shaper-pill is-amber${
                            activeDrumParams.model === m.id ? " is-on" : ""
                          }`}
                          onClick={() => updateDrumVoice(activeDrumTrack, { model: m.id })}
                          {...modelAttr}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeDrumTrack === "TOM" && (
                  <div className="abl-inspector-control-group">
                    <span className="abl-micro-label">TOM MODE</span>
                    <div className="abl-seg-group" role="group" aria-label="Modo de TOM">
                      {TOM_MODES.map((m) => {
                        const tomShaperId: TutorialShaperId =
                          m.id === "tom1" ? "tom_low" : "tom_mid";
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`abl-seg-btn t8-shaper-pill is-amber${
                              activeDrumParams.tom_mode === m.id ? " is-on" : ""
                            }`}
                            onClick={() => updateDrumVoice("TOM", { tom_mode: m.id })}
                            {...shaperAttr(tomShaperId)}
                          >
                            {m.id === "tom1" ? "tON1 LOW" : "tON2 MID"}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeDrumTrack === "HC" && (
                  <div className="abl-inspector-control-group">
                    <span className="abl-micro-label">HC MODE</span>
                    <div className="abl-seg-group" role="group" aria-label="Modo de HC">
                      {HC_MODES.map((m) => {
                        const hcShaperId: TutorialShaperId =
                          m.id === "hand_clap"
                            ? "hc_clap"
                            : m.id === "noise_tom"
                            ? "hc_noise_tom"
                            : "hc_high_tom";
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`abl-seg-btn t8-shaper-pill is-amber${
                              activeDrumParams.hc_mode === m.id ? " is-on" : ""
                            }`}
                            onClick={() => updateDrumVoice("HC", { hc_mode: m.id })}
                            {...shaperAttr(hcShaperId)}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeDrumTrack === "OH" && (
                  <div className="abl-inspector-control-group">
                    <span className="abl-micro-label">OH TEMPO SYNC</span>
                    <button
                      type="button"
                      className={`abl-toggle-pill t8-shaper-pill is-amber${
                        pattern.kit.oh_tempo_sync ? " is-on" : ""
                      }`}
                      onClick={() =>
                        sendCommand({
                          type: "set_kit_params",
                          params: { ...pattern.kit, oh_tempo_sync: !pattern.kit.oh_tempo_sync },
                        })
                      }
                    >
                      O.tNp {pattern.kit.oh_tempo_sync ? "ON" : "OFF"}
                    </button>
                  </div>
                )}
              </div>

              {/* Main Row: Per-Voice Visualizer + Per-Voice Dials */}
              <div className="abl-inspector-main">
                <DrumVoiceScreen
                  track={activeDrumTrack}
                  voice={activeDrumParams}
                  ohTempoSync={pattern.kit.oh_tempo_sync}
                />

                <div className="abl-dial-row abl-inspector-dials">
                  {activeDrumTrack === "BD" && (
                    <AbletonDial
                      label="BD ATK"
                      value={Math.round(activeDrumParams.attack * 255)}
                      min={0}
                      max={255}
                      defaultValue={128}
                      displayValue={String(Math.round(activeDrumParams.attack * 255))}
                      accent="amber"
                      tutorialAttrs={shaperMultiAttr("bd_attack", "shaper_character", true)}
                      onChange={(v) => updateDrumVoice("BD", { attack: v / 255 })}
                    />
                  )}
                  {activeDrumTrack === "SD" && (
                    <AbletonDial
                      label="SD SNPY"
                      value={Math.round(activeDrumParams.snappy * 255)}
                      min={0}
                      max={255}
                      defaultValue={140}
                      displayValue={String(Math.round(activeDrumParams.snappy * 255))}
                      accent="amber"
                      tutorialAttrs={shaperMultiAttr("sd_snappy", "shaper_character", true)}
                      onChange={(v) => updateDrumVoice("SD", { snappy: v / 255 })}
                    />
                  )}
                  {activeDrumTrack === "TOM" && (
                    <AbletonDial
                      label="TOM COLR"
                      value={Math.round(activeDrumParams.color * 100)}
                      min={0}
                      max={100}
                      defaultValue={50}
                      displayValue={String(Math.round(activeDrumParams.color * 100))}
                      accent="amber"
                      tutorialAttrs={shaperMultiAttr("tom_color", "shaper_character", true)}
                      onChange={(v) => updateDrumVoice("TOM", { color: v / 100 })}
                    />
                  )}
                  {activeDrumTrack === "HC" && (
                    <AbletonDial
                      label="HC COLR"
                      value={Math.round(activeDrumParams.color * 100)}
                      min={0}
                      max={100}
                      defaultValue={50}
                      displayValue={String(Math.round(activeDrumParams.color * 100))}
                      accent="amber"
                      tutorialAttrs={shaperMultiAttr("hc_color", "shaper_character", true)}
                      onChange={(v) => updateDrumVoice("HC", { color: v / 100 })}
                    />
                  )}

                  <AbletonDial
                    label="TUNE"
                    value={Math.round(activeDrumParams.tune * 100)}
                    min={0}
                    max={100}
                    defaultValue={50}
                    displayValue={String(Math.round(activeDrumParams.tune * 100))}
                    accent="amber"
                    onChange={(v) => updateDrumVoice(activeDrumTrack, { tune: v / 100 })}
                  />
                  <AbletonDial
                    label="DECAY"
                    value={Math.round(activeDrumParams.decay * 100)}
                    min={0}
                    max={100}
                    defaultValue={activeDrumTrack === "CH" ? 22 : 50}
                    displayValue={String(Math.round(activeDrumParams.decay * 100))}
                    accent="amber"
                    onChange={(v) => updateDrumVoice(activeDrumTrack, { decay: v / 100 })}
                  />
                  <AbletonDial
                    label="LEVEL"
                    value={Math.round(activeDrumParams.level * 100)}
                    min={0}
                    max={120}
                    defaultValue={activeDrumTrack === "BD" ? 90 : 75}
                    displayValue={`${Math.round(activeDrumParams.level * 100)}%`}
                    accent="amber"
                    onChange={(v) => updateDrumVoice(activeDrumTrack, { level: v / 100 })}
                  />
                </div>
              </div>

              {/* Inline Per-Voice Overdrive Block */}
              {renderVoiceOverdriveBlock()}
            </div>
          </article>
        )}

        {isBass && (
          <article className="abl-device abl-device--inspector is-violet">
            <header className="abl-device-header">
              <span className="abl-led is-on is-violet" aria-hidden="true" />
              <span className="abl-device-title">TB-303 BASS · VOICE INSPECTOR</span>
              <span className="abl-device-tag">BASS ONLY</span>
            </header>

            <div className="abl-device-body abl-inspector-body">
              <div className="abl-inspector-top">
                <div className="abl-inspector-control-group">
                  <span className="abl-micro-label">WAVEFORM</span>
                  <div className="abl-seg-group" role="group" aria-label="Forma de onda 303">
                    <button
                      type="button"
                      className={`abl-seg-btn t8-shaper-pill is-violet${
                        pattern.bass.waveform === "saw" ? " is-on" : ""
                      }`}
                      onClick={() => updateBass({ waveform: "saw" })}
                      {...shaperAttr("bass_wave_saw")}
                    >
                      SAW
                    </button>
                    <button
                      type="button"
                      className={`abl-seg-btn t8-shaper-pill is-violet${
                        pattern.bass.waveform === "square" ? " is-on" : ""
                      }`}
                      onClick={() => updateBass({ waveform: "square" })}
                      {...shaperAttr("bass_wave_square")}
                    >
                      SQR
                    </button>
                  </div>
                </div>
              </div>

              <div className="abl-inspector-main">
                <BassOscScreen
                  waveform={pattern.bass.waveform}
                  accent={pattern.bass.accent_amount}
                  transpose={bassTranspose}
                />

                <div className="abl-dial-row abl-inspector-dials">
                  <AbletonDial
                    label="B.ACC"
                    value={bAccVal}
                    min={0}
                    max={255}
                    defaultValue={140}
                    displayValue={bAccVal === 0 ? "OFF" : String(bAccVal)}
                    accent="violet"
                    onChange={(v) => updateBass({ accent_amount: v / 255 })}
                  />
                  <AbletonDial
                    label="TRANS"
                    value={bassTranspose}
                    min={-12}
                    max={12}
                    defaultValue={0}
                    bipolar
                    displayValue={`${bassTranspose > 0 ? "+" : ""}${bassTranspose} st`}
                    accent="violet"
                    onChange={(v) => sendCommand({ type: "set_bass_transpose", semitones: v })}
                  />
                  <AbletonDial
                    label="LEVEL"
                    value={Math.round(pattern.bass.level * 100)}
                    min={0}
                    max={120}
                    defaultValue={78}
                    displayValue={`${Math.round(pattern.bass.level * 100)}%`}
                    accent="violet"
                    onChange={(v) => updateBass({ level: v / 100 })}
                  />
                </div>
              </div>

              {renderVoiceOverdriveBlock()}
            </div>
          </article>
        )}
      </section>

      {/* =====================================================================
          ZONE 2 — GLOBAL · KIT & MASTER FX (Clearly Separated Global Bus)
         ===================================================================== */}
      <section className="abl-zone abl-zone--global" aria-label="Configuración global y master FX">
        <header className="abl-zone-header abl-zone-header--global">
          <span className="abl-zone-badge is-global">GLOBAL</span>
          <strong className="abl-zone-title">GLOBAL · KIT &amp; MASTER FX</strong>
          <span className="abl-zone-subtitle">Afecta a todo el kit / mezcla general</span>
        </header>

        <div className="abl-global-rack">
          {/* GLOBAL DEVICE 1: GLOBAL DRIVE & KIT (AMBER) */}
          <article className="abl-device abl-device--global is-amber">
            <header className="abl-device-header abl-device-header--global">
              <span className={`abl-led is-amber${odActive ? " is-on" : ""}`} aria-hidden="true" />
              <span className="abl-device-title">GLOBAL DRIVE &amp; KIT</span>
              <span className="abl-device-tag">BUS</span>
            </header>

            <div className="abl-device-body">
              <OverdriveCurveScreen
                drive={pattern.fx.overdrive_drive}
                activeCount={odActiveCount}
              />

              <div className="abl-dial-row">
                <AbletonDial
                  label="R.ACC"
                  value={rAccVal}
                  min={0}
                  max={255}
                  defaultValue={180}
                  displayValue={rAccVal === 0 ? "OFF" : String(rAccVal)}
                  hint="Acento global del kit"
                  accent="amber"
                  onChange={(v) =>
                    sendCommand({
                      type: "set_kit_params",
                      params: { ...pattern.kit, rhythm_accent: v },
                    })
                  }
                />
                <AbletonDial
                  label="Od.dr"
                  value={odDriveVal}
                  min={0}
                  max={127}
                  defaultValue={64}
                  displayValue={String(odDriveVal)}
                  hint="Drive master"
                  accent="amber"
                  tutorialAttrs={shaperAttr("od_drive")}
                  onChange={(v) => updateFx({ overdrive_drive: v / 127 })}
                />
              </div>

              {/* Compact Overdrive Bus Send Status / Quick-Toggle Matrix */}
              <div className="abl-global-od-bus">
                <div className="abl-global-od-bus-head">
                  <span className="abl-micro-label">OVERDRIVE SENDS</span>
                  <span className="abl-strip-val">{odActiveCount}/7 ON</span>
                </div>
                <div className="abl-od-chip-grid" aria-label="Estado rápido de Overdrive por canal">
                  {DRUM_TRACKS.map((tr) => {
                    const isOn = pattern.kit.voices[trackIndex(tr)].overdrive_on;
                    return (
                      <button
                        key={tr}
                        type="button"
                        className={`abl-od-chip-btn${isOn ? " is-on" : ""}`}
                        onClick={() => updateDrumVoice(tr, { overdrive_on: !isOn })}
                        title={`Toggle ${tr} Overdrive (${isOn ? "ON" : "OFF"})`}
                      >
                        <span className="abl-od-dot" aria-hidden="true" />
                        {tr}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className={`abl-od-chip-btn is-bass${pattern.bass.overdrive_on ? " is-on" : ""}`}
                    onClick={() => updateBass({ overdrive_on: !pattern.bass.overdrive_on })}
                    title={`Toggle BASS Overdrive (${pattern.bass.overdrive_on ? "ON" : "OFF"})`}
                  >
                    <span className="abl-od-dot" aria-hidden="true" />
                    BASS
                  </button>
                </div>
              </div>
            </div>
          </article>

          {/* GLOBAL DEVICE 2: COMPRESSOR · SIDECHAIN (GLOBAL) (EMERALD) */}
          <article className="abl-device abl-device--global is-emerald">
            <header className="abl-device-header abl-device-header--global">
              <span className={`abl-led is-emerald${scActive ? " is-on" : ""}`} aria-hidden="true" />
              <span className="abl-device-title">COMPRESSOR · SIDECHAIN (GLOBAL)</span>
              <span className="abl-device-tag">S.dG</span>
            </header>

            <div className="abl-device-body">
              <SidechainDuckScreen
                depth={pattern.fx.sidechain_depth}
                timeRatio={scTimeRatio}
                source={pattern.fx.sidechain_source}
              />

              <div className="abl-sc-trigger-row">
                <span className="abl-micro-label">TRIG</span>
                <div
                  className="abl-seg-group abl-seg-compact"
                  title="Pista que dispara el compresor Sidechain"
                >
                  {DRUM_TRACKS.map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      className={`abl-seg-btn is-emerald${
                        pattern.fx.sidechain_source === tr ? " is-on" : ""
                      }`}
                      onClick={() => updateFx({ sidechain_source: tr })}
                    >
                      {tr}
                    </button>
                  ))}
                </div>
              </div>

              <div className="abl-dial-row">
                <AbletonDial
                  label="SC"
                  value={scDepthPct}
                  min={0}
                  max={100}
                  defaultValue={0}
                  displayValue={scDepthPct === 0 ? "OFF" : String(scDepthPct)}
                  hint="1–50 depth · 51–100 sustain"
                  title="SC Depth/Sustain (1–50 depth · 51–100 sustain)"
                  accent="emerald"
                  tutorialAttrs={shaperAttr("sidechain")}
                  onChange={(v) => updateFx({ sidechain_depth: v / 100 })}
                />
                <AbletonDial
                  label="S.TI"
                  value={Math.round(scTimeRatio * 10)}
                  min={5}
                  max={20}
                  defaultValue={10}
                  displayValue={`${scTimeRatio.toFixed(1)}x`}
                  accent="emerald"
                  onChange={(v) => updateFx({ sidechain_time_ratio: v / 10 })}
                />
              </div>

              {/* Bipolar Ducking Destination Matrix (S.dG) */}
              <div className="abl-sdg-matrix" aria-label="Destinos de Sidechain S.dG">
                {sidechainDestinations.map((dest) => {
                  const pct = Math.abs(dest.val);
                  const leftPct = dest.val >= 0 ? 50 : 50 - pct;
                  return (
                    <div key={dest.key} className="abl-sdg-row">
                      <span className="abl-sdg-name">{dest.label}</span>
                      <div className="abl-bipolar-wrap">
                        <span className="abl-bipolar-zero" aria-hidden="true" />
                        <div
                          className={`abl-bipolar-fill${dest.val < 0 ? " is-neg" : " is-pos"}`}
                          style={{ left: `${leftPct}%`, width: `${pct}%` }}
                        />
                        <input
                          type="range"
                          className="abl-bar-input"
                          aria-label={`S.dG ${dest.label}`}
                          min={-50}
                          max={50}
                          value={dest.val}
                          onChange={(e) => dest.onChange(Number(e.target.value))}
                        />
                      </div>
                      <span className="abl-strip-val">
                        {dest.val > 0 ? `+${dest.val}` : dest.val}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </article>

          {/* GLOBAL DEVICE 3: ECHO · DELAY (GLOBAL) (CYAN) */}
          <article className="abl-device abl-device--global is-cyan">
            <header className="abl-device-header abl-device-header--global">
              <span className={`abl-led is-cyan${dlyActive ? " is-on" : ""}`} aria-hidden="true" />
              <span className="abl-device-title">ECHO · DELAY (GLOBAL)</span>
              <span className="abl-device-tag">d.Syn</span>
            </header>

            <div className="abl-device-body">
              <DelayEchoScreen
                feedback={pattern.fx.delay_feedback}
                sync={pattern.fx.delay_sync}
                divisionIdx={delayDivIdx}
                divisionLabel={delayDivLabel}
                timeMs={delayTimeMs}
              />

              <div className="abl-delay-sync-row">
                <button
                  type="button"
                  className={`abl-toggle-pill t8-shaper-pill is-cyan${
                    pattern.fx.delay_sync ? " is-on" : ""
                  }`}
                  onClick={() => updateFx({ delay_sync: !pattern.fx.delay_sync })}
                  {...shaperAttr("delay_sync")}
                >
                  d.Syn {pattern.fx.delay_sync ? "SYNC" : "FREE"}
                </button>

                <label className="abl-select-wrap">
                  <span className="abl-micro-label">DIV</span>
                  <select
                    className="abl-select"
                    value={delayDivIdx}
                    onChange={(e) => updateFx({ delay_division: Number(e.target.value) })}
                    disabled={!pattern.fx.delay_sync}
                  >
                    {DELAY_DIVISIONS.map((label, idx) => (
                      <option key={label} value={idx}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="abl-dial-row">
                <AbletonDial
                  label="TIME"
                  value={delayTimeMs}
                  min={20}
                  max={1800}
                  step={5}
                  defaultValue={250}
                  displayValue={`${delayTimeMs} ms`}
                  accent="cyan"
                  disabled={pattern.fx.delay_sync}
                  onChange={(v) => updateFx({ delay_time_ms: v })}
                />
                <AbletonDial
                  label="DLY FB"
                  value={delayFbPct}
                  min={0}
                  max={88}
                  defaultValue={35}
                  displayValue={`${delayFbPct}%`}
                  accent="cyan"
                  tutorialAttrs={shaperAttr("delay_feedback")}
                  onChange={(v) => updateFx({ delay_feedback: v / 100 })}
                />
                <AbletonDial
                  label="d.rSE"
                  value={delayRevSend}
                  min={0}
                  max={127}
                  defaultValue={19}
                  displayValue={String(delayRevSend)}
                  accent="cyan"
                  onChange={(v) => updateFx({ delay_reverb_send: v / 127 })}
                />
              </div>
            </div>
          </article>
        </div>
      </section>

      <details className="t8-shortcuts-ref abl-shortcuts">
        <summary className="t8-shortcuts-summary">Atajos Roland T-8 (v1.02)</summary>
        <div className="t8-shortcuts-grid">
          <div className="t8-shortcut-item">
            <strong>PATTERN + 1–4 / 10 / 11 / 12</strong>
            <span>Bancos A–D · Overdrive · Bass SAW/SQR · Sidechain SC</span>
          </div>
          <div className="t8-shortcut-item">
            <strong>PATTERN + 14 / 15 / 16 · TEMPO</strong>
            <span>Reload Rhythm / Bass / Pattern · Master Probability</span>
          </div>
          <div className="t8-shortcut-item">
            <strong>SHIFT + TEMPO / DELAY / 3</strong>
            <span>BPM fino 0.1 · División Delay (`1_32..1_1`) · Shuffle</span>
          </div>
          <div className="t8-shortcut-item">
            <strong>SHIFT + 13 / 14 / 16 / 17–32</strong>
            <span>
              Delay/Reverb Send (`+ ACCENT` Mix In) · Write (`Ptn`/`ALL`) · Extiende y copia 1–16
            </span>
          </div>
          <div className="t8-shortcut-item">
            <strong>Mantener STEP / INST / ACCENT</strong>
            <span>Prob/Vel o Nota/Acc/Sld · Sub-steps y Shift · Nivel `r.ACC`/`b.ACC`</span>
          </div>
          <div className="t8-shortcut-item">
            <strong>BASS + KYBD + TEMPO</strong>
            <span>Transposición en vivo (-12..+12 st)</span>
          </div>
          <div className="t8-shortcut-item">
            <strong>BASS + ACCENT · KYBD + SLIDE</strong>
            <span>
              Cicla `STEP → b.ACC → b.SLd` · Tie (`n.tIE`) · `KYBD + REC` paso a paso (`St. 1–32`)
            </span>
          </div>
          <div className="t8-shortcut-item">
            <strong>REC + PLAY · SHIFT + PATTERN</strong>
            <span>Grabación en vivo (pads / BASS C2 / KYBD) · Step Loop multi-paso</span>
          </div>
        </div>
      </details>
    </div>
  );
};
