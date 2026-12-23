use serde::{Deserialize, Serialize};

pub const NUM_DRUM_TRACKS: usize = 6;
pub const MAX_STEPS: usize = 32;
pub const NUM_PATTERNS: usize = 64;

/// The 6 TR-heritage rhythm tracks on the Roland AIRA Compact T-8.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum DrumTrack {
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

/// Alternate voice modes available on T-8 drum channels.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DrumVoiceModel {
    Tr909,
    Tr808,
    Tr606,
}

/// Per-track sound shaping parameters (normalized 0.0..=1.0 unless noted).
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
}

impl DrumVoiceParams {
    pub fn default_for(track: DrumTrack) -> Self {
        match track {
            DrumTrack::Bd => Self {
                level: 0.90,
                tune: 0.42,
                decay: 0.55,
                tone: 0.50,
                pan: 0.0,
                delay_send: 0.0,
                reverb_send: 0.05,
                muted: false,
                model: DrumVoiceModel::Tr909,
            },
            DrumTrack::Sd => Self {
                level: 0.80,
                tune: 0.50,
                decay: 0.45,
                tone: 0.60,
                pan: 0.0,
                delay_send: 0.12,
                reverb_send: 0.25,
                muted: false,
                model: DrumVoiceModel::Tr606,
            },
            DrumTrack::Tom => Self {
                level: 0.72,
                tune: 0.45,
                decay: 0.48,
                tone: 0.50,
                pan: -0.15,
                delay_send: 0.10,
                reverb_send: 0.20,
                muted: false,
                model: DrumVoiceModel::Tr808,
            },
            DrumTrack::Hc => Self {
                level: 0.75,
                tune: 0.50,
                decay: 0.42,
                tone: 0.58,
                pan: 0.12,
                delay_send: 0.22,
                reverb_send: 0.30,
                muted: false,
                model: DrumVoiceModel::Tr808,
            },
            DrumTrack::Ch => Self {
                level: 0.65,
                tune: 0.52,
                decay: 0.22,
                tone: 0.62,
                pan: -0.18,
                delay_send: 0.08,
                reverb_send: 0.10,
                muted: false,
                model: DrumVoiceModel::Tr606,
            },
            DrumTrack::Oh => Self {
                level: 0.62,
                tune: 0.52,
                decay: 0.60,
                tone: 0.62,
                pan: 0.18,
                delay_send: 0.14,
                reverb_send: 0.18,
                muted: false,
                model: DrumVoiceModel::Tr606,
            },
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct KitParams {
    pub voices: [DrumVoiceParams; NUM_DRUM_TRACKS],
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
        }
    }
}

/// Master and send effects parameters matching the AIRA Compact T-8.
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
}

impl Default for FxParams {
    fn default() -> Self {
        Self {
            master_volume: 0.85,
            overdrive_drive: 0.18,
            overdrive_tone: 0.65,
            delay_level: 0.30,
            delay_time_steps: 3.0, // dotted-eighth style (3 sixteenth steps)
            delay_feedback: 0.38,
            reverb_level: 0.26,
            reverb_decay: 0.52,
            sidechain_depth: 0.42,
            sidechain_release: 0.35,
        }
    }
}

/// Sub-step subdivisions supported by T-8 TR-REC (1 = normal, 2/3/4 = ratchet, 0 = flam).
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
    pub velocity: f32,    // 0.0..=1.0
    pub accent: bool,
    pub probability: u8,  // 0..=100
    pub sub_step: SubStepMode,
}

impl Default for DrumStep {
    fn default() -> Self {
        Self {
            active: false,
            velocity: 0.85,
            accent: false,
            probability: 100,
            sub_step: SubStepMode::Off,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct BassStep {
    pub active: bool,
    pub note: u8,         // MIDI note number, e.g. 36 (C2) .. 72 (C5)
    pub accent: bool,
    pub slide: bool,
    pub probability: u8,  // 0..=100
    pub gate: f32,        // 0.1..=1.0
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
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pattern {
    pub name: String,
    pub bpm: f32,
    pub shuffle: f32,         // -0.5..=0.5 (0.0 = straight)
    pub last_step: usize,     // 1..=32
    pub drum_steps: [[DrumStep; MAX_STEPS]; NUM_DRUM_TRACKS],
    pub bass_steps: [BassStep; MAX_STEPS],
    pub kit: KitParams,
    pub bass: BassParams,
    pub fx: FxParams,
}

impl Default for Pattern {
    fn default() -> Self {
        Self {
            name: "Init Pattern".to_string(),
            bpm: 124.0,
            shuffle: 0.0,
            last_step: 16,
            drum_steps: [[DrumStep::default(); MAX_STEPS]; NUM_DRUM_TRACKS],
            bass_steps: [BassStep::default(); MAX_STEPS],
            kit: KitParams::default(),
            bass: BassParams::default(),
            fx: FxParams::default(),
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
        // Iconic acid bassline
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
            };
        }
        p
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PatternBank {
    pub active_pattern: usize,
    pub patterns: Vec<Pattern>,
}

impl Default for PatternBank {
    fn default() -> Self {
        let mut patterns = Vec::with_capacity(NUM_PATTERNS);
        patterns.push(Pattern::factory_acid_house());
        patterns.push(Pattern::factory_electro_808());
        for i in 2..NUM_PATTERNS {
            let mut p = Pattern::default();
            p.name = format!("Pattern {:02}", i + 1);
            patterns.push(p);
        }
        Self {
            active_pattern: 0,
            patterns,
        }
    }
}

/// Commands pushed from the UI/Tauri thread to the real-time audio thread via lock-free SPSC queue.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum EngineCommand {
    SetPlaying { playing: bool },
    SetBpm { bpm: f32 },
    SetShuffle { shuffle: f32 },
    SetLastStep { last_step: usize },
    SetStepLoop { start: Option<usize>, length: usize },
    SelectPattern { index: usize },
    LoadPattern { index: usize, pattern: Box<Pattern> },
    SetDrumStep { track: DrumTrack, step: usize, value: DrumStep },
    SetBassStep { step: usize, value: BassStep },
    SetDrumVoice { track: DrumTrack, params: DrumVoiceParams },
    SetBassParams { params: BassParams },
    SetFxParams { params: FxParams },
    TriggerDrum { track: DrumTrack, velocity: f32, accent: bool },
    TriggerBassNote { note: u8, accent: bool, slide: bool },
    ReleaseBassNote,
}

/// Real-time telemetry read by UI (~30-60 Hz) without locking audio.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
pub struct TelemetrySnapshot {
    pub playing: bool,
    pub current_step: usize,
    pub active_pattern: usize,
    pub bpm: f32,
    pub peak_left: f32,
    pub peak_right: f32,
    pub sidechain_gain: f32,
}
