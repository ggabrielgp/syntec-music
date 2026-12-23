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
  orange: "#f07216",
  yellow: "#ebd026",
  white: "#eceff4",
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

  // Circular raised DECAY pad/dial (under BASS DRUM and SNARE DRUM)
  if (variant === "decay-dial") {
    return (
      <div className="t8k-wrap t8k-wrap--decay">
        <div
          className="t8k-decay-dial"
          style={{ touchAction: "none" }}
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

  // Big protruding 3D TEMPO / VALUE cylinder encoder
  if (variant === "encoder") {
    return (
      <div className="t8k-wrap t8k-wrap--encoder">
        <div
          className="t8k-encoder-3d"
          style={{ touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onDoubleClick={onDoubleClick}
          title={tooltip}
        >
          <div className="t8k-encoder-shadow" />
          <div className="t8k-encoder-barrel" />
          <div className="t8k-encoder-top" style={{ transform: `rotate(${angle}deg)` }}>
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
        className={`t8k-pot3d ${isHalo ? "t8k-pot3d--halo" : "t8k-pot3d--mini"}`}
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onDoubleClick={onDoubleClick}
        title={tooltip}
      >
        {/* Base collar / colored halo ring flush on the faceplate */}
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

        {/* Cast shadow onto the faceplate */}
        <div className="t8k-cast-shadow" />

        {/* Protruding 3D fluted cylindrical shaft */}
        <div className={`t8k-barrel ${isHalo ? "t8k-barrel--halo" : "t8k-barrel--mini"}`} />

        {/* Circular chamfered top cap with rotating pointer */}
        <div
          className={`t8k-topcap ${isHalo ? "t8k-topcap--halo" : "t8k-topcap--mini"}`}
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
