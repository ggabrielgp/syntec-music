import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
} from "react";
import {
  ChordSynthParams,
  ChordType,
  defaultChordSynthParams,
  defaultFxSeqStep,
  defaultFxSteps,
  defaultLeadSynthParams,
  defaultSynthNoteStep,
  defaultSynthSteps,
  DrumStep,
  DrumVoiceModel,
  DrumVoiceParams,
  EngineCommand,
  FxSeqStep,
  LeadEngine,
  LeadSynthParams,
  MasterDjParams,
  midiToNoteName,
  Pattern,
  PunchInFx,
  SynthNoteStep,
  TelemetrySnapshot,
} from "../types/t8";
import {
  LIVE_JAM_TUTORIAL_STEPS,
  LIVE_JAM_TUTORIAL_STORAGE_KEY,
  LiveJamTutorialBar,
  type TutorialTargetKey,
} from "./LiveJamTutorial";

export interface LiveJamPanelProps {
  pattern: Pattern;
  telemetry: TelemetrySnapshot;
  masterDj: MasterDjParams;
  sendCommand: (cmd: EngineCommand) => void;
  onClose: () => void;
}

const BD_MACHINES: { id: DrumVoiceModel; label: string }[] = [
  { id: "tr909", label: "TR-909" },
  { id: "tr808", label: "TR-808" },
  { id: "tr606", label: "TR-606" },
  { id: "fm_punch", label: "FM PUNCH" },
  { id: "hard_rumble", label: "HARD RUMBLE" },
  { id: "melodic808", label: "MELODIC 808" },
  { id: "zap_sub", label: "ZAP SUB" },
];

const PUNCH_PADS: {
  key: string;
  fx: PunchInFx;
  label: string;
  short: string;
  sub: string;
}[] = [
  { key: "1", fx: "beat_repeat_sixteenth", label: "STUTTER", short: "STT", sub: "1/16 ROLL" },
  { key: "2", fx: "tape_stop", label: "TAPE STOP", short: "TAP", sub: "VINYL BRAKE" },
  { key: "3", fx: "crush", label: "CRUSH", short: "CRS", sub: "BIT / SRR" },
  { key: "4", fx: "comb", label: "COMB", short: "CMB", sub: "RESONATOR" },
  { key: "5", fx: "gater", label: "GATER", short: "GAT", sub: "TRANCE GATE" },
  { key: "6", fx: "wash_out", label: "WASH OUT", short: "WSH", sub: "HPF + VERB" },
  { key: "7", fx: "dub_freeze", label: "DUB FREEZE", short: "DUB", sub: "ECHO FREEZE" },
  { key: "8", fx: "reverse", label: "REVERSE", short: "REV", sub: "BEAT REV" },
];

const FX_SHORT_BY_TYPE: Partial<Record<PunchInFx, string>> = Object.fromEntries(
  PUNCH_PADS.map((p) => [p.fx, p.short])
);

const CHORD_TYPES: { id: ChordType; label: string }[] = [
  { id: "minor", label: "MIN" },
  { id: "major", label: "MAJ" },
  { id: "minor7", label: "MIN7" },
  { id: "sus4", label: "SUS4" },
  { id: "dub_techno", label: "DUB TECH" },
  { id: "house9th", label: "HOUSE 9TH" },
];

const LEAD_ENGINES: { id: LeadEngine; label: string }[] = [
  { id: "fm_pluck", label: "FM PLUCK" },
  { id: "supersaw", label: "SUPERSAW" },
  { id: "drone_pad", label: "DRONE PAD" },
];

// C1 (24) through G4 (67) for Melodic 808 BD lock notes
const BD_LOCK_NOTES: number[] = Array.from({ length: 67 - 24 + 1 }, (_, i) => 24 + i);
// C1 (24) through C7 (96) for Synth note pickers (matches transpose clamp range)
const SYNTH_NOTES: number[] = Array.from({ length: 96 - 24 + 1 }, (_, i) => 24 + i);

type PaintLane = "bd" | "fx" | "chord" | "lead";

interface DragPaintSession {
  lane: PaintLane;
  mode: "paint" | "select";
  paintActive: boolean;
  visited: Set<number>;
}

function formatMultiSelectLabel(indices: number[]): string {
  const count = indices.length;
  const nums = indices.map((i) => `#${String(i + 1).padStart(2, "0")}`);
  const list =
    nums.length <= 5 ? nums.join(", ") : `${nums.slice(0, 4).join(", ")} +${nums.length - 4}`;
  return `SEL: ${count} ${count === 1 ? "PASO" : "PASOS"} (${list})`;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function hasStepLocks(step: DrumStep): boolean {
  return (
    step.lock_tune != null ||
    step.lock_decay != null ||
    step.lock_attack != null ||
    step.lock_drive != null ||
    step.lock_model != null ||
    step.lock_note != null
  );
}

function pct(v: number): string {
  return `${Math.round(clamp01(v) * 100)}%`;
}

export function LiveJamPanel({
  pattern,
  telemetry,
  masterDj,
  sendCommand,
  onClose,
}: LiveJamPanelProps) {
  const [selectedBdStep, setSelectedBdStep] = useState<number>(0);
  const [bdMultiSelect, setBdMultiSelect] = useState<number[]>([]);
  const [selectedChordStep, setSelectedChordStep] = useState<number>(0);
  const [chordMultiSelect, setChordMultiSelect] = useState<number[]>([]);
  const [selectedLeadStep, setSelectedLeadStep] = useState<number>(0);
  const [leadMultiSelect, setLeadMultiSelect] = useState<number[]>([]);
  const [fxRec, setFxRec] = useState<boolean>(false);
  const [lastSelectedFx, setLastSelectedFx] = useState<PunchInFx>("beat_repeat_sixteenth");

  // Interactive 7-step tutorial state
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(false);
  const [tutorialStep, setTutorialStep] = useState<number>(0);
  const [tutorialDone, setTutorialDone] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(LIVE_JAM_TUTORIAL_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [completedSteps, setCompletedSteps] = useState<boolean[]>(() =>
    LIVE_JAM_TUTORIAL_STEPS.map(() => false)
  );
  const [presetClickedCount, setPresetClickedCount] = useState<number>(0);

  const xyPadRef = useRef<HTMLDivElement | null>(null);
  const xyDraggingRef = useRef<boolean>(false);
  const dragPaintRef = useRef<DragPaintSession | null>(null);
  const activeKeyFxRef = useRef<PunchInFx | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const targetRefs = useRef<Partial<Record<TutorialTargetKey, HTMLElement | null>>>({});

  const setTargetRef = useCallback(
    (key: TutorialTargetKey) => (el: HTMLElement | null) => {
      targetRefs.current[key] = el;
    },
    []
  );

  const bdVoice: DrumVoiceParams = pattern.kit.voices[0];
  const bdSteps: DrumStep[] = pattern.drum_steps[0];
  const kitMorph = pattern.kit.kit_morph ?? 0;
  const bdDrift = bdVoice.drift ?? 0;
  const activePlayStep = telemetry.playing ? telemetry.current_step % 16 : -1;

  const fxSeqEnabled = Boolean(pattern.fx_seq_enabled);
  const fxSteps: FxSeqStep[] = useMemo(
    () => (pattern.fx_steps?.length === 32 ? pattern.fx_steps : defaultFxSteps()),
    [pattern.fx_steps]
  );

  const chordParams: ChordSynthParams = useMemo(
    () => ({ ...defaultChordSynthParams(), ...(pattern.chord_synth ?? {}) }),
    [pattern.chord_synth]
  );
  const chordSteps: SynthNoteStep[] = useMemo(
    () => (pattern.chord_steps?.length === 32 ? pattern.chord_steps : defaultSynthSteps()),
    [pattern.chord_steps]
  );

  const leadParams: LeadSynthParams = useMemo(
    () => ({ ...defaultLeadSynthParams(), ...(pattern.lead_synth ?? {}) }),
    [pattern.lead_synth]
  );
  const leadSteps: SynthNoteStep[] = useMemo(
    () => (pattern.lead_steps?.length === 32 ? pattern.lead_steps : defaultSynthSteps()),
    [pattern.lead_steps]
  );

  // Refs for stable keyboard / pointer handlers
  const latestRef = useRef({
    telemetry,
    masterDj,
    fxRec,
    fxSeqEnabled,
  });
  latestRef.current = { telemetry, masterDj, fxRec, fxSeqEnabled };

  const updateBdVoice = useCallback(
    (patch: Partial<DrumVoiceParams>) => {
      sendCommand({
        type: "set_drum_voice",
        track: "BD",
        params: { ...bdVoice, ...patch },
      });
    },
    [bdVoice, sendCommand]
  );

  const updateBdStep = useCallback(
    (stepIdx: number, patch: Partial<DrumStep>) => {
      const cur = bdSteps[stepIdx];
      if (!cur) return;
      sendCommand({
        type: "set_drum_step",
        track: "BD",
        step: stepIdx,
        value: { ...cur, ...patch },
      });
    },
    [bdSteps, sendCommand]
  );

  const updateChordParams = useCallback(
    (patch: Partial<ChordSynthParams>) => {
      sendCommand({
        type: "set_chord_synth_params",
        params: { ...chordParams, ...patch },
      });
    },
    [chordParams, sendCommand]
  );

  const updateChordStep = useCallback(
    (stepIdx: number, patch: Partial<SynthNoteStep>) => {
      const cur = chordSteps[stepIdx] ?? defaultSynthNoteStep();
      sendCommand({
        type: "set_chord_step",
        step: stepIdx,
        value: { ...cur, ...patch },
      });
    },
    [chordSteps, sendCommand]
  );

  const updateLeadParams = useCallback(
    (patch: Partial<LeadSynthParams>) => {
      sendCommand({
        type: "set_lead_synth_params",
        params: { ...leadParams, ...patch },
      });
    },
    [leadParams, sendCommand]
  );

  const updateLeadStep = useCallback(
    (stepIdx: number, patch: Partial<SynthNoteStep>) => {
      const cur = leadSteps[stepIdx] ?? defaultSynthNoteStep();
      sendCommand({
        type: "set_lead_step",
        step: stepIdx,
        value: { ...cur, ...patch },
      });
    },
    [leadSteps, sendCommand]
  );

  // Target step lists (multi-select when active, otherwise single focused step)
  const bdTargetSteps = useMemo(
    () => (bdMultiSelect.length > 0 ? bdMultiSelect : [selectedBdStep]),
    [bdMultiSelect, selectedBdStep]
  );
  const chordTargetSteps = useMemo(
    () => (chordMultiSelect.length > 0 ? chordMultiSelect : [selectedChordStep]),
    [chordMultiSelect, selectedChordStep]
  );
  const leadTargetSteps = useMemo(
    () => (leadMultiSelect.length > 0 ? leadMultiSelect : [selectedLeadStep]),
    [leadMultiSelect, selectedLeadStep]
  );

  const updateBdTargetSteps = useCallback(
    (patch: Partial<DrumStep>) => {
      for (const idx of bdTargetSteps) {
        updateBdStep(idx, patch);
      }
    },
    [bdTargetSteps, updateBdStep]
  );

  const transposeChordTargetSteps = useCallback(
    (delta: number) => {
      for (const idx of chordTargetSteps) {
        const cur = chordSteps[idx] ?? defaultSynthNoteStep();
        const nextNote = Math.max(24, Math.min(96, cur.note + delta));
        updateChordStep(idx, { note: nextNote });
      }
    },
    [chordTargetSteps, chordSteps, updateChordStep]
  );

  const transposeLeadTargetSteps = useCallback(
    (delta: number) => {
      for (const idx of leadTargetSteps) {
        const cur = leadSteps[idx] ?? defaultSynthNoteStep();
        const nextNote = Math.max(24, Math.min(96, cur.note + delta));
        updateLeadStep(idx, { note: nextNote });
      }
    },
    [leadTargetSteps, leadSteps, updateLeadStep]
  );

  const toggleMultiSelect = useCallback(
    (
      setter: Dispatch<SetStateAction<number[]>>,
      focusSetter: Dispatch<SetStateAction<number>>,
      idx: number
    ) => {
      setter((prev) => {
        if (prev.includes(idx)) {
          const next = prev.filter((i) => i !== idx);
          if (next.length > 0) {
            focusSetter(next[next.length - 1]);
          }
          return next;
        }
        focusSetter(idx);
        return [...prev, idx].sort((a, b) => a - b);
      });
    },
    []
  );

  const setStepMultiSelected = useCallback(
    (
      setter: Dispatch<SetStateAction<number[]>>,
      focusSetter: Dispatch<SetStateAction<number>>,
      idx: number,
      selected: boolean
    ) => {
      setter((prev) => {
        const has = prev.includes(idx);
        if (selected) {
          if (has) return prev;
          focusSetter(idx);
          return [...prev, idx].sort((a, b) => a - b);
        }
        if (!has) return prev;
        const next = prev.filter((i) => i !== idx);
        if (next.length > 0) {
          focusSetter(next[next.length - 1]);
        }
        return next;
      });
    },
    []
  );

  const applyFxPaint = useCallback(
    (stepIdx: number, stamp: boolean) => {
      if (stamp) {
        if (!latestRef.current.fxSeqEnabled) {
          sendCommand({ type: "set_fx_seq_enabled", enabled: true });
        }
        sendCommand({
          type: "set_fx_seq_step",
          step: stepIdx,
          value: {
            punch_in: lastSelectedFx,
            x: clamp01(latestRef.current.masterDj.punch_in_x ?? 0.5),
            y: clamp01(latestRef.current.masterDj.punch_in_y ?? 0.5),
          },
        });
      } else {
        sendCommand({
          type: "set_fx_seq_step",
          step: stepIdx,
          value: defaultFxSeqStep(),
        });
      }
    },
    [lastSelectedFx, sendCommand]
  );

  const handleStepPointerDown = useCallback(
    (lane: PaintLane, stepIdx: number, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        if (lane === "bd") {
          const selectValue = !bdMultiSelect.includes(stepIdx);
          setStepMultiSelected(setBdMultiSelect, setSelectedBdStep, stepIdx, selectValue);
          dragPaintRef.current = {
            lane,
            mode: "select",
            paintActive: selectValue,
            visited: new Set([stepIdx]),
          };
        } else if (lane === "chord") {
          const selectValue = !chordMultiSelect.includes(stepIdx);
          setStepMultiSelected(setChordMultiSelect, setSelectedChordStep, stepIdx, selectValue);
          dragPaintRef.current = {
            lane,
            mode: "select",
            paintActive: selectValue,
            visited: new Set([stepIdx]),
          };
        } else if (lane === "lead") {
          const selectValue = !leadMultiSelect.includes(stepIdx);
          setStepMultiSelected(setLeadMultiSelect, setSelectedLeadStep, stepIdx, selectValue);
          dragPaintRef.current = {
            lane,
            mode: "select",
            paintActive: selectValue,
            visited: new Set([stepIdx]),
          };
        }
        return;
      }

      if (lane === "bd") {
        const cur = bdSteps[stepIdx];
        if (!cur) return;
        const paintActive = !cur.active;
        setBdMultiSelect([]);
        setSelectedBdStep(stepIdx);
        updateBdStep(stepIdx, { active: paintActive });
        dragPaintRef.current = {
          lane,
          mode: "paint",
          paintActive,
          visited: new Set([stepIdx]),
        };
      } else if (lane === "chord") {
        const cur = chordSteps[stepIdx] ?? defaultSynthNoteStep();
        const paintActive = !cur.active;
        setChordMultiSelect([]);
        setSelectedChordStep(stepIdx);
        updateChordStep(stepIdx, { active: paintActive });
        dragPaintRef.current = {
          lane,
          mode: "paint",
          paintActive,
          visited: new Set([stepIdx]),
        };
      } else if (lane === "lead") {
        const cur = leadSteps[stepIdx] ?? defaultSynthNoteStep();
        const paintActive = !cur.active;
        setLeadMultiSelect([]);
        setSelectedLeadStep(stepIdx);
        updateLeadStep(stepIdx, { active: paintActive });
        dragPaintRef.current = {
          lane,
          mode: "paint",
          paintActive,
          visited: new Set([stepIdx]),
        };
      } else {
        const cur = fxSteps[stepIdx] ?? defaultFxSeqStep();
        const paintActive = cur.punch_in === "off";
        applyFxPaint(stepIdx, paintActive);
        dragPaintRef.current = {
          lane,
          mode: "paint",
          paintActive,
          visited: new Set([stepIdx]),
        };
      }
    },
    [
      applyFxPaint,
      bdMultiSelect,
      bdSteps,
      chordMultiSelect,
      chordSteps,
      fxSteps,
      leadMultiSelect,
      leadSteps,
      setStepMultiSelected,
      updateBdStep,
      updateChordStep,
      updateLeadStep,
    ]
  );

  const handleStepPointerEnter = useCallback(
    (lane: PaintLane, stepIdx: number, e: ReactPointerEvent<HTMLElement>) => {
      const drag = dragPaintRef.current;
      if (!drag || drag.lane !== lane) return;
      if (e.buttons === 0) {
        dragPaintRef.current = null;
        return;
      }
      if (drag.visited.has(stepIdx)) return;
      drag.visited.add(stepIdx);

      if (drag.mode === "select") {
        if (lane === "bd") {
          setStepMultiSelected(setBdMultiSelect, setSelectedBdStep, stepIdx, drag.paintActive);
        } else if (lane === "chord") {
          setStepMultiSelected(
            setChordMultiSelect,
            setSelectedChordStep,
            stepIdx,
            drag.paintActive
          );
        } else if (lane === "lead") {
          setStepMultiSelected(setLeadMultiSelect, setSelectedLeadStep, stepIdx, drag.paintActive);
        }
        return;
      }

      if (lane === "bd") {
        setSelectedBdStep(stepIdx);
        updateBdStep(stepIdx, { active: drag.paintActive });
      } else if (lane === "chord") {
        setSelectedChordStep(stepIdx);
        updateChordStep(stepIdx, { active: drag.paintActive });
      } else if (lane === "lead") {
        setSelectedLeadStep(stepIdx);
        updateLeadStep(stepIdx, { active: drag.paintActive });
      } else {
        applyFxPaint(stepIdx, drag.paintActive);
      }
    },
    [applyFxPaint, setStepMultiSelected, updateBdStep, updateChordStep, updateLeadStep]
  );

  // Cleanly end drag-paint on global pointerup / pointercancel / blur
  useEffect(() => {
    const endDrag = () => {
      dragPaintRef.current = null;
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    window.addEventListener("blur", endDrag);
    return () => {
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      window.removeEventListener("blur", endDrag);
    };
  }, []);

  const engagePunchPad = useCallback(
    (fx: PunchInFx) => {
      const { telemetry: tel, masterDj: dj, fxRec: rec, fxSeqEnabled: seqOn } = latestRef.current;
      setLastSelectedFx(fx);
      if (dj.punch_in_hold && dj.punch_in === fx) {
        sendCommand({ type: "set_punch_in_fx", fx: "off" });
        return;
      }
      sendCommand({ type: "set_punch_in_fx", fx });
      if (rec && tel.playing) {
        const step = tel.current_step % 16;
        if (!seqOn) {
          sendCommand({ type: "set_fx_seq_enabled", enabled: true });
        }
        sendCommand({
          type: "set_fx_seq_step",
          step,
          value: {
            punch_in: fx,
            x: clamp01(dj.punch_in_x ?? 0.5),
            y: clamp01(dj.punch_in_y ?? 0.5),
          },
        });
      }
    },
    [sendCommand]
  );

  const releasePunchPad = useCallback(() => {
    if (!latestRef.current.masterDj.punch_in_hold) {
      sendCommand({ type: "set_punch_in_fx", fx: "off" });
    }
  }, [sendCommand]);

  // Keyboard shortcuts 1-8 for Punch-In FX pads
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isEditableTarget(e.target)) {
        setBdMultiSelect((prev) => (prev.length > 0 ? [] : prev));
        setChordMultiSelect((prev) => (prev.length > 0 ? [] : prev));
        setLeadMultiSelect((prev) => (prev.length > 0 ? [] : prev));
        return;
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      const pad = PUNCH_PADS.find((p) => p.key === e.key);
      if (!pad) return;
      e.preventDefault();
      activeKeyFxRef.current = pad.fx;
      engagePunchPad(pad.fx);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const pad = PUNCH_PADS.find((p) => p.key === e.key);
      if (!pad) return;
      if (activeKeyFxRef.current === pad.fx) {
        activeKeyFxRef.current = null;
        releasePunchPad();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [engagePunchPad, releasePunchPad]);

  // XY Pad pointer handling
  const updateXyFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = xyPadRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = clamp01((clientX - rect.left) / rect.width);
      const y = clamp01(1 - (clientY - rect.top) / rect.height);
      sendCommand({ type: "set_punch_in_xy", x, y });
      const { telemetry: tel, masterDj: dj, fxRec: rec, fxSeqEnabled: seqOn } = latestRef.current;
      if (rec && tel.playing && dj.punch_in !== "off") {
        if (!seqOn) {
          sendCommand({ type: "set_fx_seq_enabled", enabled: true });
        }
        sendCommand({
          type: "set_fx_seq_step",
          step: tel.current_step % 16,
          value: { punch_in: dj.punch_in, x, y },
        });
      }
    },
    [sendCommand]
  );

  const handleXyPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    xyDraggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateXyFromPointer(e.clientX, e.clientY);
  };

  const handleXyPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!xyDraggingRef.current) return;
    e.preventDefault();
    updateXyFromPointer(e.clientX, e.clientY);
  };

  const handleXyPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!xyDraggingRef.current) return;
    xyDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // Synth 1-click fill helpers
  const fillChordPattern = (preset: "dub" | "house9" | "clear") => {
    const map: Record<number, { note: number; accent?: boolean }> =
      preset === "dub"
        ? { 3: { note: 53, accent: true }, 10: { note: 55 }, 14: { note: 53 } }
        : preset === "house9"
          ? { 2: { note: 57, accent: true }, 7: { note: 60 }, 11: { note: 62, accent: true }, 14: { note: 57 } }
          : {};
    if (preset === "dub") {
      updateChordParams({
        muted: false,
        chord_type: "dub_techno",
        cutoff: 0.46,
        resonance: 0.4,
        decay: 0.38,
        delay_send: 0.56,
        reverb_send: 0.42,
      });
    } else if (preset === "house9") {
      updateChordParams({
        muted: false,
        chord_type: "house9th",
        cutoff: 0.58,
        resonance: 0.32,
        decay: 0.44,
        delay_send: 0.45,
        reverb_send: 0.38,
      });
    }
    for (let s = 0; s < 16; s++) {
      const hit = map[s];
      sendCommand({
        type: "set_chord_step",
        step: s,
        value: hit
          ? { active: true, note: hit.note, velocity: hit.accent ? 0.96 : 0.84, accent: Boolean(hit.accent) }
          : { ...defaultSynthNoteStep(), active: false },
      });
    }
  };

  const fillLeadPattern = (preset: "fm_arp" | "supersaw" | "drone" | "clear") => {
    const map: Record<number, { note: number; accent?: boolean }> =
      preset === "fm_arp"
        ? {
            0: { note: 60, accent: true },
            2: { note: 63 },
            3: { note: 67 },
            6: { note: 70, accent: true },
            8: { note: 60 },
            10: { note: 67 },
            12: { note: 65 },
            14: { note: 63, accent: true },
          }
        : preset === "supersaw"
          ? {
              0: { note: 69, accent: true },
              4: { note: 72 },
              7: { note: 74, accent: true },
              10: { note: 72 },
              14: { note: 67 },
            }
          : preset === "drone"
            ? { 0: { note: 53, accent: true }, 8: { note: 56 } }
            : {};

    if (preset === "fm_arp") {
      updateLeadParams({
        muted: false,
        engine: "fm_pluck",
        timbre: 0.68,
        cutoff: 0.72,
        decay: 0.34,
        drive: 0.3,
        delay_send: 0.44,
        reverb_send: 0.32,
      });
    } else if (preset === "supersaw") {
      updateLeadParams({
        muted: false,
        engine: "supersaw",
        timbre: 0.58,
        cutoff: 0.66,
        decay: 0.5,
        drive: 0.25,
        delay_send: 0.36,
        reverb_send: 0.44,
      });
    } else if (preset === "drone") {
      updateLeadParams({
        muted: false,
        engine: "drone_pad",
        timbre: 0.45,
        cutoff: 0.48,
        decay: 0.82,
        drive: 0.2,
        sidechain: 0.68,
        delay_send: 0.35,
        reverb_send: 0.62,
      });
    }

    for (let s = 0; s < 16; s++) {
      const hit = map[s];
      sendCommand({
        type: "set_lead_step",
        step: s,
        value: hit
          ? { active: true, note: hit.note, velocity: hit.accent ? 0.96 : 0.85, accent: Boolean(hit.accent) }
          : { ...defaultSynthNoteStep(), active: false },
      });
    }
  };

  // 1-Click Jam Presets
  const applyJamPreset = (preset: "techno_rumble" | "melodic_808" | "dub_chord" | "acid_zap") => {
    setPresetClickedCount((c) => c + 1);
    const clearLocks = {
      lock_tune: null,
      lock_decay: null,
      lock_attack: null,
      lock_drive: null,
      lock_model: null,
      lock_note: null,
    };

    const setBdSteps = (
      activeMap: Record<number, Partial<DrumStep>>
    ) => {
      for (let s = 0; s < 16; s++) {
        const base = bdSteps[s];
        const cfg = activeMap[s];
        sendCommand({
          type: "set_drum_step",
          track: "BD",
          step: s,
          value: {
            ...base,
            ...clearLocks,
            active: Boolean(cfg),
            accent: false,
            velocity: 0.88,
            ...(cfg ?? {}),
          },
        });
      }
    };

    if (preset === "techno_rumble") {
      sendCommand({
        type: "set_drum_voice",
        track: "BD",
        params: {
          ...bdVoice,
          model: "hard_rumble",
          tune: 0.38,
          decay: 0.62,
          tone: 0.45,
          attack: 0.68,
          overdrive_on: true,
          overdrive_send: 0.42,
          drift: 0.25,
        },
      });
      sendCommand({ type: "set_drum_voice_drift", track: "BD", drift: 0.25 });
      sendCommand({ type: "set_kit_morph", morph: 0.28 });
      setBdSteps({
        0: { active: true, accent: true },
        4: { active: true },
        8: { active: true, accent: true },
        12: { active: true },
        15: { active: true, velocity: 0.7, lock_tune: 0.3, lock_decay: 0.35, lock_drive: 0.55 },
      });
      fillChordPattern("dub");
      fillLeadPattern("drone");
      return;
    }

    if (preset === "melodic_808") {
      sendCommand({
        type: "set_drum_voice",
        track: "BD",
        params: {
          ...bdVoice,
          model: "melodic808",
          tune: 0.5,
          decay: 0.78,
          tone: 0.55,
          attack: 0.48,
          overdrive_on: true,
          overdrive_send: 0.28,
          drift: 0.15,
        },
      });
      sendCommand({ type: "set_drum_voice_drift", track: "BD", drift: 0.15 });
      sendCommand({ type: "set_kit_morph", morph: 0.12 });
      setBdSteps({
        0: { active: true, accent: true, lock_note: 36, lock_decay: 0.85 },
        3: { active: true, lock_note: 39 },
        6: { active: true, lock_note: 41 },
        10: { active: true, accent: true, lock_note: 43, lock_decay: 0.82 },
        12: { active: true, lock_note: 34 },
        14: { active: true, lock_note: 36 },
      });
      updateChordParams({
        muted: false,
        chord_type: "minor7",
        shape: 0.55,
        cutoff: 0.58,
        resonance: 0.24,
        decay: 0.55,
        sidechain: 0.5,
        level: 0.68,
        delay_send: 0.32,
        reverb_send: 0.44,
      });
      for (let s = 0; s < 16; s++) {
        const hit = s === 0 ? 60 : s === 6 ? 63 : s === 12 ? 58 : null;
        sendCommand({
          type: "set_chord_step",
          step: s,
          value: hit
            ? { active: true, note: hit, velocity: 0.88, accent: s === 0 }
            : { ...defaultSynthNoteStep(), active: false },
        });
      }
      fillLeadPattern("fm_arp");
      return;
    }

    if (preset === "dub_chord") {
      sendCommand({
        type: "set_drum_voice",
        track: "BD",
        params: {
          ...bdVoice,
          model: "tr808",
          tune: 0.46,
          decay: 0.56,
          tone: 0.5,
          attack: 0.52,
          overdrive_on: false,
          overdrive_send: 0.12,
          drift: 0.2,
        },
      });
      sendCommand({ type: "set_drum_voice_drift", track: "BD", drift: 0.2 });
      sendCommand({ type: "set_kit_morph", morph: 0.18 });
      setBdSteps({
        0: { active: true, accent: true },
        4: { active: true },
        8: { active: true, lock_decay: 0.72 },
        12: { active: true },
        14: { active: true, velocity: 0.65, lock_tune: 0.58, lock_decay: 0.3 },
      });
      fillChordPattern("house9");
      fillLeadPattern("supersaw");
      return;
    }

    // acid_zap
    sendCommand({
      type: "set_drum_voice",
      track: "BD",
      params: {
        ...bdVoice,
        model: "zap_sub",
        tune: 0.54,
        decay: 0.5,
        tone: 0.72,
        attack: 0.78,
        overdrive_on: true,
        overdrive_send: 0.55,
        drift: 0.32,
      },
    });
    sendCommand({ type: "set_drum_voice_drift", track: "BD", drift: 0.32 });
    sendCommand({ type: "set_kit_morph", morph: 0.35 });
    setBdSteps({
      0: { active: true, accent: true },
      4: { active: true },
      8: { active: true, accent: true },
      11: { active: true, lock_model: "fm_punch", lock_tune: 0.72, lock_drive: 0.75 },
      12: { active: true },
      15: { active: true, lock_tune: 0.66, lock_attack: 0.9 },
    });
    updateChordParams({
      muted: false,
      chord_type: "sus4",
      shape: 0.38,
      cutoff: 0.64,
      resonance: 0.52,
      decay: 0.28,
      sidechain: 0.6,
      level: 0.64,
      delay_send: 0.42,
      reverb_send: 0.26,
    });
    for (let s = 0; s < 16; s++) {
      const hit = s === 0 ? 55 : s === 6 ? 58 : s === 12 ? 60 : null;
      sendCommand({
        type: "set_chord_step",
        step: s,
        value: hit
          ? { active: true, note: hit, velocity: 0.9, accent: s === 0 }
          : { ...defaultSynthNoteStep(), active: false },
      });
    }
    fillLeadPattern("fm_arp");
  };

  const inspectedBdStep: DrumStep = bdSteps[selectedBdStep] ?? bdSteps[0];
  const inspectedChordStep: SynthNoteStep = chordSteps[selectedChordStep] ?? defaultSynthNoteStep();
  const inspectedLeadStep: SynthNoteStep = leadSteps[selectedLeadStep] ?? defaultSynthNoteStep();

  const allBdTargetsActive = bdTargetSteps.every((idx) => Boolean(bdSteps[idx]?.active));
  const allChordTargetsAccented = chordTargetSteps.every((idx) =>
    Boolean((chordSteps[idx] ?? defaultSynthNoteStep()).accent)
  );
  const allLeadTargetsAccented = leadTargetSteps.every((idx) =>
    Boolean((leadSteps[idx] ?? defaultSynthNoteStep()).accent)
  );

  // Signatures for tutorial step auto-detection
  const bdLocksSig = useMemo(
    () =>
      bdSteps
        .slice(0, 16)
        .map(
          (s) =>
            `${s.lock_tune ?? ""}|${s.lock_decay ?? ""}|${s.lock_attack ?? ""}|${s.lock_drive ?? ""}|${s.lock_model ?? ""}|${s.lock_note ?? ""}`
        )
        .join(";"),
    [bdSteps]
  );

  const fxStepsSig = useMemo(
    () =>
      fxSteps
        .slice(0, 16)
        .map((s) => `${s.punch_in}:${Math.round(s.x * 100)}:${Math.round(s.y * 100)}`)
        .join(";"),
    [fxSteps]
  );

  const synthStateSig = useMemo(
    () =>
      JSON.stringify({
        c: chordParams,
        l: leadParams,
        cs: chordSteps.slice(0, 16).map((s) => [s.active, s.note, s.accent]),
        ls: leadSteps.slice(0, 16).map((s) => [s.active, s.note, s.accent]),
      }),
    [chordParams, leadParams, chordSteps, leadSteps]
  );

  const stepBaselineRef = useRef<{
    step: number;
    presetClicks: number;
    bdModel: DrumVoiceModel;
    bdDrift: number;
    kitMorph: number;
    bdLocksSig: string;
    xyX: number;
    xyY: number;
    fxSeqEnabled: boolean;
    fxStepsSig: string;
    synthStateSig: string;
  } | null>(null);

  // Capture baseline snapshot whenever tutorial opens or step changes
  useEffect(() => {
    if (!tutorialOpen) {
      stepBaselineRef.current = null;
      return;
    }
    stepBaselineRef.current = {
      step: tutorialStep,
      presetClicks: presetClickedCount,
      bdModel: bdVoice.model,
      bdDrift,
      kitMorph,
      bdLocksSig,
      xyX: masterDj.punch_in_x,
      xyY: masterDj.punch_in_y,
      fxSeqEnabled,
      fxStepsSig,
      synthStateSig,
    };
    const targetKey = LIVE_JAM_TUTORIAL_STEPS[tutorialStep]?.target;
    if (targetKey) {
      const el = targetRefs.current[targetKey];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
    // Intentionally snapshot only when tutorialOpen or tutorialStep changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutorialOpen, tutorialStep]);

  // Real-time auto-detection of tutorial step completion
  useEffect(() => {
    if (!tutorialOpen) return;
    const base = stepBaselineRef.current;
    if (!base || base.step !== tutorialStep) return;

    let detected = false;
    switch (tutorialStep) {
      case 0:
        detected = telemetry.playing || presetClickedCount > base.presetClicks;
        break;
      case 1:
        detected = bdVoice.model !== base.bdModel;
        break;
      case 2:
        detected =
          Math.abs(bdDrift - base.bdDrift) > 0.005 ||
          Math.abs(kitMorph - base.kitMorph) > 0.005;
        break;
      case 3:
        detected = bdLocksSig !== base.bdLocksSig;
        break;
      case 4:
        detected =
          masterDj.punch_in !== "off" ||
          Math.abs(masterDj.punch_in_x - base.xyX) > 0.01 ||
          Math.abs(masterDj.punch_in_y - base.xyY) > 0.01;
        break;
      case 5:
        detected =
          (!base.fxSeqEnabled && fxSeqEnabled) || fxStepsSig !== base.fxStepsSig;
        break;
      case 6:
        detected = synthStateSig !== base.synthStateSig;
        break;
      default:
        break;
    }

    if (detected) {
      setCompletedSteps((prev) => {
        if (prev[tutorialStep]) return prev;
        const next = [...prev];
        next[tutorialStep] = true;
        return next;
      });
    }
  }, [
    tutorialOpen,
    tutorialStep,
    telemetry.playing,
    presetClickedCount,
    bdVoice.model,
    bdDrift,
    kitMorph,
    bdLocksSig,
    masterDj.punch_in,
    masterDj.punch_in_x,
    masterDj.punch_in_y,
    fxSeqEnabled,
    fxStepsSig,
    synthStateSig,
  ]);

  // Clean up any pending tutorial demo timer on unmount
  useEffect(() => {
    return () => {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, []);

  const markTutorialDone = useCallback(() => {
    setTutorialDone(true);
    try {
      window.localStorage.setItem(LIVE_JAM_TUTORIAL_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors in restricted environments
    }
  }, []);

  const handleTutorialFinish = useCallback(() => {
    markTutorialDone();
    setTutorialOpen(false);
  }, [markTutorialDone]);

  const handleTutorialRestart = useCallback(() => {
    setCompletedSteps(LIVE_JAM_TUTORIAL_STEPS.map(() => false));
    setTutorialStep(0);
  }, []);

  const runTutorialDemo = useCallback(() => {
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    switch (tutorialStep) {
      case 0:
        applyJamPreset("techno_rumble");
        sendCommand({ type: "set_playing", playing: true });
        break;
      case 1:
        updateBdVoice({ model: "fm_punch" });
        sendCommand({ type: "trigger_drum", track: "BD", velocity: 0.95, accent: false });
        break;
      case 2:
        sendCommand({ type: "set_drum_voice_drift", track: "BD", drift: 0.45 });
        sendCommand({ type: "set_kit_morph", morph: 0.48 });
        break;
      case 3:
        setSelectedBdStep(15);
        updateBdStep(15, {
          active: true,
          lock_model: "zap_sub",
          lock_tune: 0.72,
          lock_drive: 0.8,
        });
        break;
      case 4:
        sendCommand({ type: "set_punch_in_xy", x: 0.35, y: 0.75 });
        sendCommand({ type: "set_punch_in_fx", fx: "crush" });
        demoTimerRef.current = window.setTimeout(() => {
          sendCommand({ type: "set_punch_in_fx", fx: "off" });
          demoTimerRef.current = null;
        }, 900);
        break;
      case 5:
        sendCommand({ type: "set_fx_seq_enabled", enabled: true });
        sendCommand({
          type: "set_fx_seq_step",
          step: 13,
          value: { punch_in: "beat_repeat_sixteenth", x: 0.5, y: 0.75 },
        });
        sendCommand({
          type: "set_fx_seq_step",
          step: 14,
          value: { punch_in: "beat_repeat_sixteenth", x: 0.65, y: 0.8 },
        });
        sendCommand({
          type: "set_fx_seq_step",
          step: 15,
          value: { punch_in: "wash_out", x: 0.7, y: 0.85 },
        });
        break;
      case 6:
        fillChordPattern("house9");
        fillLeadPattern("fm_arp");
        break;
      default:
        break;
    }
  }, [tutorialStep, applyJamPreset, sendCommand, updateBdVoice, updateBdStep, fillChordPattern, fillLeadPattern]);

  const activeTutTarget: TutorialTargetKey | null = tutorialOpen
    ? (LIVE_JAM_TUTORIAL_STEPS[tutorialStep]?.target ?? null)
    : null;

  return (
    <section className="lj-panel" aria-label="SYNTEC T-8+ Live Jam Panel">
      {/* ================================================================
          HEADER & INSTANT JAM PRESETS
         ================================================================ */}
      <header className="lj-header">
        <div className="lj-header-left">
          <h2 className="lj-title">
            <span className="lj-title-accent">★</span> SYNTEC T-8+ // LIVE JAM
          </h2>
          <button
            type="button"
            className={`lj-play-btn ${telemetry.playing ? "is-playing" : ""} ${
              activeTutTarget === "presets" ? "lj-tut-spotlight" : ""
            }`}
            onClick={() => sendCommand({ type: "set_playing", playing: !telemetry.playing })}
          >
            {telemetry.playing ? "■ STOP" : "▶ PLAY"}
          </button>
          <div
            className={`lj-morph-box ${activeTutTarget === "drift_morph" ? "lj-tut-spotlight" : ""}`}
          >
            <span className="lj-morph-label">KIT MORPH</span>
            <input
              type="range"
              className="lj-range lj-range-amber"
              aria-label="Kit Morph"
              min={0}
              max={1}
              step={0.01}
              value={kitMorph}
              onChange={(e) =>
                sendCommand({ type: "set_kit_morph", morph: clamp01(parseFloat(e.target.value)) })
              }
            />
            <span className="lj-morph-val">{pct(kitMorph)}</span>
          </div>
          <button
            type="button"
            className={`lj-tut-entry-btn ${tutorialOpen ? "is-active" : ""} ${
              !tutorialDone && !tutorialOpen ? "is-pulse" : ""
            }`}
            onClick={() => setTutorialOpen((open) => !open)}
            aria-expanded={tutorialOpen}
            title="Abrir tutorial interactivo paso a paso"
          >
            ? TUTORIAL
          </button>
        </div>

        <div
          ref={setTargetRef("presets")}
          className={`lj-header-right ${activeTutTarget === "presets" ? "lj-tut-spotlight" : ""}`}
        >
          {activeTutTarget === "presets" && (
            <span className="lj-tut-badge">👈 PRUEBA AQUÍ</span>
          )}
          <span className="lj-preset-label">JAM PRESETS:</span>
          <button type="button" className="lj-preset-btn" onClick={() => applyJamPreset("techno_rumble")}>
            Techno Rumble
          </button>
          <button type="button" className="lj-preset-btn" onClick={() => applyJamPreset("melodic_808")}>
            Melodic 808
          </button>
          <button type="button" className="lj-preset-btn" onClick={() => applyJamPreset("dub_chord")}>
            Dub Chord Jam
          </button>
          <button type="button" className="lj-preset-btn" onClick={() => applyJamPreset("acid_zap")}>
            Acid Zap
          </button>
          <button type="button" className="lj-close-btn" onClick={onClose} aria-label="Close Live Jam Panel" title="Close">
            ×
          </button>
        </div>
      </header>

      {tutorialOpen && (
        <LiveJamTutorialBar
          stepIndex={tutorialStep}
          completedSteps={completedSteps}
          onPrev={() => setTutorialStep((s) => Math.max(0, s - 1))}
          onNext={() => setTutorialStep((s) => Math.min(LIVE_JAM_TUTORIAL_STEPS.length - 1, s + 1))}
          onJump={(idx) => setTutorialStep(idx)}
          onRunDemo={runTutorialDemo}
          onRestart={handleTutorialRestart}
          onFinish={handleTutorialFinish}
          onClose={() => setTutorialOpen(false)}
        />
      )}

      {/* ================================================================
          BLOCK 1 — BASS DRUM MULTI-MACHINE, DRIFT & PER-STEP P-LOCKS
         ================================================================ */}
      <div className="lj-block lj-block-bd">
        <div className="lj-block-head">
          <h3 className="lj-block-title">
            <span className="lj-tag-amber">01 //</span> BASS DRUM MULTI-MACHINE, DRIFT &amp; P-LOCKS
          </h3>
          <div
            ref={setTargetRef("bd_machine")}
            className={`lj-pill-row ${activeTutTarget === "bd_machine" ? "lj-tut-spotlight" : ""}`}
          >
            {activeTutTarget === "bd_machine" && (
              <span className="lj-tut-badge">👈 PRUEBA AQUÍ</span>
            )}
            {BD_MACHINES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`lj-pill ${bdVoice.model === m.id ? "is-active-amber" : ""}`}
                onClick={() => updateBdVoice({ model: m.id })}
              >
                {m.label}
              </button>
            ))}
            <button
              type="button"
              className="lj-hit-btn"
              onPointerDown={() =>
                sendCommand({ type: "trigger_drum", track: "BD", velocity: 0.95, accent: false })
              }
            >
              HIT BD
            </button>
          </div>
        </div>

        <div className="lj-sliders-grid">
          <label className="lj-slider-card">
            <span className="lj-slider-top">
              <span>TUNE</span>
              <span className="lj-slider-val">{pct(bdVoice.tune)}</span>
            </span>
            <input
              type="range"
              className="lj-range lj-range-amber"
              min={0}
              max={1}
              step={0.01}
              value={bdVoice.tune}
              onChange={(e) => updateBdVoice({ tune: parseFloat(e.target.value) })}
            />
          </label>
          <label className="lj-slider-card">
            <span className="lj-slider-top">
              <span>DECAY</span>
              <span className="lj-slider-val">{pct(bdVoice.decay)}</span>
            </span>
            <input
              type="range"
              className="lj-range lj-range-amber"
              min={0}
              max={1}
              step={0.01}
              value={bdVoice.decay}
              onChange={(e) => updateBdVoice({ decay: parseFloat(e.target.value) })}
            />
          </label>
          <label className="lj-slider-card">
            <span className="lj-slider-top">
              <span>TONE</span>
              <span className="lj-slider-val">{pct(bdVoice.tone)}</span>
            </span>
            <input
              type="range"
              className="lj-range lj-range-amber"
              min={0}
              max={1}
              step={0.01}
              value={bdVoice.tone}
              onChange={(e) => updateBdVoice({ tone: parseFloat(e.target.value) })}
            />
          </label>
          <label className="lj-slider-card">
            <span className="lj-slider-top">
              <span>ATTACK</span>
              <span className="lj-slider-val">{pct(bdVoice.attack)}</span>
            </span>
            <input
              type="range"
              className="lj-range lj-range-amber"
              min={0}
              max={1}
              step={0.01}
              value={bdVoice.attack}
              onChange={(e) => updateBdVoice({ attack: parseFloat(e.target.value) })}
            />
          </label>
          <label
            ref={setTargetRef("drift_morph")}
            className={`lj-slider-card ${activeTutTarget === "drift_morph" ? "lj-tut-spotlight" : ""}`}
          >
            {activeTutTarget === "drift_morph" && (
              <span className="lj-tut-badge">👈 PRUEBA AQUÍ</span>
            )}
            <span className="lj-slider-top">
              <span>DRIFT</span>
              <span className="lj-slider-val">{pct(bdDrift)}</span>
            </span>
            <input
              type="range"
              className="lj-range lj-range-amber"
              min={0}
              max={1}
              step={0.01}
              value={bdDrift}
              onChange={(e) =>
                sendCommand({
                  type: "set_drum_voice_drift",
                  track: "BD",
                  drift: clamp01(parseFloat(e.target.value)),
                })
              }
            />
          </label>
          <label className="lj-slider-card">
            <span className="lj-slider-top">
              <span>OD</span>
              <span className="lj-slider-val">{pct(bdVoice.overdrive_send)}</span>
            </span>
            <input
              type="range"
              className="lj-range lj-range-amber"
              min={0}
              max={1}
              step={0.01}
              value={bdVoice.overdrive_send}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                updateBdVoice({ overdrive_send: v, overdrive_on: v > 0.01 });
              }}
            />
          </label>
        </div>

        {/* 16-Step BD Sequencer Strip + P-Lock Inspector */}
        <div
          ref={setTargetRef("plocks")}
          className={`lj-tut-group ${activeTutTarget === "plocks" ? "lj-tut-spotlight" : ""}`}
        >
          {activeTutTarget === "plocks" && (
            <span className="lj-tut-badge">👈 PRUEBA AQUÍ</span>
          )}
          <div className="lj-strip-hint">
            <span>Arrastra para pintar · Ctrl+Clic o Ctrl+Arrastra para seleccionar varios pasos</span>
          </div>
          <div className="lj-step-strip" role="group" aria-label="Bass Drum 16-Step Sequencer">
          {Array.from({ length: 16 }, (_, stepIdx) => {
            const st = bdSteps[stepIdx];
            const locked = hasStepLocks(st);
            const isPlayhead = activePlayStep === stepIdx;
            const isMultiSelected = bdMultiSelect.includes(stepIdx);
            const isSelected = bdMultiSelect.length === 0 && selectedBdStep === stepIdx;
            return (
              <div
                key={stepIdx}
                className={`lj-step-cell ${stepIdx % 4 === 0 ? "is-beat" : ""} ${
                  isSelected ? "is-selected" : ""
                } ${isMultiSelected ? "is-multi-selected" : ""} ${isPlayhead ? "is-playhead" : ""}`}
                onPointerEnter={(e) => handleStepPointerEnter("bd", stepIdx, e)}
              >
                <button
                  type="button"
                  className={`lj-step-pad ${st.active ? "is-active-amber" : ""}`}
                  onPointerDown={(e) => handleStepPointerDown("bd", stepIdx, e)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (e.ctrlKey || e.metaKey) {
                        toggleMultiSelect(setBdMultiSelect, setSelectedBdStep, stepIdx);
                      } else {
                        setBdMultiSelect([]);
                        setSelectedBdStep(stepIdx);
                        updateBdStep(stepIdx, { active: !st.active });
                      }
                    }
                  }}
                  aria-pressed={isMultiSelected ? true : st.active}
                  title={`Paso ${stepIdx + 1}: arrastra para pintar · Ctrl+Clic para seleccionar`}
                >
                  <span>{st.active ? (st.lock_note != null ? midiToNoteName(st.lock_note) : "BD") : "·"}</span>
                </button>
                <button
                  type="button"
                  className="lj-step-foot"
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey) {
                      toggleMultiSelect(setBdMultiSelect, setSelectedBdStep, stepIdx);
                    } else {
                      setBdMultiSelect([]);
                      setSelectedBdStep(stepIdx);
                    }
                  }}
                  title={`Seleccionar Paso ${stepIdx + 1} para P-Locks (Ctrl+Clic para selección múltiple)`}
                >
                  <span>{String(stepIdx + 1).padStart(2, "0")}</span>
                  {locked && <span className="lj-lock-dot" aria-label="Locked" />}
                </button>
              </div>
            );
          })}
        </div>

        {/* P-Lock Inspector */}
        <div className="lj-plock-box">
          <div className="lj-plock-head">
            <div className="lj-pill-row">
              {bdMultiSelect.length > 0 ? (
                <>
                  <span className="lj-sel-pill">BD · {formatMultiSelectLabel(bdMultiSelect)}</span>
                  <button
                    type="button"
                    className="lj-sel-clear-btn"
                    onClick={() => setBdMultiSelect([])}
                  >
                    × Limpiar
                  </button>
                </>
              ) : (
                <span className="lj-plock-title">
                  STEP {String(selectedBdStep + 1).padStart(2, "0")} P-LOCK INSPECTOR
                  {inspectedBdStep.active ? " • ACTIVE" : " • OFF"}
                </span>
              )}
            </div>
            <div className="lj-pill-row">
              <button
                type="button"
                className={`lj-pill ${allBdTargetsActive ? "is-active-amber" : ""}`}
                onClick={() => updateBdTargetSteps({ active: !allBdTargetsActive })}
              >
                {allBdTargetsActive ? "STEP ON" : "STEP OFF"}
              </button>
              <button
                type="button"
                className="lj-pill"
                onClick={() =>
                  updateBdTargetSteps({
                    lock_tune: null,
                    lock_decay: null,
                    lock_attack: null,
                    lock_drive: null,
                    lock_model: null,
                    lock_note: null,
                  })
                }
              >
                Clear Locks
              </button>
            </div>
          </div>

          <div className="lj-plock-grid">
            {/* Lock Tune */}
            <div className={`lj-plock-item ${inspectedBdStep.lock_tune != null ? "is-locked" : ""}`}>
              <label className="lj-plock-toggle">
                <span>
                  <input
                    type="checkbox"
                    checked={inspectedBdStep.lock_tune != null}
                    onChange={(e) =>
                      updateBdTargetSteps({
                        lock_tune: e.target.checked ? bdVoice.tune : null,
                      })
                    }
                  />{" "}
                  Lock Tune
                </span>
                <span>{inspectedBdStep.lock_tune != null ? pct(inspectedBdStep.lock_tune) : "—"}</span>
              </label>
              <input
                type="range"
                className="lj-range lj-range-amber"
                min={0}
                max={1}
                step={0.01}
                value={inspectedBdStep.lock_tune ?? bdVoice.tune}
                onChange={(e) =>
                  updateBdTargetSteps({ lock_tune: parseFloat(e.target.value) })
                }
              />
            </div>

            {/* Lock Decay */}
            <div className={`lj-plock-item ${inspectedBdStep.lock_decay != null ? "is-locked" : ""}`}>
              <label className="lj-plock-toggle">
                <span>
                  <input
                    type="checkbox"
                    checked={inspectedBdStep.lock_decay != null}
                    onChange={(e) =>
                      updateBdTargetSteps({
                        lock_decay: e.target.checked ? bdVoice.decay : null,
                      })
                    }
                  />{" "}
                  Lock Decay
                </span>
                <span>{inspectedBdStep.lock_decay != null ? pct(inspectedBdStep.lock_decay) : "—"}</span>
              </label>
              <input
                type="range"
                className="lj-range lj-range-amber"
                min={0}
                max={1}
                step={0.01}
                value={inspectedBdStep.lock_decay ?? bdVoice.decay}
                onChange={(e) =>
                  updateBdTargetSteps({ lock_decay: parseFloat(e.target.value) })
                }
              />
            </div>

            {/* Lock Attack */}
            <div className={`lj-plock-item ${inspectedBdStep.lock_attack != null ? "is-locked" : ""}`}>
              <label className="lj-plock-toggle">
                <span>
                  <input
                    type="checkbox"
                    checked={inspectedBdStep.lock_attack != null}
                    onChange={(e) =>
                      updateBdTargetSteps({
                        lock_attack: e.target.checked ? bdVoice.attack : null,
                      })
                    }
                  />{" "}
                  Lock Attack
                </span>
                <span>{inspectedBdStep.lock_attack != null ? pct(inspectedBdStep.lock_attack) : "—"}</span>
              </label>
              <input
                type="range"
                className="lj-range lj-range-amber"
                min={0}
                max={1}
                step={0.01}
                value={inspectedBdStep.lock_attack ?? bdVoice.attack}
                onChange={(e) =>
                  updateBdTargetSteps({ lock_attack: parseFloat(e.target.value) })
                }
              />
            </div>

            {/* Lock Drive */}
            <div className={`lj-plock-item ${inspectedBdStep.lock_drive != null ? "is-locked" : ""}`}>
              <label className="lj-plock-toggle">
                <span>
                  <input
                    type="checkbox"
                    checked={inspectedBdStep.lock_drive != null}
                    onChange={(e) =>
                      updateBdTargetSteps({
                        lock_drive: e.target.checked ? Math.max(0.3, bdVoice.overdrive_send) : null,
                      })
                    }
                  />{" "}
                  Lock Drive
                </span>
                <span>{inspectedBdStep.lock_drive != null ? pct(inspectedBdStep.lock_drive) : "—"}</span>
              </label>
              <input
                type="range"
                className="lj-range lj-range-amber"
                min={0}
                max={1}
                step={0.01}
                value={inspectedBdStep.lock_drive ?? bdVoice.overdrive_send}
                onChange={(e) =>
                  updateBdTargetSteps({ lock_drive: parseFloat(e.target.value) })
                }
              />
            </div>

            {/* Lock Machine */}
            <div className={`lj-plock-item ${inspectedBdStep.lock_model != null ? "is-locked" : ""}`}>
              <span className="lj-plock-toggle">
                <span>Lock Machine</span>
                <span>{inspectedBdStep.lock_model ? "ON" : "—"}</span>
              </span>
              <select
                className="lj-select"
                aria-label="Lock BD Machine"
                value={inspectedBdStep.lock_model ?? ""}
                onChange={(e) =>
                  updateBdTargetSteps({
                    lock_model: (e.target.value || null) as DrumVoiceModel | null,
                  })
                }
              >
                <option value="">— Inherit ({bdVoice.model}) —</option>
                {BD_MACHINES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Lock Note (Melodic 808) */}
            <div className={`lj-plock-item ${inspectedBdStep.lock_note != null ? "is-locked" : ""}`}>
              <span className="lj-plock-toggle">
                <span>Lock Note (808)</span>
                <span>
                  {inspectedBdStep.lock_note != null ? midiToNoteName(inspectedBdStep.lock_note) : "—"}
                </span>
              </span>
              <select
                className="lj-select"
                aria-label="Lock BD Note"
                value={inspectedBdStep.lock_note != null ? String(inspectedBdStep.lock_note) : ""}
                onChange={(e) =>
                  updateBdTargetSteps({
                    lock_note: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              >
                <option value="">— Inherit —</option>
                {BD_LOCK_NOTES.map((n) => (
                  <option key={n} value={n}>
                    {midiToNoteName(n)} ({n})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* ================================================================
          BLOCK 2 — 8-PAD PUNCH-IN FX + XY PAD + 16-STEP FX SEQUENCER
         ================================================================ */}
      <div className="lj-block lj-block-fx">
        <div className="lj-block-head">
          <h3 className="lj-block-title">
            <span className="lj-tag-magenta">02 //</span> 8-PAD PUNCH-IN FX + XY PAD + FX SEQUENCER
          </h3>
          <div className={`lj-pill-row ${activeTutTarget === "fx_seq" ? "lj-tut-spotlight" : ""}`}>
            <button
              type="button"
              className={`lj-pill ${fxSeqEnabled ? "is-active-cyan" : ""}`}
              onClick={() => sendCommand({ type: "set_fx_seq_enabled", enabled: !fxSeqEnabled })}
            >
              FX SEQ {fxSeqEnabled ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              className={`lj-pill lj-rec-btn ${fxRec ? "is-rec" : ""}`}
              onClick={() => setFxRec((r) => !r)}
              title="Record live Punch-In pads & XY movements into the 16-step FX Sequencer"
            >
              ● FX REC
            </button>
            <button
              type="button"
              className={`lj-pill ${masterDj.punch_in_hold ? "is-active-magenta" : ""}`}
              onClick={() =>
                sendCommand({ type: "set_punch_in_hold", hold: !masterDj.punch_in_hold })
              }
            >
              HOLD {masterDj.punch_in_hold ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              className="lj-pill"
              onClick={() => sendCommand({ type: "clear_fx_seq" })}
            >
              CLEAR FX
            </button>
          </div>
        </div>

        <div
          ref={setTargetRef("punch_xy")}
          className={`lj-fx-layout ${activeTutTarget === "punch_xy" ? "lj-tut-spotlight" : ""}`}
        >
          {activeTutTarget === "punch_xy" && (
            <span className="lj-tut-badge">👈 PRUEBA AQUÍ</span>
          )}
          <div className="lj-pad-grid" role="group" aria-label="8-Pad Punch-In FX">
            {PUNCH_PADS.map((pad) => {
              const isActive = masterDj.punch_in === pad.fx;
              return (
                <button
                  key={pad.fx}
                  type="button"
                  className={`lj-fx-pad ${isActive ? "is-active" : ""}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    engagePunchPad(pad.fx);
                  }}
                  onPointerUp={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    releasePunchPad();
                  }}
                  onPointerCancel={() => releasePunchPad()}
                >
                  <span className="lj-fx-pad-key">{pad.key}</span>
                  <span className="lj-fx-pad-name">{pad.label}</span>
                  <span className="lj-fx-pad-sub">{pad.sub}</span>
                </button>
              );
            })}
          </div>

          <div className="lj-xy-wrap">
            <div
              ref={xyPadRef}
              className="lj-xy-pad"
              role="application"
              aria-label="Punch-In FX XY Pad"
              onPointerDown={handleXyPointerDown}
              onPointerMove={handleXyPointerMove}
              onPointerUp={handleXyPointerUp}
              onPointerCancel={handleXyPointerUp}
            >
              <span className="lj-xy-axis-y">Y: DEPTH / MIX</span>
              <span className="lj-xy-axis-x">X: FREQ / RATE</span>
              <div
                className="lj-xy-cross-h"
                style={{ top: `${(1 - clamp01(masterDj.punch_in_y)) * 100}%` }}
              />
              <div
                className="lj-xy-cross-v"
                style={{ left: `${clamp01(masterDj.punch_in_x) * 100}%` }}
              />
              <div
                className="lj-xy-reticle"
                style={{
                  left: `${clamp01(masterDj.punch_in_x) * 100}%`,
                  top: `${(1 - clamp01(masterDj.punch_in_y)) * 100}%`,
                }}
              />
            </div>
            <div className="lj-xy-readout">
              <span>X (FREQ/RATE): {pct(masterDj.punch_in_x)}</span>
              <span>Y (DEPTH/MIX): {pct(masterDj.punch_in_y)}</span>
            </div>
          </div>
        </div>

        {/* 16-Step FX Sequencer Lane */}
        <div
          ref={setTargetRef("fx_seq")}
          className={`lj-tut-group ${activeTutTarget === "fx_seq" ? "lj-tut-spotlight" : ""}`}
        >
          {activeTutTarget === "fx_seq" && (
            <span className="lj-tut-badge">👈 PRUEBA AQUÍ</span>
          )}
          <div className="lj-fx-seq-bar">
            <span className="lj-preset-label">
              16-STEP FX LANE · Arrastra para pintar {FX_SHORT_BY_TYPE[lastSelectedFx] ?? "FX"} o borrar · Teclas 1–8 disparan pads
            </span>
          </div>
          <div className="lj-step-strip" role="group" aria-label="16-Step FX Sequencer">
            {Array.from({ length: 16 }, (_, stepIdx) => {
              const st = fxSteps[stepIdx] ?? defaultFxSeqStep();
              const active = st.punch_in !== "off";
              const isPlayhead = activePlayStep === stepIdx;
              const abbr = active ? (FX_SHORT_BY_TYPE[st.punch_in] ?? "FX") : "—";
              return (
                <div
                  key={stepIdx}
                  className={`lj-step-cell ${stepIdx % 4 === 0 ? "is-beat" : ""} ${
                    isPlayhead ? "is-playhead" : ""
                  }`}
                  onPointerEnter={(e) => handleStepPointerEnter("fx", stepIdx, e)}
                >
                  <button
                    type="button"
                    className={`lj-step-pad ${active ? "is-active-magenta" : ""}`}
                    onPointerDown={(e) => handleStepPointerDown("fx", stepIdx, e)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        applyFxPaint(stepIdx, !active);
                      }
                    }}
                    title={
                      active
                        ? `Paso ${stepIdx + 1}: ${st.punch_in} (clic o arrastra para borrar)`
                        : `Paso ${stepIdx + 1}: clic o arrastra para pintar ${lastSelectedFx}`
                    }
                  >
                    <span>{abbr}</span>
                  </button>
                  <div className="lj-step-foot">{String(stepIdx + 1).padStart(2, "0")}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================================================================
          BLOCK 3 — MODERN SYNTH RACK (CHORD/STAB + MODERN LEAD/PAD)
         ================================================================ */}
      <div
        ref={setTargetRef("synths")}
        className={`lj-block lj-block-synths ${activeTutTarget === "synths" ? "lj-tut-spotlight" : ""}`}
      >
        {activeTutTarget === "synths" && (
          <span className="lj-tut-badge">👈 PRUEBA AQUÍ</span>
        )}
        <div className="lj-block-head">
          <h3 className="lj-block-title">
            <span className="lj-tag-cyan">03 //</span> MODERN SYNTH RACK — CHORD / STAB &amp; LEAD / PAD
          </h3>
        </div>

        <div className="lj-synth-grid">
          {/* SYNTH A — CHORD / STAB */}
          <div className="lj-synth-card lj-synth-card-chord">
            <div className="lj-synth-head">
              <span className="lj-block-title">
                <span className="lj-tag-cyan">SYNTH A //</span> CHORD / STAB
              </span>
              <div className="lj-synth-actions">
                <button
                  type="button"
                  className={`lj-pill ${!chordParams.muted ? "is-active-cyan" : ""}`}
                  onClick={() => updateChordParams({ muted: !chordParams.muted })}
                >
                  {chordParams.muted ? "MUTED" : "ON"}
                </button>
                <button
                  type="button"
                  className="lj-pill"
                  onPointerDown={() =>
                    sendCommand({
                      type: "trigger_chord_preview",
                      note: inspectedChordStep.note || 60,
                      velocity: 0.9,
                    })
                  }
                >
                  AUDITION
                </button>
                <button type="button" className="lj-mini-btn" onClick={() => fillChordPattern("dub")}>
                  Dub Stabs
                </button>
                <button type="button" className="lj-mini-btn" onClick={() => fillChordPattern("house9")}>
                  House 9th
                </button>
                <button type="button" className="lj-mini-btn" onClick={() => fillChordPattern("clear")}>
                  Clear
                </button>
              </div>
            </div>

            <div className="lj-pill-row" role="group" aria-label="Chord Type">
              {CHORD_TYPES.map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  className={`lj-pill ${chordParams.chord_type === ct.id ? "is-active-cyan" : ""}`}
                  onClick={() => updateChordParams({ chord_type: ct.id })}
                >
                  {ct.label}
                </button>
              ))}
            </div>

            <div className="lj-sliders-grid-4">
              {(
                [
                  ["SHAPE", "shape"],
                  ["CUTOFF", "cutoff"],
                  ["RESO", "resonance"],
                  ["DECAY", "decay"],
                  ["SIDECHAIN", "sidechain"],
                  ["LEVEL", "level"],
                  ["DLY", "delay_send"],
                  ["REV", "reverb_send"],
                ] as const
              ).map(([label, key]) => (
                <label key={key} className="lj-slider-card">
                  <span className="lj-slider-top">
                    <span>{label}</span>
                    <span className="lj-slider-val">{pct(chordParams[key])}</span>
                  </span>
                  <input
                    type="range"
                    className="lj-range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={chordParams[key]}
                    onChange={(e) => updateChordParams({ [key]: parseFloat(e.target.value) })}
                  />
                </label>
              ))}
            </div>

            <div className="lj-strip-hint">
              <span>Arrastra para pintar · Ctrl+Clic o Ctrl+Arrastra para seleccionar y cambiar tono</span>
            </div>
            <div className="lj-step-strip" role="group" aria-label="Chord 16-Step Sequencer">
              {Array.from({ length: 16 }, (_, stepIdx) => {
                const st = chordSteps[stepIdx] ?? defaultSynthNoteStep();
                const isPlayhead = activePlayStep === stepIdx;
                const isMultiSelected = chordMultiSelect.includes(stepIdx);
                const isSelected = chordMultiSelect.length === 0 && selectedChordStep === stepIdx;
                return (
                  <div
                    key={stepIdx}
                    className={`lj-step-cell ${stepIdx % 4 === 0 ? "is-beat" : ""} ${
                      isSelected ? "is-selected" : ""
                    } ${isMultiSelected ? "is-multi-selected" : ""} ${isPlayhead ? "is-playhead" : ""}`}
                    onPointerEnter={(e) => handleStepPointerEnter("chord", stepIdx, e)}
                  >
                    <button
                      type="button"
                      className={`lj-step-pad ${st.active ? "is-active-cyan" : ""}`}
                      onPointerDown={(e) => handleStepPointerDown("chord", stepIdx, e)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          if (e.ctrlKey || e.metaKey) {
                            toggleMultiSelect(setChordMultiSelect, setSelectedChordStep, stepIdx);
                          } else {
                            setChordMultiSelect([]);
                            setSelectedChordStep(stepIdx);
                            updateChordStep(stepIdx, { active: !st.active });
                          }
                        }
                      }}
                      aria-pressed={isMultiSelected ? true : st.active}
                      title={`Paso ${stepIdx + 1}: arrastra para pintar · Ctrl+Clic para seleccionar`}
                    >
                      <span className="lj-step-note-text">
                        {st.active ? midiToNoteName(st.note) : "·"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="lj-step-foot"
                      onClick={(e) => {
                        if (e.ctrlKey || e.metaKey) {
                          toggleMultiSelect(setChordMultiSelect, setSelectedChordStep, stepIdx);
                        } else {
                          setChordMultiSelect([]);
                          setSelectedChordStep(stepIdx);
                        }
                      }}
                    >
                      {String(stepIdx + 1).padStart(2, "0")}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="lj-note-editor">
              {chordMultiSelect.length > 0 ? (
                <>
                  <span className="lj-sel-pill">{formatMultiSelectLabel(chordMultiSelect)}</span>
                  <button
                    type="button"
                    className="lj-sel-clear-btn"
                    onClick={() => setChordMultiSelect([])}
                  >
                    × Limpiar
                  </button>
                </>
              ) : (
                <span className="lj-note-step-tag">
                  CHORD STEP {String(selectedChordStep + 1).padStart(2, "0")}
                </span>
              )}
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeChordTargetSteps(-12)}
              >
                -12
              </button>
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeChordTargetSteps(-1)}
              >
                -1
              </button>
              <select
                className="lj-select lj-note-select"
                aria-label="Chord Step Note"
                value={inspectedChordStep.note}
                onChange={(e) => {
                  const note = Number(e.target.value);
                  for (const idx of chordTargetSteps) {
                    updateChordStep(idx, { note });
                  }
                }}
              >
                {SYNTH_NOTES.map((n) => (
                  <option key={n} value={n}>
                    {midiToNoteName(n)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeChordTargetSteps(1)}
              >
                +1
              </button>
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeChordTargetSteps(12)}
              >
                +12
              </button>
              <button
                type="button"
                className={`lj-mini-btn ${allChordTargetsAccented ? "is-on" : ""}`}
                onClick={() => {
                  const nextAcc = !allChordTargetsAccented;
                  for (const idx of chordTargetSteps) {
                    updateChordStep(idx, { accent: nextAcc });
                  }
                }}
              >
                ACC
              </button>
            </div>
          </div>

          {/* SYNTH B — MODERN LEAD / PAD */}
          <div className="lj-synth-card lj-synth-card-lead">
            <div className="lj-synth-head">
              <span className="lj-block-title">
                <span className="lj-tag-emerald">SYNTH B //</span> MODERN LEAD / PAD
              </span>
              <div className="lj-synth-actions">
                <button
                  type="button"
                  className={`lj-pill ${!leadParams.muted ? "is-active-emerald" : ""}`}
                  onClick={() => updateLeadParams({ muted: !leadParams.muted })}
                >
                  {leadParams.muted ? "MUTED" : "ON"}
                </button>
                <button
                  type="button"
                  className="lj-pill"
                  onPointerDown={() =>
                    sendCommand({
                      type: "trigger_lead_preview",
                      note: inspectedLeadStep.note || 60,
                      velocity: 0.9,
                    })
                  }
                >
                  AUDITION
                </button>
                <button type="button" className="lj-mini-btn" onClick={() => fillLeadPattern("fm_arp")}>
                  FM Arp
                </button>
                <button type="button" className="lj-mini-btn" onClick={() => fillLeadPattern("supersaw")}>
                  Supersaw Hook
                </button>
                <button type="button" className="lj-mini-btn" onClick={() => fillLeadPattern("drone")}>
                  Hypnotic Pad
                </button>
                <button type="button" className="lj-mini-btn" onClick={() => fillLeadPattern("clear")}>
                  Clear
                </button>
              </div>
            </div>

            <div className="lj-pill-row" role="group" aria-label="Lead Engine">
              {LEAD_ENGINES.map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  className={`lj-pill ${leadParams.engine === eng.id ? "is-active-emerald" : ""}`}
                  onClick={() => updateLeadParams({ engine: eng.id })}
                >
                  {eng.label}
                </button>
              ))}
            </div>

            <div className="lj-sliders-grid-4">
              {(
                [
                  ["TIMBRE", "timbre"],
                  ["CUTOFF", "cutoff"],
                  ["DECAY", "decay"],
                  ["DRIVE", "drive"],
                  ["SIDECHAIN", "sidechain"],
                  ["LEVEL", "level"],
                  ["DLY", "delay_send"],
                  ["REV", "reverb_send"],
                ] as const
              ).map(([label, key]) => (
                <label key={key} className="lj-slider-card">
                  <span className="lj-slider-top">
                    <span>{label}</span>
                    <span className="lj-slider-val">{pct(leadParams[key])}</span>
                  </span>
                  <input
                    type="range"
                    className="lj-range lj-range-emerald"
                    min={0}
                    max={1}
                    step={0.01}
                    value={leadParams[key]}
                    onChange={(e) => updateLeadParams({ [key]: parseFloat(e.target.value) })}
                  />
                </label>
              ))}
            </div>

            <div className="lj-strip-hint">
              <span>Arrastra para pintar · Ctrl+Clic o Ctrl+Arrastra para seleccionar y cambiar tono</span>
            </div>
            <div className="lj-step-strip" role="group" aria-label="Lead 16-Step Sequencer">
              {Array.from({ length: 16 }, (_, stepIdx) => {
                const st = leadSteps[stepIdx] ?? defaultSynthNoteStep();
                const isPlayhead = activePlayStep === stepIdx;
                const isMultiSelected = leadMultiSelect.includes(stepIdx);
                const isSelected = leadMultiSelect.length === 0 && selectedLeadStep === stepIdx;
                return (
                  <div
                    key={stepIdx}
                    className={`lj-step-cell ${stepIdx % 4 === 0 ? "is-beat" : ""} ${
                      isSelected ? "is-selected" : ""
                    } ${isMultiSelected ? "is-multi-selected" : ""} ${isPlayhead ? "is-playhead" : ""}`}
                    onPointerEnter={(e) => handleStepPointerEnter("lead", stepIdx, e)}
                  >
                    <button
                      type="button"
                      className={`lj-step-pad ${st.active ? "is-active-emerald" : ""}`}
                      onPointerDown={(e) => handleStepPointerDown("lead", stepIdx, e)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          if (e.ctrlKey || e.metaKey) {
                            toggleMultiSelect(setLeadMultiSelect, setSelectedLeadStep, stepIdx);
                          } else {
                            setLeadMultiSelect([]);
                            setSelectedLeadStep(stepIdx);
                            updateLeadStep(stepIdx, { active: !st.active });
                          }
                        }
                      }}
                      aria-pressed={isMultiSelected ? true : st.active}
                      title={`Paso ${stepIdx + 1}: arrastra para pintar · Ctrl+Clic para seleccionar`}
                    >
                      <span className="lj-step-note-text">
                        {st.active ? midiToNoteName(st.note) : "·"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="lj-step-foot"
                      onClick={(e) => {
                        if (e.ctrlKey || e.metaKey) {
                          toggleMultiSelect(setLeadMultiSelect, setSelectedLeadStep, stepIdx);
                        } else {
                          setLeadMultiSelect([]);
                          setSelectedLeadStep(stepIdx);
                        }
                      }}
                    >
                      {String(stepIdx + 1).padStart(2, "0")}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="lj-note-editor">
              {leadMultiSelect.length > 0 ? (
                <>
                  <span className="lj-sel-pill">{formatMultiSelectLabel(leadMultiSelect)}</span>
                  <button
                    type="button"
                    className="lj-sel-clear-btn"
                    onClick={() => setLeadMultiSelect([])}
                  >
                    × Limpiar
                  </button>
                </>
              ) : (
                <span className="lj-note-step-tag">
                  LEAD STEP {String(selectedLeadStep + 1).padStart(2, "0")}
                </span>
              )}
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeLeadTargetSteps(-12)}
              >
                -12
              </button>
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeLeadTargetSteps(-1)}
              >
                -1
              </button>
              <select
                className="lj-select lj-note-select"
                aria-label="Lead Step Note"
                value={inspectedLeadStep.note}
                onChange={(e) => {
                  const note = Number(e.target.value);
                  for (const idx of leadTargetSteps) {
                    updateLeadStep(idx, { note });
                  }
                }}
              >
                {SYNTH_NOTES.map((n) => (
                  <option key={n} value={n}>
                    {midiToNoteName(n)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeLeadTargetSteps(1)}
              >
                +1
              </button>
              <button
                type="button"
                className="lj-mini-btn"
                onClick={() => transposeLeadTargetSteps(12)}
              >
                +12
              </button>
              <button
                type="button"
                className={`lj-mini-btn ${allLeadTargetsAccented ? "is-on" : ""}`}
                onClick={() => {
                  const nextAcc = !allLeadTargetsAccented;
                  for (const idx of leadTargetSteps) {
                    updateLeadStep(idx, { accent: nextAcc });
                  }
                }}
              >
                ACC
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
