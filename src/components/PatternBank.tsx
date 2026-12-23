import React, { useState } from "react";
import { createEmptyPattern, Pattern, PatternBank as BankType, patternCode } from "../types/t8";

interface PatternBankProps {
  bank: BankType;
  onSelectPattern: (index: number) => void;
  onReplacePattern: (index: number, pattern: Pattern) => void;
  onStatus: (msg: string) => void;
}

const BANKS = ["A", "B", "C", "D"] as const;

export const PatternBank: React.FC<PatternBankProps> = ({
  bank,
  onSelectPattern,
  onReplacePattern,
  onStatus,
}) => {
  const [bankPage, setBankPage] = useState<number>(() => Math.floor(bank.active_pattern / 16));
  const [clipboard, setClipboard] = useState<Pattern | null>(null);

  const active = bank.active_pattern;
  const activePat = bank.patterns[active];

  const handleCopy = () => {
    setClipboard(structuredClone(activePat));
    onStatus(`Copied pattern ${patternCode(active)}`);
  };

  const handlePaste = () => {
    if (!clipboard) return;
    const cloned = structuredClone(clipboard);
    cloned.name = `${clipboard.name} (Copy)`;
    onReplacePattern(active, cloned);
    onStatus(`Pasted into ${patternCode(active)}`);
  };

  const handleClear = () => {
    const empty = createEmptyPattern(`Pattern ${(active + 1).toString().padStart(2, "0")}`);
    empty.bpm = activePat.bpm;
    empty.kit = structuredClone(activePat.kit);
    empty.bass = structuredClone(activePat.bass);
    empty.fx = structuredClone(activePat.fx);
    onReplacePattern(active, empty);
    onStatus(`Cleared steps in ${patternCode(active)}`);
  };

  return (
    <div className="t8-pattern-bar">
      <div className="t8-bank-tabs">
        <span className="t8-section-tag">BANK</span>
        {BANKS.map((letter, bIdx) => (
          <button
            key={letter}
            className={`t8-chip ${bankPage === bIdx ? "is-active" : ""}`}
            onClick={() => setBankPage(bIdx)}
          >
            {letter}
          </button>
        ))}
      </div>

      <div className="t8-pattern-slots">
        {Array.from({ length: 16 }, (_, slot) => {
          const idx = bankPage * 16 + slot;
          const p = bank.patterns[idx];
          const hasData =
            p &&
            (p.drum_steps.some((row) => row.some((s) => s.active)) ||
              p.bass_steps.some((s) => s.active));
          return (
            <button
              key={idx}
              className={`t8-pat-btn ${idx === active ? "is-selected" : ""} ${hasData ? "has-data" : ""}`}
              onClick={() => onSelectPattern(idx)}
              title={`${patternCode(idx)} — ${p?.name ?? ""}`}
            >
              <span>{(slot + 1).toString().padStart(2, "0")}</span>
            </button>
          );
        })}
      </div>

      <div className="t8-pattern-actions">
        <span className="t8-pattern-name" title={activePat?.name}>
          {patternCode(active)} · {activePat?.name}
        </span>
        <button className="t8-chip" onClick={handleCopy} title="Copy current pattern">
          COPY
        </button>
        <button
          className="t8-chip"
          onClick={handlePaste}
          disabled={!clipboard}
          title="Paste copied pattern into current slot"
        >
          PASTE
        </button>
        <button className="t8-chip t8-chip--danger" onClick={handleClear} title="Clear steps in current pattern">
          CLEAR
        </button>
      </div>
    </div>
  );
};
