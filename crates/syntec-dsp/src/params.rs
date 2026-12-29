use serde::{Deserialize, Serialize};

use crate::song_studio::{SongArrangement, SongCaptureSource};

pub const NUM_DRUM_TRACKS: usize = 6;
pub const MAX_STEPS: usize = 32;
pub const NUM_PATTERNS: usize = 64;
pub const NUM_LOOP_SLOTS: usize = 4;

fn default_one() -> f32 {
    1.0
}
fn default_half() -> f32 {
    0.5
}
fn default_hundred_u8() -> u8 {
    100
}
fn default_sixteen() -> usize {
    16
}
fn default_true() -> bool {
    true
}
fn default_mix_in_level() -> f32 {
    0.85
}
fn default_rhythm_accent() -> u8 {
    180
}
fn default_delay_reverb_send() -> f32 {
    0.15
}
fn default_delay_time_ms() -> f32 {
    250.0
}
fn default_sidechain_time_ratio() -> f32 {
    1.0
}
fn default_bass_sc_dg() -> f32 {
    0.42
}
fn default_mix_in_sc_dg() -> f32 {
    0.42
}
fn default_delay_division() -> u8 {
    8
}
fn default_overdrive_on_bass() -> bool {
    true
}
fn default_looper_bars() -> u8 {
    1
}
/// Quantize tempo to the official T-8 v1.02 0.1 BPM grid.
pub fn quantize_bpm(bpm: f32) -> f32 {
    ((bpm.clamp(40.0, 300.0) * 10.0).round()) / 10.0
}

/// Official T-8 v1.02 `r.SCL` rhythm step scale.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum RhythmScale {
    #[default]
    #[serde(rename = "16")]
    Sixteen,
    #[serde(rename = "32")]
    ThirtyTwo,
    #[serde(rename = "8-3")]
    EightTriplet,
    #[serde(rename = "16-3")]
    SixteenTriplet,
}

impl RhythmScale {
    /// Steps per quarter-note beat for this rhythm scale.
    pub fn steps_per_quarter(self) -> f32 {
        match self {
            RhythmScale::Sixteen => 4.0,
            RhythmScale::ThirtyTwo => 8.0,
            RhythmScale::EightTriplet => 3.0,
            RhythmScale::SixteenTriplet => 6.0,
        }
    }

    pub fn uses_shuffle(self) -> bool {
        matches!(self, RhythmScale::Sixteen | RhythmScale::ThirtyTwo)
    }

    pub fn label(self) -> &'static str {
        match self {
            RhythmScale::Sixteen => "16",
            RhythmScale::ThirtyTwo => "32",
            RhythmScale::EightTriplet => "8-3",
            RhythmScale::SixteenTriplet => "16-3",
        }
    }
}

/// Official T-8 v1.02 `P.Syn` pattern-sync mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum PatternSync {
    #[default]
    Off,
    Once,
    Always,
}

/// Scope for pattern copy / reload / shift operations.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum PatternScope {
    #[default]
    All,
    Rhythm,
    Bass,
}

/// The 6 TR-heritage rhythm tracks on the Roland AIRA Compact T-8.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "UPPERCASE")]
pub enum DrumTrack {
    #[default]
    Bd = 0,
    Sd = 1,
    Tom = 2,
    Hc = 3,
    Ch = 4,
    Oh = 5,
}

impl DrumTrack {
    pub const ALL: [DrumTrack; NUM_DRUM_TRACKS] = [
        DrumTrack::Bd,
        DrumTrack::Sd,
        DrumTrack::Tom,
        DrumTrack::Hc,
        DrumTrack::Ch,
        DrumTrack::Oh,
    ];

    pub fn index(self) -> usize {
        self as usize
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        Self::ALL.get(idx).copied()
    }
}

/// Alternate voice models available on T-8 drum channels.
/// Classic Roland TR models plus SYNTEC T-8+ modern Bass Drum machines.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum DrumVoiceModel {
    #[default]
    Tr909,
    Tr808,
    Tr606,
    FmPunch,
    HardRumble,
    Melodic808,
    ZapSub,
}

/// Per-step Parameter Locks carried from `DrumStep` into `DrumKit` on trigger.
#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
pub struct DrumStepLocks {
    #[serde(default)]
    pub tune: Option<f32>,
    #[serde(default)]
    pub decay: Option<f32>,
    #[serde(default)]
    pub attack: Option<f32>,
    #[serde(default)]
    pub drive: Option<f32>,
    #[serde(default)]
    pub model: Option<DrumVoiceModel>,
    #[serde(default)]
    pub note: Option<u8>,
}

impl DrumStepLocks {
    #[inline]
    pub fn is_empty(&self) -> bool {
        self.tune.is_none()
            && self.decay.is_none()
            && self.attack.is_none()
            && self.drive.is_none()
            && self.model.is_none()
            && self.note.is_none()
    }
}

/// Official T-8 TOM character switch (`tON1` / `tON2`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum TomMode {
    #[default]
    Tom1,
    Tom2,
}

/// Official T-8 Hand Clap channel alternate voice modes (`HC` / `Noise Tom` / `High Tom`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum HcMode {
    #[default]
    HandClap,
    NoiseTom,
    HighTom,
}

/// Per-track sound shaping parameters (official T-8 v1.02 menu + panel controls).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct DrumVoiceParams {
    pub level: f32,
    pub tune: f32,
    pub decay: f32,
    pub tone: f32,
    pub pan: f32,
    pub delay_send: f32,
    pub reverb_send: f32,
    pub muted: bool,
    pub model: DrumVoiceModel,
    /// Official T-8 `GAIn` (0..200% mapped to 0.0..=2.0).
    #[serde(default = "default_one")]
    pub gain: f32,
    /// Official T-8 BD `AtK` (0..255 mapped to 0.0..=1.0).
    #[serde(default = "default_half")]
    pub attack: f32,
    /// Official T-8 SD `SnPy` (0..255 mapped to 0.0..=1.0).
    #[serde(default = "default_half")]
    pub snappy: f32,
    /// Official T-8 TOM `CoLr` noise color (0.0..=1.0).
    #[serde(default = "default_half")]
    pub color: f32,
    /// Official T-8 TOM `tON1` / `tON2`.
    #[serde(default)]
    pub tom_mode: TomMode,
    /// Official T-8 HC alternate voices (`HandClap`, `NoiseTom`, `HighTom`).
    #[serde(default)]
    pub hc_mode: HcMode,
    /// Per-instrument overdrive send (`Od.Lv`, 0.0..=1.0).
    #[serde(default)]
    pub overdrive_send: f32,
    /// Official T-8 `Od.On` — route this instrument through the overdrive circuit.
    #[serde(default)]
    pub overdrive_on: bool,
    /// SYNTEC T-8+ per-hit organic variation (`0.0` = locked/classic, `1.0` = lively drift).
    #[serde(default)]
    pub drift: f32,
}

impl DrumVoiceParams {
    pub fn default_for(track: DrumTrack) -> Self {
        let base = Self {
            level: 0.75,
            tune: 0.50,
            decay: 0.48,
            tone: 0.55,
            pan: 0.0,
            delay_send: 0.10,
            reverb_send: 0.18,
            muted: false,
            model: DrumVoiceModel::Tr808,
            gain: 1.0,
            attack: 0.55,
            snappy: 0.65,
            color: 0.42,
            tom_mode: TomMode::Tom1,
            hc_mode: HcMode::HandClap,
            overdrive_send: 0.0,
            overdrive_on: false,
            drift: 0.0,
        };
        match track {
            DrumTrack::Bd => Self {
                level: 0.90,
                tune: 0.42,
                decay: 0.55,
                tone: 0.50,
                delay_send: 0.0,
                reverb_send: 0.05,
                model: DrumVoiceModel::Tr909,
                attack: 0.62,
                ..base
            },
            DrumTrack::Sd => Self {
                level: 0.80,
                tune: 0.50,
                decay: 0.45,
                tone: 0.60,
                delay_send: 0.12,
                reverb_send: 0.25,
                model: DrumVoiceModel::Tr606,
                snappy: 0.72,
                ..base
            },
            DrumTrack::Tom => Self {
                level: 0.72,
                tune: 0.45,
                decay: 0.48,
                tone: 0.50,
                pan: -0.15,
                delay_send: 0.10,
                reverb_send: 0.20,
                model: DrumVoiceModel::Tr808,
                color: 0.35,
                ..base
            },
            DrumTrack::Hc => Self {
                level: 0.75,
                tune: 0.50,
                decay: 0.42,
                tone: 0.58,
                pan: 0.12,
                delay_send: 0.22,
                reverb_send: 0.30,
                model: DrumVoiceModel::Tr808,
                hc_mode: HcMode::HandClap,
                ..base
            },
            DrumTrack::Ch => Self {
                level: 0.65,
                tune: 0.52,
                decay: 0.22,
                tone: 0.62,
                pan: -0.18,
                delay_send: 0.08,
                reverb_send: 0.10,
                model: DrumVoiceModel::Tr606,
                ..base
            },
            DrumTrack::Oh => Self {
                level: 0.62,
                tune: 0.52,
                decay: 0.60,
                tone: 0.62,
                pan: 0.18,
                delay_send: 0.14,
                reverb_send: 0.18,
                model: DrumVoiceModel::Tr606,
                ..base
            },
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct KitParams {
    pub voices: [DrumVoiceParams; NUM_DRUM_TRACKS],
    /// Official T-8 `r.ACC` rhythm accent strength (`0` = OFF, `1–255`).
    #[serde(default = "default_rhythm_accent")]
    pub rhythm_accent: u8,
    /// Official T-8 `O.tNp` — open hi-hat decay lengthens with slower tempos.
    #[serde(default)]
    pub oh_tempo_sync: bool,
    /// SYNTEC T-8+ global kit morph macro (`0.0` = classic/neutral, `1.0` = aggressive/long).
    #[serde(default)]
    pub kit_morph: f32,
}

impl Default for KitParams {
    fn default() -> Self {
        Self {
            voices: [
                DrumVoiceParams::default_for(DrumTrack::Bd),
                DrumVoiceParams::default_for(DrumTrack::Sd),
                DrumVoiceParams::default_for(DrumTrack::Tom),
                DrumVoiceParams::default_for(DrumTrack::Hc),
                DrumVoiceParams::default_for(DrumTrack::Ch),
                DrumVoiceParams::default_for(DrumTrack::Oh),
            ],
            rhythm_accent: default_rhythm_accent(),
            oh_tempo_sync: false,
            kit_morph: 0.0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BassWaveform {
    Saw,
    Square,
}

/// TB-303 Acid Bass voice parameters (normalized 0.0..=1.0, pitch in semitones -12..=12).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct BassParams {
    pub waveform: BassWaveform,
    pub level: f32,
    pub pitch_offset: f32,
    pub cutoff: f32,
    pub resonance: f32,
    pub decay: f32,
    pub env_mod: f32,
    pub accent_amount: f32,
    pub overdrive: f32,
    pub delay_send: f32,
    pub reverb_send: f32,
    pub muted: bool,
    /// Official T-8 bass `Od.On`.
    #[serde(default = "default_overdrive_on_bass")]
    pub overdrive_on: bool,
    /// Official T-8 bass `Od.Lv` (0.0..=1.0). Falls back to `overdrive` when unset.
    #[serde(default)]
    pub overdrive_send: f32,
}

impl Default for BassParams {
    fn default() -> Self {
        Self {
            waveform: BassWaveform::Saw,
            level: 0.78,
            pitch_offset: 0.0,
            cutoff: 0.36,
            resonance: 0.62,
            decay: 0.45,
            env_mod: 0.68,
            accent_amount: 0.65,
            overdrive: 0.25,
            delay_send: 0.24,
            reverb_send: 0.18,
            muted: false,
            overdrive_on: true,
            overdrive_send: 0.25,
        }
    }
}

/// Master and send effects parameters matching the AIRA Compact T-8 v1.02.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct FxParams {
    pub master_volume: f32,
    pub overdrive_drive: f32,
    pub overdrive_tone: f32,
    pub delay_level: f32,
    pub delay_time_steps: f32,
    pub delay_feedback: f32,
    pub reverb_level: f32,
    pub reverb_decay: f32,
    pub sidechain_depth: f32,
    pub sidechain_release: f32,
    /// Official T-8 `SŹSr`: rhythm track that keys the sidechain compressor.
    #[serde(default)]
    pub sidechain_source: DrumTrack,
    /// Official T-8 Master Probability (0..=100%).
    #[serde(default = "default_hundred_u8")]
    pub master_probability: u8,
    /// MIX IN external audio blend level (0.0..=1.5).
    #[serde(default = "default_mix_in_level")]
    pub mix_in_level: f32,
    /// Route MIX IN through the sidechain ducking bus.
    #[serde(default = "default_true")]
    pub mix_in_sidechain: bool,
    /// Official T-8 `d.Syn` — tempo-sync delay time.
    #[serde(default = "default_true")]
    pub delay_sync: bool,
    /// Official T-8 delay division index `0..16` (`1_32` … `1_1`) when `d.Syn` is ON.
    #[serde(default = "default_delay_division")]
    pub delay_division: u8,
    /// Free delay time in milliseconds when `d.Syn` is OFF.
    #[serde(default = "default_delay_time_ms")]
    pub delay_time_ms: f32,
    /// Official T-8 `d.rSE` Delay→Reverb send (`0–127` mapped to `0.0..=1.0`).
    #[serde(default = "default_delay_reverb_send")]
    pub delay_reverb_send: f32,
    /// Official T-8 `S.ti` sidechain time ratio (`0.5..=2.0`; `1.0` = eighth note).
    #[serde(default = "default_sidechain_time_ratio")]
    pub sidechain_time_ratio: f32,
    /// Official T-8 `S.dG` per drum destination (`-1.0` gate … `0` OFF … `+1.0` duck).
    #[serde(default)]
    pub sidechain_dg_drums: [f32; NUM_DRUM_TRACKS],
    /// Official T-8 `S.dG` for the TB-303 bass destination.
    #[serde(default = "default_bass_sc_dg")]
    pub sidechain_dg_bass: f32,
    /// Official T-8 `S.dG` for Delay/Reverb (`ACCENT` target).
    #[serde(default)]
    pub sidechain_dg_fx: f32,
    /// Official T-8 `S.dG` for MIX IN / USB input.
    #[serde(default = "default_mix_in_sc_dg")]
    pub sidechain_dg_mix_in: f32,
}

impl Default for FxParams {
    fn default() -> Self {
        Self {
            master_volume: 0.85,
            overdrive_drive: 0.18,
            overdrive_tone: 0.65,
            delay_level: 0.30,
            delay_time_steps: 3.0,
            delay_feedback: 0.38,
            reverb_level: 0.26,
            reverb_decay: 0.52,
            sidechain_depth: 0.42,
            sidechain_release: 0.35,
            sidechain_source: DrumTrack::Bd,
            master_probability: 100,
            mix_in_level: 0.85,
            mix_in_sidechain: true,
            delay_sync: true,
            delay_division: default_delay_division(),
            delay_time_ms: default_delay_time_ms(),
            delay_reverb_send: default_delay_reverb_send(),
            sidechain_time_ratio: default_sidechain_time_ratio(),
            sidechain_dg_drums: [0.0; NUM_DRUM_TRACKS],
            sidechain_dg_bass: default_bass_sc_dg(),
            sidechain_dg_fx: 0.0,
            sidechain_dg_mix_in: default_mix_in_sc_dg(),
        }
    }
}

/// Official T-8 delay divisions when `d.Syn` is ON (`1_32` through `1_1`).
pub const DELAY_DIVISION_LABELS: [&str; 16] = [
    "1_32", "16t", "32d", "1_16", "8t", "16d", "1_8", "4t", "8d", "1_4", "2t", "4d", "1_2", "1t",
    "2d", "1_1",
];

/// Delay length in quarter-note beats for each official T-8 sync division.
pub const DELAY_DIVISION_BEATS: [f32; 16] = [
    0.125,
    1.0 / 6.0,
    0.1875,
    0.25,
    1.0 / 3.0,
    0.375,
    0.5,
    2.0 / 3.0,
    0.75,
    1.0,
    4.0 / 3.0,
    1.5,
    2.0,
    8.0 / 3.0,
    3.0,
    4.0,
];

impl FxParams {
    pub fn delay_division_index(&self) -> usize {
        (self.delay_division as usize).min(15)
    }

    pub fn delay_time_seconds(&self, bpm: f32) -> f32 {
        if self.delay_sync {
            let beats = DELAY_DIVISION_BEATS[self.delay_division_index()];
            (beats * 60.0 / bpm.clamp(40.0, 300.0)).clamp(0.01, 1.9)
        } else {
            (self.delay_time_ms.clamp(20.0, 1800.0)) * 0.001
        }
    }
}

/// Automatable Motion Recording parameters per step.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MotionParam {
    Cutoff,
    Resonance,
    EnvMod,
    BassDecay,
    BdTune,
    BdDecay,
    SdTune,
    SdDecay,
    DelayLevel,
    ReverbLevel,
}

/// Optional per-step parameter locks / motion recording snapshot.
#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
pub struct StepMotion {
    #[serde(default)]
    pub cutoff: Option<f32>,
    #[serde(default)]
    pub resonance: Option<f32>,
    #[serde(default)]
    pub env_mod: Option<f32>,
    #[serde(default)]
    pub bass_decay: Option<f32>,
    #[serde(default)]
    pub bd_tune: Option<f32>,
    #[serde(default)]
    pub bd_decay: Option<f32>,
    #[serde(default)]
    pub sd_tune: Option<f32>,
    #[serde(default)]
    pub sd_decay: Option<f32>,
    #[serde(default)]
    pub delay_level: Option<f32>,
    #[serde(default)]
    pub reverb_level: Option<f32>,
}

impl StepMotion {
    pub fn set(&mut self, param: MotionParam, value: Option<f32>) {
        let v = value.map(|x| x.clamp(0.0, 1.0));
        match param {
            MotionParam::Cutoff => self.cutoff = v,
            MotionParam::Resonance => self.resonance = v,
            MotionParam::EnvMod => self.env_mod = v,
            MotionParam::BassDecay => self.bass_decay = v,
            MotionParam::BdTune => self.bd_tune = v,
            MotionParam::BdDecay => self.bd_decay = v,
            MotionParam::SdTune => self.sd_tune = v,
            MotionParam::SdDecay => self.sd_decay = v,
            MotionParam::DelayLevel => self.delay_level = v,
            MotionParam::ReverbLevel => self.reverb_level = v,
        }
    }

    pub fn is_empty(&self) -> bool {
        self.cutoff.is_none()
            && self.resonance.is_none()
            && self.env_mod.is_none()
            && self.bass_decay.is_none()
            && self.bd_tune.is_none()
            && self.bd_decay.is_none()
            && self.sd_tune.is_none()
            && self.sd_decay.is_none()
            && self.delay_level.is_none()
            && self.reverb_level.is_none()
    }
}

/// Sub-step subdivisions supported by T-8 TR-REC.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SubStepMode {
    Off,
    Flam,
    Double,
    Triple,
    Quad,
}

impl SubStepMode {
    pub fn trigger_offsets(self) -> &'static [f32] {
        match self {
            SubStepMode::Off => &[0.0],
            SubStepMode::Flam => &[0.0, 0.18],
            SubStepMode::Double => &[0.0, 0.5],
            SubStepMode::Triple => &[0.0, 1.0 / 3.0, 2.0 / 3.0],
            SubStepMode::Quad => &[0.0, 0.25, 0.5, 0.75],
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct DrumStep {
    pub active: bool,
    pub velocity: f32,
    pub accent: bool,
    pub probability: u8,
    pub sub_step: SubStepMode,
    /// Official T-8 sub-step / ratchet probability (`0–100%`).
    #[serde(default = "default_hundred_u8")]
    pub sub_step_probability: u8,
    /// SYNTEC T-8+ per-step Parameter Locks (all optional, default `None`).
    #[serde(default)]
    pub lock_tune: Option<f32>,
    #[serde(default)]
    pub lock_decay: Option<f32>,
    #[serde(default)]
    pub lock_attack: Option<f32>,
    #[serde(default)]
    pub lock_drive: Option<f32>,
    #[serde(default)]
    pub lock_model: Option<DrumVoiceModel>,
    #[serde(default)]
    pub lock_note: Option<u8>,
}

impl DrumStep {
    #[inline]
    pub fn locks(&self) -> DrumStepLocks {
        DrumStepLocks {
            tune: self.lock_tune,
            decay: self.lock_decay,
            attack: self.lock_attack,
            drive: self.lock_drive,
            model: self.lock_model,
            note: self.lock_note,
        }
    }
}

impl Default for DrumStep {
    fn default() -> Self {
        Self {
            active: false,
            velocity: 0.85,
            accent: false,
            probability: 100,
            sub_step: SubStepMode::Off,
            sub_step_probability: 100,
            lock_tune: None,
            lock_decay: None,
            lock_attack: None,
            lock_drive: None,
            lock_model: None,
            lock_note: None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct BassStep {
    pub active: bool,
    pub note: u8,
    pub accent: bool,
    pub slide: bool,
    pub probability: u8,
    pub gate: f32,
    /// Official T-8 bass `n.tie` — sustain the previous note without slide or envelope re-trigger.
    #[serde(default)]
    pub tie: bool,
}

impl Default for BassStep {
    fn default() -> Self {
        Self {
            active: false,
            note: 36,
            accent: false,
            slide: false,
            probability: 100,
            gate: 0.55,
            tie: false,
        }
    }
}

fn default_motion_steps() -> [StepMotion; MAX_STEPS] {
    [StepMotion::default(); MAX_STEPS]
}

fn default_fx_steps() -> [FxSeqStep; MAX_STEPS] {
    [FxSeqStep::default(); MAX_STEPS]
}

fn default_synth_steps() -> [SynthNoteStep; MAX_STEPS] {
    [SynthNoteStep::default(); MAX_STEPS]
}

fn default_chord_shape() -> f32 {
    0.45
}
fn default_chord_cutoff() -> f32 {
    0.55
}
fn default_chord_resonance() -> f32 {
    0.25
}
fn default_chord_decay() -> f32 {
    0.42
}
fn default_chord_sidechain() -> f32 {
    0.55
}
fn default_chord_level() -> f32 {
    0.72
}
fn default_chord_delay_send() -> f32 {
    0.35
}
fn default_chord_reverb_send() -> f32 {
    0.30
}

fn default_lead_cutoff() -> f32 {
    0.65
}
fn default_lead_decay() -> f32 {
    0.45
}
fn default_lead_drive() -> f32 {
    0.25
}
fn default_lead_sidechain() -> f32 {
    0.45
}
fn default_lead_level() -> f32 {
    0.70
}
fn default_lead_delay_send() -> f32 {
    0.28
}
fn default_lead_reverb_send() -> f32 {
    0.32
}

fn default_synth_note() -> u8 {
    60
}
fn default_synth_velocity() -> f32 {
    0.85
}

/// Voicing types for the SYNTEC T-8+ 4-voice polyphonic Chord/Stab synth.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ChordType {
    Minor,
    Major,
    Minor7,
    Sus4,
    #[default]
    DubTechno,
    House9th,
}

/// Parameters for SYNTEC T-8+ Synth A (`ChordSynth`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct ChordSynthParams {
    #[serde(default)]
    pub chord_type: ChordType,
    #[serde(default = "default_chord_shape")]
    pub shape: f32,
    #[serde(default = "default_chord_cutoff")]
    pub cutoff: f32,
    #[serde(default = "default_chord_resonance")]
    pub resonance: f32,
    #[serde(default = "default_chord_decay")]
    pub decay: f32,
    #[serde(default = "default_chord_sidechain")]
    pub sidechain: f32,
    #[serde(default = "default_chord_level")]
    pub level: f32,
    #[serde(default = "default_chord_delay_send")]
    pub delay_send: f32,
    #[serde(default = "default_chord_reverb_send")]
    pub reverb_send: f32,
    #[serde(default = "default_true")]
    pub muted: bool,
}

impl Default for ChordSynthParams {
    fn default() -> Self {
        Self {
            chord_type: ChordType::DubTechno,
            shape: default_chord_shape(),
            cutoff: default_chord_cutoff(),
            resonance: default_chord_resonance(),
            decay: default_chord_decay(),
            sidechain: default_chord_sidechain(),
            level: default_chord_level(),
            delay_send: default_chord_delay_send(),
            reverb_send: default_chord_reverb_send(),
            muted: true,
        }
    }
}

impl ChordSynthParams {
    pub fn clamped(self) -> Self {
        Self {
            chord_type: self.chord_type,
            shape: self.shape.clamp(0.0, 1.0),
            cutoff: self.cutoff.clamp(0.0, 1.0),
            resonance: self.resonance.clamp(0.0, 1.0),
            decay: self.decay.clamp(0.0, 1.0),
            sidechain: self.sidechain.clamp(0.0, 1.0),
            level: self.level.clamp(0.0, 1.5),
            delay_send: self.delay_send.clamp(0.0, 1.0),
            reverb_send: self.reverb_send.clamp(0.0, 1.0),
            muted: self.muted,
        }
    }
}

/// Synthesis engines for the SYNTEC T-8+ Modern Lead/Pad synth.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum LeadEngine {
    #[default]
    FmPluck,
    Supersaw,
    DronePad,
}

/// Parameters for SYNTEC T-8+ Synth B (`LeadSynth`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct LeadSynthParams {
    #[serde(default)]
    pub engine: LeadEngine,
    #[serde(default = "default_half")]
    pub timbre: f32,
    #[serde(default = "default_lead_cutoff")]
    pub cutoff: f32,
    #[serde(default = "default_lead_decay")]
    pub decay: f32,
    #[serde(default = "default_lead_drive")]
    pub drive: f32,
    #[serde(default = "default_lead_sidechain")]
    pub sidechain: f32,
    #[serde(default = "default_lead_level")]
    pub level: f32,
    #[serde(default = "default_lead_delay_send")]
    pub delay_send: f32,
    #[serde(default = "default_lead_reverb_send")]
    pub reverb_send: f32,
    #[serde(default = "default_true")]
    pub muted: bool,
}

impl Default for LeadSynthParams {
    fn default() -> Self {
        Self {
            engine: LeadEngine::FmPluck,
            timbre: default_half(),
            cutoff: default_lead_cutoff(),
            decay: default_lead_decay(),
            drive: default_lead_drive(),
            sidechain: default_lead_sidechain(),
            level: default_lead_level(),
            delay_send: default_lead_delay_send(),
            reverb_send: default_lead_reverb_send(),
            muted: true,
        }
    }
}

impl LeadSynthParams {
    pub fn clamped(self) -> Self {
        Self {
            engine: self.engine,
            timbre: self.timbre.clamp(0.0, 1.0),
            cutoff: self.cutoff.clamp(0.0, 1.0),
            decay: self.decay.clamp(0.0, 1.0),
            drive: self.drive.clamp(0.0, 1.0),
            sidechain: self.sidechain.clamp(0.0, 1.0),
            level: self.level.clamp(0.0, 1.5),
            delay_send: self.delay_send.clamp(0.0, 1.0),
            reverb_send: self.reverb_send.clamp(0.0, 1.0),
            muted: self.muted,
        }
    }
}

/// Per-step note trigger for the SYNTEC T-8+ Modern Synth Rack (`ChordSynth` & `LeadSynth`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct SynthNoteStep {
    #[serde(default)]
    pub active: bool,
    #[serde(default = "default_synth_note")]
    pub note: u8,
    #[serde(default = "default_synth_velocity")]
    pub velocity: f32,
    #[serde(default)]
    pub accent: bool,
}

impl Default for SynthNoteStep {
    fn default() -> Self {
        Self {
            active: false,
            note: default_synth_note(),
            velocity: default_synth_velocity(),
            accent: false,
        }
    }
}

impl SynthNoteStep {
    pub fn clamped(self) -> Self {
        Self {
            active: self.active,
            note: self.note.clamp(24, 96),
            velocity: self.velocity.clamp(0.0, 1.0),
            accent: self.accent,
        }
    }
}

fn default_rhythm_accent_steps() -> Vec<bool> {
    vec![false; MAX_STEPS]
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pattern {
    pub name: String,
    pub bpm: f32,
    pub shuffle: f32,
    /// Rhythm last step (1..=32).
    pub last_step: usize,
    /// Independent Bass last step (1..=32) for authentic T-8 polyrhythms.
    #[serde(default = "default_sixteen")]
    pub bass_last_step: usize,
    /// Designated Fill-In pattern index (0..64) used by FILL TRG / FILL PTN.
    #[serde(default)]
    pub fill_pattern: Option<usize>,
    /// Enable/bypass recorded Motion automation lanes.
    #[serde(default = "default_true")]
    pub motion_enabled: bool,
    /// Per-step Motion parameter automation overrides.
    #[serde(default = "default_motion_steps")]
    pub motion_steps: [StepMotion; MAX_STEPS],
    /// SYNTEC T-8+ enable/bypass per-step Punch-In FX sequencer lane.
    #[serde(default)]
    pub fx_seq_enabled: bool,
    /// SYNTEC T-8+ per-step Punch-In FX + XY Pad sequencer lane.
    #[serde(default = "default_fx_steps")]
    pub fx_steps: [FxSeqStep; MAX_STEPS],
    /// SYNTEC T-8+ Synth A (`ChordSynth`) parameters (default muted for backwards compatibility).
    #[serde(default)]
    pub chord_synth: ChordSynthParams,
    /// SYNTEC T-8+ Synth B (`LeadSynth`) parameters (default muted for backwards compatibility).
    #[serde(default)]
    pub lead_synth: LeadSynthParams,
    /// SYNTEC T-8+ 32-step Chord/Stab sequencer lane.
    #[serde(default = "default_synth_steps")]
    pub chord_steps: [SynthNoteStep; MAX_STEPS],
    /// SYNTEC T-8+ 32-step Modern Lead/Pad sequencer lane.
    #[serde(default = "default_synth_steps")]
    pub lead_steps: [SynthNoteStep; MAX_STEPS],
    /// Official T-8 global rhythm accent lane (per step, 0..MAX_STEPS).
    #[serde(default = "default_rhythm_accent_steps")]
    pub rhythm_accent_steps: Vec<bool>,
    pub drum_steps: [[DrumStep; MAX_STEPS]; NUM_DRUM_TRACKS],
    pub bass_steps: [BassStep; MAX_STEPS],
    pub kit: KitParams,
    pub bass: BassParams,
    pub fx: FxParams,
    /// Official T-8 bass pattern Transpose in semitones (`-12..=12`).
    #[serde(default)]
    pub bass_transpose: i8,
    /// Official T-8 `r.SCL` rhythm step scale.
    #[serde(default)]
    pub rhythm_scale: RhythmScale,
    /// Official T-8 `b.Tri` — bass steps use an eighth-note triplet grid when true.
    #[serde(default)]
    pub bass_triplet: bool,
    /// Official T-8 `P.Syn` rhythm/bass pattern synchronization.
    #[serde(default)]
    pub pattern_sync: PatternSync,
}

impl Default for Pattern {
    fn default() -> Self {
        Self {
            name: "Init Pattern".to_string(),
            bpm: 124.0,
            shuffle: 0.0,
            last_step: 16,
            bass_last_step: 16,
            fill_pattern: None,
            motion_enabled: true,
            motion_steps: [StepMotion::default(); MAX_STEPS],
            fx_seq_enabled: false,
            fx_steps: [FxSeqStep::default(); MAX_STEPS],
            chord_synth: ChordSynthParams::default(),
            lead_synth: LeadSynthParams::default(),
            chord_steps: [SynthNoteStep::default(); MAX_STEPS],
            lead_steps: [SynthNoteStep::default(); MAX_STEPS],
            rhythm_accent_steps: default_rhythm_accent_steps(),
            drum_steps: [[DrumStep::default(); MAX_STEPS]; NUM_DRUM_TRACKS],
            bass_steps: [BassStep::default(); MAX_STEPS],
            kit: KitParams::default(),
            bass: BassParams::default(),
            fx: FxParams::default(),
            bass_transpose: 0,
            rhythm_scale: RhythmScale::Sixteen,
            bass_triplet: false,
            pattern_sync: PatternSync::Off,
        }
    }
}

impl Pattern {
    pub fn rhythm_second_page_empty(&self) -> bool {
        (16..MAX_STEPS).all(|s| {
            DrumTrack::ALL
                .iter()
                .all(|&t| !self.drum_steps[t.index()][s].active)
                && !self.rhythm_accent_steps.get(s).copied().unwrap_or(false)
                && self.motion_steps[s].is_empty()
                && self.fx_steps[s].punch_in == PunchInFx::Off
                && !self.chord_steps[s].active
                && !self.lead_steps[s].active
        })
    }

    pub fn bass_second_page_empty(&self) -> bool {
        (16..MAX_STEPS).all(|s| !self.bass_steps[s].active && !self.bass_steps[s].tie)
    }

    /// When last step extends from ≤16 to 32 and steps 17–32 are empty, copy 1–16 → 17–32.
    pub fn maybe_autocopy_second_page(&mut self, prev_last: usize, next_last: usize, bass: bool) {
        if prev_last > 16 || next_last <= 16 {
            return;
        }
        if bass {
            if self.bass_second_page_empty() {
                for s in 0..16 {
                    self.bass_steps[s + 16] = self.bass_steps[s];
                }
            }
        } else if self.rhythm_second_page_empty() {
            for track in 0..NUM_DRUM_TRACKS {
                for s in 0..16 {
                    self.drum_steps[track][s + 16] = self.drum_steps[track][s];
                }
            }
            if self.rhythm_accent_steps.len() < MAX_STEPS {
                self.rhythm_accent_steps.resize(MAX_STEPS, false);
            }
            for s in 0..16 {
                self.rhythm_accent_steps[s + 16] = self.rhythm_accent_steps[s];
                self.motion_steps[s + 16] = self.motion_steps[s];
                self.fx_steps[s + 16] = self.fx_steps[s];
                self.chord_steps[s + 16] = self.chord_steps[s];
                self.lead_steps[s + 16] = self.lead_steps[s];
            }
        }
    }

    pub fn shift_scope(&mut self, scope: PatternScope, steps: i32) {
        let n = MAX_STEPS as i32;
        let shift = ((steps % n) + n) % n;
        if shift == 0 {
            return;
        }
        let shift = shift as usize;
        if matches!(scope, PatternScope::All | PatternScope::Rhythm) {
            for track in 0..NUM_DRUM_TRACKS {
                let old = self.drum_steps[track];
                for i in 0..MAX_STEPS {
                    self.drum_steps[track][(i + shift) % MAX_STEPS] = old[i];
                }
            }
            if self.rhythm_accent_steps.len() < MAX_STEPS {
                self.rhythm_accent_steps.resize(MAX_STEPS, false);
            }
            let old_accent = self.rhythm_accent_steps.clone();
            for i in 0..MAX_STEPS {
                self.rhythm_accent_steps[(i + shift) % MAX_STEPS] = old_accent[i];
            }
            let old_motion = self.motion_steps;
            for i in 0..MAX_STEPS {
                self.motion_steps[(i + shift) % MAX_STEPS] = old_motion[i];
            }
            let old_fx = self.fx_steps;
            for i in 0..MAX_STEPS {
                self.fx_steps[(i + shift) % MAX_STEPS] = old_fx[i];
            }
            let old_chord = self.chord_steps;
            for i in 0..MAX_STEPS {
                self.chord_steps[(i + shift) % MAX_STEPS] = old_chord[i];
            }
            let old_lead = self.lead_steps;
            for i in 0..MAX_STEPS {
                self.lead_steps[(i + shift) % MAX_STEPS] = old_lead[i];
            }
        }
        if matches!(scope, PatternScope::All | PatternScope::Bass) {
            let old = self.bass_steps;
            for i in 0..MAX_STEPS {
                self.bass_steps[(i + shift) % MAX_STEPS] = old[i];
            }
        }
    }

    /// Rotate a single drum track's steps within `last_step` (`Some(track)`),
    /// or the bass track's steps within `bass_last_step` (`None`), circularly
    /// forward (`+1`) or backward (`-1`) without losing step data.
    pub fn shift_track_steps(&mut self, track: Option<DrumTrack>, steps: i32) {
        match track {
            Some(t) => {
                let len = self.last_step.clamp(1, MAX_STEPS);
                let n = len as i32;
                let shift = ((steps % n) + n) % n;
                if shift == 0 {
                    return;
                }
                self.drum_steps[t.index()][..len].rotate_right(shift as usize);
            }
            None => {
                let len = self.bass_last_step.clamp(1, MAX_STEPS);
                let n = len as i32;
                let shift = ((steps % n) + n) % n;
                if shift == 0 {
                    return;
                }
                self.bass_steps[..len].rotate_right(shift as usize);
            }
        }
    }

    pub fn copy_scope_from(&mut self, src: &Pattern, scope: PatternScope) {
        match scope {
            PatternScope::All => {
                let name = self.name.clone();
                *self = src.clone();
                self.name = name;
            }
            PatternScope::Rhythm => {
                self.drum_steps = src.drum_steps;
                self.rhythm_accent_steps = src.rhythm_accent_steps.clone();
                self.last_step = src.last_step;
                self.motion_steps = src.motion_steps;
                self.motion_enabled = src.motion_enabled;
                self.fx_seq_enabled = src.fx_seq_enabled;
                self.fx_steps = src.fx_steps;
                self.chord_synth = src.chord_synth;
                self.lead_synth = src.lead_synth;
                self.chord_steps = src.chord_steps;
                self.lead_steps = src.lead_steps;
                self.rhythm_scale = src.rhythm_scale;
                self.kit = src.kit.clone();
            }
            PatternScope::Bass => {
                self.bass_steps = src.bass_steps;
                self.bass_last_step = src.bass_last_step;
                self.bass_triplet = src.bass_triplet;
                self.bass_transpose = src.bass_transpose;
                self.bass = src.bass;
            }
        }
    }
}

impl Pattern {
    /// Factory Preset 1: Classic 303 Acid House (124 BPM, 16 steps)
    pub fn factory_acid_house() -> Self {
        let mut p = Self {
            name: "Acid 303".to_string(),
            bpm: 124.0,
            shuffle: 0.08,
            last_step: 16,
            bass_last_step: 16,
            fill_pattern: Some(2), // Pattern 03 is a ready-to-use Fill-In roll!
            ..Self::default()
        };
        for s in [0, 4, 8, 12] {
            p.drum_steps[DrumTrack::Bd.index()][s].active = true;
            p.drum_steps[DrumTrack::Bd.index()][s].accent = s == 0 || s == 8;
        }
        for s in [4, 12] {
            p.drum_steps[DrumTrack::Hc.index()][s].active = true;
        }
        for s in [4, 12, 15] {
            p.drum_steps[DrumTrack::Sd.index()][s].active = true;
            if s == 15 {
                p.drum_steps[DrumTrack::Sd.index()][s].velocity = 0.5;
                p.drum_steps[DrumTrack::Sd.index()][s].probability = 70;
            }
        }
        for s in [0, 2, 4, 6, 8, 10, 12, 14] {
            p.drum_steps[DrumTrack::Ch.index()][s].active = true;
            p.drum_steps[DrumTrack::Ch.index()][s].velocity = if s % 4 == 2 { 0.85 } else { 0.55 };
        }
        for s in [2, 10, 14] {
            p.drum_steps[DrumTrack::Oh.index()][s].active = true;
            p.drum_steps[DrumTrack::Oh.index()][s].velocity = 0.72;
        }
        let bass_line: &[(usize, u8, bool, bool)] = &[
            (0, 36, true, false),
            (2, 36, false, true),
            (3, 48, true, false),
            (5, 39, false, false),
            (6, 43, true, true),
            (7, 46, false, false),
            (8, 36, true, false),
            (10, 48, false, true),
            (11, 43, true, false),
            (13, 39, false, true),
            (14, 41, true, false),
            (15, 34, false, false),
        ];
        for &(step, note, accent, slide) in bass_line {
            p.bass_steps[step] = BassStep {
                active: true,
                note,
                accent,
                slide,
                probability: 100,
                gate: if slide { 0.95 } else { 0.55 },
                tie: false,
            };
        }
        p
    }

    /// Factory Preset 2: Electro 808 (128 BPM, 32 steps)
    pub fn factory_electro_808() -> Self {
        let mut p = Self {
            name: "Electro 808".to_string(),
            bpm: 128.0,
            shuffle: 0.04,
            last_step: 32,
            bass_last_step: 32,
            fill_pattern: Some(2),
            ..Self::default()
        };
        p.kit.voices[DrumTrack::Bd.index()].model = DrumVoiceModel::Tr808;
        p.kit.voices[DrumTrack::Bd.index()].decay = 0.78;
        p.bass.waveform = BassWaveform::Square;
        p.bass.cutoff = 0.42;
        p.bass.resonance = 0.55;

        for s in [0, 6, 10, 16, 22, 26, 29] {
            p.drum_steps[DrumTrack::Bd.index()][s].active = true;
        }
        for s in [4, 12, 20, 28] {
            p.drum_steps[DrumTrack::Sd.index()][s].active = true;
            p.drum_steps[DrumTrack::Hc.index()][s].active = true;
        }
        for s in (0..32).step_by(2) {
            p.drum_steps[DrumTrack::Ch.index()][s].active = true;
            if s == 14 || s == 30 {
                p.drum_steps[DrumTrack::Ch.index()][s].sub_step = SubStepMode::Double;
            }
        }
        for s in [14, 30] {
            p.drum_steps[DrumTrack::Tom.index()][s].active = true;
        }
        let bass_line: &[(usize, u8, bool, bool)] = &[
            (0, 33, true, false),
            (3, 33, false, false),
            (6, 36, true, true),
            (8, 40, false, false),
            (10, 33, false, false),
            (14, 45, true, false),
            (16, 33, true, false),
            (19, 36, false, true),
            (22, 38, true, false),
            (24, 40, false, false),
            (28, 43, true, true),
            (30, 45, true, false),
        ];
        for &(step, note, accent, slide) in bass_line {
            p.bass_steps[step] = BassStep {
                active: true,
                note,
                accent,
                slide,
                probability: 100,
                gate: 0.6,
                tie: false,
            };
        }
        p
    }

    /// Factory Preset 3: Ready-made Snare/Tom/Clap Roll Fill-In (Pattern A03)
    pub fn factory_fill_roll() -> Self {
        let mut p = Self {
            name: "Acid Fill".to_string(),
            bpm: 124.0,
            shuffle: 0.0,
            last_step: 16,
            bass_last_step: 16,
            ..Self::default()
        };
        for s in [0, 4, 8, 12, 14] {
            p.drum_steps[DrumTrack::Bd.index()][s].active = true;
        }
        for s in [8, 10, 12, 13, 14, 15] {
            p.drum_steps[DrumTrack::Sd.index()][s] = DrumStep {
                active: true,
                velocity: 0.55 + (s - 8) as f32 * 0.06,
                accent: s >= 14,
                probability: 100,
                sub_step: if s == 15 { SubStepMode::Double } else { SubStepMode::Off },
                sub_step_probability: 100,
                ..DrumStep::default()
            };
        }
        for s in [9, 11, 13, 15] {
            p.drum_steps[DrumTrack::Tom.index()][s].active = true;
        }
        p.drum_steps[DrumTrack::Hc.index()][12].active = true;
        p.drum_steps[DrumTrack::Hc.index()][15].active = true;
        p.drum_steps[DrumTrack::Oh.index()][14].active = true;
        for (i, &note) in [36_u8, 39, 43, 48].iter().enumerate() {
            let s = 12 + i;
            p.bass_steps[s] = BassStep {
                active: true,
                note,
                accent: i >= 2,
                slide: i == 1 || i == 2,
                probability: 100,
                gate: 0.75,
                tie: false,
            };
        }
        p
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PatternBank {
    pub active_pattern: usize,
    pub patterns: Vec<Pattern>,
    /// Optional Pattern Chain sequence (e.g. [0, 0, 1, 2]). Empty = loop active pattern.
    #[serde(default)]
    pub chain: Vec<usize>,
}

impl Default for PatternBank {
    fn default() -> Self {
        let mut patterns = Vec::with_capacity(NUM_PATTERNS);
        patterns.push(Pattern::factory_acid_house());
        patterns.push(Pattern::factory_electro_808());
        patterns.push(Pattern::factory_fill_roll());
        for i in 3..NUM_PATTERNS {
            let mut p = Pattern::default();
            p.name = format!("Pattern {:02}", i + 1);
            patterns.push(p);
        }
        Self {
            active_pattern: 0,
            patterns,
            chain: Vec::new(),
        }
    }
}

/// Momentary Punch-in FX modes (hold = active, release = clean return or Release FX).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum PunchInFx {
    #[default]
    Off,
    BeatRepeatQuarter,
    BeatRepeatEighth,
    BeatRepeatSixteenth,
    TapeStop,
    FilterRoll,
    NoiseRiser,
    Crush,
    Comb,
    Gater,
    WashOut,
    DubFreeze,
    Reverse,
}

/// Per-step Punch-In FX + XY Pad automation snapshot for the 32-step FX Sequencer.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct FxSeqStep {
    #[serde(default)]
    pub punch_in: PunchInFx,
    #[serde(default = "default_half")]
    pub x: f32,
    #[serde(default = "default_half")]
    pub y: f32,
}

impl Default for FxSeqStep {
    fn default() -> Self {
        Self {
            punch_in: PunchInFx::Off,
            x: 0.5,
            y: 0.5,
        }
    }
}

/// Transition Release FX triggered on Punch-in release or drop.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ReleaseFx {
    #[default]
    Off,
    EchoOut,
    Backspin,
}

/// Engine-level Master DJ Stage parameters (persist across pattern switches, fills, and reloads).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct MasterDjParams {
    /// Low band isolator gain (`0.0..=2.0`, unity `1.0`).
    #[serde(default = "default_one")]
    pub iso_low: f32,
    /// Mid band isolator gain (`0.0..=2.0`, unity `1.0`).
    #[serde(default = "default_one")]
    pub iso_mid: f32,
    /// High band isolator gain (`0.0..=2.0`, unity `1.0`).
    #[serde(default = "default_one")]
    pub iso_high: f32,
    /// Instant Low band full kill switch.
    #[serde(default)]
    pub kill_low: bool,
    /// Instant Mid band full kill switch.
    #[serde(default)]
    pub kill_mid: bool,
    /// Instant High band full kill switch.
    #[serde(default)]
    pub kill_high: bool,
    /// Master bipolar DJ filter (`-1.0` LPF <-> `0.0` bypass <-> `+1.0` HPF).
    #[serde(default)]
    pub filter: f32,
    /// Master filter resonance (`0.0..=1.0`).
    #[serde(default = "default_dj_reso")]
    pub filter_resonance: f32,
    /// Active momentary Punch-in FX.
    #[serde(default)]
    pub punch_in: PunchInFx,
    /// Armed Release FX triggered when releasing a Punch-in FX (or via `TriggerReleaseFx`).
    #[serde(default)]
    pub release_fx: ReleaseFx,
    /// SYNTEC T-8+ XY Pad X axis (`0.0..=1.0`, default `0.5`) — frequency / rate / division.
    #[serde(default = "default_half")]
    pub punch_in_x: f32,
    /// SYNTEC T-8+ XY Pad Y axis (`0.0..=1.0`, default `0.5`) — depth / mix / feedback / resonance.
    #[serde(default = "default_half")]
    pub punch_in_y: f32,
    /// SYNTEC T-8+ Latch/Hold state for Punch-in FX pads.
    #[serde(default)]
    pub punch_in_hold: bool,
}

fn default_dj_reso() -> f32 {
    0.25
}

impl Default for MasterDjParams {
    fn default() -> Self {
        Self {
            iso_low: 1.0,
            iso_mid: 1.0,
            iso_high: 1.0,
            kill_low: false,
            kill_mid: false,
            kill_high: false,
            filter: 0.0,
            filter_resonance: 0.25,
            punch_in: PunchInFx::Off,
            release_fx: ReleaseFx::Off,
            punch_in_x: 0.5,
            punch_in_y: 0.5,
            punch_in_hold: false,
        }
    }
}

impl MasterDjParams {
    /// Returns true when the DJ stage is completely neutral (bit-transparent).
    /// XY Pad coordinates and hold latch alone do not break neutrality while `punch_in == Off`.
    pub fn is_neutral(&self) -> bool {
        (self.iso_low - 1.0).abs() < 1e-4
            && (self.iso_mid - 1.0).abs() < 1e-4
            && (self.iso_high - 1.0).abs() < 1e-4
            && !self.kill_low
            && !self.kill_mid
            && !self.kill_high
            && self.filter.abs() < 1e-4
            && self.punch_in == PunchInFx::Off
    }
}

/// Engine-level A/B Performance Scene parameter offsets (all in `-1.0..=1.0`, `0.0` = neutral).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, Default)]
pub struct PerformanceScene {
    #[serde(default)]
    pub bass_cutoff: f32,
    #[serde(default)]
    pub bass_resonance: f32,
    #[serde(default)]
    pub bass_env_mod: f32,
    #[serde(default)]
    pub bass_decay: f32,
    #[serde(default)]
    pub drum_decay: f32,
    #[serde(default)]
    pub drum_tune: f32,
    #[serde(default)]
    pub delay_send: f32,
    #[serde(default)]
    pub reverb_send: f32,
    #[serde(default)]
    pub overdrive_drive: f32,
    #[serde(default)]
    pub dj_filter: f32,
    #[serde(default)]
    pub iso_low: f32,
    #[serde(default)]
    pub iso_mid: f32,
    #[serde(default)]
    pub iso_high: f32,
}

impl PerformanceScene {
    pub fn clamped(self) -> Self {
        Self {
            bass_cutoff: self.bass_cutoff.clamp(-1.0, 1.0),
            bass_resonance: self.bass_resonance.clamp(-1.0, 1.0),
            bass_env_mod: self.bass_env_mod.clamp(-1.0, 1.0),
            bass_decay: self.bass_decay.clamp(-1.0, 1.0),
            drum_decay: self.drum_decay.clamp(-1.0, 1.0),
            drum_tune: self.drum_tune.clamp(-1.0, 1.0),
            delay_send: self.delay_send.clamp(-1.0, 1.0),
            reverb_send: self.reverb_send.clamp(-1.0, 1.0),
            overdrive_drive: self.overdrive_drive.clamp(-1.0, 1.0),
            dj_filter: self.dj_filter.clamp(-1.0, 1.0),
            iso_low: self.iso_low.clamp(-1.0, 1.0),
            iso_mid: self.iso_mid.clamp(-1.0, 1.0),
            iso_high: self.iso_high.clamp(-1.0, 1.0),
        }
    }

    pub fn is_neutral(&self) -> bool {
        self.bass_cutoff == 0.0
            && self.bass_resonance == 0.0
            && self.bass_env_mod == 0.0
            && self.bass_decay == 0.0
            && self.drum_decay == 0.0
            && self.drum_tune == 0.0
            && self.delay_send == 0.0
            && self.reverb_send == 0.0
            && self.overdrive_drive == 0.0
            && self.dj_filter == 0.0
            && self.iso_low == 0.0
            && self.iso_mid == 0.0
            && self.iso_high == 0.0
    }
}

/// Engine-level Control All global live offsets (`-1.0..=1.0`, default `0.0`) with Safe Kick protection.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct ControlAllParams {
    #[serde(default)]
    pub decay: f32,
    #[serde(default)]
    pub tune: f32,
    #[serde(default)]
    pub filter: f32,
    #[serde(default)]
    pub drive: f32,
    #[serde(default)]
    pub send: f32,
    #[serde(default = "default_true")]
    pub safe_kick: bool,
}

impl Default for ControlAllParams {
    fn default() -> Self {
        Self {
            decay: 0.0,
            tune: 0.0,
            filter: 0.0,
            drive: 0.0,
            send: 0.0,
            safe_kick: true,
        }
    }
}

impl ControlAllParams {
    pub fn clamped(self) -> Self {
        Self {
            decay: self.decay.clamp(-1.0, 1.0),
            tune: self.tune.clamp(-1.0, 1.0),
            filter: self.filter.clamp(-1.0, 1.0),
            drive: self.drive.clamp(-1.0, 1.0),
            send: self.send.clamp(-1.0, 1.0),
            safe_kick: self.safe_kick,
        }
    }

    pub fn offsets_neutral(&self) -> bool {
        self.decay == 0.0
            && self.tune == 0.0
            && self.filter == 0.0
            && self.drive == 0.0
            && self.send == 0.0
    }
}

/// Engine-level Transition Looper / Freeze Buffer parameters.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct TransitionLooperParams {
    #[serde(default)]
    pub frozen: bool,
    #[serde(default = "default_looper_bars")]
    pub bars: u8,
    #[serde(default = "default_one")]
    pub mix: f32,
    #[serde(default)]
    pub filter: f32,
}

impl Default for TransitionLooperParams {
    fn default() -> Self {
        Self {
            frozen: false,
            bars: default_looper_bars(),
            mix: default_one(),
            filter: 0.0,
        }
    }
}

impl TransitionLooperParams {
    pub fn clamped(self) -> Self {
        Self {
            frozen: self.frozen,
            bars: self.bars.clamp(1, 2),
            mix: self.mix.clamp(0.0, 1.0),
            filter: self.filter.clamp(-1.0, 1.0),
        }
    }
}

/// Musical scales supported by engine-level Harmonic Scale Lock.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum MusicalScale {
    #[default]
    Minor,
    Phrygian,
    Dorian,
    HarmonicMinor,
    MinorPentatonic,
    Major,
    Mixolydian,
    Chromatic,
}

/// Engine-level Harmonic Scale Lock parameters.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScaleLockParams {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub root: u8,
    #[serde(default)]
    pub scale: MusicalScale,
}

impl Default for ScaleLockParams {
    fn default() -> Self {
        Self {
            enabled: false,
            root: 0,
            scale: MusicalScale::Minor,
        }
    }
}

impl ScaleLockParams {
    pub fn clamped(self) -> Self {
        Self {
            enabled: self.enabled,
            root: self.root % 12,
            scale: self.scale,
        }
    }
}

/// Built-in procedural club stem presets synced to BPM and Scale Lock.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BuiltinLoopPreset {
    WarmPad,
    DubChord,
    VocalChop,
    ClubRiser,
}

fn default_loop_slot_level() -> f32 {
    0.85
}

/// Pitch-shifting playback mode for Loop / Sampler slots.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum SamplePitchMode {
    #[default]
    Varispeed,
    TimeStretch,
}

/// Per-slot parameters for the 4-slot quantized Loop / Stem Deck.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct LoopSlotParams {
    #[serde(default = "default_loop_slot_level")]
    pub level: f32,
    #[serde(default)]
    pub pan: f32,
    #[serde(default)]
    pub one_shot: bool,
    #[serde(default = "default_half")]
    pub sidechain: f32,
    #[serde(default)]
    pub muted: bool,
    #[serde(default = "default_true")]
    pub quantized_launch: bool,
    #[serde(default)]
    pub pitch_semitones: f32,
    #[serde(default)]
    pub pitch_mode: SamplePitchMode,
    #[serde(default)]
    pub start_norm: f32,
    #[serde(default = "default_one")]
    pub end_norm: f32,
    #[serde(default)]
    pub reverse: bool,
    #[serde(default)]
    pub drive: f32,
    #[serde(default)]
    pub filter: f32,
    #[serde(default)]
    pub fx_send: f32,
}

impl Default for LoopSlotParams {
    fn default() -> Self {
        Self {
            level: default_loop_slot_level(),
            pan: 0.0,
            one_shot: false,
            sidechain: default_half(),
            muted: false,
            quantized_launch: true,
            pitch_semitones: 0.0,
            pitch_mode: SamplePitchMode::Varispeed,
            start_norm: 0.0,
            end_norm: default_one(),
            reverse: false,
            drive: 0.0,
            filter: 0.0,
            fx_send: 0.0,
        }
    }
}

impl LoopSlotParams {
    pub fn clamped(self) -> Self {
        let start_norm = self.start_norm.clamp(0.0, 0.95);
        let min_end = 0.05_f32.max(start_norm + 0.02);
        let end_norm = self.end_norm.clamp(min_end, 1.0);
        Self {
            level: self.level.clamp(0.0, 3.0),
            pan: self.pan.clamp(-1.0, 1.0),
            one_shot: self.one_shot,
            sidechain: self.sidechain.clamp(0.0, 1.0),
            muted: self.muted,
            quantized_launch: self.quantized_launch,
            pitch_semitones: self.pitch_semitones.clamp(-12.0, 12.0),
            pitch_mode: self.pitch_mode,
            start_norm,
            end_norm,
            reverse: self.reverse,
            drive: self.drive.clamp(0.0, 1.0),
            filter: self.filter.clamp(-1.0, 1.0),
            fx_send: self.fx_send.clamp(0.0, 1.0),
        }
    }
}

/// Commands pushed from UI/Tauri/WASM to the real-time audio engine.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum EngineCommand {
    SetPlaying { playing: bool },
    SetBpm { bpm: f32 },
    SetShuffle { shuffle: f32 },
    SetLastStep { last_step: usize },
    SetBassLastStep { last_step: usize },
    SetBassTranspose { semitones: i8 },
    SetRhythmScale { scale: RhythmScale },
    SetBassTriplet { enabled: bool },
    SetPatternSync { mode: PatternSync },
    ShiftPattern { scope: PatternScope, steps: i8 },
    ShiftTrackSteps { track: Option<DrumTrack>, steps: i32 },
    CopyPattern { dest: usize, scope: PatternScope },
    ReloadPattern { scope: PatternScope },
    CommitBank,
    SetStepLoop { start: Option<usize>, length: usize },
    SelectPattern { index: usize },
    LoadPattern { index: usize, pattern: Box<Pattern> },
    SetFillPattern { pattern_index: Option<usize> },
    TriggerFill,
    SetPatternChain { chain: Vec<usize> },
    SetMasterProbability { probability: u8 },
    SetMotionEnabled { enabled: bool },
    SetMotionStep { step: usize, param: MotionParam, value: Option<f32> },
    ClearMotion,
    SetDrumStep { track: DrumTrack, step: usize, value: DrumStep },
    SetRhythmAccentStep { step: usize, accent: bool },
    SetBassStep { step: usize, value: BassStep },
    SetDrumVoice { track: DrumTrack, params: DrumVoiceParams },
    SetDrumVoiceDrift { track: DrumTrack, drift: f32 },
    SetKitMorph { morph: f32 },
    SetKitParams { params: KitParams },
    SetBassParams { params: BassParams },
    SetFxParams { params: FxParams },
    TriggerDrum { track: DrumTrack, velocity: f32, accent: bool },
    TriggerBassNote { note: u8, accent: bool, slide: bool },
    ReleaseBassNote,
    LoadMixIn { samples_l: Vec<f32>, samples_r: Vec<f32>, looping: bool },
    SetMixInPlaying { playing: bool },
    ClearMixIn,
    SetMasterDjParams { params: MasterDjParams },
    SetPunchInFx { fx: PunchInFx },
    SetPunchInXy { x: f32, y: f32 },
    SetPunchInHold { hold: bool },
    SetFxSeqEnabled { enabled: bool },
    SetFxSeqStep { step: usize, value: FxSeqStep },
    ClearFxSeq,
    SetChordSynthParams { params: ChordSynthParams },
    SetChordStep { step: usize, value: SynthNoteStep },
    TriggerChordPreview { note: u8, velocity: f32 },
    SetLeadSynthParams { params: LeadSynthParams },
    SetLeadStep { step: usize, value: SynthNoteStep },
    TriggerLeadPreview { note: u8, velocity: f32 },
    ClearModernSynths,
    TriggerReleaseFx { fx: ReleaseFx },
    ResetMasterDj,
    SetSceneA { scene: PerformanceScene },
    SetSceneB { scene: PerformanceScene },
    SetCrossfader { position: f32 },
    SetControlAll { params: ControlAllParams },
    ArmDropSnapback { quantized_to_bar: bool, release_fx: ReleaseFx },
    CancelDropSnapback,
    SetTransitionLooper { params: TransitionLooperParams },
    ToggleTransitionFreeze { bars: u8 },
    SetScaleLock { params: ScaleLockParams },
    LoadLoopSlot { slot: usize, samples_l: Vec<f32>, samples_r: Vec<f32>, params: LoopSlotParams },
    LoadBuiltinLoopSlot { slot: usize, preset: BuiltinLoopPreset },
    SetLoopSlotParams { slot: usize, params: LoopSlotParams },
    TriggerLoopSlot { slot: usize },
    StopLoopSlot { slot: usize, immediate: bool },
    ClearLoopSlot { slot: usize },
    TriggerSlotPitchNote { slot: usize, semitones: f32 },
    ReleaseSlotPitchNote { slot: usize },
    ArmSlotResample { slot: usize, bars: u8 },
    CancelSlotResample,
    SetSongMode { enabled: bool },
    SetSongArrangement { arrangement: Box<SongArrangement> },
    SeekSongBar { bar: u16 },
    SeekSongPosition { bar_pos: f32 },
    LoadSongBuffer { buffer_id: u32, samples_l: Vec<f32>, samples_r: Vec<f32> },
    RemoveSongBuffer { buffer_id: u32 },
    ArmSongCapture {
        track_index: usize,
        start_bar: f32,
        bars: u8,
        #[serde(default)]
        duration_bars: f32,
        source: SongCaptureSource,
        buffer_id: u32,
        clip_id: u32,
        label: String,
    },
    CancelSongCapture,
    FinishSongCaptureEarly,
}

fn default_phrase_step() -> u8 {
    1
}

/// Real-time telemetry read by UI (~30-60 Hz) without locking audio.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct TelemetrySnapshot {
    pub playing: bool,
    pub current_step: usize,
    pub bass_step: usize,
    pub active_pattern: usize,
    pub bpm: f32,
    pub peak_left: f32,
    pub peak_right: f32,
    pub sidechain_gain: f32,
    pub fill_active: bool,
    pub chain_pos: Option<usize>,
    pub mix_in_loaded: bool,
    pub mix_in_playing: bool,
    /// Sample-accurate completed 4-beat bars since transport start.
    #[serde(default)]
    pub bar_count: u32,
    /// Current beat position (1..=16) inside the active 4-bar DJ phrase.
    #[serde(default = "default_phrase_step")]
    pub phrase_step: u8,
    /// Continuous fractional position (0.0..1.0) within the current quarter-note beat.
    #[serde(default)]
    pub beat_phase: f32,
    /// Smoothed Low-band (<200 Hz) output meter peak.
    #[serde(default)]
    pub band_low: f32,
    /// Smoothed Mid-band (200 Hz–2.5 kHz) output meter peak.
    #[serde(default)]
    pub band_mid: f32,
    /// Smoothed High-band (>2.5 kHz) output meter peak.
    #[serde(default)]
    pub band_high: f32,
    /// True while a momentary Punch-in FX is active in Master DJ Stage.
    #[serde(default)]
    pub punch_in_active: bool,
    /// True while a Release FX tail (EchoOut / Backspin) is sounding.
    #[serde(default)]
    pub release_fx_active: bool,
    /// True while the Transition Looper is actively frozen.
    #[serde(default)]
    pub looper_frozen: bool,
    /// Normalized playback phase (0.0..1.0) inside the frozen loop slice.
    #[serde(default)]
    pub looper_phase: f32,
    /// True while a quantized bar-1 drop snapback is armed.
    #[serde(default)]
    pub snapback_armed: bool,
    /// Active Scene A↔B crossfader position (0.0..=1.0).
    #[serde(default)]
    pub crossfader: f32,
    /// True while Harmonic Scale Lock is enabled.
    #[serde(default)]
    pub scale_lock_enabled: bool,
    /// Active Harmonic Scale Lock root pitch class (0..=11, C=0).
    #[serde(default)]
    pub scale_root: u8,
    /// Per-slot buffer loaded status for the 4-slot Loop Deck.
    #[serde(default)]
    pub loop_slot_loaded: [bool; NUM_LOOP_SLOTS],
    /// Per-slot playing status for the 4-slot Loop Deck.
    #[serde(default)]
    pub loop_slot_playing: [bool; NUM_LOOP_SLOTS],
    /// Per-slot quantized launch/stop armed status for the 4-slot Loop Deck.
    #[serde(default)]
    pub loop_slot_queued: [bool; NUM_LOOP_SLOTS],
    /// Per-slot normalized playback phase (0.0..1.0) for the 4-slot Loop Deck.
    #[serde(default)]
    pub loop_slot_phase: [f32; NUM_LOOP_SLOTS],
    /// Armed or actively resampling target slot index (0..3), or None when idle.
    #[serde(default)]
    pub resample_slot: Option<u8>,
    /// True while the internal resampler is actively capturing samples.
    #[serde(default)]
    pub resample_recording: bool,
    /// Normalized capture progress (0.0..=1.0) for the internal resampler.
    #[serde(default)]
    pub resample_progress: f32,
    /// True while Song Studio arrangement mode is active.
    #[serde(default)]
    pub song_mode: bool,
    /// Current 0-indexed bar in the Song Studio timeline.
    #[serde(default)]
    pub song_bar: u16,
    /// Current quarter-note beat (0..=3) inside `song_bar`.
    #[serde(default)]
    pub song_beat: u8,
    /// Continuous fractional Song playhead in bars.
    #[serde(default)]
    pub song_playhead_bars: f32,
    /// True while Song multi-layer capture is armed waiting for bar wrap.
    #[serde(default)]
    pub song_capture_armed: bool,
    /// True while Song multi-layer capture is actively recording PCM.
    #[serde(default)]
    pub song_capture_recording: bool,
    /// Normalized capture progress (0.0..=1.0) for Song multi-layer recording.
    #[serde(default)]
    pub song_capture_progress: f32,
    /// Buffer ID of the most recently completed internal Song capture, if any.
    #[serde(default)]
    pub song_last_captured_buffer_id: Option<u32>,
    /// Clip ID of the most recently completed internal Song capture, if any.
    #[serde(default)]
    pub song_last_captured_clip_id: Option<u32>,
}

impl Default for TelemetrySnapshot {
    fn default() -> Self {
        Self {
            playing: false,
            current_step: 0,
            bass_step: 0,
            active_pattern: 0,
            bpm: 0.0,
            peak_left: 0.0,
            peak_right: 0.0,
            sidechain_gain: 0.0,
            fill_active: false,
            chain_pos: None,
            mix_in_loaded: false,
            mix_in_playing: false,
            bar_count: 0,
            phrase_step: 1,
            beat_phase: 0.0,
            band_low: 0.0,
            band_mid: 0.0,
            band_high: 0.0,
            punch_in_active: false,
            release_fx_active: false,
            looper_frozen: false,
            looper_phase: 0.0,
            snapback_armed: false,
            crossfader: 0.0,
            scale_lock_enabled: false,
            scale_root: 0,
            loop_slot_loaded: [false; NUM_LOOP_SLOTS],
            loop_slot_playing: [false; NUM_LOOP_SLOTS],
            loop_slot_queued: [false; NUM_LOOP_SLOTS],
            loop_slot_phase: [0.0; NUM_LOOP_SLOTS],
            resample_slot: None,
            resample_recording: false,
            resample_progress: 0.0,
            song_mode: false,
            song_bar: 0,
            song_beat: 0,
            song_playhead_bars: 0.0,
            song_capture_armed: false,
            song_capture_recording: false,
            song_capture_progress: 0.0,
            song_last_captured_buffer_id: None,
            song_last_captured_clip_id: None,
        }
    }
}
