import {
  ControlAllParams,
  MasterDjParams,
  PunchInFx,
  ReleaseFx,
  TransitionLooperParams,
} from "../types/t8";

export type XyPadMode = "filter_reso" | "filter_xfade" | "xfade_send";

export type MidiCcTargetId =
  | "crossfader"
  | "dj_filter"
  | "dj_resonance"
  | "iso_low"
  | "iso_mid"
  | "iso_high"
  | "looper_mix"
  | "looper_filter"
  | "ctrl_decay"
  | "ctrl_drive";

export type MidiTriggerTargetId =
  | "drop_bar_1"
  | "freeze_1b"
  | "kill_low"
  | "punch_stutter"
  | "punch_riser"
  | "slot_1"
  | "slot_2"
  | "slot_3"
  | "slot_4";

export type MidiTargetId = MidiCcTargetId | MidiTriggerTargetId;

export interface MidiBinding {
  kind: "cc" | "note";
  /** MIDI channel 0..15, or null to match any channel. */
  channel: number | null;
  /** CC or note number 0..127. */
  number: number;
}

export type MidiMapping = Partial<Record<MidiTargetId, MidiBinding>>;

export interface MidiTargetMeta {
  id: MidiTargetId;
  label: string;
  category: "cc" | "trigger";
}

export const MIDI_TARGETS: readonly MidiTargetMeta[] = [
  { id: "crossfader", label: "Crossfader A↔B", category: "cc" },
  { id: "dj_filter", label: "Master Filter", category: "cc" },
  { id: "dj_resonance", label: "Filter Resonance", category: "cc" },
  { id: "iso_low", label: "Isolator Low", category: "cc" },
  { id: "iso_mid", label: "Isolator Mid", category: "cc" },
  { id: "iso_high", label: "Isolator High", category: "cc" },
  { id: "looper_mix", label: "Looper Mix", category: "cc" },
  { id: "looper_filter", label: "Looper Filter", category: "cc" },
  { id: "ctrl_decay", label: "Control All Decay", category: "cc" },
  { id: "ctrl_drive", label: "Control All Drive", category: "cc" },
  { id: "drop_bar_1", label: "Drop Bar 1", category: "trigger" },
  { id: "freeze_1b", label: "Freeze 1 Bar", category: "trigger" },
  { id: "kill_low", label: "Kill Low", category: "trigger" },
  { id: "punch_stutter", label: "Stutter 1/8 (Hold)", category: "trigger" },
  { id: "punch_riser", label: "Riser (Hold)", category: "trigger" },
  { id: "slot_1", label: "Stem Slot 1", category: "trigger" },
  { id: "slot_2", label: "Stem Slot 2", category: "trigger" },
  { id: "slot_3", label: "Stem Slot 3", category: "trigger" },
  { id: "slot_4", label: "Stem Slot 4", category: "trigger" },
] as const;

export const DEFAULT_MIDI_MAPPING: MidiMapping = {
  crossfader: { kind: "cc", channel: null, number: 1 },
  dj_filter: { kind: "cc", channel: null, number: 2 },
  dj_resonance: { kind: "cc", channel: null, number: 3 },
  iso_low: { kind: "cc", channel: null, number: 4 },
  iso_mid: { kind: "cc", channel: null, number: 5 },
  iso_high: { kind: "cc", channel: null, number: 6 },
  looper_mix: { kind: "cc", channel: null, number: 7 },
  looper_filter: { kind: "cc", channel: null, number: 8 },
  ctrl_decay: { kind: "cc", channel: null, number: 9 },
  ctrl_drive: { kind: "cc", channel: null, number: 10 },
  drop_bar_1: { kind: "note", channel: null, number: 36 },
  freeze_1b: { kind: "note", channel: null, number: 37 },
  kill_low: { kind: "note", channel: null, number: 38 },
  punch_stutter: { kind: "note", channel: null, number: 39 },
  punch_riser: { kind: "note", channel: null, number: 40 },
  slot_1: { kind: "note", channel: null, number: 41 },
  slot_2: { kind: "note", channel: null, number: 42 },
  slot_3: { kind: "note", channel: null, number: 43 },
  slot_4: { kind: "note", channel: null, number: 44 },
};

export type WebMidiStatus =
  | "unsupported"
  | "idle"
  | "connected"
  | "denied"
  | "error";

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MidiLastMessage {
  kind: "cc" | "note_on" | "note_off";
  channel: number;
  number: number;
  value: number;
  target: MidiTargetId | null;
  timestamp: number;
}

export interface LivePerformanceActions {
  readonly masterDj: MasterDjParams;
  readonly snapbackArmed: boolean;
  readonly controlAll: ControlAllParams;
  readonly looper: TransitionLooperParams;
  readonly loopSlotLoaded: readonly [boolean, boolean, boolean, boolean];
  updateMasterDj: (patch: Partial<MasterDjParams>) => void;
  setPunchInFx: (fx: PunchInFx) => void;
  setCrossfader: (position: number) => void;
  updateControlAll: (patch: Partial<ControlAllParams>) => void;
  armDropSnapback: (quantizedToBar: boolean, releaseFx?: ReleaseFx) => void;
  cancelDropSnapback: () => void;
  updateTransitionLooper: (patch: Partial<TransitionLooperParams>) => void;
  toggleTransitionFreeze: (bars?: number) => void;
  /** Auto-loads the starter stem when empty, otherwise toggles quantized play/stop. */
  smartTriggerSlot: (slot: number) => void;
}
