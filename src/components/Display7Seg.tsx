import React from "react";

interface Display7SegProps {
  value: string;
  subtitle?: string;
}

export const Display7Seg: React.FC<Display7SegProps> = ({ value, subtitle }) => {
  const padded = value.slice(0, 5).padStart(4, " ");
  return (
    <div className="t8-display-bezel" aria-label="T-8 LED Display">
      <div className="t8-display-digits">{padded}</div>
      {subtitle && <div className="t8-display-sub">{subtitle}</div>}
    </div>
  );
};
