import { useCallback, useEffect, useRef, useState } from "react";

const MAX_RECORD_SECONDS = 8.0;
const SILENCE_THRESHOLD = 0.012;
const PREROLL_SECONDS = 0.005;
const NORMALIZE_TARGET_PEAK = 0.92;
const NORMALIZE_MAX_GAIN = 4.0;

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/aac",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return undefined;
}

function formatMicError(err: unknown): string {
  const domErr = err as { name?: string; message?: string } | null;
  const name = domErr?.name ?? "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Microphone permission denied. Allow microphone access in browser settings and try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone input found on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Microphone is busy or unavailable in another app.";
  }
  if (name === "SecurityError") {
    return "Microphone access requires HTTPS or localhost. On iPad LAN, open the HTTPS dev URL.";
  }
  const detail = domErr?.message ? ` (${domErr.message})` : "";
  return `Could not record from microphone${detail}.`;
}

function trimLeadingSilence(
  samplesL: Float32Array,
  samplesR: Float32Array,
  sampleRate: number
): { samplesL: Float32Array; samplesR: Float32Array } {
  const len = Math.min(samplesL.length, samplesR.length);
  if (len === 0) return { samplesL, samplesR };

  let firstLoud = -1;
  for (let i = 0; i < len; i++) {
    const peak = Math.max(Math.abs(samplesL[i]), Math.abs(samplesR[i]));
    if (peak >= SILENCE_THRESHOLD) {
      firstLoud = i;
      break;
    }
  }

  if (firstLoud <= 0) {
    return {
      samplesL: samplesL.subarray(0, len),
      samplesR: samplesR.subarray(0, len),
    };
  }

  const prerollSamples = Math.floor(sampleRate * PREROLL_SECONDS);
  const start = Math.max(0, firstLoud - prerollSamples);
  return {
    samplesL: samplesL.slice(start, len),
    samplesR: samplesR.slice(start, len),
  };
}

function normalizeStereoPeak(samplesL: Float32Array, samplesR: Float32Array): void {
  const len = Math.min(samplesL.length, samplesR.length);
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const v = Math.max(Math.abs(samplesL[i]), Math.abs(samplesR[i]));
    if (v > peak) peak = v;
  }
  if (peak < 1e-4) return;
  const rawGain = NORMALIZE_TARGET_PEAK / peak;
  const gain = Math.min(NORMALIZE_MAX_GAIN, rawGain);
  if (Math.abs(gain - 1) < 0.02) return;
  for (let i = 0; i < len; i++) {
    samplesL[i] = Math.max(-1, Math.min(1, samplesL[i] * gain));
    samplesR[i] = Math.max(-1, Math.min(1, samplesR[i] * gain));
  }
}

export interface UseMicRecorderOptions {
  targetSampleRate: number;
  onRecorded: (samplesL: Float32Array, samplesR: Float32Array, durationSec: number) => void;
}

export interface UseMicRecorderResult {
  isRecording: boolean;
  inputLevel: number;
  durationSec: number;
  error: string | null;
  supported: boolean;
  startRecording: () => Promise<boolean>;
  stopRecording: () => void;
  clearError: () => void;
}

export function useMicRecorder({
  targetSampleRate,
  onRecorded,
}: UseMicRecorderOptions): UseMicRecorderResult {
  const [isRecording, setIsRecording] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const onRecordedRef = useRef(onRecorded);
  onRecordedRef.current = onRecorded;
  const targetSrRef = useRef(targetSampleRate);
  targetSrRef.current = targetSampleRate;

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const chunksRef = useRef<Blob[]>([]);
  const mountedRef = useRef(true);
  const recordingRef = useRef(false);

  const supported =
    typeof window !== "undefined" &&
    Boolean(window.isSecureContext) &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined" &&
    getAudioContextCtor() !== null;

  const cleanupCaptureResources = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore track stop failures
        }
      }
      streamRef.current = null;
    }
    if (meterCtxRef.current && meterCtxRef.current.state !== "closed") {
      void meterCtxRef.current.close().catch(() => {});
    }
    meterCtxRef.current = null;
  }, []);

  const stopRecording = useCallback(() => {
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording") {
      try {
        recorder.stop();
      } catch {
        cleanupCaptureResources();
        recordingRef.current = false;
        if (mountedRef.current) {
          setIsRecording(false);
          setInputLevel(0);
        }
      }
    } else if (recordingRef.current) {
      cleanupCaptureResources();
      recordingRef.current = false;
      if (mountedRef.current) {
        setIsRecording(false);
        setInputLevel(0);
      }
    }
  }, [cleanupCaptureResources]);

  const decodeAndDeliver = useCallback(async (blob: Blob) => {
    let decodeCtx: AudioContext | null = null;
    try {
      if (blob.size === 0) {
        throw new Error("Recorded audio clip is empty");
      }
      const AudioCtx = getAudioContextCtor();
      if (!AudioCtx) {
        throw new Error("Web Audio API is not available");
      }
      const arr = await blob.arrayBuffer();
      decodeCtx = new AudioCtx();
      const decoded = await decodeCtx.decodeAudioData(arr);
      if (decoded.length === 0 || decoded.duration <= 0) {
        throw new Error("Recorded audio clip is empty");
      }

      const targetSr = targetSrRef.current || decoded.sampleRate || 48000;
      const clippedSec = Math.min(decoded.duration, MAX_RECORD_SECONDS);
      const frameCount = Math.max(1, Math.floor(clippedSec * targetSr));

      let rendered: AudioBuffer;
      if (decoded.sampleRate === targetSr) {
        rendered = decoded;
      } else {
        const offline = new OfflineAudioContext(2, frameCount, targetSr);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.connect(offline.destination);
        src.start(0);
        rendered = await offline.startRendering();
      }

      const maxFrames = Math.min(rendered.length, frameCount);
      const rawL = rendered.getChannelData(0).slice(0, maxFrames);
      const rawR =
        rendered.numberOfChannels > 1
          ? rendered.getChannelData(1).slice(0, maxFrames)
          : rawL.slice();

      const trimmed = trimLeadingSilence(rawL, rawR, targetSr);
      const outL = new Float32Array(trimmed.samplesL);
      const outR = new Float32Array(trimmed.samplesR);
      if (outL.length === 0) {
        throw new Error("No audible signal captured");
      }

      normalizeStereoPeak(outL, outR);
      const finalDurationSec = outL.length / targetSr;
      if (mountedRef.current) {
        setDurationSec(finalDurationSec);
        onRecordedRef.current(outL, outR, finalDurationSec);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(formatMicError(err));
      }
    } finally {
      if (decodeCtx && decodeCtx.state !== "closed") {
        void decodeCtx.close().catch(() => {});
      }
    }
  }, []);

  const startRecording = useCallback(async (): Promise<boolean> => {
    if (recordingRef.current) return false;
    setError(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError(
        "Microphone recording requires HTTPS (or localhost). Open the HTTPS LAN URL on iPad to enable MIC REC."
      );
      return false;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Microphone recording is not supported in this browser.");
      return false;
    }

    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      setError("Web Audio API is not available in this browser.");
      return false;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      streamRef.current = stream;
      chunksRef.current = [];

      const meterCtx = new AudioCtx();
      meterCtxRef.current = meterCtx;
      if (meterCtx.state === "suspended") {
        void meterCtx.resume().catch(() => {});
      }
      const source = meterCtx.createMediaStreamSource(stream);
      const analyser = meterCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const timeDomain = new Float32Array(analyser.fftSize);

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        cleanupCaptureResources();
        recorderRef.current = null;
        recordingRef.current = false;
        if (mountedRef.current) {
          setIsRecording(false);
          setInputLevel(0);
          setError("Microphone recording interrupted unexpectedly.");
        }
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        recorderRef.current = null;
        recordingRef.current = false;
        cleanupCaptureResources();
        if (mountedRef.current) {
          setIsRecording(false);
          setInputLevel(0);
        }
        void decodeAndDeliver(blob);
      };

      startedAtRef.current = performance.now();
      recordingRef.current = true;
      setIsRecording(true);
      setDurationSec(0);
      setInputLevel(0);

      recorder.start(120);

      let smoothedRms = 0;
      const tick = () => {
        if (!recordingRef.current || !mountedRef.current) return;
        analyser.getFloatTimeDomainData(timeDomain);
        let sumSq = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          const s = timeDomain[i];
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / timeDomain.length);
        const scaled = Math.min(1, rms * 3.8);
        smoothedRms = scaled > smoothedRms ? scaled : smoothedRms * 0.82 + scaled * 0.18;
        setInputLevel(smoothedRms);
        const elapsed = Math.min(MAX_RECORD_SECONDS, (performance.now() - startedAtRef.current) / 1000);
        setDurationSec(elapsed);
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);

      maxTimerRef.current = window.setTimeout(() => {
        stopRecording();
      }, MAX_RECORD_SECONDS * 1000);

      return true;
    } catch (err) {
      if (stream) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // ignore
          }
        }
      }
      cleanupCaptureResources();
      recorderRef.current = null;
      recordingRef.current = false;
      if (mountedRef.current) {
        setIsRecording(false);
        setInputLevel(0);
        setError(formatMicError(err));
      }
      return false;
    }
  }, [cleanupCaptureResources, decodeAndDeliver, stopRecording]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordingRef.current = false;
      const recorder = recorderRef.current;
      if (recorder && recorder.state === "recording") {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      recorderRef.current = null;
      cleanupCaptureResources();
    };
  }, [cleanupCaptureResources]);

  return {
    isRecording,
    inputLevel,
    durationSec,
    error,
    supported,
    startRecording,
    stopRecording,
    clearError,
  };
}
