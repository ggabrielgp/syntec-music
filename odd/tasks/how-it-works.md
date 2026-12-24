# Feature: Modo «¿Cómo funciona?» (Inspector interactivo del panel frontal)
Branch: working tree (no commit requested)
Status: done

## Specs

- **S1 (Entry point & mode toggle):** Add a «¿CÓMO FUNCIONA?» control in the top utility bar of the SYNTEC T-8 app (`src/App.tsx`) alongside `TUTORIAL`. Clicking it toggles an interactive inspect mode on the front panel. Entering it cleanly closes/dismisses any active interactive tutorial; opening `TUTORIAL` or running bank backup/restore/reset cleanly exits «¿Cómo funciona?». Pressing `Escape` also exits.
- **S2 (Full front-panel click inspection):** While «¿Cómo funciona?» mode is active, clicking any front-panel control — every knob (`VOLUME`, `TEMPO / VALUE`, `BD` `LEVEL`/`TUNE`/`DECAY`, `SD` `LEVEL`/`TUNE`/`DECAY`, `HC/TOM` `LEVEL`/`TUNE`, `CH/OH` `LEVEL`/`DECAY`, `BASS` `LEVEL`/`CUTOFF`/`PITCH`/`RESO`/`DECAY`/`ENV MOD`, `DELAY`, `REVERB`), every button (`SHIFT`, `PATTERN`/`STEP LOOP`, `PLAY`, `REC`, `BASS DRUM`, `SNARE DRUM`, `HAND CLAP`, `TOM`, `CLOSED HIHAT`, `OPEN HIHAT`, `BASS`, `KYBD`, `ACCENT`), the 16 step keys (`1–16`), and the `SHIFT` row labels/sublabels (`EXIT`, `ENTER`, `SHUFFLE`, `LAST`, `STEP`, `1-16`, `17-32`, `FILL`, `TRG`, `PTN`, `RANDOM`, `RHYTHM`, `BASS`, `PTN CLEAR`, `ALL`, `INST`, `DELAY`, `REVERB`, `MENU`, `WRITE`) — intercepts the interaction without dragging knobs or editing the user's pattern, highlights the selected control, and opens an explanation card in neutral Spanish.
- **S3 (Before / After audible example on a simple track):** Every inspectable front-panel control in `src/howItWorks/catalog.ts` provides plain-language Spanish explanation (`summary`, `howToUse`), a simple demo title, listening cues (`beforeHint`, `afterHint`), and a deterministic `buildDemo()` returning a normalized `{ before: Pattern, after: Pattern, bpm: number }` pair on a minimal, easy-to-hear track where `before` and `after` genuinely differ audibly (for example, `STEP 1-16 / 17-32` compares a 16-step single-bar loop on page 0 vs a 32-step two-bar loop with an unmistakable bar-2 fill shown on page 1). The card lets the user toggle **Antes** (without the effect/feature), **Después** (with the effect/feature), and **Parar**, loading the demo into the live engine and starting playback on Antes/Después click.
- **S4 (Non-destructive snapshot & restore):** Entering «¿Cómo funciona?» (or before loading the first demo) captures a deep in-memory snapshot of the user's active pattern, `patternIndex`, `bpm`, `playing` state, and front-panel UI state (`selectedTrack`, `col4Track`, `col5Track`, `page`, `deckMode`, `accentMode`, `shiftHeld`, `recMode`). Exiting «¿Cómo funciona?» always restores the exact original pattern, BPM, playback state, and deck UI state without touching persisted bank storage.
- **S5 (Zero regression when inactive):** When «¿Cómo funciona?» mode is inactive, normal knob dragging, wheel/double-click, step toggling, right-click step editing, Shift combos, playback, and the existing interactive `TUTORIAL` behave identically with no extra interception.
- **S6 (Automated tests & build):** Add unit tests in `scripts/test-how-it-works.ts` (using `node:test` + `node:assert/strict`) verifying every catalog entry has non-empty Spanish metadata, valid normalized 6×32/32-step `before` and `after` patterns, audible/structural difference between `before` and `after`, and deep snapshot/restore immutability. Both `node --test scripts/test-how-it-works.ts` and `pnpm build` (`tsc && vite build`) pass cleanly.

## Tasks

- [ ] **T1** (`S1-S6`) — Implement `src/howItWorks/` (`catalog.ts`, `useHowItWorks.ts`, `HowItWorksUI.tsx`), wire front-panel `data-howitworks` interception & top-bar button in `src/App.tsx`, style in `src/styles/t8.css`, and add unit tests in `scripts/test-how-it-works.ts`. Route: `gentle-ai-worker`.

## Log

- **L1 (user request verbatim):** "mmm me cuesta entenderlo. Sera bueno si agregamos un apartado de ¿Como funciona? y al clickearlo seleccionamos uno de los botones o perillas de la interfaz y nos da un ejemplo de uso en una pista sencilla ?"
- **L2 (user design decisions via ask_user_question):**
  1. Dónde viviría: "En la app SYNTEC T-8 (Recomendado)"
  2. Tipo de ejemplo: "Pista sencilla con Antes / Después (Recomendado)"
  3. Alcance inicial: "Todo el panel frontal (Recomendado)"
