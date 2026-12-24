import React, { useRef, useState } from "react";
import { PatternBank } from "../types/t8";
import { downloadBackupFile, parseBackupJson } from "../storage/backup";

interface BackupResetSectionProps {
  bank: PatternBank;
  onRestoreBank: (bank: PatternBank) => void;
  onFactoryReset: () => void;
  onBeforeMutate?: () => void;
}

type Feedback = { kind: "ok" | "error"; text: string } | null;

export const BackupResetSection: React.FC<BackupResetSectionProps> = ({
  bank,
  onRestoreBank,
  onFactoryReset,
  onBeforeMutate,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExport = () => {
    setConfirmReset(false);
    try {
      const fileName = downloadBackupFile(bank);
      setFeedback({ kind: "ok", text: `Backup exportado: ${fileName}` });
    } catch {
      setFeedback({ kind: "error", text: "No se pudo exportar el backup." });
    }
  };

  const handleImportClick = () => {
    setConfirmReset(false);
    inputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    let raw = "";
    try {
      raw = await file.text();
    } catch {
      setFeedback({ kind: "error", text: "No se pudo leer el archivo seleccionado." });
      return;
    }

    const parsed = parseBackupJson(raw);
    if (!parsed.ok) {
      setFeedback({ kind: "error", text: parsed.error });
      return;
    }

    onBeforeMutate?.();
    onRestoreBank(parsed.bank);
    setFeedback({ kind: "ok", text: "Backup importado correctamente." });
  };

  const handleResetClick = () => {
    setFeedback(null);
    setConfirmReset(true);
  };

  const handleCancelReset = () => {
    setConfirmReset(false);
    setFeedback({ kind: "ok", text: "Reset de fábrica cancelado." });
  };

  const handleConfirmReset = () => {
    onBeforeMutate?.();
    onFactoryReset();
    setConfirmReset(false);
    setFeedback({ kind: "ok", text: "Banco de fábrica restaurado." });
  };

  return (
    <section className="t8-backup-section" data-testid="t8-backup-section">
      <div className="t8-backup-head">
        <span className="t8-drawer-tag">BACKUP & RESET</span>
        <span className="t8-backup-copy">
          Exporta o importa el banco de 64 patrones, o restaura los presets de fábrica.
        </span>
      </div>

      <div className="t8-backup-actions">
        <button
          type="button"
          className="t8-desk-pill"
          data-testid="t8-export-backup"
          onClick={handleExport}
        >
          Exportar backup (.json)
        </button>
        <button
          type="button"
          className="t8-desk-pill"
          data-testid="t8-import-backup"
          onClick={handleImportClick}
        >
          Importar backup (.json)
        </button>
        <button
          type="button"
          className="t8-desk-pill t8-backup-danger"
          data-testid="t8-factory-reset"
          onClick={handleResetClick}
        >
          Restaurar de fábrica
        </button>
        <input
          ref={inputRef}
          className="t8-backup-file"
          data-testid="t8-import-input"
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            void handleFileChange(event);
          }}
        />
      </div>

      {confirmReset && (
        <div className="t8-backup-confirm" data-testid="t8-factory-reset-confirm" role="alertdialog">
          <p>
            Se perderán los cambios que no hayas exportado. Esta acción restaura los 64 patrones y
            los parámetros de fábrica.
          </p>
          <div className="t8-backup-actions">
            <button
              type="button"
              className="t8-desk-pill t8-backup-danger is-armed"
              data-testid="t8-factory-reset-yes"
              onClick={handleConfirmReset}
            >
              Confirmar reset de fábrica
            </button>
            <button
              type="button"
              className="t8-desk-pill"
              data-testid="t8-factory-reset-cancel"
              onClick={handleCancelReset}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <p
          className={`t8-backup-feedback ${feedback.kind === "error" ? "is-error" : "is-ok"}`}
          data-testid="t8-backup-feedback"
          role="status"
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
};
