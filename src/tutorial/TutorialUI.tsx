import React from "react";
import { TUTORIAL_LESSONS, TutorialStyleId } from "./lessons";
import { TutorialArrow } from "./TutorialArrow";
import { TutorialController } from "./useTutorial";

interface TutorialHudProps {
  tutorial: TutorialController;
  compact: boolean;
  onExplorePresets: () => void;
}

export const TutorialHud: React.FC<TutorialHudProps> = ({ tutorial, compact, onExplorePresets }) => {
  if (tutorial.phase === "complete") {
    return (
      <div className="t8-tutorial-hud is-complete" role="status">
        <strong>¡Tu track está sonando!</strong>
        <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.continuePlaying}>
          Seguir tocando lo que armé
        </button>
        <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.tryAnotherStyle}>
          Probar otro estilo
        </button>
        <button
          type="button"
          className="t8-tutorial-hud-btn"
          data-tutorial-explore-presets="true"
          onClick={onExplorePresets}
        >
          Explorar los 8 presets
        </button>
      </div>
    );
  }

  if (!tutorial.step || !tutorial.lesson) return null;

  return (
    <div className={`t8-tutorial-hud ${tutorial.confirming ? "is-confirm" : ""}`} role="status">
      <span className="t8-tutorial-hud-step">
        {compact ? tutorial.step.title : `${tutorial.lesson.name} · ${tutorial.step.title}`}
      </span>
      <span className="t8-tutorial-hud-copy">
        {tutorial.confirming
          ? tutorial.step.confirmLabel
          : compact
            ? tutorial.focus?.compactInstruction ?? tutorial.step.compactInstruction
            : tutorial.focus?.instruction ?? tutorial.step.instruction}
      </span>
      <button type="button" className="t8-tutorial-hud-btn is-primary" onClick={tutorial.applyCurrentStep}>
        Aplicar paso
      </button>
      <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.skipCurrentStep}>
        Saltar
      </button>
      <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.requestExit}>
        Salir
      </button>
    </div>
  );
};

export { TutorialArrow };

interface TutorialSelectorProps {
  onPick: (id: TutorialStyleId) => void;
  onClose: () => void;
}

export const TutorialSelector: React.FC<TutorialSelectorProps> = ({ onPick, onClose }) => {
  return (
    <div className="t8-tutorial-modal-root" role="dialog" aria-modal="true" aria-labelledby="t8-tutorial-style-title">
      <div className="t8-tutorial-modal t8-tutorial-selector">
        <div className="t8-tutorial-modal-head">
          <div className="t8-tutorial-modal-titles">
            <span className="t8-tutorial-modal-kicker">TUTORIAL · SYNTHESIS LAB</span>
            <h2 id="t8-tutorial-style-title">¿Qué estilo quieres crear?</h2>
          </div>
          <button type="button" className="t8-desk-pill t8-tutorial-modal-close" onClick={onClose}>
            CLOSE
          </button>
        </div>
        <div className="t8-tutorial-style-grid">
          {TUTORIAL_LESSONS.map((lesson) => (
            <button
              key={lesson.id}
              type="button"
              className="t8-tutorial-style-card"
              data-tutorial-style={lesson.id}
              onClick={() => onPick(lesson.id)}
            >
              <span className="t8-tutorial-style-top">
                <span className="t8-tutorial-style-name">{lesson.name}</span>
                <span className="t8-tutorial-style-bpm">{lesson.bpm} BPM</span>
              </span>
              <span className="t8-tutorial-style-blurb">{lesson.blurb}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface TutorialExitDialogProps {
  onRestore: () => void;
  onKeep: () => void;
}

export const TutorialExitDialog: React.FC<TutorialExitDialogProps> = ({ onRestore, onKeep }) => {
  return (
    <div className="t8-tutorial-modal-root" role="dialog" aria-modal="true" aria-labelledby="t8-tutorial-exit-title">
      <div className="t8-tutorial-modal t8-tutorial-exit-card">
        <h2 id="t8-tutorial-exit-title">¿Salir del tutorial?</h2>
        <p>Puedes recuperar el patrón anterior o quedarte con lo que armaste. Nada se guarda en el banco hasta que pulses WRITE.</p>
        <div className="t8-tutorial-exit-actions">
          <button type="button" className="t8-tutorial-hud-btn is-primary" onClick={onRestore}>
            Restaurar patrón anterior
          </button>
          <button type="button" className="t8-tutorial-hud-btn" onClick={onKeep}>
            Quedarme con lo que armé
          </button>
        </div>
      </div>
    </div>
  );
};
