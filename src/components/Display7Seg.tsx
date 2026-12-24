import React from "react";

interface Display7SegProps {
  value: string;
}

export const Display7Seg: React.FC<Display7SegProps> = ({ value }) => {
  return (
    <div className="t8-seg-window" aria-label="T-8 LED Display">
      <span className="t8-seg-ghost" aria-hidden="true">
        888.8
      </span>
      <span className="t8-seg-value">{value}</span>
      <span className="t8-seg-lens" aria-hidden="true" />
      <span className="t8-seg-glare" aria-hidden="true" />
    </div>
  );
};
