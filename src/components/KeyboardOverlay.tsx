import React, { useEffect, useState } from "react";
import { midiToNoteName } from "../types/t8";

interface KeyboardOverlayProps {
  onNoteOn: (note: number, accent: boolean, slide: boolean) => void;
  onNoteOff: () => void;
  onWriteStepNote?: (note: number, accent: boolean, slide: boolean) => void;
}

const KEYS: { semitone: number; label: string; keyHint: string; black: boolean }[] = [
  { semitone: 0, label: "C", keyHint: "A", black: false },
  { semitone: 1, label: "C#", keyHint: "W", black: true },
  { semitone: 2, label: "D", keyHint: "S", black: false },
  { semitone: 3, label: "D#", keyHint: "E", black: true },
  { semitone: 4, label: "E", keyHint: "D", black: false },
  { semitone: 5, label: "F", keyHint: "F", black: false },
  { semitone: 6, label: "F#", keyHint: "T", black: true },
  { semitone: 7, label: "G", keyHint: "G", black: false },
  { semitone: 8, label: "G#", keyHint: "Y", black: true },
  { semitone: 9, label: "A", keyHint: "H", black: false },
  { semitone: 10, label: "A#", keyHint: "U", black: true },
  { semitone: 11, label: "B", keyHint: "J", black: false },
  { semitone: 12, label: "C+", keyHint: "K", black: false },
];

const KEY_TO_SEMITONE: Record<string, number> = Object.fromEntries(
  KEYS.map((k) => [k.keyHint.toLowerCase(), k.semitone])
);

export const KeyboardOverlay: React.FC<KeyboardOverlayProps> = ({
  onNoteOn,
  onNoteOff,
  onWriteStepNote,
}) => {
  const [octave, setOctave] = useState<number>(2); // C2 = MIDI 36
  const [accent, setAccent] = useState<boolean>(false);
  const [slide, setSlide] = useState<boolean>(false);
  const [recordToStep, setRecordToStep] = useState<boolean>(false);
  const [activeNote, setActiveNote] = useState<number | null>(null);

  const baseMidi = (octave + 1) * 12;

  const trigger = (semitone: number) => {
    const midi = baseMidi + semitone;
    setActiveNote(midi);
    onNoteOn(midi, accent, slide);
    if (recordToStep && onWriteStepNote) {
      onWriteStepNote(midi, accent, slide);
    }
  };

  const release = () => {
    setActiveNote(null);
    onNoteOff();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "z") {
        setOctave((o) => Math.max(1, o - 1));
        return;
      }
      if (k === "x") {
        setOctave((o) => Math.min(4, o + 1));
        return;
      }
      if (k in KEY_TO_SEMITONE) {
        trigger(KEY_TO_SEMITONE[k]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() in KEY_TO_SEMITONE) {
        release();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

  return (
    <div className="t8-kybd-panel">
      <div className="t8-kybd-toolbar">
        <span className="t8-section-tag">TB-303 KYBD LIVE PLAY</span>
        <div className="t8-kybd-opts">
          <button className="t8-chip" onClick={() => setOctave((o) => Math.max(1, o - 1))}>
            OCT - (Z)
          </button>
          <span className="t8-note-readout">C{octave}</span>
          <button className="t8-chip" onClick={() => setOctave((o) => Math.min(4, o + 1))}>
            OCT + (X)
          </button>
          <button
            className={`t8-chip ${accent ? "is-amber" : ""}`}
            onClick={() => setAccent((a) => !a)}
          >
            ACCENT
          </button>
          <button
            className={`t8-chip ${slide ? "is-active" : ""}`}
            onClick={() => setSlide((s) => !s)}
          >
            SLIDE
          </button>
          <button
            className={`t8-chip ${recordToStep ? "is-red" : ""}`}
            onClick={() => setRecordToStep((r) => !r)}
            title="Write played notes directly into the focused Bass step and advance"
          >
            STEP WRITE
          </button>
        </div>
        <span className="t8-seq-hint">
          {activeNote !== null ? `Playing ${midiToNoteName(activeNote)}` : "Keys A–K play live"}
        </span>
      </div>

      <div className="t8-kybd-keys">
        {KEYS.map((k) => {
          const midi = baseMidi + k.semitone;
          const isPressed = activeNote === midi;
          return (
            <button
              key={k.semitone}
              className={`t8-key ${k.black ? "is-black" : "is-white"} ${isPressed ? "is-pressed" : ""}`}
              onPointerDown={() => trigger(k.semitone)}
              onPointerUp={release}
              onPointerLeave={() => {
                if (isPressed) release();
              }}
            >
              <span className="t8-key-note">{k.label}</span>
              <span className="t8-key-hint">{k.keyHint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
