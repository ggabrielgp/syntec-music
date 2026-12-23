use std::f32::consts::TAU;

use crate::params::{DrumTrack, DrumVoiceModel, DrumVoiceParams, KitParams, NUM_DRUM_TRACKS};

/// Fast deterministic xorshift32 PRNG for allocation-free, reproducible noise.
#[derive(Debug, Clone)]
pub struct WhiteNoise {
    state: u32,
}

impl WhiteNoise {
    pub fn new(seed: u32) -> Self {
        Self {
            state: if seed == 0 { 0x6D2B_79F5 } else { seed },
        }
    }

    #[inline]
    pub fn next_sample(&mut self) -> f32 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.state = x;
        // Map u32 to -1.0..=1.0
        (x as f32 / u32::MAX as f32) * 2.0 - 1.0
    }
}

/// Stable Chamberlin / Cytomic-style state-variable filter (LP, BP, HP).
#[derive(Debug, Clone, Default)]
pub struct SvfFilter {
    ic1eq: f32,
    ic2eq: f32,
}

impl SvfFilter {
    pub fn reset(&mut self) {
        self.ic1eq = 0.0;
        self.ic2eq = 0.0;
    }

    /// Returns `(lowpass, bandpass, highpass)` for a single input sample.
    #[inline]
    pub fn process(&mut self, input: f32, cutoff_hz: f32, q: f32, sample_rate: f32) -> (f32, f32, f32) {
        let fc = cutoff_hz.clamp(20.0, sample_rate * 0.45);
        let g = (std::f32::consts::PI * fc / sample_rate).tan();
        let k = 1.0 / q.clamp(0.5, 16.0);
        let a1 = 1.0 / (1.0 + g * (g + k));
        let a2 = g * a1;
        let a3 = g * a2;

        let v3 = input - self.ic2eq;
        let v1 = a1 * self.ic1eq + a2 * v3;
        let v2 = self.ic2eq + a2 * self.ic1eq + a3 * v3;

        self.ic1eq = 2.0 * v1 - self.ic1eq;
        self.ic2eq = 2.0 * v2 - self.ic2eq;

        // Guard against denormals
        if self.ic1eq.abs() < 1e-20 {
            self.ic1eq = 0.0;
        }
        if self.ic2eq.abs() < 1e-20 {
            self.ic2eq = 0.0;
        }

        let lp = v2;
        let bp = v1;
        let hp = input - k * v1 - v2;
        (lp, bp, hp)
    }
}

/// Output buses produced by a single frame of the 6-voice drum kit.
#[derive(Debug, Clone, Copy, Default)]
pub struct DrumBusOutput {
    pub dry_l: f32,
    pub dry_r: f32,
    pub delay_l: f32,
    pub delay_r: f32,
    pub reverb_l: f32,
    pub reverb_r: f32,
    /// Instantaneous BD envelope (0.0..=1.0) for sidechain keying.
    pub bd_env: f32,
}

#[derive(Debug, Clone)]
struct BassDrumVoice {
    active: bool,
    phase: f32,
    amp_env: f32,
    pitch_env: f32,
    click_env: f32,
    velocity: f32,
    noise: WhiteNoise,
    click_filter: SvfFilter,
}

impl BassDrumVoice {
    fn new() -> Self {
        Self {
            active: false,
            phase: 0.0,
            amp_env: 0.0,
            pitch_env: 0.0,
            click_env: 0.0,
            velocity: 1.0,
            noise: WhiteNoise::new(0xBD00_9090),
            click_filter: SvfFilter::default(),
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool) {
        self.active = true;
        self.phase = 0.0;
        self.amp_env = 1.0;
        self.pitch_env = 1.0;
        self.click_env = 1.0;
        self.velocity = (velocity.clamp(0.05, 1.0) * if accent { 1.25 } else { 1.0 }).min(1.35);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> (f32, f32) {
        if !self.active {
            return (0.0, 0.0);
        }

        let (base_min, base_max, sweep_hz, sweep_ms, decay_min_s, decay_max_s, drive, click_gain) =
            match params.model {
                DrumVoiceModel::Tr909 => (42.0, 76.0, 290.0, 24.0, 0.09, 0.42, 1.65, 0.55),
                DrumVoiceModel::Tr808 => (36.0, 66.0, 180.0, 36.0, 0.16, 0.75, 1.35, 0.22),
                DrumVoiceModel::Tr606 => (48.0, 88.0, 240.0, 18.0, 0.07, 0.30, 1.50, 0.40),
            };

        let base_freq = base_min + params.tune.clamp(0.0, 1.0) * (base_max - base_min);
        let pitch_decay = (-1.0 / ((sweep_ms * 0.001) * sr)).exp();
        let decay_s = decay_min_s + params.decay.clamp(0.0, 1.0) * (decay_max_s - decay_min_s);
        let amp_decay = (-1.0 / (decay_s * sr)).exp();
        let click_decay = (-1.0 / (0.0045 * sr)).exp();

        let freq = base_freq + sweep_hz * self.pitch_env;
        self.phase += freq / sr;
        if self.phase >= 1.0 {
            self.phase -= 1.0;
        }

        let body = (self.phase * TAU).sin();
        let raw_click = self.noise.next_sample() * self.click_env;
        let (_, click_bp, _) = self.click_filter.process(
            raw_click,
            1200.0 + params.tone.clamp(0.0, 1.0) * 2600.0,
            1.4,
            sr,
        );
        let click = click_bp * click_gain * (0.35 + params.tone.clamp(0.0, 1.0) * 0.9);

        let env = self.amp_env;
        let sample = ((body * env + click) * drive * self.velocity).tanh() * 0.95;

        self.pitch_env *= pitch_decay;
        self.amp_env *= amp_decay;
        self.click_env *= click_decay;

        if self.amp_env < 1e-4 && self.click_env < 1e-4 {
            self.active = false;
            self.amp_env = 0.0;
        }
        (sample, env.clamp(0.0, 1.0))
    }
}

#[derive(Debug, Clone)]
struct SnareDrumVoice {
    active: bool,
    phase_a: f32,
    phase_b: f32,
    body_env: f32,
    noise_env: f32,
    velocity: f32,
    noise: WhiteNoise,
    noise_filter: SvfFilter,
}

impl SnareDrumVoice {
    fn new() -> Self {
        Self {
            active: false,
            phase_a: 0.0,
            phase_b: 0.0,
            body_env: 0.0,
            noise_env: 0.0,
            velocity: 1.0,
            noise: WhiteNoise::new(0x5D00_6060),
            noise_filter: SvfFilter::default(),
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool) {
        self.active = true;
        self.phase_a = 0.0;
        self.phase_b = 0.0;
        self.body_env = 1.0;
        self.noise_env = 1.0;
        self.velocity = (velocity.clamp(0.05, 1.0) * if accent { 1.22 } else { 1.0 }).min(1.3);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> f32 {
        if !self.active {
            return 0.0;
        }

        let tune = params.tune.clamp(0.0, 1.0);
        let tone = params.tone.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);

        let (f1, f2, body_ms, noise_min_s, noise_max_s, hp_hz) = match params.model {
            DrumVoiceModel::Tr606 => (195.0 + tune * 70.0, 345.0 + tune * 105.0, 58.0, 0.08, 0.34, 2100.0),
            DrumVoiceModel::Tr808 => (165.0 + tune * 55.0, 315.0 + tune * 85.0, 82.0, 0.11, 0.44, 1500.0),
            DrumVoiceModel::Tr909 => (185.0 + tune * 65.0, 330.0 + tune * 90.0, 70.0, 0.12, 0.48, 1750.0),
        };

        self.phase_a = (self.phase_a + f1 / sr) % 1.0;
        self.phase_b = (self.phase_b + f2 / sr) % 1.0;

        let body = ((self.phase_a * TAU).sin() * 0.65 + (self.phase_b * TAU).sin() * 0.35) * self.body_env;

        let raw_n = self.noise.next_sample();
        let (_, bp, hp) = self.noise_filter.process(raw_n, hp_hz + tone * 2200.0, 1.1, sr);
        let snappy = (hp * 0.65 + bp * 0.55) * self.noise_env * (0.35 + tone * 0.95);

        let body_mix = 1.0 - tone * 0.38;
        let out = ((body * body_mix + snappy * 0.85) * 1.25 * self.velocity).tanh() * 0.85;

        self.body_env *= (-1.0 / ((body_ms * 0.001) * sr)).exp();
        let noise_s = noise_min_s + decay * (noise_max_s - noise_min_s);
        self.noise_env *= (-1.0 / (noise_s * sr)).exp();

        if self.body_env < 1e-4 && self.noise_env < 1e-4 {
            self.active = false;
        }
        out
    }
}

#[derive(Debug, Clone)]
struct TomVoice {
    active: bool,
    phase: f32,
    amp_env: f32,
    pitch_env: f32,
    velocity: f32,
    noise: WhiteNoise,
}

impl TomVoice {
    fn new() -> Self {
        Self {
            active: false,
            phase: 0.0,
            amp_env: 0.0,
            pitch_env: 0.0,
            velocity: 1.0,
            noise: WhiteNoise::new(0x7011_8080),
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool) {
        self.active = true;
        self.phase = 0.0;
        self.amp_env = 1.0;
        self.pitch_env = 1.0;
        self.velocity = (velocity.clamp(0.05, 1.0) * if accent { 1.2 } else { 1.0 }).min(1.25);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> f32 {
        if !self.active {
            return 0.0;
        }
        let tune = params.tune.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);
        let tone = params.tone.clamp(0.0, 1.0);

        let (min_hz, max_hz, min_s, max_s) = match params.model {
            DrumVoiceModel::Tr808 => (78.0, 210.0, 0.14, 0.58),
            DrumVoiceModel::Tr606 => (92.0, 240.0, 0.11, 0.42),
            DrumVoiceModel::Tr909 => (84.0, 225.0, 0.13, 0.50),
        };

        let base_hz = min_hz + tune * (max_hz - min_hz);
        let freq = base_hz * (1.0 + 0.58 * self.pitch_env);
        self.phase = (self.phase + freq / sr) % 1.0;

        let sine = (self.phase * TAU).sin();
        let transient = self.noise.next_sample() * self.pitch_env * self.pitch_env * 0.25 * tone;
        let out = ((sine * self.amp_env + transient) * 1.15 * self.velocity).tanh() * 0.85;

        self.pitch_env *= (-1.0 / (0.032 * sr)).exp();
        let decay_s = min_s + decay * (max_s - min_s);
        self.amp_env *= (-1.0 / (decay_s * sr)).exp();

        if self.amp_env < 1e-4 {
            self.active = false;
        }
        out
    }
}

#[derive(Debug, Clone)]
struct HandClapVoice {
    active: bool,
    elapsed_samples: usize,
    tail_env: f32,
    velocity: f32,
    noise: WhiteNoise,
    bp_filter: SvfFilter,
    hp_filter: SvfFilter,
}

impl HandClapVoice {
    fn new() -> Self {
        Self {
            active: false,
            elapsed_samples: 0,
            tail_env: 0.0,
            velocity: 1.0,
            noise: WhiteNoise::new(0xC1A9_8080),
            bp_filter: SvfFilter::default(),
            hp_filter: SvfFilter::default(),
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool) {
        self.active = true;
        self.elapsed_samples = 0;
        self.tail_env = 1.0;
        self.velocity = (velocity.clamp(0.05, 1.0) * if accent { 1.25 } else { 1.0 }).min(1.3);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> f32 {
        if !self.active {
            return 0.0;
        }

        let t_ms = (self.elapsed_samples as f32 / sr) * 1000.0;
        self.elapsed_samples += 1;

        let tone = params.tone.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);
        let tune = params.tune.clamp(0.0, 1.0);

        // Classic 808 3-burst clap + diffused tail (10.5 ms spacing)
        let burst_spacing_ms = match params.model {
            DrumVoiceModel::Tr808 => 10.5,
            DrumVoiceModel::Tr909 => 9.0,
            DrumVoiceModel::Tr606 => 7.0,
        };

        let burst_env = if t_ms < burst_spacing_ms * 3.0 {
            let local_ms = t_ms % burst_spacing_ms;
            (-local_ms / 2.8).exp()
        } else {
            let tail_ms = t_ms - burst_spacing_ms * 3.0;
            let tail_tau_ms = 55.0 + decay * 240.0;
            self.tail_env = (-tail_ms / tail_tau_ms).exp();
            self.tail_env * 0.85
        };

        let raw = self.noise.next_sample();
        let center_hz = 900.0 + tune * 900.0 + tone * 500.0;
        let (_, bp, _) = self.bp_filter.process(raw, center_hz, 2.1 + tone * 1.4, sr);
        let (_, _, hp) = self.hp_filter.process(bp, 420.0, 0.8, sr);

        let out = (hp * burst_env * 1.9 * self.velocity).tanh() * 0.82;

        if t_ms >= burst_spacing_ms * 3.0 && self.tail_env < 1e-4 {
            self.active = false;
        }
        out
    }
}

/// Roland 606/808 metallic 6-oscillator cluster hi-hat (used for both CH and OH).
#[derive(Debug, Clone)]
struct HiHatVoice {
    active: bool,
    phases: [f32; 6],
    amp_env: f32,
    choke_gain: f32,
    choking: bool,
    velocity: f32,
    noise: WhiteNoise,
    bp_filter: SvfFilter,
    hp_filter: SvfFilter,
    is_open: bool,
}

impl HiHatVoice {
    // Classic TR-808/606 metallic square-wave cluster ratios (Hz)
    const METAL_FREQS: [f32; 6] = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

    fn new(is_open: bool) -> Self {
        Self {
            active: false,
            phases: [0.0; 6],
            amp_env: 0.0,
            choke_gain: 1.0,
            choking: false,
            velocity: 1.0,
            noise: WhiteNoise::new(if is_open { 0x0404_6060 } else { 0xC4C4_6060 }),
            bp_filter: SvfFilter::default(),
            hp_filter: SvfFilter::default(),
            is_open,
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool) {
        self.active = true;
        self.amp_env = 1.0;
        self.choke_gain = 1.0;
        self.choking = false;
        self.velocity = (velocity.clamp(0.05, 1.0) * if accent { 1.22 } else { 1.0 }).min(1.3);
    }

    fn choke(&mut self) {
        if self.active {
            self.choking = true;
        }
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> f32 {
        if !self.active {
            return 0.0;
        }

        let tune_scale = 0.72 + params.tune.clamp(0.0, 1.0) * 0.65;
        let tone = params.tone.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);

        let mut metal = 0.0_f32;
        for (i, &base_f) in Self::METAL_FREQS.iter().enumerate() {
            let f = base_f * tune_scale;
            self.phases[i] = (self.phases[i] + f / sr) % 1.0;
            metal += if self.phases[i] < 0.5 { 1.0 } else { -1.0 };
        }
        metal /= 6.0;

        let air = self.noise.next_sample() * 0.35;
        let combined = metal * 0.85 + air;

        let bp_hz = 6400.0 + tone * 4200.0;
        let (_, bp, _) = self.bp_filter.process(combined, bp_hz, 2.2, sr);
        let (_, _, hp) = self.hp_filter.process(bp + combined * 0.25, 4800.0 + tone * 2600.0, 0.9, sr);

        let (min_s, max_s) = if self.is_open {
            (0.10, 0.52)
        } else {
            (0.016, 0.13)
        };
        let decay_s = min_s + decay * (max_s - min_s);
        let env_coeff = (-1.0 / (decay_s * sr)).exp();

        if self.choking {
            // Fast 3 ms choke fade-out
            self.choke_gain *= (-1.0 / (0.003 * sr)).exp();
        }

        let out = (hp * self.amp_env * self.choke_gain * 1.45 * self.velocity).tanh() * 0.72;
        self.amp_env *= env_coeff;

        if self.amp_env * self.choke_gain < 1e-4 {
            self.active = false;
            self.choking = false;
        }
        out
    }
}

/// Complete 6-voice TR rhythm synth bank (BD, SD, TOM, HC, CH, OH) with CH->OH choke.
pub struct DrumKit {
    bd: BassDrumVoice,
    sd: SnareDrumVoice,
    tom: TomVoice,
    hc: HandClapVoice,
    ch: HiHatVoice,
    oh: HiHatVoice,
}

impl Default for DrumKit {
    fn default() -> Self {
        Self::new()
    }
}

impl DrumKit {
    pub fn new() -> Self {
        Self {
            bd: BassDrumVoice::new(),
            sd: SnareDrumVoice::new(),
            tom: TomVoice::new(),
            hc: HandClapVoice::new(),
            ch: HiHatVoice::new(false),
            oh: HiHatVoice::new(true),
        }
    }

    pub fn trigger(&mut self, track: DrumTrack, velocity: f32, accent: bool, kit: &KitParams) {
        if kit.voices[track.index()].muted {
            return;
        }
        match track {
            DrumTrack::Bd => self.bd.trigger(velocity, accent),
            DrumTrack::Sd => self.sd.trigger(velocity, accent),
            DrumTrack::Tom => self.tom.trigger(velocity, accent),
            DrumTrack::Hc => self.hc.trigger(velocity, accent),
            DrumTrack::Ch => {
                // Authentic TR hi-hat choke: closed hat chokes open hat
                self.oh.choke();
                self.ch.trigger(velocity, accent);
            }
            DrumTrack::Oh => self.oh.trigger(velocity, accent),
        }
    }

    pub fn process_frame(&mut self, kit: &KitParams, sample_rate: f32) -> DrumBusOutput {
        let mut out = DrumBusOutput::default();

        let (bd_sample, bd_env) = self.bd.process(&kit.voices[DrumTrack::Bd.index()], sample_rate);
        out.bd_env = if kit.voices[DrumTrack::Bd.index()].muted {
            0.0
        } else {
            bd_env * kit.voices[DrumTrack::Bd.index()].level
        };

        let samples: [f32; NUM_DRUM_TRACKS] = [
            bd_sample,
            self.sd.process(&kit.voices[DrumTrack::Sd.index()], sample_rate),
            self.tom.process(&kit.voices[DrumTrack::Tom.index()], sample_rate),
            self.hc.process(&kit.voices[DrumTrack::Hc.index()], sample_rate),
            self.ch.process(&kit.voices[DrumTrack::Ch.index()], sample_rate),
            self.oh.process(&kit.voices[DrumTrack::Oh.index()], sample_rate),
        ];

        for (idx, &raw) in samples.iter().enumerate() {
            let p = &kit.voices[idx];
            if p.muted || raw == 0.0 {
                continue;
            }
            let mono = raw * p.level.clamp(0.0, 1.5);
            // Constant-power pan (-1.0..=1.0)
            let pan_angle = (p.pan.clamp(-1.0, 1.0) * 0.5 + 0.5) * std::f32::consts::FRAC_PI_2;
            let l = mono * pan_angle.cos();
            let r = mono * pan_angle.sin();

            out.dry_l += l;
            out.dry_r += r;
            out.delay_l += l * p.delay_send.clamp(0.0, 1.0);
            out.delay_r += r * p.delay_send.clamp(0.0, 1.0);
            out.reverb_l += l * p.reverb_send.clamp(0.0, 1.0);
            out.reverb_r += r * p.reverb_send.clamp(0.0, 1.0);
        }

        out
    }

    pub fn oh_is_active(&self) -> bool {
        self.oh.active
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rms(samples: &[f32]) -> f32 {
        let sum: f32 = samples.iter().map(|s| s * s).sum();
        (sum / samples.len().max(1) as f32).sqrt()
    }

    #[test]
    fn all_six_drum_voices_produce_finite_audio_and_decay_cleanly() {
        let sr = 48_000.0;
        let kit_params = KitParams::default();

        for track in DrumTrack::ALL {
            let mut kit = DrumKit::new();
            kit.trigger(track, 0.9, false, &kit_params);

            let mut early = Vec::with_capacity(2_400);
            for _ in 0..2_400 {
                let out = kit.process_frame(&kit_params, sr);
                assert!(out.dry_l.is_finite() && out.dry_r.is_finite());
                early.push((out.dry_l + out.dry_r) * 0.5);
            }
            assert!(
                rms(&early) > 0.01,
                "track {track:?} should emit audible energy right after trigger"
            );

            // Advance 2.5 seconds to confirm decay to silence
            let mut late = Vec::with_capacity(2_400);
            for _ in 0..120_000 {
                kit.process_frame(&kit_params, sr);
            }
            for _ in 0..2_400 {
                let out = kit.process_frame(&kit_params, sr);
                late.push((out.dry_l + out.dry_r) * 0.5);
            }
            assert!(
                rms(&late) < 1e-3,
                "track {track:?} should decay cleanly to silence, got rms {}",
                rms(&late)
            );
        }
    }

    #[test]
    fn closed_hihat_chokes_open_hihat_within_a_few_milliseconds() {
        let sr = 48_000.0;
        let mut kit_params = KitParams::default();
        kit_params.voices[DrumTrack::Oh.index()].decay = 1.0; // long open hat
        kit_params.voices[DrumTrack::Ch.index()].level = 0.0; // mute CH audio to measure OH alone

        let mut kit = DrumKit::new();
        kit.trigger(DrumTrack::Oh, 1.0, false, &kit_params);
        for _ in 0..1_200 {
            kit.process_frame(&kit_params, sr);
        }
        assert!(kit.oh_is_active());

        // Trigger CH -> must choke OH rapidly (~3ms decay -> silent well within 30ms = 1440 samples)
        kit.trigger(DrumTrack::Ch, 1.0, false, &kit_params);
        for _ in 0..2_000 {
            kit.process_frame(&kit_params, sr);
        }
        assert!(
            !kit.oh_is_active(),
            "CH trigger must choke active OH voice"
        );
    }

    #[test]
    fn muted_drum_track_produces_silence() {
        let sr = 48_000.0;
        let mut kit_params = KitParams::default();
        kit_params.voices[DrumTrack::Bd.index()].muted = true;

        let mut kit = DrumKit::new();
        kit.trigger(DrumTrack::Bd, 1.0, true, &kit_params);
        let mut max_abs = 0.0_f32;
        for _ in 0..2_000 {
            let out = kit.process_frame(&kit_params, sr);
            max_abs = max_abs.max(out.dry_l.abs()).max(out.dry_r.abs());
        }
        assert_eq!(max_abs, 0.0);
    }

    #[test]
    fn bass_drum_emits_sidechain_envelope_on_trigger() {
        let sr = 48_000.0;
        let kit_params = KitParams::default();
        let mut kit = DrumKit::new();
        kit.trigger(DrumTrack::Bd, 1.0, true, &kit_params);
        let first = kit.process_frame(&kit_params, sr);
        assert!(first.bd_env > 0.5, "BD trigger should produce strong sidechain key envelope");
    }
}
