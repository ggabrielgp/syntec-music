# SYNTEC T-8 — Digital Roland AIRA Compact T-8 Beat Machine

Standalone Rust + Tauri v2 digital groovebox inspired by the **Roland AIRA Compact T-8**, powered by a pure real-time Rust DSP engine (`syntec-dsp`) with lock-free WASAPI audio output (`cpal` + `rtrb`).

## Features

- **6 Real-Time TR Drum Voices** (`BD`, `SD`, `TOM`, `HC`, `CH`, `OH`) with switchable `TR-909` / `TR-808` / `TR-606` character models, authentic `CH → OH` hi-hat choke, per-track Level/Tune/Decay/Tone/Pan/Delay/Reverb sends, and Mute.
- **TB-303 Acid Bass Synth**: Band-limited PolyBLEP Saw/Square oscillator, 2x-oversampled resonant diode/ladder filter, Cutoff, Resonance, Env Mod, Decay, Accent circuit, exponential ~55 ms legato Slide, and integrated Drive.
- **Full TR-REC Sequencer**: Up to 32 steps (2 pages of 16), 64 persistent JSON patterns (4 banks A–D × 16 slots, with factory Acid 303 & Electro 808 presets), Sub-steps (`OFF`, `FLAM`, `2X`, `3X`, `4X`), Probability (`0–100%`), Velocity, Accent, Slide, Shuffle/Swing, Last Step, and live Step Loop stutter (`2 / 4 / 8`).
- **Live KYBD Mode**: Play the TB-303 live with mouse or PC keyboard (`A W S E D F T G Y H U J K`, `Z`/`X` octave shift, optional `STEP WRITE` entry).
- **Stereo Master & Send FX**: Overdrive, tempo-synced stereo ping-pong Delay, stereo Freeverb Reverb, and BD-keyed Sidechain Compressor.
- **Offline WAV Export**: Deterministic 16-bit stereo PCM WAV rendering (`1 / 2 / 4 / 8` bars + FX tail).

## Quick Start

```bash
# Run desktop app (live audio + T-8 UI)
pnpm tauri dev

# Run all Rust DSP & workspace tests
cargo test --workspace

# Build frontend production bundle
pnpm build

# Build standalone desktop installer
pnpm tauri build
```

## Shortcuts

- `Space` — Play / Stop
- `Drag Knob Vertically` — Adjust (`Shift` for fine precision, `Double-Click` to reset, `Scroll` to nudge)
- `Right-Click Step Pad` — Focus step in the inspector without toggling it
- `A W S E D F T G Y H U J K` (in `KYBD` mode) — Play TB-303 notes (`Z` / `X` change octave)
