import React from "react";
import { AppSettings } from "../settings/appSettings";
import { LiveHelperController } from "./useLiveHelper";

interface LiveHelperHudProps {
  helper: LiveHelperController;
  settings: AppSettings;
  compact: boolean;
  playing: boolean;
  currentStep: number;
  lastStep: number;
}

export const LiveHelperHud: React.FC<LiveHelperHudProps> = ({
  helper,
  settings,
  compact,
  playing,
  currentStep,
  lastStep,
}) => {
  if (!helper.active) return null;

  const suggestion = helper.suggestion;
  const showAssistBtn = settings.liveHelperAssistMode === "hybrid" && Boolean(suggestion);
  const stepsRemaining = Math.max(1, (lastStep || 16) - currentStep);
  const cuePhraseSoon = playing && helper.barsToPhraseEnd === 0;

  const copyText = helper.feedback
    ? helper.feedback
    : helper.isArmed && suggestion
      ? compact
        ? `⏱ Armado (${stepsRemaining} pasos) → ${suggestion.badge}`
        : `⏱ Armado · Entra ${suggestion.badge} clavado en el compás 1 (en ${stepsRemaining} pasos)…`
      : suggestion
        ? compact
          ? suggestion.compactInstruction
          : suggestion.instruction
        : "Toca libremente · analizando tu mezcla en vivo.";

  return (
    <div
      className={`t8-live-hud ${helper.isArmed ? "is-armed" : ""} ${
        helper.feedback ? "is-feedback" : ""
      } ${cuePhraseSoon ? "is-phrase-end" : ""}`}
      role="status"
    >
      <span className={`t8-live-phase-pill is-phase-${helper.analysis.phase}`}>
        {helper.analysis.phaseLabel}
      </span>
      <span className="t8-live-bar-pill" title={`Energía estimada: ${helper.analysis.energy}%`}>
        {playing
          ? `Compás ${helper.phraseBar}/${helper.phraseBars}`
          : "EN PAUSA"}
      </span>
      {suggestion && !helper.feedback && (
        <span className={`t8-live-badge is-tone-${suggestion.tone}`}>{suggestion.badge}</span>
      )}
      <span className="t8-live-copy" title={copyText}>
        {copyText}
      </span>
      {showAssistBtn && suggestion && (
        <button
          type="button"
          className={`t8-tutorial-hud-btn is-primary ${helper.isArmed ? "is-live-armed" : ""}`}
          onClick={helper.triggerSuggestionAction}
          title={
            suggestion.quantizeToBar1 && playing
              ? "Arma esta transición para ejecutarse exactamente en el paso 1 del próximo compás"
              : "Aplica esta sugerencia ahora"
          }
        >
          {helper.isArmed ? "Cancelar" : suggestion.actionLabel}
        </button>
      )}
      {helper.suggestionCount > 1 && (
        <button
          type="button"
          className="t8-tutorial-hud-btn"
          onClick={helper.nextIdea}
          title="Ver otra sugerencia musical compatible con tu mezcla actual"
        >
          Otra idea
        </button>
      )}
      {helper.canUndo && (
        <button
          type="button"
          className="t8-tutorial-hud-btn"
          onClick={helper.undoLastVariation}
          title="Revertir la última variación aplicada por el helper"
        >
          Revertir
        </button>
      )}
      <button type="button" className="t8-tutorial-hud-btn" onClick={helper.exit}>
        Salir
      </button>
    </div>
  );
};
