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

/// 2x-oversampled non-linear 4-pole diode/ladder resonant low-pass filter modeled for TB-303 acid squelch.
#[derive(Debug, Clone, Default)]
struct AcidLadderFilter {
    s1: f32,
    s2: f32,
    s3: f32,
    s4: f32,
}

impl AcidLadderFilter {
    #[inline]
    fn tick_once(&mut self, input: f32, cutoff_hz: f32, resonance: f32, sr: f32) -> f32 {
        let fc = cutoff_hz.clamp(35.0, sr * 0.42);
        let g = (PI * fc / sr).tan().min(0.95);
        // 303 diode-like feedback scaling (strong squelch without runaway blowup)
        let k = resonance.clamp(0.0, 0.98) * 3.85;

        // Passband compensation preserves bass punch under high resonance
        let comp = 1.0 + k * 0.28;
        let feedback = (self.s4 * k).tanh();
        let u = (input * comp - feedback).tanh();

        // 4 cascaded one-pole TPT-like stages with gentle diode asymmetry
        let a = g / (1.0 + g);
        self.s1 += a * (u - self.s1);
        self.s2 += a * (self.s1.tanh() - self.s2);
        self.s3 += a * (self.s2 - self.s3);
        self.s4 += a * (self.s3 - self.s4);

        // Denormal flush
        if self.s1.abs() < 1e-20 { self.s1 = 0.0; }
        if self.s2.abs() < 1e-20 { self.s2 = 0.0; }
        if self.s3.abs() < 1e-20 { self.s3 = 0.0; }
        if self.s4.abs() < 1e-20 { self.s4 = 0.0; }

        self.s4
    }

    #[inline]
    fn process(&mut self, input: f32, cutoff_hz: f32, resonance: f32, sr: f32) -> f32 {
        let os_sr = sr * 2.0;
        let _ = self.tick_once(input, cutoff_hz, resonance, os_sr);
        self.tick_once(input, cutoff_hz, resonance, os_sr)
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
    filter: AcidLadderFilter,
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
            filter: AcidLadderFilter::default(),
        }
    }

    /// Triggers a new TB-303 note.
    /// When `slide` is true and a previous note is still sounding, pitch glides smoothly
    /// (~60ms RC curve) without re-attacking the envelopes (authentic 303 legato slide).
    pub fn note_on(&mut self, midi_note: u8, accent: bool, slide: bool) {
        let note_f = (midi_note as f32).clamp(12.0, 96.0);
        let legato_slide = slide && self.amp_env > 0.02;

        self.target_note = note_f;
        self.slide_active = legato_slide;
        if !legato_slide {
            self.current_note = note_f;
            self.filter_env = 1.0;
            if accent {
                // Accent capacitor stacks on rapid accented notes (303 "wow" gimmick)
                self.accent_env = (self.accent_env * 0.45 + 1.0).min(1.35);
            } else {
                self.accent_env *= 0.25;
            }
        }
        self.accented = accent;
        self.gate_open = true;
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

    pub fn process_frame(&mut self, params: &BassParams, sr: f32) -> BassOutput {
        if params.muted {
            // Still advance envelopes so unmuting doesn't freeze stale state
            self.advance_envelopes(params, sr);
            return BassOutput::default();
        }

        if self.amp_env <= 1e-5 && !self.gate_open {
            return BassOutput::default();
        }

        // Authentic TB-303 ~60 ms exponential pitch slide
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

        // PolyBLEP Sawtooth or slightly asymmetric 303 Square
        let raw_osc = match params.waveform {
            BassWaveform::Saw => {
                let mut saw = 2.0 * self.phase - 1.0;
                saw -= poly_blep(self.phase, dt);
                saw
            }
            BassWaveform::Square => {
                let duty = 0.48;
                let mut sq = if self.phase < duty { 1.0 } else { -1.0 };
                sq += poly_blep(self.phase, dt);
                let shifted = (self.phase + (1.0 - duty)) % 1.0;
                sq -= poly_blep(shifted, dt);
                sq * 0.88
            }
        };

        // Subtle DC-blocking high-pass (~24 Hz) like the 303 coupling capacitor
        let dc_r = 1.0 - (2.0 * PI * 24.0 / sr).min(0.1);
        let osc = raw_osc - self.dc_x1 + dc_r * self.dc_y1;
        self.dc_x1 = raw_osc;
        self.dc_y1 = osc;

        // Cutoff mapping (exponential 55 Hz .. 6500 Hz) + Env Mod + Accent sweep
        let base_cutoff = 55.0 * (120.0_f32).powf(params.cutoff.clamp(0.0, 1.0));
        let env_depth = params.env_mod.clamp(0.0, 1.0);
        let acc_amt = params.accent_amount.clamp(0.0, 1.0);
        let mod_octaves = self.filter_env * (0.4 + env_depth * 5.2)
            + self.accent_env * acc_amt * 2.6;
        let cutoff_hz = (base_cutoff * 2.0_f32.powf(mod_octaves)).clamp(45.0, 16_000.0);

        let filtered = self
            .filter
            .process(osc, cutoff_hz, params.resonance.clamp(0.0, 0.98), sr);

        // VCA + Accent boost + Integrated Bass Overdrive
        let accent_boost = 1.0 + self.accent_env * acc_amt * 0.45;
        let drive = 1.0 + params.overdrive.clamp(0.0, 1.0) * 5.5;
        let driven = (filtered * drive).tanh() / (1.0 + params.overdrive.clamp(0.0, 1.0) * 0.65);

        let dry = driven * self.amp_env * accent_boost * params.level.clamp(0.0, 1.5) * 0.85;

        self.advance_envelopes(params, sr);

        BassOutput {
            dry,
            delay_send: dry * params.delay_send.clamp(0.0, 1.0),
            reverb_send: dry * params.reverb_send.clamp(0.0, 1.0),
        }
    }

    fn advance_envelopes(&mut self, params: &BassParams, sr: f32) {
        // Click-free VCA attack (~2ms) and smooth release (~18ms)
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

        // Filter envelope decay (accented notes snap faster like real TB-303)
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

        // Accent circuit capacitor decay (~140 ms)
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

    #[test]
    fn saw_and_square_produce_finite_distinct_waveforms() {
        let sr = 48_000.0;
        let mut saw_params = BassParams::default();
        saw_params.waveform = BassWaveform::Saw;
        saw_params.cutoff = 0.7;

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
        assert!(diff_energy / 2048.0 > 0.02, "Saw and Square should differ audibly");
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

        // Slide up one octave to 48
        bass.note_on(48, false, true);
        for _ in 0..1_200 {
            // ~25 ms into 55 ms slide -> should be mid-glide between 36 and 48
            bass.process_frame(&params, sr);
        }
        let mid = bass.current_note_float();
        assert!(mid > 38.0 && mid < 46.5, "expected smooth glide between 36 and 48, got {mid}");

        // After ~350 ms should converge closely to 48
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
        let sr = 48_000.0;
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
