import React from "react";
import {
  BassStep,
  DrumStep,
  DrumTrack,
  midiToNoteName,
  Pattern,
  SelectedTrack,
  SubStepMode,
  trackIndex,
} from "../types/t8";

interface StepSequencerProps {
  pattern: Pattern;
  selectedTrack: SelectedTrack;
  page: 0 | 1;
  selectedStep: number;
  playing: boolean;
  currentPlayhead: number;
  onChangePage: (page: 0 | 1) => void;
  onSelectStep: (step: number) => void;
  onUpdateDrumStep: (track: DrumTrack, step: number, value: DrumStep) => void;
  onUpdateBassStep: (step: number, value: BassStep) => void;
  onPreview: (text: string | null) => void;
}

const SUB_STEPS: { mode: SubStepMode; label: string }[] = [
  { mode: "off", label: "OFF" },
  { mode: "flam", label: "FLAM" },
  { mode: "double", label: "2X" },
  { mode: "triple", label: "3X" },
  { mode: "quad", label: "4X" },
];

export const StepSequencer: React.FC<StepSequencerProps> = ({
  pattern,
  selectedTrack,
  page,
  selectedStep,
  playing,
  currentPlayhead,
  onChangePage,
  onSelectStep,
  onUpdateDrumStep,
  onUpdateBassStep,
  onPreview,
}) => {
  const isBass = selectedTrack === "BASS";
  const offset = page * 16;
  const playheadPage = currentPlayhead >= 16 ? 1 : 0;

  const focusedDrumStep: DrumStep | null = !isBass
    ? pattern.drum_steps[trackIndex(selectedTrack)][selectedStep]
    : null;
  const focusedBassStep: BassStep | null = isBass ? pattern.bass_steps[selectedStep] : null;

  const handlePadClick = (stepIdx: number) => {
    onSelectStep(stepIdx);
    if (isBass) {
      const prev = pattern.bass_steps[stepIdx];
      onUpdateBassStep(stepIdx, { ...prev, active: !prev.active });
    } else {
      const prev = pattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
      onUpdateDrumStep(selectedTrack, stepIdx, { ...prev, active: !prev.active });
    }
  };

  const handlePadContextMenu = (e: React.MouseEvent, stepIdx: number) => {
    e.preventDefault();
    onSelectStep(stepIdx);
  };

  return (
    <div className="t8-seq-container">
      <div className="t8-seq-header">
        <div className="t8-seq-title">
          <span className="t8-section-tag">TR-REC STEP SEQUENCER</span>
          <span className={`t8-track-pill ${isBass ? "is-bass" : ""}`}>{selectedTrack}</span>
          <span className="t8-seq-hint">Left-click: Toggle · Right-click: Focus Step</span>
        </div>

        <div className="t8-page-toggle">
          <button
            className={`t8-chip ${page === 0 ? "is-active" : ""}`}
            onClick={() => onChangePage(0)}
          >
            <span className={`t8-mini-led ${playing && playheadPage === 0 ? "is-lit" : ""}`} />
            1–16
          </button>
          <button
            className={`t8-chip ${page === 1 ? "is-active" : ""}`}
            onClick={() => onChangePage(1)}
          >
            <span className={`t8-mini-led ${playing && playheadPage === 1 ? "is-lit" : ""}`} />
            17–32
          </button>
        </div>
      </div>

      {/* 16 Illuminated Hardware Step Pads */}
      <div className="t8-step-grid">
        {Array.from({ length: 16 }, (_, localIdx) => {
          const stepIdx = offset + localIdx;
          const outOfRange = stepIdx >= pattern.last_step;
          const isPlayhead = playing && currentPlayhead === stepIdx;
          const isFocused = selectedStep === stepIdx;
          const isBeat = localIdx % 4 === 0;

          if (isBass) {
            const st = pattern.bass_steps[stepIdx];
            return (
              <button
                key={stepIdx}
                className={[
                  "t8-step-pad",
                  "is-bass-mode",
                  isBeat ? "is-beat" : "",
                  st.active ? "is-on" : "",
                  st.accent ? "is-accent" : "",
                  st.slide ? "is-slide" : "",
                  isPlayhead ? "is-playhead" : "",
                  isFocused ? "is-focused" : "",
                  outOfRange ? "is-disabled" : "",
                ].join(" ")}
                onClick={() => handlePadClick(stepIdx)}
                onContextMenu={(e) => handlePadContextMenu(e, stepIdx)}
              >
                <span className="t8-step-led" />
                <span className="t8-step-num">{stepIdx + 1}</span>
                <span className="t8-step-meta">
                  {st.active ? midiToNoteName(st.note) : "—"}
                </span>
                <span className="t8-step-badges">
                  {st.accent && <i className="badge-acc">A</i>}
                  {st.slide && <i className="badge-sld">S</i>}
                  {st.probability < 100 && <i className="badge-prob">{st.probability}%</i>}
                </span>
              </button>
            );
          } else {
            const st = pattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
            return (
              <button
                key={stepIdx}
                className={[
                  "t8-step-pad",
                  isBeat ? "is-beat" : "",
                  st.active ? "is-on" : "",
                  st.accent ? "is-accent" : "",
                  isPlayhead ? "is-playhead" : "",
                  isFocused ? "is-focused" : "",
                  outOfRange ? "is-disabled" : "",
                ].join(" ")}
                onClick={() => handlePadClick(stepIdx)}
                onContextMenu={(e) => handlePadContextMenu(e, stepIdx)}
              >
                <span className="t8-step-led" />
                <span className="t8-step-num">{stepIdx + 1}</span>
                <span className="t8-step-meta">
                  {st.active ? `${Math.round(st.velocity * 100)}` : "—"}
                </span>
                <span className="t8-step-badges">
                  {st.accent && <i className="badge-acc">A</i>}
                  {st.sub_step !== "off" && <i className="badge-sub">{st.sub_step.toUpperCase()}</i>}
                  {st.probability < 100 && <i className="badge-prob">{st.probability}%</i>}
                </span>
              </button>
            );
          }
        })}
      </div>

      {/* Step Fine-Edit Inspector */}
      <div className="t8-step-inspector">
        <span className="t8-inspector-id">
          STEP {(selectedStep + 1).toString().padStart(2, "0")} · {selectedTrack}
        </span>

        {!isBass && focusedDrumStep && (
          <div className="t8-inspector-controls">
            <label className="t8-slider-field">
              <span>VEL {Math.round(focusedDrumStep.velocity * 100)}</span>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(focusedDrumStep.velocity * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  onUpdateDrumStep(selectedTrack, selectedStep, { ...focusedDrumStep, velocity: v });
                  onPreview(`V${Math.round(v * 100)}`);
                }}
                onMouseUp={() => onPreview(null)}
              />
            </label>

            <label className="t8-slider-field">
              <span>PROB {focusedDrumStep.probability}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={focusedDrumStep.probability}
                onChange={(e) => {
                  const p = Number(e.target.value);
                  onUpdateDrumStep(selectedTrack, selectedStep, { ...focusedDrumStep, probability: p });
                  onPreview(`P${p}`);
                }}
                onMouseUp={() => onPreview(null)}
              />
            </label>

            <button
              className={`t8-chip ${focusedDrumStep.accent ? "is-amber" : ""}`}
              onClick={() =>
                onUpdateDrumStep(selectedTrack, selectedStep, {
                  ...focusedDrumStep,
                  accent: !focusedDrumStep.accent,
                })
              }
            >
              ACCENT
            </button>

            <div className="t8-substep-group">
              <span className="t8-mini-label">SUB</span>
              {SUB_STEPS.map(({ mode, label }) => (
                <button
                  key={mode}
                  className={`t8-chip ${focusedDrumStep.sub_step === mode ? "is-active" : ""}`}
                  onClick={() =>
                    onUpdateDrumStep(selectedTrack, selectedStep, {
                      ...focusedDrumStep,
                      sub_step: mode,
                    })
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {isBass && focusedBassStep && (
          <div className="t8-inspector-controls">
            <div className="t8-note-picker">
              <span className="t8-mini-label">NOTE</span>
              <button
                className="t8-chip"
                onClick={() =>
                  onUpdateBassStep(selectedStep, {
                    ...focusedBassStep,
                    note: Math.max(24, focusedBassStep.note - 12),
                  })
                }
              >
                -OCT
              </button>
              <button
                className="t8-chip"
                onClick={() =>
                  onUpdateBassStep(selectedStep, {
                    ...focusedBassStep,
                    note: Math.max(24, focusedBassStep.note - 1),
                  })
                }
              >
                -
              </button>
              <span className="t8-note-readout">{midiToNoteName(focusedBassStep.note)}</span>
              <button
                className="t8-chip"
                onClick={() =>
                  onUpdateBassStep(selectedStep, {
                    ...focusedBassStep,
                    note: Math.min(72, focusedBassStep.note + 1),
                  })
                }
              >
                +
              </button>
              <button
                className="t8-chip"
                onClick={() =>
                  onUpdateBassStep(selectedStep, {
                    ...focusedBassStep,
                    note: Math.min(72, focusedBassStep.note + 12),
                  })
                }
              >
                +OCT
              </button>
            </div>

            <button
              className={`t8-chip ${focusedBassStep.accent ? "is-amber" : ""}`}
              onClick={() =>
                onUpdateBassStep(selectedStep, {
                  ...focusedBassStep,
                  accent: !focusedBassStep.accent,
                })
              }
            >
              ACCENT
            </button>

            <button
              className={`t8-chip ${focusedBassStep.slide ? "is-active" : ""}`}
              onClick={() =>
                onUpdateBassStep(selectedStep, {
                  ...focusedBassStep,
                  slide: !focusedBassStep.slide,
                  gate: !focusedBassStep.slide ? 0.95 : 0.55,
                })
              }
            >
              SLIDE
            </button>

            <label className="t8-slider-field">
              <span>GATE {Math.round(focusedBassStep.gate * 100)}%</span>
              <input
                type="range"
                min={15}
                max={95}
                step={5}
                value={Math.round(focusedBassStep.gate * 100)}
                onChange={(e) =>
                  onUpdateBassStep(selectedStep, {
                    ...focusedBassStep,
                    gate: Number(e.target.value) / 100,
                  })
                }
              />
            </label>

            <label className="t8-slider-field">
              <span>PROB {focusedBassStep.probability}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={focusedBassStep.probability}
                onChange={(e) =>
                  onUpdateBassStep(selectedStep, {
                    ...focusedBassStep,
                    probability: Number(e.target.value),
                  })
                }
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
