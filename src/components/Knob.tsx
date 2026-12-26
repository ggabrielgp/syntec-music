import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type KnobCollar = "red" | "orange" | "yellow" | "white" | "none";
export type KnobVariant = "halo" | "mini" | "encoder" | "decay-dial";

interface KnobProps {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  collar?: KnobCollar;
  variant?: KnobVariant;
  formatValue?: (v: number) => string;
  onChange: (value: number) => void;
  onPreview?: (text: string | null) => void;
  title?: string;
  tutorialActive?: boolean;
  tutorialArrow?: boolean;
}

interface VernierTick {
  val: number;
  pos: number;
  tier: "minor" | "mid" | "major";
  label?: string;
}

interface VernierScale {
  scaleMin: number;
  scaleMax: number;
  pxPerUnit: number;
  normalizedPercent: boolean;
  ticks: VernierTick[];
}

interface VernierAnchor {
  top: number;
  left: number;
  side: "top" | "bottom";
}

const COLLAR_HEX: Record<KnobCollar, string> = {
  red: "#d92222",
  orange: "#f07216",
  yellow: "#ebd026",
  white: "#eceff4",
  none: "transparent",
};

const VERNIER_WIDTH = 116;
const VERNIER_HEIGHT = 44;
const VERNIER_GAP = 10;

function computeVernierScale(min: number, max: number): VernierScale {
  const span = max - min;
  const normalizedPercent = min === 0 && span > 0 && span <= 1.001;
  const scaleMin = normalizedPercent ? 0 : min;
  const scaleMax = normalizedPercent ? 100 : max;
  const displaySpan = Math.max(0.0001, scaleMax - scaleMin);
  const signed = scaleMin < 0 && scaleMax > 0;

  let minor: number;
  let mid: number;
  let major: number;
  let pxPerUnit: number;

  if (displaySpan <= 12) {
    minor = 0.5;
    mid = 1;
    major = 2;
    pxPerUnit = 16;
  } else if (displaySpan <= 30) {
    minor = 1;
    mid = 3;
    major = 6;
    pxPerUnit = 7.4;
  } else if (displaySpan <= 110) {
    minor = 2;
    mid = 10;
    major = 20;
    pxPerUnit = 2.45;
  } else {
    minor = 2;
    mid = 10;
    major = 20;
    pxPerUnit = 2.2;
  }

  const ticks: VernierTick[] = [];
  const count = Math.round(displaySpan / minor);
  for (let i = 0; i <= count; i += 1) {
    const rawVal = scaleMin + i * minor;
    const val = Math.round(rawVal * 1000) / 1000;
    const pos = (val - scaleMin) * pxPerUnit;
    const remMajor = Math.abs(val % major);
    const isMajor = remMajor < 0.001 || Math.abs(remMajor - major) < 0.001;
    const remMid = Math.abs(val % mid);
    const isMid = !isMajor && (remMid < 0.001 || Math.abs(remMid - mid) < 0.001);

    let tickLabel: string | undefined;
    if (isMajor) {
      const formatted = Number.isInteger(val) ? String(val) : val.toFixed(1);
      tickLabel = signed && val > 0 ? `+${formatted}` : formatted;
    }

    ticks.push({
      val,
      pos,
      tier: isMajor ? "major" : isMid ? "mid" : "minor",
      label: tickLabel,
    });
  }

  return { scaleMin, scaleMax, pxPerUnit, normalizedPercent, ticks };
}

function measureAnchor(el: HTMLElement): VernierAnchor {
  const rect = el.getBoundingClientRect();
  const fitsTop = rect.top - VERNIER_GAP - VERNIER_HEIGHT >= 8;
  const centerX = rect.left + rect.width / 2;
  const halfW = VERNIER_WIDTH / 2;
  const clampedLeft = Math.max(halfW + 8, Math.min(window.innerWidth - halfW - 8, centerX));
  return {
    top: fitsTop ? rect.top - VERNIER_GAP : rect.bottom + VERNIER_GAP,
    left: clampedLeft,
    side: fitsTop ? "top" : "bottom",
  };
}

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min = 0,
  max = 1,
  defaultValue,
  collar = "none",
  variant = "mini",
  formatValue,
  onChange,
  onPreview,
  title,
  tutorialActive = false,
  tutorialArrow = false,
}) => {
  const dragRef = useRef<{ y: number; startVal: number } | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);

  const [vernierMounted, setVernierMounted] = useState(false);
  const [vernierVisible, setVernierVisible] = useState(false);
  const [anchor, setAnchor] = useState<VernierAnchor | null>(null);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = max === min ? 0 : (clamped - min) / (max - min);
  const angle = -135 + norm * 270;

  const scale = useMemo(() => computeVernierScale(min, max), [min, max]);
  const displayValue = scale.normalizedPercent ? norm * 100 : clamped;
  const stripOffsetX = -(displayValue - scale.scaleMin) * scale.pxPerUnit;

  const fmt = (v: number) =>
    formatValue ? formatValue(v) : `${Math.round(((v - min) / (max - min || 1)) * 100)}`;

  const clearTimers = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  };

  useEffect(() => clearTimers, []);

  const showVernier = (el: HTMLElement) => {
    clearTimers();
    setAnchor(measureAnchor(el));
    setVernierMounted(true);
    window.requestAnimationFrame(() => {
      setVernierVisible(true);
    });
  };

  const scheduleHideVernier = (delayMs: number) => {
    clearTimers();
    hideTimerRef.current = window.setTimeout(() => {
      setVernierVisible(false);
      unmountTimerRef.current = window.setTimeout(() => {
        setVernierMounted(false);
      }, 190);
    }, delayMs);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { y: e.clientY, startVal: clamped };
    showVernier(e.currentTarget);
    onPreview?.(fmt(clamped));
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.y - e.clientY;
    const sens = e.shiftKey ? 420 : 135;
    const next = Math.max(min, Math.min(max, dragRef.current.startVal + (dy / sens) * (max - min)));
    onChange(next);
    onPreview?.(fmt(next));
  };

  const onPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    onPreview?.(null);
    scheduleHideVernier(240);
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = (max - min) * (e.shiftKey ? 0.01 : 0.035);
    const next = Math.max(min, Math.min(max, clamped + (e.deltaY < 0 ? step : -step)));
    showVernier(e.currentTarget);
    onChange(next);
    onPreview?.(fmt(next));
    scheduleHideVernier(460);
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (defaultValue !== undefined) {
      showVernier(e.currentTarget);
      onChange(defaultValue);
      onPreview?.(fmt(defaultValue));
      scheduleHideVernier(480);
    }
  };

  const tooltip =
    title ?? `${label ?? "Knob"}: ${fmt(clamped)} (arrastra arriba/abajo · Shift fino · doble clic reset)`;
  const tutorialAttr = {
    ...(tutorialActive ? ({ "data-tutorial-active": "true" } as const) : {}),
    ...(tutorialArrow ? ({ "data-tutorial-arrow": "true" } as const) : {}),
  };

  const pointerHandlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    onWheel,
    onDoubleClick,
  };

  const vernierPortal =
    vernierMounted && anchor && typeof document !== "undefined"
      ? createPortal(
          <div
            className={`t8k-vernier ${anchor.side === "bottom" ? "is-bottom" : "is-top"} ${
              vernierVisible ? "is-show" : ""
            }`}
            style={{ top: anchor.top, left: anchor.left }}
            aria-hidden="true"
          >
            <div className="t8k-vernier-readout">{fmt(clamped)}</div>
            <div className="t8k-vernier-track">
              <div
                className="t8k-vernier-strip"
                style={{ transform: `translate3d(${stripOffsetX}px, 0, 0)` }}
              >
                {scale.ticks.map((tick) => (
                  <React.Fragment key={tick.val}>
                    <span
                      className={`t8k-vernier-tick is-${tick.tier}`}
                      style={{ left: tick.pos }}
                    />
                    {tick.label !== undefined && (
                      <span className="t8k-vernier-num" style={{ left: tick.pos }}>
                        {tick.label}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
              <span className="t8k-vernier-needle" />
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === "decay-dial") {
    return (
      <div className="t8k-wrap t8k-wrap--decay">
        <div
          className="t8k-decay-dial"
          style={{ touchAction: "none" }}
          {...pointerHandlers}
          {...tutorialAttr}
          title={tooltip}
        >
          <div className="t8k-barrel t8k-barrel--decay" />
          <div className="t8k-topcap t8k-topcap--decay">
            <div className="t8k-cap-rotor" style={{ transform: `rotateZ(${angle}deg)` }}>
              <span className="t8k-decay-indicator">
                <i />
              </span>
            </div>
            <span className="t8k-decay-text">{label ?? "DECAY"}</span>
          </div>
        </div>
        {vernierPortal}
      </div>
    );
  }

  if (variant === "encoder") {
    return (
      <div className="t8k-wrap t8k-wrap--encoder">
        <div
          className="t8k-encoder-3d"
          style={{ touchAction: "none" }}
          {...pointerHandlers}
          {...tutorialAttr}
          title={tooltip}
        >
          <div className="t8k-barrel t8k-barrel--encoder" />
          <div className="t8k-topcap t8k-topcap--encoder">
            <div className="t8k-cap-rotor" style={{ transform: `rotateZ(${angle}deg)` }}>
              <span className="t8k-encoder-dimple" />
            </div>
          </div>
        </div>
        {label && <span className="t8k-label t8k-label--wide">{label}</span>}
        {vernierPortal}
      </div>
    );
  }

  const isHalo = variant === "halo";

  return (
    <div className={`t8k-wrap ${isHalo ? "t8k-wrap--halo" : "t8k-wrap--mini"}`}>
      <div
        className={`t8k-pot3d ${isHalo ? "t8k-pot3d--halo" : "t8k-pot3d--mini"}`}
        style={{ touchAction: "none" }}
        {...pointerHandlers}
        {...tutorialAttr}
        title={tooltip}
      >
        <div
          className={`t8k-collar ${isHalo ? "t8k-collar--halo" : "t8k-collar--mini"}`}
          style={
            isHalo && collar !== "none"
              ? {
                  borderColor: COLLAR_HEX[collar],
                  boxShadow: `0 0 8px ${COLLAR_HEX[collar]}55, inset 0 1px 2px rgba(255,255,255,0.28)`,
                }
              : undefined
          }
        />
        <div className={`t8k-barrel ${isHalo ? "t8k-barrel--halo" : "t8k-barrel--mini"}`} />
        <div className={`t8k-topcap ${isHalo ? "t8k-topcap--halo" : "t8k-topcap--mini"}`}>
          <div className="t8k-cap-rotor" style={{ transform: `rotateZ(${angle}deg)` }}>
            <span className="t8k-pointer" />
          </div>
        </div>
      </div>

      <div className="t8k-dots" aria-hidden="true">
        <span />
        <span />
      </div>
      {label && <span className="t8k-label">{label}</span>}
      {vernierPortal}
    </div>
  );
};
