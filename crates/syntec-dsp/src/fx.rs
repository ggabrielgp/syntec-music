use crate::params::FxParams;

/// Inputs to the master and send FX bus for a single frame.
#[derive(Debug, Clone, Copy, Default)]
pub struct FxInput {
    pub drums_l: f32,
    pub drums_r: f32,
    pub bass: f32,
    pub mix_in_l: f32,
    pub mix_in_r: f32,
    pub delay_send_l: f32,
    pub delay_send_r: f32,
    pub reverb_send_l: f32,
    pub reverb_send_r: f32,
    pub sidechain_key: f32,
}

/// Stereo output + telemetry from the FX bus.
#[derive(Debug, Clone, Copy, Default)]
pub struct FxOutput {
    pub left: f32,
    pub right: f32,
    pub sidechain_gain: f32,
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
    // Sidechain envelope follower
    sc_env: f32,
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
        }
    }

    pub fn reset(&mut self) {
        self.sc_env = 0.0;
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
        // 1. Sidechain envelope follower keyed from selected rhythm source (`SŹSr`)
        let key = input.sidechain_key.clamp(0.0, 1.0);
        if key > self.sc_env {
            let atk = 1.0 - (-1.0 / (0.002 * self.sample_rate)).exp();
            self.sc_env += (key - self.sc_env) * atk;
        } else {
            let rel_s = 0.045 + fx.sidechain_release.clamp(0.0, 1.0) * 0.42;
            let rel = (-1.0 / (rel_s * self.sample_rate)).exp();
            self.sc_env = key + (self.sc_env - key) * rel;
        }
        let sc_depth = fx.sidechain_depth.clamp(0.0, 1.0);
        let sidechain_gain = (1.0 - self.sc_env * sc_depth * 0.85).clamp(0.12, 1.0);

        // Apply sidechain ducking to the TB-303 bass and optionally MIX IN external audio
        let ducked_bass = input.bass * sidechain_gain;
        let mix_gain = fx.mix_in_level.clamp(0.0, 1.5)
            * if fx.mix_in_sidechain { sidechain_gain } else { 1.0 };

        // 2. Dry sum + Master Overdrive with tone filter
        let mut dry_l = input.drums_l + ducked_bass + input.mix_in_l * mix_gain;
        let mut dry_r = input.drums_r + ducked_bass + input.mix_in_r * mix_gain;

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

        // 3. Tempo-Synced Stereo Ping-Pong Delay
        let sixteenth_s = 60.0 / bpm.clamp(40.0, 300.0) / 4.0;
        let delay_s = (sixteenth_s * fx.delay_time_steps.clamp(0.5, 8.0)).clamp(0.02, 1.85);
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
        let dly_out_l = delayed_l * dly_mix;
        let dly_out_r = delayed_r * dly_mix;

        // 4. Stereo Freeverb / Schroeder Reverb
        let rev_in_l = (input.reverb_send_l + dly_out_l * 0.15) * 0.25;
        let rev_in_r = (input.reverb_send_r + dly_out_r * 0.15) * 0.25;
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
        let rev_out_l = rev_l * rev_mix * 0.45;
        let rev_out_r = rev_r * rev_mix * 0.45;

        // 5. Master volume + soft headroom limiter
        let master = fx.master_volume.clamp(0.0, 1.5);
        let left = ((dry_l + dly_out_l + rev_out_l) * master).tanh();
        let right = ((dry_r + dly_out_r + rev_out_r) * master).tanh();

        FxOutput {
            left,
            right,
            sidechain_gain,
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
        fx.delay_time_steps = 2.0; // at 120 BPM: 2 * 0.125s = 0.25s = 12,000 samples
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
}
