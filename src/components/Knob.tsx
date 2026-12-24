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
  tutorialActive?: boolean;
  tutorialArrow?: boolean;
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
  tutorialActive = false,
  tutorialArrow = false,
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
    </div>
  );
};
