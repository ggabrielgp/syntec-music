import React, { useRef } from "react";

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
}

const COLLAR_HEX: Record<KnobCollar, string> = {
  red: "#d92222",
  orange: "#e86f18",
  yellow: "#e5c122",
  white: "#e6e9ee",
  none: "transparent",
};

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
}) => {
  const dragRef = useRef<{ y: number; startVal: number } | null>(null);
  const clamped = Math.max(min, Math.min(max, value));
  const norm = max === min ? 0 : (clamped - min) / (max - min);
  const angle = -135 + norm * 270;

  const fmt = (v: number) =>
    formatValue ? formatValue(v) : `${Math.round(((v - min) / (max - min || 1)) * 100)}`;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { y: e.clientY, startVal: clamped };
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
    dragRef.current = null;
    onPreview?.(null);
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = (max - min) * (e.shiftKey ? 0.01 : 0.035);
    const next = Math.max(min, Math.min(max, clamped + (e.deltaY < 0 ? step : -step)));
    onChange(next);
    onPreview?.(fmt(next));
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (defaultValue !== undefined) {
      onChange(defaultValue);
      onPreview?.(fmt(defaultValue));
    }
  };

  const tooltip =
    title ?? `${label ?? "Knob"}: ${fmt(clamped)} (arrastra arriba/abajo · Shift fino · doble clic reset)`;

  if (variant === "decay-dial") {
    return (
      <div className="t8k-wrap t8k-wrap--decay">
        <div
          className="t8k-decay-dial"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onDoubleClick={onDoubleClick}
          title={tooltip}
        >
          <span
            className="t8k-decay-indicator"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            <i />
          </span>
          <span className="t8k-decay-text">{label ?? "DECAY"}</span>
        </div>
      </div>
    );
  }

  if (variant === "encoder") {
    return (
      <div className="t8k-wrap t8k-wrap--encoder">
        <div
          className="t8k-encoder"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onDoubleClick={onDoubleClick}
          title={tooltip}
        >
          <div className="t8k-encoder-cap" style={{ transform: `rotate(${angle}deg)` }}>
            <span className="t8k-encoder-dimple" />
          </div>
        </div>
        {label && <span className="t8k-label t8k-label--wide">{label}</span>}
      </div>
    );
  }

  const isHalo = variant === "halo";

  return (
    <div className={`t8k-wrap ${isHalo ? "t8k-wrap--halo" : "t8k-wrap--mini"}`}>
      <div
        className={`t8k-pot ${isHalo ? "t8k-pot--halo" : "t8k-pot--mini"}`}
        style={
          isHalo && collar !== "none"
            ? {
                background: `radial-gradient(circle at 35% 28%, ${COLLAR_HEX[collar]} 0%, ${COLLAR_HEX[collar]} 62%, #111 100%)`,
                boxShadow: `0 4px 10px rgba(0,0,0,0.85), inset 0 1px 2px rgba(255,255,255,0.35), 0 0 0 1px rgba(0,0,0,0.7)`,
              }
            : undefined
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onDoubleClick={onDoubleClick}
        title={tooltip}
      >
        <div
          className={`t8k-cap ${isHalo ? "t8k-cap--halo" : "t8k-cap--mini"}`}
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <span className="t8k-pointer" />
        </div>
      </div>
      <div className="t8k-dots" aria-hidden="true">
        <span />
        <span />
      </div>
      {label && <span className="t8k-label">{label}</span>}
    </div>
  );
};
