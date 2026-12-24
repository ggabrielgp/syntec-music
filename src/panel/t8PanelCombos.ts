import {
  BassStep,
  DELAY_DIVISIONS,
  DrumTrack,
  midiToNoteName,
  SelectedTrack,
  SubStepMode,
} from "../types/t8";

export type PanelEditMode =
  | { kind: "shuffle" }
  | { kind: "delay_send"; target: SelectedTrack | "MIX_IN" }
  | { kind: "reverb_send"; target: SelectedTrack | "MIX_IN" }
  | { kind: "sidechain" }
  | { kind: "write"; scope: "Ptn" | "ALL" };

export type HeldStepRhythmField = "prob" | "vel";
export type HeldStepBassField = "note" | "accent" | "slide";

export interface SubStepEditState {
  track: DrumTrack;
  step: number;
  probMode: boolean;
}

export const SUB_STEP_CYCLE: readonly SubStepMode[] = [
  "off",
  "double",
  "triple",
  "quad",
  "flam",
] as const;

export const SUB_STEP_LABELS: Record<SubStepMode, string> = {
  off: "OFF",
  double: "1_2",
  triple: "1_3",
  quad: "1_4",
  flam: "FLAn",
};

/** 16th-note step equivalents for each of the 16 official Roland T-8 DELAY_DIVISIONS. */
export const DELAY_DIVISION_STEPS: readonly number[] = [
  0.5, // 1_32
  2 / 3, // 16t
  0.75, // 32d
  1, // 1_16
  4 / 3, // 8t
  1.5, // 16d
  2, // 1_8
  8 / 3, // 4t
  3, // 8d
  4, // 1_4
  16 / 3, // 2t
  6, // 4d
  8, // 1_2
  32 / 3, // 1t
  12, // 2d
  16, // 1_1
] as const;

export function cycleSubStep(current: SubStepMode): SubStepMode {
  const idx = SUB_STEP_CYCLE.indexOf(current);
  if (idx < 0) return "double";
  return SUB_STEP_CYCLE[(idx + 1) % SUB_STEP_CYCLE.length];
}

export function formatSubStep(mode: SubStepMode): string {
  return SUB_STEP_LABELS[mode] ?? "OFF";
}

export function delayDivisionToSteps(divIndex: number): number {
  const clamped = Math.max(0, Math.min(DELAY_DIVISION_STEPS.length - 1, Math.round(divIndex)));
  return DELAY_DIVISION_STEPS[clamped];
}

export function formatDelayDivisionDisplay(divIndex: number): string {
  const clamped = Math.max(0, Math.min(DELAY_DIVISIONS.length - 1, Math.round(divIndex)));
  return DELAY_DIVISIONS[clamped].replace("_", "-");
}

export function formatProbability(p: number): string {
  const clamped = Math.round(Math.max(0, Math.min(100, p)));
  return `P.${clamped}`;
}

export function formatVelocity(v: number): string {
  const clamped = Math.round(Math.max(0, Math.min(10, v)));
  return `v.${clamped}`;
}

export function formatSidechain(depth: number): string {
  const pct = Math.round(Math.max(0, Math.min(1, depth)) * 100);
  return pct <= 0 ? "OFF" : String(pct);
}

export function formatAccentAmount(n: number): string {
  const clamped = Math.round(Math.max(0, Math.min(255, n)));
  return clamped <= 0 ? "OFF" : String(clamped);
}

export function formatShuffle(shuffle: number): string {
  const pct = Math.round(Math.max(-0.5, Math.min(0.5, shuffle)) * 100);
  return `SH.${pct}`;
}

export function formatSend127(norm: number): string {
  const clamped = Math.round(Math.max(0, Math.min(1, norm)) * 127);
  return String(clamped);
}

export function formatTranspose(semitones: number): string {
  const s = Math.round(Math.max(-12, Math.min(12, semitones)));
  return `tr.${s > 0 ? `+${s}` : s}`;
}

export function formatBassStepEdit(step: BassStep, field: HeldStepBassField): string {
  if (field === "accent") {
    return step.accent ? "A.On" : "A.OF";
  }
  if (field === "slide") {
    return step.slide ? "S.On" : "S.OF";
  }
  if (step.tie) {
    return "n.tIE";
  }
  if (!step.active) {
    return "n.oFF";
  }
  return `n.${midiToNoteName(step.note)}`;
}

/**
 * Encodes a BassStep note state into a linear encoder range [0..86]:
 * 0 = n.oFF, 1..85 = MIDI 12 (C0) .. 96 (C7), 86 = n.tIE.
 */
export function bassStepNoteToEncoder(step: BassStep): number {
  if (step.tie) return 86;
  if (!step.active) return 0;
  return Math.max(1, Math.min(85, Math.round(step.note) - 11));
}

export function encoderToBassStep(prev: BassStep, encoderValue: number): BassStep {
  const rounded = Math.round(Math.max(0, Math.min(86, encoderValue)));
  if (rounded === 0) {
    return { ...prev, active: false, tie: false };
  }
  if (rounded === 86) {
    return { ...prev, active: false, tie: true };
  }
  return { ...prev, active: true, tie: false, note: rounded + 11 };
}

export function formatBassStepNoteEncoder(encoderValue: number): string {
  const rounded = Math.round(Math.max(0, Math.min(86, encoderValue)));
  if (rounded === 0) return "n.oFF";
  if (rounded === 86) return "n.tIE";
  return `n.${midiToNoteName(rounded + 11)}`;
}

export function cycleBassStepField(field: HeldStepBassField): HeldStepBassField {
  if (field === "note") return "accent";
  if (field === "accent") return "slide";
  return "note";
}
