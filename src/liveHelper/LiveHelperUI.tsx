import React, { useState } from "react";
import { Disc3, Drum, RefreshCw, RotateCcw, Sliders, Sparkles, Waves, X, Zap } from "lucide-react";
import { AppSettings } from "../settings/appSettings";
import { LiveSuggestion, LiveSuggestionCategory } from "./engine";
import { LiveHelperController } from "./useLiveHelper";

interface LiveHelperHudProps {
  helper: LiveHelperController;
  settings: AppSettings;
  compact: boolean;
  playing: boolean;
  bpm: number;
  currentStep: number;
  lastStep: number;
}

function renderCategoryIcon(category: LiveSuggestionCategory, size: number) {
  switch (category) {
    case "drop":
      return <Zap size={size} />;
    case "tension":
      return <Sliders size={size} />;
    case "groove":
      return <Drum size={size} />;
    case "bass":
      return <Disc3 size={size} />;
    case "fx":
      return <Waves size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}

export const LiveHelperHud: React.FC<LiveHelperHudProps> = ({
  helper,
  settings,
  compact,
  playing,
  bpm,
  currentStep,
  lastStep,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!helper.active) return null;

  const orbs = helper.orbs;
  const primary = orbs[0] ?? null;
  const leftSat = orbs[1] ?? null;
  const rightSat = orbs[2] ?? null;

  const isHybrid = settings.liveHelperAssistMode === "hybrid";
  const stepsInBar = Math.max(1, lastStep || 16);
  const stepsRemaining = Math.max(1, stepsInBar - currentStep);
  const cuePhraseSoon = playing && helper.barsToPhraseEnd === 0;

  // Smooth circular phrase progress (0..1 across phraseBars)
  const stepFraction = playing ? currentStep / stepsInBar : 0;
  const phraseProgress = playing
    ? Math.max(
        0.04,
        Math.min(1, (helper.phraseBar - 1 + stepFraction) / Math.max(1, helper.phraseBars))
      )
    : 0;

  const ringRadius = compact ? 25 : 31;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - phraseProgress);

  const beatMs = Math.round(60000 / Math.max(60, Math.min(220, bpm || 130)));

  const inspected: LiveSuggestion | null =
    (hoveredId ? orbs.find((o) => o.id === hoveredId) : null) ?? primary;

  const captionText = helper.feedback
    ? helper.feedback
    : helper.isArmed && primary
      ? `⏱ Entra «${primary.label}» clavado en compás 1 (en ${stepsRemaining} pasos)…`
      : inspected
        ? compact
          ? inspected.compactInstruction
          : inspected.instruction
        : "Toca libremente · analizando tu mezcla en vivo.";

  const renderSatellite = (orb: LiveSuggestion | null, side: "left" | "right") => {
    if (!orb) return null;
    return (
      <button
        type="button"
        className={`t8-orb is-satellite is-side-${side} is-cat-${orb.category} ${
          orb.isDjPro ? "is-dj-pro" : ""
        }`}
        onClick={() => helper.selectSuggestion(orb.id)}
        onMouseEnter={() => setHoveredId(orb.id)}
        onMouseLeave={() => setHoveredId(null)}
        onFocus={() => setHoveredId(orb.id)}
        onBlur={() => setHoveredId(null)}
        title={`${orb.isDjPro ? "[LIVE DJ PRO] " : ""}${orb.label}: ${orb.instruction}`}
      >
        {orb.isDjPro && <span className="t8-live-orb-dj-badge is-compact">PRO</span>}
        <span className="t8-orb-icon">{renderCategoryIcon(orb.category, compact ? 12 : 14)}</span>
        <span className="t8-orb-title">{orb.shortTitle}</span>
      </button>
    );
  };

  return (
    <div
      className={`t8-live-orbs-deck ${playing ? "is-playing" : ""} ${
        helper.isArmed ? "is-armed" : ""
      } ${helper.feedback ? "is-feedback" : ""} ${cuePhraseSoon ? "is-phrase-end" : ""}`}
      style={{ ["--orb-beat-ms" as string]: `${beatMs}ms` }}
      role="status"
    >
      <div className="t8-live-orbs-cluster">
        {renderSatellite(leftSat, "left")}

        {primary && (
          <button
            type="button"
            className={`t8-orb is-primary is-cat-${primary.category} ${
              primary.isDjPro ? "is-dj-pro" : ""
            } ${helper.isArmed ? "is-armed" : ""} ${!isHybrid ? "is-manual-only" : ""}`}
            onClick={() => {
              if (isHybrid) {
                helper.triggerSuggestionAction();
              } else {
                helper.nextIdea();
              }
            }}
            onMouseEnter={() => setHoveredId(primary.id)}
            onMouseLeave={() => setHoveredId(null)}
            onFocus={() => setHoveredId(primary.id)}
            onBlur={() => setHoveredId(null)}
            title={
              isHybrid
                ? helper.isArmed
                  ? "Pulsa para cancelar el disparo armado"
                  : `${primary.isDjPro ? "[LIVE DJ PRO] " : ""}${primary.actionLabel} · ${primary.instruction}`
                : primary.instruction
            }
          >
            {primary.isDjPro && <span className="t8-live-orb-dj-badge">DJ PRO</span>}
            <svg
              className="t8-orb-ring"
              viewBox="0 0 70 70"
              aria-hidden="true"
            >
              <circle className="t8-orb-ring-bg" cx="35" cy="35" r={ringRadius} />
              <circle
                className="t8-orb-ring-fill"
                cx="35"
                cy="35"
                r={ringRadius}
                strokeDasharray={ringCircumference}
                strokeDashoffset={helper.isArmed ? 0 : ringDashOffset}
              />
            </svg>
            <span className="t8-orb-icon">
              {renderCategoryIcon(primary.category, compact ? 14 : 16)}
            </span>
            <span className="t8-orb-title">{primary.shortTitle}</span>
            <span className="t8-orb-meta">
              {helper.isArmed
                ? `⏱ ${stepsRemaining}p`
                : playing
                  ? `${helper.phraseBar}/${helper.phraseBars}`
                  : "PAUSA"}
            </span>
          </button>
        )}

        {renderSatellite(rightSat, "right")}
      </div>

      <div className="t8-live-orbs-detail">
        <span className="t8-live-orbs-caption" title={captionText}>
          {captionText}
        </span>
        {primary && !helper.feedback && (
          <span className="t8-live-orbs-hint">
            {helper.microCue && hoveredId === null
              ? helper.microCue
              : isHybrid
                ? helper.isArmed
                  ? "Pulsa el orbe central para cancelar"
                  : `Hazlo a mano o pulsa el orbe central (${primary.actionLabel})`
                : "Modo manual · toca otro orbe para explorar otra ruta"}
          </span>
        )}
      </div>

      <div className="t8-live-orbs-tools">
        {!helper.djProOpen && helper.openDjPro && (
          <button
            type="button"
            className="t8-orb-tool-btn is-dj-pro"
            onClick={helper.openDjPro}
            title="Abrir LIVE DJ directamente en modo PRO"
          >
            PRO
          </button>
        )}
        {helper.suggestionCount > 1 && (
          <button
            type="button"
            className="t8-orb-tool-btn"
            onClick={helper.nextIdea}
            title="Rotar a nuevas burbujas de ideas"
          >
            <RefreshCw size={13} />
          </button>
        )}
        {helper.canUndo && (
          <button
            type="button"
            className="t8-orb-tool-btn is-undo"
            onClick={helper.undoLastVariation}
            title="Volver al patrón anterior (Snap-back)"
          >
            <RotateCcw size={13} />
          </button>
        )}
        <button
          type="button"
          className="t8-orb-tool-btn"
          onClick={helper.exit}
          title="Cerrar Live Helper"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
};
