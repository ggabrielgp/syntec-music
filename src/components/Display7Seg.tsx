import React from "react";

interface Display7SegProps {
  value: string;
  modeTag?: string;
}

export const Display7Seg: React.FC<Display7SegProps> = ({ value, modeTag }) => {
  const clean = value.slice(0, 4).padStart(4, " ");
  return (
    <div className="hw-lcd-bezel" aria-label="T-8 7-Segment LED Display">
      <div className="hw-lcd-glass">
        <span className="hw-lcd-ghost" aria-hidden="true">8888</span>
        <span className="hw-lcd-digits">{clean}</span>
      </div>
      {modeTag && <span className="hw-lcd-tag">{modeTag}</span>}
    </div>
  );
};
