export const LIVE_JAM_TUTORIAL_STORAGE_KEY = "syntec_live_jam_tut_done";

export type TutorialTargetKey =
  | "presets"
  | "bd_machine"
  | "drift_morph"
  | "plocks"
  | "punch_xy"
  | "fx_seq"
  | "synths";

export interface LiveJamTutorialStep {
  id: number;
  target: TutorialTargetKey;
  title: string;
  instruction: string;
  demoHint: string;
}

export const LIVE_JAM_TUTORIAL_STEPS: readonly LiveJamTutorialStep[] = [
  {
    id: 1,
    target: "presets",
    title: "Arranca un groove al instante",
    instruction:
      "Haz clic en «Techno Rumble» (o en cualquier preset de JAM PRESETS) y pulsa ▶ PLAY. Escucharás al instante un ritmo moderno con bombo, acordes y sinte.",
    demoHint: "Carga Techno Rumble e inicia la reproducción",
  },
  {
    id: 2,
    target: "bd_machine",
    title: "Cambia el motor del Bass Drum",
    instruction:
      "El T-8 clásico siempre usaba el mismo bombo; ahora tienes 7 motores. Prueba FM PUNCH, HARD RUMBLE, MELODIC 808 o ZAP SUB mientras suena y escucha cómo cambia el carácter del golpe.",
    demoHint: "Cambia a FM PUNCH y dispara un golpe de prueba",
  },
  {
    id: 3,
    target: "drift_morph",
    title: "Dale vida al bombo con DRIFT y KIT MORPH",
    instruction:
      "Mueve DRIFT para añadir micro-variación orgánica en cada golpe y desliza KIT MORPH en la barra superior para transformar toda la batería en vivo.",
    demoHint: "Ajusta DRIFT al 45% y KIT MORPH al 48%",
  },
  {
    id: 4,
    target: "plocks",
    title: "Crea un golpe distinto con P-Locks",
    instruction:
      "Selecciona un paso (por ejemplo el 13 o el 16) y activa Lock Tune, Lock Drive, Lock Machine o Lock Note. Solo ese golpe sonará distinto sin cambiar el resto del patrón.",
    demoHint: "Aplica un P-Lock ZAP SUB con drive en el paso 16",
  },
  {
    id: 5,
    target: "punch_xy",
    title: "Dispara efectos en vivo con Pads y XY Pad",
    instruction:
      "Mantén pulsado un pad (o las teclas 1–8 del teclado) para crear cortes y drops al instante, y mueve el XY Pad para barrer frecuencia/velocidad (X) e intensidad (Y).",
    demoHint: "Dispara CRUSH con XY activo durante ~1 segundo",
  },
  {
    id: 6,
    target: "fx_seq",
    title: "Graba efectos en bucle con FX REC",
    instruction:
      "Pulsa ● FX REC mientras suena el ritmo para grabar tus pads en bucle, o haz clic directo en los pasos 13–16 de la pista FX para repetir un relleno automático en cada compás.",
    demoHint: "Estampa Stutter y Wash Out en los pasos 14–16 y activa FX SEQ",
  },
  {
    id: 7,
    target: "synths",
    title: "Mezcla los 2 sintes modernos",
    instruction:
      "Prueba los rellenos de 1 clic (Dub Stabs, House 9th, FM Arp o Hypnotic Pad) en SYNTH A y SYNTH B, y ajusta CUTOFF y SIDECHAIN para que bombeen junto al bombo.",
    demoHint: "Activa House 9th en Synth A y FM Arp en Synth B",
  },
] as const;

export interface LiveJamTutorialBarProps {
  stepIndex: number;
  completedSteps: boolean[];
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  onRunDemo: () => void;
  onRestart: () => void;
  onFinish: () => void;
  onClose: () => void;
}

export function LiveJamTutorialBar({
  stepIndex,
  completedSteps,
  onPrev,
  onNext,
  onJump,
  onRunDemo,
  onRestart,
  onFinish,
  onClose,
}: LiveJamTutorialBarProps) {
  const total = LIVE_JAM_TUTORIAL_STEPS.length;
  const step = LIVE_JAM_TUTORIAL_STEPS[stepIndex] ?? LIVE_JAM_TUTORIAL_STEPS[0];
  const isCompleted = Boolean(completedSteps[stepIndex]);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === total - 1;

  return (
    <aside className="lj-tut-bar" aria-label="Tutorial interactivo de Live Jam">
      <div className="lj-tut-top">
        <div className="lj-tut-meta">
          <span className="lj-tut-step-badge">
            PASO {step.id} / {total}
          </span>
          <strong className="lj-tut-title">{step.title}</strong>
          <span className={`lj-tut-status ${isCompleted ? "is-done" : ""}`}>
            {isCompleted ? "✓ ¡Paso completado!" : "Esperando tu acción..."}
          </span>
        </div>

        <div className="lj-tut-top-right">
          <div className="lj-tut-dots" role="tablist" aria-label="Pasos del tutorial">
            {LIVE_JAM_TUTORIAL_STEPS.map((s, idx) => {
              const done = Boolean(completedSteps[idx]);
              const active = idx === stepIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`lj-tut-dot ${active ? "is-active" : ""} ${done ? "is-done" : ""}`}
                  onClick={() => onJump(idx)}
                  title={`Ir al paso ${s.id}: ${s.title}`}
                >
                  {s.id}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="lj-tut-close"
            onClick={onClose}
            aria-label="Cerrar tutorial"
            title="Cerrar tutorial"
          >
            ×
          </button>
        </div>
      </div>

      <div className="lj-tut-body">
        <p className="lj-tut-desc">{step.instruction}</p>
        <div className="lj-tut-actions">
          <button
            type="button"
            className="lj-tut-btn"
            onClick={onPrev}
            disabled={isFirst}
          >
            ← Anterior
          </button>
          <button
            type="button"
            className="lj-tut-btn lj-tut-btn-demo"
            onClick={onRunDemo}
            title={step.demoHint}
          >
            ▶ Probar demo
          </button>
          {isLast ? (
            <>
              <button
                type="button"
                className="lj-tut-btn"
                onClick={onRestart}
              >
                ↺ Reiniciar
              </button>
              <button
                type="button"
                className="lj-tut-btn lj-tut-btn-primary"
                onClick={onFinish}
              >
                ✓ Finalizar
              </button>
            </>
          ) : (
            <button
              type="button"
              className="lj-tut-btn lj-tut-btn-primary"
              onClick={onNext}
            >
              Siguiente →
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
