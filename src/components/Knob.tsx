import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type KnobCollar = "red" | "orange" | "yellow" | "white" | "none";
export type KnobVariant = "halo" | "mini" | "encoder" | "decay-dial";

export interface KnobTutorialGoal {
  target: number;
  rangeMin?: number;
  rangeMax?: number;
}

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
  tutorialGoal?: KnobTutorialGoal | null;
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

const VERNIER_WIDTH = 224;
const VERNIER_HEIGHT = 56;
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
    pxPerUnit = 24;
  } else if (displaySpan <= 30) {
    minor = 1;
    mid = 2;
    major = 5;
    pxPerUnit = 12;
  } else if (displaySpan <= 110) {
    minor = 1;
    mid = 5;
    major = 10;
    pxPerUnit = 4.2;
  } else {
    minor = 2;
    mid = 10;
    major = 20;
    pxPerUnit = 3.2;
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
  const effectiveW = Math.min(VERNIER_WIDTH, Math.max(120, window.innerWidth - 16));
  const halfW = effectiveW / 2;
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
  tutorialGoal = null,
}) => {
  const dragRef = useRef<{
    x: number;
    y: number;
    startVal: number;
    source: "knob" | "vernier";
  } | null>(null);
  const vernierHoverRef = useRef(false);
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

  const toStripPos = (raw: number) => {
    const c = Math.max(min, Math.min(max, raw));
    const n = max === min ? 0 : (c - min) / (max - min);
    const val = scale.normalizedPercent ? n * 100 : c;
    return (val - scale.scaleMin) * scale.pxPerUnit;
  };

  const goalMetrics = useMemo(() => {
    if (!tutorialGoal) return null;
    const hasRange =
      tutorialGoal.rangeMin !== undefined || tutorialGoal.rangeMax !== undefined;
    const tol = scale.normalizedPercent ? 0.04 : 0.5;
    const inRange = hasRange
      ? (tutorialGoal.rangeMin === undefined || clamped >= tutorialGoal.rangeMin - 1e-6) &&
        (tutorialGoal.rangeMax === undefined || clamped <= tutorialGoal.rangeMax + 1e-6)
      : Math.abs(clamped - tutorialGoal.target) <= tol;

    const dir: "left" | "right" | "hit" = inRange
      ? "hit"
      : tutorialGoal.rangeMin !== undefined && clamped < tutorialGoal.rangeMin
        ? "right"
        : tutorialGoal.rangeMax !== undefined && clamped > tutorialGoal.rangeMax
          ? "left"
          : clamped < tutorialGoal.target
            ? "right"
            : "left";

    const targetPos = toStripPos(tutorialGoal.target);
    const zoneLeft =
      tutorialGoal.rangeMin !== undefined ? toStripPos(tutorialGoal.rangeMin) : null;
    const zoneRight =
      tutorialGoal.rangeMax !== undefined ? toStripPos(tutorialGoal.rangeMax) : null;

    return {
      inRange,
      dir,
      targetPos,
      targetLabel: fmt(tutorialGoal.target),
      zoneLeft,
      zoneWidth:
        zoneLeft !== null && zoneRight !== null ? Math.max(4, zoneRight - zoneLeft) : null,
    };
  }, [clamped, max, min, scale, tutorialGoal]);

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
    dragRef.current = { x: e.clientX, y: e.clientY, startVal: clamped, source: "knob" };
    showVernier(e.currentTarget);
    onPreview?.(fmt(clamped));
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.source !== "knob") return;
    const dx = e.clientX - dragRef.current.x;
    const dy = dragRef.current.y - e.clientY;
    // Slide right (+dx) or up (+dy) increases value; finer travel prevents overshooting.
    const deltaPx = dx + dy;
    const sens = e.shiftKey ? 560 : 240;
    const next = Math.max(min, Math.min(max, dragRef.current.startVal + (deltaPx / sens) * (max - min)));
    onChange(next);
    onPreview?.(fmt(next));
  };

  const onPointerUp = () => {
    if (!dragRef.current || dragRef.current.source !== "knob") return;
    dragRef.current = null;
    onPreview?.(null);
    if (!vernierHoverRef.current) {
      scheduleHideVernier(850);
    }
  };

  const onVernierPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    clearTimers();
    dragRef.current = { x: e.clientX, y: e.clientY, startVal: clamped, source: "vernier" };
    onPreview?.(fmt(clamped));
  };

  const onVernierPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.source !== "vernier") return;
    const dx = e.clientX - dragRef.current.x;
    const sens = e.shiftKey ? 640 : 280;
    const next = Math.max(min, Math.min(max, dragRef.current.startVal + (dx / sens) * (max - min)));
    onChange(next);
    onPreview?.(fmt(next));
  };

  const onVernierPointerUp = () => {
    if (!dragRef.current || dragRef.current.source !== "vernier") return;
    dragRef.current = null;
    onPreview?.(null);
    if (!vernierHoverRef.current) {
      scheduleHideVernier(420);
    }
  };

  const onVernierPointerEnter = () => {
    vernierHoverRef.current = true;
    clearTimers();
    setVernierVisible(true);
  };

  const onVernierPointerLeave = () => {
    vernierHoverRef.current = false;
    if (!dragRef.current) {
      scheduleHideVernier(360);
    }
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = (max - min) * (e.shiftKey ? 0.005 : 0.02);
    const next = Math.max(min, Math.min(max, clamped + (e.deltaY < 0 ? step : -step)));
    if (e.currentTarget.classList.contains("t8k-vernier")) {
      clearTimers();
    } else {
      showVernier(e.currentTarget);
    }
    onChange(next);
    onPreview?.(fmt(next));
    if (!vernierHoverRef.current) {
      scheduleHideVernier(650);
    }
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (defaultValue !== undefined) {
      showVernier(e.currentTarget);
      onChange(defaultValue);
      onPreview?.(fmt(defaultValue));
      scheduleHideVernier(650);
    }
  };

  const tooltip =
    title ??
    `${label ?? "Knob"}: ${fmt(clamped)} (desliza izq/der o arriba/abajo · Shift fino · doble clic reset)`;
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
            } ${goalMetrics ? (goalMetrics.inRange ? "is-goal-hit" : "has-goal") : ""}`}
            style={{ top: anchor.top, left: anchor.left, touchAction: "none" }}
            onPointerDown={onVernierPointerDown}
            onPointerMove={onVernierPointerMove}
            onPointerUp={onVernierPointerUp}
            onPointerCancel={onVernierPointerUp}
            onPointerEnter={onVernierPointerEnter}
            onPointerLeave={onVernierPointerLeave}
            onWheel={onWheel}
            title="Desliza izquierda (−) / derecha (+) para ajustar con precisión"
          >
            <div className="t8k-vernier-head">
              <span
                className={`t8k-vernier-sign ${
                  goalMetrics?.dir === "left" ? "is-cue-down" : ""
                }`}
              >
                {goalMetrics?.dir === "left" ? "◀ −" : "−"}
              </span>
              <span className="t8k-vernier-readout">
                {fmt(clamped)}
                {goalMetrics && (
                  <span
                    className={`t8k-vernier-target-chip ${
                      goalMetrics.inRange ? "is-hit" : ""
                    }`}
                  >
                    {goalMetrics.inRange ? " ✓" : ` → ${goalMetrics.targetLabel}`}
                  </span>
                )}
              </span>
              <span
                className={`t8k-vernier-sign ${
                  goalMetrics?.dir === "right" ? "is-cue-up" : ""
                }`}
              >
                {goalMetrics?.dir === "right" ? "+ ▶" : "+"}
              </span>
            </div>
            <div className="t8k-vernier-track">
              <div
                className="t8k-vernier-strip"
                style={{ transform: `translate3d(${stripOffsetX}px, 0, 0)` }}
              >
                {goalMetrics &&
                  goalMetrics.zoneLeft !== null &&
                  goalMetrics.zoneWidth !== null && (
                    <span
                      className={`t8k-vernier-goal-zone ${
                        goalMetrics.inRange ? "is-hit" : ""
                      }`}
                      style={{
                        left: goalMetrics.zoneLeft,
                        width: goalMetrics.zoneWidth,
                      }}
                    />
                  )}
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
                {goalMetrics && (
                  <span
                    className={`t8k-vernier-goal-dot ${
                      goalMetrics.inRange ? "is-hit" : ""
                    }`}
                    style={{ left: goalMetrics.targetPos }}
                  />
                )}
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
