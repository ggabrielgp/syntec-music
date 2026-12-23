# Syntec T-8 — Digital Roland AIRA Compact T-8 Beat Machine
Branch: `feat/syntec-t8` | Delivery strategy: `ask-on-risk` | Forecast: ~3,200 authored lines (6 slices)
Stack: Rust + Tauri v2 + `syntec-dsp` (pure real-time DSP) + `cpal` (WASAPI lock-free) + `hound` (WAV export) + React/TS faceplate UI

## Specs

- **S1**: "quiero hacer una app en rust que sirva para usar Roland AIRA Compact T-8, pero digitalmente, es decir podemos usarlo para lo mismo, mismos sonidos, pero a traves de esta app :)"
- **S2**: Mode: "Standalone (sin hardware físico)" — runs standalone on desktop without physical T-8 hardware.
- **S3**: UI: "Tauri (audio en Rust + UI web)" — native Rust audio backend with a web-based T-8 hardware faceplate UI (knobs, 16 step pads, 1–16 / 17–32 page toggle, track selectors, KYBD mode, pattern bank, FX, WAV export).
- **S4**: Sound engine: "Síntesis DSP pura en tiempo real" — zero external sample dependencies; real-time Rust DSP synthesis for the 6 TR-heritage drum tracks (`BD`, `SD`, `TOM`, `HC`, `CH`, `OH` with CH→OH choke) and the `BASS` TB-303 synth track (Saw/Square, Pitch, Cutoff, Resonance, Decay, Env Mod, Accent, Slide).
- **S5**: Full T-8 parity scope: "Paridad completa del T-8" — 32 steps per pattern (2 pages of 16), 64 user patterns (persisted locally), TR-REC step sequencer + live KYBD play/rec, Sub-steps (flam/ratchet), Probability (0–100%), Velocity/Accent, Slide, Step Loop, Mute, Shuffle/Swing, Last Step, Overdrive, Delay, Reverb, Sidechain compressor (keyed from BD), and offline WAV export.
- **S6**: Toolchain & repo setup: "Rustup + MSVC Build Tools (Recomendado)" and "Repo Git independiente (Recomendado)" inside `C:/Code/pi-sonterdev/syntec-music`.
- **S7**: Real T-8 Sound Shapers & Sidechain Source (per official manual v1.02): BD Attack (`0–255`), SD Snappy (`0–255`), TOM Color + `tON1/tON2`, HC alternate voices (`Hand Clap` / `Noise Tom` / `High Tom`), per-track `GAIn` (`0–200`), per-track `OdLv` overdrive send, selectable Sidechain Source (`BD/SD/HC/TOM/CH/OH`), and digital `MIX IN` external audio bus routed through Sidechain & Master FX.
- **S8**: Real T-8 Sequencer Parity: independent `rhythm_last_step` & `bass_last_step` (polyrhythms), tactile `STEP LOOP` (loops drums while bass continues), real `FILL TRG` / `FILL PTN` (plays fill pattern at end of bar and returns), `PATTERN CHAIN`, Master Probability, and `MOTION` knob automation recording/playback.
- **S9**: Multi-track Mixer & Studio Menu UI: 7-track visual Mixer (`LEVEL`, `GAIN`, `PAN`, `DLY`, `REV`, `OD`, `MUTE` + 7×16 multi-track step matrix), `SOUND`, `SONG/FILL/MIX IN` tabs, and direct hardware gestures (`REC` motion recording, `SHIFT + FILL TRG/PTN`, `STEP LOOP` hold).
- **S10**: Publishable Web Version: compile pure Rust `syntec-dsp` to WebAssembly (`crates/syntec-wasm`) running inside a real-time Web Audio `AudioWorklet`, with `localStorage` 64-pattern persistence, browser WAV export download, and static hosting config (`pnpm build:web`).

## Tasks

- [x] **T1** (`S1, S2, S6`, inline): Install Rustup + MSVC C++ Build Tools, initialize independent Git repo (`feat/syntec-t8`), scaffold Tauri v2 + `syntec-dsp` Cargo workspace + lock-free `cpal` audio engine — commit: `fa7945c` (Slice 1 boundary recorded: 1,268 authored lines including scaffold)
- [x] **T2** (`S4`, inline): Implement 6 real-time TR drum DSP voices (`BD`, `SD`, `TOM`, `HC`, `CH`, `OH` + choke) in `syntec-dsp` with deterministic unit tests — commit: `455faa5`
- [x] **T3** (`S4`, inline): Implement TB-303 acid bass synth DSP (PolyBLEP Saw/Square, resonant diode/ladder filter, Cutoff/Resonance/Decay/EnvMod, Accent, Slide) in `syntec-dsp` with unit tests — commit: `f3ba79b`
- [x] **T4** (`S5`, inline): Implement full TR-REC 32-step / 64-pattern sequencer (sub-steps, probability, velocity, slide, step loop, mute, shuffle, last step, KYBD trigger) + JSON persistence with unit tests — commit: `a2ee711`
- [x] **T5** (`S5`, inline): Implement stereo FX Bus (Overdrive, tempo-synced Delay, Reverb, BD-keyed Sidechain) + offline `hound` WAV exporter in `syntec-dsp` with unit tests — commit: `c1fc8fb`
- [x] **T6** (`S3, S5`, inline): Build Tauri v2 IPC commands/events + faithful Roland AIRA Compact T-8 web faceplate UI (knobs, 16-pad grid, 32-step paging, KYBD, 64 patterns, FX controls, WAV export) — commit: `a48877d`
- [x] **T7** (`S1-S6`, verify): Run full Rust/frontend test suites, Tauri build check, and visual/interactive verification of the app — verified: `cargo test --workspace` (23/23 ok, 0.23s), `cargo build --manifest-path src-tauri/Cargo.toml` (`target/debug/syntec-music.exe` 14M ok), `pnpm build` (`tsc && vite build` ok)
- [x] **T8** (`S7`, inline): Implement T-8 v1.02 Sound Shapers (`BD Attack`, `SD Snappy`, `TOM Color/tON1-2`, `HC Clap/NoiseTom/HighTom`), per-track `Gain`/`Overdrive`, selectable `Sidechain Source`, and `MIX IN` stereo buffer in `syntec-dsp` with unit tests — commit: `ea3d3e5`
- [x] **T9** (`S8`, inline): Implement independent Rhythm/Bass `Last Step`, real `Step Loop` (drums only), `Fill TRG/PTN`, `Pattern Chain`, Master Probability, and smoothed `Motion` automation in `syntec-dsp` with unit tests — commit: `ea3d3e5` (28/28 tests passing)
- [x] **T10** (`S9`, inline): Build tabbed `MIXER / STEP / SOUND / SONG+MIX IN` studio drawer (with 7×16 multi-track matrix) and wire real T-8 hardware gestures (`MOTION REC`, `STEP LOOP`, `FILL`) in React UI + Tauri IPC — commit: `0081cac`
- [x] **T11** (`S10`, inline): Create `crates/syntec-wasm` + Web Audio `AudioWorklet` engine + browser storage/WAV export so Syntec T-8 runs natively in any web browser and deploys statically — verified: `public/wasm/syntec_wasm_bg.wasm` (438 KB optimized) + `dist/` ready for Vercel/Cloudflare Pages
- [x] **T12** (`S7-S10`, verify): Run full verification (`cargo test --workspace`, `wasm-pack` / WASM build, `cargo build` Tauri, `pnpm build`) — verified: 28/28 Rust tests (0.20s), 438 KB WASM build (18.55s), 15M Tauri desktop build (6.96s), `pnpm build` 0 TS errors (1.47s)

## Log

- **L1 (2026-12-23)**: User request: "si, quiero hacer una app en rust que sirva para usar Roland AIRA Compact T-8, pero digitalmente, es decir podemos usarlo para lo mismo, mismos sonidos, pero a traves de esta app :)"
- **L2 (2026-12-23)**: Product discovery answers:
  1. Modo de uso: "Standalone (sin hardware físico)"
  2. Interfaz: "Tauri (audio en Rust + UI web)"
  3. Motor de sonido: "Síntesis DSP pura en tiempo real"
  4. Alcance V1: "Paridad completa del T-8"
- **L3 (2026-12-23)**: Architecture & setup approval (after `syntec-t8-arch` diagram):
  1. Toolchain Rust: "Rustup + MSVC Build Tools (Recomendado)"
  2. Repo Git: "Repo Git independiente (Recomendado)"
  3. Arranque: "Sí, empezar ahora" (6 incremental slices approved)
- **L4 (2026-12-23)**: Execution & verification evidence:
  - Installed `Rustlang.Rustup` 1.29.3 (`rustc 1.100.1` / `cargo 1.100.1`) and `Microsoft.VisualStudio.2022.BuildTools` 17.14.47 (C++ workload).
  - Subagent writer delegation (`gentle-ai-worker`) blocked by Pi Git-root guard after `git init` in `syntec-music`; completed T4-T6 cleanly inline.
  - Work-unit commits on `feat/syntec-t8`: `fa7945c` (T1), `455faa5` (T2), `f3ba79b` (T3), `a2ee711` (T4), `c1fc8fb` (T5), `a48877d` (T6).
  - Full checks passed: `cargo test --workspace` (23 passed, 0 failed, 0.23s), `cargo build --manifest-path src-tauri/Cargo.toml` (14M desktop binary built), `pnpm build` (0 TS errors, built in 1.99s).
  - Risk: item 4 (lock-free SPSC ring buffer & real-time WASAPI audio callback thread in `src-tauri/src/audio.rs`).
- **L5 (2026-12-23)**: User asked for web deployability + official Roland T-8 manual audit and approved option 1 ("dale con el 1"): full real T-8 v1.02 parity first (T8–T10), then publishable Web WASM + AudioWorklet version (T11–T12).
