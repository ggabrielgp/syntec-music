import React, { useEffect, useRef, useState } from "react";

export type DjFaderVariant = "default" | "crossfader" | "compact";
export type DjFaderAccent = "orange" | "cyan" | "emerald" | "amber";

export interface DjFaderProps {
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  formatValue?: (value: number) => string;
  bipolar?: boolean;
  detentValue?: number;
  variant?: DjFaderVariant;
  accent?: DjFaderAccent;
  disabled?: boolean;
  title?: string;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  internalVal: number;
  trackWidth: number;
  moved: boolean;
  intent: "pending" | "drag";
}

interface TapState {
  time: number;
  x: number;
  y: number;
}

const TOUCH_LOCK_SLOP_PX = 6;
const TOUCH_HORIZ_BIAS = 0.9;
const FINE_PULL_PX = 34;
const FINE_SCALE = 0.25;
const DETENT_RATIO = 0.014;
const DETENT_MAX_STEP_PX = 3;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_SLOP_PX = 12;
const FLASH_MS = 650;

const TICK_POSITIONS_DEFAULT = [0, 25, 50, 75, 100];
const TICK_POSITIONS_CROSSFADER = [0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function defaultFormat(value: number, min: number, max: number): string {
  const span = max - min;
  if (span > 0 && span <= 2.001) {
    return `${Math.round(value * 100)}%`;
  }
  return value.toFixed(2);
}

export const DjFader: React.FC<DjFaderProps> = ({
  value,
  min,
  max,
  defaultValue,
  onChange,
  ariaLabel,
  formatValue,
  bipolar = false,
  detentValue,
  variant = "default",
  accent = "orange",
  disabled = false,
  title,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const capRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const lastTapRef = useRef<TapState | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const isFineRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isFine, setIsFine] = useState(false);
  const [showFlash, setShowFlash] = useState(false);

  const range = Math.max(0.0001, max - min);
  const clamped = clamp(value, min, max);
  const norm = clamp((clamped - min) / range, 0, 1);
  const pct = norm * 100;

  const detentNorm =
    detentValue !== undefined ? clamp((detentValue - min) / range, 0, 1) : null;
  const atDetent =
    detentValue !== undefined && Math.abs(clamped - detentValue) < range * 0.004;

  const formatted = formatValue
    ? formatValue(clamped)
    : defaultFormat(clamped, min, max);

  const triggerFlash = () => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setShowFlash(true);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setShowFlash(false);
    }, FLASH_MS);
  };

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const resetToDefault = () => {
    const target = clamp(defaultValue, min, max);
    onChange(target);
    triggerFlash();
  };

  const endDrag = (e?: React.PointerEvent<HTMLDivElement>, recordTap = false) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e && e.pointerId !== drag.pointerId) return;

    if (e) {
      try {
        if (e.currentTarget.hasPointerCapture?.(drag.pointerId)) {
          e.currentTarget.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Ignore capture release errors on synthetic pointer events.
      }
      if (recordTap && !drag.moved) {
        lastTapRef.current = {
          time: performance.now(),
          x: e.clientX,
          y: e.clientY,
        };
      } else {
        lastTapRef.current = null;
      }
    } else if (!recordTap) {
      lastTapRef.current = null;
    }

    dragRef.current = null;
    isFineRef.current = false;
    setIsDragging(false);
    setIsFine(false);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const now = performance.now();
    const lastTap = lastTapRef.current;
    if (
      lastTap &&
      now - lastTap.time <= DOUBLE_TAP_MS &&
      Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < DOUBLE_TAP_SLOP_PX
    ) {
      e.preventDefault();
      e.stopPropagation();
      lastTapRef.current = null;
      resetToDefault();
      return;
    }

    const trackRect = trackRef.current?.getBoundingClientRect();
    const capWidth = capRef.current?.offsetWidth ?? 20;
    const trackWidth = Math.max(
      1,
      (trackRect?.width ?? e.currentTarget.getBoundingClientRect().width) - capWidth
    );

    const isTouch = e.pointerType === "touch";

    // On touch, defer pointer capture and preventDefault until horizontal intent is clear
    // so vertical swipes over any fader scroll the page naturally on iPad/mobile.
    if (!isTouch) {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic pointer events.
      }
    }

    // Relative incremental drag: never jump the value on initial tap.
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      internalVal: clamped,
      trackWidth,
      moved: false,
      intent: isTouch ? "pending" : "drag",
    };

    if (!isTouch) {
      const startFine = e.shiftKey;
      isFineRef.current = startFine;
      setIsDragging(true);
      setIsFine(startFine);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;

    if (drag.intent === "pending") {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      if (Math.hypot(dx, dy) < TOUCH_LOCK_SLOP_PX) {
        return;
      }
      if (absDx >= absDy * TOUCH_HORIZ_BIAS) {
        drag.intent = "drag";
        drag.lastX = e.clientX;
        drag.moved = true;
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore capture errors on synthetic pointer events.
        }
        const startFine = e.shiftKey;
        isFineRef.current = startFine;
        setIsDragging(true);
        setIsFine(startFine);
      } else {
        // Vertical intent: abandon drag cleanly so native page scroll continues uninterrupted.
        lastTapRef.current = null;
        dragRef.current = null;
        return;
      }
    }

    e.preventDefault();
    const stepDx = e.clientX - drag.lastX;
    drag.lastX = e.clientX;

    if (
      !drag.moved &&
      Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= DOUBLE_TAP_SLOP_PX
    ) {
      drag.moved = true;
    }

    const perpDist = Math.abs(e.clientY - drag.startY);
    const nextFine = perpDist >= FINE_PULL_PX || e.shiftKey;
    if (nextFine !== isFineRef.current) {
      isFineRef.current = nextFine;
      setIsFine(nextFine);
    }

    if (stepDx === 0) return;

    const scale = nextFine ? FINE_SCALE : 1.0;
    const nextInternal = clamp(
      drag.internalVal + (stepDx / drag.trackWidth) * range * scale,
      min,
      max
    );
    // Keep accumulated finger travel unsnapped so slow drags never stick on the detent.
    drag.internalVal = nextInternal;

    let emitted = nextInternal;
    if (
      detentValue !== undefined &&
      Math.abs(nextInternal - detentValue) < range * DETENT_RATIO &&
      Math.abs(stepDx) < DETENT_MAX_STEP_PX
    ) {
      emitted = detentValue;
    }

    onChange(emitted);
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    lastTapRef.current = null;
    resetToDefault();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;

    const step = range * 0.02 * (e.shiftKey ? FINE_SCALE : 1);
    let next: number | null = null;

    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = clamp(clamped + step, min, max);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = clamp(clamped - step, min, max);
        break;
      case "Home":
        next = min;
        break;
      case "End":
        next = max;
        break;
      case "0":
        next = clamp(defaultValue, min, max);
        break;
      default:
        return;
    }

    e.preventDefault();
    e.stopPropagation();
    onChange(next);
    triggerFlash();
  };

  const isCrossfader = variant === "crossfader";
  const showReadout = isDragging || showFlash;
  const fillLeftPct = bipolar || isCrossfader ? Math.min(50, pct) : 0;
  const fillWidthPct = bipolar || isCrossfader ? Math.abs(pct - 50) : pct;
  const ticks = isCrossfader ? TICK_POSITIONS_CROSSFADER : TICK_POSITIONS_DEFAULT;

  const readoutStyle: React.CSSProperties = {
    left: `clamp(38px, ${pct}%, calc(100% - 38px))`,
  };

  const classes = [
    "dj-fader-hit",
    `is-variant-${variant}`,
    `is-accent-${accent}`,
    bipolar ? "is-bipolar" : "",
    isDragging ? "is-dragging" : "",
    isFine ? "is-fine" : "",
    atDetent ? "is-at-detent" : "",
    disabled ? "is-disabled" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Number(clamped.toFixed(4))}
      aria-valuetext={formatted}
      aria-disabled={disabled || undefined}
      title={
        title ??
        `${ariaLabel}: ${formatted} (drag · pull down or Shift for FINE 4× · double-tap to reset)`
      }
      className={classes}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, true)}
      onPointerCancel={(e) => endDrag(e, false)}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
    >
      {showReadout && (
        <div
          className={`dj-fader-readout ${isFine ? "is-fine" : ""}`}
          style={readoutStyle}
          aria-hidden="true"
        >
          <span className="dj-fader-readout-val">{formatted}</span>
          {isFine && <span className="dj-fader-fine-badge">FINE 4×</span>}
        </div>
      )}

      <div className="dj-fader-track" ref={trackRef}>
        <div className="dj-fader-ticks" aria-hidden="true">
          {ticks.map((pos) => (
            <span
              key={pos}
              className={`dj-fader-tick ${pos === 50 ? "is-mid" : ""}`}
              style={{ left: `${pos}%` }}
            />
          ))}
          {detentNorm !== null && (
            <span
              className={`dj-fader-detent ${atDetent ? "is-hit" : ""}`}
              style={{ left: `${detentNorm * 100}%` }}
            />
          )}
        </div>

        <div className="dj-fader-rail">
          <div
            className={`dj-fader-fill ${
              isCrossfader
                ? pct < 50
                  ? "is-side-a"
                  : "is-side-b"
                : ""
            }`}
            style={{
              left: `${fillLeftPct}%`,
              width: `${fillWidthPct}%`,
            }}
          />
        </div>

        <div className="dj-fader-cap-travel">
          <div
            className="dj-fader-cap"
            ref={capRef}
            style={{ left: `${pct}%` }}
          >
            <span className="dj-fader-cap-grip" aria-hidden="true" />
            <span className="dj-fader-cap-line" aria-hidden="true" />
            <span className="dj-fader-cap-grip" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
};
