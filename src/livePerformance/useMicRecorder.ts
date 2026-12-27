import { useCallback, useEffect, useRef, useState } from "react";
import {
  concatPcmChunks,
  MAX_MIC_RECORD_SECONDS,
  processCapturedMicPcm,
  resampleMonoLinear,
} from "./micSignalProcessing";

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext || w.webkitAudioContext || null;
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

export interface UseMicRecorderOptions {
  targetSampleRate: number;
  onAcquireAudioContext?: () => AudioContext | null;
  onReleaseAudioContext?: () => void;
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

/**
 * Direct Web Audio PCM microphone recorder.
 * Reuses the app's single shared AudioContext when available (avoiding iPadOS
 * Safari secondary-context interruptions and MediaRecorder MP4 fragmentation)
 * and conditions voice + percussive captures with rumble HPF, tap-guard trim,
 * and p99/RMS-aware leveling + soft-clip limiter.
 */
export function useMicRecorder({
  targetSampleRate,
  onAcquireAudioContext,
  onReleaseAudioContext,
  onRecorded,
}: UseMicRecorderOptions): UseMicRecorderResult {
  const [isRecording, setIsRecording] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const onRecordedRef = useRef(onRecorded);
  onRecordedRef.current = onRecorded;
  const onAcquireCtxRef = useRef(onAcquireAudioContext);
  onAcquireCtxRef.current = onAcquireAudioContext;
  const onReleaseCtxRef = useRef(onReleaseAudioContext);
  onReleaseCtxRef.current = onReleaseAudioContext;
  const targetSrRef = useRef(targetSampleRate);
  targetSrRef.current = targetSampleRate;

  const streamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const ownedCtxRef = useRef<AudioContext | null>(null);
  const captureSrRef = useRef<number>(48000);
  const chunksRef = useRef<Float32Array[]>([]);
  const capturedFramesRef = useRef<number>(0);
  const maxFramesRef = useRef<number>(Math.floor(MAX_MIC_RECORD_SECONDS * 48000));
  const liveLevelRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const mountedRef = useRef(true);
  const recordingRef = useRef(false);
  const stoppingRef = useRef(false);

  const supported =
    typeof window !== "undefined" &&
    Boolean(window.isSecureContext) &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    getAudioContextCtor() !== null;

  const teardownCaptureNodes = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }

    if (processorNodeRef.current) {
      processorNodeRef.current.onaudioprocess = null;
      try {
        processorNodeRef.current.disconnect();
      } catch {
        // ignore disconnect failures
      }
      processorNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore disconnect failures
      }
      sourceNodeRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // ignore disconnect failures
      }
      silentGainRef.current = null;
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

    if (ownedCtxRef.current && ownedCtxRef.current.state !== "closed") {
      void ownedCtxRef.current.close().catch(() => {});
    }
    ownedCtxRef.current = null;
  }, []);

  const stopRecording = useCallback(() => {
    if (!recordingRef.current || stoppingRef.current) return;
    stoppingRef.current = true;
    recordingRef.current = false;

    const capturedChunks = chunksRef.current;
    const captureSr = captureSrRef.current || targetSrRef.current || 48000;
    const maxFrames = maxFramesRef.current;
    chunksRef.current = [];
    capturedFramesRef.current = 0;
    liveLevelRef.current = 0;

    teardownCaptureNodes();
    onReleaseCtxRef.current?.();

    if (mountedRef.current) {
      setIsRecording(false);
      setInputLevel(0);
    }

    try {
      const rawMono = concatPcmChunks(capturedChunks, maxFrames);
      if (rawMono.length === 0) {
        if (mountedRef.current) {
          setError("No audio frames captured from microphone. Try holding slightly longer.");
        }
        return;
      }

      const targetSr = targetSrRef.current || captureSr;
      const alignedMono =
        Math.abs(captureSr - targetSr) < 1
          ? rawMono
          : resampleMonoLinear(rawMono, captureSr, targetSr);

      const processed = processCapturedMicPcm(alignedMono, targetSr);
      if (!processed) {
        if (mountedRef.current) {
          setError(
            "No audible signal captured. Speak closer to the microphone or check device input level."
          );
        }
        return;
      }

      if (mountedRef.current) {
        setDurationSec(processed.durationSec);
        onRecordedRef.current(processed.samplesL, processed.samplesR, processed.durationSec);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(formatMicError(err));
      }
    } finally {
      stoppingRef.current = false;
    }
  }, [teardownCaptureNodes]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    if (recordingRef.current || stoppingRef.current) return false;
    setError(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError(
        "Microphone recording requires HTTPS (or localhost). Open the HTTPS LAN URL on iPad to enable MIC REC."
      );
      return false;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording is not supported in this browser.");
      return false;
    }

    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      setError("Web Audio API is not available in this browser.");
      return false;
    }

    // Acquire or prepare the single shared AudioContext synchronously inside the gesture
    // BEFORE awaiting getUserMedia so iOS/iPadOS Safari keeps playback + capture aligned.
    let ctx: AudioContext | null = onAcquireCtxRef.current?.() ?? null;
    let createdOwnCtx = false;
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioCtx({ latencyHint: "interactive" });
      ownedCtxRef.current = ctx;
      createdOwnCtx = true;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: { ideal: 1 },
        },
      });

      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        if (createdOwnCtx && ctx.state !== "closed") {
          void ctx.close().catch(() => {});
        }
        ownedCtxRef.current = null;
        return false;
      }

      if (ctx.state === "suspended" || (ctx.state as string) === "interrupted") {
        await ctx.resume().catch(() => {});
      }

      const captureSr = ctx.sampleRate || targetSrRef.current || 48000;
      captureSrRef.current = captureSr;
      maxFramesRef.current = Math.max(1, Math.floor(MAX_MIC_RECORD_SECONDS * captureSr));
      chunksRef.current = [];
      capturedFramesRef.current = 0;
      liveLevelRef.current = 0;

      const source = ctx.createMediaStreamSource(stream);
      // ScriptProcessorNode is universally supported across iPadOS Safari, Chrome, and Firefox
      // with zero async worklet boot delay during short live captures.
      const processor = ctx.createScriptProcessor(2048, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (ev) => {
        if (!recordingRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        if (!input || input.length === 0) return;

        const remaining = maxFramesRef.current - capturedFramesRef.current;
        if (remaining <= 0) {
          stopRecording();
          return;
        }

        const take = Math.min(input.length, remaining);
        const copy = new Float32Array(take);
        let sumSq = 0;
        for (let i = 0; i < take; i++) {
          const s = input[i];
          copy[i] = s;
          sumSq += s * s;
        }
        chunksRef.current.push(copy);
        capturedFramesRef.current += take;

        const rms = Math.sqrt(sumSq / take);
        const scaled = Math.min(1, rms * 4.5);
        liveLevelRef.current =
          scaled > liveLevelRef.current
            ? scaled
            : liveLevelRef.current * 0.78 + scaled * 0.22;

        if (capturedFramesRef.current >= maxFramesRef.current) {
          stopRecording();
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      streamRef.current = stream;
      sourceNodeRef.current = source;
      processorNodeRef.current = processor;
      silentGainRef.current = silentGain;

      startedAtRef.current = performance.now();
      recordingRef.current = true;
      setIsRecording(true);
      setDurationSec(0);
      setInputLevel(0);

      const tick = () => {
        if (!recordingRef.current || !mountedRef.current) return;
        setInputLevel(liveLevelRef.current);
        const elapsed = Math.min(
          MAX_MIC_RECORD_SECONDS,
          (performance.now() - startedAtRef.current) / 1000
        );
        setDurationSec(elapsed);
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);

      maxTimerRef.current = window.setTimeout(() => {
        stopRecording();
      }, (MAX_MIC_RECORD_SECONDS + 0.15) * 1000);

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
      teardownCaptureNodes();
      onReleaseCtxRef.current?.();
      recordingRef.current = false;
      if (mountedRef.current) {
        setIsRecording(false);
        setInputLevel(0);
        setError(formatMicError(err));
      }
      return false;
    }
  }, [stopRecording, teardownCaptureNodes]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const wasActive = recordingRef.current;
      recordingRef.current = false;
      chunksRef.current = [];
      capturedFramesRef.current = 0;
      teardownCaptureNodes();
      if (wasActive) {
        onReleaseCtxRef.current?.();
      }
    };
  }, [teardownCaptureNodes]);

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
