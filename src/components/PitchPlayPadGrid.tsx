import React, { useEffect, useMemo, useRef, useState } from "react";
import { MusicalScale, ScaleLockParams } from "../types/t8";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

const SCALE_INTERVALS: Record<MusicalScale, readonly number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  minor_pentatonic: [0, 3, 5, 7, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

const SCALE_OPTIONS: { id: MusicalScale; label: string }[] = [
  { id: "minor", label: "Minor" },
  { id: "phrygian", label: "Phrygian" },
  { id: "dorian", label: "Dorian" },
  { id: "harmonic_minor", label: "Harm. Minor" },
  { id: "minor_pentatonic", label: "Pentatonic" },
  { id: "major", label: "Major" },
  { id: "mixolydian", label: "Mixolydian" },
  { id: "chromatic", label: "Chromatic" },
];

interface PitchPlayPad {
  index: number;
  noteLabel: string;
  offsetLabel: string;
  semitones: number;
  isRoot: boolean;
}

interface PitchPlayPadGridProps {
  scaleLock: ScaleLockParams;
  loaded: boolean;
  onNoteOn: (semitones: number) => void;
  onNoteOff: () => void;
  onUpdateScaleLock: (patch: Partial<ScaleLockParams>) => void;
}

function formatSemitoneOffset(semitones: number): string {
  if (semitones === 0) return "0";
  return semitones > 0 ? `+${semitones}` : `${semitones}`;
}

export const PitchPlayPadGrid: React.FC<PitchPlayPadGridProps> = ({
  scaleLock,
  loaded,
  onNoteOn,
  onNoteOff,
  onUpdateScaleLock,
}) => {
  const [octave, setOctave] = useState<-1 | 0 | 1>(0);
  const [activePad, setActivePad] = useState<number | null>(null);
  const activePointerRef = useRef<{ pointerId: number; padIndex: number } | null>(null);
  const onNoteOffRef = useRef(onNoteOff);
  onNoteOffRef.current = onNoteOff;

  const pads = useMemo<PitchPlayPad[]>(() => {
    const intervals = SCALE_INTERVALS[scaleLock.scale] ?? SCALE_INTERVALS.minor;
    const root = ((Math.round(scaleLock.root) % 12) + 12) % 12;
    return Array.from({ length: 8 }, (_, idx) => {
      const octWrap = Math.floor(idx / intervals.length);
      const degInterval = intervals[idx % intervals.length];
      const relSemitones = octWrap * 12 + degInterval;
      const semitones = octave * 12 + relSemitones;
      const totalPitch = root + relSemitones;
      const noteName = NOTE_NAMES[((totalPitch % 12) + 12) % 12];
      const displayOct = 3 + octave + Math.floor(totalPitch / 12);
      return {
        index: idx,
        noteLabel: `${noteName}${displayOct}`,
        offsetLabel: formatSemitoneOffset(semitones),
        semitones,
        isRoot: degInterval === 0,
      };
    });
  }, [octave, scaleLock.root, scaleLock.scale]);

  const releaseActivePad = () => {
    if (activePointerRef.current === null) return;
    activePointerRef.current = null;
    setActivePad(null);
    onNoteOffRef.current();
  };

  useEffect(() => {
    const onBlur = () => releaseActivePad();
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("blur", onBlur);
      if (activePointerRef.current !== null) {
        activePointerRef.current = null;
        onNoteOffRef.current();
      }
    };
  }, []);

  const handlePadDown =
    (pad: PitchPlayPad) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic pointer events.
      }
      activePointerRef.current = { pointerId: e.pointerId, padIndex: pad.index };
      setActivePad(pad.index);
      onNoteOn(pad.semitones);
    };

  const handlePadUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const cur = activePointerRef.current;
    if (!cur || cur.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture?.(cur.pointerId)) {
        e.currentTarget.releasePointerCapture(cur.pointerId);
      }
    } catch {
      // Ignore capture errors on synthetic pointer events.
    }
    releaseActivePad();
  };

  return (
    <div className="dj-card dj-pitch-play-card" role="region" aria-label="Pitch Play Pads">
      <div className="dj-pitch-play-head">
        <div className="dj-pitch-play-title-wrap">
          <span className="dj-card-label">Pitch Play</span>
          <div className="dj-pitch-oct-group" role="group" aria-label="Pitch Play octave">
            {([-1, 0, 1] as const).map((oct) => (
              <button
                key={oct}
                type="button"
                aria-pressed={octave === oct}
                className={`dj-mini-pill dj-pitch-oct-btn ${octave === oct ? "is-active-b" : ""}`}
                onClick={() => setOctave(oct)}
              >
                {oct > 0 ? `+${oct}` : oct}
              </button>
            ))}
          </div>
        </div>

        <div className="dj-pitch-scale-inline">
          <select
            aria-label="Pitch Play root note"
            className="dj-select dj-pitch-select"
            value={scaleLock.root}
            onChange={(e) => onUpdateScaleLock({ root: Number(e.target.value) })}
          >
            {NOTE_NAMES.map((note, idx) => (
              <option key={note} value={idx}>
                {note}
              </option>
            ))}
          </select>
          <select
            aria-label="Pitch Play scale"
            className="dj-select dj-pitch-select"
            value={scaleLock.scale}
            onChange={(e) =>
              onUpdateScaleLock({ scale: e.target.value as MusicalScale })
            }
          >
            {SCALE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="dj-pitch-pad-grid">
        {pads.map((pad) => {
          const isActive = activePad === pad.index;
          return (
            <button
              key={pad.index}
              type="button"
              disabled={!loaded}
              aria-pressed={isActive}
              aria-label={`Play note ${pad.noteLabel} (${pad.offsetLabel} semitones)`}
              className={[
                "dj-pitch-pad",
                pad.isRoot ? "is-root" : "",
                isActive ? "is-active" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={handlePadDown(pad)}
              onPointerUp={handlePadUp}
              onPointerCancel={handlePadUp}
            >
              <span className="dj-pitch-pad-note">{pad.noteLabel}</span>
              <span className="dj-pitch-pad-offset">{pad.offsetLabel} st</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
