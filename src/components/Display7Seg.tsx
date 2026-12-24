import React, { useId } from "react";

interface Display7SegProps {
  value: string;
}

type SegmentId =
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f"
  | "g1"
  | "g2"
  | "h"
  | "j"
  | "k"
  | "l"
  | "m"
  | "n";

interface ParsedCell {
  char: string;
  dot: boolean;
}

const PRIMARY_SEGMENTS: readonly SegmentId[] = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g1",
  "g2",
];

const INNER_SEGMENTS: readonly SegmentId[] = ["h", "j", "k", "l", "m", "n"];

const ALL_SEGMENTS: readonly SegmentId[] = [
  ...PRIMARY_SEGMENTS,
  ...INNER_SEGMENTS,
];

// Beveled 14-segment LED die polygons in a 48x76 cell coordinate space.
const SEGMENT_POLYGONS: Record<SegmentId, string> = {
  // Primary 7-segment outer + split middle bars
  a: "5.3,4 42.7,4 36.1,10.6 11.9,10.6",
  b: "44,5.3 37.4,11.9 37.4,33 41.2,36.8 44,36.5",
  c: "44,39.5 41.2,39.2 37.4,43 37.4,64.1 44,70.7",
  d: "5.3,72 42.7,72 36.1,65.4 11.9,65.4",
  e: "4,39.5 6.8,39.2 10.6,43 10.6,64.1 4,70.7",
  f: "4,5.3 10.6,11.9 10.6,33 6.8,36.8 4,36.5",
  g1: "8.5,38 11.8,34.7 22.8,34.7 23.4,38 22.8,41.3 11.8,41.3",
  g2: "24.6,38 25.2,34.7 36.2,34.7 39.5,38 36.2,41.3 25.2,41.3",

  // Inner 14-segment alphanumeric starburst bars
  j: "21.2,12.2 26.8,12.2 26.8,31 24,33.4 21.2,31",
  m: "24,42.6 26.8,45 26.8,63.8 21.2,63.8 21.2,45",
  h: "12.2,12.6 15,12.6 19.8,25.6 19.8,32.6 17,32.6 12.2,19.6",
  k: "35.8,12.6 33,12.6 28.2,25.6 28.2,32.6 31,32.6 35.8,19.6",
  l: "12.2,63.4 15,63.4 19.8,50.4 19.8,43.4 17,43.4 12.2,56.4",
  n: "35.8,63.4 33,63.4 28.2,50.4 28.2,43.4 31,43.4 35.8,56.4",
};

const GLYPH_MAP: Record<string, readonly SegmentId[]> = {
  "0": ["a", "b", "c", "d", "e", "f"],
  "1": ["b", "c"],
  "2": ["a", "b", "g1", "g2", "e", "d"],
  "3": ["a", "b", "g1", "g2", "c", "d"],
  "4": ["f", "g1", "g2", "b", "c"],
  "5": ["a", "f", "g1", "g2", "c", "d"],
  "6": ["a", "f", "e", "d", "c", "g1", "g2"],
  "7": ["a", "b", "c"],
  "8": ["a", "b", "c", "d", "e", "f", "g1", "g2"],
  "9": ["a", "b", "c", "d", "f", "g1", "g2"],
  A: ["a", "b", "c", "e", "f", "g1", "g2"],
  B: ["a", "b", "c", "d", "j", "m", "g2"],
  C: ["a", "d", "e", "f"],
  D: ["a", "b", "c", "d", "j", "m"],
  E: ["a", "d", "e", "f", "g1", "g2"],
  F: ["a", "e", "f", "g1"],
  G: ["a", "c", "d", "e", "f", "g2"],
  H: ["b", "c", "e", "f", "g1", "g2"],
  I: ["a", "d", "j", "m"],
  J: ["b", "c", "d", "e"],
  K: ["e", "f", "g1", "k", "n"],
  L: ["d", "e", "f"],
  M: ["b", "c", "e", "f", "h", "k"],
  N: ["b", "c", "e", "f", "h", "n"],
  O: ["a", "b", "c", "d", "e", "f"],
  P: ["a", "b", "e", "f", "g1", "g2"],
  Q: ["a", "b", "c", "d", "e", "f", "n"],
  R: ["a", "b", "e", "f", "g1", "g2", "n"],
  S: ["a", "f", "g1", "g2", "c", "d"],
  T: ["a", "j", "m"],
  U: ["b", "c", "d", "e", "f"],
  V: ["e", "f", "k", "l"],
  W: ["b", "c", "e", "f", "l", "n"],
  X: ["h", "k", "l", "n"],
  Y: ["h", "k", "m"],
  Z: ["a", "d", "k", "l"],
  "-": ["g1", "g2"],
  "+": ["g1", "g2", "j", "m"],
  "#": ["b", "c", "d", "g1", "g2", "j", "m"],
  _: ["d"],
  "/": ["k", "l"],
  " ": [],
};

const MIN_SLOTS = 4;
const CELL_STRIDE = 55;
const CELL_HEIGHT = 76;
const PAD_X = 8;
const PAD_Y = 5;
const SKEW_DEG = -8.5;
const DOT_CX = 49.4;
const DOT_CY = 68.5;
const DOT_R = 3.5;

function parseDisplayCells(raw: string): ParsedCell[] {
  const upper = raw.toUpperCase();
  const parsed: ParsedCell[] = [];

  for (let i = 0; i < upper.length; i += 1) {
    const ch = upper[i];
    if (ch === ".") {
      const prev = parsed[parsed.length - 1];
      if (prev && !prev.dot) {
        prev.dot = true;
      } else {
        parsed.push({ char: " ", dot: true });
      }
    } else {
      parsed.push({ char: ch, dot: false });
    }
  }

  const slotCount = Math.max(MIN_SLOTS, parsed.length);
  const padCount = slotCount - parsed.length;
  const cells: ParsedCell[] = [];

  for (let i = 0; i < padCount; i += 1) {
    cells.push({ char: " ", dot: false });
  }
  return cells.concat(parsed);
}

export const Display7Seg: React.FC<Display7SegProps> = React.memo(({ value }) => {
  const uid = useId().replace(/:/g, "");
  const glowFilterId = `t8-led-glow-${uid}`;
  const gradId = `t8-led-fill-${uid}`;

  const cells = parseDisplayCells(value);
  const contentWidth = cells.length * CELL_STRIDE;
  const viewWidth = contentWidth + PAD_X * 2;
  const viewHeight = CELL_HEIGHT + PAD_Y * 2;

  return (
    <div className="t8-seg-window" aria-label="T-8 LED Display">
      <span className="t8-seg-sr">{value}</span>
      <svg
        className="t8-seg-svg"
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ff7440" />
            <stop offset="48%" stopColor="#ff3b22" />
            <stop offset="100%" stopColor="#ff221c" />
          </linearGradient>
          <filter
            id={glowFilterId}
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation="1.5"
              result="blurTight"
            />
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation="4.0"
              result="blurWide"
            />
            <feColorMatrix
              in="blurWide"
              type="matrix"
              values="1.15 0 0 0 0.16
                      0 0.18 0 0 0
                      0 0 0.06 0 0
                      0 0 0 0.88 0"
              result="redAura"
            />
            <feMerge>
              <feMergeNode in="redAura" />
              <feMergeNode in="blurTight" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={`translate(${PAD_X}, ${PAD_Y})`}>
          {cells.map((cell, index) => {
            const litSet = new Set<SegmentId>(GLYPH_MAP[cell.char] ?? []);
            const xOffset = index * CELL_STRIDE;
            const skewTransform = `translate(${xOffset + 24}, 38) skewX(${SKEW_DEG}) translate(-24, -38)`;

            return (
              <g key={index} transform={skewTransform}>
                {/* Unlit vintage LED cavity ghost segments */}
                <g className="t8-seg-ghost-group">
                  {ALL_SEGMENTS.map((seg) => (
                    <polygon
                      key={seg}
                      points={SEGMENT_POLYGONS[seg]}
                      className={
                        PRIMARY_SEGMENTS.includes(seg)
                          ? "t8-seg-off-primary"
                          : "t8-seg-off-inner"
                      }
                    />
                  ))}
                  <circle
                    cx={DOT_CX}
                    cy={DOT_CY}
                    r={DOT_R}
                    className="t8-seg-off-primary"
                  />
                </g>

                {/* Lit glowing red GaAsP LED segments */}
                {(litSet.size > 0 || cell.dot) && (
                  <g
                    className="t8-seg-lit-group"
                    filter={`url(#${glowFilterId})`}
                  >
                    {ALL_SEGMENTS.map((seg) =>
                      litSet.has(seg) ? (
                        <polygon
                          key={seg}
                          points={SEGMENT_POLYGONS[seg]}
                          fill={`url(#${gradId})`}
                          className="t8-seg-on"
                        />
                      ) : null,
                    )}
                    {cell.dot && (
                      <circle
                        cx={DOT_CX}
                        cy={DOT_CY}
                        r={DOT_R}
                        fill={`url(#${gradId})`}
                        className="t8-seg-on"
                      />
                    )}
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <span className="t8-seg-lens" aria-hidden="true" />
      <span className="t8-seg-glare" aria-hidden="true" />
    </div>
  );
});
