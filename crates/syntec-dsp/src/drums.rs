use std::f32::consts::TAU;

use crate::params::{
    DrumTrack, DrumVoiceModel, DrumVoiceParams, HcMode, KitParams, TomMode, NUM_DRUM_TRACKS,
};

#[inline]
fn poly_blep(t: f32, dt: f32) -> f32 {
    if dt <= 1e-8 {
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
fn polyblep_square(phase: f32, dt: f32) -> f32 {
    let mut sq = if phase < 0.5 { 1.0 } else { -1.0 };
    sq += poly_blep(phase, dt);
    let shifted = if phase >= 0.5 { phase - 0.5 } else { phase + 0.5 };
    sq -= poly_blep(shifted, dt);
    sq
}

/// Bridged-T resonator used by TR BD/SD/TOM bodies.
#[derive(Debug, Clone, Default)]
struct BridgedT {
    y1: f32,
    y2: f32,
}

impl BridgedT {
    fn reset(&mut self) {
        self.y1 = 0.0;
        self.y2 = 0.0;
    }

    fn ping(&mut self, amp: f32) {
        self.y1 += amp;
    }

    #[inline]
    fn process(&mut self, freq_hz: f32, radius: f32, sr: f32) -> f32 {
        let f = freq_hz.clamp(20.0, sr * 0.42);
        let r = radius.clamp(0.90, 0.9996);
        let coeff = 2.0 * r * (TAU * f / sr).cos();
        let y = coeff * self.y1 - r * r * self.y2;
        self.y2 = self.y1;
        self.y1 = y;
        if self.y1.abs() < 1e-20 {
            self.y1 = 0.0;
        }
        if self.y2.abs() < 1e-20 {
            self.y2 = 0.0;
        }
        y
    }
}

#[inline]
fn accent_scale(accent: bool, rhythm_accent: u8) -> f32 {
    if !accent || rhythm_accent == 0 {
        1.0
    } else {
        1.0 + (rhythm_accent.min(255) as f32 / 255.0) * 0.55
    }
}

#[inline]
fn apply_track_overdrive(raw: f32, params: &DrumVoiceParams, od_drive: f32) -> f32 {
    if !params.overdrive_on {
        return raw;
    }
    let lv = params.overdrive_send.clamp(0.0, 1.0);
    if lv <= 1e-4 && od_drive <= 1e-4 {
        return raw;
    }
    let d = 1.0 + od_drive.clamp(0.0, 1.0) * 7.2 + lv * 2.4;
    let wet = (raw * d).tanh() / (1.0 + od_drive.clamp(0.0, 1.0) * 0.55);
    raw * (1.0 - lv) + wet * lv
}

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
        (x as f32 / u32::MAX as f32) * 2.0 - 1.0
    }
}

/// Stable Cytomic-style state-variable filter (LP, BP, HP).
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
    /// Per-track envelopes (0.0..=1.0) so ANY drum track can serve as Sidechain Source (`SŹSr`).
    /// These are pre-LEVEL: turning LEVEL to 0 keeps the trigger alive; MUTE zeros them.
    pub track_envs: [f32; NUM_DRUM_TRACKS],
    /// Per-track post-fader stereo stems so `S.dG` can duck/gate each destination independently.
    pub track_l: [f32; NUM_DRUM_TRACKS],
    pub track_r: [f32; NUM_DRUM_TRACKS],
}

impl DrumBusOutput {
    pub fn env_for(&self, track: DrumTrack) -> f32 {
        self.track_envs[track.index()]
    }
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
    resonator: BridgedT,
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
            resonator: BridgedT::default(),
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool, rhythm_accent: u8) {
        self.active = true;
        self.phase = 0.0;
        self.amp_env = 1.0;
        self.pitch_env = 1.0;
        self.click_env = 1.0;
        self.resonator.reset();
        self.resonator.ping(1.15);
        self.velocity = (velocity.clamp(0.05, 1.0) * accent_scale(accent, rhythm_accent)).min(1.45);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> (f32, f32) {
        if !self.active {
            return (0.0, 0.0);
        }

        let (base_min, base_max, sweep_hz, sweep_ms, decay_min_s, decay_max_s, drive, click_base) =
            match params.model {
                DrumVoiceModel::Tr909 => (42.0, 76.0, 290.0, 24.0, 0.09, 0.42, 1.65, 0.55),
                DrumVoiceModel::Tr808 => (36.0, 66.0, 180.0, 36.0, 0.16, 0.75, 1.35, 0.24),
                DrumVoiceModel::Tr606 => (48.0, 88.0, 240.0, 18.0, 0.07, 0.30, 1.50, 0.42),
            };

        let atk = params.attack.clamp(0.0, 1.0);
        let base_freq = base_min + params.tune.clamp(0.0, 1.0) * (base_max - base_min);
        let pitch_decay = (-1.0 / ((sweep_ms * 0.001) * sr)).exp();
        let decay_s = decay_min_s + params.decay.clamp(0.0, 1.0) * (decay_max_s - decay_min_s);
        let amp_decay = (-1.0 / (decay_s * sr)).exp();
        let click_decay = (-1.0 / ((0.002 + atk * 0.006) * sr)).exp();

        let freq = base_freq + sweep_hz * (0.65 + atk * 0.75) * self.pitch_env;
        self.phase += freq / sr;
        if self.phase >= 1.0 {
            self.phase -= 1.0;
        }

        let decay_s_body = decay_min_s + params.decay.clamp(0.0, 1.0) * (decay_max_s - decay_min_s);
        let radius = (0.992 + decay_s_body * 0.012).min(0.9994);
        let bridged = self.resonator.process(freq, radius, sr);
        let sine = (self.phase * TAU).sin();
        let body = bridged * 0.72 + sine * 0.38;
        let raw_click = self.noise.next_sample() * self.click_env;
        let (_, click_bp, hp_click) = self.click_filter.process(
            raw_click,
            1100.0 + params.tone.clamp(0.0, 1.0) * 2800.0,
            1.35,
            sr,
        );
        // Official T-8 BD `AtK` controls attack click + punch strength
        let click = (click_bp * 0.75 + hp_click * 0.35) * click_base * (0.1 + atk * 1.65);
        let transient = self.click_env * (0.18 + atk * 0.55);

        let env = self.amp_env;
        let sample = ((body * env + click + transient) * drive * self.velocity).tanh() * 0.95;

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
    res_a: BridgedT,
    res_b: BridgedT,
    attack_env: f32,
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
            res_a: BridgedT::default(),
            res_b: BridgedT::default(),
            attack_env: 0.0,
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool, rhythm_accent: u8) {
        self.active = true;
        self.phase_a = 0.0;
        self.phase_b = 0.0;
        self.body_env = 1.0;
        self.noise_env = 1.0;
        self.attack_env = 1.0;
        self.res_a.reset();
        self.res_b.reset();
        self.res_a.ping(1.0);
        self.res_b.ping(0.72);
        self.velocity = (velocity.clamp(0.05, 1.0) * accent_scale(accent, rhythm_accent)).min(1.4);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> (f32, f32) {
        if !self.active {
            return (0.0, 0.0);
        }

        let tune = params.tune.clamp(0.0, 1.0);
        let tone = params.tone.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);
        let snappy = params.snappy.clamp(0.0, 1.0);

        let (f1, f2, body_ms, noise_min_s, noise_max_s, hp_hz) = match params.model {
            DrumVoiceModel::Tr606 => (195.0 + tune * 70.0, 345.0 + tune * 105.0, 58.0, 0.08, 0.34, 2100.0),
            DrumVoiceModel::Tr808 => (165.0 + tune * 55.0, 315.0 + tune * 85.0, 82.0, 0.11, 0.44, 1500.0),
            DrumVoiceModel::Tr909 => (185.0 + tune * 65.0, 330.0 + tune * 90.0, 70.0, 0.12, 0.48, 1750.0),
        };

        self.phase_a = (self.phase_a + f1 / sr) % 1.0;
        self.phase_b = (self.phase_b + f2 / sr) % 1.0;

        let bridged = self.res_a.process(f1, 0.9962, sr) * 0.62 + self.res_b.process(f2, 0.9954, sr) * 0.38;
        let sine = (self.phase_a * TAU).sin() * 0.65 + (self.phase_b * TAU).sin() * 0.35;
        let body = (bridged * 0.7 + sine * 0.4) * self.body_env;
        let attack = self.attack_env * 0.22;

        let raw_n = self.noise.next_sample();
        let (_, bp, hp) = self.noise_filter.process(raw_n, hp_hz + tone * 2200.0, 1.1, sr);
        // Official T-8 SD `SnPy` controls snare wire rattle intensity
        let wires = (hp * 0.65 + bp * 0.55) * self.noise_env * (snappy * 1.45);

        let body_mix = 1.0 - tone * 0.25;
        let env = self.body_env.max(self.noise_env);
        let out = ((body * body_mix + wires + attack) * 1.22 * self.velocity).tanh() * 0.85;

        self.attack_env *= (-1.0 / (0.0035 * sr)).exp();
        self.body_env *= (-1.0 / ((body_ms * 0.001) * sr)).exp();
        let noise_s = noise_min_s + decay * (noise_max_s - noise_min_s);
        self.noise_env *= (-1.0 / (noise_s * sr)).exp();

        if self.body_env < 1e-4 && self.noise_env < 1e-4 {
            self.active = false;
        }
        (out, env.clamp(0.0, 1.0))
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
    color_filter: SvfFilter,
    resonator: BridgedT,
    attack_env: f32,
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
            color_filter: SvfFilter::default(),
            resonator: BridgedT::default(),
            attack_env: 0.0,
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool, rhythm_accent: u8) {
        self.active = true;
        self.phase = 0.0;
        self.amp_env = 1.0;
        self.pitch_env = 1.0;
        self.attack_env = 1.0;
        self.resonator.reset();
        self.resonator.ping(1.05);
        self.velocity = (velocity.clamp(0.05, 1.0) * accent_scale(accent, rhythm_accent)).min(1.35);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> (f32, f32) {
        if !self.active {
            return (0.0, 0.0);
        }
        let tune = params.tune.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);
        let color = params.color.clamp(0.0, 1.0);

        // Official T-8 `tON1` (deeper low tom) vs `tON2` (higher punchy mid tom)
        let mode_mult = match params.tom_mode {
            TomMode::Tom1 => 1.0,
            TomMode::Tom2 => 1.48,
        };
        let (min_hz, max_hz, min_s, max_s) = match params.model {
            DrumVoiceModel::Tr808 => (74.0 * mode_mult, 195.0 * mode_mult, 0.14, 0.56),
            DrumVoiceModel::Tr606 => (88.0 * mode_mult, 225.0 * mode_mult, 0.11, 0.40),
            DrumVoiceModel::Tr909 => (80.0 * mode_mult, 210.0 * mode_mult, 0.12, 0.48),
        };

        let base_hz = min_hz + tune * (max_hz - min_hz);
        let freq = base_hz * (1.0 + 0.58 * self.pitch_env);
        self.phase = (self.phase + freq / sr) % 1.0;

        let sine = (self.phase * TAU).sin();
        let bridged = self.resonator.process(freq, 0.9968, sr);
        // Official T-8 TOM `CoLr` adjusts noise body component
        let raw_n = self.noise.next_sample();
        let (_, bp_n, _) = self.color_filter.process(raw_n, base_hz * 3.8 + 400.0, 1.2, sr);
        let noise_body = bp_n * self.amp_env * (color * 0.72);
        let env = self.amp_env;
        let attack = self.attack_env * 0.16;
        let out = (((bridged * 0.68 + sine * 0.42) * env + noise_body + attack) * 1.15 * self.velocity)
            .tanh()
            * 0.85;
        self.attack_env *= (-1.0 / (0.004 * sr)).exp();

        self.pitch_env *= (-1.0 / (0.032 * sr)).exp();
        let decay_s = min_s + decay * (max_s - min_s);
        self.amp_env *= (-1.0 / (decay_s * sr)).exp();

        if self.amp_env < 1e-4 {
            self.active = false;
        }
        (out, env.clamp(0.0, 1.0))
    }
}

#[derive(Debug, Clone)]
struct HandClapVoice {
    active: bool,
    elapsed_samples: usize,
    tail_env: f32,
    phase: f32,
    pitch_env: f32,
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
            phase: 0.0,
            pitch_env: 0.0,
            velocity: 1.0,
            noise: WhiteNoise::new(0xC1A9_8080),
            bp_filter: SvfFilter::default(),
            hp_filter: SvfFilter::default(),
        }
    }

    fn trigger(&mut self, velocity: f32, accent: bool, rhythm_accent: u8) {
        self.active = true;
        self.elapsed_samples = 0;
        self.tail_env = 1.0;
        self.phase = 0.0;
        self.pitch_env = 1.0;
        self.velocity = (velocity.clamp(0.05, 1.0) * accent_scale(accent, rhythm_accent)).min(1.4);
    }

    fn process(&mut self, params: &DrumVoiceParams, sr: f32) -> (f32, f32) {
        if !self.active {
            return (0.0, 0.0);
        }

        let tone = params.tone.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);
        let tune = params.tune.clamp(0.0, 1.0);
        let color = params.color.clamp(0.0, 1.0);

        match params.hc_mode {
            HcMode::HighTom => {
                // Alternate T-8 High Tom (`htON`); `CoLr` sets noise volume.
                let base_hz = 190.0 + tune * 220.0;
                let freq = base_hz * (1.0 + 0.48 * self.pitch_env);
                self.phase = (self.phase + freq / sr) % 1.0;
                let raw = self.noise.next_sample();
                let (_, bp, _) = self.bp_filter.process(raw, base_hz * 3.4 + 500.0, 1.3, sr);
                let env = self.tail_env;
                let noise_body = bp * env * (color * 0.78);
                let out = (((self.phase * TAU).sin() * env + noise_body) * 1.2 * self.velocity).tanh() * 0.84;
                self.pitch_env *= (-1.0 / (0.025 * sr)).exp();
                let dec_s = 0.09 + decay * 0.34;
                self.tail_env *= (-1.0 / (dec_s * sr)).exp();
                if self.tail_env < 1e-4 {
                    self.active = false;
                }
                (out, env.clamp(0.0, 1.0))
            }
            HcMode::NoiseTom => {
                // Alternate T-8 Noise Tom (`hnt`); `CoLr` sets noise volume.
                let base_hz = 145.0 + tune * 165.0;
                let freq = base_hz * (1.0 + 0.55 * self.pitch_env);
                self.phase = (self.phase + freq / sr) % 1.0;
                let raw = self.noise.next_sample();
                let (_, bp, _) = self.bp_filter.process(raw, 750.0 + tone * 1900.0, 1.8, sr);
                let env = self.tail_env;
                let noise_amt = 0.28 + color * 1.15;
                let body = (self.phase * TAU).sin() * 0.55 + bp * noise_amt;
                let out = (body * env * 1.3 * self.velocity).tanh() * 0.84;
                self.pitch_env *= (-1.0 / (0.028 * sr)).exp();
                let dec_s = 0.08 + decay * 0.36;
                self.tail_env *= (-1.0 / (dec_s * sr)).exp();
                if self.tail_env < 1e-4 {
                    self.active = false;
                }
                (out, env.clamp(0.0, 1.0))
            }
            HcMode::HandClap => {
                let t_ms = (self.elapsed_samples as f32 / sr) * 1000.0;
                self.elapsed_samples += 1;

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
                (out, burst_env.clamp(0.0, 1.0))
            }
        }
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

    fn trigger(&mut self, velocity: f32, accent: bool, rhythm_accent: u8) {
        self.active = true;
        self.amp_env = 1.0;
        self.choke_gain = 1.0;
        self.choking = false;
        self.velocity = (velocity.clamp(0.05, 1.0) * accent_scale(accent, rhythm_accent)).min(1.4);
    }

    fn choke(&mut self) {
        if self.active {
            self.choking = true;
        }
    }

    fn process(
        &mut self,
        params: &DrumVoiceParams,
        sr: f32,
        bpm: f32,
        oh_tempo_sync: bool,
    ) -> (f32, f32) {
        if !self.active {
            return (0.0, 0.0);
        }

        let tune_scale = 0.72 + params.tune.clamp(0.0, 1.0) * 0.65;
        let tone = params.tone.clamp(0.0, 1.0);
        let decay = params.decay.clamp(0.0, 1.0);

        let (model_scale, noise_amt, metal_amt, bp_base, hp_base, decay_scale) = match params.model {
            DrumVoiceModel::Tr808 => (0.90, 0.52, 0.72, 5600.0, 4200.0, 1.18),
            DrumVoiceModel::Tr909 => (1.12, 0.28, 0.95, 7200.0, 5600.0, 0.92),
            DrumVoiceModel::Tr606 => (1.00, 0.38, 0.88, 6400.0, 5000.0, 0.78),
        };

        let mut metal = 0.0_f32;
        for (i, &base_f) in Self::METAL_FREQS.iter().enumerate() {
            let f = (base_f * tune_scale * model_scale).min(sr * 0.42);
            let dt = f / sr;
            self.phases[i] = (self.phases[i] + dt) % 1.0;
            metal += polyblep_square(self.phases[i], dt);
        }
        metal /= 6.0;

        let air = self.noise.next_sample() * noise_amt;
        let combined = metal * metal_amt + air;

        let bp_hz = bp_base + tone * 4200.0;
        let (_, bp, _) = self.bp_filter.process(combined, bp_hz, 2.2, sr);
        let (_, _, hp) = self.hp_filter.process(bp + combined * 0.25, hp_base + tone * 2600.0, 0.9, sr);

        let (min_s, max_s) = if self.is_open {
            (0.10, 0.52)
        } else {
            (0.016, 0.13)
        };
        let mut decay_s = (min_s + decay * (max_s - min_s)) * decay_scale;
        if self.is_open && oh_tempo_sync {
            // Official T-8 `O.tNp`: open-hat decay lengthens as tempo slows.
            let beat_s = 60.0 / bpm.clamp(40.0, 300.0);
            decay_s = (beat_s * (0.28 + decay * 0.55)).clamp(0.06, 1.15);
        }
        let env_coeff = (-1.0 / (decay_s * sr)).exp();

        if self.choking {
            self.choke_gain *= (-1.0 / (0.003 * sr)).exp();
        }

        let env = self.amp_env * self.choke_gain;
        let out = (hp * env * 1.45 * self.velocity).tanh() * 0.72;
        self.amp_env *= env_coeff;

        if env < 1e-4 {
            self.active = false;
            self.choking = false;
        }
        (out, env.clamp(0.0, 1.0))
    }
}

/// Complete 6-voice TR rhythm synth bank (BD, SD, TOM, HC, CH, OH) with CH->OH choke
/// and official T-8 v1.02 Sound Shapers.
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
        let acc = kit.rhythm_accent;
        match track {
            DrumTrack::Bd => self.bd.trigger(velocity, accent, acc),
            DrumTrack::Sd => self.sd.trigger(velocity, accent, acc),
            DrumTrack::Tom => self.tom.trigger(velocity, accent, acc),
            DrumTrack::Hc => self.hc.trigger(velocity, accent, acc),
            DrumTrack::Ch => {
                self.oh.choke();
                self.ch.trigger(velocity, accent, acc);
            }
            DrumTrack::Oh => self.oh.trigger(velocity, accent, acc),
        }
    }

    pub fn process_frame(&mut self, kit: &KitParams, sample_rate: f32) -> DrumBusOutput {
        self.process_frame_ex(kit, sample_rate, 124.0, 0.18)
    }

    pub fn process_frame_ex(
        &mut self,
        kit: &KitParams,
        sample_rate: f32,
        bpm: f32,
        od_drive: f32,
    ) -> DrumBusOutput {
        let mut out = DrumBusOutput::default();

        let results: [(f32, f32); NUM_DRUM_TRACKS] = [
            self.bd.process(&kit.voices[DrumTrack::Bd.index()], sample_rate),
            self.sd.process(&kit.voices[DrumTrack::Sd.index()], sample_rate),
            self.tom.process(&kit.voices[DrumTrack::Tom.index()], sample_rate),
            self.hc.process(&kit.voices[DrumTrack::Hc.index()], sample_rate),
            self.ch
                .process(&kit.voices[DrumTrack::Ch.index()], sample_rate, bpm, false),
            self.oh.process(
                &kit.voices[DrumTrack::Oh.index()],
                sample_rate,
                bpm,
                kit.oh_tempo_sync,
            ),
        ];

        for (idx, &(raw, env)) in results.iter().enumerate() {
            let p = &kit.voices[idx];
            if p.muted {
                // MUTE silences both audio and the sidechain trigger.
                out.track_envs[idx] = 0.0;
                continue;
            }
            // Pre-LEVEL sidechain key: LEVEL=0 still emits the trigger envelope.
            out.track_envs[idx] = env.clamp(0.0, 1.0);
            let level_gain = p.level.clamp(0.0, 1.5) * p.gain.clamp(0.0, 2.0);
            if raw == 0.0 || level_gain <= 1e-6 {
                continue;
            }

            let shaped = apply_track_overdrive(raw, p, od_drive);

            let mono = shaped * level_gain;
            let pan_angle = (p.pan.clamp(-1.0, 1.0) * 0.5 + 0.5) * std::f32::consts::FRAC_PI_2;
            let l = mono * pan_angle.cos();
            let r = mono * pan_angle.sin();

            out.track_l[idx] = l;
            out.track_r[idx] = r;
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
        kit_params.voices[DrumTrack::Oh.index()].decay = 1.0;
        kit_params.voices[DrumTrack::Ch.index()].level = 0.0;

        let mut kit = DrumKit::new();
        kit.trigger(DrumTrack::Oh, 1.0, false, &kit_params);
        for _ in 0..1_200 {
            kit.process_frame(&kit_params, sr);
        }
        assert!(kit.oh_is_active());

        kit.trigger(DrumTrack::Ch, 1.0, false, &kit_params);
        for _ in 0..2_000 {
            kit.process_frame(&kit_params, sr);
        }
        assert!(!kit.oh_is_active(), "CH trigger must choke active OH voice");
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
    fn all_drum_tracks_emit_sidechain_envelopes_for_selectable_source() {
        let sr = 48_000.0;
        let kit_params = KitParams::default();
        for track in DrumTrack::ALL {
            let mut kit = DrumKit::new();
            kit.trigger(track, 1.0, true, &kit_params);
            let first = kit.process_frame(&kit_params, sr);
            assert!(
                first.env_for(track) > 0.4,
                "track {track:?} should emit envelope for SŹSr sidechain keying"
            );
        }
    }

    #[test]
    fn hc_modes_and_snappy_shapers_alter_output_audibly() {
        let sr = 48_000.0;
        let mut p_clap = KitParams::default();
        p_clap.voices[DrumTrack::Hc.index()].hc_mode = HcMode::HandClap;
        let mut p_htom = KitParams::default();
        p_htom.voices[DrumTrack::Hc.index()].hc_mode = HcMode::HighTom;

        let mut k1 = DrumKit::new();
        let mut k2 = DrumKit::new();
        k1.trigger(DrumTrack::Hc, 0.9, false, &p_clap);
        k2.trigger(DrumTrack::Hc, 0.9, false, &p_htom);
        let mut diff = 0.0_f32;
        for _ in 0..2_000 {
            let a = k1.process_frame(&p_clap, sr).dry_l;
            let b = k2.process_frame(&p_htom, sr).dry_l;
            diff += (a - b).abs();
        }
        assert!(diff / 2000.0 > 0.05, "HandClap and HighTom modes must differ audibly");
    }

    fn ultrasonic_ratio(samples: &[f32], sr: f32) -> f32 {
        // Crude one-pole high-pass near 0.38 Nyquist as an aliasing proxy.
        let hp_a = (-2.0 * std::f32::consts::PI * (sr * 0.38) / sr).exp();
        let mut lp = 0.0_f32;
        let mut hp_e = 0.0_f32;
        let mut tot = 0.0_f32;
        for &x in samples {
            lp = x + hp_a * (lp - x);
            let hp = x - lp;
            hp_e += hp * hp;
            tot += x * x;
        }
        hp_e / tot.max(1e-12)
    }

    #[test]
    fn band_limited_hihat_stays_finite_and_models_differ_at_both_rates() {
        for &sr in &[44_100.0_f32, 48_000.0] {
            let mut renders = Vec::new();
            for model in [DrumVoiceModel::Tr808, DrumVoiceModel::Tr909, DrumVoiceModel::Tr606] {
                let mut kit_params = KitParams::default();
                kit_params.voices[DrumTrack::Ch.index()].model = model;
                kit_params.voices[DrumTrack::Ch.index()].decay = 0.4;
                let mut kit = DrumKit::new();
                kit.trigger(DrumTrack::Ch, 1.0, false, &kit_params);
                let mut buf = Vec::with_capacity(3_000);
                for _ in 0..3_000 {
                    let out = kit.process_frame_ex(&kit_params, sr, 124.0, 0.0);
                    assert!(out.dry_l.is_finite() && out.dry_r.is_finite());
                    buf.push((out.dry_l + out.dry_r) * 0.5);
                }
                assert!(rms(&buf) > 0.01, "CH {model:?} silent at {sr}");
                let alias = ultrasonic_ratio(&buf, sr);
                assert!(
                    alias < 0.55,
                    "band-limited CH {model:?} ultrasonic ratio too high at {sr}: {alias}"
                );
                renders.push(buf);
            }
            let mut d01 = 0.0_f32;
            let mut d12 = 0.0_f32;
            let mut d02 = 0.0_f32;
            for i in 0..renders[0].len() {
                d01 += (renders[0][i] - renders[1][i]).abs();
                d12 += (renders[1][i] - renders[2][i]).abs();
                d02 += (renders[0][i] - renders[2][i]).abs();
            }
            let n = renders[0].len() as f32;
            assert!(d01 / n > 0.01, "808 vs 909 hats must differ at {sr}");
            assert!(d12 / n > 0.01, "909 vs 606 hats must differ at {sr}");
            assert!(d02 / n > 0.01, "808 vs 606 hats must differ at {sr}");
        }
    }

    #[test]
    fn open_hihat_tempo_sync_lengthens_decay_at_slower_bpm() {
        let sr = 48_000.0;
        let mut kit_params = KitParams::default();
        kit_params.oh_tempo_sync = true;
        kit_params.voices[DrumTrack::Oh.index()].decay = 0.7;

        let render_tail = |bpm: f32| {
            let mut kit = DrumKit::new();
            kit.trigger(DrumTrack::Oh, 1.0, false, &kit_params);
            for _ in 0..((sr * 0.18) as usize) {
                kit.process_frame_ex(&kit_params, sr, bpm, 0.0);
            }
            let mut tail = Vec::new();
            for _ in 0..((sr * 0.08) as usize) {
                let out = kit.process_frame_ex(&kit_params, sr, bpm, 0.0);
                tail.push((out.dry_l + out.dry_r) * 0.5);
            }
            rms(&tail)
        };

        let slow = render_tail(90.0);
        let fast = render_tail(160.0);
        assert!(
            slow > fast * 1.15,
            "O.tNp should keep more OH energy at 90 BPM ({slow}) than 160 BPM ({fast})"
        );
    }

    #[test]
    fn color_shapes_noise_tom_and_high_tom() {
        let sr = 48_000.0;
        for mode in [HcMode::NoiseTom, HcMode::HighTom] {
            let mut low = KitParams::default();
            low.voices[DrumTrack::Hc.index()].hc_mode = mode;
            low.voices[DrumTrack::Hc.index()].color = 0.0;
            let mut high = low.clone();
            high.voices[DrumTrack::Hc.index()].color = 1.0;

            let mut k1 = DrumKit::new();
            let mut k2 = DrumKit::new();
            k1.trigger(DrumTrack::Hc, 0.95, false, &low);
            k2.trigger(DrumTrack::Hc, 0.95, false, &high);
            let mut diff = 0.0_f32;
            for _ in 0..2_000 {
                let a = k1.process_frame(&low, sr).dry_l;
                let b = k2.process_frame(&high, sr).dry_l;
                diff += (a - b).abs();
            }
            assert!(
                diff / 2000.0 > 0.01,
                "CoLr must alter {mode:?} output, mean diff {}",
                diff / 2000.0
            );
        }
    }

    #[test]
    fn rhythm_accent_scales_accented_hit_energy() {
        let sr = 48_000.0;
        let render = |acc: u8| {
            let mut kit_params = KitParams::default();
            kit_params.rhythm_accent = acc;
            let mut kit = DrumKit::new();
            kit.trigger(DrumTrack::Bd, 0.9, true, &kit_params);
            let mut buf = Vec::new();
            for _ in 0..2_400 {
                let out = kit.process_frame(&kit_params, sr);
                buf.push((out.dry_l + out.dry_r) * 0.5);
            }
            rms(&buf)
        };
        let off = render(0);
        let full = render(255);
        assert!(full > off * 1.12, "r.ACC 255 should punch harder than OFF ({full} vs {off})");
    }

    #[test]
    fn sidechain_envelope_is_pre_level_and_mute_kills_trigger() {
        let sr = 48_000.0;
        let mut kit_params = KitParams::default();
        kit_params.voices[DrumTrack::Bd.index()].level = 0.0;
        let mut kit = DrumKit::new();
        kit.trigger(DrumTrack::Bd, 1.0, true, &kit_params);
        let first = kit.process_frame(&kit_params, sr);
        assert!(
            first.env_for(DrumTrack::Bd) > 0.4,
            "LEVEL=0 must keep the sidechain trigger active"
        );
        assert!(first.dry_l.abs() < 1e-6 && first.dry_r.abs() < 1e-6);

        kit_params.voices[DrumTrack::Bd.index()].muted = true;
        kit_params.voices[DrumTrack::Bd.index()].level = 0.9;
        let mut muted = DrumKit::new();
        muted.trigger(DrumTrack::Bd, 1.0, true, &kit_params);
        let muted_out = muted.process_frame(&kit_params, sr);
        assert_eq!(muted_out.env_for(DrumTrack::Bd), 0.0);
    }

    #[test]
    fn overdrive_on_lv_and_drive_change_drum_output() {
        let sr = 48_000.0;
        let render = |on: bool, lv: f32, drive: f32| {
            let mut kit_params = KitParams::default();
            kit_params.voices[DrumTrack::Bd.index()].overdrive_on = on;
            kit_params.voices[DrumTrack::Bd.index()].overdrive_send = lv;
            let mut kit = DrumKit::new();
            kit.trigger(DrumTrack::Bd, 1.0, false, &kit_params);
            let mut buf = Vec::new();
            for _ in 0..2_000 {
                let out = kit.process_frame_ex(&kit_params, sr, 124.0, drive);
                buf.push((out.dry_l + out.dry_r) * 0.5);
            }
            buf
        };
        let dry = render(false, 1.0, 1.0);
        let wet = render(true, 1.0, 1.0);
        let low_lv = render(true, 0.15, 1.0);
        let mut diff_on = 0.0_f32;
        let mut diff_lv = 0.0_f32;
        for i in 0..dry.len() {
            diff_on += (dry[i] - wet[i]).abs();
            diff_lv += (wet[i] - low_lv[i]).abs();
        }
        assert!(diff_on / dry.len() as f32 > 0.01, "Od.On must change BD tone");
        assert!(diff_lv / dry.len() as f32 > 0.005, "Od.Lv must change BD overdrive amount");
    }
}
