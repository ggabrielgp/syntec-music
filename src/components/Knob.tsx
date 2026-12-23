import React, { useRef } from "react";

interface KnobProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  accentColor?: "green" | "amber" | "red" | "cyan";
  size?: "sm" | "md" | "lg";
  formatValue?: (v: number) => string;
  onChange: (value: number) => void;
  onPreview?: (text: string | null) => void;
}

const COLOR_MAP = {
  green: "#00e676",
  amber: "#ffab00",
  red: "#ff3d57",
  cyan: "#26c6da",
};

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min = 0,
  max = 1,
  defaultValue,
  accentColor = "green",
  size = "md",
  formatValue,
  onChange,
  onPreview,
}) => {
  const dragStartRef = useRef<{ y: number; val: number } | null>(null);
  const clamped = Math.max(min, Math.min(max, value));
  const norm = max === min ? 0 : (clamped - min) / (max - min);

  // -135 deg to +135 deg sweep
  const angle = -135 + norm * 270;
  const px = size === "sm" ? 40 : size === "lg" ? 56 : 46;
  const r = px * 0.4;
  const cx = px / 2;
  const cy = px / 2;
  const strokeColor = COLOR_MAP[accentColor];

  const polarToCartesian = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const describeArc = (startDeg: number, endDeg: number) => {
    const s = polarToCartesian(startDeg);
    const e = polarToCartesian(endDeg);
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${largeArc} 1 ${e.x} ${e.y}`;
  };

  const fmt = (v: number) =>
    formatValue ? formatValue(v) : `${Math.round(((v - min) / (max - min || 1)) * 100)}`;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { y: e.clientY, val: clamped };
    onPreview?.(fmt(clamped));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dy = dragStartRef.current.y - e.clientY;
    const sensitivity = e.shiftKey ? 450 : 150;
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
    const step = (max - min) * (e.shiftKey ? 0.01 : 0.03);
    const next = Math.max(min, Math.min(max, clamped + (e.deltaY < 0 ? step : -step)));
    onChange(next);
    onPreview?.(fmt(next));
  };

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
      onPreview?.(fmt(defaultValue));
    }
  };

  return (
    <div className={`t8-knob t8-knob--${size}`}>
      <div
        className="t8-knob-dial"
        style={{ width: px, height: px }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        title={`${label}: ${fmt(clamped)} (drag vertically, Shift for fine, double-click to reset)`}
      >
        <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`}>
          <path
            d={describeArc(-135, 135)}
            fill="none"
            stroke="#2a3038"
            strokeWidth={3}
            strokeLinecap="round"
          />
          {norm > 0.005 && (
            <path
              d={describeArc(-135, angle)}
              fill="none"
              stroke={strokeColor}
              strokeWidth={3}
              strokeLinecap="round"
            />
          )}
        </svg>
        <div
          className="t8-knob-cap"
          style={{
            transform: `rotate(${angle}deg)`,
          }}
        >
          <span className="t8-knob-pointer" style={{ background: strokeColor }} />
        </div>
      </div>
      <span className="t8-knob-label">{label}</span>
    </div>
  );
};
