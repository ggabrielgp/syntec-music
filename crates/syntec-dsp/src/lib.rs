pub mod bass303;
pub mod drums;
pub mod export;
pub mod fx;
pub mod params;
pub mod sequencer;

pub use bass303::{Bass303, BassOutput};
pub use drums::{DrumBusOutput, DrumKit};
pub use export::export_pattern_to_wav;
pub use fx::{FxBus, FxInput, FxOutput};
pub use params::*;
pub use sequencer::{Sequencer, SequencerEvents};

/// Real-time audio engine root combining TR-REC sequencer, 6 drum voices, TB-303 bass, and stereo FX.
pub struct SynthEngine {
    sample_rate: f32,
    playing: bool,
    bank: PatternBank,
    sequencer: Sequencer,
    drums: DrumKit,
    bass: Bass303,
    fx_bus: FxBus,
    peak_l: f32,
    peak_r: f32,
    sidechain_gain: f32,
}

impl SynthEngine {
    pub fn new(sample_rate: f32) -> Self {
        let sr = sample_rate.max(8_000.0);
        Self {
            sample_rate: sr,
            playing: false,
            bank: PatternBank::default(),
            sequencer: Sequencer::new(),
            drums: DrumKit::new(),
            bass: Bass303::new(),
            fx_bus: FxBus::new(sr),
            peak_l: 0.0,
            peak_r: 0.0,
            sidechain_gain: 1.0,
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
                    self.sequencer.reset();
                    self.bass.note_off();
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
            EngineCommand::SetStepLoop { start, length } => {
                self.sequencer.set_step_loop(start, length);
            }
        }
    }

    pub fn process_frame(&mut self) -> (f32, f32) {
        if self.playing {
            let events = {
                let pat = &self.bank.patterns[self.bank.active_pattern];
                self.sequencer.advance_sample(pat, self.sample_rate)
            };
            let kit = self.bank.patterns[self.bank.active_pattern].kit.clone();
            for track in DrumTrack::ALL {
                if let Some((vel, acc)) = events.drum_triggers[track.index()] {
                    self.drums.trigger(track, vel, acc, &kit);
                }
            }
            if let Some((note, accent, slide)) = events.bass_note_on {
                self.bass.note_on(note, accent, slide);
            }
            if events.bass_note_off {
                self.bass.note_off();
            }
        }
        let pat = &self.bank.patterns[self.bank.active_pattern];
        let drum_out = self.drums.process_frame(&pat.kit, self.sample_rate);
        let bass_out = self.bass.process_frame(&pat.bass, self.sample_rate);

        let fx_out = self.fx_bus.process_frame(
            FxInput {
                drums_l: drum_out.dry_l,
                drums_r: drum_out.dry_r,
                bass: bass_out.dry,
                delay_send_l: drum_out.delay_l + bass_out.delay_send,
                delay_send_r: drum_out.delay_r + bass_out.delay_send,
                reverb_send_l: drum_out.reverb_l + bass_out.reverb_send,
                reverb_send_r: drum_out.reverb_r + bass_out.reverb_send,
                bd_env: drum_out.bd_env,
            },
            &pat.fx,
            pat.bpm,
        );

        let l = fx_out.left;
        let r = fx_out.right;
        self.sidechain_gain = fx_out.sidechain_gain;
        self.peak_l = (self.peak_l * 0.9995).max(l.abs());
        self.peak_r = (self.peak_r * 0.9995).max(r.abs());
        (l, r)
    }

    pub fn telemetry(&self) -> TelemetrySnapshot {
        TelemetrySnapshot {
            playing: self.playing,
            current_step: self.sequencer.current_step(),
            active_pattern: self.bank.active_pattern,
            bpm: self.active_pattern().bpm,
            peak_left: self.peak_l,
            peak_right: self.peak_r,
            sidechain_gain: self.sidechain_gain,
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
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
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
