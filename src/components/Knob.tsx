import React, { useRef } from "react";

interface KnobProps {
  label: string;
  subLabel?: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  ringColor?: "green" | "orange" | "white" | "red";
  size?: "xs" | "sm" | "md" | "lg";
  formatValue?: (v: number) => string;
  onChange: (value: number) => void;
  onPreview?: (text: string | null) => void;
}

const RING_COLORS = {
  green: "#00e676",
  orange: "#ff7a1a",
  white: "#dce3ec",
  red: "#ff3d57",
};

const TICKS = [-135, -108, -81, -54, -27, 0, 27, 54, 81, 108, 135];

export const Knob: React.FC<KnobProps> = ({
  label,
  subLabel,
  value,
  min = 0,
  max = 1,
  defaultValue,
  ringColor = "white",
  size = "md",
  formatValue,
  onChange,
  onPreview,
}) => {
  const dragStartRef = useRef<{ y: number; val: number } | null>(null);
  const clamped = Math.max(min, Math.min(max, value));
  const norm = max === min ? 0 : (clamped - min) / (max - min);
  const angle = -135 + norm * 270;

  const px = size === "xs" ? 38 : size === "sm" ? 46 : size === "lg" ? 64 : 54;
  const cx = px / 2;
  const cy = px / 2;
  const tickR1 = px * 0.43;
  const tickR2 = px * 0.49;
  const color = RING_COLORS[ringColor];

  const fmt = (v: number) =>
    formatValue ? formatValue(v) : `${Math.round(((v - min) / (max - min || 1)) * 100)}`;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { y: e.clientY, val: clamped };
    onPreview?.(fmt(clamped));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dy = dragStartRef.current.y - e.clientY;
    const sensitivity = e.shiftKey ? 450 : 140;
    const delta = (dy / sensitivity) * (max - min);
    const next = Math.max(min, Math.min(max, dragStartRef.current.val + delta));
    onChange(next);
    onPreview?.(fmt(next));
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
    onPreview?.(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = (max - min) * (e.shiftKey ? 0.01 : 0.035);
    const next = Math.max(min, Math.min(max, clamped + (e.deltaY < 0 ? step : -step)));
    onChange(next);
    onPreview?.(fmt(next));
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (defaultValue !== undefined) {
      onChange(defaultValue);
      onPreview?.(fmt(defaultValue));
    }
  };

  return (
    <div className={`hw-knob hw-knob--${size}`}>
      <span className="hw-knob-label">{label}</span>
      <div
        className="hw-knob-well"
        style={{ width: px, height: px }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        title={`${label}: ${fmt(clamped)} (arrastra verticalmente · Shift = fino · doble clic = reset)`}
      >
        {/* Silkscreen radial tick marks printed on chassis */}
        <svg className="hw-knob-ticks" width={px} height={px} viewBox={`0 0 ${px} ${px}`}>
          {TICKS.map((deg, idx) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            const x1 = cx + tickR1 * Math.cos(rad);
            const y1 = cy + tickR1 * Math.sin(rad);
            const x2 = cx + tickR2 * Math.cos(rad);
            const y2 = cy + tickR2 * Math.sin(rad);
            const isMajor = idx === 0 || idx === 5 || idx === 10;
            const isLit = deg <= angle + 2;
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isLit ? color : isMajor ? "#6d7580" : "#3a4049"}
                strokeWidth={isMajor ? 1.5 : 1}
                strokeLinecap="round"
                opacity={isLit ? 0.95 : 0.65}
              />
            );
          })}
        </svg>

        {/* Physical molded Roland AIRA skirt & fluted black potentiometer cap */}
        <div
          className="hw-knob-skirt"
          style={{
            boxShadow: `0 4px 10px rgba(0,0,0,0.85), 0 0 0 1.5px ${color}66`,
          }}
        >
          <div
            className="hw-knob-body"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            <span
              className="hw-knob-notch"
              style={{
                background: color,
                boxShadow: `0 0 5px ${color}aa`,
              }}
            />
          </div>
        </div>
      </div>
      {subLabel && <span className="hw-knob-sublabel">{subLabel}</span>}
    </div>
  );
};
