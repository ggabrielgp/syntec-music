use std::f32::consts::PI;

use crate::params::{BassParams, BassWaveform};

/// Output frame from the TB-303 bass synthesizer.
#[derive(Debug, Clone, Copy, Default)]
pub struct BassOutput {
    pub dry: f32,
    pub delay_send: f32,
    pub reverb_send: f32,
}

#[inline]
fn midi_to_hz(note: f32) -> f32 {
    440.0 * 2.0_f32.powf((note - 69.0) / 12.0)
}

#[inline]
fn poly_blep(t: f32, dt: f32) -> f32 {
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
fn polyblep_saw(phase: f32, dt: f32) -> f32 {
    let mut saw = 2.0 * phase - 1.0;
    saw -= poly_blep(phase, dt);
    saw
}

/// Authentic TB-303 square: derived from the sawtooth (saw minus half-cycle delayed saw),
/// then given a slight asymmetric nasal waveshape.
#[inline]
fn saw_derived_square(phase: f32, dt: f32) -> f32 {
    let saw = polyblep_saw(phase, dt);
    let delayed = (phase + 0.5) % 1.0;
    let saw_half = polyblep_saw(delayed, dt);
    let raw = (saw - saw_half) * 0.5;
    // Nasal 303 square: mild even-harmonic bias without collapsing into the saw.
    let biased = raw + 0.085 * raw * raw * raw.signum();
    (biased * 1.12).tanh() * 0.94
}

/// 2x-oversampled 3-pole (~18 dB/oct) diode ladder modeled on the TB-303.
/// High resonance naturally scoops the low end; feedback is tanh-limited so the
/// filter cannot runaway, NaN, or hard-clip at 44.1 / 48 kHz.
#[derive(Debug, Clone, Default)]
struct DiodeLadderFilter {
    s1: f32,
    s2: f32,
    s3: f32,
}

impl DiodeLadderFilter {
    #[inline]
    fn tick_once(&mut self, input: f32, cutoff_hz: f32, resonance: f32, sr: f32) -> f32 {
        let fc = cutoff_hz.clamp(35.0, sr * 0.42);
        let g = (PI * fc / sr).tan().min(0.92);
        let a = g / (1.0 + g);

        // Diode-ladder feedback: strong squelch, capped below runaway self-oscillation.
        let k = resonance.clamp(0.0, 0.98) * 4.35;
        let feedback = (self.s3 * k).tanh();
        let u = (input - feedback).tanh();

        // Three cascaded one-pole stages with gentle diode asymmetry (~18 dB/oct).
        self.s1 += a * ((u - 0.12 * u * u) - self.s1);
        self.s2 += a * (self.s1.tanh() - self.s2);
        self.s3 += a * (self.s2 - self.s3);

        if self.s1.abs() < 1e-20 {
            self.s1 = 0.0;
        }
        if self.s2.abs() < 1e-20 {
            self.s2 = 0.0;
        }
        if self.s3.abs() < 1e-20 {
            self.s3 = 0.0;
        }

        self.s3
    }

    #[inline]
    fn process(&mut self, input: f32, cutoff_hz: f32, resonance: f32, sr: f32) -> f32 {
        let os_sr = sr * 2.0;
        let _ = self.tick_once(input, cutoff_hz, resonance, os_sr);
        self.tick_once(input, cutoff_hz, resonance, os_sr)
    }

    #[cfg(test)]
    fn reset(&mut self) {
        self.s1 = 0.0;
        self.s2 = 0.0;
        self.s3 = 0.0;
    }
}

/// Real-time Roland TB-303 Acid Bass Synthesizer voice.
#[derive(Debug, Clone)]
pub struct Bass303 {
    phase: f32,
    current_note: f32,
    target_note: f32,
    slide_active: bool,
    gate_open: bool,
    accented: bool,
    amp_env: f32,
    filter_env: f32,
    accent_env: f32,
    dc_x1: f32,
    dc_y1: f32,
    filter: DiodeLadderFilter,
}

impl Default for Bass303 {
    fn default() -> Self {
        Self::new()
    }
}

impl Bass303 {
    pub fn new() -> Self {
        Self {
            phase: 0.0,
            current_note: 36.0,
            target_note: 36.0,
            slide_active: false,
            gate_open: false,
            accented: false,
            amp_env: 0.0,
            filter_env: 0.0,
            accent_env: 0.0,
            dc_x1: 0.0,
            dc_y1: 0.0,
            filter: DiodeLadderFilter::default(),
        }
    }

    /// Triggers a new TB-303 note.
    /// When `slide` is true and a previous note is still sounding, pitch glides smoothly
    /// (~60ms RC curve) without re-attacking the envelopes (authentic 303 legato slide).
    pub fn note_on(&mut self, midi_note: u8, accent: bool, slide: bool) {
        self.note_on_tied(midi_note, accent, slide, false);
    }

    /// `tie` holds the current envelopes (legato sustain) with an immediate pitch
    /// change and no slide. A tie on a silent voice falls back to a normal attack.
    pub fn note_on_tied(&mut self, midi_note: u8, accent: bool, slide: bool, tie: bool) {
        let note_f = (midi_note as f32).clamp(12.0, 96.0);
        if tie && self.is_sounding() {
            self.target_note = note_f;
            self.current_note = note_f;
            self.slide_active = false;
            self.gate_open = true;
            return;
        }

        let legato_slide = slide && self.amp_env > 0.02;

        self.target_note = note_f;
        self.slide_active = legato_slide;
        if !legato_slide {
            self.current_note = note_f;
            self.filter_env = 1.0;
            if accent {
                self.accent_env = (self.accent_env * 0.45 + 1.0).min(1.35);
            } else {
                self.accent_env *= 0.25;
            }
        }
        self.accented = accent;
        self.gate_open = true;
    }

    /// Continues the currently sounding note without retriggering envelopes.
    pub fn tie(&mut self) {
        if self.is_sounding() {
            self.gate_open = true;
            self.slide_active = false;
        }
    }

    pub fn note_off(&mut self) {
        self.gate_open = false;
    }

    pub fn current_note_float(&self) -> f32 {
        self.current_note
    }

    pub fn is_sounding(&self) -> bool {
        self.amp_env > 1e-4 || self.gate_open
    }

    pub fn filter_env(&self) -> f32 {
        self.filter_env
    }

    pub fn amp_env(&self) -> f32 {
        self.amp_env
    }

    pub fn process_frame(&mut self, params: &BassParams, sr: f32) -> BassOutput {
        self.process_frame_driven(params, sr, params.overdrive)
    }

    pub fn process_frame_driven(&mut self, params: &BassParams, sr: f32, od_drive: f32) -> BassOutput {
        if params.muted {
            self.advance_envelopes(params, sr);
            return BassOutput::default();
        }

        if self.amp_env <= 1e-5 && !self.gate_open {
            return BassOutput::default();
        }

        if self.slide_active {
            let slide_coeff = 1.0 - (-1.0 / (0.055 * sr)).exp();
            self.current_note += (self.target_note - self.current_note) * slide_coeff;
        } else {
            self.current_note = self.target_note;
        }

        let pitch_note = self.current_note + params.pitch_offset.clamp(-12.0, 12.0);
        let freq = midi_to_hz(pitch_note).clamp(24.0, sr * 0.40);
        let dt = freq / sr;

        self.phase += dt;
        if self.phase >= 1.0 {
            self.phase -= 1.0;
        }

        let raw_osc = match params.waveform {
            BassWaveform::Saw => polyblep_saw(self.phase, dt),
            BassWaveform::Square => saw_derived_square(self.phase, dt),
        };

        let dc_r = 1.0 - (2.0 * PI * 24.0 / sr).min(0.1);
        let osc = raw_osc - self.dc_x1 + dc_r * self.dc_y1;
        self.dc_x1 = raw_osc;
        self.dc_y1 = osc;

        let base_cutoff = 55.0 * (120.0_f32).powf(params.cutoff.clamp(0.0, 1.0));
        let env_depth = params.env_mod.clamp(0.0, 1.0);
        let acc_amt = params.accent_amount.clamp(0.0, 1.0);
        let mod_octaves = self.filter_env * (0.4 + env_depth * 5.2)
            + self.accent_env * acc_amt * 2.6;
        let cutoff_hz = (base_cutoff * 2.0_f32.powf(mod_octaves)).clamp(45.0, 16_000.0);

        let filtered = self
            .filter
            .process(osc, cutoff_hz, params.resonance.clamp(0.0, 0.98), sr);

        let accent_boost = 1.0 + self.accent_env * acc_amt * 0.45;
        // Internal 303 drive plus official T-8 Od.On / Od.Lv / Od.dr routing.
        let od_lv = if params.overdrive_send > 1e-4 {
            params.overdrive_send
        } else {
            params.overdrive
        }
        .clamp(0.0, 1.0);
        let circuit_drive = od_drive.clamp(0.0, 1.0);
        let drive_amt = if params.overdrive_on {
            (params.overdrive.clamp(0.0, 1.0) * 0.55 + circuit_drive * od_lv).clamp(0.0, 1.0)
        } else {
            params.overdrive.clamp(0.0, 1.0) * 0.35
        };
        let drive = 1.0 + drive_amt * 5.5;
        let driven = (filtered * drive).tanh() / (1.0 + drive_amt * 0.65);

        let dry = driven * self.amp_env * accent_boost * params.level.clamp(0.0, 1.5) * 0.85;

        self.advance_envelopes(params, sr);

        BassOutput {
            dry,
            delay_send: dry * params.delay_send.clamp(0.0, 1.0),
            reverb_send: dry * params.reverb_send.clamp(0.0, 1.0),
        }
    }

    fn advance_envelopes(&mut self, params: &BassParams, sr: f32) {
        if self.gate_open {
            let atk = 1.0 - (-1.0 / (0.002 * sr)).exp();
            self.amp_env += (1.0 - self.amp_env) * atk;
        } else {
            let rel = (-1.0 / (0.018 * sr)).exp();
            self.amp_env *= rel;
            if self.amp_env < 1e-5 {
                self.amp_env = 0.0;
            }
        }

        let normal_decay_s = 0.055 + params.decay.clamp(0.0, 1.0) * 0.85;
        let decay_s = if self.accented {
            normal_decay_s.min(0.18)
        } else {
            normal_decay_s
        };
        self.filter_env *= (-1.0 / (decay_s * sr)).exp();
        if self.filter_env < 1e-5 {
            self.filter_env = 0.0;
        }

        self.accent_env *= (-1.0 / (0.14 * sr)).exp();
        if self.accent_env < 1e-5 {
            self.accent_env = 0.0;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rms(buf: &[f32]) -> f32 {
        let s: f32 = buf.iter().map(|x| x * x).sum();
        (s / buf.len().max(1) as f32).sqrt()
    }

    fn goertzel_mag(buf: &[f32], freq: f32, sr: f32) -> f32 {
        let w = 2.0 * PI * freq / sr;
        let coeff = 2.0 * w.cos();
        let mut s1 = 0.0_f32;
        let mut s2 = 0.0_f32;
        for &x in buf {
            let s0 = x + coeff * s1 - s2;
            s2 = s1;
            s1 = s0;
        }
        let real = s1 - s2 * w.cos();
        let imag = s2 * w.sin();
        (real * real + imag * imag).sqrt() / buf.len().max(1) as f32
    }

    fn render_filter_sine(sr: f32, freq: f32, cutoff: f32, resonance: f32, n: usize) -> Vec<f32> {
        let mut f = DiodeLadderFilter::default();
        f.reset();
        let mut out = Vec::with_capacity(n);
        for i in 0..n {
            let x = (2.0 * PI * freq * i as f32 / sr).sin();
            out.push(f.process(x, cutoff, resonance, sr));
        }
        out.split_off(n / 4)
    }

    #[test]
    fn diode_ladder_is_approximately_18_db_per_octave() {
        for &sr in &[44_100.0_f32, 48_000.0] {
            let cutoff = 400.0;
            let r1 = render_filter_sine(sr, 800.0, cutoff, 0.08, 8_192);
            let r2 = render_filter_sine(sr, 1600.0, cutoff, 0.08, 8_192);
            let r3 = render_filter_sine(sr, 3200.0, cutoff, 0.08, 8_192);
            let m1 = goertzel_mag(&r1, 800.0, sr).max(1e-9);
            let m2 = goertzel_mag(&r2, 1600.0, sr).max(1e-9);
            let m3 = goertzel_mag(&r3, 3200.0, sr).max(1e-9);
            let slope_a = 20.0 * (m1 / m2).log10();
            let slope_b = 20.0 * (m2 / m3).log10();
            assert!(
                (12.0..24.0).contains(&slope_a) && (12.0..24.0).contains(&slope_b),
                "expected ~18 dB/oct diode ladder at {sr} Hz, got {slope_a:.2} then {slope_b:.2}"
            );
            // A 24 dB/oct ladder would sit nearer 24 dB; keep the measured slope closer to 18.
            assert!(
                slope_a < 22.5 && slope_b < 22.5,
                "slope too steep for 18 dB/oct diode ladder at {sr} Hz: {slope_a:.2}/{slope_b:.2}"
            );
        }
    }

    #[test]
    fn high_resonance_drops_diode_ladder_low_end() {
        for &sr in &[44_100.0_f32, 48_000.0] {
            let low = render_filter_sine(sr, 80.0, 900.0, 0.05, 8_192);
            let high_res = render_filter_sine(sr, 80.0, 900.0, 0.95, 8_192);
            let low_rms = rms(&low);
            let high_rms = rms(&high_res);
            assert!(
                high_rms < low_rms * 0.92,
                "303 diode ladder must lose low-end at high resonance ({sr} Hz): {high_rms} vs {low_rms}"
            );
        }
    }

    #[test]
    fn saw_and_square_produce_finite_distinct_waveforms() {
        for &sr in &[44_100.0_f32, 48_000.0] {
            let mut saw_params = BassParams::default();
            saw_params.waveform = BassWaveform::Saw;
            saw_params.cutoff = 0.85;
            saw_params.resonance = 0.15;
            saw_params.overdrive = 0.0;
            saw_params.overdrive_on = false;

            let mut sq_params = saw_params;
            sq_params.waveform = BassWaveform::Square;

            let mut b_saw = Bass303::new();
            let mut b_sq = Bass303::new();
            b_saw.note_on(36, false, false);
            b_sq.note_on(36, false, false);

            let mut saw_out = Vec::with_capacity(2_048);
            let mut sq_out = Vec::with_capacity(2_048);
            let mut diff_energy = 0.0_f32;
            for _ in 0..2_048 {
                let a = b_saw.process_frame(&saw_params, sr).dry;
                let b = b_sq.process_frame(&sq_params, sr).dry;
                assert!(a.is_finite() && b.is_finite());
                saw_out.push(a);
                sq_out.push(b);
                diff_energy += (a - b).abs();
            }
            assert!(rms(&saw_out) > 0.05);
            assert!(rms(&sq_out) > 0.05);
            assert!(
                diff_energy / 2048.0 > 0.02,
                "Saw and 303 square should differ audibly at {sr} Hz"
            );

            // Square derived from saw should have a stronger odd-harmonic / hollow spectrum:
            // compare even vs odd Goertzel bins around the fundamental.
            let f0 = midi_to_hz(36.0);
            let saw_odd = goertzel_mag(&saw_out, f0, sr) + goertzel_mag(&saw_out, f0 * 3.0, sr);
            let sq_odd = goertzel_mag(&sq_out, f0, sr) + goertzel_mag(&sq_out, f0 * 3.0, sr);
            let saw_even = goertzel_mag(&saw_out, f0 * 2.0, sr) + goertzel_mag(&saw_out, f0 * 4.0, sr);
            let sq_even = goertzel_mag(&sq_out, f0 * 2.0, sr) + goertzel_mag(&sq_out, f0 * 4.0, sr);
            let saw_ratio = saw_even / saw_odd.max(1e-9);
            let sq_ratio = sq_even / sq_odd.max(1e-9);
            assert!(
                sq_ratio < saw_ratio * 0.92,
                "303 square should be more hollow/odd-weighted than saw at {sr} Hz ({sq_ratio} vs {saw_ratio})"
            );
        }
    }

    #[test]
    fn square_is_asymmetric_and_clean_at_both_sample_rates() {
        for &sr in &[44_100.0_f32, 48_000.0] {
            let mut params = BassParams::default();
            params.waveform = BassWaveform::Square;
            params.cutoff = 0.95;
            params.resonance = 0.05;
            params.env_mod = 0.0;
            params.overdrive = 0.0;
            params.overdrive_on = false;
            let mut bass = Bass303::new();
            bass.note_on(48, false, false);
            let mut pos = 0.0_f32;
            let mut neg = 0.0_f32;
            for _ in 0..4_096 {
                let s = bass.process_frame(&params, sr).dry;
                assert!(s.is_finite());
                if s >= 0.0 {
                    pos += s;
                } else {
                    neg += -s;
                }
            }
            let asym = (pos - neg).abs() / (pos + neg).max(1e-9);
            assert!(asym > 0.01, "303 square should be slightly asymmetric at {sr} Hz, got {asym}");
        }
    }

    #[test]
    fn tie_holds_envelope_without_retrigger_or_slide() {
        let sr = 48_000.0;
        let params = BassParams::default();
        let mut bass = Bass303::new();
        bass.note_on(36, false, false);
        for _ in 0..2_000 {
            bass.process_frame(&params, sr);
        }
        let env_before = bass.filter_env();
        let amp_before = bass.amp_env();
        bass.note_on_tied(48, true, true, true);
        assert!((bass.current_note_float() - 48.0).abs() < 0.01, "tie jumps pitch immediately");
        bass.process_frame(&params, sr);
        assert!(
            bass.filter_env() <= env_before + 1e-4,
            "tie must not re-trigger the filter envelope"
        );
        assert!(bass.amp_env() > amp_before * 0.9, "tie keeps the VCA open");
        assert!((bass.current_note_float() - 48.0).abs() < 0.01);
    }

    #[test]
    fn slide_glides_pitch_smoothly_between_notes() {
        let sr = 48_000.0;
        let params = BassParams::default();
        let mut bass = Bass303::new();

        bass.note_on(36, false, false);
        for _ in 0..1_000 {
            bass.process_frame(&params, sr);
        }
        assert!((bass.current_note_float() - 36.0).abs() < 0.01);

        bass.note_on(48, false, true);
        for _ in 0..1_200 {
            bass.process_frame(&params, sr);
        }
        let mid = bass.current_note_float();
        assert!(mid > 38.0 && mid < 46.5, "expected smooth glide between 36 and 48, got {mid}");

        for _ in 0..16_000 {
            bass.process_frame(&params, sr);
        }
        assert!((bass.current_note_float() - 48.0).abs() < 0.15);
    }

    #[test]
    fn accent_increases_energy_over_normal_note() {
        let sr = 48_000.0;
        let mut params = BassParams::default();
        params.cutoff = 0.25;
        params.accent_amount = 0.9;

        let mut normal = Bass303::new();
        normal.note_on(36, false, false);
        let norm_buf: Vec<f32> = (0..3_000).map(|_| normal.process_frame(&params, sr).dry).collect();

        let mut accented = Bass303::new();
        accented.note_on(36, true, false);
        let acc_buf: Vec<f32> = (0..3_000).map(|_| accented.process_frame(&params, sr).dry).collect();

        assert!(
            rms(&acc_buf) > rms(&norm_buf) * 1.15,
            "Accented note RMS ({}) should noticeably exceed normal note RMS ({})",
            rms(&acc_buf),
            rms(&norm_buf)
        );
    }

    #[test]
    fn high_resonance_and_cutoff_stay_stable_and_finite() {
        for &sr in &[44_100.0_f32, 48_000.0] {
            let mut params = BassParams::default();
            params.cutoff = 1.0;
            params.resonance = 1.0;
            params.env_mod = 1.0;
            params.accent_amount = 1.0;
            params.overdrive = 1.0;

            let mut bass = Bass303::new();
            bass.note_on(60, true, false);
            for _ in 0..12_000 {
                let out = bass.process_frame(&params, sr);
                assert!(out.dry.is_finite() && out.dry.abs() < 4.0);
            }
        }
    }

    #[test]
    fn muted_bass_outputs_silence() {
        let sr = 48_000.0;
        let mut params = BassParams::default();
        params.muted = true;
        let mut bass = Bass303::new();
        bass.note_on(36, true, false);
        for _ in 0..1_000 {
            let out = bass.process_frame(&params, sr);
            assert_eq!(out.dry, 0.0);
        }
    }
}
