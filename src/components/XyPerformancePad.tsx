import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { Lock, Unlock } from "lucide-react";
import { createMultiTouchTapProps } from "../livePerformance/multiTouch";
import { XyPadMode } from "../livePerformance/types";

export interface XyPerformancePadProps {
  mode: XyPadMode;
  onModeChange: (mode: XyPadMode) => void;
  hold: boolean;
  onHoldChange: (hold: boolean) => void;
  /** Horizontal normalized value in [-1, 1]. */
  x: number;
  /** Vertical normalized value in [0, 1]. */
  y: number;
  onChange: (x: number, y: number) => void;
  onRelease: () => void;
  disabled?: boolean;
}

interface TrailSample {
  nx: number;
  ny: number;
  id: number;
}

interface ModeMeta {
  id: XyPadMode;
  label: string;
  xLeft: string;
  xCenter: string;
  xRight: string;
  yAxis: string;
  neutralX: number;
  neutralY: number;
  formatReadout: (x: number, y: number) => string;
}

const MAX_TRAIL_SAMPLES = 14;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatFilterShort(filter: number): string {
  if (Math.abs(filter) < 0.02) return "CENTER";
  const pct = Math.round(Math.abs(filter) * 100);
  return filter < 0 ? `LPF ${pct}%` : `HPF ${pct}%`;
}

function formatXfadeShort(pos: number): string {
  const pct = Math.round(clamp(pos, 0, 1) * 100);
  if (pct <= 1) return "SCENE A";
  if (pct >= 99) return "SCENE B";
  return `B ${pct}%`;
}

const MODE_META: Record<XyPadMode, ModeMeta> = {
  filter_reso: {
    id: "filter_reso",
    label: "FLT+RESO",
    xLeft: "LPF",
    xCenter: "FILTER",
    xRight: "HPF",
    yAxis: "RESO",
    neutralX: 0,
    neutralY: 0.25,
    formatReadout: (x, y) => `${formatFilterShort(x)} · RESO ${Math.round(y * 100)}%`,
  },
  filter_xfade: {
    id: "filter_xfade",
    label: "FLT+XFADE",
    xLeft: "LPF",
    xCenter: "FILTER",
    xRight: "HPF",
    yAxis: "XFADE",
    neutralX: 0,
    neutralY: 0,
    formatReadout: (x, y) => `${formatFilterShort(x)} · ${formatXfadeShort(y)}`,
  },
  xfade_send: {
    id: "xfade_send",
    label: "XFADE+SEND",
    xLeft: "A",
    xCenter: "XFADE",
    xRight: "B",
    yAxis: "SEND",
    neutralX: -1,
    neutralY: 0.5,
    formatReadout: (x, y) => {
      const sendPct = Math.round((y * 2 - 1) * 100);
      const sign = sendPct > 0 ? "+" : "";
      return `${formatXfadeShort((x + 1) / 2)} · SEND ${sign}${sendPct}%`;
    },
  },
};

const MODE_LIST: readonly ModeMeta[] = [
  MODE_META.filter_reso,
  MODE_META.filter_xfade,
  MODE_META.xfade_send,
];

function accentColorForX(x: number): string {
  if (x < -0.04) return "#ff7a1c";
  if (x > 0.04) return "#38e8ff";
  return "#e2e8f0";
}

function accentGlowForX(x: number): string {
  if (x < -0.04) return "rgba(255, 122, 28, 0.55)";
  if (x > 0.04) return "rgba(56, 232, 255, 0.55)";
  return "rgba(226, 232, 240, 0.42)";
}

export function XyPerformancePad({
  mode,
  onModeChange,
  hold,
  onHoldChange,
  x,
  y,
  onChange,
  onRelease,
  disabled = false,
}: XyPerformancePadProps) {
  const glowId = useId();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const trailSeqRef = useRef(0);
  const fadeTimerRef = useRef<number | null>(null);
  const holdRef = useRef(hold);
  holdRef.current = hold;
  const onReleaseRef = useRef(onRelease);
  onReleaseRef.current = onRelease;

  const [isDragging, setIsDragging] = useState(false);
  const [isFocusVisible, setIsFocusVisible] = useState(false);
  const [trail, setTrail] = useState<TrailSample[]>([]);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const meta = MODE_META[mode];
  const clampedX = clamp(x, -1, 1);
  const clampedY = clamp(y, 0, 1);
  const nx = (clampedX + 1) / 2;
  const ny = 1 - clampedY;
  const accent = accentColorForX(clampedX);
  const accentGlow = accentGlowForX(clampedX);

  const pushTrailSample = useCallback(
    (sampleNx: number, sampleNy: number) => {
      if (prefersReducedMotion) return;
      trailSeqRef.current += 1;
      const id = trailSeqRef.current;
      setTrail((prev) => {
        const next = [...prev, { nx: sampleNx, ny: sampleNy, id }];
        return next.length > MAX_TRAIL_SAMPLES
          ? next.slice(next.length - MAX_TRAIL_SAMPLES)
          : next;
      });
    },
    [prefersReducedMotion]
  );

  const clearFadeTimer = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const scheduleTrailFade = useCallback(() => {
    clearFadeTimer();
    fadeTimerRef.current = window.setTimeout(() => {
      setTrail([]);
      fadeTimerRef.current = null;
    }, 240);
  }, [clearFadeTimer]);

  const emitFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = surfaceRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nextNx = clamp((clientX - rect.left) / rect.width, 0, 1);
      const nextNy = clamp((clientY - rect.top) / rect.height, 0, 1);
      const nextX = nextNx * 2 - 1;
      const nextY = 1 - nextNy;

      pushTrailSample(nextNx, nextNy);
      onChange(nextX, nextY);
    },
    [onChange, pushTrailSample]
  );

  const finishDrag = useCallback(
    (pointerId?: number) => {
      const activeId = activePointerIdRef.current;
      if (activeId === null) return;
      if (pointerId !== undefined && pointerId !== activeId) return;

      const el = surfaceRef.current;
      if (el && typeof el.releasePointerCapture === "function") {
        try {
          if (el.hasPointerCapture(activeId)) {
            el.releasePointerCapture(activeId);
          }
        } catch {
          // Ignore if capture was already released by the browser.
        }
      }

      activePointerIdRef.current = null;
      setIsDragging(false);
      scheduleTrailFade();

      if (!holdRef.current) {
        onReleaseRef.current();
      }
    },
    [scheduleTrailFade]
  );

  useEffect(() => {
    const onWindowBlur = () => finishDrag();
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("blur", onWindowBlur);
      clearFadeTimer();
    };
  }, [clearFadeTimer, finishDrag]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    clearFadeTimer();
    setTrail([]);

    activePointerIdRef.current = e.pointerId;
    setIsDragging(true);

    const el = e.currentTarget;
    if (typeof el.setPointerCapture === "function") {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on unsupported synthetic events.
      }
    }

    emitFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (activePointerIdRef.current !== e.pointerId) return;
    emitFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    finishDrag(e.pointerId);
  };

  const handleDoubleClick = () => {
    if (disabled) return;
    clearFadeTimer();
    setTrail([]);
    onChange(meta.neutralX, meta.neutralY);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const step = e.shiftKey ? 0.15 : 0.05;
    switch (e.key) {
      case "ArrowLeft":
        e.preventDefault();
        onChange(clamp(clampedX - step, -1, 1), clampedY);
        break;
      case "ArrowRight":
        e.preventDefault();
        onChange(clamp(clampedX + step, -1, 1), clampedY);
        break;
      case "ArrowUp":
        e.preventDefault();
        onChange(clampedX, clamp(clampedY + step, 0, 1));
        break;
      case "ArrowDown":
        e.preventDefault();
        onChange(clampedX, clamp(clampedY - step, 0, 1));
        break;
      case "Home":
        e.preventDefault();
        onChange(meta.neutralX, meta.neutralY);
        break;
      default:
        break;
    }
  };

  const isOffCenter =
    Math.abs(clampedX - meta.neutralX) > 0.02 || Math.abs(clampedY - meta.neutralY) > 0.02;
  const readoutText = meta.formatReadout(clampedX, clampedY);

  return (
    <div
      className={`dj-xy-pad ${isDragging ? "is-dragging" : ""} ${hold ? "is-hold" : ""} ${disabled ? "is-disabled" : ""}`}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "100%",
        minWidth: 0,
        opacity: disabled ? 0.52 : 1,
      }}
    >
      {/* Mode switcher & HOLD lock */}
      <div
        className="dj-xy-toolbar"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 6,
        }}
      >
        <div
          role="radiogroup"
          aria-label="XY pad axis mode"
          style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }}
        >
          {MODE_LIST.map((item) => {
            const active = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                {...createMultiTouchTapProps(() => onModeChange(item.id), { disabled })}
                className={`dj-xy-mode-btn ${active ? "is-active" : ""}`}
                style={{
                  appearance: "none",
                  border: active
                    ? "1px solid rgba(56, 232, 255, 0.8)"
                    : "1px solid rgba(255, 255, 255, 0.14)",
                  background: active
                    ? "rgba(56, 232, 255, 0.18)"
                    : "rgba(255, 255, 255, 0.05)",
                  color: active ? "#bff6ff" : "#b6c2d2",
                  fontFamily: "var(--font-mono, monospace)",
                  fontSize: 9.5,
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  padding: "4px 8px",
                  borderRadius: 6,
                  cursor: disabled ? "not-allowed" : "pointer",
                  boxShadow: active ? "0 0 10px rgba(56, 232, 255, 0.22)" : "none",
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-pressed={hold}
          disabled={disabled}
          {...createMultiTouchTapProps(() => onHoldChange(!hold), { disabled })}
          className={`dj-xy-hold-btn ${hold ? "is-active" : ""}`}
          title={
            hold
              ? "Hold enabled: puck stays locked when released"
              : "Hold disabled: puck springs back to center on release"
          }
          style={{
            appearance: "none",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            border: hold
              ? "1px solid rgba(251, 191, 36, 0.85)"
              : "1px solid rgba(255, 255, 255, 0.16)",
            background: hold
              ? "rgba(251, 191, 36, 0.2)"
              : "rgba(255, 255, 255, 0.05)",
            color: hold ? "#fef08a" : "#cbd5e1",
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 9.5,
            fontWeight: 800,
            letterSpacing: "0.07em",
            padding: "4px 9px",
            borderRadius: 999,
            cursor: disabled ? "not-allowed" : "pointer",
            boxShadow: hold ? "0 0 12px rgba(251, 191, 36, 0.3)" : "none",
          }}
        >
          {hold ? <Lock size={10} /> : <Unlock size={10} />}
          HOLD
        </button>
      </div>

      {/* Interactive neon surface */}
      <div
        ref={surfaceRef}
        role="application"
        aria-roledescription="2D XY pad"
        aria-label={`${meta.label} XY performance pad, ${readoutText}. Drag or use arrow keys. Double-click or press Home to center.`}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        onFocus={(e) => {
          setIsFocusVisible(e.currentTarget.matches(":focus-visible"));
        }}
        onBlur={() => setIsFocusVisible(false)}
        className="dj-xy-surface"
        style={{
          position: "relative",
          width: "100%",
          minHeight: 220,
          flex: 1,
          borderRadius: 10,
          overflow: "hidden",
          touchAction: "none",
          userSelect: "none",
          cursor: disabled ? "not-allowed" : isDragging ? "grabbing" : "crosshair",
          border: isDragging
            ? `1px solid ${accent}`
            : hold
              ? "1px solid rgba(251, 191, 36, 0.45)"
              : "1px solid rgba(255, 255, 255, 0.14)",
          background:
            "radial-gradient(circle at 50% 50%, rgba(28, 34, 44, 0.92) 0%, rgba(10, 12, 16, 0.98) 78%)",
          boxShadow: isDragging
            ? `inset 0 0 28px rgba(0, 0, 0, 0.72), 0 0 18px ${accentGlow}`
            : "inset 0 2px 18px rgba(0, 0, 0, 0.78)",
          outline: isFocusVisible ? "2px solid #38e8ff" : "none",
          outlineOffset: 2,
          transition: prefersReducedMotion ? "none" : "border-color 120ms ease, box-shadow 120ms ease",
        }}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            display: "block",
            pointerEvents: "none",
          }}
        >
          <defs>
            <radialGradient id={glowId} cx={`${nx * 100}%`} cy={`${ny * 100}%`} r="44%">
              <stop offset="0%" stopColor={accent} stopOpacity={isDragging ? 0.32 : isOffCenter ? 0.18 : 0.08} />
              <stop offset="100%" stopColor={accent} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Dynamic illumination centered on puck */}
          <rect x="0" y="0" width="100" height="100" fill={`url(#${glowId})`} />

          {/* Minor 8x8 grid */}
          {[12.5, 25, 37.5, 62.5, 75, 87.5].map((pos) => (
            <g key={pos} stroke="rgba(255, 255, 255, 0.055)" strokeWidth="0.35">
              <line x1={pos} y1="0" x2={pos} y2="100" />
              <line x1="0" y1={pos} x2="100" y2={pos} />
            </g>
          ))}

          {/* Neutral center crosshairs (x = 0 prominent vertical LPF/HPF divider) */}
          <line
            x1="50"
            y1="0"
            x2="50"
            y2="100"
            stroke="rgba(255, 255, 255, 0.24)"
            strokeWidth="0.6"
            strokeDasharray="2 2"
          />
          <line
            x1="0"
            y1="50"
            x2="100"
            y2="50"
            stroke="rgba(255, 255, 255, 0.14)"
            strokeWidth="0.45"
          />

          {/* Live crosshair guide lines tracking the puck */}
          <line
            x1={nx * 100}
            y1="0"
            x2={nx * 100}
            y2="100"
            stroke={accent}
            strokeOpacity={isDragging ? 0.45 : 0.2}
            strokeWidth="0.45"
          />
          <line
            x1="0"
            y1={ny * 100}
            x2="100"
            y2={ny * 100}
            stroke={accent}
            strokeOpacity={isDragging ? 0.45 : 0.2}
            strokeWidth="0.45"
          />

          {/* Fading gesture trail */}
          {trail.length > 1 &&
            trail.slice(1).map((sample, idx) => {
              const prev = trail[idx];
              const ageRatio = (idx + 1) / trail.length;
              return (
                <line
                  key={sample.id}
                  x1={prev.nx * 100}
                  y1={prev.ny * 100}
                  x2={sample.nx * 100}
                  y2={sample.ny * 100}
                  stroke={accent}
                  strokeOpacity={ageRatio * 0.65}
                  strokeWidth={0.55 + ageRatio * 1.1}
                  strokeLinecap="round"
                />
              );
            })}
        </svg>

        {/* Top-left live numeric readout */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 9,
            left: 11,
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.08em",
            color: accent,
            textShadow: "0 1px 4px rgba(0, 0, 0, 0.9)",
            pointerEvents: "none",
          }}
        >
          {readoutText}
        </div>

        {/* Top-right state pill */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 8,
            right: 10,
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 9,
            fontWeight: 800,
            letterSpacing: "0.08em",
            color: hold ? "#fef08a" : isDragging ? "#f8fafc" : "rgba(203, 213, 225, 0.58)",
            pointerEvents: "none",
          }}
        >
          {hold ? "LOCKED" : isDragging ? "LIVE" : "SPRING"}
        </div>

        {/* Vertical Y axis label */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 14,
            top: "50%",
            transform: "translate(-50%, -50%) rotate(-90deg)",
            transformOrigin: "center center",
            whiteSpace: "nowrap",
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 9,
            fontWeight: 800,
            letterSpacing: "0.14em",
            color: "rgba(226, 232, 240, 0.56)",
            pointerEvents: "none",
          }}
        >
          {meta.yAxis} ↑
        </div>

        {/* Bottom X axis labels */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            bottom: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontFamily: "var(--font-mono, monospace)",
            fontSize: 9,
            fontWeight: 800,
            letterSpacing: "0.1em",
            color: "rgba(226, 232, 240, 0.58)",
            pointerEvents: "none",
          }}
        >
          <span style={{ color: clampedX < -0.04 ? "#ff9e57" : "rgba(255, 158, 87, 0.62)" }}>
            {meta.xLeft}
          </span>
          <span>← {meta.xCenter} →</span>
          <span style={{ color: clampedX > 0.04 ? "#8cf0ff" : "rgba(140, 240, 255, 0.62)" }}>
            {meta.xRight}
          </span>
        </div>

        {/* Active glowing puck */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: `${nx * 100}%`,
            top: `${ny * 100}%`,
            width: isDragging ? 30 : 24,
            height: isDragging ? 30 : 24,
            transform: "translate(-50%, -50%)",
            borderRadius: "50%",
            border: `2px solid ${accent}`,
            background: `radial-gradient(circle, #ffffff 0%, ${accent} 34%, rgba(10, 12, 16, 0.35) 74%)`,
            boxShadow: isDragging
              ? `0 0 22px ${accentGlow}, 0 0 8px ${accent}, inset 0 0 6px rgba(255, 255, 255, 0.65)`
              : `0 0 14px ${accentGlow}, inset 0 0 4px rgba(255, 255, 255, 0.45)`,
            pointerEvents: "none",
            transition: prefersReducedMotion || isDragging
              ? "none"
              : "left 140ms cubic-bezier(0.22, 1, 0.36, 1), top 140ms cubic-bezier(0.22, 1, 0.36, 1), width 100ms ease, height 100ms ease, box-shadow 120ms ease",
          }}
        />
      </div>
    </div>
  );
}
