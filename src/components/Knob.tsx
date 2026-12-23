import React, { useMemo, useRef } from "react";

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

type CylinderKind = "knurl" | "smooth" | "decay";

interface CylinderSpec {
  diameter: number;
  height: number;
  faces: number;
  kind: CylinderKind;
}

const CYLINDER: Record<KnobVariant, CylinderSpec> = {
  halo: { diameter: 28, height: 20, faces: 22, kind: "knurl" },
  mini: { diameter: 24, height: 16, faces: 20, kind: "knurl" },
  encoder: { diameter: 46, height: 24, faces: 26, kind: "smooth" },
  "decay-dial": { diameter: 44, height: 14, faces: 24, kind: "decay" },
};

function faceShade(index: number, faces: number): number {
  const theta = (index / faces) * Math.PI * 2;
  // CSS +Y is down. Light arrives from the upper-left of the faceplate.
  const nx = Math.sin(theta);
  const ny = -Math.cos(theta);
  const ndotl = nx * -0.62 + ny * -0.78;
  return Math.max(0.22, Math.min(1, 0.46 + ndotl * 0.54));
}

const KnobCylinder: React.FC<{
  spec: CylinderSpec;
  angle: number;
  capClassName: string;
  children?: React.ReactNode;
  overlay?: React.ReactNode;
}> = ({ spec, angle, capClassName, children, overlay }) => {
  const { diameter, height, faces, kind } = spec;
  const radius = diameter / 2;
  const faceW = diameter * Math.sin(Math.PI / faces) + 0.85;

  const wall = useMemo(
    () =>
      Array.from({ length: faces }, (_, i) => {
        const shade = faceShade(i, faces);
        return (
          <span
            key={i}
            className={`t8k-face t8k-face--${kind}`}
            style={
              {
                width: `${faceW}px`,
                height: `${height}px`,
                marginLeft: `${-faceW / 2}px`,
                marginTop: `${-height / 2}px`,
                transform: `rotateZ(${(360 / faces) * i}deg) translateY(${-radius}px) translateZ(${height / 2}px) rotateX(90deg)`,
                "--face-shade": shade.toFixed(3),
              } as React.CSSProperties
            }
          />
        );
      }),
    [diameter, faceW, faces, height, kind, radius]
  );

  return (
    <div
      className={`t8k-cyl t8k-cyl--${kind}`}
      style={{ width: diameter, height: diameter }}
    >
      <span className="t8k-cyl-bottom" />
      {wall}
      <div className={`t8k-topcap ${capClassName}`}>
        <span className="t8k-cap-bevel" />
        <span className="t8k-cap-spec" />
        <div className="t8k-cap-rotor" style={{ transform: `rotateZ(${angle}deg)` }}>
          {children}
        </div>
        {overlay}
      </div>
    </div>
  );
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
          title={tooltip}
        >
          <div className="t8k-cast-shadow t8k-cast-shadow--decay" />
          <div className="t8k-skirt t8k-skirt--decay" />
          <KnobCylinder
            spec={CYLINDER["decay-dial"]}
            angle={angle}
            capClassName="t8k-topcap--decay"
            overlay={<span className="t8k-decay-text">{label ?? "DECAY"}</span>}
          >
            <span className="t8k-decay-indicator">
              <i />
            </span>
          </KnobCylinder>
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
          title={tooltip}
        >
          <div className="t8k-cast-shadow t8k-cast-shadow--encoder" />
          <div className="t8k-skirt t8k-skirt--encoder" />
          <KnobCylinder spec={CYLINDER.encoder} angle={angle} capClassName="t8k-topcap--encoder">
            <span className="t8k-encoder-dimple" />
          </KnobCylinder>
        </div>
        {label && <span className="t8k-label t8k-label--wide">{label}</span>}
      </div>
    );
  }

  const isHalo = variant === "halo";
  const spec = isHalo ? CYLINDER.halo : CYLINDER.mini;

  return (
    <div className={`t8k-wrap ${isHalo ? "t8k-wrap--halo" : "t8k-wrap--mini"}`}>
      <div
        className={`t8k-pot3d ${isHalo ? "t8k-pot3d--halo" : "t8k-pot3d--mini"}`}
        style={{ touchAction: "none" }}
        {...pointerHandlers}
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
        <div className={`t8k-cast-shadow ${isHalo ? "t8k-cast-shadow--halo" : "t8k-cast-shadow--mini"}`} />
        <div className={`t8k-skirt ${isHalo ? "t8k-skirt--halo" : "t8k-skirt--mini"}`} />
        <KnobCylinder
          spec={spec}
          angle={angle}
          capClassName={isHalo ? "t8k-topcap--halo" : "t8k-topcap--mini"}
        >
          <span className="t8k-pointer" />
        </KnobCylinder>
      </div>

      <div className="t8k-dots" aria-hidden="true">
        <span />
        <span />
      </div>
      {label && <span className="t8k-label">{label}</span>}
    </div>
  );
};
