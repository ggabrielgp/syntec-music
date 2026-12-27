use std::f32::consts::{PI, SQRT_2, TAU};
use std::sync::Arc;

use crate::dj_fx::SvfFilter;
use crate::params::{
    BuiltinLoopPreset, LoopSlotParams, SamplePitchMode, ScaleLockParams, NUM_LOOP_SLOTS,
};
use crate::scale_lock::chord_notes_for_scale;

#[inline]
fn apply_slot_drive(x: f32, drive: f32) -> f32 {
    if drive <= 0.0 {
        return x;
    }
    // Smooth pre-gain up to ~4.0x (+12 dB) with gentle asymmetric tanh soft-clip
    // strictly bounded in (-1.0, 1.0) and zero DC offset.
    let gain = 1.0 + drive * 3.15;
    let bias = 0.04 * drive;
    let bias_t = bias.tanh();
    let norm = 1.0 / (1.0 + bias_t);
    ((x * gain + bias).tanh() - bias_t) * norm
}

#[inline]
fn apply_slot_filter(
    l: f32,
    r: f32,
    filter: f32,
    fl: &mut SvfFilter,
    fr: &mut SvfFilter,
    sr: f32,
) -> (f32, f32) {
    const SLOT_FILTER_Q: f32 = std::f32::consts::FRAC_1_SQRT_2;
    let abs_f = filter.abs();
    if abs_f <= 0.01 {
        fl.reset();
        fr.reset();
        return (l, r);
    }
    let amt = ((abs_f - 0.01) / 0.99).clamp(0.0, 1.0);
    let blend = ((abs_f - 0.01) / 0.03).clamp(0.0, 1.0);
    if filter < 0.0 {
        // Exponential LPF sweep: 16 kHz -> 160 Hz
        let cutoff = 16_000.0 * (160.0_f32 / 16_000.0).powf(amt);
        let (lp_l, _, _) = fl.process(l, cutoff, SLOT_FILTER_Q, sr);
        let (lp_r, _, _) = fr.process(r, cutoff, SLOT_FILTER_Q, sr);
        (l + (lp_l - l) * blend, r + (lp_r - r) * blend)
    } else {
        // Exponential HPF sweep: 45 Hz -> 4.5 kHz
        let cutoff = 45.0 * (4_500.0_f32 / 45.0).powf(amt);
        let (_, _, hp_l) = fl.process(l, cutoff, SLOT_FILTER_Q, sr);
        let (_, _, hp_r) = fr.process(r, cutoff, SLOT_FILTER_Q, sr);
        (l + (hp_l - l) * blend, r + (hp_r - r) * blend)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum QueuedAction {
    Play,
    Stop,
}

#[inline]
fn is_neutral_playback(params: &LoopSlotParams) -> bool {
    params.pitch_semitones == 0.0
        && !params.reverse
        && params.start_norm == 0.0
        && params.end_norm == 1.0
}

#[inline]
fn active_window(len: usize, start_norm: f32, end_norm: f32) -> (usize, usize) {
    if len == 0 {
        return (0, 0);
    }
    let s = start_norm.clamp(0.0, 0.95);
    let min_end = 0.05_f32.max(s + 0.02);
    let e = end_norm.clamp(min_end, 1.0);
    let start_idx = ((s * len as f32).round() as usize).min(len.saturating_sub(1));
    let end_idx = ((e * len as f32).round() as usize).clamp(start_idx + 1, len);
    (start_idx, end_idx)
}

#[inline]
fn window_edge_taper(pos_f: f64, start_idx: usize, end_idx: usize, sr: f32) -> f32 {
    let win_len = (end_idx - start_idx).max(1);
    let xfade = ((sr * 0.004).round() as usize).min(win_len / 4).max(1);
    let rel_idx = (pos_f - start_idx as f64)
        .floor()
        .clamp(0.0, (win_len - 1) as f64) as usize;
    if rel_idx < xfade {
        (rel_idx + 1) as f32 / xfade as f32
    } else if rel_idx >= win_len - xfade {
        (win_len - rel_idx) as f32 / xfade as f32
    } else {
        1.0
    }
}

#[inline]
fn sample_window_linear(
    samples_l: &[f32],
    samples_r: &[f32],
    start_idx: usize,
    end_idx: usize,
    pos_in_win: f64,
    wrap: bool,
) -> (f32, f32) {
    let win_len = (end_idx - start_idx).max(1);
    let win_len_f = win_len as f64;
    let p = if wrap {
        pos_in_win.rem_euclid(win_len_f)
    } else {
        pos_in_win.clamp(0.0, (win_len - 1) as f64)
    };
    let i0_rel = (p.floor() as usize).min(win_len - 1);
    let frac = (p - i0_rel as f64) as f32;
    let i1_rel = if wrap {
        (i0_rel + 1) % win_len
    } else {
        (i0_rel + 1).min(win_len - 1)
    };
    let i0 = start_idx + i0_rel;
    let i1 = start_idx + i1_rel;
    let l = samples_l[i0] + (samples_l[i1] - samples_l[i0]) * frac;
    let r = samples_r[i0] + (samples_r[i1] - samples_r[i0]) * frac;
    (l, r)
}

#[inline]
fn advance_cursor(
    pos_f: f64,
    start_idx: usize,
    end_idx: usize,
    step: f64,
    reverse: bool,
    one_shot: bool,
) -> Option<f64> {
    let start_f = start_idx as f64;
    let end_f = end_idx as f64;
    let win_len = (end_idx - start_idx).max(1) as f64;
    if reverse {
        let next = pos_f - step;
        if next < start_f {
            if one_shot {
                None
            } else {
                let overshoot = (start_f - next).rem_euclid(win_len);
                let wrapped = if overshoot == 0.0 {
                    end_f - 1.0
                } else {
                    (end_f - overshoot).clamp(start_f, end_f - 1e-6)
                };
                Some(wrapped)
            }
        } else {
            Some(next)
        }
    } else {
        let next = pos_f + step;
        if next >= end_f {
            if one_shot {
                None
            } else {
                Some(start_f + (next - start_f).rem_euclid(win_len))
            }
        } else {
            Some(next)
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct GrainState {
    phase: [f64; 2],
    read_pos: [f64; 2],
    primed: bool,
}

impl GrainState {
    fn reset(&mut self) {
        self.phase = [0.0, 0.5];
        self.read_pos = [0.0, 0.0];
        self.primed = false;
    }

    #[inline]
    #[allow(clippy::too_many_arguments)]
    fn process(
        &mut self,
        samples_l: &[f32],
        samples_r: &[f32],
        start_idx: usize,
        end_idx: usize,
        rel_pos: f64,
        dir: f64,
        pitch_ratio: f64,
        sample_rate: f32,
        wrap: bool,
    ) -> (f32, f32) {
        let win_len = (end_idx - start_idx).max(1) as f64;
        let grain_len = (0.040_f64 * sample_rate as f64).round().clamp(128.0, 4096.0);
        let phase_inc = 1.0 / grain_len;
        let half_drift = dir * (pitch_ratio - 1.0) * grain_len * 0.5;

        if !self.primed {
            self.phase[0] = 0.0;
            self.phase[1] = 0.5;
            let base0 = rel_pos - half_drift;
            let base1 = rel_pos;
            self.read_pos[0] = if wrap {
                base0.rem_euclid(win_len)
            } else {
                base0.clamp(0.0, (win_len - 1.0).max(0.0))
            };
            self.read_pos[1] = if wrap {
                base1.rem_euclid(win_len)
            } else {
                base1.clamp(0.0, (win_len - 1.0).max(0.0))
            };
            self.primed = true;
        }

        let mut sum_l = 0.0_f32;
        let mut sum_r = 0.0_f32;
        for k in 0..2 {
            let u = self.phase[k];
            let w = (0.5 * (1.0 - (std::f64::consts::TAU * u).cos())) as f32;
            let (sl, sr) = sample_window_linear(
                samples_l,
                samples_r,
                start_idx,
                end_idx,
                self.read_pos[k],
                wrap,
            );
            sum_l += sl * w;
            sum_r += sr * w;

            let next_read = self.read_pos[k] + dir * pitch_ratio;
            self.read_pos[k] = if wrap {
                next_read.rem_euclid(win_len)
            } else {
                next_read.clamp(0.0, (win_len - 1.0).max(0.0))
            };

            let mut next_u = u + phase_inc;
            if next_u >= 1.0 {
                next_u -= 1.0;
                let anchor = rel_pos - half_drift;
                self.read_pos[k] = if wrap {
                    anchor.rem_euclid(win_len)
                } else {
                    anchor.clamp(0.0, (win_len - 1.0).max(0.0))
                };
            }
            self.phase[k] = next_u;
        }
        (sum_l, sum_r)
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct PitchPlayVoice {
    active: bool,
    pos_f: f64,
    pitch_semitones: f32,
    env: f32,
    releasing: bool,
    grain: GrainState,
}

#[derive(Debug, Clone)]
struct LoopSlot {
    samples_l: Arc<[f32]>,
    samples_r: Arc<[f32]>,
    params: LoopSlotParams,
    playing: bool,
    pos_f: f64,
    queued_action: Option<QueuedAction>,
    fade_env: f32,
    fading_out: bool,
    grain: GrainState,
    pitch_voice: PitchPlayVoice,
    filter_l: SvfFilter,
    filter_r: SvfFilter,
}

impl Default for LoopSlot {
    fn default() -> Self {
        Self {
            samples_l: Arc::from([]),
            samples_r: Arc::from([]),
            params: LoopSlotParams::default(),
            playing: false,
            pos_f: 0.0,
            queued_action: None,
            fade_env: 0.0,
            fading_out: false,
            grain: GrainState::default(),
            pitch_voice: PitchPlayVoice::default(),
            filter_l: SvfFilter::default(),
            filter_r: SvfFilter::default(),
        }
    }
}

impl LoopSlot {
    fn is_loaded(&self) -> bool {
        !self.samples_l.is_empty()
    }

    fn start_now(&mut self) {
        let (start_idx, end_idx) =
            active_window(self.samples_l.len(), self.params.start_norm, self.params.end_norm);
        self.playing = true;
        self.fading_out = false;
        self.pos_f = if self.params.reverse && end_idx > start_idx {
            (end_idx - 1) as f64
        } else {
            start_idx as f64
        };
        self.fade_env = 0.0;
        self.queued_action = None;
        self.grain.reset();
        self.filter_l.reset();
        self.filter_r.reset();
    }

    fn stop_with_fade(&mut self) {
        if self.playing {
            self.fading_out = true;
        }
        self.queued_action = None;
    }
}

#[inline]
fn midi_to_hz(midi: u8) -> f32 {
    440.0 * 2.0_f32.powf((midi as f32 - 69.0) / 12.0)
}

#[derive(Clone, Copy)]
struct BiquadBp {
    b0: f32,
    b2: f32,
    a1: f32,
    a2: f32,
    x1: f32,
    x2: f32,
    y1: f32,
    y2: f32,
}

impl BiquadBp {
    fn new(freq: f32, q: f32, sample_rate: f32) -> Self {
        let mut s = Self {
            b0: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
        };
        s.set(freq, q, sample_rate);
        s
    }

    fn set(&mut self, freq: f32, q: f32, sample_rate: f32) {
        let sr = sample_rate.max(8_000.0);
        let f = freq.clamp(40.0, sr * 0.45);
        let w0 = TAU * f / sr;
        let alpha = w0.sin() / (2.0 * q.max(0.5));
        let a0 = 1.0 + alpha;
        self.b0 = alpha / a0;
        self.b2 = -alpha / a0;
        self.a1 = (-2.0 * w0.cos()) / a0;
        self.a2 = (1.0 - alpha) / a0;
    }

    #[inline]
    fn process(&mut self, x: f32) -> f32 {
        let y = self.b0 * x + self.b2 * self.x2 - self.a1 * self.y1 - self.a2 * self.y2;
        self.x2 = self.x1;
        self.x1 = x;
        self.y2 = self.y1;
        self.y1 = y;
        y
    }
}

fn normalize_stereo(left: &mut [f32], right: &mut [f32], target_peak: f32) {
    let mut peak = 0.0_f32;
    for (&l, &r) in left.iter().zip(right.iter()) {
        if l.is_finite() {
            peak = peak.max(l.abs());
        }
        if r.is_finite() {
            peak = peak.max(r.abs());
        }
    }
    if peak > 1e-6 {
        let gain = target_peak / peak;
        for (l, r) in left.iter_mut().zip(right.iter_mut()) {
            *l = if l.is_finite() { *l * gain } else { 0.0 };
            *r = if r.is_finite() { *r * gain } else { 0.0 };
        }
    }
}

fn generate_warm_pad(sr: f32, bar_samples: usize, scale_lock: &ScaleLockParams) -> (Vec<f32>, Vec<f32>) {
    let len = bar_samples * 2;
    let mut left = vec![0.0_f32; len];
    let mut right = vec![0.0_f32; len];
    let chord = chord_notes_for_scale(scale_lock.root, scale_lock.scale, 48);
    let mut lp_l = 0.0_f32;
    let mut lp_r = 0.0_f32;
    let inv_sr = 1.0 / sr;
    let inv_len = 1.0 / len.max(1) as f32;
    let dur = len as f32 * inv_sr;

    // Quantize oscillator frequencies to exact integer cycles over 2 bars for seamless looping.
    let freqs: [(f32, f32, f32); 4] = std::array::from_fn(|i| {
        let base = midi_to_hz(chord[i]);
        let cycles = (base * dur).round().max(1.0);
        let f_l = (cycles - if i % 2 == 0 { 0.5 } else { 1.0 }).max(1.0) / dur;
        let f_r = (cycles + if i % 2 == 0 { 0.5 } else { 1.0 }).max(1.0) / dur;
        let pan = -0.55 + i as f32 * 0.36;
        (f_l, f_r, pan)
    });

    for n in 0..len {
        let t = n as f32 * inv_sr;
        let phase_loop = n as f32 * inv_len;
        let mut sl = 0.0_f32;
        let mut sr_sig = 0.0_f32;
        for &(f_l, f_r, pan) in &freqs {
            let mut osc_l = 0.0_f32;
            let mut osc_r = 0.0_f32;
            for h in 1..=4 {
                let hf = h as f32;
                let w = 1.0 / (hf * hf.sqrt());
                osc_l += (TAU * f_l * hf * t).sin() * w;
                osc_r += (TAU * f_r * hf * t).sin() * w;
            }
            let pl = ((1.0 - pan) * 0.5).clamp(0.15, 0.85);
            let pr = ((1.0 + pan) * 0.5).clamp(0.15, 0.85);
            sl += osc_l * pl + osc_r * (1.0 - pr) * 0.25;
            sr_sig += osc_r * pr + osc_l * (1.0 - pl) * 0.25;
        }
        let cutoff = 720.0 + 520.0 * (TAU * phase_loop - PI * 0.5).sin();
        let a = (1.0 - (-TAU * cutoff * inv_sr).exp()).clamp(0.005, 0.65);
        lp_l += a * (sl - lp_l);
        lp_r += a * (sr_sig - lp_r);
        left[n] = lp_l;
        right[n] = lp_r;
    }

    normalize_stereo(&mut left, &mut right, 0.72);
    (left, right)
}

fn generate_dub_chord(sr: f32, bar_samples: usize, scale_lock: &ScaleLockParams) -> (Vec<f32>, Vec<f32>) {
    let len = bar_samples;
    let mut left = vec![0.0_f32; len];
    let mut right = vec![0.0_f32; len];
    let chord = chord_notes_for_scale(scale_lock.root, scale_lock.scale, 48);
    let step_len = (len as f32 / 16.0).max(1.0);
    let inv_sr = 1.0 / sr;
    let stabs: &[(usize, f32)] = &[(0, 1.0), (3, 0.78), (6, 0.90), (11, 0.70)];
    let mut lp_l = 0.0_f32;
    let mut lp_r = 0.0_f32;

    for n in 0..len {
        let t = n as f32 * inv_sr;
        let step_f = n as f32 / step_len;
        let mut dry = 0.0_f32;
        let mut env_peak = 0.0_f32;
        for &(st, gain) in stabs {
            let dt = (step_f - st as f32) * (step_len * inv_sr);
            if dt >= 0.0 && dt < 0.35 {
                let env = (1.0 - (-dt * 420.0).exp()) * (-dt * 12.0).exp() * gain;
                env_peak = env_peak.max(env);
                for (i, &midi) in chord.iter().enumerate() {
                    let f = midi_to_hz(midi) * (1.0 + (i as f32 - 1.5) * 0.0022);
                    dry += ((TAU * f * t).sin() + 0.45 * (TAU * f * 2.0 * t).sin()) * env;
                }
            }
        }
        let cutoff = 380.0 + env_peak * 2_400.0;
        let a = (1.0 - (-TAU * cutoff * inv_sr).exp()).clamp(0.01, 0.75);
        lp_l += a * (dry * 0.28 - lp_l);
        lp_r += a * (dry * 0.28 - lp_r);
        left[n] = lp_l;
        right[n] = lp_r;
    }

    // Circular dotted-eighth stereo ping-pong echo wrapped modulo 1 bar for seamless loops.
    let delay_l = ((len * 3) / 16).clamp(1, len.saturating_sub(1).max(1));
    let delay_r = (delay_l + (len / 32)).clamp(1, len.saturating_sub(1).max(1));
    let mut wet_l = left.clone();
    let mut wet_r = right.clone();
    for _pass in 0..2 {
        for n in 0..len {
            let src_l = wet_r[(n + len - delay_l) % len];
            let src_r = wet_l[(n + len - delay_r) % len];
            wet_l[n] = left[n] + src_l * 0.46;
            wet_r[n] = right[n] + src_r * 0.46;
        }
    }

    normalize_stereo(&mut wet_l, &mut wet_r, 0.78);
    (wet_l, wet_r)
}

fn generate_vocal_chop(sr: f32, bar_samples: usize, scale_lock: &ScaleLockParams) -> (Vec<f32>, Vec<f32>) {
    let len = bar_samples;
    let mut left = vec![0.0_f32; len];
    let mut right = vec![0.0_f32; len];
    let chord = chord_notes_for_scale(scale_lock.root, scale_lock.scale, 60);
    let vowels: &[(f32, f32)] = &[(730.0, 1090.0), (530.0, 1840.0), (570.0, 840.0), (300.0, 870.0)];
    let pattern: &[(usize, usize, f32)] = &[
        (0, 0, 0.95),
        (2, 1, 0.65),
        (4, 2, 0.80),
        (7, 1, 0.92),
        (9, 3, 0.70),
        (12, 0, 0.85),
        (14, 2, 0.78),
    ];
    let step_len = (len as f32 / 16.0).max(1.0);
    let inv_sr = 1.0 / sr;
    let mut f1_l = BiquadBp::new(730.0, 6.0, sr);
    let mut f2_l = BiquadBp::new(1090.0, 7.0, sr);
    let mut f1_r = BiquadBp::new(760.0, 6.0, sr);
    let mut f2_r = BiquadBp::new(1130.0, 7.0, sr);
    let mut phase = 0.0_f32;
    let mut last_vowel = usize::MAX;

    for n in 0..len {
        let step_f = n as f32 / step_len;
        let step_idx = step_f as usize;
        let step_frac = step_f - step_idx as f32;
        let hit = pattern.iter().find(|&&(s, _, _)| s == step_idx).copied();
        let (raw, pan, env) = if let Some((_, deg, amp)) = hit {
            let v_idx = deg % vowels.len();
            if v_idx != last_vowel {
                let (ff1, ff2) = vowels[v_idx];
                f1_l.set(ff1, 6.0, sr);
                f2_l.set(ff2, 7.0, sr);
                f1_r.set(ff1 * 1.03, 6.0, sr);
                f2_r.set(ff2 * 0.97, 7.0, sr);
                last_vowel = v_idx;
            }
            let freq = midi_to_hz(chord[deg % chord.len()]);
            phase = (phase + freq * inv_sr) % 1.0;
            // Band-limited buzzy vocal source
            let mut src = 0.0_f32;
            for h in 1..=7 {
                src += (TAU * phase * h as f32).sin() / h as f32;
            }
            let atk = (step_frac / 0.08).min(1.0);
            let rel = ((1.0 - step_frac) / 0.25).min(1.0);
            let e = atk * rel * amp;
            let p = if deg % 2 == 0 { -0.35 } else { 0.35 };
            (src, p, e)
        } else {
            (0.0, 0.0, 0.0)
        };

        let vl = (f1_l.process(raw) * 1.0 + f2_l.process(raw) * 0.65) * env;
        let vr = (f1_r.process(raw) * 1.0 + f2_r.process(raw) * 0.65) * env;
        let pl = (1.0 - pan) * 0.5;
        let pr = (1.0 + pan) * 0.5;
        left[n] = vl * (0.65 + pl * 0.5);
        right[n] = vr * (0.65 + pr * 0.5);
    }

    normalize_stereo(&mut left, &mut right, 0.76);
    (left, right)
}

fn generate_club_riser(sr: f32, bar_samples: usize, scale_lock: &ScaleLockParams) -> (Vec<f32>, Vec<f32>) {
    let len = bar_samples * 2;
    let mut left = vec![0.0_f32; len];
    let mut right = vec![0.0_f32; len];
    let base_hz = midi_to_hz(48 + (scale_lock.root % 12));
    let inv_sr = 1.0 / sr;
    let inv_len = 1.0 / len.max(1) as f32;
    let mut rng_state = 0x5EED_C10Bu32;
    let mut noise = || -> f32 {
        rng_state ^= rng_state << 13;
        rng_state ^= rng_state >> 17;
        rng_state ^= rng_state << 5;
        (rng_state as f32 / u32::MAX as f32) * 2.0 - 1.0
    };
    let mut bp_l = BiquadBp::new(300.0, 3.2, sr);
    let mut bp_r = BiquadBp::new(320.0, 3.2, sr);
    let mut phase_l = 0.0_f32;
    let mut phase_r = 0.0_f32;

    for n in 0..len {
        let p = n as f32 * inv_len;
        let env = p.powf(1.8) * if p > 0.96 { ((1.0 - p) / 0.04).max(0.0) } else { 1.0 };
        if n % 32 == 0 {
            let sweep_hz = 300.0 * (9_000.0_f32 / 300.0).powf(p);
            bp_l.set(sweep_hz, 3.0 + p * 2.0, sr);
            bp_r.set((sweep_hz * 1.04).min(sr * 0.42), 3.0 + p * 2.0, sr);
        }
        let n_l = bp_l.process(noise());
        let n_r = bp_r.process(noise());
        let pitch = base_hz * 2.0_f32.powf(p * 2.0);
        phase_l = (phase_l + pitch * 0.996 * inv_sr) % 1.0;
        phase_r = (phase_r + pitch * 1.004 * inv_sr) % 1.0;
        let shimmer_l = (TAU * phase_l).sin() * 0.4 + (TAU * phase_l * 2.0).sin() * 0.2;
        let shimmer_r = (TAU * phase_r).sin() * 0.4 + (TAU * phase_r * 2.0).sin() * 0.2;
        left[n] = (n_l * 0.7 + shimmer_l * 0.5) * env;
        right[n] = (n_r * 0.7 + shimmer_r * 0.5) * env;
    }

    normalize_stereo(&mut left, &mut right, 0.78);
    (left, right)
}

/// 4-slot quantized stereo Loop / Stem Deck backed by `Arc<[f32]>`.
/// Performs zero heap allocations in `process_frame`.
pub struct LoopDeck {
    slots: [LoopSlot; NUM_LOOP_SLOTS],
}

impl Default for LoopDeck {
    fn default() -> Self {
        Self::new()
    }
}

impl LoopDeck {
    pub fn new() -> Self {
        Self {
            slots: std::array::from_fn(|_| LoopSlot::default()),
        }
    }

    pub fn load_slot(
        &mut self,
        slot: usize,
        samples_l: Vec<f32>,
        samples_r: Vec<f32>,
        params: LoopSlotParams,
    ) {
        let Some(target) = self.slots.get_mut(slot) else {
            return;
        };
        let len = samples_l.len().min(samples_r.len());
        if len == 0 {
            *target = LoopSlot::default();
            return;
        }
        target.samples_l = Arc::from(&samples_l[..len]);
        target.samples_r = Arc::from(&samples_r[..len]);
        target.params = params.clamped();
        target.playing = false;
        target.pos_f = 0.0;
        target.queued_action = None;
        target.fade_env = 0.0;
        target.fading_out = false;
        target.grain.reset();
        target.pitch_voice = PitchPlayVoice::default();
        target.filter_l.reset();
        target.filter_r.reset();
    }

    pub fn load_builtin(
        &mut self,
        slot: usize,
        preset: BuiltinLoopPreset,
        sample_rate: f32,
        bpm: f32,
        scale_lock: &ScaleLockParams,
    ) {
        if slot >= NUM_LOOP_SLOTS {
            return;
        }
        let sr = sample_rate.max(8_000.0);
        let bpm_c = bpm.clamp(40.0, 300.0);
        let bar_samples = ((60.0 / bpm_c) * 4.0 * sr).round().max(64.0) as usize;
        let (left, right, params) = match preset {
            BuiltinLoopPreset::WarmPad => {
                let (l, r) = generate_warm_pad(sr, bar_samples, scale_lock);
                (
                    l,
                    r,
                    LoopSlotParams {
                        level: 0.72,
                        pan: 0.0,
                        one_shot: false,
                        sidechain: 0.6,
                        muted: false,
                        quantized_launch: true,
                        ..LoopSlotParams::default()
                    },
                )
            }
            BuiltinLoopPreset::DubChord => {
                let (l, r) = generate_dub_chord(sr, bar_samples, scale_lock);
                (
                    l,
                    r,
                    LoopSlotParams {
                        level: 0.80,
                        pan: 0.0,
                        one_shot: false,
                        sidechain: 0.45,
                        muted: false,
                        quantized_launch: true,
                        ..LoopSlotParams::default()
                    },
                )
            }
            BuiltinLoopPreset::VocalChop => {
                let (l, r) = generate_vocal_chop(sr, bar_samples, scale_lock);
                (
                    l,
                    r,
                    LoopSlotParams {
                        level: 0.78,
                        pan: 0.0,
                        one_shot: false,
                        sidechain: 0.35,
                        muted: false,
                        quantized_launch: true,
                        ..LoopSlotParams::default()
                    },
                )
            }
            BuiltinLoopPreset::ClubRiser => {
                let (l, r) = generate_club_riser(sr, bar_samples, scale_lock);
                (
                    l,
                    r,
                    LoopSlotParams {
                        level: 0.75,
                        pan: 0.0,
                        one_shot: true,
                        sidechain: 0.2,
                        muted: false,
                        quantized_launch: true,
                        ..LoopSlotParams::default()
                    },
                )
            }
        };
        self.load_slot(slot, left, right, params);
    }

    pub fn set_slot_params(&mut self, slot: usize, params: LoopSlotParams) {
        if let Some(target) = self.slots.get_mut(slot) {
            target.params = params.clamped();
        }
    }

    pub fn slot_params(&self, slot: usize) -> Option<LoopSlotParams> {
        self.slots.get(slot).map(|s| s.params)
    }

    pub fn slot_len(&self, slot: usize) -> usize {
        self.slots.get(slot).map(|s| s.samples_l.len()).unwrap_or(0)
    }

    pub fn trigger_slot(&mut self, slot: usize, transport_playing: bool) {
        let Some(target) = self.slots.get_mut(slot) else {
            return;
        };
        if !target.is_loaded() {
            return;
        }
        if !transport_playing || !target.params.quantized_launch {
            if !target.playing || target.fading_out || target.params.one_shot {
                target.start_now();
            } else {
                target.stop_with_fade();
            }
        } else if !target.playing || target.fading_out || target.params.one_shot {
            target.queued_action = Some(QueuedAction::Play);
        } else if target.queued_action == Some(QueuedAction::Stop) {
            target.queued_action = None;
        } else {
            target.queued_action = Some(QueuedAction::Stop);
        }
    }

    pub fn stop_slot(&mut self, slot: usize, immediate: bool, transport_playing: bool) {
        let Some(target) = self.slots.get_mut(slot) else {
            return;
        };
        if !target.is_loaded() {
            target.queued_action = None;
            return;
        }
        if immediate || !transport_playing || !target.params.quantized_launch {
            target.stop_with_fade();
        } else if target.playing && !target.fading_out {
            target.queued_action = Some(QueuedAction::Stop);
        } else if target.queued_action == Some(QueuedAction::Play) {
            target.queued_action = None;
        }
    }

    pub fn clear_slot(&mut self, slot: usize) {
        if let Some(target) = self.slots.get_mut(slot) {
            *target = LoopSlot::default();
        }
    }

    /// Triggers a slot's dedicated Pitch Play voice without interrupting looping slots.
    pub fn trigger_pitch_note(&mut self, slot: usize, semitones: f32) {
        let Some(target) = self.slots.get_mut(slot) else {
            return;
        };
        if !target.is_loaded() {
            return;
        }
        let (start_idx, end_idx) = active_window(
            target.samples_l.len(),
            target.params.start_norm,
            target.params.end_norm,
        );
        target.pitch_voice.active = true;
        target.pitch_voice.releasing = false;
        target.pitch_voice.env = 0.0;
        target.pitch_voice.pitch_semitones =
            (target.params.pitch_semitones + semitones).clamp(-24.0, 24.0);
        target.pitch_voice.pos_f = if target.params.reverse && end_idx > start_idx {
            (end_idx - 1) as f64
        } else {
            start_idx as f64
        };
        target.pitch_voice.grain.reset();
    }

    /// Initiates a smooth 15ms release fade on the slot's dedicated Pitch Play voice.
    pub fn release_pitch_note(&mut self, slot: usize) {
        let Some(target) = self.slots.get_mut(slot) else {
            return;
        };
        if target.pitch_voice.active {
            target.pitch_voice.releasing = true;
        }
    }

    /// Computes normalized `[0.0..=1.0]` peak waveform bins for the loaded slot buffer.
    pub fn slot_waveform_peaks(&self, slot: usize, bins: usize) -> Vec<f32> {
        let Some(s) = self.slots.get(slot) else {
            return Vec::new();
        };
        let len = s.samples_l.len();
        if len == 0 {
            return Vec::new();
        }
        let count = bins.clamp(8, 256);
        let mut peaks = Vec::with_capacity(count);
        let mut max_peak = 0.0_f32;
        for b in 0..count {
            let i0 = (b * len) / count;
            let i1 = (((b + 1) * len) / count).max(i0 + 1).min(len);
            let mut peak = 0.0_f32;
            for i in i0..i1 {
                let l = s.samples_l[i];
                let r = s.samples_r[i];
                if l.is_finite() {
                    peak = peak.max(l.abs());
                }
                if r.is_finite() {
                    peak = peak.max(r.abs());
                }
            }
            max_peak = max_peak.max(peak);
            peaks.push(peak);
        }
        if max_peak > 1e-6 {
            let inv = 1.0 / max_peak;
            for p in &mut peaks {
                *p = (*p * inv).clamp(0.0, 1.0);
            }
        } else {
            peaks.fill(0.0);
        }
        peaks
    }

    pub fn on_bar_wrapped(&mut self) {
        for slot in &mut self.slots {
            if let Some(action) = slot.queued_action.take() {
                match action {
                    QueuedAction::Play if slot.is_loaded() => slot.start_now(),
                    QueuedAction::Stop => slot.stop_with_fade(),
                    _ => {}
                }
            }
        }
    }

    pub fn process_frame(&mut self, sc_env: f32, sample_rate: f32) -> (f32, f32) {
        let (l, r, _, _) = self.process_frame_with_sends(sc_env, sample_rate);
        (l, r)
    }

    /// Renders one stereo frame of dry output and post-sculpt FX send `(dry_l, dry_r, fx_l, fx_r)`.
    /// Performs zero heap allocations.
    pub fn process_frame_with_sends(
        &mut self,
        sc_env: f32,
        sample_rate: f32,
    ) -> (f32, f32, f32, f32) {
        if !self
            .slots
            .iter()
            .any(|s| (s.playing || s.pitch_voice.active) && s.is_loaded())
        {
            return (0.0, 0.0, 0.0, 0.0);
        }

        let sr = sample_rate.max(8_000.0);
        let fade_step = 1.0 / (sr * 0.004).max(1.0);
        let release_step = 1.0 / (sr * 0.015).max(1.0);
        let sc = sc_env.clamp(0.0, 1.0);
        let mut out_l = 0.0_f32;
        let mut out_r = 0.0_f32;
        let mut fx_l = 0.0_f32;
        let mut fx_r = 0.0_f32;

        for slot in &mut self.slots {
            let len = slot.samples_l.len();
            if len == 0 {
                slot.playing = false;
                slot.pos_f = 0.0;
                slot.fading_out = false;
                slot.fade_env = 0.0;
                slot.pitch_voice.active = false;
                slot.filter_l.reset();
                slot.filter_r.reset();
                continue;
            }

            let duck = (1.0 - sc * slot.params.sidechain.clamp(0.0, 1.0) * 0.88).clamp(0.0, 1.0);
            let angle = (slot.params.pan.clamp(-1.0, 1.0) + 1.0) * 0.25 * PI;
            let pan_l = angle.cos() * SQRT_2;
            let pan_r = angle.sin() * SQRT_2;
            let base_gain = slot.params.level.clamp(0.0, 3.0) * duck;
            let drive = slot.params.drive.clamp(0.0, 1.0);
            let filter = slot.params.filter.clamp(-1.0, 1.0);
            let fx_send = slot.params.fx_send.clamp(0.0, 1.0);
            let needs_sculpt = drive > 0.0 || filter.abs() > 0.01;
            let track_slot = needs_sculpt || fx_send > 0.0;
            if filter.abs() <= 0.01 || slot.params.muted {
                slot.filter_l.reset();
                slot.filter_r.reset();
            }
            let mut slot_l = 0.0_f32;
            let mut slot_r = 0.0_f32;
            let (start_idx, end_idx) =
                active_window(len, slot.params.start_norm, slot.params.end_norm);
            let dir = if slot.params.reverse { -1.0 } else { 1.0 };

            // Main loop/one-shot playback
            if slot.playing {
                if slot.fading_out {
                    slot.fade_env = (slot.fade_env - fade_step).max(0.0);
                } else {
                    slot.fade_env = (slot.fade_env + fade_step).min(1.0);
                }

                if is_neutral_playback(&slot.params) {
                    // Bit-identical Phase 3/4 fast path
                    let idx = (slot.pos_f as usize).min(len - 1);
                    let xfade = ((sr * 0.004).round() as usize).min(len / 4).max(1);
                    let edge = if idx < xfade {
                        (idx + 1) as f32 / xfade as f32
                    } else if idx >= len - xfade {
                        (len - idx) as f32 / xfade as f32
                    } else {
                        1.0
                    };

                    if !slot.params.muted {
                        if needs_sculpt {
                            let env = slot.fade_env * edge;
                            slot_l += slot.samples_l[idx] * env;
                            slot_r += slot.samples_r[idx] * env;
                        } else {
                            let gain = base_gain * slot.fade_env * edge;
                            let dl = slot.samples_l[idx] * pan_l * gain;
                            let dr = slot.samples_r[idx] * pan_r * gain;
                            if track_slot {
                                slot_l += dl;
                                slot_r += dr;
                            } else {
                                out_l += dl;
                                out_r += dr;
                            }
                        }
                    }

                    slot.pos_f = (idx + 1) as f64;
                    if slot.fading_out && slot.fade_env <= 0.0 {
                        slot.playing = false;
                        slot.pos_f = 0.0;
                        slot.fading_out = false;
                    } else if idx + 1 >= len {
                        if slot.params.one_shot {
                            slot.playing = false;
                            slot.pos_f = 0.0;
                            slot.fade_env = 0.0;
                            slot.fading_out = false;
                        } else {
                            slot.pos_f = 0.0;
                        }
                    }
                } else {
                    // Clamp cursor into trimmed window if handles moved while playing
                    let clamped_pos = slot.pos_f.clamp(start_idx as f64, (end_idx - 1) as f64);
                    slot.pos_f = clamped_pos;
                    let rel_pos = clamped_pos - start_idx as f64;
                    let wrap = !slot.params.one_shot;
                    let edge = window_edge_taper(clamped_pos, start_idx, end_idx, sr);

                    let (sl, sr_samp, step) = match slot.params.pitch_mode {
                        SamplePitchMode::TimeStretch if slot.params.pitch_semitones.abs() > 0.01 => {
                            let ratio = 2.0_f64.powf(slot.params.pitch_semitones as f64 / 12.0);
                            let (l, r) = slot.grain.process(
                                &slot.samples_l,
                                &slot.samples_r,
                                start_idx,
                                end_idx,
                                rel_pos,
                                dir,
                                ratio,
                                sr,
                                wrap,
                            );
                            (l, r, 1.0)
                        }
                        SamplePitchMode::TimeStretch => {
                            slot.grain.primed = false;
                            let (l, r) = sample_window_linear(
                                &slot.samples_l,
                                &slot.samples_r,
                                start_idx,
                                end_idx,
                                rel_pos,
                                wrap,
                            );
                            (l, r, 1.0)
                        }
                        SamplePitchMode::Varispeed => {
                            slot.grain.primed = false;
                            let rate = 2.0_f64.powf(slot.params.pitch_semitones as f64 / 12.0);
                            let (l, r) = sample_window_linear(
                                &slot.samples_l,
                                &slot.samples_r,
                                start_idx,
                                end_idx,
                                rel_pos,
                                wrap,
                            );
                            (l, r, rate)
                        }
                    };

                    if !slot.params.muted {
                        if needs_sculpt {
                            let env = slot.fade_env * edge;
                            slot_l += sl * env;
                            slot_r += sr_samp * env;
                        } else {
                            let gain = base_gain * slot.fade_env * edge;
                            let dl = sl * pan_l * gain;
                            let dr = sr_samp * pan_r * gain;
                            if track_slot {
                                slot_l += dl;
                                slot_r += dr;
                            } else {
                                out_l += dl;
                                out_r += dr;
                            }
                        }
                    }

                    if slot.fading_out && slot.fade_env <= 0.0 {
                        slot.playing = false;
                        slot.pos_f = if slot.params.reverse {
                            (end_idx - 1) as f64
                        } else {
                            start_idx as f64
                        };
                        slot.fading_out = false;
                        slot.grain.reset();
                    } else if let Some(next_pos) = advance_cursor(
                        clamped_pos,
                        start_idx,
                        end_idx,
                        step,
                        slot.params.reverse,
                        slot.params.one_shot,
                    ) {
                        slot.pos_f = next_pos;
                    } else {
                        slot.playing = false;
                        slot.pos_f = if slot.params.reverse {
                            (end_idx - 1) as f64
                        } else {
                            start_idx as f64
                        };
                        slot.fade_env = 0.0;
                        slot.fading_out = false;
                        slot.grain.reset();
                    }
                }
            }

            // Dedicated Pitch Play voice (playable independently of slot looping)
            if slot.pitch_voice.active {
                if slot.pitch_voice.releasing {
                    slot.pitch_voice.env = (slot.pitch_voice.env - release_step).max(0.0);
                } else {
                    slot.pitch_voice.env = (slot.pitch_voice.env + fade_step).min(1.0);
                }

                let pv_pos = slot
                    .pitch_voice
                    .pos_f
                    .clamp(start_idx as f64, (end_idx - 1) as f64);
                slot.pitch_voice.pos_f = pv_pos;
                let rel_pos = pv_pos - start_idx as f64;
                let wrap = !slot.params.one_shot;
                let edge = window_edge_taper(pv_pos, start_idx, end_idx, sr);
                let pitch_st = slot.pitch_voice.pitch_semitones;

                let (pl, pr, step) = match slot.params.pitch_mode {
                    SamplePitchMode::TimeStretch if pitch_st.abs() > 0.01 => {
                        let ratio = 2.0_f64.powf(pitch_st as f64 / 12.0);
                        let (l, r) = slot.pitch_voice.grain.process(
                            &slot.samples_l,
                            &slot.samples_r,
                            start_idx,
                            end_idx,
                            rel_pos,
                            dir,
                            ratio,
                            sr,
                            wrap,
                        );
                        (l, r, 1.0)
                    }
                    SamplePitchMode::TimeStretch => {
                        slot.pitch_voice.grain.primed = false;
                        let (l, r) = sample_window_linear(
                            &slot.samples_l,
                            &slot.samples_r,
                            start_idx,
                            end_idx,
                            rel_pos,
                            wrap,
                        );
                        (l, r, 1.0)
                    }
                    SamplePitchMode::Varispeed => {
                        slot.pitch_voice.grain.primed = false;
                        let rate = 2.0_f64.powf(pitch_st as f64 / 12.0);
                        let (l, r) = sample_window_linear(
                            &slot.samples_l,
                            &slot.samples_r,
                            start_idx,
                            end_idx,
                            rel_pos,
                            wrap,
                        );
                        (l, r, rate)
                    }
                };

                if !slot.params.muted {
                    if needs_sculpt {
                        let env = slot.pitch_voice.env * edge;
                        slot_l += pl * env;
                        slot_r += pr * env;
                    } else {
                        let gain = base_gain * slot.pitch_voice.env * edge;
                        let dl = pl * pan_l * gain;
                        let dr = pr * pan_r * gain;
                        if track_slot {
                            slot_l += dl;
                            slot_r += dr;
                        } else {
                            out_l += dl;
                            out_r += dr;
                        }
                    }
                }

                if slot.pitch_voice.releasing && slot.pitch_voice.env <= 0.0 {
                    slot.pitch_voice.active = false;
                    slot.pitch_voice.releasing = false;
                    slot.pitch_voice.grain.reset();
                } else if let Some(next_pos) = advance_cursor(
                    pv_pos,
                    start_idx,
                    end_idx,
                    step,
                    slot.params.reverse,
                    slot.params.one_shot,
                ) {
                    slot.pitch_voice.pos_f = next_pos;
                } else {
                    slot.pitch_voice.active = false;
                    slot.pitch_voice.env = 0.0;
                    slot.pitch_voice.releasing = false;
                    slot.pitch_voice.grain.reset();
                }
            }

            if track_slot && !slot.params.muted {
                let (dry_l, dry_r) = if needs_sculpt {
                    let mut sl = apply_slot_drive(slot_l, drive);
                    let mut sr_out = apply_slot_drive(slot_r, drive);
                    (sl, sr_out) = apply_slot_filter(
                        sl,
                        sr_out,
                        filter,
                        &mut slot.filter_l,
                        &mut slot.filter_r,
                        sr,
                    );
                    (sl * pan_l * base_gain, sr_out * pan_r * base_gain)
                } else {
                    (slot_l, slot_r)
                };
                out_l += dry_l;
                out_r += dry_r;
                if fx_send > 0.0 {
                    fx_l += dry_l * fx_send;
                    fx_r += dry_r * fx_send;
                }
            }
        }

        (out_l, out_r, fx_l, fx_r)
    }

    pub fn loaded_flags(&self) -> [bool; NUM_LOOP_SLOTS] {
        std::array::from_fn(|i| self.slots[i].is_loaded())
    }

    pub fn playing_flags(&self) -> [bool; NUM_LOOP_SLOTS] {
        std::array::from_fn(|i| self.slots[i].playing && !self.slots[i].fading_out)
    }

    pub fn queued_flags(&self) -> [bool; NUM_LOOP_SLOTS] {
        std::array::from_fn(|i| self.slots[i].queued_action.is_some())
    }

    pub fn phases(&self) -> [f32; NUM_LOOP_SLOTS] {
        std::array::from_fn(|i| {
            let s = &self.slots[i];
            if !s.playing || s.samples_l.is_empty() {
                0.0
            } else {
                (s.pos_f as f32 / s.samples_l.len() as f32).clamp(0.0, 0.999_999)
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::params::MusicalScale;

    #[test]
    fn empty_deck_fast_path_returns_exact_zero() {
        let mut deck = LoopDeck::new();
        for _ in 0..256 {
            assert_eq!(deck.process_frame(0.5, 48_000.0), (0.0, 0.0));
        }
        assert_eq!(deck.loaded_flags(), [false; NUM_LOOP_SLOTS]);
        assert_eq!(deck.playing_flags(), [false; NUM_LOOP_SLOTS]);
        assert_eq!(deck.queued_flags(), [false; NUM_LOOP_SLOTS]);
        assert_eq!(deck.phases(), [0.0; NUM_LOOP_SLOTS]);
    }

    #[test]
    fn builtin_presets_generate_finite_non_silent_stereo_audio_at_exact_bar_lengths() {
        let sr: f32 = 48_000.0;
        let bpm: f32 = 120.0; // 1 bar = 96,000 samples, 2 bars = 192,000 samples
        let bar_samples = ((60.0 / bpm) * 4.0 * sr).round() as usize;
        let scale = ScaleLockParams {
            enabled: true,
            root: 2,
            scale: MusicalScale::Minor,
        };
        let cases = [
            (0, BuiltinLoopPreset::WarmPad, bar_samples * 2, false, 0.6_f32),
            (1, BuiltinLoopPreset::DubChord, bar_samples, false, 0.45_f32),
            (2, BuiltinLoopPreset::VocalChop, bar_samples, false, 0.35_f32),
            (3, BuiltinLoopPreset::ClubRiser, bar_samples * 2, true, 0.2_f32),
        ];

        for (slot, preset, expected_len, expected_one_shot, expected_sc) in cases {
            let mut deck = LoopDeck::new();
            deck.load_builtin(slot, preset, sr, bpm, &scale);
            assert!(deck.loaded_flags()[slot], "{preset:?} must load");
            assert_eq!(deck.slot_len(slot), expected_len, "{preset:?} exact bar length");
            let params = deck.slot_params(slot).unwrap();
            assert_eq!(params.one_shot, expected_one_shot, "{preset:?} one_shot");
            assert!((params.sidechain - expected_sc).abs() < 1e-5, "{preset:?} sidechain");

            deck.trigger_slot(slot, false);
            assert!(deck.playing_flags()[slot]);

            let mut rms_sq = 0.0_f64;
            let mut stereo_diff = 0.0_f64;
            let mut peak = 0.0_f32;
            let frames = expected_len;
            for _ in 0..frames {
                let (l, r) = deck.process_frame(0.0, sr);
                assert!(l.is_finite() && r.is_finite(), "{preset:?} produced NaN/Inf");
                rms_sq += (l as f64) * (l as f64) + (r as f64) * (r as f64);
                stereo_diff += (l - r).abs() as f64;
                peak = peak.max(l.abs()).max(r.abs());
            }
            let rms = (rms_sq / (frames as f64 * 2.0)).sqrt();
            assert!(rms > 0.01, "{preset:?} too quiet, rms={rms}");
            assert!(peak <= 1.5, "{preset:?} unexpectedly hot, peak={peak}");
            assert!(stereo_diff > 1.0, "{preset:?} should have stereo spread, diff={stereo_diff}");
        }
    }

    #[test]
    fn quantized_trigger_waits_for_bar_wrap_and_stop_toggles() {
        let mut deck = LoopDeck::new();
        deck.load_slot(
            0,
            vec![0.5; 2_000],
            vec![0.5; 2_000],
            LoopSlotParams {
                quantized_launch: true,
                one_shot: false,
                sidechain: 0.0,
                level: 1.0,
                ..LoopSlotParams::default()
            },
        );

        // Transport playing: trigger arms queued Play, does NOT play yet
        deck.trigger_slot(0, true);
        assert!(!deck.playing_flags()[0]);
        assert!(deck.queued_flags()[0]);
        assert_eq!(deck.process_frame(0.0, 48_000.0), (0.0, 0.0));

        // Bar wrap starts playback immediately
        deck.on_bar_wrapped();
        assert!(deck.playing_flags()[0]);
        assert!(!deck.queued_flags()[0]);
        for _ in 0..250 {
            let (l, r) = deck.process_frame(0.0, 48_000.0);
            assert!(l.is_finite() && r.is_finite());
        }
        let (l, _) = deck.process_frame(0.0, 48_000.0);
        assert!(l > 0.4, "slot should output audio after bar wrap, got {l}");

        // Pressing again arms queued Stop; pressing a third time cancels queued Stop
        deck.trigger_slot(0, true);
        assert!(deck.playing_flags()[0]);
        assert!(deck.queued_flags()[0]);
        deck.trigger_slot(0, true);
        assert!(deck.playing_flags()[0]);
        assert!(!deck.queued_flags()[0]);

        // Re-arm Stop and wrap bar -> fades out cleanly
        deck.trigger_slot(0, true);
        deck.on_bar_wrapped();
        assert!(!deck.playing_flags()[0]);
        for _ in 0..400 {
            deck.process_frame(0.0, 48_000.0);
        }
        assert_eq!(deck.process_frame(0.0, 48_000.0), (0.0, 0.0));
    }

    #[test]
    fn immediate_trigger_and_sidechain_ducking_work() {
        let mut deck = LoopDeck::new();
        deck.load_slot(
            0,
            vec![0.8; 4_000],
            vec![0.8; 4_000],
            LoopSlotParams {
                quantized_launch: false,
                sidechain: 1.0,
                level: 1.0,
                ..LoopSlotParams::default()
            },
        );

        deck.trigger_slot(0, true);
        assert!(deck.playing_flags()[0]);
        for _ in 0..500 {
            deck.process_frame(0.0, 48_000.0);
        }
        let (dry_l, _) = deck.process_frame(0.0, 48_000.0);
        let (duck_l, _) = deck.process_frame(1.0, 48_000.0);
        assert!(dry_l > 0.7, "unducked signal should stay full, got {dry_l}");
        assert!(
            duck_l < dry_l * 0.2,
            "full sidechain should duck by ~88% (dry={dry_l}, duck={duck_l})"
        );
    }

    #[test]
    fn one_shot_stops_at_end_and_retriggers_on_bar_wrap() {
        let mut deck = LoopDeck::new();
        deck.load_slot(
            0,
            vec![0.5; 1_000],
            vec![0.5; 1_000],
            LoopSlotParams {
                quantized_launch: true,
                one_shot: true,
                sidechain: 0.0,
                level: 1.0,
                ..LoopSlotParams::default()
            },
        );
        deck.trigger_slot(0, false);
        assert!(deck.playing_flags()[0]);

        // Advance past half, arm quantized retrigger
        for _ in 0..500 {
            deck.process_frame(0.0, 48_000.0);
        }
        deck.trigger_slot(0, true);
        assert!(deck.queued_flags()[0]);
        deck.on_bar_wrapped();
        assert!(!deck.queued_flags()[0]);
        assert!(deck.playing_flags()[0]);
        assert!(deck.phases()[0] < 0.01);

        // Play to completion -> stops automatically
        for _ in 0..1_050 {
            deck.process_frame(0.0, 48_000.0);
        }
        assert!(!deck.playing_flags()[0]);
    }

    fn sine_buffer(sr: f32, freq: f32, len: usize) -> Vec<f32> {
        (0..len)
            .map(|i| (TAU * freq * (i as f32) / sr).sin() * 0.7)
            .collect()
    }

    fn count_upward_zero_crossings(samples: &[f32]) -> usize {
        samples
            .windows(2)
            .filter(|w| w[0] <= 0.0 && w[1] > 0.0)
            .count()
    }

    #[test]
    fn varispeed_pitch_doubles_and_halves_playback_rate_and_frequency() {
        let sr = 48_000.0_f32;
        let len = 48_000;
        let buf = sine_buffer(sr, 440.0, len);

        let render = |semitones: f32| -> (Vec<f32>, f32) {
            let mut deck = LoopDeck::new();
            deck.load_slot(
                0,
                buf.clone(),
                buf.clone(),
                LoopSlotParams {
                    quantized_launch: false,
                    sidechain: 0.0,
                    level: 1.0,
                    pitch_semitones: semitones,
                    pitch_mode: crate::params::SamplePitchMode::Varispeed,
                    ..LoopSlotParams::default()
                },
            );
            deck.trigger_slot(0, false);
            let mut out = Vec::with_capacity(4_800);
            for _ in 0..4_800 {
                let (l, r) = deck.process_frame(0.0, sr);
                assert!(l.is_finite() && r.is_finite());
                out.push(l);
            }
            (out, deck.phases()[0])
        };

        let (base, phase_base) = render(0.0);
        let (up, phase_up) = render(12.0);
        let (down, phase_down) = render(-12.0);

        assert!(
            (phase_up - phase_base * 2.0).abs() < 0.005,
            "+12 st should double phase rate (base={phase_base}, up={phase_up})"
        );
        assert!(
            (phase_down - phase_base * 0.5).abs() < 0.005,
            "-12 st should halve phase rate (base={phase_base}, down={phase_down})"
        );

        let zc_base = count_upward_zero_crossings(&base[400..]);
        let zc_up = count_upward_zero_crossings(&up[400..]);
        let zc_down = count_upward_zero_crossings(&down[400..]);
        assert!(
            (zc_up as f32 / zc_base as f32 - 2.0).abs() < 0.15,
            "+12 st should double frequency (base={zc_base}, up={zc_up})"
        );
        assert!(
            (zc_down as f32 / zc_base as f32 - 0.5).abs() < 0.15,
            "-12 st should halve frequency (base={zc_base}, down={zc_down})"
        );
    }

    #[test]
    fn time_stretch_preserves_loop_phase_rate_and_shifts_pitch() {
        let sr = 48_000.0_f32;
        let bar_len = 24_000;
        let buf = sine_buffer(sr, 440.0, bar_len);

        let mut deck_base = LoopDeck::new();
        deck_base.load_slot(
            0,
            buf.clone(),
            buf.clone(),
            LoopSlotParams {
                quantized_launch: false,
                sidechain: 0.0,
                level: 1.0,
                pitch_semitones: 0.0,
                pitch_mode: crate::params::SamplePitchMode::TimeStretch,
                ..LoopSlotParams::default()
            },
        );
        deck_base.trigger_slot(0, false);

        let mut deck_shift = LoopDeck::new();
        deck_shift.load_slot(
            0,
            buf.clone(),
            buf.clone(),
            LoopSlotParams {
                quantized_launch: false,
                sidechain: 0.0,
                level: 1.0,
                pitch_semitones: 7.0,
                pitch_mode: crate::params::SamplePitchMode::TimeStretch,
                ..LoopSlotParams::default()
            },
        );
        deck_shift.trigger_slot(0, false);

        let mut out_base = Vec::with_capacity(12_000);
        let mut out_shift = Vec::with_capacity(12_000);
        let mut rms_sq = 0.0_f64;
        for _ in 0..12_000 {
            let (bl, br) = deck_base.process_frame(0.0, sr);
            let (sl, sr_out) = deck_shift.process_frame(0.0, sr);
            assert!(sl.is_finite() && sr_out.is_finite());
            out_base.push(bl);
            out_shift.push(sl);
            rms_sq += (sl as f64) * (sl as f64) + (sr_out as f64) * (sr_out as f64);
            let _ = br;
        }
        let rms = (rms_sq / (12_000.0 * 2.0)).sqrt();
        assert!(rms > 0.1, "time-stretch output should be audible, rms={rms}");
        assert!(
            (deck_shift.phases()[0] - 0.5).abs() < 0.005,
            "time-stretch must preserve 1.0x loop phase rate, got {}",
            deck_shift.phases()[0]
        );
        let zc_base = count_upward_zero_crossings(&out_base[2_000..]);
        let zc_shift = count_upward_zero_crossings(&out_shift[2_000..]);
        assert!(
            zc_shift as f32 > zc_base as f32 * 1.25,
            "time-stretch +7 st should raise pitch (base={zc_base}, shift={zc_shift})"
        );
    }

    #[test]
    fn trim_window_restricts_playback_and_reverse_reads_backward() {
        let sr = 48_000.0_f32;
        let len = 4_000;
        let ramp: Vec<f32> = (0..len).map(|i| i as f32 / len as f32).collect();

        // Forward trimmed [0.25, 0.75]
        let mut fwd = LoopDeck::new();
        fwd.load_slot(
            0,
            ramp.clone(),
            ramp.clone(),
            LoopSlotParams {
                quantized_launch: false,
                sidechain: 0.0,
                level: 1.0,
                start_norm: 0.25,
                end_norm: 0.75,
                reverse: false,
                ..LoopSlotParams::default()
            },
        );
        fwd.trigger_slot(0, false);
        for i in 0..2_500 {
            let (l, r) = fwd.process_frame(0.0, sr);
            assert!(l.is_finite() && r.is_finite());
            let phase = fwd.phases()[0];
            assert!(
                (0.249..=0.751).contains(&phase),
                "forward phase {phase} escaped trim window at sample {i}"
            );
            if i == 300 {
                assert!(
                    (l - 0.325).abs() < 0.02,
                    "forward trimmed sample at +300 should be ~0.325, got {l}"
                );
            }
        }

        // Reverse trimmed [0.25, 0.75]
        let mut rev = LoopDeck::new();
        rev.load_slot(
            0,
            ramp.clone(),
            ramp.clone(),
            LoopSlotParams {
                quantized_launch: false,
                sidechain: 0.0,
                level: 1.0,
                start_norm: 0.25,
                end_norm: 0.75,
                reverse: true,
                ..LoopSlotParams::default()
            },
        );
        rev.trigger_slot(0, false);
        let mut early = 0.0_f32;
        let mut mid = 0.0_f32;
        for i in 0..2_500 {
            let (l, r) = rev.process_frame(0.0, sr);
            assert!(l.is_finite() && r.is_finite());
            let phase = rev.phases()[0];
            assert!(
                (0.249..=0.751).contains(&phase),
                "reverse phase {phase} escaped trim window at sample {i}"
            );
            if i == 300 {
                early = l;
            }
            if i == 1_200 {
                mid = l;
            }
        }
        assert!(
            early > mid + 0.15,
            "reverse ramp should descend over time (early={early}, mid={mid})"
        );
    }

    #[test]
    fn pitch_play_voice_plays_independent_of_loops_and_fades_out_on_release() {
        let sr = 48_000.0_f32;
        let sine = sine_buffer(sr, 440.0, 24_000);
        let mut deck = LoopDeck::new();
        deck.load_slot(
            0,
            sine.clone(),
            sine,
            LoopSlotParams {
                quantized_launch: false,
                sidechain: 0.0,
                level: 0.9,
                one_shot: false,
                ..LoopSlotParams::default()
            },
        );
        deck.load_slot(
            1,
            vec![0.25; 24_000],
            vec![0.25; 24_000],
            LoopSlotParams {
                quantized_launch: false,
                sidechain: 0.0,
                level: 1.0,
                one_shot: false,
                ..LoopSlotParams::default()
            },
        );
        deck.trigger_slot(1, false);
        for _ in 0..1_000 {
            deck.process_frame(0.0, sr);
        }
        let slot1_phase_before = deck.phases()[1];
        let (baseline_l, _) = deck.process_frame(0.0, sr);

        deck.trigger_pitch_note(0, 12.0);
        assert!(!deck.playing_flags()[0], "Pitch Play must not toggle slot 0 loop playback");
        assert!(deck.playing_flags()[1], "Pitch Play must not interrupt slot 1");

        let mut note_samples = Vec::with_capacity(4_800);
        for _ in 0..4_800 {
            let (l, r) = deck.process_frame(0.0, sr);
            assert!(l.is_finite() && r.is_finite());
            note_samples.push(l - baseline_l);
        }
        assert!(
            deck.phases()[1] > slot1_phase_before,
            "slot 1 loop phase must keep advancing uninterrupted"
        );
        let note_energy: f32 = note_samples.iter().map(|s| s.abs()).sum();
        assert!(note_energy > 200.0, "Pitch Play note must be audible, energy={note_energy}");
        let zc = count_upward_zero_crossings(&note_samples[400..]);
        assert!(
            zc > 65,
            "Pitch Play +12 st on 440 Hz should produce ~880 Hz (zc={zc})"
        );

        // Release triggers 15ms fade to silence
        deck.release_pitch_note(0);
        for _ in 0..900 {
            deck.process_frame(0.0, sr);
        }
        let (after_l, _) = deck.process_frame(0.0, sr);
        assert!(
            (after_l - baseline_l).abs() < 1e-4,
            "Pitch Play voice must fade cleanly to silence after release (baseline={baseline_l}, after={after_l})"
        );
    }

    #[test]
    fn slot_waveform_peaks_normalizes_and_clamps_bins() {
        let mut deck = LoopDeck::new();
        assert!(deck.slot_waveform_peaks(0, 64).is_empty());
        assert!(deck.slot_waveform_peaks(99, 64).is_empty());

        let mut buf = vec![0.0_f32; 1_000];
        buf[100] = 0.25;
        buf[500] = -0.5;
        deck.load_slot(0, buf.clone(), vec![0.0; 1_000], LoopSlotParams::default());

        assert_eq!(deck.slot_waveform_peaks(0, 2).len(), 8);
        assert_eq!(deck.slot_waveform_peaks(0, 1024).len(), 256);
        let peaks = deck.slot_waveform_peaks(0, 16);
        assert_eq!(peaks.len(), 16);
        assert!(peaks.iter().all(|&p| p.is_finite() && (0.0..=1.0).contains(&p)));
        let max_peak = peaks.iter().copied().fold(0.0_f32, f32::max);
        assert!((max_peak - 1.0).abs() < 1e-5, "peaks must normalize max to 1.0, got {max_peak}");

        // Silent buffer stays all zeros
        deck.load_slot(1, vec![0.0; 512], vec![0.0; 512], LoopSlotParams::default());
        assert!(deck.slot_waveform_peaks(1, 16).iter().all(|&p| p == 0.0));
    }

    #[test]
    fn loop_slot_level_clamps_up_to_300_percent_and_scales_output() {
        let clamped = LoopSlotParams {
            level: 5.0,
            drive: 2.0,
            filter: -2.0,
            fx_send: 2.0,
            ..LoopSlotParams::default()
        }
        .clamped();
        assert_eq!(clamped.level, 3.0);
        assert_eq!(clamped.drive, 1.0);
        assert_eq!(clamped.filter, -1.0);
        assert_eq!(clamped.fx_send, 1.0);

        let clamped_low = LoopSlotParams {
            level: -1.0,
            drive: -1.0,
            filter: 2.0,
            fx_send: -1.0,
            ..LoopSlotParams::default()
        }
        .clamped();
        assert_eq!(clamped_low.level, 0.0);
        assert_eq!(clamped_low.drive, 0.0);
        assert_eq!(clamped_low.filter, 1.0);
        assert_eq!(clamped_low.fx_send, 0.0);

        let sr = 48_000.0_f32;
        let render_peak = |level: f32| -> f32 {
            let mut deck = LoopDeck::new();
            deck.load_slot(
                0,
                vec![0.4; 4_000],
                vec![0.4; 4_000],
                LoopSlotParams {
                    level,
                    sidechain: 0.0,
                    quantized_launch: false,
                    ..LoopSlotParams::default()
                },
            );
            deck.trigger_slot(0, false);
            for _ in 0..500 {
                deck.process_frame(0.0, sr);
            }
            deck.process_frame(0.0, sr).0
        };

        let p1 = render_peak(1.0);
        let p3 = render_peak(3.0);
        assert!(
            (p3 / p1 - 3.0).abs() < 0.02,
            "level 3.0 should output ~3x level 1.0 (p1={p1}, p3={p3})"
        );
    }

    #[test]
    fn loop_slot_drive_boosts_quiet_signal_and_soft_limits_loud_signal() {
        let sr = 48_000.0_f32;
        let render_rms_and_peak = |amp: f32, drive: f32| -> (f32, f32) {
            let buf = (0..4_000)
                .map(|i| (TAU * 300.0 * i as f32 / sr).sin() * amp)
                .collect::<Vec<_>>();
            let mut deck = LoopDeck::new();
            deck.load_slot(
                0,
                buf.clone(),
                buf,
                LoopSlotParams {
                    level: 1.0,
                    drive,
                    sidechain: 0.0,
                    quantized_launch: false,
                    ..LoopSlotParams::default()
                },
            );
            deck.trigger_slot(0, false);
            let mut sum_sq = 0.0_f64;
            let mut peak = 0.0_f32;
            let count = 2_000;
            for i in 0..3_000 {
                let (l, r) = deck.process_frame(0.0, sr);
                assert!(l.is_finite() && r.is_finite());
                if i >= 1_000 {
                    sum_sq += (l as f64) * (l as f64);
                    peak = peak.max(l.abs()).max(r.abs());
                }
            }
            ((sum_sq / count as f64).sqrt() as f32, peak)
        };

        let (quiet_dry_rms, _) = render_rms_and_peak(0.05, 0.0);
        let (quiet_wet_rms, _) = render_rms_and_peak(0.05, 1.0);
        let boost_ratio = quiet_wet_rms / quiet_dry_rms;
        assert!(
            boost_ratio > 3.2 && boost_ratio < 4.5,
            "full drive should boost quiet signal by ~+12 dB (ratio={boost_ratio})"
        );

        let (_, loud_wet_peak) = render_rms_and_peak(0.95, 1.0);
        assert!(
            loud_wet_peak <= 1.0,
            "full drive must soft-limit loud signal without harsh digital clip (peak={loud_wet_peak})"
        );
    }

    #[test]
    fn loop_slot_drive_works_with_level_fader_and_pitch_play_voice() {
        let sr = 48_000.0_f32;
        let buf = sine_buffer(sr, 440.0, 24_000);
        let render_pitch_rms = |drive: f32, level: f32| -> f32 {
            let mut deck = LoopDeck::new();
            deck.load_slot(
                0,
                buf.clone(),
                buf.clone(),
                LoopSlotParams {
                    level,
                    drive,
                    sidechain: 0.0,
                    quantized_launch: false,
                    ..LoopSlotParams::default()
                },
            );
            deck.trigger_pitch_note(0, 0.0);
            let mut sum_sq = 0.0_f64;
            for i in 0..3_000 {
                let (l, _) = deck.process_frame(0.0, sr);
                if i >= 1_000 {
                    sum_sq += (l as f64) * (l as f64);
                }
            }
            (sum_sq / 2_000.0).sqrt() as f32
        };

        let dry = render_pitch_rms(0.0, 1.0);
        let driven_1x = render_pitch_rms(1.0, 1.0);
        let driven_2x = render_pitch_rms(1.0, 2.0);
        assert!(
            driven_1x > dry * 1.2,
            "drive must process Pitch Play voice (dry={dry}, driven={driven_1x})"
        );
        assert!(
            (driven_2x / driven_1x - 2.0).abs() < 0.05,
            "level fader must still scale cleanly above 1.0 when drive is active (1x={driven_1x}, 2x={driven_2x})"
        );
    }

    #[test]
    fn loop_slot_bipolar_filter_attenuates_highs_in_lpf_and_lows_in_hpf_and_bypasses_deadzone() {
        let sr = 48_000.0_f32;
        let measure_rms = |freq: f32, filter: f32| -> f32 {
            let buf = sine_buffer(sr, freq, 24_000);
            let mut deck = LoopDeck::new();
            deck.load_slot(
                0,
                buf.clone(),
                buf,
                LoopSlotParams {
                    level: 1.0,
                    filter,
                    sidechain: 0.0,
                    quantized_launch: false,
                    ..LoopSlotParams::default()
                },
            );
            deck.trigger_slot(0, false);
            let mut sum_sq = 0.0_f64;
            let mut n = 0;
            for i in 0..8_000 {
                let (l, r) = deck.process_frame(0.0, sr);
                assert!(l.is_finite() && r.is_finite());
                if i >= 4_000 {
                    sum_sq += (l as f64) * (l as f64);
                    n += 1;
                }
            }
            (sum_sq / n as f64).sqrt() as f32
        };

        // LPF (-1.0) attenuates 4 kHz strongly while preserving 100 Hz
        let high_dry = measure_rms(4_000.0, 0.0);
        let high_lpf = measure_rms(4_000.0, -1.0);
        let low_dry = measure_rms(100.0, 0.0);
        let low_lpf = measure_rms(100.0, -1.0);
        assert!(
            high_lpf < high_dry * 0.05,
            "LPF should strongly attenuate 4 kHz (dry={high_dry}, lpf={high_lpf})"
        );
        assert!(
            low_lpf > low_dry * 0.7,
            "LPF should pass 100 Hz cleanly (dry={low_dry}, lpf={low_lpf})"
        );

        // HPF (+1.0) attenuates 100 Hz strongly while preserving 6 kHz
        let low_hpf = measure_rms(100.0, 1.0);
        let vhigh_dry = measure_rms(6_000.0, 0.0);
        let vhigh_hpf = measure_rms(6_000.0, 1.0);
        assert!(
            low_hpf < low_dry * 0.05,
            "HPF should strongly attenuate 100 Hz (dry={low_dry}, hpf={low_hpf})"
        );
        assert!(
            vhigh_hpf > vhigh_dry * 0.7,
            "HPF should pass 6 kHz cleanly (dry={vhigh_dry}, hpf={vhigh_hpf})"
        );

        // Deadzone |filter| <= 0.01 must be bit-identical to filter == 0.0
        let buf = sine_buffer(sr, 440.0, 4_000);
        let render_vec = |filter: f32| -> Vec<(f32, f32)> {
            let mut deck = LoopDeck::new();
            deck.load_slot(
                0,
                buf.clone(),
                buf.clone(),
                LoopSlotParams {
                    level: 1.0,
                    filter,
                    sidechain: 0.0,
                    quantized_launch: false,
                    ..LoopSlotParams::default()
                },
            );
            deck.trigger_slot(0, false);
            (0..512).map(|_| deck.process_frame(0.0, sr)).collect()
        };
        let zero = render_vec(0.0);
        for f in [-0.01_f32, 0.01_f32] {
            let dz = render_vec(f);
            for (i, (a, b)) in zero.iter().zip(dz.iter()).enumerate() {
                assert_eq!(
                    (a.0.to_bits(), a.1.to_bits()),
                    (b.0.to_bits(), b.1.to_bits()),
                    "deadzone filter={f} diverged at frame {i}"
                );
            }
        }
    }

    #[test]
    fn loop_slot_process_frame_with_sends_matches_dry_and_emits_zero_when_fx_send_zero() {
        let sr = 48_000.0_f32;
        let buf = sine_buffer(sr, 440.0, 4_000);
        let mut deck_neutral = LoopDeck::new();
        let mut deck_send = LoopDeck::new();
        deck_neutral.load_slot(
            0,
            buf.clone(),
            buf.clone(),
            LoopSlotParams {
                level: 1.0,
                drive: 0.0,
                filter: 0.0,
                fx_send: 0.0,
                sidechain: 0.0,
                quantized_launch: false,
                ..LoopSlotParams::default()
            },
        );
        deck_send.load_slot(
            0,
            buf.clone(),
            buf,
            LoopSlotParams {
                level: 1.0,
                drive: 0.0,
                filter: 0.0,
                fx_send: 0.5,
                sidechain: 0.0,
                quantized_launch: false,
                ..LoopSlotParams::default()
            },
        );
        deck_neutral.trigger_slot(0, false);
        deck_send.trigger_slot(0, false);

        for i in 0..1_000 {
            let (dl, dr, fl, fr) = deck_neutral.process_frame_with_sends(0.0, sr);
            assert_eq!((fl, fr), (0.0, 0.0), "fx_send=0 must emit exact zero send");
            let (sdl, sdr, sfl, sfr) = deck_send.process_frame_with_sends(0.0, sr);
            assert_eq!(
                (dl.to_bits(), dr.to_bits()),
                (sdl.to_bits(), sdr.to_bits()),
                "fx_send must not alter dry output at frame {i}"
            );
            assert!(
                (sfl - dl * 0.5).abs() < 1e-6 && (sfr - dr * 0.5).abs() < 1e-6,
                "fx_send=0.5 must scale dry stereo signal by 0.5 at frame {i}"
            );
        }
    }

    #[test]
    fn loop_slot_filter_state_resets_on_trigger_clear_and_load() {
        let sr = 48_000.0_f32;
        let buf = vec![0.8_f32; 2_000];
        let mut deck_a = LoopDeck::new();
        deck_a.load_slot(
            0,
            buf.clone(),
            buf.clone(),
            LoopSlotParams {
                level: 1.0,
                filter: -0.9,
                sidechain: 0.0,
                quantized_launch: false,
                ..LoopSlotParams::default()
            },
        );
        deck_a.trigger_slot(0, false);
        for _ in 0..500 {
            deck_a.process_frame(0.0, sr);
        }
        // Re-triggering (stop + start_now) must match a brand-new deck bit-for-bit
        deck_a.stop_slot(0, true, false);
        deck_a.trigger_slot(0, false);

        let mut deck_b = LoopDeck::new();
        deck_b.load_slot(
            0,
            buf.clone(),
            buf.clone(),
            LoopSlotParams {
                level: 1.0,
                filter: -0.9,
                sidechain: 0.0,
                quantized_launch: false,
                ..LoopSlotParams::default()
            },
        );
        deck_b.trigger_slot(0, false);
        for i in 0..64 {
            let a = deck_a.process_frame(0.0, sr);
            let b = deck_b.process_frame(0.0, sr);
            assert_eq!(
                (a.0.to_bits(), a.1.to_bits()),
                (b.0.to_bits(), b.1.to_bits()),
                "filter state leaked across retrigger at sample {i}"
            );
        }

        // clear_slot followed by load_slot also resets filter state cleanly
        deck_a.clear_slot(0);
        deck_a.load_slot(
            0,
            buf.clone(),
            buf,
            LoopSlotParams {
                level: 1.0,
                filter: -0.9,
                sidechain: 0.0,
                quantized_launch: false,
                ..LoopSlotParams::default()
            },
        );
        deck_a.trigger_slot(0, false);
        let mut deck_c = LoopDeck::new();
        deck_c.load_slot(
            0,
            vec![0.8_f32; 2_000],
            vec![0.8_f32; 2_000],
            LoopSlotParams {
                level: 1.0,
                filter: -0.9,
                sidechain: 0.0,
                quantized_launch: false,
                ..LoopSlotParams::default()
            },
        );
        deck_c.trigger_slot(0, false);
        for i in 0..64 {
            let a = deck_a.process_frame(0.0, sr);
            let c = deck_c.process_frame(0.0, sr);
            assert_eq!(
                (a.0.to_bits(), a.1.to_bits()),
                (c.0.to_bits(), c.1.to_bits()),
                "filter state leaked across clear/load at sample {i}"
            );
        }
    }
}
