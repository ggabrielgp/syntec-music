import {
  createDefaultSongArrangement,
  createDefaultSongTracks,
  MAX_SONG_AUDIO_TRACKS,
  MAX_SONG_BARS,
  SamplePitchMode,
  SongArrangement,
  SongAudioClip,
  SongPatternClip,
  SongTrackParams,
} from "../types/t8";

export const SONG_STUDIO_DB_NAME = "syntec-song-studio-v1";
export const SONG_STUDIO_DB_VERSION = 1;
export const SONG_PROJECTS_STORE = "projects";
export const SONG_BUFFERS_STORE = "buffers";
export const SONG_ACTIVE_PROJECT_KEY = "active";

export interface StoredSongProject {
  arrangement: SongArrangement;
  updatedAt: number;
}

export interface StoredSongBufferRecord {
  bufferId: number;
  samplesL: ArrayBuffer;
  samplesR: ArrayBuffer;
  sampleRate: number;
  waveform: number[];
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeTrackParams(raw: Partial<SongTrackParams> | undefined, index: number): SongTrackParams {
  const defaults = createDefaultSongTracks()[index] ?? {
    name: `Layer ${index + 1}`,
    level: 0.85,
    pan: 0,
    muted: false,
    solo: false,
    filter: 0,
    sidechain: 0.25,
    fx_send: 0,
  };
  if (!raw) return defaults;
  return {
    name: typeof raw.name === "string" && raw.name.trim().length > 0 ? raw.name : defaults.name,
    level: clamp(finiteOr(raw.level, defaults.level), 0, 2),
    pan: clamp(finiteOr(raw.pan, defaults.pan), -1, 1),
    muted: Boolean(raw.muted),
    solo: Boolean(raw.solo),
    filter: clamp(finiteOr(raw.filter, defaults.filter), -1, 1),
    sidechain: clamp(finiteOr(raw.sidechain, defaults.sidechain), 0, 1),
    fx_send: clamp(finiteOr(raw.fx_send, defaults.fx_send), 0, 1),
  };
}

export function normalizeSongArrangement(raw: Partial<SongArrangement> | null | undefined): SongArrangement {
  const fallback = createDefaultSongArrangement();
  if (!raw || typeof raw !== "object") return fallback;

  const totalBars = clamp(Math.floor(finiteOr(raw.total_bars, fallback.total_bars)), 1, MAX_SONG_BARS);
  const loopStart = clamp(Math.floor(finiteOr(raw.loop_start_bar, 0)), 0, Math.max(0, totalBars - 1));
  const loopEnd = clamp(
    Math.floor(finiteOr(raw.loop_end_bar, totalBars)),
    Math.min(totalBars, loopStart + 1),
    totalBars
  );

  const rawTracks = Array.isArray(raw.tracks) ? raw.tracks : [];
  const tracks = Array.from({ length: MAX_SONG_AUDIO_TRACKS }, (_, idx) =>
    normalizeTrackParams(rawTracks[idx], idx)
  );

  const patternClips: SongPatternClip[] = Array.isArray(raw.pattern_clips)
    ? raw.pattern_clips.map((clip) => {
        const startBar = clamp(finiteOr(clip.start_bar, 0), 0, Math.max(0, MAX_SONG_BARS - 0.25));
        const lengthBars = clamp(
          finiteOr(clip.length_bars, 4),
          0.25,
          Math.max(0.25, MAX_SONG_BARS - startBar)
        );
        return {
          ...clip,
          id: Math.max(0, Math.floor(finiteOr(clip.id, 0))),
          start_bar: startBar,
          length_bars: lengthBars,
          pattern_index: clamp(Math.floor(finiteOr(clip.pattern_index, 0)), 0, 63),
          muted: Boolean(clip.muted),
          drum_mute_mask: Math.max(0, Math.floor(finiteOr(clip.drum_mute_mask, 0))) & 0x3f,
          bass_muted: Boolean(clip.bass_muted),
          label: typeof clip.label === "string" ? clip.label : "",
        };
      })
    : [];

  const audioClips: SongAudioClip[] = Array.isArray(raw.audio_clips)
    ? raw.audio_clips.map((clip) => {
        const startBar = clamp(finiteOr(clip.start_bar, 0), 0, Math.max(0, MAX_SONG_BARS - 0.125));
        const lengthBars = clamp(
          finiteOr(clip.length_bars, 4),
          0.125,
          Math.max(0.125, MAX_SONG_BARS - startBar)
        );
        const playbackRate = clamp(finiteOr(clip.playback_rate, 1), 0.25, 4);
        const stretchMode: SamplePitchMode =
          clip.stretch_mode === "time_stretch" ? "time_stretch" : "varispeed";
        const rawSourceBars = finiteOr(clip.source_bars, 0);
        const sourceBars =
          rawSourceBars > 0 ? clamp(rawSourceBars, 0.0625, MAX_SONG_BARS) : lengthBars;
        return {
          ...clip,
          id: Math.max(0, Math.floor(finiteOr(clip.id, 0))),
          track_index: clamp(Math.floor(finiteOr(clip.track_index, 0)), 0, MAX_SONG_AUDIO_TRACKS - 1),
          buffer_id: Math.max(0, Math.floor(finiteOr(clip.buffer_id, 0))),
          start_bar: startBar,
          length_bars: lengthBars,
          gain: clamp(finiteOr(clip.gain, 1), 0, 2.5),
          muted: Boolean(clip.muted),
          loop_buffer: Boolean(clip.loop_buffer),
          label: typeof clip.label === "string" ? clip.label : "",
          playback_rate: playbackRate,
          stretch_mode: stretchMode,
          source_bars: sourceBars,
        };
      })
    : [];

  const automationEvents = Array.isArray(raw.automation_events)
    ? raw.automation_events.map((evt) => {
        const action = evt.action;
        const normalizedAction =
          action && (action.kind === "set_master_filter" || action.kind === "set_crossfader")
            ? {
                ...action,
                ramp_bars: clamp(Math.round(finiteOr(action.ramp_bars, 0)), 0, 16),
              }
            : action;
        return {
          ...evt,
          bar: clamp(Math.floor(finiteOr(evt.bar, 0)), 0, Math.max(0, totalBars - 1)),
          beat: clamp(Math.floor(finiteOr(evt.beat, 0)), 0, 3),
          duration_bars: clamp(finiteOr(evt.duration_bars, 0), 0, MAX_SONG_BARS),
          action: normalizedAction,
        };
      })
    : [];

  return {
    name: typeof raw.name === "string" && raw.name.trim().length > 0 ? raw.name : fallback.name,
    total_bars: totalBars,
    loop_enabled: typeof raw.loop_enabled === "boolean" ? raw.loop_enabled : fallback.loop_enabled,
    loop_start_bar: loopStart,
    loop_end_bar: loopEnd,
    t8_muted: Boolean(raw.t8_muted),
    t8_solo: Boolean(raw.t8_solo),
    tracks,
    pattern_clips: patternClips,
    audio_clips: audioClips,
    automation_events: automationEvents,
  };
}

export function float32ToArrayBuffer(samples: Float32Array): ArrayBuffer {
  const copy = new Float32Array(samples.length);
  copy.set(samples);
  return copy.buffer;
}

export function arrayBufferToFloat32(buffer: ArrayBuffer): Float32Array {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 4) {
    return new Float32Array(0);
  }
  const alignedBytes = buffer.byteLength - (buffer.byteLength % 4);
  return new Float32Array(buffer, 0, alignedBytes / 4);
}

function openSongStudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined" || indexedDB === null) {
    return Promise.resolve(null);
  }
  if (cachedDbPromise) {
    return cachedDbPromise;
  }

  cachedDbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(SONG_STUDIO_DB_NAME, SONG_STUDIO_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SONG_PROJECTS_STORE)) {
          db.createObjectStore(SONG_PROJECTS_STORE);
        }
        if (!db.objectStoreNames.contains(SONG_BUFFERS_STORE)) {
          db.createObjectStore(SONG_BUFFERS_STORE, { keyPath: "bufferId" });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          cachedDbPromise = null;
        };
        db.onclose = () => {
          cachedDbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };

      request.onblocked = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });

  return cachedDbPromise;
}

function runRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export async function loadStoredSongProject(): Promise<StoredSongProject | null> {
  const db = await openSongStudioDb();
  if (!db) return null;

  try {
    const tx = db.transaction(SONG_PROJECTS_STORE, "readonly");
    const store = tx.objectStore(SONG_PROJECTS_STORE);
    const raw = (await runRequest(store.get(SONG_ACTIVE_PROJECT_KEY))) as
      | Partial<StoredSongProject>
      | undefined;
    if (!raw || !raw.arrangement) return null;

    return {
      arrangement: normalizeSongArrangement(raw.arrangement),
      updatedAt: finiteOr(raw.updatedAt, Date.now()),
    };
  } catch {
    return null;
  }
}

export async function saveStoredSongArrangement(arrangement: SongArrangement): Promise<boolean> {
  const db = await openSongStudioDb();
  if (!db) return false;

  try {
    const tx = db.transaction(SONG_PROJECTS_STORE, "readwrite");
    const store = tx.objectStore(SONG_PROJECTS_STORE);
    const record: StoredSongProject = {
      arrangement: normalizeSongArrangement(arrangement),
      updatedAt: Date.now(),
    };
    store.put(record, SONG_ACTIVE_PROJECT_KEY);
    await waitForTransaction(tx);
    return true;
  } catch {
    return false;
  }
}

export async function saveStoredSongBuffer(record: StoredSongBufferRecord): Promise<boolean> {
  const db = await openSongStudioDb();
  if (!db) return false;

  try {
    const tx = db.transaction(SONG_BUFFERS_STORE, "readwrite");
    const store = tx.objectStore(SONG_BUFFERS_STORE);
    const normalized: StoredSongBufferRecord = {
      bufferId: Math.max(0, Math.floor(finiteOr(record.bufferId, 0))),
      samplesL: record.samplesL,
      samplesR: record.samplesR,
      sampleRate: Math.max(8000, Math.floor(finiteOr(record.sampleRate, 48000))),
      waveform: Array.isArray(record.waveform)
        ? record.waveform.map((v) => clamp(finiteOr(v, 0), 0, 1))
        : [],
    };
    store.put(normalized);
    await waitForTransaction(tx);
    return true;
  } catch {
    return false;
  }
}

export async function loadAllStoredSongBuffers(): Promise<StoredSongBufferRecord[]> {
  const db = await openSongStudioDb();
  if (!db) return [];

  try {
    const tx = db.transaction(SONG_BUFFERS_STORE, "readonly");
    const store = tx.objectStore(SONG_BUFFERS_STORE);
    const records = (await runRequest(store.getAll())) as StoredSongBufferRecord[] | undefined;
    if (!Array.isArray(records)) return [];

    return records.filter(
      (item): item is StoredSongBufferRecord =>
        Boolean(item) &&
        typeof item.bufferId === "number" &&
        Number.isFinite(item.bufferId) &&
        item.samplesL instanceof ArrayBuffer &&
        item.samplesR instanceof ArrayBuffer
    );
  } catch {
    return [];
  }
}

export async function deleteStoredSongBuffer(bufferId: number): Promise<boolean> {
  const db = await openSongStudioDb();
  if (!db) return false;

  try {
    const tx = db.transaction(SONG_BUFFERS_STORE, "readwrite");
    const store = tx.objectStore(SONG_BUFFERS_STORE);
    store.delete(Math.max(0, Math.floor(finiteOr(bufferId, 0))));
    await waitForTransaction(tx);
    return true;
  } catch {
    return false;
  }
}

export async function pruneUnusedSongBuffers(usedIds: Set<number>): Promise<number> {
  const db = await openSongStudioDb();
  if (!db) return 0;

  try {
    const tx = db.transaction(SONG_BUFFERS_STORE, "readwrite");
    const store = tx.objectStore(SONG_BUFFERS_STORE);
    const keys = await runRequest(store.getAllKeys());
    let pruned = 0;

    for (const key of keys) {
      if (typeof key === "number" && !usedIds.has(key)) {
        store.delete(key);
        pruned += 1;
      }
    }

    await waitForTransaction(tx);
    return pruned;
  } catch {
    return 0;
  }
}

export async function clearStoredSongProject(): Promise<boolean> {
  const db = await openSongStudioDb();
  if (!db) return false;

  try {
    const tx = db.transaction([SONG_PROJECTS_STORE, SONG_BUFFERS_STORE], "readwrite");
    tx.objectStore(SONG_PROJECTS_STORE).clear();
    tx.objectStore(SONG_BUFFERS_STORE).clear();
    await waitForTransaction(tx);
    return true;
  } catch {
    return false;
  }
}

export function computeStereoWaveformPeaks(
  samplesL: Float32Array,
  samplesR: Float32Array,
  bins = 64
): number[] {
  const safeBins = clamp(Math.floor(finiteOr(bins, 64)), 8, 256);
  const len =
    samplesL.length > 0 && samplesR.length > 0
      ? Math.min(samplesL.length, samplesR.length)
      : Math.max(samplesL.length, samplesR.length);

  if (len <= 0) return [];

  const peaks = new Array<number>(safeBins).fill(0);
  let globalMax = 0;

  for (let b = 0; b < safeBins; b++) {
    const start = Math.floor((b * len) / safeBins);
    const end = Math.max(start + 1, Math.floor(((b + 1) * len) / safeBins));
    let maxVal = 0;

    for (let i = start; i < end && i < len; i++) {
      const l = i < samplesL.length ? Math.abs(samplesL[i] ?? 0) : 0;
      const r = i < samplesR.length ? Math.abs(samplesR[i] ?? 0) : 0;
      const v = l > r ? l : r;
      if (Number.isFinite(v) && v > maxVal) {
        maxVal = v;
      }
    }

    peaks[b] = maxVal;
    if (maxVal > globalMax) {
      globalMax = maxVal;
    }
  }

  if (globalMax <= 1e-6) {
    return peaks.map(() => 0);
  }

  return peaks.map((p) => clamp(p / globalMax, 0, 1));
}

export function downloadWavBytes(bytes: Uint8Array, fileName: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return;
  }

  const wavCopy = new Uint8Array(bytes.byteLength);
  wavCopy.set(bytes);
  const blob = new Blob([wavCopy.buffer], { type: "audio/wav" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}
