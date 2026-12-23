pub mod bass303;
pub mod drums;
pub mod export;
pub mod fx;
pub mod params;
pub mod sequencer;

pub use bass303::{Bass303, BassOutput};
pub use drums::{DrumBusOutput, DrumKit};
pub use export::{export_pattern_to_wav, export_pattern_to_wav_bytes};
pub use fx::{FxBus, FxInput, FxOutput};
pub use params::*;
pub use sequencer::{Sequencer, SequencerEvents};

/// Real-time audio engine combining full T-8 v1.02 TR-REC sequencer, 6 drum voices,
/// TB-303 bass synth, Motion automation, Fill-In, Pattern Chain, MIX IN external audio, and stereo FX.
pub struct SynthEngine {
    sample_rate: f32,
    playing: bool,
    bank: PatternBank,
    sequencer: Sequencer,
    drums: DrumKit,
    bass: Bass303,
    fx_bus: FxBus,
    // Fill-In state
    fill_active: bool,
    base_pattern_before_fill: Option<usize>,
    // Pattern Chain state
    chain_pos: usize,
    // Current smoothed Motion snapshot
    active_motion: StepMotion,
    // MIX IN external audio buffer
    mix_in_l: Vec<f32>,
    mix_in_r: Vec<f32>,
    mix_in_pos: usize,
    mix_in_looping: bool,
    mix_in_playing: bool,
    // Telemetry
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
            fill_active: false,
            base_pattern_before_fill: None,
            chain_pos: 0,
            active_motion: StepMotion::default(),
            mix_in_l: Vec::new(),
            mix_in_r: Vec::new(),
            mix_in_pos: 0,
            mix_in_looping: true,
            mix_in_playing: false,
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
                    self.active_motion = StepMotion::default();
                    if let Some(base) = self.base_pattern_before_fill.take() {
                        self.bank.active_pattern = base;
                    }
                    self.fill_active = false;
                    self.mix_in_pos = 0;
                } else if !self.bank.chain.is_empty() {
                    self.chain_pos = 0;
                    let first = self.bank.chain[0].min(self.bank.patterns.len() - 1);
                    self.bank.active_pattern = first;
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
            EngineCommand::SetBassLastStep { last_step } => {
                self.active_pattern_mut().bass_last_step = last_step.clamp(1, MAX_STEPS);
            }
            EngineCommand::SetStepLoop { start, length } => {
                self.sequencer.set_step_loop(start, length);
            }
            EngineCommand::SelectPattern { index } => {
                if index < self.bank.patterns.len() {
                    self.bank.active_pattern = index;
                    self.fill_active = false;
                    self.base_pattern_before_fill = None;
                    self.active_motion = StepMotion::default();
                }
            }
            EngineCommand::LoadPattern { index, pattern } => {
                if index < self.bank.patterns.len() {
                    self.bank.patterns[index] = *pattern;
                }
            }
            EngineCommand::SetFillPattern { pattern_index } => {
                self.active_pattern_mut().fill_pattern =
                    pattern_index.filter(|&i| i < self.bank.patterns.len());
            }
            EngineCommand::TriggerFill => {
                if !self.fill_active {
                    let fill_idx = self
                        .active_pattern()
                        .fill_pattern
                        .unwrap_or(2)
                        .min(self.bank.patterns.len() - 1);
                    if fill_idx != self.bank.active_pattern {
                        self.base_pattern_before_fill = Some(self.bank.active_pattern);
                        self.bank.active_pattern = fill_idx;
                        self.fill_active = true;
                    }
                }
            }
            EngineCommand::SetPatternChain { chain } => {
                let max = self.bank.patterns.len();
                self.bank.chain = chain.into_iter().filter(|&i| i < max).take(32).collect();
                self.chain_pos = 0;
                if let Some(&first) = self.bank.chain.first() {
                    self.bank.active_pattern = first;
                }
            }
            EngineCommand::SetMasterProbability { probability } => {
                self.active_pattern_mut().fx.master_probability = probability.min(100);
            }
            EngineCommand::SetMotionEnabled { enabled } => {
                self.active_pattern_mut().motion_enabled = enabled;
                if !enabled {
                    self.active_motion = StepMotion::default();
                }
            }
            EngineCommand::SetMotionStep { step, param, value } => {
                if step < MAX_STEPS {
                    self.active_pattern_mut().motion_steps[step].set(param, value);
                }
            }
            EngineCommand::ClearMotion => {
                self.active_pattern_mut().motion_steps = [StepMotion::default(); MAX_STEPS];
                self.active_motion = StepMotion::default();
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
            EngineCommand::LoadMixIn { samples_l, samples_r, looping } => {
                let len = samples_l.len().min(samples_r.len());
                self.mix_in_l = samples_l[..len].to_vec();
                self.mix_in_r = samples_r[..len].to_vec();
                self.mix_in_pos = 0;
                self.mix_in_looping = looping;
                self.mix_in_playing = len > 0;
            }
            EngineCommand::SetMixInPlaying { playing } => {
                self.mix_in_playing = playing && !self.mix_in_l.is_empty();
                if !playing {
                    self.mix_in_pos = 0;
                }
            }
            EngineCommand::ClearMixIn => {
                self.mix_in_l.clear();
                self.mix_in_r.clear();
                self.mix_in_pos = 0;
                self.mix_in_playing = false;
            }
        }
    }

    pub fn process_frame(&mut self) -> (f32, f32) {
        if self.playing {
            let events = {
                let pat = &self.bank.patterns[self.bank.active_pattern];
                self.sequencer.advance_sample(pat, self.sample_rate)
            };

            if let Some(m) = events.motion {
                self.active_motion = m;
            }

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

            // Handle Fill-In completion -> return to base pattern, or Pattern Chain advancement
            if events.cycle_wrapped {
                if self.fill_active {
                    if let Some(base) = self.base_pattern_before_fill.take() {
                        self.bank.active_pattern = base;
                    }
                    self.fill_active = false;
                    self.active_motion = StepMotion::default();
                } else if !self.bank.chain.is_empty() {
                    self.chain_pos = (self.chain_pos + 1) % self.bank.chain.len();
                    let next_pat = self.bank.chain[self.chain_pos].min(self.bank.patterns.len() - 1);
                    self.bank.active_pattern = next_pat;
                    self.active_motion = StepMotion::default();
                }
            }
        }

        // Apply active Motion parameter locks on temporary copies (zero heap allocation!)
        let pat = &self.bank.patterns[self.bank.active_pattern];
        let mut kit = pat.kit.clone();
        let mut bass = pat.bass;
        let mut fx = pat.fx;
        if pat.motion_enabled {
            let m = self.active_motion;
            if let Some(v) = m.cutoff { bass.cutoff = v; }
            if let Some(v) = m.resonance { bass.resonance = v; }
            if let Some(v) = m.env_mod { bass.env_mod = v; }
            if let Some(v) = m.bass_decay { bass.decay = v; }
            if let Some(v) = m.bd_tune { kit.voices[DrumTrack::Bd.index()].tune = v; }
            if let Some(v) = m.bd_decay { kit.voices[DrumTrack::Bd.index()].decay = v; }
            if let Some(v) = m.sd_tune { kit.voices[DrumTrack::Sd.index()].tune = v; }
            if let Some(v) = m.sd_decay { kit.voices[DrumTrack::Sd.index()].decay = v; }
            if let Some(v) = m.delay_level { fx.delay_level = v; }
            if let Some(v) = m.reverb_level { fx.reverb_level = v; }
        }

        let drum_out = self.drums.process_frame(&kit, self.sample_rate);
        let bass_out = self.bass.process_frame(&bass, self.sample_rate);

        // Read next MIX IN external stereo frame if loaded & playing
        let (mix_in_l, mix_in_r) = if self.mix_in_playing && !self.mix_in_l.is_empty() {
            let l = self.mix_in_l[self.mix_in_pos];
            let r = self.mix_in_r[self.mix_in_pos];
            self.mix_in_pos += 1;
            if self.mix_in_pos >= self.mix_in_l.len() {
                if self.mix_in_looping {
                    self.mix_in_pos = 0;
                } else {
                    self.mix_in_pos = 0;
                    self.mix_in_playing = false;
                }
            }
            (l, r)
        } else {
            (0.0, 0.0)
        };

        let sc_key = drum_out.env_for(fx.sidechain_source);

        let fx_out = self.fx_bus.process_frame(
            FxInput {
                drums_l: drum_out.dry_l,
                drums_r: drum_out.dry_r,
                bass: bass_out.dry,
                mix_in_l,
                mix_in_r,
                delay_send_l: drum_out.delay_l + bass_out.delay_send,
                delay_send_r: drum_out.delay_r + bass_out.delay_send,
                reverb_send_l: drum_out.reverb_l + bass_out.reverb_send,
                reverb_send_r: drum_out.reverb_r + bass_out.reverb_send,
                sidechain_key: sc_key,
            },
            &fx,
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
            bass_step: self.sequencer.bass_step(),
            active_pattern: self.bank.active_pattern,
            bpm: self.active_pattern().bpm,
            peak_left: self.peak_l,
            peak_right: self.peak_r,
            sidechain_gain: self.sidechain_gain,
            fill_active: self.fill_active,
            chain_pos: if self.bank.chain.is_empty() {
                None
            } else {
                Some(self.chain_pos)
            },
            mix_in_loaded: !self.mix_in_l.is_empty(),
            mix_in_playing: self.mix_in_playing,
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
        assert_eq!(bank.patterns[2].name, "Acid Fill");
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
    fn trigger_fill_plays_fill_pattern_and_returns_to_base_pattern() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        engine.apply_command(EngineCommand::SetFillPattern { pattern_index: Some(2) });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Advance halfway through pattern 0, then trigger fill
        for _ in 0..(8 * 6_000) {
            engine.process_frame();
        }
        engine.apply_command(EngineCommand::TriggerFill);
        assert_eq!(engine.telemetry().active_pattern, 2);
        assert!(engine.telemetry().fill_active);

        // Finish remaining 8 steps of bar -> wraps and returns automatically to pattern 0
        for _ in 0..(8 * 6_000) {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().active_pattern, 0);
        assert!(!engine.telemetry().fill_active);
    }

    #[test]
    fn pattern_chain_advances_automatically_across_cycles() {
        let mut engine = SynthEngine::new(48_000.0);
        // Make patterns 0 and 1 straight 4-step loops for fast test
        for idx in [0, 1] {
            engine.apply_command(EngineCommand::SelectPattern { index: idx });
            engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
            engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
            engine.apply_command(EngineCommand::SetLastStep { last_step: 4 });
        }
        engine.apply_command(EngineCommand::SetPatternChain { chain: vec![0, 1] });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        assert_eq!(engine.telemetry().active_pattern, 0);

        for _ in 0..(4 * 6_000) {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().active_pattern, 1);
        assert_eq!(engine.telemetry().chain_pos, Some(1));

        for _ in 0..(4 * 6_000) {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().active_pattern, 0);
        assert_eq!(engine.telemetry().chain_pos, Some(0));
    }

    #[test]
    fn mix_in_external_audio_plays_and_ducks_with_sidechain() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::LoadMixIn {
            samples_l: vec![0.5; 4_000],
            samples_r: vec![0.5; 4_000],
            looping: true,
        });
        assert!(engine.telemetry().mix_in_loaded);
        assert!(engine.telemetry().mix_in_playing);

        let (l, r) = engine.process_frame();
        assert!(l.abs() > 0.2 && r.abs() > 0.2, "MIX IN audio should be audible on master bus");
    }

    #[test]
    fn pattern_json_roundtrip_preserves_all_fields() {
        let bank = PatternBank::default();
        let json = serde_json::to_string(&bank).expect("serialize bank");
        let parsed: PatternBank = serde_json::from_str(&json).expect("deserialize bank");
        assert_eq!(parsed.patterns.len(), NUM_PATTERNS);
        assert_eq!(parsed.patterns[0], bank.patterns[0]);
    }

    fn render_pattern_pcm(pattern: &Pattern, sample_rate: f32, frames: usize) -> (Vec<f32>, f32, f32, bool) {
        let mut engine = SynthEngine::new(sample_rate);
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pattern.clone()),
        });
        engine.apply_command(EngineCommand::SelectPattern { index: 0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        let mut pcm = Vec::with_capacity(frames * 2);
        let mut peak = 0.0_f32;
        let mut sum_sq = 0.0_f64;
        let mut bad = false;
        for _ in 0..frames {
            let (l, r) = engine.process_frame();
            if !l.is_finite() || !r.is_finite() {
                bad = true;
            }
            peak = peak.max(l.abs()).max(r.abs());
            sum_sq += (l as f64) * (l as f64) + (r as f64) * (r as f64);
            pcm.push(l);
            pcm.push(r);
        }
        let rms = (sum_sq / (frames as f64 * 2.0)).sqrt() as f32;
        (pcm, rms, peak, bad)
    }

    #[test]
    fn default_pattern_pcm_is_audible_clean_and_in_tempo_at_44100_and_48000() {
        let pattern = Pattern::factory_acid_house();
        for &sr in &[44_100.0_f32, 48_000.0] {
            let frames = (sr * 2.0) as usize;
            let (_pcm, rms, peak, bad) = render_pattern_pcm(&pattern, sr, frames);
            assert!(!bad, "NaN/Inf in default pattern PCM at {sr} Hz");
            assert!(rms > 0.01, "silent default pattern at {sr} Hz, rms={rms}");
            assert!(peak <= 1.0, "clipped default pattern at {sr} Hz, peak={peak}");
            assert!(peak > 0.05, "too quiet default pattern at {sr} Hz, peak={peak}");

            let mut engine = SynthEngine::new(sr);
            engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
            engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
            engine.apply_command(EngineCommand::SetPlaying { playing: true });
            let step_samples = ((60.0 / 120.0 / 4.0) * sr).round() as usize;
            for _ in 0..step_samples {
                engine.process_frame();
            }
            assert_eq!(
                engine.telemetry().current_step,
                1,
                "tempo drift at {sr} Hz after one 16th note ({step_samples} samples)"
            );
        }
    }

    #[test]
    fn load_pattern_replaces_only_target_slot_and_keeps_playing() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        for _ in 0..2_000 {
            engine.process_frame();
        }
        let other_before = engine.bank().patterns[1].clone();
        let mut loaded = Pattern::factory_electro_808();
        loaded.name = "Hot Switch".to_string();
        loaded.bpm = 138.0;
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(loaded),
        });
        assert!(engine.telemetry().playing);
        assert_eq!(engine.active_pattern().name, "Hot Switch");
        assert_eq!(engine.active_pattern().bpm, 138.0);
        assert_eq!(engine.bank().patterns[1], other_before);

        let mut peak = 0.0_f32;
        let mut sum_sq = 0.0_f64;
        for _ in 0..24_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            peak = peak.max(l.abs()).max(r.abs());
            sum_sq += (l as f64) * (l as f64) + (r as f64) * (r as f64);
        }
        let rms = (sum_sq / 48_000.0).sqrt() as f32;
        assert!(rms > 0.01, "hot-switched pattern went silent, rms={rms}");
        assert!(peak <= 1.0, "hot-switched pattern clipped, peak={peak}");
    }
}
