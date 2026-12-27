export const MAX_MIC_RECORD_SECONDS = 8.0;

const HPF_CUTOFF_HZ = 75.0;
const EDGE_TAP_GUARD_START_SEC = 0.03;
const EDGE_TAP_GUARD_END_SEC = 0.035;
const EDGE_TAP_GUARD_MIN_TOTAL_SEC = 0.24;
const SILENCE_FLOOR_ABS = 0.008;
const SILENCE_RELATIVE_RATIO = 0.075;
const PREROLL_SECONDS = 0.01;
const POSTROLL_SECONDS = 0.035;
const MIN_CLIP_SECONDS = 0.08;
const MIN_AUDIBLE_PEAK = 0.0015;
const TARGET_P99_LEVEL = 0.88;
const TARGET_ACTIVE_RMS = 0.30;
const NORMALIZE_MAX_GAIN = 28.0;
const SOFT_LIMIT_KNEE = 0.78;
const EDGE_FADE_SECONDS = 0.008;

export interface ProcessedMicPcm {
  samplesL: Float32Array;
  samplesR: Float32Array;
  durationSec: number;
  appliedGain: number;
  peakAfter: number;
}

/**
 * Concatenates captured mono PCM chunks into a single contiguous Float32Array,
 * capped to `maxSamples`.
 */
export function concatPcmChunks(chunks: readonly Float32Array[], maxSamples: number): Float32Array {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.length;
    if (total >= maxSamples) {
      total = maxSamples;
      break;
    }
  }
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= total) break;
    const take = Math.min(chunk.length, total - offset);
    out.set(chunk.subarray(0, take), offset);
    offset += take;
  }
  return out;
}

/**
 * Linear resampler used only when the capture context sample rate differs from
 * the target engine sample rate.
 */
export function resampleMonoLinear(
  input: Float32Array,
  sourceSr: number,
  targetSr: number
): Float32Array {
  if (input.length === 0 || sourceSr <= 0 || targetSr <= 0) {
    return new Float32Array(0);
  }
  if (Math.abs(sourceSr - targetSr) < 1) {
    return input.slice();
  }
  const ratio = sourceSr / targetSr;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  const lastIdx = input.length - 1;
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const i0 = Math.min(lastIdx, Math.floor(srcPos));
    const i1 = Math.min(lastIdx, i0 + 1);
    const frac = srcPos - i0;
    out[i] = input[i0] + (input[i1] - input[i0]) * frac;
  }
  return out;
}

/**
 * Removes DC offset and applies a 1st-order 75 Hz high-pass filter to strip
 * screen-tap chassis thumps, handling noise, and low-end rumble.
 */
function applyRumbleHighPass(input: Float32Array, sampleRate: number): Float32Array {
  const len = input.length;
  const out = new Float32Array(len);
  if (len === 0) return out;

  let mean = 0;
  for (let i = 0; i < len; i++) {
    const v = input[i];
    if (Number.isFinite(v)) mean += v;
  }
  mean /= len;

  const dt = 1 / Math.max(8000, sampleRate);
  const rc = 1 / (2 * Math.PI * HPF_CUTOFF_HZ);
  const alpha = rc / (rc + dt);

  let prevX = Number.isFinite(input[0]) ? input[0] - mean : 0;
  let prevY = 0;
  out[0] = 0;
  for (let i = 1; i < len; i++) {
    const x = Number.isFinite(input[i]) ? input[i] - mean : 0;
    const y = alpha * (prevY + x - prevX);
    out[i] = y;
    prevX = x;
    prevY = y;
  }
  return out;
}

/**
 * Computes an approximate percentile of `|x|` by sampling up to 4096 evenly
 * spaced points (fast, bounded memory, resilient against isolated tap spikes).
 */
function estimateAbsPercentile(samples: Float32Array, percentile: number): number {
  const len = samples.length;
  if (len === 0) return 0;
  const stride = Math.max(1, Math.floor(len / 4096));
  const mags: number[] = [];
  for (let i = 0; i < len; i += stride) {
    mags.push(Math.abs(samples[i]));
  }
  mags.sort((a, b) => a - b);
  const idx = Math.min(mags.length - 1, Math.max(0, Math.floor((mags.length - 1) * percentile)));
  return mags[idx] ?? 0;
}

/**
 * Smooth soft-clip saturation above `SOFT_LIMIT_KNEE` so a lone transient click
 * or clap compresses musically instead of squashing speech level or clipping hard.
 */
function softLimit(x: number): number {
  const ax = Math.abs(x);
  if (ax <= SOFT_LIMIT_KNEE) return x;
  const headroom = 1.0 - SOFT_LIMIT_KNEE;
  const excess = (ax - SOFT_LIMIT_KNEE) / headroom;
  const compressed = SOFT_LIMIT_KNEE + headroom * Math.tanh(excess);
  return x < 0 ? -compressed : compressed;
}

/**
 * Conditions raw mono microphone PCM for live sampler playback:
 * 1) 75 Hz rumble/chassis-thump HPF + DC removal
 * 2) Finger-tap edge guard (strips touch clicks at start/end of REC button press)
 * 3) Leading & trailing silence trim while preserving short hits
 * 4) Transient-proof p99/RMS-aware leveling (up to 28x) + soft-clip limiter
 * 5) Click-free 8 ms edge fades + stereo dual-mono output
 */
export function processCapturedMicPcm(
  rawMono: Float32Array,
  sampleRate: number
): ProcessedMicPcm | null {
  const sr = Math.max(8000, Number.isFinite(sampleRate) ? sampleRate : 48000);
  if (rawMono.length === 0) return null;

  const filtered = applyRumbleHighPass(rawMono, sr);

  // Strip iPad screen-tap transients at the very start/end when recording is long enough.
  let region = filtered;
  const minGuardSamples = Math.floor(sr * EDGE_TAP_GUARD_MIN_TOTAL_SEC);
  if (filtered.length > minGuardSamples) {
    const guardStart = Math.floor(sr * EDGE_TAP_GUARD_START_SEC);
    const guardEnd = Math.floor(sr * EDGE_TAP_GUARD_END_SEC);
    const candidate = filtered.subarray(guardStart, Math.max(guardStart + 1, filtered.length - guardEnd));
    let candidatePeak = 0;
    for (let i = 0; i < candidate.length; i++) {
      const a = Math.abs(candidate[i]);
      if (a > candidatePeak) candidatePeak = a;
    }
    if (candidatePeak >= MIN_AUDIBLE_PEAK) {
      region = candidate;
    }
  }

  let absPeak = 0;
  for (let i = 0; i < region.length; i++) {
    const a = Math.abs(region[i]);
    if (a > absPeak) absPeak = a;
  }
  if (absPeak < MIN_AUDIBLE_PEAK) {
    return null;
  }

  const p98 = estimateAbsPercentile(region, 0.98);
  const trimThreshold = Math.max(SILENCE_FLOOR_ABS, Math.min(absPeak * 0.25, p98 * SILENCE_RELATIVE_RATIO));

  let firstLoud = -1;
  let lastLoud = -1;
  for (let i = 0; i < region.length; i++) {
    if (Math.abs(region[i]) >= trimThreshold) {
      if (firstLoud < 0) firstLoud = i;
      lastLoud = i;
    }
  }

  let start = 0;
  let end = region.length;
  if (firstLoud >= 0 && lastLoud >= firstLoud) {
    const preroll = Math.floor(sr * PREROLL_SECONDS);
    const postroll = Math.floor(sr * POSTROLL_SECONDS);
    start = Math.max(0, firstLoud - preroll);
    end = Math.min(region.length, lastLoud + 1 + postroll);
    const minLen = Math.min(region.length, Math.floor(sr * MIN_CLIP_SECONDS));
    if (end - start < minLen) {
      end = Math.min(region.length, start + minLen);
      start = Math.max(0, end - minLen);
    }
  }

  const trimmed = region.slice(start, end);
  if (trimmed.length === 0) return null;

  // Measure active loudness using both 99th-percentile magnitude and active RMS
  // so a single loud tap/clap cannot starve voice gain.
  const clipP99 = estimateAbsPercentile(trimmed, 0.99);
  const activeGate = Math.max(MIN_AUDIBLE_PEAK * 0.5, clipP99 * 0.12);
  let activeSumSq = 0;
  let activeCount = 0;
  let clipPeak = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const a = Math.abs(trimmed[i]);
    if (a > clipPeak) clipPeak = a;
    if (a >= activeGate) {
      activeSumSq += trimmed[i] * trimmed[i];
      activeCount += 1;
    }
  }
  if (clipPeak < MIN_AUDIBLE_PEAK) return null;

  const activeRms = activeCount > 0 ? Math.sqrt(activeSumSq / activeCount) : clipPeak * 0.5;
  const gainFromP99 = clipP99 > 1e-4 ? TARGET_P99_LEVEL / clipP99 : NORMALIZE_MAX_GAIN;
  const gainFromRms = activeRms > 1e-4 ? TARGET_ACTIVE_RMS / activeRms : NORMALIZE_MAX_GAIN;
  // Allow high-crest speech to lift up to 2.2x above the p99 cap so lone consonants/taps
  // do not starve vocal RMS, while softLimit prevents harsh clipping.
  const desiredGain = Math.max(gainFromP99, Math.min(gainFromRms, gainFromP99 * 2.2));
  const appliedGain = Math.max(0.5, Math.min(NORMALIZE_MAX_GAIN, desiredGain));

  const outL = new Float32Array(trimmed.length);
  let peakAfter = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const leveled = softLimit(trimmed[i] * appliedGain);
    outL[i] = leveled;
    const a = Math.abs(leveled);
    if (a > peakAfter) peakAfter = a;
  }

  // Click-free edge fades
  const fadeSamples = Math.min(Math.floor(outL.length / 4), Math.max(1, Math.floor(sr * EDGE_FADE_SECONDS)));
  for (let i = 0; i < fadeSamples; i++) {
    const w = (i + 1) / (fadeSamples + 1);
    outL[i] *= w;
    outL[outL.length - 1 - i] *= w;
  }

  return {
    samplesL: outL,
    samplesR: outL.slice(),
    durationSec: outL.length / sr,
    appliedGain,
    peakAfter,
  };
}
