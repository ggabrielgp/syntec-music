pub mod bass303;
pub mod drums;
pub mod params;

pub use bass303::{Bass303, BassOutput};
pub use drums::{DrumBusOutput, DrumKit};
pub use params::*;

/// Real-time audio engine root (expanded incrementally across Slices 1-5).
pub struct SynthEngine {
    sample_rate: f32,
    playing: bool,
    current_step: usize,
    sample_counter: u64,
    bank: PatternBank,
    drums: DrumKit,
    bass: Bass303,
    peak_l: f32,
    peak_r: f32,
}

impl SynthEngine {
    pub fn new(sample_rate: f32) -> Self {
        Self {
            sample_rate: sample_rate.max(8_000.0),
            playing: false,
            current_step: 0,
            sample_counter: 0,
            bank: PatternBank::default(),
            drums: DrumKit::new(),
            bass: Bass303::new(),
            peak_l: 0.0,
            peak_r: 0.0,
        }
    }

    pub fn sample_rate(&self) -> f32 {
        self.sample_rate
    }

    pub fn active_pattern(&self) -> &Pattern {
        &self.bank.patterns[self.bank.active_pattern]
    }

    pub fn active_pattern_mut(&mut self) -> &mut Pattern {
        &mut self.bank.patterns[self.bank.active_pattern]
    }

    pub fn bank(&self) -> &PatternBank {
        &self.bank
    }

    pub fn apply_command(&mut self, cmd: EngineCommand) {
        match cmd {
            EngineCommand::SetPlaying { playing } => {
                self.playing = playing;
                if !playing {
                    self.current_step = 0;
                    self.sample_counter = 0;
                }
            }
            EngineCommand::SetBpm { bpm } => {
                self.active_pattern_mut().bpm = bpm.clamp(40.0, 300.0);
            }
            EngineCommand::SetShuffle { shuffle } => {
                self.active_pattern_mut().shuffle = shuffle.clamp(-0.5, 0.5);
            }
            EngineCommand::SetLastStep { last_step } => {
                self.active_pattern_mut().last_step = last_step.clamp(1, MAX_STEPS);
            }
            EngineCommand::SelectPattern { index } => {
                if index < self.bank.patterns.len() {
                    self.bank.active_pattern = index;
                }
            }
            EngineCommand::LoadPattern { index, pattern } => {
                if index < self.bank.patterns.len() {
                    self.bank.patterns[index] = *pattern;
                }
            }
            EngineCommand::SetDrumStep { track, step, value } => {
                if step < MAX_STEPS {
                    self.active_pattern_mut().drum_steps[track.index()][step] = value;
                }
            }
            EngineCommand::SetBassStep { step, value } => {
                if step < MAX_STEPS {
                    self.active_pattern_mut().bass_steps[step] = value;
                }
            }
            EngineCommand::SetDrumVoice { track, params } => {
                self.active_pattern_mut().kit.voices[track.index()] = params;
            }
            EngineCommand::SetBassParams { params } => {
                self.active_pattern_mut().bass = params;
            }
            EngineCommand::SetFxParams { params } => {
                self.active_pattern_mut().fx = params;
            }
            EngineCommand::TriggerDrum { track, velocity, accent } => {
                let kit = self.active_pattern().kit.clone();
                self.drums.trigger(track, velocity, accent, &kit);
            }
            EngineCommand::TriggerBassNote { note, accent, slide } => {
                self.bass.note_on(note, accent, slide);
            }
            EngineCommand::ReleaseBassNote => {
                self.bass.note_off();
            }
            EngineCommand::SetStepLoop { .. } => {}
        }
    }

    pub fn process_frame(&mut self) -> (f32, f32) {
        if self.playing {
            let bpm = self.active_pattern().bpm.max(40.0);
            let samples_per_step = ((60.0 / bpm / 4.0) * self.sample_rate).max(1.0) as u64;
            if self.sample_counter == 0 {
                let step = self.current_step;
                let kit = self.active_pattern().kit.clone();
                let drum_steps = self.active_pattern().drum_steps;
                for track in DrumTrack::ALL {
                    let s = drum_steps[track.index()][step];
                    if s.active {
                        self.drums.trigger(track, s.velocity, s.accent, &kit);
                    }
                }
            }
            self.sample_counter += 1;
            if self.sample_counter >= samples_per_step {
                self.sample_counter = 0;
                let last = self.active_pattern().last_step.clamp(1, MAX_STEPS);
                self.current_step = (self.current_step + 1) % last;
            }
        }
        let pat = &self.bank.patterns[self.bank.active_pattern];
        let drum_out = self.drums.process_frame(&pat.kit, self.sample_rate);
        let bass_out = self.bass.process_frame(&pat.bass, self.sample_rate);
        let master = pat.fx.master_volume;
        let l = ((drum_out.dry_l + bass_out.dry) * master).tanh();
        let r = ((drum_out.dry_r + bass_out.dry) * master).tanh();
        self.peak_l = (self.peak_l * 0.9995).max(l.abs());
        self.peak_r = (self.peak_r * 0.9995).max(r.abs());
        (l, r)
    }

    pub fn telemetry(&self) -> TelemetrySnapshot {
        TelemetrySnapshot {
            playing: self.playing,
            current_step: self.current_step,
            active_pattern: self.bank.active_pattern,
            bpm: self.active_pattern().bpm,
            peak_left: self.peak_l,
            peak_right: self.peak_r,
            sidechain_gain: 1.0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_pattern_bank_has_64_patterns_and_factory_presets() {
        let bank = PatternBank::default();
        assert_eq!(bank.patterns.len(), NUM_PATTERNS);
        assert_eq!(bank.patterns[0].name, "Acid 303");
        assert_eq!(bank.patterns[1].name, "Electro 808");
        assert_eq!(bank.patterns[1].last_step, 32);
    }

    #[test]
    fn engine_advances_steps_at_configured_bpm() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        for _ in 0..6_000 {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().current_step, 1);
    }

    #[test]
    fn pattern_json_roundtrip_preserves_all_fields() {
        let bank = PatternBank::default();
        let json = serde_json::to_string(&bank).expect("serialize bank");
        let parsed: PatternBank = serde_json::from_str(&json).expect("deserialize bank");
        assert_eq!(parsed.patterns.len(), NUM_PATTERNS);
        assert_eq!(parsed.patterns[0], bank.patterns[0]);
    }
}
