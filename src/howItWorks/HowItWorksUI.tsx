import React from "react";
import { HelpCircle, Play, Square, X } from "lucide-react";
import { HowItWorksController } from "./useHowItWorks";

interface HowItWorksHudProps {
  controller: HowItWorksController;
  compact: boolean;
}

export const HowItWorksHud: React.FC<HowItWorksHudProps> = ({ controller, compact }) => {
  return (
    <div className="t8-hiw-hud" role="status">
      <span className="t8-hiw-hud-badge">
        <HelpCircle size={11} /> ¿CÓMO FUNCIONA?
      </span>
      <span className="t8-hiw-hud-copy">
        {controller.selectedItem
          ? compact
            ? controller.selectedItem.label
            : `Inspeccionando ${controller.selectedItem.label} · Haz clic en otro control o escucha Antes / Después`
          : compact
            ? "Haz clic en cualquier perilla o botón"
            : "Haz clic en cualquier botón, perilla o tecla del panel para ver qué hace y escucharlo"}
      </span>
      <button type="button" className="t8-hiw-hud-exit" onClick={controller.exit}>
        {compact ? "Salir" : "Salir y restaurar"}
      </button>
    </div>
  );
};

interface HowItWorksPanelProps {
  controller: HowItWorksController;
}

export const HowItWorksPanel: React.FC<HowItWorksPanelProps> = ({ controller }) => {
  if (!controller.active) return null;

  const item = controller.selectedItem;

  return (
    <aside
      className="t8-hiw-panel"
      role="region"
      aria-label="Inspector ¿Cómo funciona?"
      data-howitworks-panel="true"
    >
      {!item ? (
        <div className="t8-hiw-empty">
          <div className="t8-hiw-empty-text">
            <strong>Modo inspección activo.</strong> Haz clic en cualquier perilla, botón, tecla de paso (1–16) o etiqueta SHIFT del SYNTEC T-8 para escuchar un ejemplo de <em>Antes / Después</em> sin modificar tu patrón.
          </div>
          <button
            type="button"
            className="t8-hiw-close"
            onClick={controller.exit}
            title="Salir del modo ¿Cómo funciona? (Esc)"
            aria-label="Salir del modo ¿Cómo funciona?"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="t8-hiw-card">
          <div className="t8-hiw-card-head">
            <div className="t8-hiw-card-titles">
              <span className="t8-hiw-cat">{item.category}</span>
              <h3 className="t8-hiw-title">{item.label}</h3>
            </div>
            <div className="t8-hiw-actions">
              <button
                type="button"
                className={`t8-hiw-demo-btn is-before ${controller.variant === "before" ? "is-playing" : ""}`}
                data-howitworks-play="before"
                onClick={() => controller.playVariant("before")}
              >
                <Play size={11} /> Antes
              </button>
              <button
                type="button"
                className={`t8-hiw-demo-btn is-after ${controller.variant === "after" ? "is-playing" : ""}`}
                data-howitworks-play="after"
                onClick={() => controller.playVariant("after")}
              >
                <Play size={11} /> Después
              </button>
              <button
                type="button"
                className="t8-hiw-demo-btn is-stop"
                data-howitworks-stop="true"
                disabled={controller.variant === null}
                onClick={controller.stopDemo}
              >
                <Square size={10} /> Parar
              </button>
              <button
                type="button"
                className="t8-hiw-close"
                onClick={controller.exit}
                title="Salir y restaurar patrón original (Esc)"
                aria-label="Salir y restaurar patrón original"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="t8-hiw-body">
            <div className="t8-hiw-copy">
              <p className="t8-hiw-summary">{item.summary}</p>
              <p className="t8-hiw-tip">
                <strong>Cómo usarlo:</strong> {item.howToUse}
              </p>
            </div>

            <div className="t8-hiw-compare">
              <div className={`t8-hiw-cue ${controller.variant === "before" ? "is-active" : ""}`}>
                <span className="t8-hiw-cue-tag">ANTES · {item.beforeLabel}</span>
                <span className="t8-hiw-cue-text">{item.beforeHint}</span>
              </div>
              <div className={`t8-hiw-cue is-after ${controller.variant === "after" ? "is-active" : ""}`}>
                <span className="t8-hiw-cue-tag">DESPUÉS · {item.afterLabel}</span>
                <span className="t8-hiw-cue-text">{item.afterHint}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
