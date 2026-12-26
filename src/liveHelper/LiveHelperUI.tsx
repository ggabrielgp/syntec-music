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
        ? `⏱ En ${stepsRemaining} pasos → ${suggestion.label}`
        : `⏱ Armado · Entra «${suggestion.label}» clavado en el compás 1 (en ${stepsRemaining} pasos)…`
      : suggestion
        ? compact
          ? suggestion.compactInstruction
          : suggestion.instruction
        : "Toca libremente · escuchando tu ritmo en vivo.";

  return (
    <div
      className={`t8-live-hud ${helper.isArmed ? "is-armed" : ""} ${
        helper.feedback ? "is-feedback" : ""
      } ${cuePhraseSoon ? "is-phrase-end" : ""}`}
      role="status"
    >
      <span
        className={`t8-live-bar-pill ${cuePhraseSoon ? "is-phrase-end" : ""}`}
        title={`Compás ${helper.phraseBar} de ${helper.phraseBars}`}
      >
        {playing ? `${helper.phraseBar}/${helper.phraseBars}` : "PAUSA"}
      </span>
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
              ? "Arma este cambio para entrar exactamente en el paso 1 del próximo compás"
              : "Aplicar ahora"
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
          title="Ver otra variación musical que calza con tu ritmo actual"
        >
          Otra
        </button>
      )}
      {helper.canUndo && (
        <button
          type="button"
          className="t8-tutorial-hud-btn"
          onClick={helper.undoLastVariation}
          title="Volver al patrón anterior (Snap-back)"
        >
          ↩
        </button>
      )}
      <button
        type="button"
        className="t8-tutorial-hud-btn"
        onClick={helper.exit}
        title="Cerrar Live Helper"
      >
        ×
      </button>
    </div>
  );
};
