use std::f32::consts::PI;

use crate::params::{MasterDjParams, PunchInFx, ReleaseFx};

/// Fourth-order Linkwitz-Riley (LR4, 24 dB/oct) crossover built from two cascaded
/// 2nd-order Butterworth SVF sections (`Q = 1/sqrt(2)`).
/// `low` and `high` sum in-phase with flat 0 dB magnitude across the entire spectrum.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct Lr4Section {
    lp1: SvfFilter,
    lp2: SvfFilter,
    hp1: SvfFilter,
    hp2: SvfFilter,
}

impl Lr4Section {
    pub(crate) fn reset(&mut self) {
        self.lp1.reset();
        self.lp2.reset();
        self.hp1.reset();
        self.hp2.reset();
    }

    #[inline]
    pub(crate) fn split(&mut self, input: f32, cutoff_hz: f32, sample_rate: f32) -> (f32, f32) {
        const BUTTERWORTH_Q: f32 = std::f32::consts::FRAC_1_SQRT_2;
        let (l1, _, _) = self.lp1.process(input, cutoff_hz, BUTTERWORTH_Q, sample_rate);
        let (low, _, _) = self.lp2.process(l1, cutoff_hz, BUTTERWORTH_Q, sample_rate);
        let (_, _, h1) = self.hp1.process(input, cutoff_hz, BUTTERWORTH_Q, sample_rate);
        let (_, _, high) = self.hp2.process(h1, cutoff_hz, BUTTERWORTH_Q, sample_rate);
        (low, high)
    }
}

/// Zero-delay-feedback (TPT) 2-pole State Variable Filter for smooth, stable DJ sweeps.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct SvfFilter {
    ic1eq: f32,
    ic2eq: f32,
}

impl SvfFilter {
    pub(crate) fn reset(&mut self) {
        self.ic1eq = 0.0;
        self.ic2eq = 0.0;
    }

    /// Returns `(lowpass, bandpass, highpass)`.
    #[inline]
    pub(crate) fn process(&mut self, v0: f32, cutoff_hz: f32, q: f32, sample_rate: f32) -> (f32, f32, f32) {
        let nyquist_safe = (sample_rate * 0.45).max(1_000.0);
        let fc = cutoff_hz.clamp(20.0, nyquist_safe);
        let g = (PI * fc / sample_rate).tan();
        let k = 1.0 / q.clamp(0.5, 6.0);
        let a1 = 1.0 / (1.0 + g * (g + k));
        let a2 = g * a1;
        let a3 = g * a2;

        let v3 = v0 - self.ic2eq;
        let v1 = a1 * self.ic1eq + a2 * v3;
        let v2 = self.ic2eq + a2 * self.ic1eq + a3 * v3;

        self.ic1eq = 2.0 * v1 - self.ic1eq;
        self.ic2eq = 2.0 * v2 - self.ic2eq;

        let lp = v2;
        let bp = v1;
        let hp = v0 - k * v1 - v2;
        (lp, bp, hp)
    }
}

#[inline]
fn read_ring_interp(buf: &[f32], pos: f32) -> f32 {
    let len = buf.len();
    let len_f = len as f32;
    let mut p = pos % len_f;
    if p < 0.0 {
        p += len_f;
    }
    let i0 = (p as usize) % len;
    let i1 = (i0 + 1) % len;
    let frac = p - (i0 as f32);
    buf[i0] * (1.0 - frac) + buf[i1] * frac
}

/// Real-time, zero-allocation Master DJ Stage inserted post-sends and pre-limiter inside `FxBus`.
/// Provides:
/// - 3-band Linkwitz-Riley DJ Isolator (Low / Mid / High) with full kill switches
/// - Master bipolar Filter (LPF <-> bypass <-> HPF) with resonance
/// - Momentary Punch-in FX (Beat Repeat 1/4, 1/8, 1/16, Tape Stop, Filter Roll, Noise Riser)
/// - Release FX (Echo Out, Backspin)
pub struct MasterDjStage {
    sample_rate: f32,
    // Slewed control state (click-free live performance)
    slew_iso_low: f32,
    slew_iso_mid: f32,
    slew_iso_high: f32,
    slew_iso_wet: f32,
    slew_filter: f32,
    slew_reso: f32,
    slew_coeff: f32,
    // 3-band LR4 (24 dB/oct) isolator crossover states (280 Hz & 2.5 kHz)
    iso_low_l: Lr4Section,
    iso_low_r: Lr4Section,
    iso_mid_l: Lr4Section,
    iso_mid_r: Lr4Section,
    // Master bipolar filter SVF states
    master_svf_l: SvfFilter,
    master_svf_r: SvfFilter,
    // Pre-allocated stereo ring buffer (2.5s) for BeatRepeat, TapeStop, Backspin
    ring_l: Vec<f32>,
    ring_r: Vec<f32>,
    ring_write: usize,
    // Punch-in FX state
    active_punch: PunchInFx,
    repeat_start: usize,
    repeat_len: usize,
    repeat_pos: usize,
    tape_read_pos: f32,
    tape_speed: f32,
    tape_gain: f32,
    roll_phase: f32,
    roll_svf_l: SvfFilter,
    roll_svf_r: SvfFilter,
    riser_progress: f32,
    riser_svf_l: SvfFilter,
    riser_svf_r: SvfFilter,
    riser_hp_l: SvfFilter,
    riser_hp_r: SvfFilter,
    noise_rng: u32,
    // Release FX state
    active_release: ReleaseFx,
    echo_l: Vec<f32>,
    echo_r: Vec<f32>,
    echo_write: usize,
    echo_delay_samples: usize,
    echo_remaining: usize,
    echo_total: usize,
    echo_lp_l: f32,
    echo_lp_r: f32,
    backspin_pos: f32,
    backspin_speed: f32,
    backspin_remaining: usize,
    backspin_total: usize,
}

impl MasterDjStage {
    pub fn new(sample_rate: f32) -> Self {
        let sr = sample_rate.max(8_000.0);
        let ring_len = ((sr * 2.5) as usize).max(2_048);
        let echo_len = ((sr * 1.5) as usize).max(1_024);
        let slew_coeff = 1.0 - (-1.0 / (0.008 * sr)).exp();

        Self {
            sample_rate: sr,
            slew_iso_low: 1.0,
            slew_iso_mid: 1.0,
            slew_iso_high: 1.0,
            slew_iso_wet: 0.0,
            slew_filter: 0.0,
            slew_reso: 0.25,
            slew_coeff,
            iso_low_l: Lr4Section::default(),
            iso_low_r: Lr4Section::default(),
            iso_mid_l: Lr4Section::default(),
            iso_mid_r: Lr4Section::default(),
            master_svf_l: SvfFilter::default(),
            master_svf_r: SvfFilter::default(),
            ring_l: vec![0.0; ring_len],
            ring_r: vec![0.0; ring_len],
            ring_write: 0,
            active_punch: PunchInFx::Off,
            repeat_start: 0,
            repeat_len: 1,
            repeat_pos: 0,
            tape_read_pos: 0.0,
            tape_speed: 1.0,
            tape_gain: 1.0,
            roll_phase: 0.0,
            roll_svf_l: SvfFilter::default(),
            roll_svf_r: SvfFilter::default(),
            riser_progress: 0.0,
            riser_svf_l: SvfFilter::default(),
            riser_svf_r: SvfFilter::default(),
            riser_hp_l: SvfFilter::default(),
            riser_hp_r: SvfFilter::default(),
            noise_rng: 0x5EED_CAFE,
            active_release: ReleaseFx::Off,
            echo_l: vec![0.0; echo_len],
            echo_r: vec![0.0; echo_len],
            echo_write: 0,
            echo_delay_samples: ((sr * 0.375) as usize).max(16),
            echo_remaining: 0,
            echo_total: 1,
            echo_lp_l: 0.0,
            echo_lp_r: 0.0,
            backspin_pos: 0.0,
            backspin_speed: 1.0,
            backspin_remaining: 0,
            backspin_total: 1,
        }
    }

    pub fn reset(&mut self) {
        self.slew_iso_low = 1.0;
        self.slew_iso_mid = 1.0;
        self.slew_iso_high = 1.0;
        self.slew_iso_wet = 0.0;
        self.slew_filter = 0.0;
        self.slew_reso = 0.25;
        self.iso_low_l.reset();
        self.iso_low_r.reset();
        self.iso_mid_l.reset();
        self.iso_mid_r.reset();
        self.master_svf_l.reset();
        self.master_svf_r.reset();
        self.ring_l.fill(0.0);
        self.ring_r.fill(0.0);
        self.ring_write = 0;
        self.active_punch = PunchInFx::Off;
        self.repeat_pos = 0;
        self.tape_speed = 1.0;
        self.tape_gain = 1.0;
        self.roll_phase = 0.0;
        self.roll_svf_l.reset();
        self.roll_svf_r.reset();
        self.riser_progress = 0.0;
        self.riser_svf_l.reset();
        self.riser_svf_r.reset();
        self.riser_hp_l.reset();
        self.riser_hp_r.reset();
        self.active_release = ReleaseFx::Off;
        self.echo_l.fill(0.0);
        self.echo_r.fill(0.0);
        self.echo_write = 0;
        self.echo_remaining = 0;
        self.echo_lp_l = 0.0;
        self.echo_lp_r = 0.0;
        self.backspin_remaining = 0;
    }

    pub fn is_punch_in_active(&self) -> bool {
        self.active_punch != PunchInFx::Off
    }

    /// Immediately aligns slewed isolator/filter state (used when transport is stopped so
    /// pre-play kills/filters take effect cleanly at sample 0).
    pub fn snap_to(&mut self, params: &MasterDjParams) {
        self.slew_iso_low = if params.kill_low {
            0.0
        } else {
            params.iso_low.clamp(0.0, 2.0)
        };
        self.slew_iso_mid = if params.kill_mid {
            0.0
        } else {
            params.iso_mid.clamp(0.0, 2.0)
        };
        self.slew_iso_high = if params.kill_high {
            0.0
        } else {
            params.iso_high.clamp(0.0, 2.0)
        };
        let iso_neutral = (self.slew_iso_low - 1.0).abs() < 1e-4
            && (self.slew_iso_mid - 1.0).abs() < 1e-4
            && (self.slew_iso_high - 1.0).abs() < 1e-4;
        self.slew_iso_wet = if iso_neutral { 0.0 } else { 1.0 };
        self.slew_filter = params.filter.clamp(-1.0, 1.0);
        self.slew_reso = params.filter_resonance.clamp(0.0, 1.0);
    }

    pub fn is_release_fx_active(&self) -> bool {
        match self.active_release {
            ReleaseFx::Off => false,
            ReleaseFx::EchoOut => self.echo_remaining > 0,
            ReleaseFx::Backspin => self.backspin_remaining > 0,
        }
    }

    #[inline]
    fn next_noise(&mut self) -> f32 {
        let mut x = self.noise_rng;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.noise_rng = x;
        (x as f32 / u32::MAX as f32) * 2.0 - 1.0
    }

    /// Arms/triggers a Release FX tail (EchoOut or Backspin) from the recent ring buffer history.
    pub fn trigger_release(&mut self, fx: ReleaseFx, bpm: f32) {
        let bpm = bpm.clamp(40.0, 300.0);
        let beat_samples = (60.0 / bpm) * self.sample_rate;
        match fx {
            ReleaseFx::Off => {
                self.active_release = ReleaseFx::Off;
                self.echo_remaining = 0;
                self.backspin_remaining = 0;
            }
            ReleaseFx::EchoOut => {
                // Dotted-eighth echo tail seeded directly from the most recent beat slice
                let delay = ((beat_samples * 0.75).round() as usize)
                    .clamp(32, self.echo_l.len().saturating_sub(2));
                self.echo_l.fill(0.0);
                self.echo_r.fill(0.0);
                let ring_len = self.ring_l.len();
                for i in 0..delay {
                    let src = (self.ring_write + ring_len - delay + i) % ring_len;
                    self.echo_l[i] = self.ring_l[src];
                    self.echo_r[i] = self.ring_r[src];
                }
                self.echo_delay_samples = delay;
                self.echo_write = delay % self.echo_l.len();
                self.echo_total = ((beat_samples * 3.0).round() as usize).max(delay * 2);
                self.echo_remaining = self.echo_total;
                self.echo_lp_l = 0.0;
                self.echo_lp_r = 0.0;
                self.active_release = ReleaseFx::EchoOut;
            }
            ReleaseFx::Backspin => {
                let ring_len = self.ring_l.len();
                self.backspin_pos = ((self.ring_write + ring_len - 1) % ring_len) as f32;
                self.backspin_speed = 1.0;
                self.backspin_total = ((self.sample_rate * 0.42).round() as usize).max(64);
                self.backspin_remaining = self.backspin_total;
                self.active_release = ReleaseFx::Backspin;
            }
        }
    }

    fn enter_punch_in(&mut self, fx: PunchInFx, bpm: f32) {
        let bpm = bpm.clamp(40.0, 300.0);
        let beat_samples = (60.0 / bpm) * self.sample_rate;
        let ring_len = self.ring_l.len();

        match fx {
            PunchInFx::Off => {}
            PunchInFx::BeatRepeatQuarter
            | PunchInFx::BeatRepeatEighth
            | PunchInFx::BeatRepeatSixteenth => {
                let mult = match fx {
                    PunchInFx::BeatRepeatQuarter => 1.0,
                    PunchInFx::BeatRepeatEighth => 0.5,
                    PunchInFx::BeatRepeatSixteenth => 0.25,
                    _ => 0.5,
                };
                let slice_len = ((beat_samples * mult).round() as usize).clamp(64, ring_len - 4);
                self.repeat_len = slice_len;
                self.repeat_start = (self.ring_write + ring_len - slice_len) % ring_len;
                self.repeat_pos = 0;
            }
            PunchInFx::TapeStop => {
                // Start slightly behind write cursor so fractional playback stays valid while slowing down
                self.tape_read_pos = ((self.ring_write + ring_len - 2) % ring_len) as f32;
                self.tape_speed = 1.0;
                self.tape_gain = 1.0;
            }
            PunchInFx::FilterRoll => {
                self.roll_phase = 0.0;
                self.roll_svf_l.reset();
                self.roll_svf_r.reset();
            }
            PunchInFx::NoiseRiser => {
                self.riser_progress = 0.0;
                self.riser_svf_l.reset();
                self.riser_svf_r.reset();
                self.riser_hp_l.reset();
                self.riser_hp_r.reset();
            }
        }
        self.active_punch = fx;
    }

    pub fn process_frame(
        &mut self,
        in_l: f32,
        in_r: f32,
        params: &MasterDjParams,
        bpm: f32,
    ) -> (f32, f32) {
        // Slew continuous DJ parameters
        let target_low = if params.kill_low {
            0.0
        } else {
            params.iso_low.clamp(0.0, 2.0)
        };
        let target_mid = if params.kill_mid {
            0.0
        } else {
            params.iso_mid.clamp(0.0, 2.0)
        };
        let target_high = if params.kill_high {
            0.0
        } else {
            params.iso_high.clamp(0.0, 2.0)
        };
        let target_filter = params.filter.clamp(-1.0, 1.0);
        let target_reso = params.filter_resonance.clamp(0.0, 1.0);

        self.slew_iso_low += (target_low - self.slew_iso_low) * self.slew_coeff;
        self.slew_iso_mid += (target_mid - self.slew_iso_mid) * self.slew_coeff;
        self.slew_iso_high += (target_high - self.slew_iso_high) * self.slew_coeff;
        self.slew_filter += (target_filter - self.slew_filter) * self.slew_coeff;
        self.slew_reso += (target_reso - self.slew_reso) * self.slew_coeff;

        // Handle Punch-in transitions
        if params.punch_in != self.active_punch {
            let prev = self.active_punch;
            self.enter_punch_in(params.punch_in, bpm);
            if prev != PunchInFx::Off
                && params.punch_in == PunchInFx::Off
                && params.release_fx != ReleaseFx::Off
            {
                self.trigger_release(params.release_fx, bpm);
            }
        }

        let iso_neutral = (self.slew_iso_low - 1.0).abs() < 1e-4
            && (self.slew_iso_mid - 1.0).abs() < 1e-4
            && (self.slew_iso_high - 1.0).abs() < 1e-4;
        let iso_wet_target = if iso_neutral { 0.0 } else { 1.0 };
        self.slew_iso_wet += (iso_wet_target - self.slew_iso_wet) * self.slew_coeff;
        if iso_neutral && self.slew_iso_wet < 1e-4 {
            self.slew_iso_wet = 0.0;
        }
        let filter_neutral = self.slew_filter.abs() < 1e-4;

        // 1. 3-band Linkwitz-Riley (LR4, 24 dB/oct) DJ Isolator with click-free wet crossfade
        let (mut l, mut r) = {
            let (low_l, rest_l) = self.iso_low_l.split(in_l, 280.0, self.sample_rate);
            let (mid_l, high_l) = self.iso_mid_l.split(rest_l, 2_500.0, self.sample_rate);
            let (low_r, rest_r) = self.iso_low_r.split(in_r, 280.0, self.sample_rate);
            let (mid_r, high_r) = self.iso_mid_r.split(rest_r, 2_500.0, self.sample_rate);

            if iso_neutral && self.slew_iso_wet == 0.0 {
                (in_l, in_r)
            } else {
                let wet_l = low_l * self.slew_iso_low
                    + mid_l * self.slew_iso_mid
                    + high_l * self.slew_iso_high;
                let wet_r = low_r * self.slew_iso_low
                    + mid_r * self.slew_iso_mid
                    + high_r * self.slew_iso_high;
                let w = self.slew_iso_wet;
                (in_l * (1.0 - w) + wet_l * w, in_r * (1.0 - w) + wet_r * w)
            }
        };

        // 2. Master bipolar Filter (-1..0 LPF, 0 bypass, 0..+1 HPF)
        if !filter_neutral {
            let q = 0.707 + self.slew_reso * 3.4;
            let amt = self.slew_filter.abs();
            let blend = (amt / 0.03).clamp(0.0, 1.0);
            if self.slew_filter < 0.0 {
                // Exponential LPF sweep: 18 kHz -> 85 Hz
                let cutoff = 18_000.0 * (85.0_f32 / 18_000.0).powf(amt);
                let (lp_l, _, _) = self.master_svf_l.process(l, cutoff, q, self.sample_rate);
                let (lp_r, _, _) = self.master_svf_r.process(r, cutoff, q, self.sample_rate);
                l = l * (1.0 - blend) + lp_l * blend;
                r = r * (1.0 - blend) + lp_r * blend;
            } else {
                // Exponential HPF sweep: 30 Hz -> 7.5 kHz
                let cutoff = 30.0 * (7_500.0_f32 / 30.0).powf(amt);
                let (_, _, hp_l) = self.master_svf_l.process(l, cutoff, q, self.sample_rate);
                let (_, _, hp_r) = self.master_svf_r.process(r, cutoff, q, self.sample_rate);
                l = l * (1.0 - blend) + hp_l * blend;
                r = r * (1.0 - blend) + hp_r * blend;
            }
        } else {
            // Keep SVF states gently tracking neutral input to prevent clicks on sweep start
            let _ = self.master_svf_l.process(l, 18_000.0, 0.707, self.sample_rate);
            let _ = self.master_svf_r.process(r, 18_000.0, 0.707, self.sample_rate);
        }

        // Always feed pre-allocated capture ring buffer (except while BeatRepeat freezes its slice)
        let ring_len = self.ring_l.len();
        let record_ring = !matches!(
            self.active_punch,
            PunchInFx::BeatRepeatQuarter
                | PunchInFx::BeatRepeatEighth
                | PunchInFx::BeatRepeatSixteenth
        );
        if record_ring {
            self.ring_l[self.ring_write] = l;
            self.ring_r[self.ring_write] = r;
            self.ring_write = (self.ring_write + 1) % ring_len;
        }

        // 3. Momentary Punch-in FX
        match self.active_punch {
            PunchInFx::Off => {}
            PunchInFx::BeatRepeatQuarter
            | PunchInFx::BeatRepeatEighth
            | PunchInFx::BeatRepeatSixteenth => {
                let idx = (self.repeat_start + self.repeat_pos) % ring_len;
                let mut out_l = self.ring_l[idx];
                let mut out_r = self.ring_r[idx];
                // Short 2ms edge ramp to prevent click at slice wrap
                let fade_samples = ((self.sample_rate * 0.002) as usize).clamp(4, self.repeat_len / 4);
                let gain = if self.repeat_pos < fade_samples {
                    self.repeat_pos as f32 / fade_samples as f32
                } else if self.repeat_pos >= self.repeat_len.saturating_sub(fade_samples) {
                    (self.repeat_len.saturating_sub(self.repeat_pos)) as f32 / fade_samples as f32
                } else {
                    1.0
                };
                out_l *= gain;
                out_r *= gain;
                self.repeat_pos = (self.repeat_pos + 1) % self.repeat_len.max(1);
                l = out_l;
                r = out_r;
            }
            PunchInFx::TapeStop => {
                let out_l = read_ring_interp(&self.ring_l, self.tape_read_pos) * self.tape_gain;
                let out_r = read_ring_interp(&self.ring_r, self.tape_read_pos) * self.tape_gain;
                self.tape_read_pos = (self.tape_read_pos + self.tape_speed) % (ring_len as f32);
                let decel = 1.0 / (0.45 * self.sample_rate);
                self.tape_speed = (self.tape_speed - decel).max(0.0);
                if self.tape_speed < 0.08 {
                    self.tape_gain = (self.tape_speed / 0.08).clamp(0.0, 1.0);
                }
                l = out_l;
                r = out_r;
            }
            PunchInFx::FilterRoll => {
                let bpm_c = bpm.clamp(40.0, 300.0);
                // 1/8-note modulation cycle
                let hz = (bpm_c / 60.0) * 2.0;
                self.roll_phase = (self.roll_phase + hz / self.sample_rate) % 1.0;
                let lfo = 0.5 - 0.5 * (2.0 * PI * self.roll_phase).cos();
                let cutoff = 220.0 * (4_200.0_f32 / 220.0).powf(lfo);
                let (_, bp_l, hp_l) = self.roll_svf_l.process(l, cutoff, 2.8, self.sample_rate);
                let (_, bp_r, hp_r) = self.roll_svf_r.process(r, cutoff, 2.8, self.sample_rate);
                let gate = 0.35 + 0.65 * lfo;
                l = (bp_l * 0.75 + hp_l * 0.35) * gate;
                r = (bp_r * 0.75 + hp_r * 0.35) * gate;
            }
            PunchInFx::NoiseRiser => {
                let bpm_c = bpm.clamp(40.0, 300.0);
                let rise_samples = (60.0 / bpm_c) * 4.0 * self.sample_rate;
                self.riser_progress = (self.riser_progress + 1.0 / rise_samples.max(1.0)).min(1.0);
                let p = self.riser_progress;
                let nl = self.next_noise();
                let nr = self.next_noise();
                let riser_fc = 260.0 * (9_000.0_f32 / 260.0).powf(p);
                let (_, bp_l, _) = self.riser_svf_l.process(nl, riser_fc, 3.2, self.sample_rate);
                let (_, bp_r, _) = self.riser_svf_r.process(nr, riser_fc, 3.2, self.sample_rate);
                // Gradually lift dry mix low-end for club build-up tension
                let hp_fc = 40.0 + p * p * 1_600.0;
                let (_, _, dry_hp_l) = self.riser_hp_l.process(l, hp_fc, 0.85, self.sample_rate);
                let (_, _, dry_hp_r) = self.riser_hp_r.process(r, hp_fc, 0.85, self.sample_rate);
                let noise_gain = 0.08 + p * p * 0.42;
                l = dry_hp_l + bp_l * noise_gain;
                r = dry_hp_r + bp_r * noise_gain;
            }
        }

        // 4. Release FX tails (EchoOut / Backspin)
        match self.active_release {
            ReleaseFx::Off => {}
            ReleaseFx::EchoOut => {
                if self.echo_remaining > 0 {
                    let echo_len = self.echo_l.len();
                    let read_idx = (self.echo_write + echo_len - self.echo_delay_samples) % echo_len;
                    let el = self.echo_l[read_idx];
                    let er = self.echo_r[read_idx];
                    self.echo_lp_l += (el - self.echo_lp_l) * 0.25;
                    self.echo_lp_r += (er - self.echo_lp_r) * 0.25;
                    self.echo_l[self.echo_write] = self.echo_lp_r * 0.72;
                    self.echo_r[self.echo_write] = self.echo_lp_l * 0.72;
                    self.echo_write = (self.echo_write + 1) % echo_len;

                    let env = self.echo_remaining as f32 / self.echo_total.max(1) as f32;
                    l += el * env * 0.85;
                    r += er * env * 0.85;
                    self.echo_remaining -= 1;
                    if self.echo_remaining == 0 {
                        self.active_release = ReleaseFx::Off;
                    }
                }
            }
            ReleaseFx::Backspin => {
                if self.backspin_remaining > 0 {
                    let env = self.backspin_remaining as f32 / self.backspin_total.max(1) as f32;
                    let bl = read_ring_interp(&self.ring_l, self.backspin_pos) * env;
                    let br = read_ring_interp(&self.ring_r, self.backspin_pos) * env;
                    self.backspin_pos -= self.backspin_speed;
                    if self.backspin_pos < 0.0 {
                        self.backspin_pos += ring_len as f32;
                    }
                    self.backspin_speed = (self.backspin_speed + 1.8 / self.backspin_total.max(1) as f32)
                        .min(3.0);
                    // Crossfade back to live signal as backspin completes
                    l = l * (1.0 - env) + bl;
                    r = r * (1.0 - env) + br;
                    self.backspin_remaining -= 1;
                    if self.backspin_remaining == 0 {
                        self.active_release = ReleaseFx::Off;
                    }
                }
            }
        }

        (l, r)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn neutral_master_dj_stage_is_bit_transparent() {
        let mut stage = MasterDjStage::new(48_000.0);
        let params = MasterDjParams::default();
        for i in 0..2_000 {
            let x = (i as f32 * 0.037).sin() * 0.5;
            let y = (i as f32 * 0.051).cos() * 0.4;
            let (l, r) = stage.process_frame(x, y, &params, 128.0);
            assert_eq!(l, x, "neutral stage must not color left channel");
            assert_eq!(r, y, "neutral stage must not color right channel");
        }
    }

    #[test]
    fn isolator_kill_low_attenuates_80hz_while_preserving_4khz() {
        let sr = 48_000.0;
        let mut stage_low = MasterDjStage::new(sr);
        let mut stage_high = MasterDjStage::new(sr);
        let params = MasterDjParams {
            kill_low: true,
            ..MasterDjParams::default()
        };

        let mut low_out_rms = 0.0_f32;
        let mut high_out_rms = 0.0_f32;
        let n = 8_000;
        for i in 0..n {
            let t = i as f32 / sr;
            let s_low = (2.0 * PI * 80.0 * t).sin();
            let s_high = (2.0 * PI * 4_000.0 * t).sin();
            let (ol, _) = stage_low.process_frame(s_low, s_low, &params, 120.0);
            let (oh, _) = stage_high.process_frame(s_high, s_high, &params, 120.0);
            if i >= 2_000 {
                low_out_rms += ol * ol;
                high_out_rms += oh * oh;
            }
        }
        low_out_rms = (low_out_rms / (n - 2_000) as f32).sqrt();
        high_out_rms = (high_out_rms / (n - 2_000) as f32).sqrt();
        assert!(low_out_rms < 0.15, "80 Hz should be heavily killed, got rms={low_out_rms}");
        assert!(high_out_rms > 0.55, "4 kHz should remain strong, got rms={high_out_rms}");
    }

    #[test]
    fn bipolar_filter_hpf_cuts_bass_and_lpf_cuts_treble() {
        let sr = 48_000.0;
        let mut hpf = MasterDjStage::new(sr);
        let mut lpf = MasterDjStage::new(sr);
        let p_hpf = MasterDjParams {
            filter: 0.85,
            filter_resonance: 0.2,
            ..MasterDjParams::default()
        };
        let p_lpf = MasterDjParams {
            filter: -0.85,
            filter_resonance: 0.2,
            ..MasterDjParams::default()
        };

        let mut hpf_bass_rms = 0.0_f32;
        let mut lpf_high_rms = 0.0_f32;
        let n = 8_000;
        for i in 0..n {
            let t = i as f32 / sr;
            let bass = (2.0 * PI * 70.0 * t).sin();
            let treble = (2.0 * PI * 6_000.0 * t).sin();
            let (ob, _) = hpf.process_frame(bass, bass, &p_hpf, 120.0);
            let (ot, _) = lpf.process_frame(treble, treble, &p_lpf, 120.0);
            if i >= 2_000 {
                hpf_bass_rms += ob * ob;
                lpf_high_rms += ot * ot;
            }
        }
        hpf_bass_rms = (hpf_bass_rms / (n - 2_000) as f32).sqrt();
        lpf_high_rms = (lpf_high_rms / (n - 2_000) as f32).sqrt();
        assert!(hpf_bass_rms < 0.05, "HPF +0.85 should cut 70 Hz, got {hpf_bass_rms}");
        assert!(lpf_high_rms < 0.05, "LPF -0.85 should cut 6 kHz, got {lpf_high_rms}");
    }

    #[test]
    fn isolator_neutral_to_active_transition_has_no_phase_click() {
        let sr = 48_000.0;
        let mut stage = MasterDjStage::new(sr);
        let mut params = MasterDjParams::default();
        let mut prev = 0.0_f32;
        let mut max_steady_delta = 0.0_f32;
        let mut max_transition_delta = 0.0_f32;

        for i in 0..4_000 {
            let x = (2.0 * PI * 120.0 * i as f32 / sr).sin() * 0.8;
            if i == 2_000 {
                params.iso_high = 1.05;
            }
            let (l, _) = stage.process_frame(x, x, &params, 120.0);
            if i > 100 && i < 2_000 {
                max_steady_delta = max_steady_delta.max((l - prev).abs());
            } else if (2_000..2_200).contains(&i) {
                max_transition_delta = max_transition_delta.max((l - prev).abs());
            }
            prev = l;
        }
        assert!(
            max_transition_delta < max_steady_delta * 4.0,
            "isolator transition click detected: steady={max_steady_delta}, transition={max_transition_delta}"
        );
    }

    #[test]
    fn punch_in_release_auto_triggers_armed_release_fx() {
        let sr = 48_000.0;
        let mut stage = MasterDjStage::new(sr);
        let mut params = MasterDjParams {
            punch_in: PunchInFx::BeatRepeatEighth,
            release_fx: ReleaseFx::EchoOut,
            ..MasterDjParams::default()
        };
        for i in 0..12_000 {
            let x = (2.0 * PI * 220.0 * i as f32 / sr).sin() * 0.5;
            stage.process_frame(x, x, &params, 128.0);
        }
        assert!(stage.is_punch_in_active());
        assert!(!stage.is_release_fx_active());
        params.punch_in = PunchInFx::Off;
        stage.process_frame(0.0, 0.0, &params, 128.0);
        assert!(!stage.is_punch_in_active());
        assert!(stage.is_release_fx_active());
    }
}
