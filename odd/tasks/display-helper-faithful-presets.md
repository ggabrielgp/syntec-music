# Feature: LED Display (?) Helper & Ultra-Faithful Modern DJ Presets

Branch: `feat/display-helper-and-faithful-presets`
Scope: Add a subtle `(?)` helper button directly above the red 14-segment LED display that decodes any current or recently flashed abbreviation into plain Spanish (plus a quick glossary), and upgrade all 9 Modern DJ presets & recipes to exact studio BPM, key, 32-step phrasing, ties/slides, mix/pan/sends, and live Motion Recording automation.

## Specs

- **S1**: "me gustaria que haya un helper tipo (?) arriba de la pantallita para cuando aparezcan mensajes que son abreviados que un usuario normal pueda apretar ahi y entender lo que quiere decir la pantallita..." Add a compact `(?)` helper button positioned directly above the red LED display (`Display7Seg`), opening a clean Portal popover (unclipped in 3D view & mobile) that explains the current LED display value in plain Spanish.
- **S2**: Because many T-8 display abbreviations flash briefly (~1s) before returning to BPM, remember the last non-BPM abbreviated message shown so clicking `(?)` right after a flash still explains what just appeared, plus offer a compact expandable glossary of all T-8 LED codes (`d.Snd`, `r.Snd`, `b.ACC`, `b.SLd`, `r.ACC`, `Od.On`, `SAw`/`Sqr`, `SC`, `rLod`/`rLdr`/`rLdb`, `bAn.1..4`, `R.RHY`, `CL.AL`, `SH.*`, `P.*`, `v.*`, `1-2..FLAn`, `n.tIE`, `St.*`, `tr.*`, `1-32..1-1`, etc.).
- **S3**: "haz que los presets que son de djs nuevos sean mas fidedignos 100% igual al track original pero obviamente llevado a nuestro syntec". Upgrade all 9 Modern DJ songs/presets (`KI/KI — 5 Mins of Acid`, `FISHER — Losing It`, `Gesaffelstein — Pursuit`, `Chase & Status — Baddadan`, `Stephan Bodzin — Singularity`, `Charlotte de Witte — Doppler`, `Boris Brejcha — Purple Noise`, `RÜFÜS DU SOL — Innerbloom`, `Sara Landry — Legacy`) to exact verified original BPM & musical key, full 32-step (2-bar) arrangement via `presetExtension`, authentic ties/slides/accents/sub-steps, studio mix/pan/sends, two-phase sidechain, and live `motionSteps` filter/FX automation while keeping 16-step Tutorial lessons synchronized with Bar 1.

## Tasks

- [x] **T1** (`S1-S2`) [worker] Create `src/panel/displayCodeHelp.ts`, add `(?)` helper + last-flash memory + Portal popover/glossary in `src/components/Display7Seg.tsx`, and style cleanly in `src/styles/t8.css` — commit: `49e8c76` (slice boundary: full LED code decoder + glossary + Portal popover)
- [x] **T2** (`S3`) [worker] Extend `LessonRecipe` / `buildPatternFromRecipe` in `src/tutorial/lessons.ts` with `tie` + `presetExtension` (32-step + `motionSteps` + `rhythmAccentSteps`), and upgrade all 9 Modern DJ tracks in `src/tutorial/modernSongs.ts` and `src/presets/t8Presets.ts` to exact studio BPM, key, 32-step musical patterns, and live Motion Recording — commit: `9a5ca8a` (verified via `pnpm build` + live browser checks)

## Log

- **L1** (2026-12-24): "me gustaria que haya un helper tipo (?) arriba de la pantallita para cuando aparezcan mensajes que son abreviados que un usuario normal pueda apretar ahi y entender lo que quiere decir la pantallita..."
- **L2** (2026-12-24): "Reintenta y ademas, haz que los presets que son de djs nuevos sean mas fidedignos 100% igual al track original pero obviamente llevado a nuestro syntec"
