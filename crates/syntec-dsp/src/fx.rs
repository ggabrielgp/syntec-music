use crate::dj_fx::{Lr4Section, MasterDjStage};
use crate::looper::TransitionLooper;
use crate::params::{FxParams, MasterDjParams, ReleaseFx, TransitionLooperParams};

/// Inputs to the master and send FX bus for a single frame.
#[derive(Debug, Clone, Copy, Default)]
pub struct FxInput {
    pub drums_l: f32,
    pub drums_r: f32,
    pub bass: f32,
    pub mix_in_l: f32,
    pub mix_in_r: f32,
    pub loop_deck_l: f32,
    pub loop_deck_r: f32,
    pub delay_send_l: f32,
    pub delay_send_r: f32,
    pub reverb_send_l: f32,
    pub reverb_send_r: f32,
    pub sidechain_key: f32,
    /// Per-drum-track stereo stems used by `S.dG` destinations.
    pub drum_l: [f32; 6],
    pub drum_r: [f32; 6],
}

/// Official Roland T-8 two-phase `SC` (1–100, normalized `0.0..=1.0`) curve:
/// - Phase 1 (`0.0..=0.5`, SC 1–50): ramps effective duck/gate depth `0.0..=1.0`, sustain = `0.0`.
/// - Phase 2 (`0.5..=1.0`, SC 51–100): holds effective depth at `1.0`, ramps sustain/hold `0.0..=1.0`.
#[inline]
pub fn sidechain_curve(raw_depth: f32) -> (f32, f32) {
    let d = raw_depth.clamp(0.0, 1.0);
    if d <= 0.5 {
        (d * 2.0, 0.0)
    } else {
        (1.0, (d - 0.5) * 2.0)
    }
}

#[inline]
fn apply_sdg(sample: f32, env: f32, dg: f32) -> f32 {
    let dg = dg.clamp(-1.0, 1.0);
    if dg.abs() < 1e-4 {
        return sample;
    }
    let env = env.clamp(0.0, 1.0);
    if dg > 0.0 {
        // Ducking: trigger hits reduce destination level.
        sample * (1.0 - env * dg * 0.92).clamp(0.04, 1.0)
    } else {
        // Gate: destination opens when the trigger is active.
        let depth = -dg;
        sample * ((1.0 - depth) + env * depth).clamp(0.0, 1.0)
    }
}

/// Stereo output + telemetry from the FX bus.
#[derive(Debug, Clone, Copy, Default)]
pub struct FxOutput {
    pub left: f32,
    pub right: f32,
    pub sidechain_gain: f32,
    pub band_low: f32,
    pub band_mid: f32,
    pub band_high: f32,
}

#[derive(Debug, Clone)]
struct CombFilter {
    buf: Vec<f32>,
    idx: usize,
    filter_store: f32,
}

impl CombFilter {
    fn new(len: usize) -> Self {
        Self {
            buf: vec![0.0; len.max(1)],
            idx: 0,
            filter_store: 0.0,
        }
    }

    fn reset(&mut self) {
        self.buf.fill(0.0);
        self.idx = 0;
        self.filter_store = 0.0;
    }

    #[inline]
    fn process(&mut self, input: f32, feedback: f32, damp: f32) -> f32 {
        let out = self.buf[self.idx];
        self.filter_store = out * (1.0 - damp) + self.filter_store * damp;
        if self.filter_store.abs() < 1e-20 {
            self.filter_store = 0.0;
        }
        self.buf[self.idx] = input + self.filter_store * feedback;
        self.idx += 1;
        if self.idx >= self.buf.len() {
            self.idx = 0;
        }
        out
    }
}

#[derive(Debug, Clone)]
struct AllpassFilter {
    buf: Vec<f32>,
    idx: usize,
}

impl AllpassFilter {
    fn new(len: usize) -> Self {
        Self {
            buf: vec![0.0; len.max(1)],
            idx: 0,
        }
    }

    fn reset(&mut self) {
        self.buf.fill(0.0);
        self.idx = 0;
    }

    #[inline]
    fn process(&mut self, input: f32) -> f32 {
        let buf_out = self.buf[self.idx];
        let out = -input + buf_out;
        self.buf[self.idx] = input + buf_out * 0.5;
        self.idx += 1;
        if self.idx >= self.buf.len() {
            self.idx = 0;
        }
        out
    }
}

/// Complete real-time stereo FX bus for Syntec T-8:
/// Sidechain Compressor (keyed by BD), Overdrive, Tempo-Synced Stereo Delay, and Freeverb Reverb.
/// All buffers are pre-allocated in `new`; `process_frame` performs zero heap allocations.
pub struct FxBus {
    sample_rate: f32,
    // Sidechain envelope follower + Phase-2 sustain/hold counter
    sc_env: f32,
    sc_hold_samples: u32,
    // Overdrive one-pole tone filter states
    od_lp_l: f32,
    od_lp_r: f32,
    // Stereo delay circular buffers (up to 2.0s)
    delay_l: Vec<f32>,
    delay_r: Vec<f32>,
    delay_write: usize,
    delay_fb_lp_l: f32,
    delay_fb_lp_r: f32,
    // Stereo Schroeder/Freeverb network
    combs_l: [CombFilter; 4],
    combs_r: [CombFilter; 4],
    allpasses_l: [AllpassFilter; 2],
    allpasses_r: [AllpassFilter; 2],
    // 3-band LR4 (24 dB/oct) output energy analyzer (Low <200 Hz, Mid, High >2.5 kHz)
    meter_low: Lr4Section,
    meter_mid: Lr4Section,
    // Pre-allocated stereo Transition Looper / Freeze Buffer (post-sends, pre-Master DJ Stage)
    looper: TransitionLooper,
    looper_retrigger_pending: bool,
    // Engine-level Master DJ Stage (Isolator, bipolar HPF/LPF, Punch-in & Release FX)
    dj_stage: MasterDjStage,
}

impl FxBus {
    pub fn new(sample_rate: f32) -> Self {
        let sr = sample_rate.max(8_000.0);
        let max_delay_samples = (sr * 2.0) as usize + 4;
        let scale = sr / 44_100.0;

        let comb_lens_l = [1116, 1188, 1277, 1356];
        let comb_lens_r = [1116 + 23, 1188 + 23, 1277 + 23, 1356 + 23];
        let ap_lens_l = [556, 441];
        let ap_lens_r = [556 + 23, 441 + 23];

        Self {
            sample_rate: sr,
            sc_env: 0.0,
            sc_hold_samples: 0,
            od_lp_l: 0.0,
            od_lp_r: 0.0,
            delay_l: vec![0.0; max_delay_samples],
            delay_r: vec![0.0; max_delay_samples],
            delay_write: 0,
            delay_fb_lp_l: 0.0,
            delay_fb_lp_r: 0.0,
            combs_l: comb_lens_l.map(|n| CombFilter::new((n as f32 * scale).round() as usize)),
            combs_r: comb_lens_r.map(|n| CombFilter::new((n as f32 * scale).round() as usize)),
            allpasses_l: ap_lens_l.map(|n| AllpassFilter::new((n as f32 * scale).round() as usize)),
            allpasses_r: ap_lens_r.map(|n| AllpassFilter::new((n as f32 * scale).round() as usize)),
            meter_low: Lr4Section::default(),
            meter_mid: Lr4Section::default(),
            looper: TransitionLooper::new(sr),
            looper_retrigger_pending: false,
            dj_stage: MasterDjStage::new(sr),
        }
    }

    pub fn reset(&mut self) {
        self.sc_env = 0.0;
        self.sc_hold_samples = 0;
        self.od_lp_l = 0.0;
        self.od_lp_r = 0.0;
        self.delay_l.fill(0.0);
        self.delay_r.fill(0.0);
        self.delay_write = 0;
        self.delay_fb_lp_l = 0.0;
        self.delay_fb_lp_r = 0.0;
        for c in &mut self.combs_l { c.reset(); }
        for c in &mut self.combs_r { c.reset(); }
        for a in &mut self.allpasses_l { a.reset(); }
        for a in &mut self.allpasses_r { a.reset(); }
        self.meter_low.reset();
        self.meter_mid.reset();
        self.looper.reset();
        self.looper_retrigger_pending = false;
        self.dj_stage.reset();
    }

    pub fn sc_env(&self) -> f32 {
        self.sc_env
    }

    pub fn retrigger_looper_freeze(&mut self) {
        self.looper_retrigger_pending = true;
    }

    pub fn looper_frozen(&self) -> bool {
        self.looper.is_frozen()
    }

    pub fn looper_phase(&self) -> f32 {
        self.looper.phase()
    }

    pub fn trigger_release_fx(&mut self, fx: ReleaseFx, bpm: f32) {
        self.dj_stage.trigger_release(fx, bpm);
    }

    pub fn snap_dj_params(&mut self, params: &MasterDjParams) {
        self.dj_stage.snap_to(params);
    }

    pub fn is_punch_in_active(&self) -> bool {
        self.dj_stage.is_punch_in_active()
    }

    pub fn is_release_fx_active(&self) -> bool {
        self.dj_stage.is_release_fx_active()
    }

    #[inline]
    fn read_delay(buf: &[f32], write_idx: usize, delay_samples: f32) -> f32 {
        let len = buf.len();
        let d = delay_samples.clamp(1.0, (len - 2) as f32);
        let d_int = d as usize;
        let frac = d - d_int as f32;
        let i0 = (write_idx + len - d_int) % len;
        let i1 = (write_idx + len - d_int - 1) % len;
        buf[i0] * (1.0 - frac) + buf[i1] * frac
    }

    pub fn process_frame(&mut self, input: FxInput, fx: &FxParams, bpm: f32) -> FxOutput {
        self.process_frame_with_dj(input, fx, &MasterDjParams::default(), bpm)
    }

    pub fn process_frame_with_dj(
        &mut self,
        input: FxInput,
        fx: &FxParams,
        dj: &MasterDjParams,
        bpm: f32,
    ) -> FxOutput {
        self.process_frame_with_performance(
            input,
            fx,
            dj,
            &TransitionLooperParams::default(),
            bpm,
        )
    }

    pub fn process_frame_with_performance(
        &mut self,
        input: FxInput,
        fx: &FxParams,
        dj: &MasterDjParams,
        looper_params: &TransitionLooperParams,
        bpm: f32,
    ) -> FxOutput {
        // 1. Sidechain envelope follower keyed from selected rhythm source (`SŹSr`)
        // Two-phase SC 1–100 curve: 0.0..=0.5 ramps depth 0..1; 0.5..=1.0 holds depth=1 & extends sustain/hold.
        let (sc_eff_depth, sc_sustain) = sidechain_curve(fx.sidechain_depth);
        let eighth_s = 60.0 / bpm.clamp(40.0, 300.0) / 2.0;
        let ratio = fx.sidechain_time_ratio.clamp(0.5, 2.0);
        let key = input.sidechain_key.clamp(0.0, 1.0);
        if key > self.sc_env {
            let atk = 1.0 - (-1.0 / (0.002 * self.sample_rate)).exp();
            self.sc_env += (key - self.sc_env) * atk;
            if sc_sustain > 1e-4 && key > 0.05 {
                let hold_s = (sc_sustain * eighth_s * ratio * 0.45).clamp(0.0, 0.5);
                self.sc_hold_samples = (hold_s * self.sample_rate).round() as u32;
            }
        } else if self.sc_hold_samples > 0 {
            self.sc_hold_samples -= 1;
        } else {
            // Official T-8 `S.ti`: 1.0 = eighth-note length at the current tempo.
            let rel_s = (eighth_s * ratio * (0.55 + fx.sidechain_release.clamp(0.0, 1.0) * 0.7))
                .clamp(0.02, 1.4);
            let rel = (-1.0 / (rel_s * self.sample_rate)).exp();
            self.sc_env = key + (self.sc_env - key) * rel;
        }
        // Global SC effective depth scales destination `S.dG`. Destination OFF (0) stays off.
        let bass_dg = if fx.sidechain_dg_bass.abs() > 1e-4 {
            fx.sidechain_dg_bass.signum() * sc_eff_depth
        } else {
            0.0
        };
        let mix_dg = if fx.sidechain_dg_mix_in.abs() > 1e-4 {
            fx.sidechain_dg_mix_in.signum() * sc_eff_depth
        } else if fx.mix_in_sidechain {
            sc_eff_depth
        } else {
            0.0
        };
        let sidechain_gain = apply_sdg(1.0, self.sc_env, bass_dg);

        let mut drums_l = 0.0_f32;
        let mut drums_r = 0.0_f32;
        let stems_present = input.drum_l.iter().chain(input.drum_r.iter()).any(|s| s.abs() > 0.0)
            || fx.sidechain_dg_drums.iter().any(|d| d.abs() > 1e-4);
        if stems_present {
            for i in 0..6 {
                drums_l += apply_sdg(input.drum_l[i], self.sc_env, fx.sidechain_dg_drums[i]);
                drums_r += apply_sdg(input.drum_r[i], self.sc_env, fx.sidechain_dg_drums[i]);
            }
        } else {
            drums_l = input.drums_l;
            drums_r = input.drums_r;
        }

        let ducked_bass = apply_sdg(input.bass, self.sc_env, bass_dg);
        let mix_l = apply_sdg(input.mix_in_l, self.sc_env, mix_dg);
        let mix_r = apply_sdg(input.mix_in_r, self.sc_env, mix_dg);
        let mix_gain = fx.mix_in_level.clamp(0.0, 1.5);

        // 2. Dry sum + Master Overdrive with tone filter
        let mut dry_l = drums_l + ducked_bass + mix_l * mix_gain;
        let mut dry_r = drums_r + ducked_bass + mix_r * mix_gain;
        if input.loop_deck_l != 0.0 || input.loop_deck_r != 0.0 {
            dry_l += input.loop_deck_l;
            dry_r += input.loop_deck_r;
        }

        let drive_amt = fx.overdrive_drive.clamp(0.0, 1.0);
        if drive_amt > 1e-4 {
            let gain = 1.0 + drive_amt * 7.5;
            // Slight asymmetric soft-clip saturation
            let sat_l = ((dry_l * gain + 0.06 * drive_amt).tanh() - (0.06 * drive_amt).tanh())
                / (1.0 + drive_amt * 0.75);
            let sat_r = ((dry_r * gain + 0.06 * drive_amt).tanh() - (0.06 * drive_amt).tanh())
                / (1.0 + drive_amt * 0.75);

            let tone_hz = 1200.0 + fx.overdrive_tone.clamp(0.0, 1.0) * 11_000.0;
            let lp_a = 1.0 - (-2.0 * std::f32::consts::PI * tone_hz / self.sample_rate).exp();
            self.od_lp_l += lp_a * (sat_l - self.od_lp_l);
            self.od_lp_r += lp_a * (sat_r - self.od_lp_r);

            dry_l = dry_l * (1.0 - drive_amt * 0.35) + self.od_lp_l * (0.35 + drive_amt * 0.65);
            dry_r = dry_r * (1.0 - drive_amt * 0.35) + self.od_lp_r * (0.35 + drive_amt * 0.65);
        }

        // 3. Stereo Ping-Pong Delay (`d.Syn` + 16 official T-8 divisions, or free ms)
        let delay_s = fx.delay_time_seconds(bpm);
        let delay_samples_l = delay_s * self.sample_rate;
        let delay_samples_r = (delay_s * 1.015).min(1.9) * self.sample_rate;

        let delayed_l = Self::read_delay(&self.delay_l, self.delay_write, delay_samples_l);
        let delayed_r = Self::read_delay(&self.delay_r, self.delay_write, delay_samples_r);

        // Low-pass filter the feedback path for warm tape/BBD echo
        let fb_lp = 0.35;
        self.delay_fb_lp_l += fb_lp * (delayed_l - self.delay_fb_lp_l);
        self.delay_fb_lp_r += fb_lp * (delayed_r - self.delay_fb_lp_r);

        let fb = fx.delay_feedback.clamp(0.0, 0.88);
        // Subtle stereo ping-pong cross-feed
        self.delay_l[self.delay_write] = input.delay_send_l + self.delay_fb_lp_r * fb;
        self.delay_r[self.delay_write] = input.delay_send_r + self.delay_fb_lp_l * fb;
        self.delay_write = (self.delay_write + 1) % self.delay_l.len();

        let dly_mix = fx.delay_level.clamp(0.0, 1.0);
        let mut dly_out_l = delayed_l * dly_mix;
        let mut dly_out_r = delayed_r * dly_mix;
        dly_out_l = apply_sdg(dly_out_l, self.sc_env, fx.sidechain_dg_fx);
        dly_out_r = apply_sdg(dly_out_r, self.sc_env, fx.sidechain_dg_fx);

        // 4. Stereo Freeverb / Schroeder Reverb (`d.rSE` replaces the old hardcoded 0.15)
        let drse = fx.delay_reverb_send.clamp(0.0, 1.0);
        let mut rev_in_l = (input.reverb_send_l + dly_out_l * drse) * 0.25;
        let mut rev_in_r = (input.reverb_send_r + dly_out_r * drse) * 0.25;
        rev_in_l = apply_sdg(rev_in_l, self.sc_env, fx.sidechain_dg_fx);
        rev_in_r = apply_sdg(rev_in_r, self.sc_env, fx.sidechain_dg_fx);
        let rev_fb = 0.55 + fx.reverb_decay.clamp(0.0, 1.0) * 0.37; // 0.55..=0.92
        let rev_damp = 0.28;

        let mut rev_l = 0.0_f32;
        let mut rev_r = 0.0_f32;
        for c in &mut self.combs_l {
            rev_l += c.process(rev_in_l, rev_fb, rev_damp);
        }
        for c in &mut self.combs_r {
            rev_r += c.process(rev_in_r, rev_fb, rev_damp);
        }
        for a in &mut self.allpasses_l {
            rev_l = a.process(rev_l);
        }
        for a in &mut self.allpasses_r {
            rev_r = a.process(rev_r);
        }
        let rev_mix = fx.reverb_level.clamp(0.0, 1.0);
        let rev_out_l = apply_sdg(rev_l * rev_mix * 0.45, self.sc_env, fx.sidechain_dg_fx);
        let rev_out_r = apply_sdg(rev_r * rev_mix * 0.45, self.sc_env, fx.sidechain_dg_fx);

        // 4.5. Pre-allocated Transition Looper / Freeze Buffer (post-sends, pre-Master DJ Stage)
        let pre_loop_l = dry_l + dly_out_l + rev_out_l;
        let pre_loop_r = dry_r + dly_out_r + rev_out_r;
        if self.looper_retrigger_pending {
            self.looper_retrigger_pending = false;
            if self.looper.is_frozen() {
                let unfrozen = TransitionLooperParams {
                    frozen: false,
                    ..*looper_params
                };
                let _ = self.looper.process_frame(pre_loop_l, pre_loop_r, &unfrozen, bpm);
            }
        }
        let (loop_l, loop_r) = self.looper.process_frame(
            pre_loop_l,
            pre_loop_r,
            looper_params,
            bpm,
        );

        // 5. Master DJ Stage (Isolator, bipolar HPF/LPF, Punch-in & Release FX) + limiter
        let (dj_l, dj_r) = self.dj_stage.process_frame(
            loop_l,
            loop_r,
            dj,
            bpm,
        );
        let master = fx.master_volume.clamp(0.0, 1.5);
        let left = (dj_l * master).tanh();
        let right = (dj_r * master).tanh();

        // 6. 3-band LR4 (24 dB/oct) energy split for live DJ metering (Low <200 Hz, Mid, High >2.5 kHz)
        let mono = 0.5 * (left + right);
        let (m_low, m_rest) = self.meter_low.split(mono, 200.0, self.sample_rate);
        let (m_mid, m_high) = self.meter_mid.split(m_rest, 2_500.0, self.sample_rate);
        let band_low = m_low.abs();
        let band_mid = m_mid.abs();
        let band_high = m_high.abs();

        FxOutput {
            left,
            right,
            sidechain_gain,
            band_low,
            band_mid,
            band_high,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sidechain_ducks_bass_when_bd_envelope_hits_and_recovers() {
        let sr = 48_000.0;
        let mut bus = FxBus::new(sr);
        let mut fx = FxParams::default();
        fx.overdrive_drive = 0.0;
        fx.delay_level = 0.0;
        fx.reverb_level = 0.0;
        fx.sidechain_depth = 0.9;
        fx.sidechain_dg_bass = 0.9;
        fx.sidechain_release = 0.2;
        fx.master_volume = 1.0;

        // Baseline without kick
        let clean = bus.process_frame(
            FxInput { bass: 0.6, sidechain_key: 0.0, ..Default::default() },
            &fx,
            120.0,
        );
        assert!((clean.sidechain_gain - 1.0).abs() < 0.01);

        // Kick hits -> sidechain gain must drop significantly
        let mut min_gain = 1.0_f32;
        for _ in 0..400 {
            let out = bus.process_frame(
                FxInput { bass: 0.6, sidechain_key: 1.0, ..Default::default() },
                &fx,
                120.0,
            );
            min_gain = min_gain.min(out.sidechain_gain);
        }
        assert!(min_gain < 0.45, "Expected strong ducking, got min_gain {min_gain}");

        // Release -> recovers near 1.0
        let mut end_gain = 0.0_f32;
        for _ in 0..30_000 {
            end_gain = bus.process_frame(
                FxInput { bass: 0.6, sidechain_key: 0.0, ..Default::default() },
                &fx,
                120.0,
            ).sidechain_gain;
        }
        assert!(end_gain > 0.95, "Expected recovery near 1.0, got {end_gain}");
    }

    #[test]
    fn tempo_synced_delay_echoes_impulse_at_expected_offset() {
        let sr = 48_000.0;
        let mut bus = FxBus::new(sr);
        let mut fx = FxParams::default();
        fx.overdrive_drive = 0.0;
        fx.reverb_level = 0.0;
        fx.delay_level = 0.8;
        fx.delay_sync = true;
        fx.delay_division = 6; // 1_8 at 120 BPM = 0.25s = 12,000 samples
        fx.delay_time_steps = 2.0;
        fx.delay_feedback = 0.5;
        fx.master_volume = 1.0;

        // Feed impulse into delay send at sample 0
        bus.process_frame(
            FxInput { delay_send_l: 1.0, delay_send_r: 1.0, ..Default::default() },
            &fx,
            120.0,
        );

        let mut max_early = 0.0_f32;
        let mut max_around_echo = 0.0_f32;
        for n in 1..14_000 {
            let out = bus.process_frame(FxInput::default(), &fx, 120.0);
            assert!(out.left.is_finite() && out.right.is_finite());
            if n < 10_000 {
                max_early = max_early.max(out.left.abs());
            } else if (11_980..=12_020).contains(&n) {
                max_around_echo = max_around_echo.max(out.left.abs());
            }
        }
        assert!(max_early < 1e-4, "No echo expected before delay time, got {max_early}");
        assert!(max_around_echo > 0.3, "Expected clear echo at 12,000 samples, got {max_around_echo}");
    }

    #[test]
    fn reverb_produces_stereo_tail_and_stays_finite() {
        let sr = 48_000.0;
        let mut bus = FxBus::new(sr);
        let mut fx = FxParams::default();
        fx.overdrive_drive = 0.0;
        fx.delay_level = 0.0;
        fx.reverb_level = 0.9;
        fx.reverb_decay = 0.7;
        fx.master_volume = 1.0;

        bus.process_frame(
            FxInput { reverb_send_l: 1.0, reverb_send_r: 1.0, ..Default::default() },
            &fx,
            120.0,
        );

        let mut tail_energy = 0.0_f32;
        let mut stereo_diff = 0.0_f32;
        for _ in 0..24_000 {
            let out = bus.process_frame(FxInput::default(), &fx, 120.0);
            assert!(out.left.is_finite() && out.right.is_finite());
            tail_energy += out.left * out.left + out.right * out.right;
            stereo_diff += (out.left - out.right).abs();
        }
        assert!(tail_energy > 0.01, "Reverb should produce measurable tail");
        assert!(stereo_diff > 0.05, "Reverb should create stereo width");
    }

    #[test]
    fn overdrive_boosts_harmonics_and_remains_bounded() {
        let sr = 48_000.0;
        let mut clean_bus = FxBus::new(sr);
        let mut driven_bus = FxBus::new(sr);

        let mut fx_clean = FxParams::default();
        fx_clean.overdrive_drive = 0.0;
        fx_clean.delay_level = 0.0;
        fx_clean.reverb_level = 0.0;
        fx_clean.master_volume = 1.0;

        let mut fx_driven = fx_clean;
        fx_driven.overdrive_drive = 1.0;

        let mut diff = 0.0_f32;
        for n in 0..1_000 {
            let s = (n as f32 * 0.05).sin() * 0.35;
            let a = clean_bus.process_frame(FxInput { drums_l: s, drums_r: s, ..Default::default() }, &fx_clean, 120.0);
            let b = driven_bus.process_frame(FxInput { drums_l: s, drums_r: s, ..Default::default() }, &fx_driven, 120.0);
            assert!(b.left.is_finite() && b.left.abs() <= 1.0);
            diff += (a.left - b.left).abs();
        }
        assert!(diff / 1000.0 > 0.05, "Overdrive should measurably saturate the signal");
    }

    #[test]
    fn sidechain_dg_and_time_ratio_shape_destination_gain() {
        let sr = 48_000.0;
        let mut ducked = FxBus::new(sr);
        let mut open = FxBus::new(sr);
        let mut fx = FxParams::default();
        fx.overdrive_drive = 0.0;
        fx.delay_level = 0.0;
        fx.reverb_level = 0.0;
        fx.sidechain_depth = 0.9;
        fx.sidechain_dg_bass = 0.9;
        fx.sidechain_time_ratio = 0.5;
        fx.master_volume = 1.0;

        let mut min_gain = 1.0_f32;
        for _ in 0..300 {
            min_gain = min_gain.min(
                ducked
                    .process_frame(
                        FxInput {
                            bass: 0.7,
                            sidechain_key: 1.0,
                            ..Default::default()
                        },
                        &fx,
                        120.0,
                    )
                    .sidechain_gain,
            );
        }
        assert!(min_gain < 0.4, "S.dG ducking should pull bass gain down, got {min_gain}");

        fx.sidechain_dg_bass = 0.0;
        fx.sidechain_depth = 0.0;
        let ungated = open.process_frame(
            FxInput {
                bass: 0.7,
                sidechain_key: 1.0,
                ..Default::default()
            },
            &fx,
            120.0,
        );
        assert!(ungated.left.abs() > 0.3, "S.dG OFF should leave bass open");
    }

    #[test]
    fn delay_sync_divisions_and_reverb_send_are_configurable() {
        let sr = 48_000.0;
        let mut fx = FxParams::default();
        fx.delay_sync = true;
        fx.delay_division = 0; // 1_32 at 120 BPM = 62.5 ms = 3000 samples
        let t = fx.delay_time_seconds(120.0);
        assert!((t - 0.0625).abs() < 0.002, "1_32 should be 62.5 ms, got {t}");
        fx.delay_division = 15; // 1_1 = 2.0 s at 120 BPM, clamped to 1.9
        assert!(fx.delay_time_seconds(120.0) <= 1.9);

        fx.delay_sync = false;
        fx.delay_time_ms = 180.0;
        assert!((fx.delay_time_seconds(90.0) - 0.180).abs() < 0.001);

        let mut bus_lo = FxBus::new(sr);
        let mut bus_hi = FxBus::new(sr);
        let mut fx_lo = FxParams::default();
        fx_lo.overdrive_drive = 0.0;
        fx_lo.delay_level = 0.8;
        fx_lo.delay_feedback = 0.2;
        fx_lo.delay_sync = true;
        fx_lo.delay_division = 6;
        fx_lo.reverb_level = 0.9;
        fx_lo.reverb_decay = 0.6;
        fx_lo.delay_reverb_send = 0.0;
        fx_lo.master_volume = 1.0;
        let mut fx_hi = fx_lo;
        fx_hi.delay_reverb_send = 1.0;

        bus_lo.process_frame(
            FxInput {
                delay_send_l: 1.0,
                delay_send_r: 1.0,
                ..Default::default()
            },
            &fx_lo,
            120.0,
        );
        bus_hi.process_frame(
            FxInput {
                delay_send_l: 1.0,
                delay_send_r: 1.0,
                ..Default::default()
            },
            &fx_hi,
            120.0,
        );
        let mut e_lo = 0.0_f32;
        let mut e_hi = 0.0_f32;
        for _ in 0..20_000 {
            let a = bus_lo.process_frame(FxInput::default(), &fx_lo, 120.0);
            let b = bus_hi.process_frame(FxInput::default(), &fx_hi, 120.0);
            e_lo += a.left * a.left + a.right * a.right;
            e_hi += b.left * b.left + b.right * b.right;
        }
        assert!(
            e_hi > e_lo * 1.05,
            "d.rSE=127 should feed more delay energy into reverb ({e_hi} vs {e_lo})"
        );
    }

    #[test]
    fn two_phase_sidechain_curve_ramps_depth_then_extends_sustain() {
        let sr = 48_000.0;
        let run_sc = |depth: f32| -> (f32, f32) {
            let mut bus = FxBus::new(sr);
            let mut fx = FxParams::default();
            fx.overdrive_drive = 0.0;
            fx.delay_level = 0.0;
            fx.reverb_level = 0.0;
            fx.sidechain_depth = depth;
            fx.sidechain_release = 0.2;
            fx.master_volume = 1.0;

            let mut min_gain = 1.0_f32;
            for _ in 0..400 {
                let out = bus.process_frame(
                    FxInput { bass: 0.6, sidechain_key: 1.0, ..Default::default() },
                    &fx,
                    120.0,
                );
                min_gain = min_gain.min(out.sidechain_gain);
            }
            // Measure gain 100ms (4800 samples) after kick key drops
            let mut gain_at_100ms = 1.0_f32;
            for _ in 0..4_800 {
                gain_at_100ms = bus.process_frame(
                    FxInput { bass: 0.6, sidechain_key: 0.0, ..Default::default() },
                    &fx,
                    120.0,
                ).sidechain_gain;
            }
            (min_gain, gain_at_100ms)
        };

        let (min_0, _) = run_sc(0.0);
        let (min_25, _) = run_sc(0.25);
        let (min_50, rel_50) = run_sc(0.5);
        let (min_100, rel_100) = run_sc(1.0);

        assert!((min_0 - 1.0).abs() < 0.01, "SC=0 should not duck, got {min_0}");
        assert!(
            min_25 < min_0 - 0.25 && min_50 < min_25 - 0.25,
            "Phase 1 (0.0..=0.5) must ramp depth 0..1: min_0={min_0}, min_25={min_25}, min_50={min_50}"
        );
        assert!(min_50 < 0.15, "SC=50 (0.5) should reach full duck depth, got {min_50}");
        assert!(
            (min_100 - min_50).abs() < 0.02,
            "Phase 2 (0.5..=1.0) must hold peak depth at 1.0: min_50={min_50}, min_100={min_100}"
        );
        assert!(
            rel_100 < rel_50 - 0.15,
            "Phase 2 (SC=100) must hold/sustain ducking noticeably longer than SC=50: rel_50={rel_50}, rel_100={rel_100}"
        );
    }
}
