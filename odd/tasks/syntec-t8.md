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

## Tasks

- [x] **T1** (`S1, S2, S6`, inline): Install Rustup + MSVC C++ Build Tools, initialize independent Git repo (`feat/syntec-t8`), scaffold Tauri v2 + `syntec-dsp` Cargo workspace + lock-free `cpal` audio engine — commit: `fa7945c` (Slice 1 boundary recorded: 1,268 authored lines including scaffold)
- [x] **T2** (`S4`, inline): Implement 6 real-time TR drum DSP voices (`BD`, `SD`, `TOM`, `HC`, `CH`, `OH` + choke) in `syntec-dsp` with deterministic unit tests — commit: `455faa5`
- [x] **T3** (`S4`, inline): Implement TB-303 acid bass synth DSP (PolyBLEP Saw/Square, resonant diode/ladder filter, Cutoff/Resonance/Decay/EnvMod, Accent, Slide) in `syntec-dsp` with unit tests — commit: `f3ba79b`
- [x] **T4** (`S5`, inline): Implement full TR-REC 32-step / 64-pattern sequencer (sub-steps, probability, velocity, slide, step loop, mute, shuffle, last step, KYBD trigger) + JSON persistence with unit tests — commit: `a2ee711`
- [ ] **T5** (`S5`, inline): Implement stereo FX Bus (Overdrive, tempo-synced Delay, Reverb, BD-keyed Sidechain) + offline `hound` WAV exporter in `syntec-dsp` with unit tests — commit: pending
- [ ] **T6** (`S3, S5`, inline): Build Tauri v2 IPC commands/events + faithful Roland AIRA Compact T-8 web faceplate UI (knobs, 16-pad grid, 32-step paging, KYBD, 64 patterns, FX controls, WAV export) — commit: pending
- [ ] **T7** (`S1-S6`, verify): Run full Rust/frontend test suites, Tauri build check, and visual/interactive verification of the app — commit: pending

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
