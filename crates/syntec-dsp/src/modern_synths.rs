use std::f32::consts::{FRAC_PI_2, PI, TAU};

use crate::params::{ChordSynthParams, ChordType, LeadEngine, LeadSynthParams};

#[inline]
fn midi_to_hz(note: u8) -> f32 {
    440.0 * 2.0_f32.powf((note as f32 - 69.0) / 12.0)
}

#[inline]
fn cents_to_ratio(cents: f32) -> f32 {
    2.0_f32.powf(cents / 1200.0)
}

#[inline]
fn poly_blep(t: f32, dt: f32) -> f32 {
    if dt <= 0.0 {
        return 0.0;
    }
    if t < dt {
        let x = t / dt;
        x + x - x * x - 1.0
    } else if t > 1.0 - dt {
        let x = (t - 1.0) / dt;
        x * x + x + x + 1.0
    } else {
        0.0
    }
}

#[inline]
fn blep_saw(phase: f32, dt: f32) -> f32 {
    (2.0 * phase - 1.0) - poly_blep(phase, dt)
}

#[inline]
fn blep_pulse(phase: f32, dt: f32, pw: f32) -> f32 {
    let mut v = if phase < pw { 1.0 } else { -1.0 };
    v += poly_blep(phase, dt);
    let shifted = (phase + 1.0 - pw).fract();
    v -= poly_blep(shifted, dt);
    v
}

#[inline]
fn soft_drive(x: f32, drive: f32) -> f32 {
    let d = drive.clamp(0.0, 1.0);
    if d < 1e-4 {
        return x;
    }
    let gain = 1.0 + d * 4.5;
    (x * gain).tanh() / (1.0 + d * 0.55)
}

/// Unconditionally stable stereo Cytomic TPT state-variable low-pass filter (zero allocations).
#[derive(Debug, Clone, Copy, Default)]
struct SvfStereo {
    ic1_l: f32,
    ic2_l: f32,
    ic1_r: f32,
    ic2_r: f32,
}

impl SvfStereo {
    fn reset(&mut self) {
        self.ic1_l = 0.0;
        self.ic2_l = 0.0;
        self.ic1_r = 0.0;
        self.ic2_r = 0.0;
    }

    #[inline]
    fn process_lp(&mut self, in_l: f32, in_r: f32, cutoff_hz: f32, res: f32, sr: f32) -> (f32, f32) {
        let fc = cutoff_hz.clamp(35.0, (sr * 0.42).max(100.0));
        let g = (PI * fc / sr.max(8_000.0)).tan();
        let k = (2.0 - 1.85 * res.clamp(0.0, 1.0)).clamp(0.15, 2.0);
        let a1 = 1.0 / (1.0 + g * (g + k));
        let a2 = g * a1;
        let a3 = g * a2;

        // Left channel
        let v3_l = in_l - self.ic2_l;
        let v1_l = a1 * self.ic1_l + a2 * v3_l;
        let v2_l = self.ic2_l + a2 * self.ic1_l + a3 * v3_l;
        self.ic1_l = 2.0 * v1_l - self.ic1_l;
        self.ic2_l = 2.0 * v2_l - self.ic2_l;

        // Right channel
        let v3_r = in_r - self.ic2_r;
        let v1_r = a1 * self.ic1_r + a2 * v3_r;
        let v2_r = self.ic2_r + a2 * self.ic1_r + a3 * v3_r;
        self.ic1_r = 2.0 * v1_r - self.ic1_r;
        self.ic2_r = 2.0 * v2_r - self.ic2_r;

        if self.ic1_l.abs() < 1e-20 {
            self.ic1_l = 0.0;
        }
        if self.ic2_l.abs() < 1e-20 {
            self.ic2_l = 0.0;
        }
        if self.ic1_r.abs() < 1e-20 {
            self.ic1_r = 0.0;
        }
        if self.ic2_r.abs() < 1e-20 {
            self.ic2_r = 0.0;
        }

        (v2_l, v2_r)
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct ChordVoice {
    phase_a: f32,
    phase_b: f32,
    freq_a: f32,
    freq_b: f32,
    pan_l: f32,
    pan_r: f32,
}

/// Zero-allocation 4-voice polyphonic Chord/Stab synthesizer (SYNTEC T-8+ Synth A).
#[derive(Debug, Clone)]
pub struct ChordSynth {
    voices: [ChordVoice; 4],
    amp_env: f32,
    flt_env: f32,
    attack_env: f32,
    velocity: f32,
    accent: bool,
    active: bool,
    filter: SvfStereo,
}

impl Default for ChordSynth {
    fn default() -> Self {
        Self::new()
    }
}

impl ChordSynth {
    pub fn new() -> Self {
        Self {
            voices: [ChordVoice::default(); 4],
            amp_env: 0.0,
            flt_env: 0.0,
            attack_env: 0.0,
            velocity: 0.0,
            accent: false,
            active: false,
            filter: SvfStereo::default(),
        }
    }

    pub fn reset(&mut self) {
        self.amp_env = 0.0;
        self.flt_env = 0.0;
        self.attack_env = 0.0;
        self.active = false;
        self.filter.reset();
    }

    #[inline]
    fn chord_intervals(chord_type: ChordType, shape: f32) -> [i8; 4] {
        let mut intervals = match chord_type {
            ChordType::Minor => [0, 3, 7, 12],
            ChordType::Major => [0, 4, 7, 12],
            ChordType::Minor7 => [0, 3, 7, 10],
            ChordType::Sus4 => [0, 5, 7, 12],
            ChordType::DubTechno => [0, 3, 7, 10],
            ChordType::House9th => [0, 3, 7, 14],
        };
        if chord_type == ChordType::DubTechno {
            // Classic dub techno warm stab voicing with subtle 5th inversion controlled by `shape`.
            if shape > 0.35 {
                intervals[2] -= 12;
            }
            if shape > 0.75 {
                intervals[0] += 12;
            }
        } else {
            if shape > 0.65 {
                intervals[0] += 12;
            }
            if shape > 0.85 {
                intervals[1] += 12;
            }
        }
        intervals
    }

    pub fn trigger(&mut self, note: u8, velocity: f32, accent: bool, params: &ChordSynthParams) {
        let shape = params.shape.clamp(0.0, 1.0);
        let intervals = Self::chord_intervals(params.chord_type, shape);
        let base_pans = [-0.72_f32, -0.24, 0.24, 0.72];
        let spread = 0.30 + 0.70 * shape;
        let detune_cents = 2.5 + shape * 18.0;
        let phase_seeds = [0.0_f32, 0.23, 0.51, 0.77];

        for (i, v) in self.voices.iter_mut().enumerate() {
            let midi = (note as i16 + intervals[i] as i16).clamp(24, 108) as u8;
            let hz = midi_to_hz(midi);
            let voice_detune = detune_cents * (0.75 + 0.15 * i as f32);
            v.freq_a = hz * cents_to_ratio(-voice_detune * 0.5);
            v.freq_b = hz * cents_to_ratio(voice_detune * 0.5);
            if !self.active {
                v.phase_a = phase_seeds[i];
                v.phase_b = (phase_seeds[i] + 0.37).fract();
            }
            let pan = (base_pans[i] * spread).clamp(-0.95, 0.95);
            let angle = (pan + 1.0) * 0.5 * FRAC_PI_2;
            v.pan_l = angle.cos();
            v.pan_r = angle.sin();
        }

        self.velocity = velocity.clamp(0.05, 1.0) * if accent { 1.18 } else { 1.0 };
        self.accent = accent;
        self.amp_env = 1.0;
        self.flt_env = 1.0;
        self.attack_env = 0.0;
        self.active = true;
    }

    /// Returns `(dry_l, dry_r, dly_l, dly_r, rev_l, rev_r)`.
    pub fn process_frame(
        &mut self,
        params: &ChordSynthParams,
        sc_env: f32,
        sample_rate: f32,
    ) -> (f32, f32, f32, f32, f32, f32) {
        if params.muted || (!self.active && self.amp_env < 1e-5) {
            self.active = false;
            return (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        }

        let sr = sample_rate.max(8_000.0);
        let shape = params.shape.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);
        let pw = 0.40 + 0.18 * shape;

        // Smooth ~2.5 ms attack ramp to prevent clicks on trigger
        let atk_step = 1.0 / (0.0025 * sr).max(1.0);
        self.attack_env = (self.attack_env + atk_step).min(1.0);

        // Exponential amp & filter envelopes
        let amp_decay_s = 0.06 + decay * decay * 1.55;
        let flt_decay_s = 0.03 + decay * 0.40;
        let amp_coeff = (-1.0 / (amp_decay_s * sr)).exp();
        let flt_coeff = (-1.0 / (flt_decay_s * sr)).exp();

        let mut sum_l = 0.0_f32;
        let mut sum_r = 0.0_f32;
        for v in &mut self.voices {
            let dt_a = (v.freq_a / sr).clamp(1e-5, 0.45);
            let dt_b = (v.freq_b / sr).clamp(1e-5, 0.45);
            let osc_a = blep_saw(v.phase_a, dt_a);
            let osc_b = blep_pulse(v.phase_b, dt_b, pw);
            v.phase_a = (v.phase_a + dt_a).fract();
            v.phase_b = (v.phase_b + dt_b).fract();

            let sample = osc_a * 0.65 + osc_b * 0.35;
            sum_l += sample * v.pan_l;
            sum_r += sample * v.pan_r;
        }
        sum_l *= 0.28;
        sum_r *= 0.28;

        // Warm resonant stereo low-pass filter
        let dub_warmth = if params.chord_type == ChordType::DubTechno {
            0.74
        } else {
            1.0
        };
        let base_hz = 110.0 * 92.0_f32.powf(params.cutoff.clamp(0.0, 1.0)) * dub_warmth;
        let env_hz = self.flt_env * (if self.accent { 5_800.0 } else { 3_800.0 }) * dub_warmth;
        let cutoff_hz = (base_hz + env_hz).clamp(55.0, sr * 0.42);
        let (flt_l, flt_r) =
            self.filter
                .process_lp(sum_l, sum_r, cutoff_hz, params.resonance.clamp(0.0, 1.0), sr);

        let env = self.amp_env * self.attack_env * self.velocity;
        let duck = (1.0 - sc_env.clamp(0.0, 1.0) * params.sidechain.clamp(0.0, 1.0) * 0.90)
            .clamp(0.05, 1.0);
        let gain = params.level.clamp(0.0, 1.5) * env * duck;

        let dry_l = (flt_l * 1.25).tanh() * gain;
        let dry_r = (flt_r * 1.25).tanh() * gain;

        self.amp_env *= amp_coeff;
        self.flt_env *= flt_coeff;
        if self.attack_env >= 1.0 && self.amp_env < 1e-5 {
            self.amp_env = 0.0;
            self.flt_env = 0.0;
            self.active = false;
        }

        let dly = params.delay_send.clamp(0.0, 1.0);
        let rev = params.reverb_send.clamp(0.0, 1.0);
        (dry_l, dry_r, dry_l * dly, dry_r * dly, dry_l * rev, dry_r * rev)
    }
}

/// Zero-allocation modern Lead/Pad synthesizer with 3 engines (SYNTEC T-8+ Synth B).
#[derive(Debug, Clone)]
pub struct LeadSynth {
    freq: f32,
    // FM Pluck phases
    fm_car_l: f32,
    fm_car_r: f32,
    fm_mod_2: f32,
    fm_mod_3: f32,
    // Supersaw 5-oscillator phases
    saw_phases: [f32; 5],
    // DronePad oscillators + LFO
    pad_a: f32,
    pad_b: f32,
    pad_sub: f32,
    lfo_phase: f32,
    // Envelopes & state
    amp_env: f32,
    mod_env: f32,
    attack_env: f32,
    velocity: f32,
    accent: bool,
    active: bool,
    filter: SvfStereo,
}

impl Default for LeadSynth {
    fn default() -> Self {
        Self::new()
    }
}

impl LeadSynth {
    pub fn new() -> Self {
        Self {
            freq: 261.63,
            fm_car_l: 0.0,
            fm_car_r: 0.0,
            fm_mod_2: 0.0,
            fm_mod_3: 0.0,
            saw_phases: [0.0, 0.19, 0.41, 0.63, 0.87],
            pad_a: 0.0,
            pad_b: 0.33,
            pad_sub: 0.0,
            lfo_phase: 0.0,
            amp_env: 0.0,
            mod_env: 0.0,
            attack_env: 0.0,
            velocity: 0.0,
            accent: false,
            active: false,
            filter: SvfStereo::default(),
        }
    }

    pub fn reset(&mut self) {
        self.amp_env = 0.0;
        self.mod_env = 0.0;
        self.attack_env = 0.0;
        self.active = false;
        self.filter.reset();
    }

    pub fn trigger(&mut self, note: u8, velocity: f32, accent: bool, params: &LeadSynthParams) {
        self.freq = midi_to_hz(note.clamp(24, 108));
        self.velocity = velocity.clamp(0.05, 1.0) * if accent { 1.16 } else { 1.0 };
        self.accent = accent;
        self.amp_env = 1.0;
        self.mod_env = 1.0;
        self.attack_env = 0.0;
        if params.engine == LeadEngine::FmPluck {
            self.fm_car_l = 0.0;
            self.fm_car_r = 0.08;
            self.fm_mod_2 = 0.0;
            self.fm_mod_3 = 0.0;
        }
        self.active = true;
    }

    /// Returns `(dry_l, dry_r, dly_l, dly_r, rev_l, rev_r)`.
    pub fn process_frame(
        &mut self,
        params: &LeadSynthParams,
        sc_env: f32,
        sample_rate: f32,
    ) -> (f32, f32, f32, f32, f32, f32) {
        if params.muted || (!self.active && self.amp_env < 1e-5) {
            self.active = false;
            return (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        }

        let sr = sample_rate.max(8_000.0);
        let timbre = params.timbre.clamp(0.0, 1.0);
        let cutoff = params.cutoff.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);
        let drive = params.drive.clamp(0.0, 1.0);

        let (raw_l, raw_r, atk_s, amp_decay_s, mod_decay_s, flt_cutoff_hz, flt_res) =
            match params.engine {
                LeadEngine::FmPluck => {
                    let dt_l = (self.freq * 0.9985 / sr).clamp(1e-5, 0.45);
                    let dt_r = (self.freq * 1.0015 / sr).clamp(1e-5, 0.45);
                    let dt_m2 = (self.freq * 2.0 / sr).clamp(1e-5, 0.45);
                    let dt_m3 = (self.freq * 3.0 / sr).clamp(1e-5, 0.45);

                    let m2 = (self.fm_mod_2 * TAU).sin();
                    let m3 = (self.fm_mod_3 * TAU).sin();
                    let mod_sig = m2 * (1.0 - timbre * 0.55) + m3 * (timbre * 0.55);
                    let index = (0.45 + timbre * 6.5) * self.mod_env * if self.accent { 1.25 } else { 1.0 };

                    let l = (self.fm_car_l * TAU + mod_sig * index).sin();
                    let r = (self.fm_car_r * TAU + mod_sig * index * 1.03).sin();

                    self.fm_car_l = (self.fm_car_l + dt_l).fract();
                    self.fm_car_r = (self.fm_car_r + dt_r).fract();
                    self.fm_mod_2 = (self.fm_mod_2 + dt_m2).fract();
                    self.fm_mod_3 = (self.fm_mod_3 + dt_m3).fract();

                    let base_hz = 220.0 * 65.0_f32.powf(cutoff);
                    let env_hz = self.mod_env * 4_500.0;
                    (
                        l * 0.72,
                        r * 0.72,
                        0.0015,
                        0.05 + decay * decay * 1.35,
                        0.025 + decay * 0.28,
                        base_hz + env_hz,
                        0.22,
                    )
                }
                LeadEngine::Supersaw => {
                    let detune_offsets = [-1.0_f32, -0.45, 0.0, 0.45, 1.0];
                    let pans = [-0.85_f32, -0.42, 0.0, 0.42, 0.85];
                    let max_cents = 4.0 + timbre * 36.0;
                    let mut l = 0.0_f32;
                    let mut r = 0.0_f32;
                    for i in 0..5 {
                        let hz = self.freq * cents_to_ratio(detune_offsets[i] * max_cents);
                        let dt = (hz / sr).clamp(1e-5, 0.45);
                        let s = blep_saw(self.saw_phases[i], dt);
                        self.saw_phases[i] = (self.saw_phases[i] + dt).fract();
                        let angle = (pans[i] + 1.0) * 0.5 * FRAC_PI_2;
                        l += s * angle.cos();
                        r += s * angle.sin();
                    }
                    let base_hz = 160.0 * 80.0_f32.powf(cutoff);
                    let env_hz = self.mod_env * (if self.accent { 5_200.0 } else { 3_400.0 });
                    (
                        l * 0.24,
                        r * 0.24,
                        0.0025,
                        0.08 + decay * decay * 1.75,
                        0.04 + decay * 0.42,
                        base_hz + env_hz,
                        0.26 + timbre * 0.24,
                    )
                }
                LeadEngine::DronePad => {
                    let lfo_hz = 0.35 + timbre * 0.55;
                    self.lfo_phase = (self.lfo_phase + lfo_hz / sr).fract();
                    let lfo = (self.lfo_phase * TAU).sin();
                    let lfo_quad = (self.lfo_phase * TAU + FRAC_PI_2).sin();

                    let detune_a = cents_to_ratio(-6.0 - timbre * 10.0 + lfo * 4.0);
                    let detune_b = cents_to_ratio(6.0 + timbre * 10.0 + lfo_quad * 4.0);
                    let dt_a = (self.freq * detune_a / sr).clamp(1e-5, 0.45);
                    let dt_b = (self.freq * detune_b / sr).clamp(1e-5, 0.45);
                    let dt_sub = (self.freq * 0.5 / sr).clamp(1e-5, 0.45);

                    let osc_a = blep_saw(self.pad_a, dt_a);
                    let osc_b = blep_pulse(self.pad_b, dt_b, 0.45 + 0.12 * lfo);
                    let sub = (self.pad_sub * TAU).sin();
                    self.pad_a = (self.pad_a + dt_a).fract();
                    self.pad_b = (self.pad_b + dt_b).fract();
                    self.pad_sub = (self.pad_sub + dt_sub).fract();

                    let l = (osc_a * 0.42 + osc_b * 0.28 + sub * 0.30) * 0.78;
                    let r = (osc_b * 0.42 + osc_a * 0.28 + sub * 0.30) * 0.78;

                    let base_hz = 150.0 * 55.0_f32.powf(cutoff);
                    let lfo_mod = 1.0 + lfo * (0.12 + timbre * 0.32);
                    let env_hz = self.mod_env * (1_100.0 + timbre * 1_900.0);
                    (
                        l,
                        r,
                        0.055 + decay * 0.10,
                        0.26 + decay * decay * 2.15,
                        0.15 + decay * 0.65,
                        (base_hz * lfo_mod + env_hz).clamp(60.0, sr * 0.42),
                        0.22 + timbre * 0.20,
                    )
                }
            };

        let atk_step = 1.0 / (atk_s * sr).max(1.0);
        self.attack_env = (self.attack_env + atk_step).min(1.0);

        let (flt_l, flt_r) = self.filter.process_lp(raw_l, raw_r, flt_cutoff_hz, flt_res, sr);
        let sat_l = soft_drive(flt_l, drive);
        let sat_r = soft_drive(flt_r, drive);

        let env = self.amp_env * self.attack_env * self.velocity;
        let duck = (1.0 - sc_env.clamp(0.0, 1.0) * params.sidechain.clamp(0.0, 1.0) * 0.90)
            .clamp(0.05, 1.0);
        let gain = params.level.clamp(0.0, 1.5) * env * duck;

        let dry_l = sat_l * gain;
        let dry_r = sat_r * gain;

        self.amp_env *= (-1.0 / (amp_decay_s * sr)).exp();
        self.mod_env *= (-1.0 / (mod_decay_s * sr)).exp();
        if self.attack_env >= 1.0 && self.amp_env < 1e-5 {
            self.amp_env = 0.0;
            self.mod_env = 0.0;
            self.active = false;
        }

        let dly = params.delay_send.clamp(0.0, 1.0);
        let rev = params.reverb_send.clamp(0.0, 1.0);
        (dry_l, dry_r, dry_l * dly, dry_r * dly, dry_l * rev, dry_r * rev)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chord_synth_all_types_emit_distinct_finite_stereo_and_decay_cleanly() {
        let sr = 48_000.0;
        let types = [
            ChordType::Minor,
            ChordType::Major,
            ChordType::Minor7,
            ChordType::Sus4,
            ChordType::DubTechno,
            ChordType::House9th,
        ];
        let mut buffers: Vec<Vec<(f32, f32)>> = Vec::new();

        for ct in types {
            let params = ChordSynthParams {
                chord_type: ct,
                shape: 0.6,
                cutoff: 0.65,
                resonance: 0.3,
                decay: 0.35,
                sidechain: 0.5,
                level: 0.8,
                delay_send: 0.35,
                reverb_send: 0.3,
                muted: false,
            };
            let mut synth = ChordSynth::new();
            synth.trigger(60, 0.9, false, &params);

            let mut max_abs = 0.0_f32;
            let mut max_stereo_diff = 0.0_f32;
            let mut max_dly = 0.0_f32;
            let mut max_rev = 0.0_f32;
            let mut snippet = Vec::with_capacity(2048);

            for i in 0..48_000 {
                let (l, r, dl, dr, rl, rr) = synth.process_frame(&params, 0.0, sr);
                assert!(
                    l.is_finite()
                        && r.is_finite()
                        && dl.is_finite()
                        && dr.is_finite()
                        && rl.is_finite()
                        && rr.is_finite()
                );
                max_abs = max_abs.max(l.abs()).max(r.abs());
                max_stereo_diff = max_stereo_diff.max((l - r).abs());
                max_dly = max_dly.max(dl.abs()).max(dr.abs());
                max_rev = max_rev.max(rl.abs()).max(rr.abs());
                if i < 2048 {
                    snippet.push((l, r));
                }
            }
            assert!(
                max_abs > 0.05,
                "ChordType::{ct:?} must emit audible stereo audio (max_abs={max_abs})"
            );
            assert!(max_stereo_diff > 1e-4, "ChordType::{ct:?} must produce stereo width");
            assert!(
                max_dly > 0.01 && max_rev > 0.01,
                "ChordType::{ct:?} must populate delay & reverb sends"
            );

            let mut tail_peak = 0.0_f32;
            for _ in 0..72_000 {
                let (l, r, _, _, _, _) = synth.process_frame(&params, 0.0, sr);
                tail_peak = tail_peak.max(l.abs()).max(r.abs());
            }
            let (end_l, end_r, _, _, _, _) = synth.process_frame(&params, 0.0, sr);
            assert!(
                end_l.abs().max(end_r.abs()) < 1e-3,
                "ChordType::{ct:?} must decay cleanly (end={end_l}, tail={tail_peak})"
            );

            buffers.push(snippet);
        }

        for i in 0..buffers.len() {
            for j in (i + 1)..buffers.len() {
                let diff: f32 = buffers[i]
                    .iter()
                    .zip(&buffers[j])
                    .map(|((l1, r1), (l2, r2))| (l1 - l2).abs() + (r1 - r2).abs())
                    .sum();
                assert!(
                    diff > 0.5,
                    "ChordType::{:?} and ChordType::{:?} must be audibly distinct (diff={diff})",
                    types[i],
                    types[j]
                );
            }
        }
    }

    #[test]
    fn lead_synth_all_three_engines_emit_distinct_finite_stereo_and_decay_cleanly() {
        let sr = 48_000.0;
        let engines = [LeadEngine::FmPluck, LeadEngine::Supersaw, LeadEngine::DronePad];
        let mut snippets: Vec<Vec<(f32, f32)>> = Vec::new();

        for eng in engines {
            let params = LeadSynthParams {
                engine: eng,
                timbre: 0.65,
                cutoff: 0.72,
                decay: 0.35,
                drive: 0.35,
                sidechain: 0.5,
                level: 0.8,
                delay_send: 0.3,
                reverb_send: 0.3,
                muted: false,
            };
            let mut synth = LeadSynth::new();
            synth.trigger(64, 0.9, false, &params);

            let mut max_abs = 0.0_f32;
            let mut snippet = Vec::with_capacity(4096);
            for i in 0..48_000 {
                let (l, r, dl, dr, rl, rr) = synth.process_frame(&params, 0.0, sr);
                assert!(
                    l.is_finite()
                        && r.is_finite()
                        && dl.is_finite()
                        && dr.is_finite()
                        && rl.is_finite()
                        && rr.is_finite()
                );
                max_abs = max_abs.max(l.abs()).max(r.abs());
                if i < 4096 {
                    snippet.push((l, r));
                }
            }
            assert!(
                max_abs > 0.05,
                "LeadEngine::{eng:?} must emit audible audio (max_abs={max_abs})"
            );

            for _ in 0..144_000 {
                synth.process_frame(&params, 0.0, sr);
            }
            let (end_l, end_r, _, _, _, _) = synth.process_frame(&params, 0.0, sr);
            assert!(
                end_l.abs().max(end_r.abs()) < 2e-3,
                "LeadEngine::{eng:?} must decay cleanly (end_l={end_l}, end_r={end_r})"
            );
            snippets.push(snippet);
        }

        for i in 0..snippets.len() {
            for j in (i + 1)..snippets.len() {
                let diff: f32 = snippets[i]
                    .iter()
                    .zip(&snippets[j])
                    .map(|((l1, r1), (l2, r2))| (l1 - l2).abs() + (r1 - r2).abs())
                    .sum();
                assert!(
                    diff > 1.0,
                    "LeadEngine::{:?} and LeadEngine::{:?} must be audibly distinct (diff={diff})",
                    engines[i],
                    engines[j]
                );
            }
        }
    }

    #[test]
    fn sidechain_ducking_attenuates_chord_and_lead_synths() {
        let sr = 48_000.0;
        let chord_p = ChordSynthParams {
            muted: false,
            sidechain: 0.9,
            ..ChordSynthParams::default()
        };
        let mut c_dry = ChordSynth::new();
        let mut c_sc = ChordSynth::new();
        c_dry.trigger(60, 0.9, false, &chord_p);
        c_sc.trigger(60, 0.9, false, &chord_p);

        let mut rms_dry = 0.0_f32;
        let mut rms_sc = 0.0_f32;
        for _ in 0..2_048 {
            let (dl, dr, _, _, _, _) = c_dry.process_frame(&chord_p, 0.0, sr);
            let (sl, sr_, _, _, _, _) = c_sc.process_frame(&chord_p, 0.95, sr);
            rms_dry += dl * dl + dr * dr;
            rms_sc += sl * sl + sr_ * sr_;
        }
        assert!(rms_dry > 0.1, "un-ducked chord must be audible");
        assert!(
            rms_sc < rms_dry * 0.25,
            "sidechain must strongly duck ChordSynth (rms_sc={rms_sc}, rms_dry={rms_dry})"
        );

        let lead_p = LeadSynthParams {
            muted: false,
            sidechain: 0.9,
            ..LeadSynthParams::default()
        };
        let mut l_dry = LeadSynth::new();
        let mut l_sc = LeadSynth::new();
        l_dry.trigger(64, 0.9, false, &lead_p);
        l_sc.trigger(64, 0.9, false, &lead_p);

        let mut l_rms_dry = 0.0_f32;
        let mut l_rms_sc = 0.0_f32;
        for _ in 0..2_048 {
            let (dl, dr, _, _, _, _) = l_dry.process_frame(&lead_p, 0.0, sr);
            let (sl, sr_, _, _, _, _) = l_sc.process_frame(&lead_p, 0.95, sr);
            l_rms_dry += dl * dl + dr * dr;
            l_rms_sc += sl * sl + sr_ * sr_;
        }
        assert!(l_rms_dry > 0.1, "un-ducked lead must be audible");
        assert!(
            l_rms_sc < l_rms_dry * 0.25,
            "sidechain must strongly duck LeadSynth (l_rms_sc={l_rms_sc}, l_rms_dry={l_rms_dry})"
        );
    }

    #[test]
    fn muted_or_idle_synths_output_exact_zero() {
        let sr = 48_000.0;
        let mut chord = ChordSynth::new();
        let mut lead = LeadSynth::new();
        let cp = ChordSynthParams::default(); // muted: true
        let lp = LeadSynthParams::default(); // muted: true
        chord.trigger(60, 1.0, true, &cp);
        lead.trigger(64, 1.0, true, &lp);
        for _ in 0..512 {
            assert_eq!(chord.process_frame(&cp, 0.0, sr), (0.0, 0.0, 0.0, 0.0, 0.0, 0.0));
            assert_eq!(lead.process_frame(&lp, 0.0, sr), (0.0, 0.0, 0.0, 0.0, 0.0, 0.0));
        }
    }
}
