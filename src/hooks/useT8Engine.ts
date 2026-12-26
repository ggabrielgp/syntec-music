import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { WebT8AudioBridge } from "../audio/webAudioBridge";
import {
  clonePatternScope,
  ControlAllParams,
  createFallbackBank,
  DEFAULT_CONTROL_ALL_PARAMS,
  DEFAULT_MASTER_DJ_PARAMS,
  DEFAULT_PERFORMANCE_SCENE,
  DEFAULT_TRANSITION_LOOPER_PARAMS,
  EngineCommand,
  MasterDjParams,
  maybeAutocopySecondPage,
  Pattern,
  PatternBank,
  PerformanceScene,
  PunchInFx,
  quantizeBpm,
  ReleaseFx,
  shiftPatternScope,
  shiftTrackSteps,
  TelemetrySnapshot,
  trackIndex,
  TransitionLooperParams,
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
  bar_count: 0,
  phrase_step: 1,
  beat_phase: 0,
  band_low: 0,
  band_mid: 0,
  band_high: 0,
  punch_in_active: false,
  release_fx_active: false,
  looper_frozen: false,
  looper_phase: 0,
  snapback_armed: false,
  crossfader: 0,
};

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeTelemetry(
  raw: Partial<TelemetrySnapshot> | null | undefined
): TelemetrySnapshot {
  if (!raw) return DEFAULT_TELEMETRY;
  return {
    ...DEFAULT_TELEMETRY,
    ...raw,
    bar_count: Math.max(0, Math.floor(finiteOr(raw.bar_count, 0))),
    phrase_step: clamp(Math.round(finiteOr(raw.phrase_step, 1)), 1, 16),
    beat_phase: clamp(finiteOr(raw.beat_phase, 0), 0, 1),
    band_low: Math.max(0, finiteOr(raw.band_low, 0)),
    band_mid: Math.max(0, finiteOr(raw.band_mid, 0)),
    band_high: Math.max(0, finiteOr(raw.band_high, 0)),
    punch_in_active: Boolean(raw.punch_in_active),
    release_fx_active: Boolean(raw.release_fx_active),
    looper_frozen: Boolean(raw.looper_frozen ?? false),
    looper_phase: clamp(finiteOr(raw.looper_phase ?? 0, 0), 0, 1),
    snapback_armed: Boolean(raw.snapback_armed ?? false),
    crossfader: clamp(finiteOr(raw.crossfader ?? 0, 0), 0, 1),
  };
}

function meterUiEqual(a: number, b: number): boolean {
  return Math.round(a * 50) === Math.round(b * 50);
}

function telemetryUiEqual(a: TelemetrySnapshot, b: TelemetrySnapshot): boolean {
  return (
    a.playing === b.playing &&
    a.current_step === b.current_step &&
    a.bass_step === b.bass_step &&
    a.active_pattern === b.active_pattern &&
    a.bpm === b.bpm &&
    a.fill_active === b.fill_active &&
    a.chain_pos === b.chain_pos &&
    a.mix_in_loaded === b.mix_in_loaded &&
    a.mix_in_playing === b.mix_in_playing &&
    a.bar_count === b.bar_count &&
    a.phrase_step === b.phrase_step &&
    Math.round(a.beat_phase * 12) === Math.round(b.beat_phase * 12) &&
    meterUiEqual(a.band_low, b.band_low) &&
    meterUiEqual(a.band_mid, b.band_mid) &&
    meterUiEqual(a.band_high, b.band_high) &&
    a.punch_in_active === b.punch_in_active &&
    a.release_fx_active === b.release_fx_active &&
    a.looper_frozen === b.looper_frozen &&
    Math.round(a.looper_phase * 60) === Math.round(b.looper_phase * 60) &&
    a.snapback_armed === b.snapback_armed &&
    Math.round(a.crossfader * 100) === Math.round(b.crossfader * 100)
  );
}

function clampMasterDjParams(params: MasterDjParams): MasterDjParams {
  return {
    ...params,
    iso_low: clamp(finiteOr(params.iso_low, 1), 0, 2),
    iso_mid: clamp(finiteOr(params.iso_mid, 1), 0, 2),
    iso_high: clamp(finiteOr(params.iso_high, 1), 0, 2),
    kill_low: Boolean(params.kill_low),
    kill_mid: Boolean(params.kill_mid),
    kill_high: Boolean(params.kill_high),
    filter: clamp(finiteOr(params.filter, 0), -1, 1),
    filter_resonance: clamp(finiteOr(params.filter_resonance, 0.25), 0, 1),
  };
}

function clampPerformanceScene(scene: PerformanceScene): PerformanceScene {
  return {
    bass_cutoff: clamp(finiteOr(scene.bass_cutoff, 0), -1, 1),
    bass_resonance: clamp(finiteOr(scene.bass_resonance, 0), -1, 1),
    bass_env_mod: clamp(finiteOr(scene.bass_env_mod, 0), -1, 1),
    bass_decay: clamp(finiteOr(scene.bass_decay, 0), -1, 1),
    drum_decay: clamp(finiteOr(scene.drum_decay, 0), -1, 1),
    drum_tune: clamp(finiteOr(scene.drum_tune, 0), -1, 1),
    delay_send: clamp(finiteOr(scene.delay_send, 0), -1, 1),
    reverb_send: clamp(finiteOr(scene.reverb_send, 0), -1, 1),
    overdrive_drive: clamp(finiteOr(scene.overdrive_drive, 0), -1, 1),
    dj_filter: clamp(finiteOr(scene.dj_filter, 0), -1, 1),
    iso_low: clamp(finiteOr(scene.iso_low, 0), -1, 1),
    iso_mid: clamp(finiteOr(scene.iso_mid, 0), -1, 1),
    iso_high: clamp(finiteOr(scene.iso_high, 0), -1, 1),
  };
}

function clampControlAllParams(params: ControlAllParams): ControlAllParams {
  return {
    decay: clamp(finiteOr(params.decay, 0), -1, 1),
    tune: clamp(finiteOr(params.tune, 0), -1, 1),
    filter: clamp(finiteOr(params.filter, 0), -1, 1),
    drive: clamp(finiteOr(params.drive, 0), -1, 1),
    send: clamp(finiteOr(params.send, 0), -1, 1),
    safe_kick: Boolean(params.safe_kick),
  };
}

function clampLooperBars(bars: number): 1 | 2 {
  return Math.round(finiteOr(bars, 1)) >= 2 ? 2 : 1;
}

function clampTransitionLooperParams(params: TransitionLooperParams): TransitionLooperParams {
  return {
    frozen: Boolean(params.frozen),
    bars: clampLooperBars(params.bars),
    mix: clamp(finiteOr(params.mix, 1), 0, 1),
    filter: clamp(finiteOr(params.filter, 0), -1, 1),
  };
}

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
      nextPatterns[active] = { ...cur, bpm: quantizeBpm(cmd.bpm) };
      return { ...bank, patterns: nextPatterns };
    case "set_shuffle":
      nextPatterns[active] = { ...cur, shuffle: Math.max(-0.5, Math.min(0.5, cmd.shuffle)) };
      return { ...bank, patterns: nextPatterns };
    case "set_last_step": {
      const nextLast = Math.max(1, Math.min(32, cmd.last_step));
      nextPatterns[active] = maybeAutocopySecondPage(
        { ...cur, last_step: nextLast },
        cur.last_step,
        nextLast,
        false
      );
      return { ...bank, patterns: nextPatterns };
    }
    case "set_bass_last_step": {
      const nextLast = Math.max(1, Math.min(32, cmd.last_step));
      nextPatterns[active] = maybeAutocopySecondPage(
        { ...cur, bass_last_step: nextLast },
        cur.bass_last_step,
        nextLast,
        true
      );
      return { ...bank, patterns: nextPatterns };
    }
    case "set_bass_transpose":
      nextPatterns[active] = {
        ...cur,
        bass_transpose: Math.max(-12, Math.min(12, Math.round(cmd.semitones))),
      };
      return { ...bank, patterns: nextPatterns };
    case "set_rhythm_scale":
      nextPatterns[active] = { ...cur, rhythm_scale: cmd.scale };
      return { ...bank, patterns: nextPatterns };
    case "set_bass_triplet":
      nextPatterns[active] = { ...cur, bass_triplet: cmd.enabled };
      return { ...bank, patterns: nextPatterns };
    case "set_pattern_sync":
      nextPatterns[active] = { ...cur, pattern_sync: cmd.mode };
      return { ...bank, patterns: nextPatterns };
    case "shift_pattern":
      nextPatterns[active] = shiftPatternScope(cur, cmd.scope, cmd.steps);
      return { ...bank, patterns: nextPatterns };
    case "shift_track_steps":
      nextPatterns[active] = shiftTrackSteps(cur, cmd.track ?? "BASS", cmd.steps);
      return { ...bank, patterns: nextPatterns };
    case "copy_pattern":
      if (cmd.dest >= 0 && cmd.dest < nextPatterns.length) {
        nextPatterns[cmd.dest] = clonePatternScope(cur, nextPatterns[cmd.dest], cmd.scope);
      }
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
    case "set_rhythm_accent_step": {
      if (cmd.step < 0 || cmd.step >= 32) return bank;
      const nextAccents = Array.from({ length: 32 }, (_, i) =>
        i === cmd.step ? cmd.accent : Boolean(cur.rhythm_accent_steps?.[i])
      );
      nextPatterns[active] = { ...cur, rhythm_accent_steps: nextAccents };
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
      nextPatterns[active] = { ...cur, kit: { ...cur.kit, voices: nextVoices } };
      return { ...bank, patterns: nextPatterns };
    }
    case "set_kit_params":
      nextPatterns[active] = { ...cur, kit: { ...cmd.params } };
      return { ...bank, patterns: nextPatterns };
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
  const [masterDj, setMasterDj] = useState<MasterDjParams>(() => ({ ...DEFAULT_MASTER_DJ_PARAMS }));
  const [sceneA, setSceneAState] = useState<PerformanceScene>(() => ({
    ...DEFAULT_PERFORMANCE_SCENE,
  }));
  const [sceneB, setSceneBState] = useState<PerformanceScene>(() => ({
    ...DEFAULT_PERFORMANCE_SCENE,
  }));
  const [crossfader, setCrossfaderState] = useState<number>(0);
  const [controlAll, setControlAllState] = useState<ControlAllParams>(() => ({
    ...DEFAULT_CONTROL_ALL_PARAMS,
  }));
  const [looper, setLooperState] = useState<TransitionLooperParams>(() => ({
    ...DEFAULT_TRANSITION_LOOPER_PARAMS,
  }));
  const [statusMessage, setStatusMessage] = useState<string>(
    isTauriRuntime() ? "Rust DSP Audio Ready" : "Web WASM DSP — Click PLAY or any pad to start audio"
  );
  const [sampleRate, setSampleRate] = useState<number>(48000);
  const [stepLoopLen, setStepLoopLen] = useState<number>(0);
  const [loaded, setLoaded] = useState<boolean>(false);

  const webBridgeRef = useRef<WebT8AudioBridge | null>(null);
  const bankRef = useRef(bank);
  bankRef.current = bank;
  const telemetryRef = useRef<TelemetrySnapshot>(telemetry);
  telemetryRef.current = telemetry;
  const masterDjRef = useRef<MasterDjParams>(masterDj);
  masterDjRef.current = masterDj;
  const sceneARef = useRef<PerformanceScene>(sceneA);
  sceneARef.current = sceneA;
  const sceneBRef = useRef<PerformanceScene>(sceneB);
  sceneBRef.current = sceneB;
  const crossfaderRef = useRef<number>(crossfader);
  crossfaderRef.current = crossfader;
  const controlAllRef = useRef<ControlAllParams>(controlAll);
  controlAllRef.current = controlAll;
  const looperRef = useRef<TransitionLooperParams>(looper);
  looperRef.current = looper;
  const prevSnapbackArmedRef = useRef<boolean>(false);
  const snapbackCancelPendingRef = useRef<boolean>(false);
  const committedBankRef = useRef<PatternBank>(createFallbackBank());

  const resetPerformanceState = useCallback(() => {
    const neutralScene = { ...DEFAULT_PERFORMANCE_SCENE };
    const neutralMaster = { ...DEFAULT_MASTER_DJ_PARAMS };
    const nextControlAll: ControlAllParams = {
      ...DEFAULT_CONTROL_ALL_PARAMS,
      safe_kick: controlAllRef.current.safe_kick,
    };
    const nextLooper: TransitionLooperParams = {
      ...looperRef.current,
      frozen: false,
    };

    sceneARef.current = neutralScene;
    sceneBRef.current = { ...DEFAULT_PERFORMANCE_SCENE };
    crossfaderRef.current = 0;
    controlAllRef.current = nextControlAll;
    masterDjRef.current = neutralMaster;
    looperRef.current = nextLooper;

    setSceneAState(neutralScene);
    setSceneBState({ ...DEFAULT_PERFORMANCE_SCENE });
    setCrossfaderState(0);
    setControlAllState(nextControlAll);
    setMasterDj(neutralMaster);
    setLooperState(nextLooper);
  }, []);

  const applyTelemetrySnapshot = useCallback(
    (raw: Partial<TelemetrySnapshot> | null | undefined) => {
      const normalized = normalizeTelemetry(raw);
      const wasArmed = prevSnapbackArmedRef.current;
      prevSnapbackArmedRef.current = normalized.snapback_armed;

      if (wasArmed && !normalized.snapback_armed) {
        if (snapbackCancelPendingRef.current) {
          snapbackCancelPendingRef.current = false;
        } else {
          resetPerformanceState();
        }
      }

      telemetryRef.current = normalized;
      setTelemetry((prev) => (telemetryUiEqual(prev, normalized) ? prev : normalized));
      if (normalized.active_pattern !== bankRef.current.active_pattern) {
        setBank((prev) => ({ ...prev, active_pattern: normalized.active_pattern }));
      }
    },
    [resetPerformanceState]
  );

  // Initialize Desktop Tauri or Browser WebAssembly AudioWorklet bridge
  useEffect(() => {
    let active = true;
    if (isTauriRuntime()) {
      Promise.all([
        invoke<PatternBank>("get_bank"),
        invoke<number>("get_sample_rate"),
        invoke<TelemetrySnapshot>("get_telemetry"),
      ])
        .then(([b, sr, t]) => {
          if (!active) return;
          setBank(b);
          committedBankRef.current = structuredClone(b);
          setSampleRate(sr);
          applyTelemetrySnapshot(t);
          setLoaded(true);
        })
        .catch((err) => {
          if (!active) return;
          setStatusMessage(`Audio init warning: ${String(err)}`);
          setLoaded(true);
        });
    } else {
      const bridge = new WebT8AudioBridge({
        onTelemetry: (snap) => {
          if (!active) return;
          applyTelemetrySnapshot(snap);
        },
        onStatus: (msg) => {
          if (!active) return;
          setStatusMessage(msg);
          if (bridge.sampleRate) setSampleRate(bridge.sampleRate);
        },
      });
      webBridgeRef.current = bridge;
      const stored = bridge.loadStoredBank();
      if (stored) {
        setBank(stored);
        committedBankRef.current = structuredClone(stored);
      } else {
        committedBankRef.current = structuredClone(bankRef.current);
      }
      setLoaded(true);

      const unlockAudio = () => {
        if (bridge.isReadyAndRunning()) return;
        bridge.unlockFromGesture();
        void bridge.ensureStarted(bankRef.current).catch(() => {});
      };
      window.addEventListener("pointerdown", unlockAudio, { capture: true, passive: true });
      window.addEventListener("keydown", unlockAudio, { capture: true });

      return () => {
        active = false;
        window.removeEventListener("pointerdown", unlockAudio, true);
        window.removeEventListener("keydown", unlockAudio, true);
        bridge.dispose();
        webBridgeRef.current = null;
      };
    }

    return () => {
      active = false;
    };
  }, [applyTelemetrySnapshot]);

  // Poll Tauri lock-free telemetry at ~30 Hz (Web AudioWorklet pushes telemetry directly)
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const id = window.setInterval(() => {
      invoke<TelemetrySnapshot>("get_telemetry")
        .then((snap) => {
          applyTelemetrySnapshot(snap);
        })
        .catch(() => {});
    }, 33);
    return () => window.clearInterval(id);
  }, [applyTelemetrySnapshot]);

  const sendCommand = useCallback((cmd: EngineCommand) => {
    if (cmd.type === "commit_bank") {
      committedBankRef.current = structuredClone(bankRef.current);
    } else if (cmd.type === "reload_pattern") {
      setBank((prev) => {
        const saved = committedBankRef.current.patterns[prev.active_pattern];
        if (!saved) return prev;
        const nextPatterns = prev.patterns.slice();
        nextPatterns[prev.active_pattern] = clonePatternScope(
          saved,
          prev.patterns[prev.active_pattern],
          cmd.scope
        );
        return { ...prev, patterns: nextPatterns };
      });
    } else {
      setBank((prev) => applyOptimistic(prev, cmd));
    }

    if (cmd.type === "set_playing") {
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
    } else {
      webBridgeRef.current?.sendCommand(cmd, bankRef.current);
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
      webBridgeRef.current?.saveStoredBank(bankRef.current);
      committedBankRef.current = structuredClone(bankRef.current);
      webBridgeRef.current?.sendCommand({ type: "commit_bank" }, bankRef.current);
      setStatusMessage("Saved 64-pattern bank in browser storage");
      return;
    }
    try {
      const savedPath = await invoke<string>("save_bank");
      committedBankRef.current = structuredClone(bankRef.current);
      invoke("send_command", { cmd: { type: "commit_bank" } }).catch(() => {});
      setStatusMessage(`Bank saved: ${savedPath}`);
    } catch (err) {
      setStatusMessage(`Save failed: ${String(err)}`);
    }
  }, []);

  const applyBank = useCallback((nextBank: PatternBank, status?: string) => {
    const next = structuredClone(nextBank);
    bankRef.current = next;
    committedBankRef.current = structuredClone(next);
    setBank(next);
    setTelemetry((prev) => ({
      ...prev,
      active_pattern: next.active_pattern,
      bpm: next.patterns[next.active_pattern]?.bpm ?? prev.bpm,
    }));

    if (isTauriRuntime()) {
      next.patterns.forEach((pattern, index) => {
        invoke("send_command", { cmd: { type: "load_pattern", index, pattern } }).catch((err) => {
          setStatusMessage(`Engine error: ${String(err)}`);
        });
      });
      invoke("send_command", { cmd: { type: "set_pattern_chain", chain: next.chain } }).catch(() => {});
      invoke("send_command", { cmd: { type: "select_pattern", index: next.active_pattern } }).catch(
        () => {}
      );
      invoke("send_command", { cmd: { type: "commit_bank" } }).catch(() => {});
    } else {
      webBridgeRef.current?.loadBank(next);
      webBridgeRef.current?.saveStoredBank(next);
    }

    if (status) setStatusMessage(status);
  }, []);

  const resetFactory = useCallback(async () => {
    if (!isTauriRuntime()) {
      applyBank(createFallbackBank(), "Factory 64-pattern bank restored");
      return;
    }
    try {
      const fresh = await invoke<PatternBank>("reset_factory_bank");
      applyBank(fresh, "Factory 64-pattern bank restored");
    } catch (err) {
      setStatusMessage(`Reset failed: ${String(err)}`);
    }
  }, [applyBank]);

  const exportWav = useCallback(async (bars: number) => {
    const activePat = bankRef.current.patterns[bankRef.current.active_pattern];
    const safeName = (activePat?.name || "syntec-t8").toLowerCase().replace(/[^a-z0-9-_]+/g, "-");
    const defaultFile = `${safeName}-${bars}bars.wav`;

    if (!isTauriRuntime()) {
      try {
        setStatusMessage("Rendering WAV in Rust WebAssembly...");
        const msg = await webBridgeRef.current?.exportWav(bars, defaultFile, bankRef.current);
        if (msg) setStatusMessage(msg);
      } catch (err) {
        setStatusMessage(`Export failed: ${String(err)}`);
      }
      return;
    }
    try {
      const chosenPath = await save({
        defaultPath: defaultFile,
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
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "audio/*";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file || !webBridgeRef.current) return;
        try {
          setStatusMessage(`Decoding ${file.name}...`);
          const msg = await webBridgeRef.current.decodeMixInFile(file, bankRef.current);
          setStatusMessage(msg);
        } catch (err) {
          setStatusMessage(`MIX IN error: ${String(err)}`);
        }
      };
      input.click();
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

  const updateMasterDj = useCallback(
    (patch: Partial<MasterDjParams>) => {
      const next = clampMasterDjParams({ ...masterDjRef.current, ...patch });
      masterDjRef.current = next;
      setMasterDj(next);
      sendCommand({ type: "set_master_dj_params", params: next });
    },
    [sendCommand]
  );

  const setPunchInFx = useCallback(
    (fx: PunchInFx) => {
      const next = { ...masterDjRef.current, punch_in: fx };
      masterDjRef.current = next;
      setMasterDj(next);
      sendCommand({ type: "set_punch_in_fx", fx });
    },
    [sendCommand]
  );

  const triggerReleaseFx = useCallback(
    (fx: ReleaseFx) => {
      sendCommand({ type: "trigger_release_fx", fx });
    },
    [sendCommand]
  );

  const resetMasterDj = useCallback(() => {
    const next = { ...DEFAULT_MASTER_DJ_PARAMS };
    masterDjRef.current = next;
    setMasterDj(next);
    sendCommand({ type: "reset_master_dj" });
  }, [sendCommand]);

  const setSceneA = useCallback(
    (scene: PerformanceScene) => {
      const next = clampPerformanceScene(scene);
      sceneARef.current = next;
      setSceneAState(next);
      sendCommand({ type: "set_scene_a", scene: next });
    },
    [sendCommand]
  );

  const setSceneB = useCallback(
    (scene: PerformanceScene) => {
      const next = clampPerformanceScene(scene);
      sceneBRef.current = next;
      setSceneBState(next);
      sendCommand({ type: "set_scene_b", scene: next });
    },
    [sendCommand]
  );

  const setCrossfader = useCallback(
    (position: number) => {
      const next = clamp(finiteOr(position, 0), 0, 1);
      crossfaderRef.current = next;
      setCrossfaderState(next);
      sendCommand({ type: "set_crossfader", position: next });
    },
    [sendCommand]
  );

  const updateControlAll = useCallback(
    (patch: Partial<ControlAllParams>) => {
      const next = clampControlAllParams({ ...controlAllRef.current, ...patch });
      controlAllRef.current = next;
      setControlAllState(next);
      sendCommand({ type: "set_control_all", params: next });
    },
    [sendCommand]
  );

  const armDropSnapback = useCallback(
    (quantizedToBar: boolean, releaseFx?: ReleaseFx) => {
      const fx = releaseFx ?? masterDjRef.current.release_fx;
      snapbackCancelPendingRef.current = false;
      sendCommand({
        type: "arm_drop_snapback",
        quantized_to_bar: quantizedToBar,
        release_fx: fx,
      });
      if (!quantizedToBar || !telemetryRef.current.playing) {
        resetPerformanceState();
      }
    },
    [resetPerformanceState, sendCommand]
  );

  const cancelDropSnapback = useCallback(() => {
    if (prevSnapbackArmedRef.current || telemetryRef.current.snapback_armed) {
      snapbackCancelPendingRef.current = true;
    }
    sendCommand({ type: "cancel_drop_snapback" });
  }, [sendCommand]);

  const updateTransitionLooper = useCallback(
    (patch: Partial<TransitionLooperParams>) => {
      const next = clampTransitionLooperParams({ ...looperRef.current, ...patch });
      looperRef.current = next;
      setLooperState(next);
      sendCommand({ type: "set_transition_looper", params: next });
    },
    [sendCommand]
  );

  const toggleTransitionFreeze = useCallback(
    (bars?: number) => {
      const clampedBars = clampLooperBars(bars ?? looperRef.current.bars);
      const next: TransitionLooperParams = {
        ...looperRef.current,
        bars: clampedBars,
        frozen: !looperRef.current.frozen,
      };
      looperRef.current = next;
      setLooperState(next);
      sendCommand({ type: "toggle_transition_freeze", bars: clampedBars });
    },
    [sendCommand]
  );

  const activePattern = bank.patterns[bank.active_pattern] ?? bank.patterns[0];

  return {
    bank,
    activePattern,
    telemetry,
    masterDj,
    sceneA,
    sceneB,
    crossfader,
    controlAll,
    looper,
    sampleRate,
    loaded,
    stepLoopLen,
    statusMessage,
    setStatusMessage,
    sendCommand,
    togglePlay,
    setStepLoop,
    saveBankToDisk,
    applyBank,
    resetFactory,
    exportWav,
    loadMixInFile,
    replacePattern,
    updateMasterDj,
    setPunchInFx,
    triggerReleaseFx,
    resetMasterDj,
    setSceneA,
    setSceneB,
    setCrossfader,
    updateControlAll,
    armDropSnapback,
    cancelDropSnapback,
    updateTransitionLooper,
    toggleTransitionFreeze,
    isTauri: isTauriRuntime(),
  };
}
