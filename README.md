# SYNTEC T-8 — Digital Roland AIRA Compact T-8 Beat Machine

Standalone **Desktop (Rust + Tauri v2 + WASAPI)** and **Web (Rust WebAssembly + Web Audio AudioWorklet)** digital twin of the **Roland AIRA Compact T-8**, powered by a single pure real-time Rust DSP crate (`syntec-dsp`).

## Features (Roland T-8 v1.02 Parity)

- **6 Real-Time TR Drum Voices** (`BD`, `SD`, `TOM`, `HC`, `CH`, `OH`) with `TR-909 / TR-808 / TR-606` character models, authentic `CH → OH` choke, and official T-8 v1.02 Sound Shapers:
  - `BD Attack (AtK 0–255)`, `SD Snappy (SnPy 0–255)`, `TOM Color (CoLr)` + `tON1 / tON2`, `HC` alternate voices (`Hand Clap`, `Noise Tom`, `High Tom`), per-track `GAIn (0–200%)`, `PAN`, `DLY/REV` sends, and per-track `Overdrive (OdLv)`.
- **TB-303 Acid Bass Synth**: Band-limited PolyBLEP `Saw/Square`, 2× oversampled resonant diode/ladder filter, `Cutoff`, `Resonance`, `Env Mod`, `Decay`, `Accent`, exponential ~55 ms legato `Slide`, and `303 Drive`.
- **Full TR-REC Sequencer**:
  - **Independent Last Step** for Rhythm (`1–32`) and Bass (`1–32`) for acid polyrhythms.
  - **64 Patterns** (4 banks `A–D` × 16 slots, persisted to JSON on desktop / `localStorage` on web) + **Pattern Chain** song sequencing.
  - **Fill-In (`FILL TRG / FILL PTN`)**: plays a designated fill pattern to the end of the bar and returns cleanly to the base pattern.
  - **Tactile `STEP LOOP`** (`SHIFT + PATTERN`): press & hold any key `1–16` to stutter-loop drums while Bass continues underneath.
  - **Motion Recording**: arm `● REC` during `▶ PLAY` and twist knobs (`CUTOFF`, `RESO`, `ENV MOD`, `DECAY`, `TUNE`, `DELAY`, `REVERB`) to record per-step automation.
  - **Sub-steps** (`OFF`, `FLAM`, `2X`, `3X`, `4X`), **Per-Step & Master Probability**, **Velocity**, **Accent**, **Slide**, **Shuffle**, and **Random Rhythm / Random Bass**.
- **7-Track Visual Mixer & `MIX IN`**:
  - Open **`MIXER / MENU`** to view/edit all 7 tracks simultaneously on a **7×16 multi-track matrix**, mix `LEVEL/GAIN/PAN/DLY/REV/OD/MUTE` per channel, and load external audio (`WAV` on desktop, `WAV/MP3/OGG` on web) into **`MIX IN`** routed through the T-8 Sidechain (`SŹSr`: any drum track `BD/SD/TOM/HC/CH/OH`).
- **Offline WAV Export**: Deterministic 16-bit stereo PCM WAV rendering (`1 / 2 / 4 / 8` bars + FX tail) on both Desktop and Web.

## Quick Start

```bash
# Desktop app (Rust WASAPI audio + Tauri v2)
pnpm tauri dev

# Web app locally (compiles Rust DSP to WebAssembly + serves via Vite)
pnpm build:wasm
pnpm dev

# Production static web build (ready for Vercel / Cloudflare Pages / Netlify)
pnpm build:web

# Run all Rust DSP & workspace tests
cargo test --workspace
```

## Deploying to the Web

`public/wasm/` contains the compiled Rust WebAssembly DSP module (`syntec_wasm_bg.wasm` + `syntec_wasm.js`) loaded inside `public/t8-worklet.js`. You can deploy `dist/` to **Vercel** (included `vercel.json`), **Cloudflare Pages**, **Netlify**, or **GitHub Pages** as a 100% static site — zero backend needed.
