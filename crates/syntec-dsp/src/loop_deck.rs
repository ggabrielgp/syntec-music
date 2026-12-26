use std::f32::consts::{PI, SQRT_2, TAU};
use std::sync::Arc;

use crate::params::{BuiltinLoopPreset, LoopSlotParams, ScaleLockParams, NUM_LOOP_SLOTS};
use crate::scale_lock::chord_notes_for_scale;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum QueuedAction {
    Play,
    Stop,
}

#[derive(Debug, Clone)]
struct LoopSlot {
    samples_l: Arc<[f32]>,
    samples_r: Arc<[f32]>,
    params: LoopSlotParams,
    playing: bool,
    pos: usize,
    queued_action: Option<QueuedAction>,
    fade_env: f32,
    fading_out: bool,
}

impl Default for LoopSlot {
    fn default() -> Self {
        Self {
            samples_l: Arc::from([]),
            samples_r: Arc::from([]),
            params: LoopSlotParams::default(),
            playing: false,
            pos: 0,
            queued_action: None,
            fade_env: 0.0,
            fading_out: false,
        }
    }
}

impl LoopSlot {
    fn is_loaded(&self) -> bool {
        !self.samples_l.is_empty()
    }

    fn start_now(&mut self) {
        self.playing = true;
        self.fading_out = false;
        self.pos = 0;
        self.fade_env = 0.0;
        self.queued_action = None;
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
        target.pos = 0;
        target.queued_action = None;
        target.fade_env = 0.0;
        target.fading_out = false;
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
        if !self.slots.iter().any(|s| s.playing && s.is_loaded()) {
            return (0.0, 0.0);
        }

        let sr = sample_rate.max(8_000.0);
        let fade_step = 1.0 / (sr * 0.004).max(1.0);
        let sc = sc_env.clamp(0.0, 1.0);
        let mut out_l = 0.0_f32;
        let mut out_r = 0.0_f32;

        for slot in &mut self.slots {
            if !slot.playing {
                continue;
            }
            let len = slot.samples_l.len();
            if len == 0 {
                slot.playing = false;
                slot.pos = 0;
                slot.fading_out = false;
                slot.fade_env = 0.0;
                continue;
            }

            if slot.fading_out {
                slot.fade_env = (slot.fade_env - fade_step).max(0.0);
            } else {
                slot.fade_env = (slot.fade_env + fade_step).min(1.0);
            }

            let xfade = ((sr * 0.004).round() as usize).min(len / 4).max(1);
            let edge = if slot.pos < xfade {
                (slot.pos + 1) as f32 / xfade as f32
            } else if slot.pos >= len - xfade {
                (len - slot.pos) as f32 / xfade as f32
            } else {
                1.0
            };

            if !slot.params.muted {
                let duck = (1.0 - sc * slot.params.sidechain.clamp(0.0, 1.0) * 0.88).clamp(0.0, 1.0);
                let gain = slot.params.level.clamp(0.0, 1.5) * duck * slot.fade_env * edge;
                let angle = (slot.params.pan.clamp(-1.0, 1.0) + 1.0) * 0.25 * PI;
                let pan_l = angle.cos() * SQRT_2;
                let pan_r = angle.sin() * SQRT_2;
                out_l += slot.samples_l[slot.pos] * pan_l * gain;
                out_r += slot.samples_r[slot.pos] * pan_r * gain;
            }

            slot.pos += 1;
            if slot.fading_out && slot.fade_env <= 0.0 {
                slot.playing = false;
                slot.pos = 0;
                slot.fading_out = false;
            } else if slot.pos >= len {
                if slot.params.one_shot {
                    slot.playing = false;
                    slot.pos = 0;
                    slot.fade_env = 0.0;
                    slot.fading_out = false;
                } else {
                    slot.pos = 0;
                }
            }
        }

        (out_l, out_r)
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
                (s.pos as f32 / s.samples_l.len() as f32).clamp(0.0, 0.999_999)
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
}
