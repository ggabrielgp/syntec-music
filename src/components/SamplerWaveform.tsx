import React, { useRef } from "react";

interface SamplerWaveformProps {
  peaks: number[];
  startNorm: number;
  endNorm: number;
  phase: number;
  playing: boolean;
  reverse: boolean;
  loaded: boolean;
  onChangeStart: (value: number) => void;
  onChangeEnd: (value: number) => void;
}

const MIN_WINDOW = 0.02;
const BAR_COUNT = 64;
const MAX_START = 0.95;
const MIN_END = 0.05;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export const SamplerWaveform: React.FC<SamplerWaveformProps> = ({
  peaks,
  startNorm,
  endNorm,
  phase,
  playing,
  reverse,
  loaded,
  onChangeStart,
  onChangeEnd,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; handle: "start" | "end" } | null>(null);

  const safeStart = clamp(startNorm, 0, MAX_START);
  const safeEnd = clamp(endNorm, Math.max(MIN_END, safeStart + MIN_WINDOW), 1);

  const normalizedPeaks =
    peaks.length === BAR_COUNT
      ? peaks
      : peaks.length > 0
        ? Array.from({ length: BAR_COUNT }, (_, i) => {
            const idx = Math.min(peaks.length - 1, Math.floor((i / BAR_COUNT) * peaks.length));
            return clamp(peaks[idx] ?? 0, 0, 1);
          })
        : [];

  const showWaveform = loaded && normalizedPeaks.length > 0;
  const startPct = safeStart * 100;
  const endPct = safeEnd * 100;

  const clampedPhase = clamp(phase, 0, 1);
  const windowPos = reverse ? safeEnd - clampedPhase * (safeEnd - safeStart) : safeStart + clampedPhase * (safeEnd - safeStart);
  const playheadPct = clamp(windowPos, safeStart, safeEnd) * 100;

  const updateFromClientX = (clientX: number, handle: "start" | "end") => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const norm = clamp((clientX - rect.left) / rect.width, 0, 1);
    if (handle === "start") {
      const maxAllowed = Math.min(MAX_START, safeEnd - MIN_WINDOW);
      onChangeStart(clamp(norm, 0, maxAllowed));
    } else {
      const minAllowed = Math.max(MIN_END, safeStart + MIN_WINDOW);
      onChangeEnd(clamp(norm, minAllowed, 1));
    }
  };

  const handlePointerDown =
    (handle: "start" | "end") => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic pointer events.
      }
      dragRef.current = { pointerId: e.pointerId, handle };
      updateFromClientX(e.clientX, handle);
    };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromClientX(e.clientX, drag.handle);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture?.(drag.pointerId)) {
        e.currentTarget.releasePointerCapture(drag.pointerId);
      }
    } catch {
      // Ignore capture errors on synthetic pointer events.
    }
    dragRef.current = null;
  };

  return (
    <div
      ref={containerRef}
      className={`dj-sampler-waveform ${showWaveform ? "has-audio" : "is-empty"} ${
        reverse ? "is-reverse" : ""
      }`}
      aria-label="Sample waveform and trim region"
    >
      {/* Dimmed regions outside the active [startNorm, endNorm] playback window */}
      <div
        className="dj-wf-dim is-left"
        style={{ width: `${startPct}%` }}
        aria-hidden="true"
      />
      <div
        className="dj-wf-dim is-right"
        style={{ width: `${Math.max(0, 100 - endPct)}%` }}
        aria-hidden="true"
      />

      {/* Glowing active window highlight */}
      <div
        className="dj-wf-active-window"
        style={{
          left: `${startPct}%`,
          width: `${Math.max(0, endPct - startPct)}%`,
        }}
        aria-hidden="true"
      />

      {showWaveform ? (
        <svg
          className="dj-wf-svg"
          viewBox="0 0 640 92"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line
            x1="0"
            y1="46"
            x2="640"
            y2="46"
            className="dj-wf-centerline"
          />
          {normalizedPeaks.map((peak, i) => {
            const normX = (i + 0.5) / BAR_COUNT;
            const inWindow = normX >= safeStart && normX <= safeEnd;
            const halfH = Math.max(2, peak * 38);
            const x = i * 10 + 1.5;
            const y = 46 - halfH;
            return (
              <rect
                key={i}
                x={x}
                y={y}
                width={7}
                height={halfH * 2}
                rx={2}
                className={`dj-wf-bar ${inWindow ? "is-in-window" : "is-outside"}`}
              />
            );
          })}
        </svg>
      ) : (
        <div className="dj-wf-empty-prompt">
          Tap MIC REC, RESAMPLE 1B/2B, or LOAD to capture audio
        </div>
      )}

      {/* Live playhead cursor */}
      {playing && showWaveform && (
        <div
          className="dj-wf-playhead"
          style={{ left: `${playheadPct}%` }}
          aria-hidden="true"
        />
      )}

      {/* Chunky 44px-wide touch trim handles (touch-action: none ONLY on handles) */}
      <button
        type="button"
        className="dj-wf-handle is-start"
        style={{ left: `${startPct}%` }}
        aria-label={`Trim start (${Math.round(safeStart * 100)}%)`}
        aria-valuemin={0}
        aria-valuemax={Math.round(MAX_START * 100)}
        aria-valuenow={Math.round(safeStart * 100)}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown("start")}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            onChangeStart(clamp(safeStart - 0.02, 0, Math.min(MAX_START, safeEnd - MIN_WINDOW)));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            onChangeStart(clamp(safeStart + 0.02, 0, Math.min(MAX_START, safeEnd - MIN_WINDOW)));
          }
        }}
      >
        <span className="dj-wf-handle-line" aria-hidden="true" />
        <span className="dj-wf-handle-tag" aria-hidden="true">
          S
        </span>
      </button>

      <button
        type="button"
        className="dj-wf-handle is-end"
        style={{ left: `${endPct}%` }}
        aria-label={`Trim end (${Math.round(safeEnd * 100)}%)`}
        aria-valuemin={Math.round(MIN_END * 100)}
        aria-valuemax={100}
        aria-valuenow={Math.round(safeEnd * 100)}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown("end")}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            onChangeEnd(clamp(safeEnd - 0.02, Math.max(MIN_END, safeStart + MIN_WINDOW), 1));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            onChangeEnd(clamp(safeEnd + 0.02, Math.max(MIN_END, safeStart + MIN_WINDOW), 1));
          }
        }}
      >
        <span className="dj-wf-handle-line" aria-hidden="true" />
        <span className="dj-wf-handle-tag" aria-hidden="true">
          E
        </span>
      </button>

      {/* Corner readouts */}
      <div className="dj-wf-meta" aria-hidden="true">
        <span>START {Math.round(safeStart * 100)}%</span>
        {reverse && <span className="dj-wf-rev-pill">REV</span>}
        <span>END {Math.round(safeEnd * 100)}%</span>
      </div>
    </div>
  );
};
