import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  createFallbackBank,
  EngineCommand,
  Pattern,
  PatternBank,
  TelemetrySnapshot,
  trackIndex,
} from "../types/t8";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

const isTauriRuntime = () => typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);

const DEFAULT_TELEMETRY: TelemetrySnapshot = {
  playing: false,
  current_step: 0,
  bass_step: 0,
  active_pattern: 0,
  bpm: 124,
  peak_left: 0,
  peak_right: 0,
  sidechain_gain: 1,
  fill_active: false,
  chain_pos: null,
  mix_in_loaded: false,
  mix_in_playing: false,
};

function applyOptimistic(bank: PatternBank, cmd: EngineCommand): PatternBank {
  const nextPatterns = bank.patterns.slice();
  const active = bank.active_pattern;
  const cur = nextPatterns[active];
  if (!cur) return bank;

  switch (cmd.type) {
    case "select_pattern":
      return { ...bank, active_pattern: Math.max(0, Math.min(63, cmd.index)) };
    case "load_pattern":
      nextPatterns[cmd.index] = structuredClone(cmd.pattern);
      return { ...bank, patterns: nextPatterns };
    case "set_bpm":
      nextPatterns[active] = { ...cur, bpm: Math.max(40, Math.min(300, cmd.bpm)) };
      return { ...bank, patterns: nextPatterns };
    case "set_shuffle":
      nextPatterns[active] = { ...cur, shuffle: Math.max(-0.5, Math.min(0.5, cmd.shuffle)) };
      return { ...bank, patterns: nextPatterns };
    case "set_last_step":
      nextPatterns[active] = { ...cur, last_step: Math.max(1, Math.min(32, cmd.last_step)) };
      return { ...bank, patterns: nextPatterns };
    case "set_bass_last_step":
      nextPatterns[active] = { ...cur, bass_last_step: Math.max(1, Math.min(32, cmd.last_step)) };
      return { ...bank, patterns: nextPatterns };
    case "set_fill_pattern":
      nextPatterns[active] = { ...cur, fill_pattern: cmd.pattern_index };
      return { ...bank, patterns: nextPatterns };
    case "set_pattern_chain":
      return { ...bank, chain: [...cmd.chain] };
    case "set_master_probability":
      nextPatterns[active] = {
        ...cur,
        fx: { ...cur.fx, master_probability: Math.max(0, Math.min(100, cmd.probability)) },
      };
      return { ...bank, patterns: nextPatterns };
    case "set_motion_enabled":
      nextPatterns[active] = { ...cur, motion_enabled: cmd.enabled };
      return { ...bank, patterns: nextPatterns };
    case "set_motion_step": {
      const nextMotion = cur.motion_steps.map((m, i) =>
        i === cmd.step ? { ...m, [cmd.param]: cmd.value } : m
      );
      nextPatterns[active] = { ...cur, motion_steps: nextMotion };
      return { ...bank, patterns: nextPatterns };
    }
    case "clear_motion":
      nextPatterns[active] = {
        ...cur,
        motion_steps: Array.from({ length: 32 }, () => ({})),
      };
      return { ...bank, patterns: nextPatterns };
    case "set_drum_step": {
      const idx = trackIndex(cmd.track);
      const nextDrumSteps = cur.drum_steps.map((row, r) =>
        r === idx ? row.map((s, si) => (si === cmd.step ? { ...cmd.value } : s)) : row
      );
      nextPatterns[active] = { ...cur, drum_steps: nextDrumSteps };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_bass_step": {
      const nextBassSteps = cur.bass_steps.map((s, si) => (si === cmd.step ? { ...cmd.value } : s));
      nextPatterns[active] = { ...cur, bass_steps: nextBassSteps };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_drum_voice": {
      const idx = trackIndex(cmd.track);
      const nextVoices = cur.kit.voices.map((v, vi) => (vi === idx ? { ...cmd.params } : v));
      nextPatterns[active] = { ...cur, kit: { voices: nextVoices } };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_bass_params":
      nextPatterns[active] = { ...cur, bass: { ...cmd.params } };
      return { ...bank, patterns: nextPatterns };
    case "set_fx_params":
      nextPatterns[active] = { ...cur, fx: { ...cmd.params } };
      return { ...bank, patterns: nextPatterns };
    default:
      return bank;
  }
}

export function useT8Engine() {
  const [bank, setBank] = useState<PatternBank>(() => createFallbackBank());
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(DEFAULT_TELEMETRY);
  const [statusMessage, setStatusMessage] = useState<string>(
    isTauriRuntime() ? "Rust DSP Audio Ready" : "Web Preview Mode"
  );
  const [sampleRate, setSampleRate] = useState<number>(48000);
  const [stepLoopLen, setStepLoopLen] = useState<number>(0);
  const [loaded, setLoaded] = useState<boolean>(false);

  const mockPlayingRef = useRef(false);
  const mockStepRef = useRef(0);
  const mockBassStepRef = useRef(0);
  const bankRef = useRef(bank);
  bankRef.current = bank;

  useEffect(() => {
    let active = true;
    if (!isTauriRuntime()) {
      setLoaded(true);
      return;
    }
    Promise.all([
      invoke<PatternBank>("get_bank"),
      invoke<number>("get_sample_rate"),
      invoke<TelemetrySnapshot>("get_telemetry"),
    ])
      .then(([b, sr, t]) => {
        if (!active) return;
        setBank(b);
        setSampleRate(sr);
        setTelemetry(t);
        setLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setStatusMessage(`Audio init warning: ${String(err)}`);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll lock-free telemetry at ~30 Hz (and follow live Fill / Pattern Chain switches)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isTauriRuntime()) {
        invoke<TelemetrySnapshot>("get_telemetry")
          .then((snap) => {
            setTelemetry(snap);
            if (snap.active_pattern !== bankRef.current.active_pattern) {
              setBank((prev) => ({ ...prev, active_pattern: snap.active_pattern }));
            }
          })
          .catch(() => {});
      } else if (mockPlayingRef.current) {
        const pat = bankRef.current.patterns[bankRef.current.active_pattern];
        const last = pat?.last_step ?? 16;
        const bassLast = pat?.bass_last_step ?? 16;
        mockStepRef.current = (mockStepRef.current + 1) % last;
        mockBassStepRef.current = (mockBassStepRef.current + 1) % bassLast;
        setTelemetry((prev) => ({
          ...prev,
          playing: true,
          current_step: mockStepRef.current,
          bass_step: mockBassStepRef.current,
          active_pattern: bankRef.current.active_pattern,
          bpm: pat?.bpm ?? 124,
          peak_left: 0.45 + Math.random() * 0.35,
          peak_right: 0.45 + Math.random() * 0.35,
          sidechain_gain: mockStepRef.current % 4 === 0 ? 0.35 : 0.96,
        }));
      }
    }, isTauriRuntime() ? 33 : 125);
    return () => window.clearInterval(id);
  }, []);

  const sendCommand = useCallback((cmd: EngineCommand) => {
    setBank((prev) => applyOptimistic(prev, cmd));

    if (cmd.type === "set_playing") {
      mockPlayingRef.current = cmd.playing;
      if (!cmd.playing) {
        mockStepRef.current = 0;
        mockBassStepRef.current = 0;
      }
      setTelemetry((prev) => ({
        ...prev,
        playing: cmd.playing,
        current_step: cmd.playing ? prev.current_step : 0,
        bass_step: cmd.playing ? prev.bass_step : 0,
      }));
    }

    if (isTauriRuntime()) {
      invoke("send_command", { cmd }).catch((err) => {
        setStatusMessage(`Engine error: ${String(err)}`);
      });
    }
  }, []);

  const togglePlay = useCallback(() => {
    sendCommand({ type: "set_playing", playing: !telemetry.playing });
  }, [sendCommand, telemetry.playing]);

  const setStepLoop = useCallback(
    (length: number, customStart?: number) => {
      setStepLoopLen(length);
      if (length <= 0) {
        sendCommand({ type: "set_step_loop", start: null, length: 4 });
      } else {
        const start = customStart ?? telemetry.current_step;
        sendCommand({ type: "set_step_loop", start, length });
      }
    },
    [sendCommand, telemetry.current_step]
  );

  const saveBankToDisk = useCallback(async () => {
    if (!isTauriRuntime()) {
      setStatusMessage("Saved in browser storage");
      return;
    }
    try {
      const savedPath = await invoke<string>("save_bank");
      setStatusMessage(`Bank saved: ${savedPath}`);
    } catch (err) {
      setStatusMessage(`Save failed: ${String(err)}`);
    }
  }, []);

  const resetFactory = useCallback(async () => {
    if (!isTauriRuntime()) {
      setBank(createFallbackBank());
      setStatusMessage("Factory presets restored");
      return;
    }
    try {
      const fresh = await invoke<PatternBank>("reset_factory_bank");
      setBank(fresh);
      setStatusMessage("Factory 64-pattern bank restored");
    } catch (err) {
      setStatusMessage(`Reset failed: ${String(err)}`);
    }
  }, []);

  const exportWav = useCallback(async (bars: number) => {
    if (!isTauriRuntime()) {
      setStatusMessage("WAV export ready in desktop or WASM web mode");
      return;
    }
    try {
      const activePat = bankRef.current.patterns[bankRef.current.active_pattern];
      const safeName = (activePat?.name || "syntec-t8").toLowerCase().replace(/[^a-z0-9-_]+/g, "-");
      const chosenPath = await save({
        defaultPath: `${safeName}-${bars}bars.wav`,
        filters: [{ name: "WAV Audio", extensions: ["wav"] }],
      });
      if (!chosenPath) return;
      setStatusMessage("Rendering WAV...");
      const result = await invoke<string>("export_wav", { path: chosenPath, bars });
      setStatusMessage(result);
    } catch (err) {
      setStatusMessage(`Export failed: ${String(err)}`);
    }
  }, []);

  const loadMixInFile = useCallback(async () => {
    if (!isTauriRuntime()) {
      setStatusMessage("MIX IN loader ready in desktop or WASM web mode");
      return;
    }
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "WAV Audio", extensions: ["wav"] }],
      });
      if (!selected || typeof selected !== "string") return;
      setStatusMessage("Loading MIX IN audio...");
      const res = await invoke<string>("load_mix_in_wav", { path: selected });
      setStatusMessage(res);
    } catch (err) {
      setStatusMessage(`MIX IN error: ${String(err)}`);
    }
  }, []);

  const replacePattern = useCallback(
    (index: number, pattern: Pattern) => {
      sendCommand({ type: "load_pattern", index, pattern });
    },
    [sendCommand]
  );

  const activePattern = bank.patterns[bank.active_pattern] ?? bank.patterns[0];

  return {
    bank,
    activePattern,
    telemetry,
    sampleRate,
    loaded,
    stepLoopLen,
    statusMessage,
    setStatusMessage,
    sendCommand,
    togglePlay,
    setStepLoop,
    saveBankToDisk,
    resetFactory,
    exportWav,
    loadMixInFile,
    replacePattern,
    isTauri: isTauriRuntime(),
  };
}
