import React, { useMemo, useState } from "react";
import {
  getDifficultyMeta,
  getLesson,
  getSongsForStyle,
  NEXT_DIFFICULTY,
  TUTORIAL_CLASSIC_SONG_RECIPES,
  TUTORIAL_DIFFICULTIES,
  TUTORIAL_MODERN_SONG_RECIPES,
  TUTORIAL_SESSION_RECIPES,
  TUTORIAL_STYLE_RECIPES,
  TutorialDifficulty,
  TutorialLessonId,
  TutorialStyleId,
} from "./lessons";
import { TutorialArrow } from "./TutorialArrow";
import { TutorialController } from "./useTutorial";

interface TutorialHudProps {
  tutorial: TutorialController;
  compact: boolean;
  onExplorePresets: () => void;
  onUpgradeDifficulty?: () => void;
}

export const TutorialHud: React.FC<TutorialHudProps> = ({
  tutorial,
  compact,
  onExplorePresets,
  onUpgradeDifficulty,
}) => {
  if (tutorial.phase === "complete") {
    const activeDifficulty = tutorial.lesson?.difficulty ?? tutorial.difficulty;
    const nextDiff = NEXT_DIFFICULTY[activeDifficulty];
    const nextMeta = nextDiff ? getDifficultyMeta(nextDiff) : null;
    const nextStepCount =
      nextDiff && tutorial.lesson
        ? getLesson(tutorial.lesson.id, nextDiff).steps.length
        : nextMeta?.stepCount ?? 0;
    const canUpgrade = Boolean(
      nextMeta &&
        onUpgradeDifficulty &&
        (!tutorial.lesson || nextStepCount > tutorial.lesson.steps.length)
    );

    return (
      <div className="t8-tutorial-hud is-complete" role="status">
        <strong>¡Tu track está sonando!</strong>
        {canUpgrade && nextMeta && onUpgradeDifficulty && (
          <button
            type="button"
            className={`t8-tutorial-hud-btn is-upgrade is-diff-${nextMeta.id}`}
            data-tutorial-upgrade-difficulty={nextMeta.id}
            onClick={onUpgradeDifficulty}
          >
            {compact
              ? `Subir a ${nextMeta.label}`
              : `Subir a ${nextMeta.label} (${nextStepCount} pasos)`}
          </button>
        )}
        <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.continuePlaying}>
          Seguir tocando lo que armé
        </button>
        <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.tryAnotherStyle}>
          Probar otro estilo / canción
        </button>
        <button
          type="button"
          className="t8-tutorial-hud-btn"
          data-tutorial-explore-presets="true"
          onClick={onExplorePresets}
        >
          Explorar los presets
        </button>
      </div>
    );
  }

  if (!tutorial.step || !tutorial.lesson) return null;

  const diffMeta = getDifficultyMeta(tutorial.lesson.difficulty);
  const holdSecs = tutorial.holdRemaining ?? 0;
  const holdSoon = tutorial.holding && holdSecs > 0 && holdSecs <= 3;

  const holdLiveCopy = (() => {
    const nextCue = tutorial.step.holdNextCue;
    if (holdSoon && nextCue) {
      return compact
        ? `¡En ${holdSecs}s! Siguiente: ${nextCue}`
        : `¡Prepárate! En ${holdSecs}s cambiamos · Siguiente: ${nextCue}`;
    }
    if (compact) {
      return (
        tutorial.step.holdCompactInstruction ??
        tutorial.step.holdInstruction ??
        `Te cuento ${holdSecs}s…`
      );
    }
    const base = tutorial.step.holdInstruction ?? "Escucha el groove mientras te cuento el tiempo.";
    return `Te cuento ${holdSecs}s · ${base}`;
  })();

  const hudCopy = tutorial.confirming
    ? tutorial.step.confirmLabel
    : tutorial.holding
      ? holdLiveCopy
      : compact
        ? tutorial.focus?.compactInstruction ?? tutorial.step.compactInstruction
        : tutorial.focus?.instruction ?? tutorial.step.instruction;

  const hudTitle = tutorial.confirming
    ? tutorial.step.confirmLabel
    : tutorial.holding
      ? holdLiveCopy
      : tutorial.focus?.instruction ?? tutorial.step.instruction;

  return (
    <div
      className={`t8-tutorial-hud ${tutorial.confirming ? "is-confirm" : ""} ${
        tutorial.holding ? "is-hold" : ""
      } ${holdSoon ? "is-soon" : ""}`}
      role="status"
    >
      <span
        className={`t8-tutorial-diff-pill is-diff-${diffMeta.id}`}
        data-tutorial-hud-difficulty={diffMeta.id}
      >
        {diffMeta.shortLabel}
      </span>
      <span className="t8-tutorial-hud-step">
        {compact ? tutorial.step.title : `${tutorial.lesson.name} · ${tutorial.step.title}`}
      </span>
      {tutorial.holding && tutorial.holdRemaining !== null && (
        <span
          className={`t8-tutorial-hold-pill ${holdSoon ? "is-soon" : ""}`}
          data-tutorial-hold-remaining={tutorial.holdRemaining}
        >
          {holdSoon ? `⏱ ¡${tutorial.holdRemaining}s!` : `⏱ ${tutorial.holdRemaining}s`}
        </span>
      )}
      <span className="t8-tutorial-hud-copy" title={hudTitle}>
        {hudCopy}
      </span>
      {tutorial.holding ? (
        <button type="button" className="t8-tutorial-hud-btn is-primary" onClick={tutorial.skipCurrentStep}>
          {compact ? "Seguir" : "Continuar ahora"}
        </button>
      ) : (
        <button type="button" className="t8-tutorial-hud-btn is-primary" onClick={tutorial.applyCurrentStep}>
          Aplicar paso
        </button>
      )}
      <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.skipCurrentStep}>
        Saltar
      </button>
      <button type="button" className="t8-tutorial-hud-btn" onClick={tutorial.requestExit}>
        Salir
      </button>
      {tutorial.holding && (
        <div className="t8-tutorial-hold-bar" aria-hidden="true">
          <div
            className="t8-tutorial-hold-bar-fill"
            style={{ width: `${Math.round(tutorial.holdProgress * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
};

export { TutorialArrow };

interface TutorialSelectorProps {
  open: boolean;
  difficulty: TutorialDifficulty;
  onSelectDifficulty: (d: TutorialDifficulty) => void;
  onSelect: (id: TutorialLessonId, difficulty: TutorialDifficulty) => void;
  onClose: () => void;
}

export const TutorialSelector: React.FC<TutorialSelectorProps> = ({
  open,
  difficulty,
  onSelectDifficulty,
  onSelect,
  onClose,
}) => {
  const [category, setCategory] = useState<"styles" | "modern" | "classic" | "sessions">("styles");

  const styleNameById = useMemo(
    () =>
      new Map<TutorialStyleId, string>(
        TUTORIAL_STYLE_RECIPES.map((recipe) => [recipe.id as TutorialStyleId, recipe.name])
      ),
    []
  );

  if (!open) return null;

  const selectedDiffMeta = getDifficultyMeta(difficulty);
  const activeEntries =
    category === "modern"
      ? TUTORIAL_MODERN_SONG_RECIPES
      : category === "sessions"
        ? TUTORIAL_SESSION_RECIPES
        : TUTORIAL_CLASSIC_SONG_RECIPES;

  return (
    <div className="t8-tutorial-modal-root" role="dialog" aria-modal="true" aria-labelledby="t8-tutorial-style-title">
      <div className="t8-tutorial-modal t8-tutorial-selector">
        <div className="t8-tutorial-modal-head">
          <div className="t8-tutorial-modal-titles">
            <span className="t8-tutorial-modal-kicker">TUTORIAL · SYNTHESIS LAB</span>
            <h2 id="t8-tutorial-style-title">¿Qué estilo, canción o sesión quieres crear?</h2>
          </div>
          <button type="button" className="t8-desk-pill t8-tutorial-modal-close" onClick={onClose}>
            CLOSE
          </button>
        </div>

        <div className="t8-tutorial-diff-section">
          <div className="t8-tutorial-diff-bar" role="group" aria-label="Nivel de dificultad">
            {TUTORIAL_DIFFICULTIES.map((meta) => {
              const selected = meta.id === difficulty;
              const displaySteps =
                category === "sessions" ? meta.stepCount + 2 : meta.stepCount;
              return (
                <button
                  key={meta.id}
                  type="button"
                  className={`t8-tutorial-diff-btn is-diff-${meta.id} ${selected ? "is-selected" : ""}`}
                  data-tutorial-difficulty={meta.id}
                  aria-pressed={selected}
                  onClick={() => onSelectDifficulty(meta.id)}
                >
                  <span className="t8-tutorial-diff-btn-top">
                    <span className="t8-tutorial-diff-label">{meta.label}</span>
                    <span className="t8-tutorial-diff-steps">{displaySteps} pasos</span>
                  </span>
                  <span className="t8-tutorial-diff-scope">
                    {category === "sessions" && meta.id === "experto"
                      ? "Full Track + STUDIO"
                      : meta.scopeBadge}
                  </span>
                </button>
              );
            })}
          </div>
          <p className={`t8-tutorial-diff-summary is-diff-${selectedDiffMeta.id}`}>
            {selectedDiffMeta.summary}
          </p>
        </div>

        <div className="t8-tutorial-tabs" role="tablist" aria-label="Categoría de tutorial">
          <button
            type="button"
            role="tab"
            aria-selected={category === "styles"}
            className={`t8-tutorial-tab is-styles ${category === "styles" ? "is-active" : ""}`}
            data-tutorial-tab="styles"
            onClick={() => setCategory("styles")}
          >
            Estilos ({TUTORIAL_STYLE_RECIPES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "modern"}
            className={`t8-tutorial-tab is-modern ${category === "modern" ? "is-active" : ""}`}
            data-tutorial-tab="modern"
            onClick={() => setCategory("modern")}
          >
            DJs Actuales ({TUTORIAL_MODERN_SONG_RECIPES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "classic"}
            className={`t8-tutorial-tab is-classic ${category === "classic" ? "is-active" : ""}`}
            data-tutorial-tab="classic"
            onClick={() => setCategory("classic")}
          >
            Clásicos ({TUTORIAL_CLASSIC_SONG_RECIPES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === "sessions"}
            className={`t8-tutorial-tab is-sessions ${category === "sessions" ? "is-active" : ""}`}
            data-tutorial-tab="sessions"
            onClick={() => setCategory("sessions")}
          >
            Sesiones ({TUTORIAL_SESSION_RECIPES.length})
          </button>
        </div>

        {category === "styles" ? (
          <div className="t8-tutorial-style-grid" role="tabpanel">
            {TUTORIAL_STYLE_RECIPES.map((recipe) => {
              const { modern, classic } = getSongsForStyle(recipe.id as TutorialStyleId);
              const modernArtist = modern?.artist?.split(" (")[0] ?? modern?.name;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  className="t8-tutorial-style-card"
                  data-tutorial-style={recipe.id}
                  onClick={() => onSelect(recipe.id, difficulty)}
                >
                  <span className="t8-tutorial-style-top">
                    <span className="t8-tutorial-style-name">{recipe.name}</span>
                    <span className="t8-tutorial-style-bpm">{recipe.bpm} BPM</span>
                  </span>
                  <span className="t8-tutorial-style-blurb">{recipe.blurb}</span>
                  {(modern || classic) && (
                    <span className="t8-tutorial-style-hints">
                      {modern && (
                        <span className="t8-tutorial-style-hint is-modern">
                          DJ · {modernArtist}
                        </span>
                      )}
                      {classic && (
                        <span className="t8-tutorial-style-hint is-classic">
                          ♪ {classic.name}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="t8-tutorial-style-grid" role="tabpanel">
            {activeEntries.map((recipe) => {
              const styleName = styleNameById.get(recipe.styleId) ?? recipe.styleId;
              const eraClass =
                recipe.kind === "session"
                  ? "is-session"
                  : recipe.era === "modern"
                    ? "is-era-modern"
                    : "is-era-classic";
              return (
                <button
                  key={recipe.id}
                  type="button"
                  className={`t8-tutorial-style-card is-song ${eraClass}`}
                  data-tutorial-song={recipe.id}
                  onClick={() => onSelect(recipe.id, difficulty)}
                >
                  <span className="t8-tutorial-style-top">
                    <span className="t8-tutorial-style-name">{recipe.name}</span>
                    <span className="t8-tutorial-style-bpm">{recipe.bpm} BPM</span>
                  </span>
                  <span className="t8-tutorial-song-meta">
                    {recipe.artist && (
                      <span className="t8-tutorial-song-artist">{recipe.artist}</span>
                    )}
                    <span className="t8-tutorial-song-style-badge">{styleName}</span>
                    {recipe.sessionBadge && (
                      <span className="t8-tutorial-song-style-badge">
                        {recipe.sessionBadge}
                      </span>
                    )}
                  </span>
                  <span className="t8-tutorial-style-blurb">{recipe.blurb}</span>
                </button>
              );
            })}
          </div>
        )}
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
