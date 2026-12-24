import {
  BassParams,
  BassStep,
  BassWaveform,
  DRUM_TRACKS,
  DrumStep,
  DrumVoiceModel,
  DrumVoiceParams,
  FxParams,
  HcMode,
  KitParams,
  normalizeBank,
  Pattern,
  PatternBank,
  PatternSync,
  RhythmScale,
  StepMotion,
  SubStepMode,
  TomMode,
} from "../types/t8";

export const BACKUP_SCHEMA = "syntec-t8-backup";
export const BACKUP_VERSION = 1;
export const BANK_STORAGE_KEY = "syntec_t8_bank_v1";
export const PATTERN_COUNT = 64;
export const STEP_COUNT = 32;
export const DRUM_TRACK_COUNT = 6;

const DRUM_MODELS: readonly DrumVoiceModel[] = ["tr909", "tr808", "tr606"];
const TOM_MODES: readonly TomMode[] = ["tom1", "tom2"];
const HC_MODES: readonly HcMode[] = ["hand_clap", "noise_tom", "high_tom"];
const SUB_STEPS: readonly SubStepMode[] = ["off", "flam", "double", "triple", "quad"];
const RHYTHM_SCALES: readonly RhythmScale[] = ["16", "32", "8-3", "16-3"];
const PATTERN_SYNCS: readonly PatternSync[] = ["off", "once", "always"];
const WAVEFORMS: readonly BassWaveform[] = ["saw", "square"];
const MOTION_KEYS = [
  "cutoff",
  "resonance",
  "env_mod",
  "bass_decay",
  "bd_tune",
  "bd_decay",
  "sd_tune",
  "sd_decay",
  "delay_level",
  "reverb_level",
] as const;

export interface SyntecT8Backup {
  schema: typeof BACKUP_SCHEMA;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  bank: PatternBank;
  persisted: {
    storageKey: typeof BANK_STORAGE_KEY;
  };
}

export type BackupParseResult =
  | { ok: true; backup: SyntecT8Backup; bank: PatternBank }
  | { ok: false; error: string };

class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupValidationError";
  }
}

function fail(message: string): never {
  throw new BackupValidationError(message);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(`${path} debe ser un número válido.`);
  }
  return value;
}

function readClampedNumber(value: unknown, path: string, min: number, max: number): number {
  return clamp(readFiniteNumber(value, path), min, max);
}

function readClampedInt(value: unknown, path: string, min: number, max: number): number {
  const n = readFiniteNumber(value, path);
  if (!Number.isInteger(n)) {
    fail(`${path} debe ser un entero.`);
  }
  return clamp(n, min, max);
}

function readBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    fail(`${path} debe ser verdadero o falso.`);
  }
  return value;
}

function readString(value: unknown, path: string, maxLen = 80): string {
  if (typeof value !== "string") {
    fail(`${path} debe ser texto.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    fail(`${path} no puede estar vacío.`);
  }
  return trimmed.slice(0, maxLen);
}

function readEnum<T extends string>(value: unknown, path: string, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    fail(`${path} tiene un valor no soportado.`);
  }
  return value as T;
}

function readArray(value: unknown, path: string, expectedLength: number): unknown[] {
  if (!Array.isArray(value)) {
    fail(`${path} debe ser una lista.`);
  }
  if (value.length === 0) {
    fail(`${path} está vacío.`);
  }
  if (value.length !== expectedLength) {
    fail(`${path} tiene ${value.length} elementos; se esperaban ${expectedLength}.`);
  }
  return value;
}

function parseDrumStep(value: unknown, path: string): DrumStep {
  if (!isPlainObject(value)) fail(`${path} no es un paso de batería válido.`);
  return {
    active: readBoolean(value.active, `${path}.active`),
    velocity: readClampedNumber(value.velocity, `${path}.velocity`, 0, 1),
    accent: readBoolean(value.accent, `${path}.accent`),
    probability: readClampedInt(value.probability, `${path}.probability`, 0, 100),
    sub_step: readEnum(value.sub_step, `${path}.sub_step`, SUB_STEPS),
    sub_step_probability: readClampedInt(
      value.sub_step_probability ?? 100,
      `${path}.sub_step_probability`,
      0,
      100
    ),
  };
}

function parseBassStep(value: unknown, path: string): BassStep {
  if (!isPlainObject(value)) fail(`${path} no es un paso de bajo válido.`);
  return {
    active: readBoolean(value.active, `${path}.active`),
    note: readClampedInt(value.note, `${path}.note`, 12, 96),
    accent: readBoolean(value.accent, `${path}.accent`),
    slide: readBoolean(value.slide, `${path}.slide`),
    probability: readClampedInt(value.probability, `${path}.probability`, 0, 100),
    gate: readClampedNumber(value.gate, `${path}.gate`, 0.05, 1),
    tie: readBoolean(value.tie ?? false, `${path}.tie`),
  };
}

function parseMotionStep(value: unknown, path: string): StepMotion {
  if (!isPlainObject(value)) fail(`${path} no es un paso de Motion válido.`);
  const next: StepMotion = {};
  for (const key of MOTION_KEYS) {
    const raw = value[key];
    if (raw === undefined || raw === null) {
      if (raw === null) next[key] = null;
      continue;
    }
    next[key] = readClampedNumber(raw, `${path}.${key}`, 0, 1);
  }
  return next;
}

function parseVoice(value: unknown, path: string): DrumVoiceParams {
  if (!isPlainObject(value)) fail(`${path} no es una voz de batería válida.`);
  return {
    level: readClampedNumber(value.level, `${path}.level`, 0, 1.2),
    tune: readClampedNumber(value.tune, `${path}.tune`, 0, 1),
    decay: readClampedNumber(value.decay, `${path}.decay`, 0, 1),
    tone: readClampedNumber(value.tone, `${path}.tone`, 0, 1),
    pan: readClampedNumber(value.pan, `${path}.pan`, -1, 1),
    delay_send: readClampedNumber(value.delay_send, `${path}.delay_send`, 0, 1),
    reverb_send: readClampedNumber(value.reverb_send, `${path}.reverb_send`, 0, 1),
    muted: readBoolean(value.muted, `${path}.muted`),
    model: readEnum(value.model, `${path}.model`, DRUM_MODELS),
    gain: readClampedNumber(value.gain, `${path}.gain`, 0, 2),
    attack: readClampedNumber(value.attack, `${path}.attack`, 0, 1),
    snappy: readClampedNumber(value.snappy, `${path}.snappy`, 0, 1),
    color: readClampedNumber(value.color, `${path}.color`, 0, 1),
    tom_mode: readEnum(value.tom_mode, `${path}.tom_mode`, TOM_MODES),
    hc_mode: readEnum(value.hc_mode, `${path}.hc_mode`, HC_MODES),
    overdrive_send: readClampedNumber(value.overdrive_send, `${path}.overdrive_send`, 0, 1),
    overdrive_on: readBoolean(value.overdrive_on, `${path}.overdrive_on`),
  };
}

function parseKit(value: unknown, path: string): KitParams {
  if (!isPlainObject(value)) fail(`${path} no es un kit válido.`);
  const voices = readArray(value.voices, `${path}.voices`, DRUM_TRACK_COUNT).map((voice, i) =>
    parseVoice(voice, `${path}.voices[${i}]`)
  );
  return {
    voices,
    rhythm_accent: readClampedInt(value.rhythm_accent ?? 180, `${path}.rhythm_accent`, 0, 255),
    oh_tempo_sync: readBoolean(value.oh_tempo_sync ?? false, `${path}.oh_tempo_sync`),
  };
}

function parseBass(value: unknown, path: string): BassParams {
  if (!isPlainObject(value)) fail(`${path} no son parámetros de bajo válidos.`);
  const overdrive = readClampedNumber(value.overdrive, `${path}.overdrive`, 0, 1);
  return {
    waveform: readEnum(value.waveform, `${path}.waveform`, WAVEFORMS),
    level: readClampedNumber(value.level, `${path}.level`, 0, 1.2),
    pitch_offset: readClampedNumber(value.pitch_offset, `${path}.pitch_offset`, -12, 12),
    cutoff: readClampedNumber(value.cutoff, `${path}.cutoff`, 0, 1),
    resonance: readClampedNumber(value.resonance, `${path}.resonance`, 0, 1),
    decay: readClampedNumber(value.decay, `${path}.decay`, 0, 1),
    env_mod: readClampedNumber(value.env_mod, `${path}.env_mod`, 0, 1),
    accent_amount: readClampedNumber(value.accent_amount, `${path}.accent_amount`, 0, 1),
    overdrive,
    delay_send: readClampedNumber(value.delay_send, `${path}.delay_send`, 0, 1),
    reverb_send: readClampedNumber(value.reverb_send, `${path}.reverb_send`, 0, 1),
    muted: readBoolean(value.muted, `${path}.muted`),
    overdrive_on: readBoolean(value.overdrive_on ?? true, `${path}.overdrive_on`),
    overdrive_send: readClampedNumber(
      value.overdrive_send ?? overdrive,
      `${path}.overdrive_send`,
      0,
      1
    ),
  };
}

function parseFx(value: unknown, path: string): FxParams {
  if (!isPlainObject(value)) fail(`${path} no son parámetros de mezcla/FX válidos.`);
  const dgDrums = readArray(
    value.sidechain_dg_drums ?? [0, 0, 0, 0, 0, 0],
    `${path}.sidechain_dg_drums`,
    DRUM_TRACK_COUNT
  ).map((n, i) => readClampedNumber(n, `${path}.sidechain_dg_drums[${i}]`, -1, 1));

  return {
    master_volume: readClampedNumber(value.master_volume, `${path}.master_volume`, 0, 1.5),
    overdrive_drive: readClampedNumber(value.overdrive_drive, `${path}.overdrive_drive`, 0, 1),
    overdrive_tone: readClampedNumber(value.overdrive_tone, `${path}.overdrive_tone`, 0, 1),
    delay_level: readClampedNumber(value.delay_level, `${path}.delay_level`, 0, 1),
    delay_time_steps: readClampedNumber(value.delay_time_steps, `${path}.delay_time_steps`, 0.5, 8),
    delay_feedback: readClampedNumber(value.delay_feedback, `${path}.delay_feedback`, 0, 0.88),
    reverb_level: readClampedNumber(value.reverb_level, `${path}.reverb_level`, 0, 1),
    reverb_decay: readClampedNumber(value.reverb_decay, `${path}.reverb_decay`, 0, 1),
    sidechain_depth: readClampedNumber(value.sidechain_depth, `${path}.sidechain_depth`, 0, 1),
    sidechain_release: readClampedNumber(value.sidechain_release, `${path}.sidechain_release`, 0, 1),
    sidechain_source: readEnum(value.sidechain_source, `${path}.sidechain_source`, DRUM_TRACKS),
    master_probability: readClampedInt(value.master_probability, `${path}.master_probability`, 0, 100),
    mix_in_level: readClampedNumber(value.mix_in_level, `${path}.mix_in_level`, 0, 1.5),
    mix_in_sidechain: readBoolean(value.mix_in_sidechain, `${path}.mix_in_sidechain`),
    delay_sync: readBoolean(value.delay_sync ?? true, `${path}.delay_sync`),
    delay_division: readClampedInt(value.delay_division ?? 8, `${path}.delay_division`, 0, 15),
    delay_time_ms: readClampedNumber(value.delay_time_ms ?? 250, `${path}.delay_time_ms`, 20, 1800),
    delay_reverb_send: readClampedNumber(
      value.delay_reverb_send ?? 0.15,
      `${path}.delay_reverb_send`,
      0,
      1
    ),
    sidechain_time_ratio: readClampedNumber(
      value.sidechain_time_ratio ?? 1,
      `${path}.sidechain_time_ratio`,
      0.5,
      2
    ),
    sidechain_dg_drums: dgDrums,
    sidechain_dg_bass: readClampedNumber(value.sidechain_dg_bass ?? 0.42, `${path}.sidechain_dg_bass`, -1, 1),
    sidechain_dg_fx: readClampedNumber(value.sidechain_dg_fx ?? 0, `${path}.sidechain_dg_fx`, -1, 1),
    sidechain_dg_mix_in: readClampedNumber(
      value.sidechain_dg_mix_in ?? 0.42,
      `${path}.sidechain_dg_mix_in`,
      -1,
      1
    ),
  };
}

function parseFillPattern(value: unknown, path: string): number | null {
  if (value === null || value === undefined) return null;
  return readClampedInt(value, path, 0, PATTERN_COUNT - 1);
}

function parsePattern(value: unknown, path: string): Pattern {
  if (!isPlainObject(value)) fail(`${path} no es un patrón válido.`);

  const drumRows = readArray(value.drum_steps, `${path}.drum_steps`, DRUM_TRACK_COUNT);
  const drum_steps = drumRows.map((row, track) =>
    readArray(row, `${path}.drum_steps[${track}]`, STEP_COUNT).map((step, s) =>
      parseDrumStep(step, `${path}.drum_steps[${track}][${s}]`)
    )
  );

  const bass_steps = readArray(value.bass_steps, `${path}.bass_steps`, STEP_COUNT).map((step, s) =>
    parseBassStep(step, `${path}.bass_steps[${s}]`)
  );

  const motionSource = value.motion_steps ?? Array.from({ length: STEP_COUNT }, () => ({}));
  const motion_steps = readArray(motionSource, `${path}.motion_steps`, STEP_COUNT).map((step, s) =>
    parseMotionStep(step, `${path}.motion_steps[${s}]`)
  );

  const rhythmAccentSource =
    value.rhythm_accent_steps ?? Array.from({ length: STEP_COUNT }, () => false);
  const rhythm_accent_steps = readArray(
    rhythmAccentSource,
    `${path}.rhythm_accent_steps`,
    STEP_COUNT
  ).map((flag, s) => readBoolean(flag, `${path}.rhythm_accent_steps[${s}]`));

  return {
    name: readString(value.name, `${path}.name`),
    bpm: Math.round(readClampedNumber(value.bpm, `${path}.bpm`, 40, 300) * 10) / 10,
    shuffle: readClampedNumber(value.shuffle, `${path}.shuffle`, -0.5, 0.5),
    last_step: readClampedInt(value.last_step, `${path}.last_step`, 1, 32),
    bass_last_step: readClampedInt(value.bass_last_step ?? 16, `${path}.bass_last_step`, 1, 32),
    fill_pattern: parseFillPattern(value.fill_pattern, `${path}.fill_pattern`),
    motion_enabled: readBoolean(value.motion_enabled ?? true, `${path}.motion_enabled`),
    motion_steps,
    rhythm_accent_steps,
    drum_steps,
    bass_steps,
    kit: parseKit(value.kit, `${path}.kit`),
    bass: parseBass(value.bass, `${path}.bass`),
    fx: parseFx(value.fx, `${path}.fx`),
    bass_transpose: readClampedInt(value.bass_transpose ?? 0, `${path}.bass_transpose`, -12, 12),
    rhythm_scale: readEnum(value.rhythm_scale ?? "16", `${path}.rhythm_scale`, RHYTHM_SCALES),
    bass_triplet: readBoolean(value.bass_triplet ?? false, `${path}.bass_triplet`),
    pattern_sync: readEnum(value.pattern_sync ?? "off", `${path}.pattern_sync`, PATTERN_SYNCS),
  };
}

function parseChain(value: unknown, path: string): number[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail(`${path} debe ser una lista.`);
  if (value.length > 256) fail(`${path} es demasiado larga.`);
  return value.map((item, i) => readClampedInt(item, `${path}[${i}]`, 0, PATTERN_COUNT - 1));
}

export function parsePatternBank(value: unknown, path = "bank"): PatternBank {
  if (!isPlainObject(value)) fail(`${path} no es un banco de patrones válido.`);
  const patternsRaw = value.patterns;
  if (!Array.isArray(patternsRaw)) fail(`${path}.patterns debe ser una lista.`);
  if (patternsRaw.length === 0) fail(`${path}.patterns está vacío.`);
  if (patternsRaw.length !== PATTERN_COUNT) {
    fail(`${path}.patterns tiene ${patternsRaw.length} patrones; se esperaban ${PATTERN_COUNT}.`);
  }

  const active = readFiniteNumber(value.active_pattern, `${path}.active_pattern`);
  if (!Number.isInteger(active) || active < 0 || active >= PATTERN_COUNT) {
    fail(`${path}.active_pattern está fuera de rango (0–63).`);
  }

  const patterns = patternsRaw.map((pattern, i) => parsePattern(pattern, `${path}.patterns[${i}]`));
  return normalizeBank({
    active_pattern: active,
    patterns,
    chain: parseChain(value.chain, `${path}.chain`),
  });
}

export function backupFileName(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `syntec-t8-backup-${year}-${month}-${day}.json`;
}

export function serializeBackup(bank: PatternBank, exportedAt = new Date()): SyntecT8Backup {
  const parsed = parsePatternBank(bank, "bank");
  return {
    schema: BACKUP_SCHEMA,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    bank: parsed,
    persisted: {
      storageKey: BANK_STORAGE_KEY,
    },
  };
}

export function serializeBackupJson(bank: PatternBank, exportedAt = new Date()): string {
  return `${JSON.stringify(serializeBackup(bank, exportedAt), null, 2)}\n`;
}

export function parseBackupJson(raw: string): BackupParseResult {
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (!text) {
    return { ok: false, error: "El archivo está vacío." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "El archivo JSON está corrupto o incompleto." };
  }

  try {
    if (!isPlainObject(parsed)) {
      fail("El archivo no contiene un objeto JSON de backup.");
    }
    if (parsed.schema !== BACKUP_SCHEMA) {
      fail("El archivo no es un backup de Syntec T-8.");
    }
    if (parsed.version !== BACKUP_VERSION) {
      fail(`La versión del backup no es compatible (se admite la versión ${BACKUP_VERSION}).`);
    }
    if (typeof parsed.exportedAt !== "string" || Number.isNaN(Date.parse(parsed.exportedAt))) {
      fail("La fecha de exportación del backup no es válida.");
    }
    const bank = parsePatternBank(parsed.bank, "bank");
    return {
      ok: true,
      bank,
      backup: {
        schema: BACKUP_SCHEMA,
        version: BACKUP_VERSION,
        exportedAt: parsed.exportedAt,
        bank,
        persisted: { storageKey: BANK_STORAGE_KEY },
      },
    };
  } catch (err) {
    if (err instanceof BackupValidationError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "El backup no se pudo validar." };
  }
}

export function downloadBackupFile(bank: PatternBank, date = new Date()): string {
  const fileName = backupFileName(date);
  const blob = new Blob([serializeBackupJson(bank, date)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return fileName;
}
