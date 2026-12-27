import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_MIDI_MAPPING,
  LivePerformanceActions,
  MIDI_TARGETS,
  MidiBinding,
  MidiDeviceInfo,
  MidiLastMessage,
  MidiMapping,
  MidiTargetId,
  WebMidiStatus,
} from "./types";

const STORAGE_KEY = "syntec_t8_live_midi_map_v1";

const VALID_TARGET_IDS = new Set<MidiTargetId>(MIDI_TARGETS.map((t) => t.id));
const TARGET_CATEGORY = new Map<MidiTargetId, "cc" | "trigger">(
  MIDI_TARGETS.map((t) => [t.id, t.category])
);

const MOMENTARY_PUNCH_TARGETS: Partial<Record<MidiTargetId, "beat_repeat_eighth" | "noise_riser">> = {
  punch_stutter: "beat_repeat_eighth",
  punch_riser: "noise_riser",
};

const SLOT_TARGET_INDEX: Partial<Record<MidiTargetId, number>> = {
  slot_1: 0,
  slot_2: 1,
  slot_3: 2,
  slot_4: 3,
};

export interface UseWebMidiOptions {
  actions: LivePerformanceActions;
}

export interface UseWebMidiResult {
  status: WebMidiStatus;
  devices: MidiDeviceInfo[];
  lastMessage: MidiLastMessage | null;
  mapping: MidiMapping;
  learningTarget: MidiTargetId | null;
  startLearn: (target: MidiTargetId) => void;
  cancelLearn: () => void;
  clearBinding: (target: MidiTargetId) => void;
  resetMapping: () => void;
  connect: () => Promise<void>;
}

interface ActiveMidiPunch {
  target: MidiTargetId;
  kind: "note" | "cc";
  number: number;
  channel: number;
}

function isWebMidiSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.requestMIDIAccess === "function"
  );
}

function cloneDefaultMapping(): MidiMapping {
  const next: MidiMapping = {};
  for (const key of Object.keys(DEFAULT_MIDI_MAPPING) as MidiTargetId[]) {
    const binding = DEFAULT_MIDI_MAPPING[key];
    if (binding) {
      next[key] = { ...binding };
    }
  }
  return next;
}

function isValidBinding(value: unknown): value is MidiBinding {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.kind !== "cc" && candidate.kind !== "note") return false;
  if (
    typeof candidate.number !== "number" ||
    !Number.isInteger(candidate.number) ||
    candidate.number < 0 ||
    candidate.number > 127
  ) {
    return false;
  }
  if (
    candidate.channel !== null &&
    (typeof candidate.channel !== "number" ||
      !Number.isInteger(candidate.channel) ||
      candidate.channel < 0 ||
      candidate.channel > 15)
  ) {
    return false;
  }
  return true;
}

function loadMapping(): MidiMapping {
  if (typeof window === "undefined") return cloneDefaultMapping();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultMapping();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return cloneDefaultMapping();
    const result: MidiMapping = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (VALID_TARGET_IDS.has(key as MidiTargetId) && isValidBinding(value)) {
        result[key as MidiTargetId] = {
          kind: value.kind,
          channel: value.channel,
          number: value.number,
        };
      }
    }
    return result;
  } catch {
    return cloneDefaultMapping();
  }
}

function persistMapping(mapping: MidiMapping): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mapping));
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
}

function removePersistedMapping(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage quota/privacy mode failures.
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function snapCenter(value: number, center: number, threshold = 0.012): number {
  return Math.abs(value - center) <= threshold ? center : value;
}

function findMatchingTargets(
  mapping: MidiMapping,
  kind: "cc" | "note",
  channel: number,
  number: number
): MidiTargetId[] {
  const matches: MidiTargetId[] = [];
  for (const key of Object.keys(mapping) as MidiTargetId[]) {
    const binding = mapping[key];
    if (!binding) continue;
    if (binding.kind !== kind) continue;
    if (binding.number !== number) continue;
    if (binding.channel !== null && binding.channel !== channel) continue;
    matches.push(key);
  }
  return matches;
}

function dispatchCcTarget(
  target: MidiTargetId,
  normalized: number,
  actions: LivePerformanceActions
): void {
  const v = clamp01(normalized);
  switch (target) {
    case "crossfader":
      actions.setCrossfader(v);
      break;
    case "dj_filter":
      actions.updateMasterDj({ filter: snapCenter(v * 2 - 1, 0) });
      break;
    case "dj_resonance":
      actions.updateMasterDj({ filter_resonance: v });
      break;
    case "iso_low":
      actions.updateMasterDj({ iso_low: snapCenter(v * 2, 1) });
      break;
    case "iso_mid":
      actions.updateMasterDj({ iso_mid: snapCenter(v * 2, 1) });
      break;
    case "iso_high":
      actions.updateMasterDj({ iso_high: snapCenter(v * 2, 1) });
      break;
    case "looper_mix":
      actions.updateTransitionLooper({ mix: v });
      break;
    case "looper_filter":
      actions.updateTransitionLooper({ filter: snapCenter(v * 2 - 1, 0) });
      break;
    case "ctrl_decay":
      actions.updateControlAll({ decay: snapCenter(v * 2 - 1, 0) });
      break;
    case "ctrl_drive":
      actions.updateControlAll({ drive: snapCenter(v * 2 - 1, 0) });
      break;
    default:
      break;
  }
}

export function useWebMidi({ actions }: UseWebMidiOptions): UseWebMidiResult {
  const [status, setStatus] = useState<WebMidiStatus>(() =>
    isWebMidiSupported() ? "idle" : "unsupported"
  );
  const [devices, setDevices] = useState<MidiDeviceInfo[]>([]);
  const [lastMessage, setLastMessage] = useState<MidiLastMessage | null>(null);
  const [mapping, setMapping] = useState<MidiMapping>(() => loadMapping());
  const [learningTarget, setLearningTarget] = useState<MidiTargetId | null>(null);

  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const mappingRef = useRef(mapping);
  mappingRef.current = mapping;

  const learningTargetRef = useRef<MidiTargetId | null>(learningTarget);
  learningTargetRef.current = learningTarget;

  const accessRef = useRef<MIDIAccess | null>(null);
  const attachedInputsRef = useRef<MIDIInput[]>([]);
  const pendingCcRef = useRef<Map<MidiTargetId, number>>(new Map());
  const ccButtonHeldRef = useRef<Set<string>>(new Set());
  const rafIdRef = useRef<number | null>(null);
  const activeMidiPunchRef = useRef<ActiveMidiPunch | null>(null);
  const mountedRef = useRef(true);

  const fireTriggerPress = useCallback(
    (
      target: MidiTargetId,
      kind: "note" | "cc",
      channel: number,
      number: number
    ) => {
      const currentActions = actionsRef.current;
      const slotIdx = SLOT_TARGET_INDEX[target];
      if (slotIdx !== undefined) {
        currentActions.smartTriggerSlot(slotIdx);
        return;
      }

      const punchFx = MOMENTARY_PUNCH_TARGETS[target];
      if (punchFx) {
        activeMidiPunchRef.current = { target, kind, number, channel };
        currentActions.setPunchInFx(punchFx);
        return;
      }

      switch (target) {
        case "drop_bar_1":
          if (currentActions.snapbackArmed) {
            currentActions.cancelDropSnapback();
          } else {
            currentActions.armDropSnapback(true);
          }
          break;
        case "freeze_1b":
          currentActions.toggleTransitionFreeze(1);
          break;
        case "kill_low":
          currentActions.updateMasterDj({
            kill_low: !currentActions.masterDj.kill_low,
          });
          break;
        default:
          break;
      }
    },
    []
  );

  const releaseMomentaryIfMatching = useCallback(
    (
      kind: "note" | "cc",
      channel: number,
      number: number,
      targets: MidiTargetId[]
    ) => {
      const activePunch = activeMidiPunchRef.current;
      if (
        activePunch !== null &&
        activePunch.kind === kind &&
        activePunch.number === number &&
        activePunch.channel === channel &&
        targets.includes(activePunch.target)
      ) {
        activeMidiPunchRef.current = null;
        actionsRef.current.setPunchInFx("off");
      }
    },
    []
  );

  const flushPendingCc = useCallback(() => {
    rafIdRef.current = null;
    const pending = pendingCcRef.current;
    if (pending.size === 0) return;

    const batch = Array.from(pending.entries());
    pending.clear();

    const currentActions = actionsRef.current;
    for (const [target, norm] of batch) {
      dispatchCcTarget(target, norm, currentActions);
    }
  }, []);

  const scheduleCcFlush = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(flushPendingCc);
  }, [flushPendingCc]);

  const detachInputs = useCallback(() => {
    for (const input of attachedInputsRef.current) {
      input.onmidimessage = null;
    }
    attachedInputsRef.current = [];
  }, []);

  const handleMidiMessage = useCallback(
    (event: MIDIMessageEvent) => {
      const data = event.data;
      if (!data || data.length < 2) return;

      const statusByte = data[0];
      const msgType = statusByte & 0xf0;
      const channel = statusByte & 0x0f;
      const number = data[1] ?? 0;
      const value = data[2] ?? 0;
      const timestamp = Date.now();

      if (msgType === 0xb0) {
        const learning = learningTargetRef.current;
        if (learning !== null) {
          const nextBinding: MidiBinding = { kind: "cc", channel: null, number };
          const nextMapping: MidiMapping = {
            ...mappingRef.current,
            [learning]: nextBinding,
          };
          mappingRef.current = nextMapping;
          learningTargetRef.current = null;
          persistMapping(nextMapping);
          if (mountedRef.current) {
            setMapping(nextMapping);
            setLearningTarget(null);
            setLastMessage({
              kind: "cc",
              channel,
              number,
              value,
              target: learning,
              timestamp,
            });
          }
          return;
        }

        const targets = findMatchingTargets(mappingRef.current, "cc", channel, number);
        if (targets.length > 0) {
          const norm = clamp01(value / 127);
          const ccKey = `${channel}:${number}`;
          const isPressed = value >= 64;
          const wasPressed = ccButtonHeldRef.current.has(ccKey);
          if (isPressed) {
            ccButtonHeldRef.current.add(ccKey);
          } else {
            ccButtonHeldRef.current.delete(ccKey);
          }

          let hasContinuous = false;
          for (const target of targets) {
            if (TARGET_CATEGORY.get(target) === "trigger") {
              if (isPressed && !wasPressed) {
                fireTriggerPress(target, "cc", channel, number);
              } else if (!isPressed && wasPressed) {
                releaseMomentaryIfMatching("cc", channel, number, targets);
              }
            } else {
              pendingCcRef.current.set(target, norm);
              hasContinuous = true;
            }
          }
          if (hasContinuous) {
            scheduleCcFlush();
          }
        }

        if (mountedRef.current) {
          setLastMessage({
            kind: "cc",
            channel,
            number,
            value,
            target: targets[0] ?? null,
            timestamp,
          });
        }
        return;
      }

      const isNoteOn = msgType === 0x90 && value > 0;
      const isNoteOff = msgType === 0x80 || (msgType === 0x90 && value === 0);

      if (isNoteOn) {
        const learning = learningTargetRef.current;
        if (learning !== null) {
          // Continuous CC knob targets require CC messages; ignore Notes during CC learn so no dead binding is created.
          if (TARGET_CATEGORY.get(learning) !== "trigger") {
            return;
          }
          const nextBinding: MidiBinding = { kind: "note", channel: null, number };
          const nextMapping: MidiMapping = {
            ...mappingRef.current,
            [learning]: nextBinding,
          };
          mappingRef.current = nextMapping;
          learningTargetRef.current = null;
          persistMapping(nextMapping);
          if (mountedRef.current) {
            setMapping(nextMapping);
            setLearningTarget(null);
            setLastMessage({
              kind: "note_on",
              channel,
              number,
              value,
              target: learning,
              timestamp,
            });
          }
          return;
        }

        const targets = findMatchingTargets(mappingRef.current, "note", channel, number);
        for (const target of targets) {
          fireTriggerPress(target, "note", channel, number);
        }

        if (mountedRef.current) {
          setLastMessage({
            kind: "note_on",
            channel,
            number,
            value,
            target: targets[0] ?? null,
            timestamp,
          });
        }
        return;
      }

      if (isNoteOff) {
        const targets = findMatchingTargets(mappingRef.current, "note", channel, number);
        releaseMomentaryIfMatching("note", channel, number, targets);

        if (mountedRef.current) {
          setLastMessage({
            kind: "note_off",
            channel,
            number,
            value,
            target: targets[0] ?? null,
            timestamp,
          });
        }
      }
    },
    [fireTriggerPress, releaseMomentaryIfMatching, scheduleCcFlush]
  );

  const syncAccessPorts = useCallback(
    (access: MIDIAccess) => {
      const prevIds = new Set(attachedInputsRef.current.map((input) => input.id));
      detachInputs();

      const nextInputs: MIDIInput[] = [];
      const nextDevices: MidiDeviceInfo[] = [];

      access.inputs.forEach((input) => {
        if (input.state === "disconnected") return;
        input.onmidimessage = handleMidiMessage;
        nextInputs.push(input);
        nextDevices.push({
          id: input.id,
          name: input.name || "MIDI Controller",
          manufacturer: input.manufacturer || "",
        });
      });

      const nextIds = new Set(nextInputs.map((input) => input.id));
      const anyDisconnected = Array.from(prevIds).some((id) => !nextIds.has(id));
      if (anyDisconnected) {
        ccButtonHeldRef.current.clear();
        if (activeMidiPunchRef.current !== null) {
          activeMidiPunchRef.current = null;
          actionsRef.current.setPunchInFx("off");
        }
      }

      attachedInputsRef.current = nextInputs;
      if (mountedRef.current) {
        setDevices(nextDevices);
        setStatus(nextDevices.length > 0 ? "connected" : "idle");
      }
    },
    [detachInputs, handleMidiMessage]
  );

  const connect = useCallback(async () => {
    if (!isWebMidiSupported()) {
      if (mountedRef.current) setStatus("unsupported");
      return;
    }

    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      if (!mountedRef.current) return;

      if (accessRef.current && accessRef.current !== access) {
        accessRef.current.onstatechange = null;
      }
      accessRef.current = access;
      access.onstatechange = () => {
        if (!mountedRef.current || accessRef.current !== access) return;
        syncAccessPorts(access);
      };
      syncAccessPorts(access);
    } catch (err) {
      if (!mountedRef.current) return;
      if (
        err instanceof DOMException &&
        (err.name === "SecurityError" || err.name === "NotAllowedError")
      ) {
        setStatus("denied");
      } else {
        setStatus("error");
      }
    }
  }, [syncAccessPorts]);

  const startLearn = useCallback((target: MidiTargetId) => {
    learningTargetRef.current = target;
    setLearningTarget(target);
  }, []);

  const cancelLearn = useCallback(() => {
    learningTargetRef.current = null;
    setLearningTarget(null);
  }, []);

  const clearBinding = useCallback((target: MidiTargetId) => {
    const next: MidiMapping = { ...mappingRef.current };
    delete next[target];
    mappingRef.current = next;
    persistMapping(next);
    setMapping(next);
  }, []);

  const resetMapping = useCallback(() => {
    const defaults = cloneDefaultMapping();
    mappingRef.current = defaults;
    removePersistedMapping();
    setMapping(defaults);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      pendingCcRef.current.clear();
      detachInputs();
      if (accessRef.current) {
        accessRef.current.onstatechange = null;
        accessRef.current = null;
      }
      if (activeMidiPunchRef.current !== null) {
        activeMidiPunchRef.current = null;
        actionsRef.current.setPunchInFx("off");
      }
    };
  }, [detachInputs]);

  return {
    status,
    devices,
    lastMessage,
    mapping,
    learningTarget,
    startLearn,
    cancelLearn,
    clearBinding,
    resetMapping,
    connect,
  };
}
