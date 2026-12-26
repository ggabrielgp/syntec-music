use crate::dj_fx::SvfFilter;
use crate::params::TransitionLooperParams;

/// Pre-allocated stereo circular freeze buffer inserted post-sends and pre-Master DJ Stage.
/// Zero heap allocations in `process_frame`.
pub struct TransitionLooper {
    sample_rate: f32,
    buf_l: Vec<f32>,
    buf_r: Vec<f32>,
    write_pos: usize,
    frozen: bool,
    loop_start: usize,
    loop_len: usize,
    loop_pos: usize,
    slew_wet: f32,
    wet_coeff: f32,
    slew_filter: f32,
    filter_coeff: f32,
    svf_l: SvfFilter,
    svf_r: SvfFilter,
}

impl TransitionLooper {
    pub fn new(sample_rate: f32) -> Self {
        let sr = sample_rate.max(8_000.0);
        let cap = ((sr * 6.0) as usize).max(4_096);
        let wet_coeff = 1.0 - (-1.0 / (0.010 * sr)).exp();
        let filter_coeff = 1.0 - (-1.0 / (0.008 * sr)).exp();
        Self {
            sample_rate: sr,
            buf_l: vec![0.0; cap],
            buf_r: vec![0.0; cap],
            write_pos: 0,
            frozen: false,
            loop_start: 0,
            loop_len: 0,
            loop_pos: 0,
            slew_wet: 0.0,
            wet_coeff,
            slew_filter: 0.0,
            filter_coeff,
            svf_l: SvfFilter::default(),
            svf_r: SvfFilter::default(),
        }
    }

    pub fn is_frozen(&self) -> bool {
        self.frozen
    }

    pub fn phase(&self) -> f32 {
        if !self.frozen || self.loop_len == 0 {
            0.0
        } else {
            (self.loop_pos as f32 / self.loop_len as f32).clamp(0.0, 0.999_999)
        }
    }

    pub fn reset(&mut self) {
        self.buf_l.fill(0.0);
        self.buf_r.fill(0.0);
        self.write_pos = 0;
        self.frozen = false;
        self.loop_start = 0;
        self.loop_len = 0;
        self.loop_pos = 0;
        self.slew_wet = 0.0;
        self.slew_filter = 0.0;
        self.svf_l.reset();
        self.svf_r.reset();
    }

    pub fn process_frame(
        &mut self,
        in_l: f32,
        in_r: f32,
        params: &TransitionLooperParams,
        bpm: f32,
    ) -> (f32, f32) {
        let buf_len = self.buf_l.len();

        // Handle freeze state transitions
        if params.frozen && !self.frozen {
            let bpm_c = bpm.clamp(40.0, 300.0);
            let beat_samples = (60.0 / bpm_c) * self.sample_rate;
            let bars = params.bars.clamp(1, 2) as f32;
            let max_len = buf_len.saturating_sub(4).max(64);
            let slice_len = ((bars * 4.0 * beat_samples).round() as usize).clamp(64, max_len);
            self.loop_len = slice_len;
            self.loop_start = (self.write_pos + buf_len - slice_len) % buf_len;
            self.loop_pos = 0;
            self.frozen = true;
            self.svf_l.reset();
            self.svf_r.reset();
        } else if !params.frozen && self.frozen {
            self.frozen = false;
        }

        // Smooth wet/dry crossfade (~10ms) and bipolar loop filter slew (~8ms)
        let target_wet = if self.frozen {
            params.mix.clamp(0.0, 1.0)
        } else {
            0.0
        };
        let next_wet = self.slew_wet + (target_wet - self.slew_wet) * self.wet_coeff;
        self.slew_wet = if (next_wet - target_wet).abs() < 1e-5 {
            target_wet
        } else {
            next_wet
        };

        let target_filter = if self.frozen {
            params.filter.clamp(-1.0, 1.0)
        } else {
            0.0
        };
        let next_filter = self.slew_filter + (target_filter - self.slew_filter) * self.filter_coeff;
        self.slew_filter = if (next_filter - target_filter).abs() < 1e-5 {
            target_filter
        } else {
            next_filter
        };

        // Unfrozen and completely faded out: keep recording live input and return bit-identical passthrough.
        if !self.frozen && self.slew_wet == 0.0 {
            self.buf_l[self.write_pos] = in_l;
            self.buf_r[self.write_pos] = in_r;
            self.write_pos = (self.write_pos + 1) % buf_len;
            return (in_l, in_r);
        }

        // Read locked loop slice with 4ms pre-roll wrap crossfade (zero clicks, constant energy)
        let len = self.loop_len.max(1);
        let idx = (self.loop_start + self.loop_pos) % buf_len;
        let mut loop_l = self.buf_l[idx];
        let mut loop_r = self.buf_r[idx];

        let max_preroll = buf_len.saturating_sub(len);
        let xfade = ((self.sample_rate * 0.004) as usize)
            .clamp(4, (len / 4).min(max_preroll).max(4));
        let rem = len.saturating_sub(self.loop_pos);
        if rem > 0 && rem <= xfade && max_preroll >= xfade {
            let pre_idx = (self.loop_start + buf_len - rem) % buf_len;
            let t = (xfade - rem) as f32 / xfade as f32;
            loop_l = loop_l * (1.0 - t) + self.buf_l[pre_idx] * t;
            loop_r = loop_r * (1.0 - t) + self.buf_r[pre_idx] * t;
        }

        self.loop_pos = (self.loop_pos + 1) % len;

        // Apply bipolar TPT/ZDF SVF filter ONLY to the frozen loop signal
        if self.slew_filter.abs() >= 1e-4 {
            let amt = self.slew_filter.abs();
            let blend = (amt / 0.03).clamp(0.0, 1.0);
            if self.slew_filter < 0.0 {
                let cutoff = 18_000.0 * (85.0_f32 / 18_000.0).powf(amt);
                let (lp_l, _, _) = self.svf_l.process(loop_l, cutoff, 0.707, self.sample_rate);
                let (lp_r, _, _) = self.svf_r.process(loop_r, cutoff, 0.707, self.sample_rate);
                loop_l = loop_l * (1.0 - blend) + lp_l * blend;
                loop_r = loop_r * (1.0 - blend) + lp_r * blend;
            } else {
                let cutoff = 30.0 * (7_500.0_f32 / 30.0).powf(amt);
                let (_, _, hp_l) = self.svf_l.process(loop_l, cutoff, 0.707, self.sample_rate);
                let (_, _, hp_r) = self.svf_r.process(loop_r, cutoff, 0.707, self.sample_rate);
                loop_l = loop_l * (1.0 - blend) + hp_l * blend;
                loop_r = loop_r * (1.0 - blend) + hp_r * blend;
            }
        } else {
            let _ = self.svf_l.process(loop_l, 18_000.0, 0.707, self.sample_rate);
            let _ = self.svf_r.process(loop_r, 18_000.0, 0.707, self.sample_rate);
        }

        let w = self.slew_wet;
        (in_l * (1.0 - w) + loop_l * w, in_r * (1.0 - w) + loop_r * w)
    }
}

#[cfg(test)]
mod tests {
    use std::f32::consts::PI;

    use super::*;

    #[test]
    fn unfrozen_looper_is_strictly_bit_identical() {
        let mut looper = TransitionLooper::new(48_000.0);
        let params = TransitionLooperParams::default();
        for i in 0..2_000 {
            let x = (i as f32 * 0.031).sin() * 0.65;
            let y = (i as f32 * 0.047).cos() * 0.55;
            let (l, r) = looper.process_frame(x, y, &params, 128.0);
            assert_eq!(l, x);
            assert_eq!(r, y);
        }
        assert!(!looper.is_frozen());
        assert_eq!(looper.phase(), 0.0);
    }

    #[test]
    fn freeze_captures_one_bar_and_two_bar_lengths_and_loops_with_silence_input() {
        let sr = 48_000.0;
        let bpm = 120.0; // 1 beat = 0.5s = 24,000 samples; 1 bar = 96,000; 2 bars = 192,000

        for bars in [1_u8, 2_u8] {
            let mut looper = TransitionLooper::new(sr);
            let mut params = TransitionLooperParams {
                frozen: false,
                bars,
                mix: 1.0,
                filter: 0.0,
            };
            let bar_samples = (bars as usize) * 4 * 24_000;
            for i in 0..(bar_samples + 1_000) {
                let s = (2.0 * PI * 220.0 * i as f32 / sr).sin() * 0.5;
                looper.process_frame(s, -s, &params, bpm);
            }

            params.frozen = true;
            // First frozen frame locks exact bar length
            looper.process_frame(0.0, 0.0, &params, bpm);
            assert!(looper.is_frozen());
            assert_eq!(looper.loop_len, bar_samples);

            // Feed pure silence for a full bar + quarter; frozen output must stay loud & phase wraps cleanly
            let mut rms_sq = 0.0_f64;
            let mut saw_high_phase = false;
            let mut max_delta = 0.0_f32;
            let mut prev = 0.0_f32;
            let total = bar_samples + 24_000;
            for i in 0..total {
                let (l, r) = looper.process_frame(0.0, 0.0, &params, bpm);
                assert!(l.is_finite() && r.is_finite());
                if i > 2_000 {
                    rms_sq += (l as f64) * (l as f64);
                    max_delta = max_delta.max((l - prev).abs());
                }
                prev = l;
                if looper.phase() > 0.9 {
                    saw_high_phase = true;
                }
            }
            let rms = (rms_sq / (total - 2_000) as f64).sqrt();
            assert!(rms > 0.2, "frozen {bars}-bar loop went silent: rms={rms}");
            assert!(saw_high_phase, "phase should progress through the loop slice");
            assert!(
                max_delta < 0.08,
                "wrap crossfade should stay click-free for {bars} bars, max_delta={max_delta}"
            );
        }
    }

    #[test]
    fn looper_filter_shapes_frozen_loop_and_mix_blends_live_vs_loop() {
        let sr = 48_000.0;
        let bpm = 120.0;
        let mut looper = TransitionLooper::new(sr);
        let mut params = TransitionLooperParams {
            frozen: false,
            bars: 1,
            mix: 1.0,
            filter: 0.0,
        };
        // Record 1 full bar (96,000 samples at 120 BPM / 48 kHz) of a 4 kHz tone
        for i in 0..96_000 {
            let s = (2.0 * PI * 4_000.0 * i as f32 / sr).sin() * 0.6;
            looper.process_frame(s, s, &params, bpm);
        }

        // Freeze with flat filter first
        params.frozen = true;
        let mut flat_sq = 0.0_f64;
        for i in 0..8_000 {
            let (l, _) = looper.process_frame(0.0, 0.0, &params, bpm);
            if i > 2_000 {
                flat_sq += (l as f64) * (l as f64);
            }
        }
        let flat_rms = (flat_sq / 6_000.0).sqrt();

        // Sweep LPF all the way down -> must strongly attenuate 4 kHz
        params.filter = -0.9;
        let mut lpf_sq = 0.0_f64;
        for i in 0..10_000 {
            let (l, _) = looper.process_frame(0.0, 0.0, &params, bpm);
            if i > 4_000 {
                lpf_sq += (l as f64) * (l as f64);
            }
        }
        let lpf_rms = (lpf_sq / 6_000.0).sqrt();
        assert!(
            lpf_rms < flat_rms * 0.15,
            "LPF should strongly cut 4 kHz loop (flat={flat_rms}, lpf={lpf_rms})"
        );

        // Live-only mix (0.0) passes incoming live signal transparently once slewed
        params.mix = 0.0;
        params.filter = 0.0;
        for _ in 0..8_000 {
            looper.process_frame(0.25, -0.25, &params, bpm);
        }
        let (ml, mr) = looper.process_frame(0.25, -0.25, &params, bpm);
        assert!((ml - 0.25).abs() < 1e-3 && (mr - (-0.25)).abs() < 1e-3);

        // Unfreezing settles back to exact bit-identical passthrough
        params.frozen = false;
        params.mix = 1.0;
        for _ in 0..8_000 {
            looper.process_frame(0.11, -0.17, &params, bpm);
        }
        let (ul, ur) = looper.process_frame(0.1234, -0.5678, &params, bpm);
        assert_eq!(ul, 0.1234);
        assert_eq!(ur, -0.5678);
    }
}
