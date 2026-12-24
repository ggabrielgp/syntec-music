# Feature: Tutorial Difficulty Levels & Iconic Electronic Songs

Branch: `feat/tutorial-difficulty-songs`
Scope: Add 4 difficulty tiers (`facil`, `medio`, `alto`, `experto`) to every tutorial lesson, add 1 iconic replicated electronic song per style (8 songs total), and include those 8 songs in Presets.

## Specs

- **S1**: "agregues un nivel de dificultad a cada estilo del tutorial, tipo facil, medio, alto" + "mmm el alto que sea solo el panel, luego un experto donde incluya TODO + shapers". Four selectable difficulty levels (`Fácil`, `Medio`, `Alto`, `Experto`) apply to every tutorial lesson (all 8 styles and all 8 iconic songs).
- **S2**: "donde facil sea solo agregar sonidos para crear el estilo". Difficulty `facil` focuses strictly on placing the core rhythmic and bass sounds (4 steps: Play + BD, Backbeat, Hats/Perc, Bass 303) with no synth/FX knob configuration or Sound Shaper steps.
- **S3**: "medio tenga un poco mas de configuracion". Difficulty `medio` builds on `facil` by adding core Bass 303 filter/envelope configuration (`CUTOFF`, `RESO`, `DECAY`, `ENV MOD`) and FX (`DELAY`, `REVERB`) steps (6 steps total).
- **S4**: "alto tenga variantes de los sonidos" + "el alto que sea solo el panel". Difficulty `alto` stays 100% on the front hardware panel (never opening the lower drawer) and adds front-panel drum/bass sculpting knobs (`TUNE`, `DECAY`, `PITCH`) plus sound/pattern variants (extra accents, slides, syncopated percussion hits) (8 steps total).
- **S5**: "luego un experto donde incluya TODO + shapers". Difficulty `experto` includes all `alto` steps plus lower-drawer **Sound Shapers** steps (drum models `TR-909`/`TR-808`/`TR-606`, Bass `303 SAW`/`303 SQR`, `tON1`/`tON2`, `CLAP`/`NOISE TOM`/`HIGH TOM`, `Overdrive`, `Sidechain`, `Delay Sync`, shaper tone parameters, shuffle/sub-step nuances) with live guidance and working step-apply mutations (10 steps total).
- **S6**: "ademas de cada estilo, agrega una cancion popular de electronica replicada en el syntec que con el tutorial la podamos crear" + "1 canción icónica por cada estilo (8 canciones)". Provide 8 iconic electronic songs — 1 paired to each of the 8 styles — playable and buildable step-by-step in the tutorial across all 4 difficulty levels.
- **S7**: "Sí, incluirlas también en Presets". Include all 8 replicated iconic electronic songs in `T8_PRESETS` and display them cleanly in the Presets tab of `StudioMenuDrawer` so users can audition them immediately.
- **S8**: "Y si incluye hard techno". Add **Hard Techno** (`hard-techno`, 150 BPM) as a 9th style across tutorial recipes (all 4 difficulty levels) and Presets, paired with a Classic Hard Techno track (**Underworld — *Born Slippy .NUXX***) and Modern DJ track (**Sara Landry — *Legacy***).
- **S9**: "en classic, prefiere fisher. en synthwave prefiere rufus innerbloom. el resto dejalo asi." Add 9 Modern DJ iconic tracks (1 per style, each with 4 difficulty tiers and Presets): KI/KI (*5 Mins of Acid*), FISHER (*Losing It*), Gesaffelstein (*Pursuit*), Chase & Status (*Baddadan*), Stephan Bodzin (*Singularity*), Charlotte de Witte (*Doppler*), Boris Brejcha (*Purple Noise*), RÜFÜS DU SOL (*Innerbloom*), and Sara Landry (*Legacy*).
- **S10**: "Y si deja al usuario seleccionar Clasicos o djs actuales." Let users switch cleanly between **Clásicos** and **DJs Actuales** (alongside **Estilos**) in both the Tutorial selector and the Presets tab.

## Tasks

- [x] **T1** (`S1-S6`) [inline] Create `src/tutorial/recipes.ts` and refactor `src/tutorial/lessons.ts` with 4-tier difficulty builder (`facil`, `medio`, `alto`, `experto`), expanded front-panel & Sound Shaper targets, all 8 styles, and 8 paired iconic electronic songs — commit: `be16bed` (slice boundary: full 16-recipe dataset + difficulty builder)
- [x] **T2** (`S6-S7`) [worker] Add the 8 replicated iconic electronic song presets to `src/presets/t8Presets.ts` and render Styles + Iconic Songs groups in `src/components/StudioMenuDrawer.tsx` — commit: `578fc0c`
- [x] **T3** (`S1-S5`) [worker] Wire difficulty state, front-panel drum/bass knob targets, accent/slide variants, and Sound Shaper interactive targets/auto-open across `src/tutorial/focus.ts`, `src/tutorial/useTutorial.ts`, `src/App.tsx`, and `src/components/StudioMenuDrawer.tsx` — commit: `60689b7`
- [x] **T4** (`S1-S7`) [worker] Upgrade `src/tutorial/TutorialUI.tsx` and `src/styles/t8.css` with 4-level difficulty selector, Estilos / Canciones Icónicas tabs, HUD difficulty badge, level-up CTA, and verify via `pnpm build` and live browser checks — commit: `8a675b6` (feature complete; total 4 work-unit commits on `feat/tutorial-difficulty-songs`: `be16bed`, `578fc0c`, `60689b7`, `8a675b6`)
- [x] **T5** (`S8-S9`) [worker] Add `hard-techno` style + `song-born-slippy` classic + `src/tutorial/modernSongs.ts` (all 9 Modern DJ songs with 4 difficulty levels) and `era: "classic" | "modern"` model in `src/tutorial/lessons.ts` & `src/tutorial/recipes.ts` — commit: `7397a6d` (slice boundary: 11 new 4-tier recipes)
- [x] **T6** (`S8-S10`) [worker] Add Hard Techno style preset + all 9 Classic & 9 Modern DJ song presets to `src/presets/t8Presets.ts` and add Estilos / Clásicos / DJs Actuales selection in `src/components/StudioMenuDrawer.tsx` — commit: `caa59f2`
- [x] **T7** (`S8-S10`) [worker] Upgrade `src/tutorial/TutorialUI.tsx` and `src/styles/t8.css` so users can select Estilos (9), Clásicos (9), or DJs Actuales (9) in the tutorial and Presets filter bar; verify with `pnpm build` and live browser — commit: `dc76614` (all 7 work-unit commits complete on `feat/tutorial-difficulty-songs`: `be16bed`, `578fc0c`, `60689b7`, `8a675b6`, `7397a6d`, `caa59f2`, `dc76614`)

## Log

- **L1** (2026-12-24): "y quiero que en el tutorial agregues un nivel de dificultad a cada estilo del tutorial, tipo facil, medio, alto, donde facil sea solo agregar sonidos para crear el estilo, medio tenga un poco mas de configuracion y alto tenga variantes de los sonidos... ademas de cada estilo, agrega una cancion popular de electronica replicada en el syntec que con el tutorial la podamos crear"
- **L2** (2026-12-24): User clarification answers:
  1. Canciones: "1 canción icónica por cada estilo (8 canciones)"
  2. Nivel Alto: "mmm el alto que sea solo el panel, luego un experto donde incluya TODO + shapers"
  3. Presets: "Sí, incluirlas también en Presets"
- **L3** (2026-12-24): User expansion request: "quiero que incluyas canciones mas iconicas por lo menos para mi, por ej en minimal es bueno boris brejcha seria bueno tener un tema de el ahi, algo mas hard puede ser charlotte de witter, ki/ki, sara landry.... Y asi, djs actuales. prepara la recomendaciones y luego vemos" -> Approved: "en classic, prefiere fisher. en synthwave prefiere rufus innerbloom. el resto dejalo asi. Y si deja al usuario seleccionar Clasicos o djs actuales. Y si incluye hard techno"
