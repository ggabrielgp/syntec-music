pub mod bass303;
pub mod dj_fx;
pub mod drums;
pub mod export;
pub mod fx;
pub mod loop_deck;
pub mod looper;
pub mod modern_synths;
pub mod params;
pub mod performance;
pub mod scale_lock;
pub mod sequencer;
pub mod song_studio;

pub use bass303::{Bass303, BassOutput};
pub use dj_fx::MasterDjStage;
pub use drums::{DrumBusOutput, DrumKit};
pub use export::{
    export_pattern_to_wav, export_pattern_to_wav_bytes, export_song_to_wav,
    export_song_to_wav_bytes,
};
pub use fx::{FxBus, FxInput, FxOutput};
pub use loop_deck::LoopDeck;
pub use looper::TransitionLooper;
pub use modern_synths::{ChordSynth, LeadSynth};
pub use params::*;
pub use performance::PerformanceProcessor;
pub use scale_lock::{chord_notes_for_scale, quantize_midi_note, scale_intervals};
pub use sequencer::{Sequencer, SequencerEvents};
pub use song_studio::*;

#[derive(Debug, Clone, Copy)]
struct MotionSlew {
    cutoff: f32,
    resonance: f32,
    env_mod: f32,
    bass_decay: f32,
    bd_tune: f32,
    bd_decay: f32,
    sd_tune: f32,
    sd_decay: f32,
    delay_level: f32,
    reverb_level: f32,
    primed: bool,
}

impl MotionSlew {
    fn new() -> Self {
        Self {
            cutoff: 0.36,
            resonance: 0.62,
            env_mod: 0.68,
            bass_decay: 0.45,
            bd_tune: 0.42,
            bd_decay: 0.55,
            sd_tune: 0.50,
            sd_decay: 0.45,
            delay_level: 0.30,
            reverb_level: 0.26,
            primed: false,
        }
    }

    fn reset(&mut self) {
        self.primed = false;
    }

    fn slew(current: f32, target: f32, coeff: f32, primed: bool) -> f32 {
        if !primed {
            target
        } else {
            let next = current + (target - current) * coeff;
            if (next - target).abs() < 1.0e-5 {
                target
            } else {
                next
            }
        }
    }

    fn apply(
        &mut self,
        enabled: bool,
        motion: &StepMotion,
        kit: &mut KitParams,
        bass: &mut BassParams,
        fx: &mut FxParams,
        sample_rate: f32,
    ) {
        let tau = 0.012_f32;
        let coeff = 1.0 - (-1.0 / (tau * sample_rate.max(8_000.0))).exp();
        let primed = self.primed;

        let cutoff_t = if enabled {
            motion.cutoff.unwrap_or(bass.cutoff)
        } else {
            bass.cutoff
        };
        let reso_t = if enabled {
            motion.resonance.unwrap_or(bass.resonance)
        } else {
            bass.resonance
        };
        let env_t = if enabled {
            motion.env_mod.unwrap_or(bass.env_mod)
        } else {
            bass.env_mod
        };
        let bdec_t = if enabled {
            motion.bass_decay.unwrap_or(bass.decay)
        } else {
            bass.decay
        };
        let bd_tune_t = if enabled {
            motion.bd_tune.unwrap_or(kit.voices[DrumTrack::Bd.index()].tune)
        } else {
            kit.voices[DrumTrack::Bd.index()].tune
        };
        let bd_dec_t = if enabled {
            motion.bd_decay.unwrap_or(kit.voices[DrumTrack::Bd.index()].decay)
        } else {
            kit.voices[DrumTrack::Bd.index()].decay
        };
        let sd_tune_t = if enabled {
            motion.sd_tune.unwrap_or(kit.voices[DrumTrack::Sd.index()].tune)
        } else {
            kit.voices[DrumTrack::Sd.index()].tune
        };
        let sd_dec_t = if enabled {
            motion.sd_decay.unwrap_or(kit.voices[DrumTrack::Sd.index()].decay)
        } else {
            kit.voices[DrumTrack::Sd.index()].decay
        };
        let dly_t = if enabled {
            motion.delay_level.unwrap_or(fx.delay_level)
        } else {
            fx.delay_level
        };
        let rev_t = if enabled {
            motion.reverb_level.unwrap_or(fx.reverb_level)
        } else {
            fx.reverb_level
        };

        self.cutoff = Self::slew(self.cutoff, cutoff_t, coeff, primed);
        self.resonance = Self::slew(self.resonance, reso_t, coeff, primed);
        self.env_mod = Self::slew(self.env_mod, env_t, coeff, primed);
        self.bass_decay = Self::slew(self.bass_decay, bdec_t, coeff, primed);
        self.bd_tune = Self::slew(self.bd_tune, bd_tune_t, coeff, primed);
        self.bd_decay = Self::slew(self.bd_decay, bd_dec_t, coeff, primed);
        self.sd_tune = Self::slew(self.sd_tune, sd_tune_t, coeff, primed);
        self.sd_decay = Self::slew(self.sd_decay, sd_dec_t, coeff, primed);
        self.delay_level = Self::slew(self.delay_level, dly_t, coeff, primed);
        self.reverb_level = Self::slew(self.reverb_level, rev_t, coeff, primed);
        self.primed = true;

        bass.cutoff = self.cutoff;
        bass.resonance = self.resonance;
        bass.env_mod = self.env_mod;
        bass.decay = self.bass_decay;
        kit.voices[DrumTrack::Bd.index()].tune = self.bd_tune;
        kit.voices[DrumTrack::Bd.index()].decay = self.bd_decay;
        kit.voices[DrumTrack::Sd.index()].tune = self.sd_tune;
        kit.voices[DrumTrack::Sd.index()].decay = self.sd_decay;
        fx.delay_level = self.delay_level;
        fx.reverb_level = self.reverb_level;
    }
}

/// Real-time audio engine combining full T-8 v1.02 TR-REC sequencer, 6 drum voices,
/// TB-303 bass synth, Motion automation, Fill-In, Pattern Chain, MIX IN external audio, and stereo FX.
pub struct SynthEngine {
    sample_rate: f32,
    playing: bool,
    bank: PatternBank,
    sequencer: Sequencer,
    drums: DrumKit,
    bass: Bass303,
    chord_synth: ChordSynth,
    lead_synth: LeadSynth,
    fx_bus: FxBus,
    // Fill-In state
    fill_active: bool,
    base_pattern_before_fill: Option<usize>,
    // Pattern Chain state
    chain_pos: usize,
    // Current Motion snapshot + slewed playback values
    active_motion: StepMotion,
    active_fx_seq_step: FxSeqStep,
    motion_slew: MotionSlew,
    committed: PatternBank,
    rhythm_play_idx: usize,
    bass_play_idx: usize,
    queued_pattern: Option<usize>,
    queued_rhythm_applied: bool,
    queued_bass_applied: bool,
    // MIX IN external audio buffer
    mix_in_l: Vec<f32>,
    mix_in_r: Vec<f32>,
    mix_in_pos: usize,
    mix_in_looping: bool,
    mix_in_playing: bool,
    // Engine-level Master DJ performance state (persists across pattern switches & reloads)
    master_dj: MasterDjParams,
    // Engine-level Phase 2 performance state (Scenes A<->B, Control All, Drop Snapback, Transition Looper)
    scene_a: PerformanceScene,
    scene_b: PerformanceScene,
    crossfader: f32,
    control_all: ControlAllParams,
    looper_params: TransitionLooperParams,
    snapback_armed: bool,
    snapback_release_fx: ReleaseFx,
    performance: PerformanceProcessor,
    // Engine-level Phase 3 state (Harmonic Scale Lock + 4-slot Loop/Stem Deck)
    scale_lock: ScaleLockParams,
    loop_deck: LoopDeck,
    // Engine-level Phase 5 state (Pre-allocated 6.0s stereo internal Resampler)
    resample_buf_l: Vec<f32>,
    resample_buf_r: Vec<f32>,
    resample_slot: Option<usize>,
    resample_bars: u8,
    resample_armed: bool,
    resample_recording: bool,
    resample_write: usize,
    resample_target_len: usize,
    // Engine-level Song Studio state (multi-layer audio tracks, pattern lane, drops/FX automation)
    song_studio: SongStudio,
    // Telemetry
    peak_l: f32,
    peak_r: f32,
    sidechain_gain: f32,
    band_low: f32,
    band_mid: f32,
    band_high: f32,
}

impl SynthEngine {
    pub fn new(sample_rate: f32) -> Self {
        let sr = sample_rate.max(8_000.0);
        let resample_cap = (sr * 6.0).ceil() as usize;
        Self {
            sample_rate: sr,
            playing: false,
            bank: PatternBank::default(),
            sequencer: Sequencer::new(),
            drums: DrumKit::new(),
            bass: Bass303::new(),
            chord_synth: ChordSynth::new(),
            lead_synth: LeadSynth::new(),
            fx_bus: FxBus::new(sr),
            fill_active: false,
            base_pattern_before_fill: None,
            chain_pos: 0,
            active_motion: StepMotion::default(),
            active_fx_seq_step: FxSeqStep::default(),
            motion_slew: MotionSlew::new(),
            committed: PatternBank::default(),
            rhythm_play_idx: 0,
            bass_play_idx: 0,
            queued_pattern: None,
            queued_rhythm_applied: false,
            queued_bass_applied: false,
            mix_in_l: Vec::new(),
            mix_in_r: Vec::new(),
            mix_in_pos: 0,
            mix_in_looping: true,
            mix_in_playing: false,
            master_dj: MasterDjParams::default(),
            scene_a: PerformanceScene::default(),
            scene_b: PerformanceScene::default(),
            crossfader: 0.0,
            control_all: ControlAllParams::default(),
            looper_params: TransitionLooperParams::default(),
            snapback_armed: false,
            snapback_release_fx: ReleaseFx::Off,
            performance: PerformanceProcessor::new(sr),
            scale_lock: ScaleLockParams::default(),
            loop_deck: LoopDeck::new(),
            resample_buf_l: vec![0.0_f32; resample_cap],
            resample_buf_r: vec![0.0_f32; resample_cap],
            resample_slot: None,
            resample_bars: 1,
            resample_armed: false,
            resample_recording: false,
            resample_write: 0,
            resample_target_len: 0,
            song_studio: SongStudio::new(),
            peak_l: 0.0,
            peak_r: 0.0,
            sidechain_gain: 1.0,
            band_low: 0.0,
            band_mid: 0.0,
            band_high: 0.0,
        }
    }

    pub fn sample_rate(&self) -> f32 {
        self.sample_rate
    }

    pub fn master_dj_params(&self) -> MasterDjParams {
        self.master_dj
    }

    pub fn scene_a(&self) -> PerformanceScene {
        self.scene_a
    }

    pub fn scene_b(&self) -> PerformanceScene {
        self.scene_b
    }

    pub fn crossfader(&self) -> f32 {
        self.crossfader
    }

    pub fn control_all(&self) -> ControlAllParams {
        self.control_all
    }

    pub fn looper_params(&self) -> TransitionLooperParams {
        self.looper_params
    }

    pub fn snapback_armed(&self) -> bool {
        self.snapback_armed
    }

    pub fn scale_lock(&self) -> ScaleLockParams {
        self.scale_lock
    }

    pub fn loop_deck(&self) -> &LoopDeck {
        &self.loop_deck
    }

    pub fn slot_waveform_peaks(&self, slot: usize, bins: usize) -> Vec<f32> {
        self.loop_deck.slot_waveform_peaks(slot, bins)
    }

    pub fn song_studio(&self) -> &SongStudio {
        &self.song_studio
    }

    pub fn song_buffer_waveform_peaks(&self, buffer_id: u32, bins: usize) -> Vec<f32> {
        self.song_studio.buffer_waveform_peaks(buffer_id, bins)
    }

    pub fn song_buffer(&self, buffer_id: u32) -> Option<&SongAudioBuffer> {
        self.song_studio.buffer(buffer_id)
    }

    pub fn export_song_wav_bytes(&self) -> Result<(Vec<u8>, usize), String> {
        let sr = self.sample_rate.round() as u32;
        export_song_to_wav_bytes(
            &self.bank,
            self.song_studio.arrangement(),
            &self.song_studio.clone_buffers(),
            self.master_dj,
            self.scene_a,
            self.scene_b,
            self.crossfader,
            self.control_all,
            self.scale_lock,
            sr,
        )
    }

    fn execute_drop_snapback(&mut self, release_fx: ReleaseFx) {
        let bpm = self.rhythm_pattern().bpm;
        self.scene_a = PerformanceScene::default();
        self.scene_b = PerformanceScene::default();
        self.crossfader = 0.0;
        let safe_kick = self.control_all.safe_kick;
        self.control_all = ControlAllParams {
            safe_kick,
            ..ControlAllParams::default()
        };
        self.master_dj = MasterDjParams::default();
        self.looper_params.frozen = false;
        self.snapback_armed = false;
        self.snapback_release_fx = ReleaseFx::Off;
        if !self.playing {
            self.performance.reset();
            self.fx_bus.snap_dj_params(&self.master_dj);
        }
        if release_fx != ReleaseFx::Off {
            self.fx_bus.trigger_release_fx(release_fx, bpm);
        }
    }

    pub fn active_pattern(&self) -> &Pattern {
        &self.bank.patterns[self.bank.active_pattern]
    }

    pub fn active_pattern_mut(&mut self) -> &mut Pattern {
        &mut self.bank.patterns[self.bank.active_pattern]
    }

    fn rhythm_pattern(&self) -> &Pattern {
        &self.bank.patterns[self.rhythm_play_idx.min(self.bank.patterns.len() - 1)]
    }

    fn bass_pattern(&self) -> &Pattern {
        &self.bank.patterns[self.bass_play_idx.min(self.bank.patterns.len() - 1)]
    }

    fn sync_playheads_to_active(&mut self) {
        let idx = self.bank.active_pattern;
        self.rhythm_play_idx = idx;
        self.bass_play_idx = idx;
        self.queued_pattern = None;
        self.queued_rhythm_applied = false;
        self.queued_bass_applied = false;
    }

    fn apply_queued_pattern(&mut self, rhythm: bool, bass: bool) {
        if let Some(idx) = self.queued_pattern {
            if rhythm {
                self.rhythm_play_idx = idx;
                self.queued_rhythm_applied = true;
            }
            if bass {
                self.bass_play_idx = idx;
                self.queued_bass_applied = true;
            }
            if self.queued_rhythm_applied && self.queued_bass_applied {
                self.bank.active_pattern = idx;
                self.queued_pattern = None;
                self.active_motion = StepMotion::default();
                self.active_fx_seq_step = FxSeqStep::default();
            }
        }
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
                    self.active_fx_seq_step = FxSeqStep::default();
                    self.motion_slew.reset();
                    self.song_studio.reset_playhead_for_start();
                    if let Some(base) = self.base_pattern_before_fill.take() {
                        self.bank.active_pattern = base;
                    }
                    self.fill_active = false;
                    self.mix_in_pos = 0;
                    self.sync_playheads_to_active();
                } else if self.song_studio.enabled() {
                    self.song_studio.reset_playhead_for_start();
                    self.sync_playheads_to_active();
                } else if !self.bank.chain.is_empty() {
                    self.chain_pos = 0;
                    let first = self.bank.chain[0].min(self.bank.patterns.len() - 1);
                    self.bank.active_pattern = first;
                    self.sync_playheads_to_active();
                } else {
                    self.sync_playheads_to_active();
                }
            }
            EngineCommand::SetBpm { bpm } => {
                self.active_pattern_mut().bpm = quantize_bpm(bpm);
            }
            EngineCommand::SetShuffle { shuffle } => {
                self.active_pattern_mut().shuffle = shuffle.clamp(-0.5, 0.5);
            }
            EngineCommand::SetLastStep { last_step } => {
                let next = last_step.clamp(1, MAX_STEPS);
                let pat = self.active_pattern_mut();
                let prev = pat.last_step;
                pat.last_step = next;
                pat.maybe_autocopy_second_page(prev, next, false);
            }
            EngineCommand::SetBassLastStep { last_step } => {
                let next = last_step.clamp(1, MAX_STEPS);
                let pat = self.active_pattern_mut();
                let prev = pat.bass_last_step;
                pat.bass_last_step = next;
                pat.maybe_autocopy_second_page(prev, next, true);
            }
            EngineCommand::SetBassTranspose { semitones } => {
                self.active_pattern_mut().bass_transpose = semitones.clamp(-12, 12);
            }
            EngineCommand::SetRhythmScale { scale } => {
                self.active_pattern_mut().rhythm_scale = scale;
            }
            EngineCommand::SetBassTriplet { enabled } => {
                self.active_pattern_mut().bass_triplet = enabled;
            }
            EngineCommand::SetPatternSync { mode } => {
                self.active_pattern_mut().pattern_sync = mode;
            }
            EngineCommand::ShiftPattern { scope, steps } => {
                self.active_pattern_mut().shift_scope(scope, steps as i32);
            }
            EngineCommand::ShiftTrackSteps { track, steps } => {
                self.active_pattern_mut().shift_track_steps(track, steps);
            }
            EngineCommand::CopyPattern { dest, scope } => {
                if dest < self.bank.patterns.len() {
                    let src = self.active_pattern().clone();
                    self.bank.patterns[dest].copy_scope_from(&src, scope);
                }
            }
            EngineCommand::ReloadPattern { scope } => {
                let idx = self.bank.active_pattern;
                if idx < self.committed.patterns.len() {
                    let saved = self.committed.patterns[idx].clone();
                    self.bank.patterns[idx].copy_scope_from(&saved, scope);
                }
            }
            EngineCommand::CommitBank => {
                self.committed = self.bank.clone();
            }
            EngineCommand::SetStepLoop { start, length } => {
                self.sequencer.set_step_loop(start, length);
            }
            EngineCommand::SelectPattern { index } => {
                if index < self.bank.patterns.len() {
                    self.fill_active = false;
                    self.base_pattern_before_fill = None;
                    self.active_motion = StepMotion::default();
                    self.active_fx_seq_step = FxSeqStep::default();
                    if self.playing {
                        self.queued_pattern = Some(index);
                        self.queued_rhythm_applied = false;
                        self.queued_bass_applied = false;
                        self.bank.active_pattern = index;
                        if self.active_pattern().pattern_sync == PatternSync::Once {
                            self.sequencer.request_once_realign();
                        }
                    } else {
                        self.bank.active_pattern = index;
                        self.sync_playheads_to_active();
                    }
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
                        self.rhythm_play_idx = fill_idx;
                        self.bass_play_idx = fill_idx;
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
                    self.sync_playheads_to_active();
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
            EngineCommand::SetRhythmAccentStep { step, accent } => {
                if step < MAX_STEPS {
                    let pat = self.active_pattern_mut();
                    if pat.rhythm_accent_steps.len() < MAX_STEPS {
                        pat.rhythm_accent_steps.resize(MAX_STEPS, false);
                    }
                    pat.rhythm_accent_steps[step] = accent;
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
            EngineCommand::SetDrumVoiceDrift { track, drift } => {
                self.active_pattern_mut().kit.voices[track.index()].drift = drift.clamp(0.0, 1.0);
            }
            EngineCommand::SetKitMorph { morph } => {
                self.active_pattern_mut().kit.kit_morph = morph.clamp(0.0, 1.0);
            }
            EngineCommand::SetKitParams { params } => {
                self.active_pattern_mut().kit = params;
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
                let midi = note.clamp(12, 96);
                let transposed = (midi as i16 + self.active_pattern().bass_transpose as i16)
                    .clamp(12, 96) as u8;
                let locked = quantize_midi_note(transposed, &self.scale_lock);
                self.bass.note_on(locked, accent, slide);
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
            EngineCommand::SetMasterDjParams { params } => {
                self.master_dj = params;
                if !self.playing {
                    self.fx_bus.snap_dj_params(&self.master_dj);
                }
            }
            EngineCommand::SetPunchInFx { fx } => {
                self.master_dj.punch_in = fx;
            }
            EngineCommand::SetPunchInXy { x, y } => {
                self.master_dj.punch_in_x = x.clamp(0.0, 1.0);
                self.master_dj.punch_in_y = y.clamp(0.0, 1.0);
            }
            EngineCommand::SetPunchInHold { hold } => {
                self.master_dj.punch_in_hold = hold;
            }
            EngineCommand::SetFxSeqEnabled { enabled } => {
                self.active_pattern_mut().fx_seq_enabled = enabled;
                if !enabled {
                    self.active_fx_seq_step = FxSeqStep::default();
                }
            }
            EngineCommand::SetFxSeqStep { step, value } => {
                if step < MAX_STEPS {
                    self.active_pattern_mut().fx_steps[step] = FxSeqStep {
                        punch_in: value.punch_in,
                        x: value.x.clamp(0.0, 1.0),
                        y: value.y.clamp(0.0, 1.0),
                    };
                }
            }
            EngineCommand::ClearFxSeq => {
                self.active_pattern_mut().fx_steps = [FxSeqStep::default(); MAX_STEPS];
                self.active_fx_seq_step = FxSeqStep::default();
            }
            EngineCommand::SetChordSynthParams { params } => {
                self.active_pattern_mut().chord_synth = params.clamped();
            }
            EngineCommand::SetChordStep { step, value } => {
                if step < MAX_STEPS {
                    self.active_pattern_mut().chord_steps[step] = value.clamped();
                }
            }
            EngineCommand::TriggerChordPreview { note, velocity } => {
                let locked = quantize_midi_note(note.clamp(24, 96), &self.scale_lock);
                let chord_params = self.active_pattern().chord_synth;
                self.chord_synth
                    .trigger(locked, velocity.clamp(0.0, 1.0), false, &chord_params);
            }
            EngineCommand::SetLeadSynthParams { params } => {
                self.active_pattern_mut().lead_synth = params.clamped();
            }
            EngineCommand::SetLeadStep { step, value } => {
                if step < MAX_STEPS {
                    self.active_pattern_mut().lead_steps[step] = value.clamped();
                }
            }
            EngineCommand::TriggerLeadPreview { note, velocity } => {
                let locked = quantize_midi_note(note.clamp(24, 96), &self.scale_lock);
                let lead_params = self.active_pattern().lead_synth;
                self.lead_synth
                    .trigger(locked, velocity.clamp(0.0, 1.0), false, &lead_params);
            }
            EngineCommand::ClearModernSynths => {
                let pat = self.active_pattern_mut();
                pat.chord_steps = [SynthNoteStep::default(); MAX_STEPS];
                pat.lead_steps = [SynthNoteStep::default(); MAX_STEPS];
            }
            EngineCommand::TriggerReleaseFx { fx } => {
                let bpm = self.rhythm_pattern().bpm;
                self.fx_bus.trigger_release_fx(fx, bpm);
            }
            EngineCommand::ResetMasterDj => {
                let bpm = self.rhythm_pattern().bpm;
                self.master_dj = MasterDjParams::default();
                self.fx_bus.trigger_release_fx(ReleaseFx::Off, bpm);
                if !self.playing {
                    self.fx_bus.snap_dj_params(&self.master_dj);
                }
            }
            EngineCommand::SetSceneA { scene } => {
                self.scene_a = scene.clamped();
                if !self.playing {
                    self.performance.snap_to(
                        &self.scene_a,
                        &self.scene_b,
                        self.crossfader,
                        &self.control_all,
                    );
                }
            }
            EngineCommand::SetSceneB { scene } => {
                self.scene_b = scene.clamped();
                if !self.playing {
                    self.performance.snap_to(
                        &self.scene_a,
                        &self.scene_b,
                        self.crossfader,
                        &self.control_all,
                    );
                }
            }
            EngineCommand::SetCrossfader { position } => {
                self.crossfader = position.clamp(0.0, 1.0);
                if !self.playing {
                    self.performance.snap_to(
                        &self.scene_a,
                        &self.scene_b,
                        self.crossfader,
                        &self.control_all,
                    );
                }
            }
            EngineCommand::SetControlAll { params } => {
                self.control_all = params.clamped();
                if !self.playing {
                    self.performance.snap_to(
                        &self.scene_a,
                        &self.scene_b,
                        self.crossfader,
                        &self.control_all,
                    );
                }
            }
            EngineCommand::ArmDropSnapback {
                quantized_to_bar,
                release_fx,
            } => {
                if !quantized_to_bar || !self.playing {
                    self.execute_drop_snapback(release_fx);
                } else {
                    self.snapback_armed = true;
                    self.snapback_release_fx = release_fx;
                }
            }
            EngineCommand::CancelDropSnapback => {
                self.snapback_armed = false;
                self.snapback_release_fx = ReleaseFx::Off;
            }
            EngineCommand::SetTransitionLooper { params } => {
                self.looper_params = params.clamped();
            }
            EngineCommand::ToggleTransitionFreeze { bars } => {
                let b = bars.clamp(1, 2);
                if self.looper_params.frozen && self.looper_params.bars != b {
                    self.looper_params.bars = b;
                    self.fx_bus.retrigger_looper_freeze();
                } else {
                    self.looper_params.bars = b;
                    self.looper_params.frozen = !self.looper_params.frozen;
                }
            }
            EngineCommand::SetScaleLock { params } => {
                self.scale_lock = params.clamped();
            }
            EngineCommand::LoadLoopSlot {
                slot,
                samples_l,
                samples_r,
                params,
            } => {
                self.loop_deck.load_slot(slot, samples_l, samples_r, params);
            }
            EngineCommand::LoadBuiltinLoopSlot { slot, preset } => {
                let bpm = self.rhythm_pattern().bpm;
                self.loop_deck
                    .load_builtin(slot, preset, self.sample_rate, bpm, &self.scale_lock);
            }
            EngineCommand::SetLoopSlotParams { slot, params } => {
                self.loop_deck.set_slot_params(slot, params);
            }
            EngineCommand::TriggerLoopSlot { slot } => {
                self.loop_deck.trigger_slot(slot, self.playing);
            }
            EngineCommand::StopLoopSlot { slot, immediate } => {
                self.loop_deck.stop_slot(slot, immediate, self.playing);
            }
            EngineCommand::ClearLoopSlot { slot } => {
                self.loop_deck.clear_slot(slot);
            }
            EngineCommand::TriggerSlotPitchNote { slot, semitones } => {
                self.loop_deck.trigger_pitch_note(slot, semitones);
            }
            EngineCommand::ReleaseSlotPitchNote { slot } => {
                self.loop_deck.release_pitch_note(slot);
            }
            EngineCommand::ArmSlotResample { slot, bars } => {
                if slot >= NUM_LOOP_SLOTS {
                    return;
                }
                let clamped_bars = bars.clamp(1, 2);
                let bpm = self.rhythm_pattern().bpm.clamp(40.0, 300.0);
                let target_len = ((60.0 / bpm) * 4.0 * clamped_bars as f32 * self.sample_rate)
                    .round()
                    .clamp(64.0, self.resample_buf_l.len().max(64) as f32)
                    as usize;
                self.resample_slot = Some(slot);
                self.resample_bars = clamped_bars;
                self.resample_target_len = target_len;
                self.resample_write = 0;
                if self.playing {
                    self.resample_armed = true;
                    self.resample_recording = false;
                } else {
                    self.resample_armed = false;
                    self.resample_recording = true;
                }
            }
            EngineCommand::CancelSlotResample => {
                self.resample_slot = None;
                self.resample_armed = false;
                self.resample_recording = false;
                self.resample_write = 0;
                self.resample_target_len = 0;
            }
            EngineCommand::SetSongMode { enabled } => {
                self.song_studio.set_enabled(enabled);
                if enabled {
                    self.fill_active = false;
                }
            }
            EngineCommand::SetSongArrangement { arrangement } => {
                self.song_studio.set_arrangement(*arrangement);
            }
            EngineCommand::SeekSongBar { bar } => {
                self.song_studio.seek_bar(bar);
                if self.playing {
                    self.sequencer.reset();
                }
            }
            EngineCommand::SeekSongPosition { bar_pos } => {
                self.song_studio.seek_position(bar_pos);
                if self.playing {
                    self.sequencer.reset();
                }
            }
            EngineCommand::LoadSongBuffer {
                buffer_id,
                samples_l,
                samples_r,
            } => {
                self.song_studio.load_buffer(buffer_id, samples_l, samples_r);
            }
            EngineCommand::RemoveSongBuffer { buffer_id } => {
                self.song_studio.remove_buffer(buffer_id);
            }
            EngineCommand::ArmSongCapture {
                track_index,
                start_bar,
                bars,
                duration_bars,
                source,
                buffer_id,
                clip_id,
                label,
            } => {
                let bpm = self.rhythm_pattern().bpm;
                self.song_studio.arm_capture(
                    track_index,
                    start_bar,
                    bars,
                    duration_bars,
                    source,
                    buffer_id,
                    clip_id,
                    label,
                    bpm,
                    self.sample_rate,
                    self.playing,
                );
            }
            EngineCommand::CancelSongCapture => {
                self.song_studio.cancel_capture();
            }
            EngineCommand::FinishSongCaptureEarly => {
                let bpm = self.rhythm_pattern().bpm;
                self.song_studio.finish_capture_early(bpm, self.sample_rate);
            }
        }
    }

    pub fn process_frame(&mut self) -> (f32, f32) {
        let mut song_drum_mute_mask: u8 = 0;
        let mut song_bass_muted = false;
        let mut song_lane_controls_pattern = false;

        if self.playing && self.song_studio.enabled() {
            let song_bpm = self.rhythm_pattern().bpm;
            let dir = self.song_studio.advance_frame(
                song_bpm,
                self.sample_rate,
                self.master_dj.filter,
                self.crossfader,
            );
            song_lane_controls_pattern = dir.pattern_eval.lane_controls_pattern;
            song_drum_mute_mask = dir.pattern_eval.drum_mute_mask;
            song_bass_muted = dir.pattern_eval.bass_muted;

            if let Some(pat_idx) = dir.pattern_eval.active_pattern {
                let clamped_idx = pat_idx.min(self.bank.patterns.len() - 1);
                if dir.pattern_eval.pattern_changed || self.rhythm_play_idx != clamped_idx {
                    self.bank.active_pattern = clamped_idx;
                    self.active_motion = StepMotion::default();
                    self.sync_playheads_to_active();
                }
            }

            for action in dir
                .automation_actions
                .iter()
                .take(dir.automation_count)
                .flatten()
            {
                match *action {
                    SongAutomationAction::SetMasterFilter { value, .. } => {
                        self.master_dj.filter = value.clamp(-1.0, 1.0);
                    }
                    SongAutomationAction::SetCrossfader { value, .. } => {
                        self.crossfader = value.clamp(0.0, 1.0);
                    }
                    SongAutomationAction::SetIsolator {
                        low,
                        mid,
                        high,
                        low_kill,
                        mid_kill,
                        high_kill,
                    } => {
                        self.master_dj.iso_low = low.clamp(0.0, 2.0);
                        self.master_dj.iso_mid = mid.clamp(0.0, 2.0);
                        self.master_dj.iso_high = high.clamp(0.0, 2.0);
                        self.master_dj.kill_low = low_kill;
                        self.master_dj.kill_mid = mid_kill;
                        self.master_dj.kill_high = high_kill;
                    }
                    SongAutomationAction::SetPunchInFx { fx } => {
                        self.master_dj.punch_in = fx;
                    }
                    SongAutomationAction::TriggerReleaseFx { fx } => {
                        let bpm = self.rhythm_pattern().bpm;
                        self.fx_bus.trigger_release_fx(fx, bpm);
                    }
                    SongAutomationAction::TriggerDropSnapback { release_fx } => {
                        self.execute_drop_snapback(release_fx);
                    }
                    SongAutomationAction::ResetMasterDj => {
                        let bpm = self.rhythm_pattern().bpm;
                        self.master_dj = MasterDjParams::default();
                        self.fx_bus.trigger_release_fx(ReleaseFx::Off, bpm);
                    }
                }
            }

            if let Some(f) = dir.master_filter_override {
                self.master_dj.filter = f.clamp(-1.0, 1.0);
            }
            if let Some(xf) = dir.crossfader_override {
                self.crossfader = xf.clamp(0.0, 1.0);
            }
            if let Some((low, mid, high, low_kill, mid_kill, high_kill)) = dir.isolator_override {
                self.master_dj.iso_low = low.clamp(0.0, 2.0);
                self.master_dj.iso_mid = mid.clamp(0.0, 2.0);
                self.master_dj.iso_high = high.clamp(0.0, 2.0);
                self.master_dj.kill_low = low_kill;
                self.master_dj.kill_mid = mid_kill;
                self.master_dj.kill_high = high_kill;
            }
            if let Some(fx) = dir.punch_in_override {
                self.master_dj.punch_in = fx;
            }
            if dir.song_ended {
                self.playing = false;
                self.bass.note_off();
            }
        }

        if self.playing {
            let events = {
                let r_idx = self.rhythm_play_idx.min(self.bank.patterns.len() - 1);
                let b_idx = self.bass_play_idx.min(self.bank.patterns.len() - 1);
                self.sequencer.advance_sample(
                    &self.bank.patterns[r_idx],
                    &self.bank.patterns[b_idx],
                    self.sample_rate,
                )
            };

            if let Some(m) = events.motion {
                self.active_motion = m;
            }
            if let Some(fx_step) = events.fx_seq_step {
                self.active_fx_seq_step = fx_step;
            }

            let r_idx = self.rhythm_play_idx.min(self.bank.patterns.len() - 1);
            let kit_ref = &self.bank.patterns[r_idx].kit;
            for track in DrumTrack::ALL {
                let muted_by_song = (song_drum_mute_mask & (1 << track.index())) != 0;
                if !muted_by_song {
                    if let Some((vel, acc)) = events.drum_triggers[track.index()] {
                        self.drums.trigger_with_locks(
                            track,
                            vel,
                            acc,
                            kit_ref,
                            events.drum_locks[track.index()],
                        );
                    }
                }
            }
            if song_bass_muted {
                self.bass.note_off();
            } else {
                if events.bass_tie {
                    self.bass.tie();
                }
                if let Some((note, accent, slide)) = events.bass_note_on {
                    let locked = quantize_midi_note(note, &self.scale_lock);
                    self.bass.note_on(locked, accent, slide);
                }
                if events.bass_note_off {
                    self.bass.note_off();
                }
            }

            if let Some((note, vel, acc)) = events.chord_trigger {
                let locked = quantize_midi_note(note, &self.scale_lock);
                let chord_params = self.bank.patterns[r_idx].chord_synth;
                self.chord_synth.trigger(locked, vel, acc, &chord_params);
            }
            if let Some((note, vel, acc)) = events.lead_trigger {
                let locked = quantize_midi_note(note, &self.scale_lock);
                let lead_params = self.bank.patterns[r_idx].lead_synth;
                self.lead_synth.trigger(locked, vel, acc, &lead_params);
            }

            // Handle Fill-In completion -> return to base pattern, or Pattern Chain advancement
            if events.cycle_wrapped && !song_lane_controls_pattern {
                if self.fill_active {
                    if let Some(base) = self.base_pattern_before_fill.take() {
                        self.bank.active_pattern = base;
                    }
                    self.fill_active = false;
                    self.active_motion = StepMotion::default();
                    self.active_fx_seq_step = FxSeqStep::default();
                    self.sync_playheads_to_active();
                } else if !self.bank.chain.is_empty() {
                    self.chain_pos = (self.chain_pos + 1) % self.bank.chain.len();
                    let next_pat = self.bank.chain[self.chain_pos].min(self.bank.patterns.len() - 1);
                    self.bank.active_pattern = next_pat;
                    self.active_motion = StepMotion::default();
                    self.active_fx_seq_step = FxSeqStep::default();
                    self.sync_playheads_to_active();
                } else if self.queued_pattern.is_some() {
                    match self.rhythm_pattern().pattern_sync {
                        PatternSync::Off => self.apply_queued_pattern(true, false),
                        PatternSync::Once | PatternSync::Always => {
                            self.apply_queued_pattern(true, true)
                        }
                    }
                }
            }
            if events.bass_wrapped
                && !song_lane_controls_pattern
                && self.queued_pattern.is_some()
                && self.rhythm_pattern().pattern_sync == PatternSync::Off
            {
                self.apply_queued_pattern(false, true);
            }
            if events.bar_wrapped {
                self.loop_deck.on_bar_wrapped();
                self.song_studio.on_bar_wrapped();
                if self.resample_armed {
                    self.resample_armed = false;
                    self.resample_recording = true;
                    self.resample_write = 0;
                }
                if self.snapback_armed {
                    let rel = self.snapback_release_fx;
                    self.execute_drop_snapback(rel);
                }
            }
        }

        // Apply active Motion parameter locks with per-sample slew (zero heap alloc / zero clone).
        let rhythm_pat = self.rhythm_pattern();
        let bass_pat = self.bass_pattern();
        let mut kit = rhythm_pat.kit;
        let mut bass = bass_pat.bass;
        let mut fx = rhythm_pat.fx;
        let bpm = rhythm_pat.bpm;
        let fx_seq_enabled = rhythm_pat.fx_seq_enabled;
        let chord_params = rhythm_pat.chord_synth;
        let lead_params = rhythm_pat.lead_synth;
        self.motion_slew.apply(
            rhythm_pat.motion_enabled,
            &self.active_motion,
            &mut kit,
            &mut bass,
            &mut fx,
            self.sample_rate,
        );

        let mut effective_dj = self.master_dj;
        if self.playing
            && fx_seq_enabled
            && self.master_dj.punch_in == PunchInFx::Off
            && self.active_fx_seq_step.punch_in != PunchInFx::Off
        {
            effective_dj.punch_in = self.active_fx_seq_step.punch_in;
            effective_dj.punch_in_x = self.active_fx_seq_step.x;
            effective_dj.punch_in_y = self.active_fx_seq_step.y;
        }
        self.performance.apply_to_frame(
            &self.scene_a,
            &self.scene_b,
            self.crossfader,
            &self.control_all,
            &mut kit,
            &mut bass,
            &mut fx,
            &mut effective_dj,
        );

        let drum_out = self
            .drums
            .process_frame_ex(&kit, self.sample_rate, bpm, fx.overdrive_drive);
        let bass_out = self
            .bass
            .process_frame_driven(&bass, self.sample_rate, fx.overdrive_drive);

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

        let sc_env = self.fx_bus.sc_env();
        let (mut loop_deck_l, mut loop_deck_r, mut loop_fx_l, mut loop_fx_r) = self
            .loop_deck
            .process_frame_with_sends(sc_env, self.sample_rate);
        let (ch_l, ch_r, ch_dly_l, ch_dly_r, ch_rev_l, ch_rev_r) = self
            .chord_synth
            .process_frame(&chord_params, sc_env, self.sample_rate);
        let (ld_l, ld_r, ld_dly_l, ld_dly_r, ld_rev_l, ld_rev_r) = self
            .lead_synth
            .process_frame(&lead_params, sc_env, self.sample_rate);
        if ch_l != 0.0 || ch_r != 0.0 {
            loop_deck_l += ch_l;
            loop_deck_r += ch_r;
        }
        if ld_l != 0.0 || ld_r != 0.0 {
            loop_deck_l += ld_l;
            loop_deck_r += ld_r;
        }
        if self.playing && self.song_studio.enabled() {
            let song_mix =
                self.song_studio
                    .process_audio_tracks(bpm, self.sample_rate, sc_env);
            if song_mix.left != 0.0 || song_mix.right != 0.0 {
                loop_deck_l += song_mix.left;
                loop_deck_r += song_mix.right;
            }
            if song_mix.fx_send_l != 0.0 || song_mix.fx_send_r != 0.0 {
                loop_fx_l += song_mix.fx_send_l;
                loop_fx_r += song_mix.fx_send_r;
            }
        }
        let synth_dly_l = ch_dly_l + ld_dly_l;
        let synth_dly_r = ch_dly_r + ld_dly_r;
        let synth_rev_l = ch_rev_l + ld_rev_l;
        let synth_rev_r = ch_rev_r + ld_rev_r;
        let has_extra_sends = loop_fx_l != 0.0
            || loop_fx_r != 0.0
            || synth_dly_l != 0.0
            || synth_dly_r != 0.0
            || synth_rev_l != 0.0
            || synth_rev_r != 0.0;
        let (delay_send_l, delay_send_r, reverb_send_l, reverb_send_r) = if has_extra_sends {
            (
                drum_out.delay_l + bass_out.delay_send + loop_fx_l + synth_dly_l,
                drum_out.delay_r + bass_out.delay_send + loop_fx_r + synth_dly_r,
                drum_out.reverb_l + bass_out.reverb_send + loop_fx_l + synth_rev_l,
                drum_out.reverb_r + bass_out.reverb_send + loop_fx_r + synth_rev_r,
            )
        } else {
            (
                drum_out.delay_l + bass_out.delay_send,
                drum_out.delay_r + bass_out.delay_send,
                drum_out.reverb_l + bass_out.reverb_send,
                drum_out.reverb_r + bass_out.reverb_send,
            )
        };

        let sc_key = drum_out.env_for(fx.sidechain_source);

        let fx_out = self.fx_bus.process_frame_with_performance(
            FxInput {
                drums_l: drum_out.dry_l,
                drums_r: drum_out.dry_r,
                bass: bass_out.dry,
                mix_in_l,
                mix_in_r,
                loop_deck_l,
                loop_deck_r,
                delay_send_l,
                delay_send_r,
                reverb_send_l,
                reverb_send_r,
                sidechain_key: sc_key,
                drum_l: drum_out.track_l,
                drum_r: drum_out.track_r,
            },
            &fx,
            &effective_dj,
            &self.looper_params,
            bpm,
        );

        let l = fx_out.left;
        let r = fx_out.right;
        if self.playing && self.song_studio.capture_recording() {
            self.song_studio.feed_capture_frame(
                drum_out.dry_l + bass_out.dry,
                drum_out.dry_r + bass_out.dry,
                drum_out.dry_l,
                drum_out.dry_r,
                bass_out.dry,
                l,
                r,
                bpm,
                self.sample_rate,
            );
        }
        if self.resample_recording {
            if self.resample_write < self.resample_buf_l.len() {
                self.resample_buf_l[self.resample_write] = l;
                self.resample_buf_r[self.resample_write] = r;
                self.resample_write += 1;
            }
            if self.resample_write >= self.resample_target_len {
                if let Some(slot) = self.resample_slot.take() {
                    let len = self.resample_write.min(self.resample_buf_l.len());
                    self.loop_deck.load_slot(
                        slot,
                        self.resample_buf_l[..len].to_vec(),
                        self.resample_buf_r[..len].to_vec(),
                        LoopSlotParams {
                            level: 0.85,
                            pan: 0.0,
                            one_shot: false,
                            sidechain: 0.35,
                            muted: false,
                            quantized_launch: true,
                            ..LoopSlotParams::default()
                        },
                    );
                }
                self.resample_recording = false;
                self.resample_armed = false;
                self.resample_write = 0;
                self.resample_target_len = 0;
            }
        }
        self.sidechain_gain = fx_out.sidechain_gain;
        self.peak_l = (self.peak_l * 0.9995).max(l.abs());
        self.peak_r = (self.peak_r * 0.9995).max(r.abs());
        self.band_low = (self.band_low * 0.9995).max(fx_out.band_low);
        self.band_mid = (self.band_mid * 0.9995).max(fx_out.band_mid);
        self.band_high = (self.band_high * 0.9995).max(fx_out.band_high);
        (l, r)
    }

    pub fn telemetry(&self) -> TelemetrySnapshot {
        TelemetrySnapshot {
            playing: self.playing,
            current_step: self.sequencer.current_step(),
            bass_step: self.sequencer.bass_step(),
            active_pattern: self.bank.active_pattern,
            bpm: self.rhythm_pattern().bpm,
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
            bar_count: self.sequencer.bar_count(),
            phrase_step: self.sequencer.phrase_step(),
            beat_phase: self.sequencer.beat_phase(),
            band_low: self.band_low,
            band_mid: self.band_mid,
            band_high: self.band_high,
            punch_in_active: self.fx_bus.is_punch_in_active(),
            release_fx_active: self.fx_bus.is_release_fx_active(),
            looper_frozen: self.fx_bus.looper_frozen(),
            looper_phase: self.fx_bus.looper_phase(),
            snapback_armed: self.snapback_armed,
            crossfader: self.crossfader,
            scale_lock_enabled: self.scale_lock.enabled,
            scale_root: self.scale_lock.root,
            loop_slot_loaded: self.loop_deck.loaded_flags(),
            loop_slot_playing: self.loop_deck.playing_flags(),
            loop_slot_queued: self.loop_deck.queued_flags(),
            loop_slot_phase: self.loop_deck.phases(),
            resample_slot: self.resample_slot.map(|s| s as u8),
            resample_recording: self.resample_recording,
            resample_progress: if self.resample_recording && self.resample_target_len > 0 {
                (self.resample_write as f32 / self.resample_target_len as f32).clamp(0.0, 1.0)
            } else {
                0.0
            },
            song_mode: self.song_studio.enabled(),
            song_bar: self.song_studio.current_bar(),
            song_beat: self.song_studio.current_beat(),
            song_playhead_bars: self.song_studio.playhead_bars(),
            song_capture_armed: self.song_studio.capture_armed(),
            song_capture_recording: self.song_studio.capture_recording(),
            song_capture_progress: self.song_studio.capture_progress(),
            song_last_captured_buffer_id: self.song_studio.last_captured_buffer_id(),
            song_last_captured_clip_id: self.song_studio.last_captured_clip_id(),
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

    #[test]
    fn bass_transpose_and_tie_serde_defaults_load_legacy_banks() {
        let legacy = r#"{
            "active_pattern": 0,
            "patterns": [{
                "name": "Legacy",
                "bpm": 120.0,
                "shuffle": 0.0,
                "last_step": 16,
                "drum_steps": [],
                "bass_steps": [],
                "kit": { "voices": [] },
                "bass": {
                    "waveform": "saw",
                    "level": 0.78,
                    "pitch_offset": 0.0,
                    "cutoff": 0.36,
                    "resonance": 0.62,
                    "decay": 0.45,
                    "env_mod": 0.68,
                    "accent_amount": 0.65,
                    "overdrive": 0.25,
                    "delay_send": 0.24,
                    "reverb_send": 0.18,
                    "muted": false
                },
                "fx": {
                    "master_volume": 0.85,
                    "overdrive_drive": 0.18,
                    "overdrive_tone": 0.65,
                    "delay_level": 0.30,
                    "delay_time_steps": 3.0,
                    "delay_feedback": 0.38,
                    "reverb_level": 0.26,
                    "reverb_decay": 0.52,
                    "sidechain_depth": 0.42,
                    "sidechain_release": 0.35
                }
            }],
            "chain": []
        }"#;
        // The compact stub above is intentionally incomplete; real legacy banks include full arrays.
        let bank = PatternBank::default();
        let json = serde_json::to_string(&bank).unwrap();
        let mut value: serde_json::Value = serde_json::from_str(&json).unwrap();
        // Strip Phase-1 fields to emulate a PR #3 localStorage bank.
        if let Some(pats) = value.get_mut("patterns").and_then(|p| p.as_array_mut()) {
            for pat in pats {
                if let Some(obj) = pat.as_object_mut() {
                    obj.remove("bass_transpose");
                    if let Some(steps) = obj.get_mut("bass_steps").and_then(|s| s.as_array_mut()) {
                        for st in steps {
                            if let Some(s) = st.as_object_mut() {
                                s.remove("tie");
                            }
                        }
                    }
                    if let Some(kit) = obj.get_mut("kit").and_then(|k| k.as_object_mut()) {
                        kit.remove("rhythm_accent");
                        kit.remove("oh_tempo_sync");
                        if let Some(voices) = kit.get_mut("voices").and_then(|v| v.as_array_mut()) {
                            for v in voices {
                                if let Some(vo) = v.as_object_mut() {
                                    vo.remove("overdrive_on");
                                }
                            }
                        }
                    }
                    if let Some(bass) = obj.get_mut("bass").and_then(|b| b.as_object_mut()) {
                        bass.remove("overdrive_on");
                        bass.remove("overdrive_send");
                    }
                    if let Some(fx) = obj.get_mut("fx").and_then(|f| f.as_object_mut()) {
                        for key in [
                            "delay_sync",
                            "delay_division",
                            "delay_time_ms",
                            "delay_reverb_send",
                            "sidechain_time_ratio",
                            "sidechain_dg_drums",
                            "sidechain_dg_bass",
                            "sidechain_dg_fx",
                            "sidechain_dg_mix_in",
                        ] {
                            fx.remove(key);
                        }
                    }
                }
            }
        }
        let parsed: PatternBank = serde_json::from_value(value).expect("legacy bank must deserialize");
        assert_eq!(parsed.patterns.len(), NUM_PATTERNS);
        assert_eq!(parsed.patterns[0].bass_transpose, 0);
        assert!(!parsed.patterns[0].bass_steps[0].tie);
        assert!(parsed.patterns[0].fx.delay_sync);
        assert_eq!(parsed.patterns[0].kit.rhythm_accent, 180);
        let _ = legacy;
    }

    #[test]
    fn factory_patterns_and_transpose_render_clean_pcm_at_44100_and_48000() {
        let patterns = [
            Pattern::factory_acid_house(),
            Pattern::factory_electro_808(),
            Pattern::factory_fill_roll(),
        ];
        for pattern in patterns {
            for &sr in &[44_100.0_f32, 48_000.0] {
                let frames = (sr * 1.0) as usize;
                let (_pcm, rms, peak, bad) = render_pattern_pcm(&pattern, sr, frames);
                assert!(!bad, "NaN/Inf in {} at {sr}", pattern.name);
                assert!(rms > 0.01, "silent {} at {sr}, rms={rms}", pattern.name);
                assert!(peak <= 1.0, "clipped {} at {sr}, peak={peak}", pattern.name);
            }
        }

        let mut transposed = Pattern::factory_acid_house();
        transposed.bass_transpose = 7;
        transposed.bass_steps[1].tie = true;
        for &sr in &[44_100.0_f32, 48_000.0] {
            let (_pcm, rms, peak, bad) = render_pattern_pcm(&transposed, sr, (sr * 1.0) as usize);
            assert!(!bad && rms > 0.01 && peak <= 1.0);
        }
    }

    #[test]
    fn engine_sidechain_pre_level_and_mute_behavior() {
        let mut engine = SynthEngine::new(48_000.0);
        let mut pat = Pattern::factory_acid_house();
        pat.kit.voices[DrumTrack::Bd.index()].level = 0.0;
        pat.fx.sidechain_depth = 0.95;
        pat.fx.sidechain_dg_bass = 0.95;
        pat.bass.level = 0.9;
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat.clone()),
        });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let mut min_gain = 1.0_f32;
        for _ in 0..8_000 {
            engine.process_frame();
            min_gain = min_gain.min(engine.telemetry().sidechain_gain);
        }
        assert!(
            min_gain < 0.85,
            "LEVEL=0 on the trigger track must keep sidechain active, min_gain={min_gain}"
        );

        pat.kit.voices[DrumTrack::Bd.index()].muted = true;
        pat.kit.voices[DrumTrack::Bd.index()].level = 0.9;
        let mut muted_engine = SynthEngine::new(48_000.0);
        muted_engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });
        muted_engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let mut max_duck = 1.0_f32;
        for _ in 0..8_000 {
            muted_engine.process_frame();
            max_duck = max_duck.min(muted_engine.telemetry().sidechain_gain);
        }
        assert!(
            max_duck > 0.95,
            "MUTE on the trigger track must disable sidechain, min_gain={max_duck}"
        );
    }

    #[test]
    fn fine_tempo_quantizes_to_tenth_bpm() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.14 });
        assert!((engine.telemetry().bpm - 120.1).abs() < 0.001);
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let step = Sequencer::compute_step_samples(0, 120.1, 0.0, 48_000.0, 4.0, false) as usize;
        for _ in 0..step {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().current_step, 1);
    }

    #[test]
    fn autocopy_first_page_when_extending_last_step_to_32() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetDrumStep {
            track: DrumTrack::Bd,
            step: 0,
            value: DrumStep {
                active: true,
                velocity: 0.9,
                accent: true,
                probability: 100,
                sub_step: SubStepMode::Off,
                sub_step_probability: 100,
                ..DrumStep::default()
            },
        });
        engine.apply_command(EngineCommand::SetBassStep {
            step: 3,
            value: BassStep {
                active: true,
                note: 36,
                accent: false,
                slide: false,
                probability: 100,
                gate: 0.55,
                tie: false,
            },
        });
        engine.apply_command(EngineCommand::SetLastStep { last_step: 32 });
        engine.apply_command(EngineCommand::SetBassLastStep { last_step: 32 });
        assert!(engine.active_pattern().drum_steps[DrumTrack::Bd.index()][16].active);
        assert!(engine.active_pattern().bass_steps[19].active);
        assert_eq!(engine.active_pattern().last_step, 32);
    }

    #[test]
    fn pattern_shift_copy_and_reload_respect_scope() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::CommitBank);
        engine.apply_command(EngineCommand::SetDrumStep {
            track: DrumTrack::Sd,
            step: 0,
            value: DrumStep {
                active: true,
                ..DrumStep::default()
            },
        });
        engine.apply_command(EngineCommand::SetBassStep {
            step: 0,
            value: BassStep {
                active: true,
                note: 40,
                ..BassStep::default()
            },
        });
        engine.apply_command(EngineCommand::ShiftPattern {
            scope: PatternScope::Rhythm,
            steps: 1,
        });
        assert!(!engine.active_pattern().drum_steps[DrumTrack::Sd.index()][0].active);
        assert!(engine.active_pattern().drum_steps[DrumTrack::Sd.index()][1].active);
        assert!(engine.active_pattern().bass_steps[0].active);

        engine.apply_command(EngineCommand::CopyPattern {
            dest: 5,
            scope: PatternScope::Bass,
        });
        assert!(engine.bank().patterns[5].bass_steps[0].active);
        assert_eq!(engine.bank().patterns[5].bass_steps[0].note, 40);
        assert!(!engine.bank().patterns[5].drum_steps[DrumTrack::Sd.index()][1].active);

        engine.apply_command(EngineCommand::CopyPattern {
            dest: 6,
            scope: PatternScope::Rhythm,
        });
        assert!(engine.bank().patterns[6].drum_steps[DrumTrack::Sd.index()][1].active);

        engine.apply_command(EngineCommand::CopyPattern {
            dest: 7,
            scope: PatternScope::All,
        });
        assert!(engine.bank().patterns[7].drum_steps[DrumTrack::Sd.index()][1].active);
        assert!(engine.bank().patterns[7].bass_steps[0].active);

        engine.apply_command(EngineCommand::ReloadPattern {
            scope: PatternScope::All,
        });
        assert!(!engine.active_pattern().drum_steps[DrumTrack::Sd.index()][1].active);
        assert_eq!(
            engine.active_pattern().bass_steps[0],
            Pattern::factory_acid_house().bass_steps[0]
        );
    }

    fn play_and_queue_pattern(sync: PatternSync) -> SynthEngine {
        let mut engine = SynthEngine::new(48_000.0);
        for idx in [0, 1] {
            engine.apply_command(EngineCommand::SelectPattern { index: idx });
            engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
            engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
            engine.apply_command(EngineCommand::SetLastStep { last_step: 4 });
            engine.apply_command(EngineCommand::SetBassLastStep { last_step: 4 });
            engine.apply_command(EngineCommand::SetPatternSync { mode: sync });
        }
        engine.apply_command(EngineCommand::SelectPattern { index: 0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        engine.apply_command(EngineCommand::SelectPattern { index: 1 });
        engine
    }

    #[test]
    fn pattern_sync_off_once_always_switch_timing() {
        // OFF: rhythm switches at rhythm wrap; bass switches at bass wrap.
        let mut off = play_and_queue_pattern(PatternSync::Off);
        for _ in 0..(4 * 6_000) {
            off.process_frame();
        }
        assert_eq!(off.rhythm_play_idx, 1);
        assert_eq!(off.bass_play_idx, 1);

        // Force a bass length mismatch so OFF can switch the two parts apart.
        let mut split = SynthEngine::new(48_000.0);
        split.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        split.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        split.apply_command(EngineCommand::SetLastStep { last_step: 4 });
        split.apply_command(EngineCommand::SetBassLastStep { last_step: 6 });
        split.apply_command(EngineCommand::SetPatternSync {
            mode: PatternSync::Off,
        });
        split.apply_command(EngineCommand::SelectPattern { index: 1 });
        split.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        split.apply_command(EngineCommand::SetLastStep { last_step: 4 });
        split.apply_command(EngineCommand::SetBassLastStep { last_step: 6 });
        split.apply_command(EngineCommand::SetPatternSync {
            mode: PatternSync::Off,
        });
        split.apply_command(EngineCommand::SelectPattern { index: 0 });
        split.apply_command(EngineCommand::SetPlaying { playing: true });
        split.apply_command(EngineCommand::SelectPattern { index: 1 });
        for _ in 0..(4 * 6_000) {
            split.process_frame();
        }
        assert_eq!(split.rhythm_play_idx, 1, "OFF rhythm switches at rhythm wrap");
        assert_eq!(split.bass_play_idx, 0, "OFF bass waits for its own wrap");
        for _ in 0..(2 * 6_000) {
            split.process_frame();
        }
        assert_eq!(split.bass_play_idx, 1, "OFF bass switches at bass wrap");

        let mut once = play_and_queue_pattern(PatternSync::Once);
        for _ in 0..(4 * 6_000) {
            once.process_frame();
        }
        assert_eq!(once.rhythm_play_idx, 1);
        assert_eq!(once.bass_play_idx, 1);

        let mut always = play_and_queue_pattern(PatternSync::Always);
        always.apply_command(EngineCommand::SetBassLastStep { last_step: 3 });
        // last-step edit applies to the queued pattern (index 1); keep playing pattern 0 at 4/4
        always.bank.patterns[0].bass_last_step = 3;
        always.bank.patterns[0].pattern_sync = PatternSync::Always;
        for _ in 0..(4 * 6_000) {
            always.process_frame();
        }
        assert_eq!(always.rhythm_play_idx, 1);
        assert_eq!(always.bass_play_idx, 1);
        assert_eq!(always.telemetry().bass_step, 0);
    }

    #[test]
    fn motion_slew_ramps_without_nan_and_respects_peak() {
        let mut engine = SynthEngine::new(48_000.0);
        let mut pat = Pattern::factory_acid_house();
        pat.bpm = 120.0;
        pat.shuffle = 0.0;
        pat.motion_enabled = true;
        pat.motion_steps[0].cutoff = Some(0.15);
        pat.motion_steps[1].cutoff = Some(0.92);
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        let mut peak = 0.0_f32;
        let mut prev: Option<f32> = None;
        let mut max_delta = 0.0_f32;
        for n in 0..12_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite(), "NaN/Inf at sample {n}");
            peak = peak.max(l.abs()).max(r.abs());
            let cutoff = engine.motion_slew.cutoff;
            if let Some(p) = prev {
                max_delta = max_delta.max((cutoff - p).abs());
            }
            prev = Some(cutoff);
        }
        assert!(peak <= 1.0, "motion slew clipped, peak={peak}");
        assert!(
            max_delta < 0.08,
            "motion cutoff jumped too far in one sample: {max_delta}"
        );
        assert!(engine.motion_slew.cutoff > 0.5, "slew should approach the step-1 cutoff lock");
    }

    #[test]
    fn kybd_c0_c7_and_phase2_serde_defaults_load_legacy_banks() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::TriggerBassNote {
            note: 12,
            accent: false,
            slide: false,
        });
        engine.apply_command(EngineCommand::TriggerBassNote {
            note: 96,
            accent: true,
            slide: false,
        });
        let (l, r) = engine.process_frame();
        assert!(l.is_finite() && r.is_finite());

        let bank = PatternBank::default();
        let json = serde_json::to_string(&bank).unwrap();
        let mut value: serde_json::Value = serde_json::from_str(&json).unwrap();
        if let Some(pats) = value.get_mut("patterns").and_then(|p| p.as_array_mut()) {
            for pat in pats {
                if let Some(obj) = pat.as_object_mut() {
                    obj.remove("rhythm_scale");
                    obj.remove("bass_triplet");
                    obj.remove("pattern_sync");
                    obj.remove("bass_transpose");
                    if let Some(steps) = obj.get_mut("drum_steps").and_then(|s| s.as_array_mut()) {
                        for row in steps {
                            if let Some(arr) = row.as_array_mut() {
                                for st in arr {
                                    if let Some(s) = st.as_object_mut() {
                                        s.remove("sub_step_probability");
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        let parsed: PatternBank = serde_json::from_value(value).expect("phase-2 legacy bank");
        assert_eq!(parsed.patterns[0].rhythm_scale, RhythmScale::Sixteen);
        assert!(!parsed.patterns[0].bass_triplet);
        assert_eq!(parsed.patterns[0].pattern_sync, PatternSync::Off);
        assert_eq!(parsed.patterns[0].drum_steps[0][0].sub_step_probability, 100);

        for preset in [
            Pattern::factory_acid_house(),
            Pattern::factory_electro_808(),
            Pattern::factory_fill_roll(),
        ] {
            assert_eq!(preset.rhythm_scale, RhythmScale::Sixteen);
            assert!(!preset.bass_triplet);
        }
    }

    #[test]
    fn hybrid_factory_kit_defaults_and_rhythm_accent_steps_serde_compat() {
        let kit = KitParams::default();
        assert_eq!(kit.voices[DrumTrack::Bd.index()].model, DrumVoiceModel::Tr909);
        assert_eq!(kit.voices[DrumTrack::Sd.index()].model, DrumVoiceModel::Tr606);
        assert_eq!(kit.voices[DrumTrack::Tom.index()].model, DrumVoiceModel::Tr808);
        assert_eq!(kit.voices[DrumTrack::Hc.index()].model, DrumVoiceModel::Tr808);
        assert_eq!(kit.voices[DrumTrack::Ch.index()].model, DrumVoiceModel::Tr606);
        assert_eq!(kit.voices[DrumTrack::Oh.index()].model, DrumVoiceModel::Tr606);

        let pat = Pattern::default();
        assert_eq!(pat.rhythm_accent_steps.len(), MAX_STEPS);
        assert!(pat.rhythm_accent_steps.iter().all(|&a| !a));

        // Legacy Pattern JSON without `rhythm_accent_steps` must deserialize cleanly.
        let mut val = serde_json::to_value(&pat).expect("serialize pattern");
        val.as_object_mut().unwrap().remove("rhythm_accent_steps");
        let parsed: Pattern = serde_json::from_value(val).expect("legacy pattern without rhythm_accent_steps");
        assert_eq!(parsed.rhythm_accent_steps.len(), MAX_STEPS);
        assert!(parsed.rhythm_accent_steps.iter().all(|&a| !a));
    }

    #[test]
    fn shift_track_steps_rotates_single_track_and_bass_within_last_step() {
        let mut pat = Pattern::default();
        pat.last_step = 8;
        pat.bass_last_step = 6;

        pat.drum_steps[DrumTrack::Bd.index()][0].active = true;
        pat.drum_steps[DrumTrack::Bd.index()][7].active = true;
        pat.drum_steps[DrumTrack::Bd.index()][10].active = true; // outside last_step
        pat.drum_steps[DrumTrack::Sd.index()][0].active = true;

        pat.shift_track_steps(Some(DrumTrack::Bd), 1);
        assert!(pat.drum_steps[DrumTrack::Bd.index()][0].active, "step 7 wraps to 0");
        assert!(pat.drum_steps[DrumTrack::Bd.index()][1].active, "step 0 moves to 1");
        assert!(!pat.drum_steps[DrumTrack::Bd.index()][7].active);
        assert!(pat.drum_steps[DrumTrack::Bd.index()][10].active, "step outside last_step untouched");
        assert!(pat.drum_steps[DrumTrack::Sd.index()][0].active, "other drum track untouched");

        pat.shift_track_steps(Some(DrumTrack::Bd), -1);
        assert!(pat.drum_steps[DrumTrack::Bd.index()][0].active);
        assert!(pat.drum_steps[DrumTrack::Bd.index()][7].active);
        assert!(!pat.drum_steps[DrumTrack::Bd.index()][1].active);

        pat.bass_steps[0] = BassStep { active: true, note: 36, ..BassStep::default() };
        pat.bass_steps[5] = BassStep { active: true, note: 48, ..BassStep::default() };
        pat.bass_steps[8] = BassStep { active: true, note: 60, ..BassStep::default() };

        pat.shift_track_steps(None, 1);
        assert_eq!(pat.bass_steps[0].note, 48);
        assert!(pat.bass_steps[0].active);
        assert_eq!(pat.bass_steps[1].note, 36);
        assert!(pat.bass_steps[1].active);
        assert!(!pat.bass_steps[5].active);
        assert_eq!(pat.bass_steps[8].note, 60);

        pat.shift_track_steps(None, -1);
        assert_eq!(pat.bass_steps[0].note, 36);
        assert_eq!(pat.bass_steps[5].note, 48);

        // Edge lengths must never panic
        for edge in [0, 1, 99] {
            pat.last_step = edge;
            pat.bass_last_step = edge;
            pat.shift_track_steps(Some(DrumTrack::Bd), 1);
            pat.shift_track_steps(Some(DrumTrack::Bd), -1);
            pat.shift_track_steps(None, 1);
            pat.shift_track_steps(None, -1);
        }
    }

    #[test]
    fn engine_commands_set_rhythm_accent_step_and_shift_track_steps() {
        let mut engine = SynthEngine::new(48_000.0);
        // Simulate a pattern with a short/empty rhythm_accent_steps vec
        engine.active_pattern_mut().rhythm_accent_steps.clear();
        engine.apply_command(EngineCommand::SetRhythmAccentStep {
            step: 4,
            accent: true,
        });
        assert_eq!(engine.active_pattern().rhythm_accent_steps.len(), MAX_STEPS);
        assert!(engine.active_pattern().rhythm_accent_steps[4]);
        assert!(!engine.active_pattern().rhythm_accent_steps[0]);

        // Out-of-bounds step must be ignored safely
        engine.apply_command(EngineCommand::SetRhythmAccentStep {
            step: MAX_STEPS + 5,
            accent: true,
        });
        assert_eq!(engine.active_pattern().rhythm_accent_steps.len(), MAX_STEPS);

        // Toggle back to false
        engine.apply_command(EngineCommand::SetRhythmAccentStep {
            step: 4,
            accent: false,
        });
        assert!(!engine.active_pattern().rhythm_accent_steps[4]);

        // Test ShiftTrackSteps via JSON round-trip for both drum track and Bass (None)
        let mut pat = Pattern::default();
        pat.last_step = 8;
        pat.bass_last_step = 4;
        pat.drum_steps[DrumTrack::Bd.index()][0].active = true;
        pat.drum_steps[DrumTrack::Sd.index()][0].active = true;
        pat.bass_steps[0] = BassStep {
            active: true,
            note: 36,
            ..BassStep::default()
        };
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });

        let shift_bd: EngineCommand =
            serde_json::from_str(r#"{"type":"shift_track_steps","track":"BD","steps":1}"#)
                .expect("deserialize shift_track_steps drum");
        engine.apply_command(shift_bd);
        assert!(!engine.active_pattern().drum_steps[DrumTrack::Bd.index()][0].active);
        assert!(engine.active_pattern().drum_steps[DrumTrack::Bd.index()][1].active);
        assert!(engine.active_pattern().drum_steps[DrumTrack::Sd.index()][0].active);

        let shift_bass: EngineCommand =
            serde_json::from_str(r#"{"type":"shift_track_steps","track":null,"steps":-1}"#)
                .expect("deserialize shift_track_steps bass");
        engine.apply_command(shift_bass);
        assert!(!engine.active_pattern().bass_steps[0].active);
        assert!(engine.active_pattern().bass_steps[3].active);
        assert_eq!(engine.active_pattern().bass_steps[3].note, 36);

        let set_acc: EngineCommand =
            serde_json::from_str(r#"{"type":"set_rhythm_accent_step","step":12,"accent":true}"#)
                .expect("deserialize set_rhythm_accent_step");
        engine.apply_command(set_acc);
        assert!(engine.active_pattern().rhythm_accent_steps[12]);
    }

    #[test]
    fn telemetry_exposes_phrase_clock_and_three_band_energy() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        let mut max_low = 0.0_f32;
        let mut max_mid = 0.0_f32;
        let mut max_high = 0.0_f32;
        for _ in 0..96_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            let t = engine.telemetry();
            max_low = max_low.max(t.band_low);
            max_mid = max_mid.max(t.band_mid);
            max_high = max_high.max(t.band_high);
        }

        let snap = engine.telemetry();
        assert_eq!(snap.bar_count, 1);
        assert_eq!(snap.phrase_step, 5);
        assert!(snap.beat_phase >= 0.0 && snap.beat_phase < 1.0);
        assert!(max_low > 0.05, "expected non-trivial low-band energy, got {max_low}");
        assert!(max_mid > 0.01, "expected non-trivial mid-band energy, got {max_mid}");
        assert!(max_high > 0.005, "expected non-trivial high-band energy, got {max_high}");
    }

    #[test]
    fn master_dj_params_survive_pattern_switches_fill_and_reload() {
        let mut engine = SynthEngine::new(48_000.0);
        let dj_cmd: EngineCommand = serde_json::from_str(
            r#"{"type":"set_master_dj_params","params":{"iso_low":0.0,"iso_mid":1.0,"iso_high":1.3,"kill_low":true,"kill_mid":false,"kill_high":false,"filter":0.45,"filter_resonance":0.4,"punch_in":"off","release_fx":"echo_out"}}"#,
        )
        .expect("deserialize set_master_dj_params");
        engine.apply_command(dj_cmd);

        engine.apply_command(EngineCommand::SelectPattern { index: 1 });
        engine.apply_command(EngineCommand::TriggerFill);
        engine.apply_command(EngineCommand::ReloadPattern {
            scope: PatternScope::All,
        });

        let dj = engine.master_dj_params();
        assert!(dj.kill_low, "kill_low must survive pattern switch, fill, and reload");
        assert!((dj.filter - 0.45).abs() < 1e-5);
        assert_eq!(dj.release_fx, ReleaseFx::EchoOut);

        let reset_cmd: EngineCommand =
            serde_json::from_str(r#"{"type":"reset_master_dj"}"#).expect("deserialize reset_master_dj");
        engine.apply_command(reset_cmd);
        assert_eq!(engine.master_dj_params(), MasterDjParams::default());
    }

    #[test]
    fn master_dj_isolator_kills_and_bipolar_filter_shape_output_cleanly() {
        let mut dry_engine = SynthEngine::new(48_000.0);
        let mut kill_low_engine = SynthEngine::new(48_000.0);
        let mut lpf_engine = SynthEngine::new(48_000.0);

        for eng in [&mut dry_engine, &mut kill_low_engine, &mut lpf_engine] {
            eng.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        }

        kill_low_engine.apply_command(EngineCommand::SetMasterDjParams {
            params: MasterDjParams {
                kill_low: true,
                ..MasterDjParams::default()
            },
        });
        lpf_engine.apply_command(EngineCommand::SetMasterDjParams {
            params: MasterDjParams {
                filter: -0.9,
                filter_resonance: 0.2,
                ..MasterDjParams::default()
            },
        });

        for eng in [&mut dry_engine, &mut kill_low_engine, &mut lpf_engine] {
            eng.apply_command(EngineCommand::SetPlaying { playing: true });
        }

        let mut dry_low_sum = 0.0_f64;
        let mut kill_low_sum = 0.0_f64;
        let mut dry_high_sum = 0.0_f64;
        let mut lpf_high_sum = 0.0_f64;
        for _ in 0..48_000 {
            let _ = dry_engine.process_frame();
            let _ = kill_low_engine.process_frame();
            let _ = lpf_engine.process_frame();
            dry_low_sum += dry_engine.telemetry().band_low as f64;
            kill_low_sum += kill_low_engine.telemetry().band_low as f64;
            dry_high_sum += dry_engine.telemetry().band_high as f64;
            lpf_high_sum += lpf_engine.telemetry().band_high as f64;
        }

        assert!(
            kill_low_sum < dry_low_sum * 0.25,
            "kill_low must strongly attenuate low band (dry={dry_low_sum}, killed={kill_low_sum})"
        );
        assert!(
            lpf_high_sum < dry_high_sum * 0.2,
            "bipolar LPF at -0.9 must strongly attenuate high band (dry={dry_high_sum}, lpf={lpf_high_sum})"
        );
    }

    #[test]
    fn master_dj_punch_in_and_release_fx_produce_finite_non_silent_processing() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 128.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Warm up ring buffer with 1 beat of audio
        for _ in 0..24_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
        }

        for fx in [
            PunchInFx::BeatRepeatQuarter,
            PunchInFx::BeatRepeatEighth,
            PunchInFx::BeatRepeatSixteenth,
            PunchInFx::TapeStop,
            PunchInFx::FilterRoll,
            PunchInFx::NoiseRiser,
        ] {
            engine.apply_command(EngineCommand::SetPunchInFx { fx });
            let mut energy = 0.0_f32;
            for _ in 0..4_800 {
                let (l, r) = engine.process_frame();
                assert!(l.is_finite() && r.is_finite(), "NaN/Inf in punch-in {fx:?}");
                energy += l.abs() + r.abs();
            }
            assert!(energy > 1.0, "punch-in {fx:?} unexpectedly silent");
        }

        // Release into EchoOut and Backspin
        for rel in [ReleaseFx::EchoOut, ReleaseFx::Backspin] {
            engine.apply_command(EngineCommand::SetPunchInFx { fx: PunchInFx::Off });
            engine.apply_command(EngineCommand::TriggerReleaseFx { fx: rel });
            assert!(engine.telemetry().release_fx_active);
            let mut energy = 0.0_f32;
            for _ in 0..12_000 {
                let (l, r) = engine.process_frame();
                assert!(l.is_finite() && r.is_finite(), "NaN/Inf in release {rel:?}");
                energy += l.abs() + r.abs();
            }
            assert!(energy > 0.5, "release fx {rel:?} unexpectedly silent");
        }
    }

    #[test]
    fn reset_master_dj_cancels_active_release_fx_tail_and_schema_matches_ts() {
        for fx in [
            "off",
            "beat_repeat_quarter",
            "beat_repeat_eighth",
            "beat_repeat_sixteenth",
            "tape_stop",
            "filter_roll",
            "noise_riser",
        ] {
            let raw = format!(r#"{{"type":"set_punch_in_fx","fx":"{fx}"}}"#);
            let cmd: EngineCommand = serde_json::from_str(&raw).expect("parse punch_in");
            assert_eq!(serde_json::to_string(&cmd).unwrap(), raw);
        }
        for rel in ["off", "echo_out", "backspin"] {
            let raw = format!(r#"{{"type":"trigger_release_fx","fx":"{rel}"}}"#);
            let cmd: EngineCommand = serde_json::from_str(&raw).expect("parse release_fx");
            assert_eq!(serde_json::to_string(&cmd).unwrap(), raw);
        }

        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        for _ in 0..12_000 {
            engine.process_frame();
        }
        engine.apply_command(EngineCommand::TriggerReleaseFx {
            fx: ReleaseFx::EchoOut,
        });
        engine.process_frame();
        assert!(engine.telemetry().release_fx_active);

        engine.apply_command(EngineCommand::ResetMasterDj);
        engine.process_frame();
        assert!(
            !engine.telemetry().release_fx_active,
            "ResetMasterDj must cancel active ReleaseFx tails"
        );
        assert_eq!(engine.master_dj_params(), MasterDjParams::default());
    }

    #[test]
    fn phase2_neutral_engine_output_is_bit_identical_to_phase1_fx_path() {
        let mut engine = SynthEngine::new(48_000.0);
        let mut bus = FxBus::new(48_000.0);
        let mut bus2 = FxBus::new(48_000.0);
        let fx = FxParams::default();
        let dj = MasterDjParams::default();
        for i in 0..512 {
            let s = (i as f32 * 0.041).sin() * 0.5;
            let input = FxInput {
                drums_l: s,
                drums_r: -s * 0.8,
                bass: s * 0.3,
                ..Default::default()
            };
            let a = bus.process_frame_with_dj(input, &fx, &dj, 124.0);
            let b = bus2.process_frame_with_performance(
                input,
                &fx,
                &dj,
                &TransitionLooperParams::default(),
                124.0,
            );
            assert_eq!(a.left, b.left);
            assert_eq!(a.right, b.right);
        }

        // Verify engine with neutral Phase 2 state emits finite audio and zeroed telemetry
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let (l, r) = engine.process_frame();
        assert!(l.is_finite() && r.is_finite());
        let snap = engine.telemetry();
        assert!(!snap.looper_frozen);
        assert_eq!(snap.looper_phase, 0.0);
        assert!(!snap.snapback_armed);
        assert_eq!(snap.crossfader, 0.0);
    }

    #[test]
    fn scenes_and_control_all_persist_without_mutating_saved_patterns() {
        let mut engine = SynthEngine::new(48_000.0);
        let orig_pat0 = engine.bank().patterns[0].clone();
        let orig_pat1 = engine.bank().patterns[1].clone();

        let scene_a = PerformanceScene {
            bass_cutoff: -0.25,
            drum_decay: -0.1,
            ..PerformanceScene::default()
        };
        let scene_b = PerformanceScene {
            bass_cutoff: 0.45,
            dj_filter: 0.5,
            ..PerformanceScene::default()
        };
        let ctrl = ControlAllParams {
            decay: 0.2,
            tune: 0.15,
            filter: 0.1,
            drive: 0.25,
            send: 0.3,
            safe_kick: true,
        };

        engine.apply_command(EngineCommand::SetSceneA { scene: scene_a });
        engine.apply_command(EngineCommand::SetSceneB { scene: scene_b });
        engine.apply_command(EngineCommand::SetCrossfader { position: 0.65 });
        engine.apply_command(EngineCommand::SetControlAll { params: ctrl });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        for _ in 0..4_800 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
        }

        // Switch pattern, trigger fill, and reload pattern -> performance state must persist
        engine.apply_command(EngineCommand::SelectPattern { index: 1 });
        engine.apply_command(EngineCommand::TriggerFill);
        engine.apply_command(EngineCommand::ReloadPattern {
            scope: PatternScope::All,
        });

        assert_eq!(engine.scene_a(), scene_a);
        assert_eq!(engine.scene_b(), scene_b);
        assert!((engine.crossfader() - 0.65).abs() < 1e-6);
        assert_eq!(engine.control_all(), ctrl);
        assert!((engine.telemetry().crossfader - 0.65).abs() < 1e-6);

        // Saved patterns must remain completely unmutated by Scene / Control All offsets
        assert_eq!(engine.bank().patterns[0].bass, orig_pat0.bass);
        assert_eq!(engine.bank().patterns[0].kit, orig_pat0.kit);
        assert_eq!(engine.bank().patterns[1].bass, orig_pat1.bass);
        assert_eq!(engine.bank().patterns[1].kit, orig_pat1.kit);
    }

    #[test]
    fn arm_drop_snapback_quantizes_to_bar_wrap_and_supports_cancel_and_release_fx() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        let scene_a = PerformanceScene {
            bass_cutoff: 0.4,
            ..PerformanceScene::default()
        };
        let scene_b = PerformanceScene {
            dj_filter: -0.6,
            ..PerformanceScene::default()
        };
        engine.apply_command(EngineCommand::SetSceneA { scene: scene_a });
        engine.apply_command(EngineCommand::SetSceneB { scene: scene_b });
        engine.apply_command(EngineCommand::SetCrossfader { position: 0.8 });
        engine.apply_command(EngineCommand::SetControlAll {
            params: ControlAllParams {
                decay: 0.3,
                safe_kick: false,
                ..ControlAllParams::default()
            },
        });
        engine.apply_command(EngineCommand::SetMasterDjParams {
            params: MasterDjParams {
                kill_low: true,
                filter: 0.5,
                ..MasterDjParams::default()
            },
        });
        engine.apply_command(EngineCommand::ToggleTransitionFreeze { bars: 1 });

        // Advance half a beat (12,000 samples)
        for _ in 0..12_000 {
            engine.process_frame();
        }
        assert!(engine.telemetry().looper_frozen);

        // Arm quantized snapback and then cancel it -> nothing resets on bar wrap
        engine.apply_command(EngineCommand::ArmDropSnapback {
            quantized_to_bar: true,
            release_fx: ReleaseFx::EchoOut,
        });
        assert!(engine.snapback_armed());
        assert!(engine.telemetry().snapback_armed);
        engine.apply_command(EngineCommand::CancelDropSnapback);
        assert!(!engine.snapback_armed());
        assert!(!engine.telemetry().snapback_armed);

        // Finish bar 0 -> cancelled snapback must NOT reset performance state
        for _ in 0..84_000 {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().bar_count, 1);
        assert!((engine.crossfader() - 0.8).abs() < 1e-6);
        assert!(engine.master_dj_params().kill_low);
        assert!(engine.looper_params().frozen);

        // Now arm quantized snapback with EchoOut -> stays armed until exact bar 2 wrap
        engine.apply_command(EngineCommand::ArmDropSnapback {
            quantized_to_bar: true,
            release_fx: ReleaseFx::EchoOut,
        });
        assert!(engine.snapback_armed());
        for _ in 0..95_999 {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().bar_count, 1);
        assert!(engine.snapback_armed(), "must wait until exact bar_wrapped sample");
        assert!((engine.crossfader() - 0.8).abs() < 1e-6);

        // Exact bar_wrapped sample fires snapback
        engine.process_frame();
        assert_eq!(engine.telemetry().bar_count, 2);
        assert!(!engine.snapback_armed());
        assert_eq!(engine.scene_a(), PerformanceScene::default());
        assert_eq!(engine.scene_b(), PerformanceScene::default());
        assert_eq!(engine.crossfader(), 0.0);
        assert_eq!(
            engine.control_all(),
            ControlAllParams {
                safe_kick: false,
                ..ControlAllParams::default()
            }
        );
        assert_eq!(engine.master_dj_params(), MasterDjParams::default());
        assert!(!engine.looper_params().frozen);
        assert!(engine.telemetry().release_fx_active);
    }

    #[test]
    fn immediate_drop_snapback_resets_immediately_and_preserves_safe_kick() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetSceneA {
            scene: PerformanceScene {
                iso_high: 0.5,
                ..PerformanceScene::default()
            },
        });
        engine.apply_command(EngineCommand::SetCrossfader { position: 0.5 });
        engine.apply_command(EngineCommand::SetControlAll {
            params: ControlAllParams {
                filter: 0.4,
                safe_kick: true,
                ..ControlAllParams::default()
            },
        });
        engine.apply_command(EngineCommand::SetMasterDjParams {
            params: MasterDjParams {
                kill_mid: true,
                ..MasterDjParams::default()
            },
        });
        engine.apply_command(EngineCommand::ToggleTransitionFreeze { bars: 2 });

        engine.apply_command(EngineCommand::ArmDropSnapback {
            quantized_to_bar: false,
            release_fx: ReleaseFx::Backspin,
        });
        assert!(!engine.snapback_armed());
        assert_eq!(engine.scene_a(), PerformanceScene::default());
        assert_eq!(engine.crossfader(), 0.0);
        assert_eq!(engine.control_all(), ControlAllParams::default());
        assert_eq!(engine.master_dj_params(), MasterDjParams::default());
        assert!(!engine.looper_params().frozen);
        assert!(engine.telemetry().release_fx_active);
    }

    #[test]
    fn transition_looper_holds_audio_when_pattern_is_muted_behind_freeze() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Play 1 bar to fill the circular capture buffer
        for _ in 0..96_000 {
            engine.process_frame();
        }
        engine.apply_command(EngineCommand::ToggleTransitionFreeze { bars: 1 });
        engine.process_frame();
        assert!(engine.telemetry().looper_frozen);

        // Mute every drum track and bass behind the frozen loop
        let mut kit = engine.active_pattern().kit;
        for v in &mut kit.voices {
            v.muted = true;
        }
        let mut bass = engine.active_pattern().bass;
        bass.muted = true;
        engine.apply_command(EngineCommand::SetKitParams { params: kit });
        engine.apply_command(EngineCommand::SetBassParams { params: bass });

        let mut rms_sq = 0.0_f64;
        for i in 0..24_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            if i > 4_000 {
                rms_sq += (l as f64) * (l as f64) + (r as f64) * (r as f64);
            }
        }
        let rms = (rms_sq / (20_000.0 * 2.0)).sqrt();
        assert!(rms > 0.02, "frozen loop must keep outputting audio while pattern is muted, rms={rms}");
    }

    #[test]
    fn phase2_engine_commands_and_telemetry_json_roundtrip() {
        let scene = PerformanceScene {
            bass_cutoff: 0.25,
            bass_resonance: -0.1,
            bass_env_mod: 0.2,
            bass_decay: 0.3,
            drum_decay: -0.2,
            drum_tune: 0.15,
            delay_send: 0.4,
            reverb_send: 0.35,
            overdrive_drive: 0.5,
            dj_filter: -0.3,
            iso_low: -0.5,
            iso_mid: 0.1,
            iso_high: 0.4,
        };
        let ctrl = ControlAllParams {
            decay: 0.1,
            tune: -0.2,
            filter: 0.3,
            drive: 0.4,
            send: 0.5,
            safe_kick: true,
        };
        let looper = TransitionLooperParams {
            frozen: true,
            bars: 2,
            mix: 0.75,
            filter: -0.4,
        };

        let cmds = vec![
            EngineCommand::SetSceneA { scene },
            EngineCommand::SetSceneB { scene },
            EngineCommand::SetCrossfader { position: 0.42 },
            EngineCommand::SetControlAll { params: ctrl },
            EngineCommand::ArmDropSnapback {
                quantized_to_bar: true,
                release_fx: ReleaseFx::EchoOut,
            },
            EngineCommand::CancelDropSnapback,
            EngineCommand::SetTransitionLooper { params: looper },
            EngineCommand::ToggleTransitionFreeze { bars: 2 },
        ];

        for cmd in cmds {
            let json = serde_json::to_string(&cmd).expect("serialize cmd");
            let parsed: EngineCommand = serde_json::from_str(&json).expect("deserialize cmd");
            let json2 = serde_json::to_string(&parsed).expect("re-serialize cmd");
            assert_eq!(json, json2);
        }

        // Legacy TelemetrySnapshot JSON without Phase 2 fields must deserialize cleanly
        let legacy_snap = r#"{
            "playing": true,
            "current_step": 4,
            "bass_step": 2,
            "active_pattern": 0,
            "bpm": 124.0,
            "peak_left": 0.5,
            "peak_right": 0.4,
            "sidechain_gain": 0.8,
            "fill_active": false,
            "chain_pos": null,
            "mix_in_loaded": false,
            "mix_in_playing": false
        }"#;
        let parsed: TelemetrySnapshot =
            serde_json::from_str(legacy_snap).expect("legacy telemetry must deserialize");
        assert!(!parsed.looper_frozen);
        assert_eq!(parsed.looper_phase, 0.0);
        assert!(!parsed.snapback_armed);
        assert_eq!(parsed.crossfader, 0.0);
        assert!(!parsed.scale_lock_enabled);
        assert_eq!(parsed.scale_root, 0);
        assert_eq!(parsed.loop_slot_loaded, [false; NUM_LOOP_SLOTS]);
        assert_eq!(parsed.loop_slot_playing, [false; NUM_LOOP_SLOTS]);
        assert_eq!(parsed.loop_slot_queued, [false; NUM_LOOP_SLOTS]);
        assert_eq!(parsed.loop_slot_phase, [0.0; NUM_LOOP_SLOTS]);
    }

    #[test]
    fn scale_lock_quantizes_sequencer_and_live_bass_without_mutating_pattern() {
        let mut engine = SynthEngine::new(48_000.0);
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.shuffle = 0.0;
        // C#2 (37) is out of C Minor; should quantize to C2 (36)
        pat.bass_steps[0] = BassStep {
            active: true,
            note: 37,
            accent: false,
            slide: false,
            probability: 100,
            gate: 0.9,
            tie: false,
        };
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });

        let mut locked_engine = SynthEngine::new(48_000.0);
        locked_engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(engine.bank().patterns[0].clone()),
        });
        locked_engine.apply_command(EngineCommand::SetScaleLock {
            params: ScaleLockParams {
                enabled: true,
                root: 0,
                scale: MusicalScale::Minor,
            },
        });
        assert!(locked_engine.telemetry().scale_lock_enabled);
        assert_eq!(locked_engine.telemetry().scale_root, 0);

        let mut ref_c2_engine = SynthEngine::new(48_000.0);
        let mut pat_c2 = engine.bank().patterns[0].clone();
        pat_c2.bass_steps[0].note = 36;
        ref_c2_engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat_c2),
        });

        // Scale Lock survives pattern switches, fills, and reloads
        locked_engine.apply_command(EngineCommand::SelectPattern { index: 1 });
        locked_engine.apply_command(EngineCommand::TriggerFill);
        locked_engine.apply_command(EngineCommand::ReloadPattern {
            scope: PatternScope::All,
        });
        locked_engine.apply_command(EngineCommand::SelectPattern { index: 0 });
        assert_eq!(locked_engine.scale_lock().enabled, true);
        assert_eq!(locked_engine.scale_lock().scale, MusicalScale::Minor);

        // Sequenced note output must match C2 (36), NOT C#2 (37)
        locked_engine.apply_command(EngineCommand::SetPlaying { playing: true });
        ref_c2_engine.apply_command(EngineCommand::SetPlaying { playing: true });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let mut diff_locked_vs_c2 = 0.0_f64;
        let mut diff_locked_vs_raw = 0.0_f64;
        for _ in 0..2_000 {
            let (ll, lr) = locked_engine.process_frame();
            let (cl, cr) = ref_c2_engine.process_frame();
            let (rl, rr) = engine.process_frame();
            diff_locked_vs_c2 += ((ll - cl).abs() + (lr - cr).abs()) as f64;
            diff_locked_vs_raw += ((ll - rl).abs() + (lr - rr).abs()) as f64;
        }
        assert!(
            diff_locked_vs_c2 < 1e-6,
            "scale-locked C#2 must match C2 identically, diff={diff_locked_vs_c2}"
        );
        assert!(
            diff_locked_vs_raw > 0.1,
            "scale-locked C#2 must differ from unquantized C#2, diff={diff_locked_vs_raw}"
        );
        // Stored pattern must remain untouched!
        assert_eq!(locked_engine.bank().patterns[0].bass_steps[0].note, 37);

        // Live TriggerBassNote also quantizes without mutating pattern
        let mut live_locked = SynthEngine::new(48_000.0);
        live_locked.apply_command(EngineCommand::SetScaleLock {
            params: ScaleLockParams {
                enabled: true,
                root: 0,
                scale: MusicalScale::Minor,
            },
        });
        live_locked.apply_command(EngineCommand::TriggerBassNote {
            note: 42, // F#2 -> snaps down to F2 (41)
            accent: false,
            slide: false,
        });
        let mut live_ref = SynthEngine::new(48_000.0);
        live_ref.apply_command(EngineCommand::TriggerBassNote {
            note: 41,
            accent: false,
            slide: false,
        });
        for _ in 0..512 {
            let (a, b) = live_locked.process_frame();
            let (c, d) = live_ref.process_frame();
            assert!((a - c).abs() < 1e-6 && (b - d).abs() < 1e-6);
        }
    }

    #[test]
    fn phase3_neutral_engine_is_bit_identical_to_phase2() {
        let mut baseline = SynthEngine::new(48_000.0);
        let mut neutral = SynthEngine::new(48_000.0);
        // Explicitly set disabled scale lock & leave all 4 loop slots empty
        neutral.apply_command(EngineCommand::SetScaleLock {
            params: ScaleLockParams::default(),
        });
        baseline.apply_command(EngineCommand::SetPlaying { playing: true });
        neutral.apply_command(EngineCommand::SetPlaying { playing: true });
        for _ in 0..4_800 {
            assert_eq!(baseline.process_frame(), neutral.process_frame());
        }
        let snap = neutral.telemetry();
        assert!(!snap.scale_lock_enabled);
        assert_eq!(snap.loop_slot_loaded, [false; NUM_LOOP_SLOTS]);
        assert_eq!(snap.loop_slot_playing, [false; NUM_LOOP_SLOTS]);
        assert_eq!(snap.loop_slot_queued, [false; NUM_LOOP_SLOTS]);
        assert_eq!(snap.loop_slot_phase, [0.0; NUM_LOOP_SLOTS]);
    }

    #[test]
    fn engine_loop_deck_quantizes_to_bar_wrap_and_ducks_with_kick_sidechain() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        engine.apply_command(EngineCommand::LoadLoopSlot {
            slot: 0,
            samples_l: vec![0.5; 200_000],
            samples_r: vec![0.5; 200_000],
            params: LoopSlotParams {
                level: 1.0,
                pan: 0.0,
                one_shot: false,
                sidechain: 0.9,
                muted: false,
                quantized_launch: true,
                ..LoopSlotParams::default()
            },
        });
        assert!(engine.telemetry().loop_slot_loaded[0]);

        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        engine.apply_command(EngineCommand::TriggerLoopSlot { slot: 0 });
        assert!(engine.telemetry().loop_slot_queued[0]);
        assert!(!engine.telemetry().loop_slot_playing[0]);

        // Advance to just before Bar 1 (96,000 samples at 120 BPM / 48 kHz)
        for _ in 0..95_999 {
            engine.process_frame();
        }
        assert!(engine.telemetry().loop_slot_queued[0]);
        assert!(!engine.telemetry().loop_slot_playing[0]);

        // Exact Bar 1 sample fires quantized launch
        engine.process_frame();
        assert!(!engine.telemetry().loop_slot_queued[0]);
        assert!(engine.telemetry().loop_slot_playing[0]);
        assert!(engine.telemetry().loop_slot_phase[0] > 0.0);

        // Verify kick sidechain actually ducks the loop deck when all drums/bass are muted
        // (note: BD env_for stays active pre-level when level=0, muted=false)
        let mut pat = engine.active_pattern().clone();
        for v in &mut pat.kit.voices {
            v.level = 0.0;
        }
        pat.bass.muted = true;
        pat.fx.delay_level = 0.0;
        pat.fx.reverb_level = 0.0;
        pat.fx.overdrive_drive = 0.0;
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });
        let mut min_amp = 1.0_f32;
        let mut max_amp = 0.0_f32;
        for _ in 0..24_000 {
            let (l, _) = engine.process_frame();
            min_amp = min_amp.min(l.abs());
            max_amp = max_amp.max(l.abs());
        }
        assert!(
            max_amp > 0.25 && min_amp < max_amp * 0.55,
            "kick sidechain should duck LoopDeck (min={min_amp}, max={max_amp})"
        );
    }

    #[test]
    fn toggle_transition_freeze_switches_bar_length_while_frozen_and_unfreezes_same_bar() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        for _ in 0..96_000 {
            engine.process_frame();
        }

        // Freeze at 1 bar
        engine.apply_command(EngineCommand::ToggleTransitionFreeze { bars: 1 });
        engine.process_frame();
        assert!(engine.looper_params().frozen);
        assert_eq!(engine.looper_params().bars, 1);
        assert!(engine.telemetry().looper_frozen);

        // Switch 1B -> 2B while staying frozen (Advisory A2 fix)
        engine.apply_command(EngineCommand::ToggleTransitionFreeze { bars: 2 });
        assert!(engine.looper_params().frozen, "must stay frozen when switching 1B->2B");
        assert_eq!(engine.looper_params().bars, 2);
        engine.process_frame();
        assert!(engine.telemetry().looper_frozen);

        // Clicking 2B again unfreezes
        engine.apply_command(EngineCommand::ToggleTransitionFreeze { bars: 2 });
        assert!(!engine.looper_params().frozen);
        engine.process_frame();
        assert!(!engine.telemetry().looper_frozen);
    }

    #[test]
    fn phase3_engine_commands_and_telemetry_json_roundtrip() {
        let cmds = vec![
            EngineCommand::SetScaleLock {
                params: ScaleLockParams {
                    enabled: true,
                    root: 7,
                    scale: MusicalScale::HarmonicMinor,
                },
            },
            EngineCommand::LoadLoopSlot {
                slot: 1,
                samples_l: vec![0.1, -0.2],
                samples_r: vec![0.2, -0.1],
                params: LoopSlotParams {
                    level: 0.9,
                    pan: -0.25,
                    one_shot: false,
                    sidechain: 0.6,
                    muted: false,
                    quantized_launch: true,
                    ..LoopSlotParams::default()
                },
            },
            EngineCommand::LoadBuiltinLoopSlot {
                slot: 2,
                preset: BuiltinLoopPreset::DubChord,
            },
            EngineCommand::SetLoopSlotParams {
                slot: 2,
                params: LoopSlotParams {
                    level: 0.7,
                    pan: 0.3,
                    one_shot: true,
                    sidechain: 0.4,
                    muted: true,
                    quantized_launch: false,
                    ..LoopSlotParams::default()
                },
            },
            EngineCommand::TriggerLoopSlot { slot: 2 },
            EngineCommand::StopLoopSlot {
                slot: 2,
                immediate: true,
            },
            EngineCommand::ClearLoopSlot { slot: 2 },
        ];

        for cmd in cmds {
            let json = serde_json::to_string(&cmd).expect("serialize phase3 cmd");
            let parsed: EngineCommand =
                serde_json::from_str(&json).expect("deserialize phase3 cmd");
            let json2 = serde_json::to_string(&parsed).expect("re-serialize phase3 cmd");
            assert_eq!(json, json2);
        }
    }

    #[test]
    fn phase5_engine_commands_and_legacy_loop_slot_params_serde_roundtrip() {
        let cmds = vec![
            EngineCommand::TriggerSlotPitchNote {
                slot: 0,
                semitones: 7.0,
            },
            EngineCommand::ReleaseSlotPitchNote { slot: 0 },
            EngineCommand::ArmSlotResample { slot: 2, bars: 1 },
            EngineCommand::CancelSlotResample,
        ];
        for cmd in cmds {
            let json = serde_json::to_string(&cmd).expect("serialize phase5 cmd");
            let parsed: EngineCommand =
                serde_json::from_str(&json).expect("deserialize phase5 cmd");
            assert_eq!(json, serde_json::to_string(&parsed).unwrap());
        }

        // Backward-compatible legacy LoopSlotParams JSON missing all 5 Phase 5 fields
        let legacy_params = r#"{
            "level": 0.72,
            "pan": -0.2,
            "one_shot": true,
            "sidechain": 0.4,
            "muted": false,
            "quantized_launch": false
        }"#;
        let parsed: LoopSlotParams =
            serde_json::from_str(legacy_params).expect("legacy LoopSlotParams must deserialize");
        assert!((parsed.level - 0.72).abs() < 1e-6);
        assert_eq!(parsed.pitch_semitones, 0.0);
        assert_eq!(parsed.pitch_mode, SamplePitchMode::Varispeed);
        assert_eq!(parsed.start_norm, 0.0);
        assert_eq!(parsed.end_norm, 1.0);
        assert!(!parsed.reverse);

        // Verify clamping bounds
        let clamped = LoopSlotParams {
            pitch_semitones: 99.0,
            start_norm: 0.99,
            end_norm: 0.5,
            ..LoopSlotParams::default()
        }
        .clamped();
        assert_eq!(clamped.pitch_semitones, 12.0);
        assert_eq!(clamped.start_norm, 0.95);
        assert!((clamped.end_norm - 0.97).abs() < 1e-5);

        // Backward-compatible TelemetrySnapshot missing Phase 5 resample fields
        let legacy_snap = r#"{
            "playing": false,
            "current_step": 0,
            "bass_step": 0,
            "active_pattern": 0,
            "bpm": 120.0,
            "peak_left": 0.0,
            "peak_right": 0.0,
            "sidechain_gain": 1.0,
            "fill_active": false,
            "chain_pos": null,
            "mix_in_loaded": false,
            "mix_in_playing": false
        }"#;
        let snap: TelemetrySnapshot =
            serde_json::from_str(legacy_snap).expect("legacy TelemetrySnapshot must deserialize");
        assert_eq!(snap.resample_slot, None);
        assert!(!snap.resample_recording);
        assert_eq!(snap.resample_progress, 0.0);
    }

    #[test]
    fn resampler_waits_for_bar_wrap_captures_one_bar_and_cancels_cleanly() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Cancel flow
        engine.apply_command(EngineCommand::ArmSlotResample { slot: 2, bars: 1 });
        assert_eq!(engine.telemetry().resample_slot, Some(2));
        assert!(!engine.telemetry().resample_recording);
        assert_eq!(engine.telemetry().resample_progress, 0.0);
        engine.apply_command(EngineCommand::CancelSlotResample);
        assert_eq!(engine.telemetry().resample_slot, None);
        assert!(!engine.telemetry().resample_recording);
        for _ in 0..96_010 {
            engine.process_frame();
        }
        assert!(!engine.telemetry().loop_slot_loaded[2]);

        // Quantized capture flow (1 bar = 96,000 samples @ 120 BPM / 48 kHz)
        engine.apply_command(EngineCommand::ArmSlotResample { slot: 1, bars: 1 });
        assert_eq!(engine.telemetry().resample_slot, Some(1));
        assert!(!engine.telemetry().resample_recording);

        // Advance to 1 sample before bar 2 wrap (we are at sample 10 of bar 2)
        for _ in 0..95_989 {
            engine.process_frame();
        }
        assert!(!engine.telemetry().resample_recording);
        assert!(!engine.telemetry().loop_slot_loaded[1]);

        // Exact bar wrap begins recording
        engine.process_frame();
        assert!(engine.telemetry().resample_recording);
        assert_eq!(engine.telemetry().resample_slot, Some(1));

        // Halfway progress
        for _ in 0..48_000 {
            engine.process_frame();
        }
        let mid_prog = engine.telemetry().resample_progress;
        assert!(
            (mid_prog - 0.5).abs() < 0.02,
            "expected resample_progress ~0.5, got {mid_prog}"
        );

        // Finish capture -> auto-loads into slot 1
        for _ in 0..48_000 {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().resample_slot, None);
        assert!(!engine.telemetry().resample_recording);
        assert_eq!(engine.telemetry().resample_progress, 0.0);
        assert!(engine.telemetry().loop_slot_loaded[1]);
        let peaks = engine.slot_waveform_peaks(1, 64);
        assert_eq!(peaks.len(), 64);
        assert!(peaks.iter().any(|&p| p > 0.1), "captured waveform must be non-silent");
    }

    #[test]
    fn resampler_starts_immediately_when_stopped() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::LoadMixIn {
            samples_l: vec![0.4; 10_000],
            samples_r: vec![0.4; 10_000],
            looping: true,
        });
        engine.apply_command(EngineCommand::ArmSlotResample { slot: 3, bars: 1 });
        assert_eq!(engine.telemetry().resample_slot, Some(3));
        assert!(engine.telemetry().resample_recording);
        for _ in 0..96_000 {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().resample_slot, None);
        assert!(!engine.telemetry().resample_recording);
        assert!(engine.telemetry().loop_slot_loaded[3]);
        assert!(engine.slot_waveform_peaks(3, 32).iter().any(|&p| p > 0.5));
    }

    #[test]
    fn phase5_neutral_engine_telemetry_is_idle_and_pitch_play_commands_work() {
        let mut engine = SynthEngine::new(48_000.0);
        let snap = engine.telemetry();
        assert_eq!(snap.resample_slot, None);
        assert!(!snap.resample_recording);
        assert_eq!(snap.resample_progress, 0.0);

        let sine: Vec<f32> = (0..24_000)
            .map(|i| (i as f32 * 440.0 * std::f32::consts::TAU / 48_000.0).sin() * 0.6)
            .collect();
        engine.apply_command(EngineCommand::LoadLoopSlot {
            slot: 0,
            samples_l: sine.clone(),
            samples_r: sine,
            params: LoopSlotParams {
                sidechain: 0.0,
                level: 0.9,
                ..LoopSlotParams::default()
            },
        });
        engine.apply_command(EngineCommand::TriggerSlotPitchNote {
            slot: 0,
            semitones: 5.0,
        });
        let mut peak = 0.0_f32;
        for _ in 0..2_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            peak = peak.max(l.abs()).max(r.abs());
        }
        assert!(peak > 0.1, "engine Pitch Play must emit audio, peak={peak}");
        engine.apply_command(EngineCommand::ReleaseSlotPitchNote { slot: 0 });
        for _ in 0..1_000 {
            engine.process_frame();
        }
        let (tail_l, tail_r) = engine.process_frame();
        assert!(
            tail_l.abs() < 1e-4 && tail_r.abs() < 1e-4,
            "Pitch Play tail must reach silence after release ({tail_l}, {tail_r})"
        );
    }

    #[test]
    fn phase5_end_norm_floor_pitch_play_and_resample_2b_invariants() {
        let low = LoopSlotParams {
            start_norm: 0.0,
            end_norm: 0.01,
            ..LoopSlotParams::default()
        }
        .clamped();
        assert!(
            (low.end_norm - 0.05).abs() < 1e-6,
            "end_norm floor must be 0.05, got {}",
            low.end_norm
        );

        let high = LoopSlotParams {
            start_norm: 0.99,
            end_norm: 0.01,
            pitch_semitones: -99.0,
            ..LoopSlotParams::default()
        }
        .clamped();
        assert_eq!(high.start_norm, 0.95);
        assert!((high.end_norm - 0.97).abs() < 1e-6);
        assert_eq!(high.pitch_semitones, -12.0);
    }

    #[test]
    fn loop_slot_fx_send_produces_delay_and_reverb_tail_and_neutral_is_bit_identical() {
        let sr = 48_000.0_f32;
        let pulse: Vec<f32> = (0..1_024)
            .map(|i| if i < 256 { 0.8 } else { 0.0 })
            .collect();

        let render = |fx_send: f32| -> Vec<(f32, f32)> {
            let mut engine = SynthEngine::new(sr);
            engine.apply_command(EngineCommand::LoadLoopSlot {
                slot: 0,
                samples_l: pulse.clone(),
                samples_r: pulse.clone(),
                params: LoopSlotParams {
                    level: 1.0,
                    one_shot: true,
                    sidechain: 0.0,
                    quantized_launch: false,
                    drive: 0.0,
                    filter: 0.0,
                    fx_send,
                    ..LoopSlotParams::default()
                },
            });
            engine.apply_command(EngineCommand::TriggerLoopSlot { slot: 0 });
            let mut fx = engine.active_pattern().fx;
            fx.delay_level = 0.65;
            fx.reverb_level = 0.65;
            fx.delay_sync = false;
            fx.delay_time_ms = 80.0;
            engine.apply_command(EngineCommand::SetFxParams { params: fx });
            (0..12_000).map(|_| engine.process_frame()).collect()
        };

        let dry_only = render(0.0);
        let with_send = render(0.9);
        // After the 1024-sample one-shot ends, dry_only should have zero tail while with_send carries Delay/Reverb tail.
        let tail_dry: f32 = dry_only[3_000..].iter().map(|(l, r)| l.abs() + r.abs()).sum();
        let tail_wet: f32 = with_send[3_000..].iter().map(|(l, r)| l.abs() + r.abs()).sum();
        assert!(
            tail_dry < 1e-4,
            "fx_send=0 must produce no Delay/Reverb tail (tail_dry={tail_dry})"
        );
        assert!(
            tail_wet > 10.0,
            "fx_send=0.9 must produce audible Delay/Reverb tail (tail_wet={tail_wet})"
        );
    }

    #[test]
    fn song_studio_neutral_mode_is_bit_identical_to_standard_engine() {
        let mut standard = SynthEngine::new(48_000.0);
        let mut with_song_idle = SynthEngine::new(48_000.0);
        with_song_idle.apply_command(EngineCommand::SetSongMode { enabled: false });

        standard.apply_command(EngineCommand::SetPlaying { playing: true });
        with_song_idle.apply_command(EngineCommand::SetPlaying { playing: true });

        for i in 0..12_000 {
            let a = standard.process_frame();
            let b = with_song_idle.process_frame();
            assert_eq!(a.0.to_bits(), b.0.to_bits(), "Left mismatch at frame {i}");
            assert_eq!(a.1.to_bits(), b.1.to_bits(), "Right mismatch at frame {i}");
        }
        assert!(!with_song_idle.telemetry().song_mode);
    }

    #[test]
    fn song_mode_switches_patterns_and_applies_per_clip_mutes_without_mutating_bank() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });

        let mut arr = SongArrangement::default();
        arr.total_bars = 4;
        arr.loop_enabled = false;
        // Bar 0: Pattern 0 with all drums muted and bass muted (silent T-8 bar)
        arr.pattern_clips.push(SongPatternClip {
            id: 1,
            start_bar: 0.0,
            length_bars: 1.0,
            pattern_index: 0,
            muted: false,
            drum_mute_mask: 0x3F,
            bass_muted: true,
            label: "Muted Intro".to_string(),
        });
        // Bar 1: Pattern 1 with full kit + bass
        arr.pattern_clips.push(SongPatternClip {
            id: 2,
            start_bar: 1.0,
            length_bars: 1.0,
            pattern_index: 1,
            muted: false,
            drum_mute_mask: 0,
            bass_muted: false,
            label: "Drop Pat 2".to_string(),
        });

        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });
        engine.apply_command(EngineCommand::SeekSongBar { bar: 0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Bar 0 at 120 BPM / 48 kHz = 96,000 samples
        let mut bar0_peak = 0.0_f32;
        for _ in 0..95_900 {
            let (l, r) = engine.process_frame();
            bar0_peak = bar0_peak.max(l.abs().max(r.abs()));
        }
        assert_eq!(engine.telemetry().active_pattern, 0);
        assert!(
            bar0_peak < 1e-4,
            "Fully muted pattern clip in bar 0 must stay silent (peak={bar0_peak})"
        );
        // Saved pattern 0 in bank must remain unmutated
        assert!(!engine.bank().patterns[0].bass.muted);

        // Advance into Bar 1 -> switches to Pattern 1 and produces audible signal
        let mut bar1_peak = 0.0_f32;
        for _ in 0..24_000 {
            let (l, r) = engine.process_frame();
            bar1_peak = bar1_peak.max(l.abs().max(r.abs()));
        }
        assert_eq!(engine.telemetry().active_pattern, 1);
        assert!(
            bar1_peak > 0.1,
            "Unmuted Pattern 1 in bar 1 must be clearly audible (peak={bar1_peak})"
        );
    }

    #[test]
    fn song_mode_mixes_multiple_audio_layers_with_mute_solo_and_filter() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        // Silence T-8 drums & bass so we measure pure multi-layer audio tracks
        let mut pat = engine.active_pattern().clone();
        for v in &mut pat.kit.voices {
            v.level = 0.0;
        }
        pat.bass.muted = true;
        pat.fx.delay_level = 0.0;
        pat.fx.reverb_level = 0.0;
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });

        // Layer 0: constant +0.35 on left, 0 on right
        // Layer 1: 0 on left, +0.40 on right (440 Hz sine for filter test)
        let n = 48_000;
        let l0 = vec![0.35_f32; n];
        let r0 = vec![0.0_f32; n];
        let l1 = vec![0.0_f32; n];
        let r1: Vec<f32> = (0..n)
            .map(|i| 0.40 * (2.0 * std::f32::consts::PI * 440.0 * i as f32 / 48_000.0).sin())
            .collect();
        engine.apply_command(EngineCommand::LoadSongBuffer {
            buffer_id: 10,
            samples_l: l0,
            samples_r: r0,
        });
        engine.apply_command(EngineCommand::LoadSongBuffer {
            buffer_id: 20,
            samples_l: l1,
            samples_r: r1,
        });

        let mut arr = SongArrangement::default();
        arr.total_bars = 4;
        arr.tracks[0].level = 1.0;
        arr.tracks[0].sidechain = 0.0;
        arr.tracks[1].level = 1.0;
        arr.tracks[1].sidechain = 0.0;
        arr.audio_clips.push(SongAudioClip {
            id: 100,
            track_index: 0,
            buffer_id: 10,
            start_bar: 0.0,
            length_bars: 2.0,
            gain: 1.0,
            muted: false,
            loop_buffer: true,
            label: "Layer A".to_string(),
            playback_rate: 1.0,
            stretch_mode: SamplePitchMode::Varispeed,
            source_bars: 2.0,
        });
        arr.audio_clips.push(SongAudioClip {
            id: 200,
            track_index: 1,
            buffer_id: 20,
            start_bar: 0.0,
            length_bars: 2.0,
            gain: 1.0,
            muted: false,
            loop_buffer: true,
            label: "Layer B".to_string(),
            playback_rate: 1.0,
            stretch_mode: SamplePitchMode::Varispeed,
            source_bars: 2.0,
        });
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr.clone()),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        let mut peak_l = 0.0_f32;
        let mut peak_r = 0.0_f32;
        for _ in 0..4_096 {
            let (l, r) = engine.process_frame();
            peak_l = peak_l.max(l.abs());
            peak_r = peak_r.max(r.abs());
        }
        assert!(peak_l > 0.2, "Track 0 must be audible on L (peak_l={peak_l})");
        assert!(peak_r > 0.2, "Track 1 must be audible on R (peak_r={peak_r})");

        // Solo track 1 -> track 0 (L) must drop to silence while track 1 (R) stays audible
        arr.tracks[1].solo = true;
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        for _ in 0..2_048 {
            engine.process_frame();
        }
        let mut solo_l = 0.0_f32;
        let mut solo_r = 0.0_f32;
        for _ in 0..2_048 {
            let (l, r) = engine.process_frame();
            solo_l = solo_l.max(l.abs());
            solo_r = solo_r.max(r.abs());
        }
        assert!(solo_l < 0.02, "Solo on Track 1 must silence Track 0 (solo_l={solo_l})");
        assert!(solo_r > 0.2, "Solo Track 1 must remain audible (solo_r={solo_r})");
    }

    #[test]
    fn song_internal_capture_records_clean_t8_stem_without_existing_song_layer_bleed() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });

        // Silence T-8 completely so if LiveT8NoSong bleeds from Track 0, capture will be non-zero
        let mut silent_pat = engine.active_pattern().clone();
        for v in &mut silent_pat.kit.voices {
            v.level = 0.0;
        }
        silent_pat.bass.muted = true;
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(silent_pat),
        });

        // Loud continuous tone on Track 0
        engine.apply_command(EngineCommand::LoadSongBuffer {
            buffer_id: 1,
            samples_l: vec![0.65; 96_000],
            samples_r: vec![0.65; 96_000],
        });
        let mut arr = SongArrangement::default();
        arr.total_bars = 4;
        arr.tracks[0].sidechain = 0.0;
        arr.audio_clips.push(SongAudioClip {
            id: 1,
            track_index: 0,
            buffer_id: 1,
            start_bar: 0.0,
            length_bars: 4.0,
            gain: 1.0,
            muted: false,
            loop_buffer: true,
            label: "Existing Layer".to_string(),
            playback_rate: 1.0,
            stretch_mode: SamplePitchMode::Varispeed,
            source_bars: 4.0,
        });
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });

        // Arm capture while stopped (starts immediately on first process_frame)
        engine.apply_command(EngineCommand::ArmSongCapture {
            track_index: 1,
            start_bar: 0.0,
            bars: 1,
            duration_bars: 0.0,
            source: SongCaptureSource::LiveT8NoSong,
            buffer_id: 42,
            clip_id: 420,
            label: "Clean T8 Layer".to_string(),
        });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Run 1 full bar (96,000 frames @ 120 BPM / 48 kHz)
        for _ in 0..96_000 {
            engine.process_frame();
        }

        let snap = engine.telemetry();
        assert!(!snap.song_capture_recording);
        assert_eq!(snap.song_last_captured_buffer_id, Some(42));
        assert_eq!(snap.song_last_captured_clip_id, Some(420));
        let buf = engine.song_buffer(42).expect("captured buffer 42 must exist");
        assert_eq!(buf.samples_l.len(), 96_000);
        let bleed_peak = buf
            .samples_l
            .iter()
            .chain(buf.samples_r.iter())
            .fold(0.0_f32, |m, &x| m.max(x.abs()));
        assert!(
            bleed_peak < 1e-4,
            "LiveT8NoSong must have zero bleed from Track 0 (bleed_peak={bleed_peak})"
        );
    }

    #[test]
    fn song_automation_ramps_and_drop_snapback_fire_sample_accurately() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });

        let mut arr = SongArrangement::default();
        arr.total_bars = 4;
        arr.loop_enabled = false;
        // Bar 0 beat 0: 1-bar linear ramp on master filter from 0.0 -> 0.8 and crossfader 0.0 -> 1.0
        arr.automation_events.push(SongAutomationEvent {
            id: 1,
            bar: 0,
            beat: 0,
            duration_bars: 0.0,
            label: "Build Filter Sweep".to_string(),
            action: SongAutomationAction::SetMasterFilter {
                value: 0.8,
                ramp_bars: 1,
            },
        });
        arr.automation_events.push(SongAutomationEvent {
            id: 2,
            bar: 0,
            beat: 0,
            duration_bars: 0.0,
            label: "Build Scene B".to_string(),
            action: SongAutomationAction::SetCrossfader {
                value: 1.0,
                ramp_bars: 1,
            },
        });
        // Bar 1 beat 0: Drop Snapback resets crossfader & master DJ filter cleanly!
        arr.automation_events.push(SongAutomationEvent {
            id: 3,
            bar: 1,
            beat: 0,
            duration_bars: 0.0,
            label: "DROP!".to_string(),
            action: SongAutomationAction::TriggerDropSnapback {
                release_fx: ReleaseFx::EchoOut,
            },
        });

        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });
        engine.apply_command(EngineCommand::SeekSongBar { bar: 0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Halfway through bar 0 (48,000 samples): filter ~0.40, crossfader ~0.50
        for _ in 0..48_000 {
            engine.process_frame();
        }
        assert!(
            (engine.master_dj_params().filter - 0.40).abs() < 0.05,
            "Mid-ramp master filter should be ~0.40, got {}",
            engine.master_dj_params().filter
        );
        assert!(
            (engine.crossfader() - 0.50).abs() < 0.05,
            "Mid-ramp crossfader should be ~0.50, got {}",
            engine.crossfader()
        );

        // Advance past Bar 1 beat 0 -> Drop Snapback resets crossfader to 0 and fires EchoOut
        for _ in 0..48_100 {
            engine.process_frame();
        }
        assert!(
            engine.crossfader() < 0.05,
            "Drop Snapback at bar 1 must reset crossfader to 0, got {}",
            engine.crossfader()
        );
        assert!(engine.telemetry().release_fx_active);
    }

    #[test]
    fn song_loop_region_wraps_and_seek_updates_playhead() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        let mut arr = SongArrangement::default();
        arr.total_bars = 8;
        arr.loop_enabled = true;
        arr.loop_start_bar = 2;
        arr.loop_end_bar = 4;
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });
        engine.apply_command(EngineCommand::SeekSongBar { bar: 2 });
        assert_eq!(engine.telemetry().song_bar, 2);

        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        // Run 2.25 bars (216,000 samples) -> should wrap from bar 4 back to bar 2.25
        for _ in 0..216_000 {
            engine.process_frame();
        }
        assert_eq!(engine.telemetry().song_bar, 2);
        assert_eq!(engine.telemetry().song_beat, 1);
    }

    #[test]
    fn song_t8_mute_and_layer_solo_silence_live_t8_and_seek_position_works() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });

        // Load a steady layer on Track 0
        engine.apply_command(EngineCommand::LoadSongBuffer {
            buffer_id: 7,
            samples_l: vec![0.30; 96_000],
            samples_r: vec![0.30; 96_000],
        });

        let mut arr = SongArrangement::default();
        arr.total_bars = 4;
        arr.t8_muted = true; // No pattern clips placed; mute T-8 explicitly
        arr.tracks[0].level = 1.0;
        arr.tracks[0].sidechain = 0.0;
        arr.audio_clips.push(SongAudioClip {
            id: 70,
            track_index: 0,
            buffer_id: 7,
            start_bar: 0.0,
            length_bars: 4.0,
            gain: 1.0,
            muted: false,
            loop_buffer: true,
            label: "Solo Layer".to_string(),
            playback_rate: 1.0,
            stretch_mode: SamplePitchMode::Varispeed,
            source_bars: 4.0,
        });

        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr.clone()),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });
        engine.apply_command(EngineCommand::SeekSongPosition { bar_pos: 1.5 });
        assert_eq!(engine.telemetry().song_bar, 1);
        assert_eq!(engine.telemetry().song_beat, 2);

        // Now mute Layer 0 as well -> with t8_muted=true, output must be completely silent
        arr.tracks[0].muted = true;
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr.clone()),
        });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let mut silent_peak = 0.0_f32;
        for _ in 0..8_192 {
            let (l, r) = engine.process_frame();
            silent_peak = silent_peak.max(l.abs().max(r.abs()));
        }
        assert!(
            silent_peak < 1e-4,
            "t8_muted + muted layer must stay silent even with empty pattern_clips (peak={silent_peak})"
        );

        // Unmute T-8, unmute Layer 0 and SOLO Layer 0 -> T-8 must stay silenced while Layer 0 plays
        arr.t8_muted = false;
        arr.tracks[0].muted = false;
        arr.tracks[0].solo = true;
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        let mut layer_peak = 0.0_f32;
        for _ in 0..4_096 {
            let (l, r) = engine.process_frame();
            layer_peak = layer_peak.max(l.abs().max(r.abs()));
        }
        assert!(
            layer_peak > 0.2,
            "Soloed audio layer must play cleanly (peak={layer_peak})"
        );
    }

    #[test]
    fn song_finish_capture_early_saves_short_sub_bar_clip_with_click_free_tail() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });

        let mut arr = SongArrangement::default();
        arr.total_bars = 8;
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });

        // Arm FREE mode capture (bars = 0, duration_bars = 0.0) while stopped -> starts immediately on Play
        engine.apply_command(EngineCommand::ArmSongCapture {
            track_index: 2,
            start_bar: 0.5,
            bars: 0,
            duration_bars: 0.0,
            source: SongCaptureSource::LiveT8NoSong,
            buffer_id: 77,
            clip_id: 770,
            label: "Short Hit".to_string(),
        });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // Capture ~0.25 bar (24,000 samples @ 120 BPM / 48 kHz)
        for _ in 0..24_000 {
            engine.process_frame();
        }
        assert!(engine.telemetry().song_capture_recording);

        // Finish early -> must immediately finalize exact captured buffer & clip!
        engine.apply_command(EngineCommand::FinishSongCaptureEarly);

        let snap = engine.telemetry();
        assert!(!snap.song_capture_recording);
        assert_eq!(snap.song_last_captured_buffer_id, Some(77));
        assert_eq!(snap.song_last_captured_clip_id, Some(770));

        let buf = engine.song_buffer(77).expect("early captured buffer 77 must exist");
        assert_eq!(buf.samples_l.len(), 24_000);
        assert_eq!(buf.samples_r.len(), 24_000);
        let peak = buf
            .samples_l
            .iter()
            .chain(buf.samples_r.iter())
            .fold(0.0_f32, |m, &x| m.max(x.abs()));
        assert!(peak > 0.1, "Captured sub-bar audio must be non-silent (peak={peak})");
        // Last sample must be faded to 0.0 for click-free tail
        assert!(
            buf.samples_l[23_999].abs() < 1e-6 && buf.samples_r[23_999].abs() < 1e-6,
            "Last sample must be faded to 0.0 (l={}, r={})",
            buf.samples_l[23_999],
            buf.samples_r[23_999]
        );

        let clip = engine
            .song_studio()
            .arrangement()
            .audio_clips
            .iter()
            .find(|c| c.id == 770)
            .expect("clip 770 must be inserted into arrangement");
        assert!((clip.start_bar - 0.5).abs() < 1e-4);
        assert!(
            (clip.length_bars - 0.25).abs() < 1e-3,
            "Expected length_bars ~0.25, got {}",
            clip.length_bars
        );
        assert!(
            (clip.source_bars - 0.25).abs() < 1e-3,
            "Expected source_bars ~0.25, got {}",
            clip.source_bars
        );
    }

    #[test]
    fn song_audio_clip_varispeed_and_warp_time_stretch_render_clean_audio() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        // Silence live T-8 so we measure pure audio clip playback
        let mut pat = engine.active_pattern().clone();
        for v in &mut pat.kit.voices {
            v.level = 0.0;
        }
        pat.bass.muted = true;
        pat.fx.delay_level = 0.0;
        pat.fx.reverb_level = 0.0;
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });

        // 1-bar 440 Hz stereo sine buffer (96,000 samples @ 120 BPM / 48 kHz)
        let n = 96_000;
        let sine: Vec<f32> = (0..n)
            .map(|i| 0.45 * (2.0 * std::f32::consts::PI * 440.0 * i as f32 / 48_000.0).sin())
            .collect();
        engine.apply_command(EngineCommand::LoadSongBuffer {
            buffer_id: 50,
            samples_l: sine.clone(),
            samples_r: sine,
        });

        // 1) Varispeed 2.0x non-looping: should sound during first 0.5 bar (48,000 samples) and go silent after
        let mut arr = SongArrangement::default();
        arr.total_bars = 4;
        arr.tracks[0].level = 1.0;
        arr.tracks[0].sidechain = 0.0;
        arr.audio_clips.push(SongAudioClip {
            id: 500,
            track_index: 0,
            buffer_id: 50,
            start_bar: 0.0,
            length_bars: 1.0,
            gain: 1.0,
            muted: false,
            loop_buffer: false,
            label: "Varispeed 2x".to_string(),
            playback_rate: 2.0,
            stretch_mode: SamplePitchMode::Varispeed,
            source_bars: 1.0,
        });
        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr.clone()),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });
        engine.apply_command(EngineCommand::SeekSongPosition { bar_pos: 0.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        let mut first_half_peak = 0.0_f32;
        for _ in 0..40_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            first_half_peak = first_half_peak.max(l.abs().max(r.abs()));
        }
        assert!(
            first_half_peak > 0.2,
            "Varispeed 2x must be audible in first half (peak={first_half_peak})"
        );

        // Advance past 0.5 bar (50,000 samples) -> 2x non-looping 1-bar buffer has finished!
        for _ in 0..12_000 {
            engine.process_frame();
        }
        let mut second_half_peak = 0.0_f32;
        for _ in 0..8_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            second_half_peak = second_half_peak.max(l.abs().max(r.abs()));
        }
        assert!(
            second_half_peak < 1e-3,
            "Varispeed 2x non-looping 1-bar clip must finish after 0.5 bar (peak={second_half_peak})"
        );

        // 2) Varispeed 0.5x + TimeStretch 2.0x and 0.5x: verify finite, non-silent, click-free across grain boundaries
        for (mode, rate) in [
            (SamplePitchMode::Varispeed, 0.5_f32),
            (SamplePitchMode::TimeStretch, 2.0_f32),
            (SamplePitchMode::TimeStretch, 0.5_f32),
        ] {
            arr.audio_clips[0].stretch_mode = mode;
            arr.audio_clips[0].playback_rate = rate;
            arr.audio_clips[0].loop_buffer = true;
            engine.apply_command(EngineCommand::SetSongArrangement {
                arrangement: Box::new(arr.clone()),
            });
            engine.apply_command(EngineCommand::SeekSongPosition { bar_pos: 0.0 });

            let mut peak = 0.0_f32;
            let mut max_step_delta = 0.0_f32;
            let mut prev_l = 0.0_f32;
            // Run 12,000 samples (~250ms, spanning ~6 OLA grain boundaries)
            for i in 0..12_000 {
                let (l, r) = engine.process_frame();
                assert!(l.is_finite() && r.is_finite(), "NaN/inf for {mode:?} rate={rate}");
                peak = peak.max(l.abs().max(r.abs()));
                if i > 64 {
                    max_step_delta = max_step_delta.max((l - prev_l).abs());
                }
                prev_l = l;
            }
            assert!(
                peak > 0.15,
                "{mode:?} rate={rate} must produce audible pitched energy (peak={peak})"
            );
            assert!(
                max_step_delta < 0.35,
                "{mode:?} rate={rate} must stay click-free across grain boundaries (max_delta={max_step_delta})"
            );
        }
    }

    #[test]
    fn song_bounded_fx_regions_apply_only_inside_span_and_auto_restore_on_exit() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });

        let mut arr = SongArrangement::default();
        arr.total_bars = 4;
        arr.loop_enabled = false;
        // Bar 0.0..1.0: MasterFilter ramp 0.0 -> 0.8
        arr.automation_events.push(SongAutomationEvent {
            id: 1,
            bar: 0,
            beat: 0,
            duration_bars: 1.0,
            label: "Filter Sweep".to_string(),
            action: SongAutomationAction::SetMasterFilter {
                value: 0.8,
                ramp_bars: 1,
            },
        });
        // Bar 1.0..2.0: Kill Bass
        arr.automation_events.push(SongAutomationEvent {
            id: 2,
            bar: 1,
            beat: 0,
            duration_bars: 1.0,
            label: "Kill Bass".to_string(),
            action: SongAutomationAction::SetIsolator {
                low: 1.0,
                mid: 1.0,
                high: 1.0,
                low_kill: true,
                mid_kill: false,
                high_kill: false,
            },
        });
        // Bar 2.0..2.5: Tape Stop Punch-In FX
        arr.automation_events.push(SongAutomationEvent {
            id: 3,
            bar: 2,
            beat: 0,
            duration_bars: 0.5,
            label: "Tape Stop".to_string(),
            action: SongAutomationAction::SetPunchInFx {
                fx: PunchInFx::TapeStop,
            },
        });

        engine.apply_command(EngineCommand::SetSongArrangement {
            arrangement: Box::new(arr),
        });
        engine.apply_command(EngineCommand::SetSongMode { enabled: true });
        engine.apply_command(EngineCommand::SeekSongPosition { bar_pos: 0.0 });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });

        // 1 bar @ 120 BPM / 48 kHz = 96,000 samples
        // Advance to bar 0.5 (48,000 samples): filter ~0.40, kill_low == false
        for _ in 0..48_000 {
            engine.process_frame();
        }
        assert!(
            (engine.master_dj_params().filter - 0.40).abs() < 0.05,
            "At bar 0.5, bounded filter ramp should be ~0.40, got {}",
            engine.master_dj_params().filter
        );
        assert!(!engine.master_dj_params().kill_low);
        assert_eq!(engine.master_dj_params().punch_in, PunchInFx::Off);

        // Advance to bar 1.5 (+96,000 samples): kill_low == true, filter restored to 0.0
        for _ in 0..96_000 {
            engine.process_frame();
        }
        assert!(engine.master_dj_params().kill_low, "At bar 1.5, Kill Bass must be active");
        assert!(
            engine.master_dj_params().filter.abs() < 1e-4,
            "At bar 1.5, filter must be auto-restored to 0.0, got {}",
            engine.master_dj_params().filter
        );
        assert_eq!(engine.master_dj_params().punch_in, PunchInFx::Off);

        // Advance to bar 2.25 (+72,000 samples): kill_low restored to false, punch_in == TapeStop
        for _ in 0..72_000 {
            engine.process_frame();
        }
        assert!(!engine.master_dj_params().kill_low, "At bar 2.25, Kill Bass must auto-restore");
        assert_eq!(
            engine.master_dj_params().punch_in,
            PunchInFx::TapeStop,
            "At bar 2.25, TapeStop must be active"
        );

        // Advance to bar 2.75 (+48,000 samples): punch_in restored to Off
        for _ in 0..48_000 {
            engine.process_frame();
        }
        assert_eq!(
            engine.master_dj_params().punch_in,
            PunchInFx::Off,
            "At bar 2.75, PunchInFx must auto-restore to Off"
        );

        // Verify seek auto-restore: seek into Kill Bass (bar 1.5), process 1 frame, then seek outside (bar 3.0)
        engine.apply_command(EngineCommand::SeekSongPosition { bar_pos: 1.5 });
        engine.process_frame();
        assert!(engine.master_dj_params().kill_low);
        engine.apply_command(EngineCommand::SeekSongPosition { bar_pos: 3.0 });
        engine.process_frame();
        assert!(
            !engine.master_dj_params().kill_low,
            "Seeking outside Kill Bass region must auto-restore kill_low to false"
        );
    }

    #[test]
    fn t8_plus_bd_plocks_drift_morph_and_legacy_serde_work() {
        let mut engine = SynthEngine::new(48_000.0);
        engine.apply_command(EngineCommand::SetDrumVoiceDrift {
            track: DrumTrack::Bd,
            drift: 0.65,
        });
        engine.apply_command(EngineCommand::SetKitMorph { morph: 0.5 });
        assert!((engine.active_pattern().kit.voices[0].drift - 0.65).abs() < 1e-5);
        assert!((engine.active_pattern().kit.kit_morph - 0.5).abs() < 1e-5);

        // Step 0 locked to Melodic808 note 48 + high drive
        engine.apply_command(EngineCommand::SetDrumStep {
            track: DrumTrack::Bd,
            step: 0,
            value: DrumStep {
                active: true,
                lock_model: Some(DrumVoiceModel::Melodic808),
                lock_note: Some(48),
                lock_drive: Some(0.8),
                ..DrumStep::default()
            },
        });
        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let mut max_abs = 0.0_f32;
        for _ in 0..4_800 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            max_abs = max_abs.max(l.abs()).max(r.abs());
        }
        assert!(max_abs > 0.05, "Locked BD step must emit strong finite audio");

        // Legacy JSON without drift, kit_morph, or DrumStep lock_* fields must deserialize cleanly
        let legacy_step = r#"{"active":true,"velocity":0.9,"accent":false,"probability":100,"sub_step":"off"}"#;
        let parsed: DrumStep = serde_json::from_str(legacy_step).expect("legacy DrumStep JSON");
        assert!(parsed.active && parsed.locks().is_empty());
    }

    #[test]
    fn t8_plus_fx_sequencer_triggers_clears_and_respects_manual_override_and_legacy_serde() {
        let sr = 48_000.0;
        let mut engine = SynthEngine::new(sr);
        engine.apply_command(EngineCommand::SetBpm { bpm: 120.0 });
        engine.apply_command(EngineCommand::SetShuffle { shuffle: 0.0 });
        engine.apply_command(EngineCommand::SetFxSeqEnabled { enabled: true });
        engine.apply_command(EngineCommand::SetFxSeqStep {
            step: 0,
            value: FxSeqStep {
                punch_in: PunchInFx::Crush,
                x: 0.8,
                y: 0.9,
            },
        });
        engine.apply_command(EngineCommand::SetFxSeqStep {
            step: 1,
            value: FxSeqStep::default(), // Off
        });
        engine.apply_command(EngineCommand::SetPunchInXy { x: 0.25, y: 0.75 });
        engine.apply_command(EngineCommand::SetPunchInHold { hold: true });
        assert!((engine.master_dj_params().punch_in_x - 0.25).abs() < 1e-5);
        assert!((engine.master_dj_params().punch_in_y - 0.75).abs() < 1e-5);
        assert!(engine.master_dj_params().punch_in_hold);

        engine.apply_command(EngineCommand::SetPlaying { playing: true });
        // Step 0 (6000 samples at 120 BPM, 48kHz): FX sequencer activates Crush
        for _ in 0..100 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
        }
        assert!(
            engine.telemetry().punch_in_active,
            "Step 0 FX sequencer Crush must activate punch_in_active"
        );

        // Advance into step 1 (after 6000 samples): FX sequencer returns to Off
        for _ in 0..6_000 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
        }
        assert!(
            !engine.telemetry().punch_in_active,
            "Step 1 FX sequencer Off must cleanly clear punch_in_active"
        );

        // Manual live Punch-In FX overrides FX sequencer even on an Off step
        engine.apply_command(EngineCommand::SetPunchInFx {
            fx: PunchInFx::Gater,
        });
        engine.process_frame();
        assert!(
            engine.telemetry().punch_in_active,
            "Manual live Punch-In FX must win over FX sequencer Off step"
        );
        engine.apply_command(EngineCommand::SetPunchInFx { fx: PunchInFx::Off });
        engine.process_frame();
        assert!(!engine.telemetry().punch_in_active);

        // ClearFxSeq resets all steps
        engine.apply_command(EngineCommand::ClearFxSeq);
        assert!(engine
            .active_pattern()
            .fx_steps
            .iter()
            .all(|s| s.punch_in == PunchInFx::Off));

        // Legacy MasterDjParams JSON without punch_in_x / punch_in_y / punch_in_hold
        let legacy_dj = r#"{"iso_low":1.0,"iso_mid":1.0,"iso_high":1.0,"kill_low":false,"kill_mid":false,"kill_high":false,"filter":0.0,"filter_resonance":0.25,"punch_in":"off","release_fx":"off"}"#;
        let parsed_dj: MasterDjParams =
            serde_json::from_str(legacy_dj).expect("legacy MasterDjParams JSON");
        assert!((parsed_dj.punch_in_x - 0.5).abs() < 1e-5);
        assert!((parsed_dj.punch_in_y - 0.5).abs() < 1e-5);
        assert!(!parsed_dj.punch_in_hold);
        assert!(parsed_dj.is_neutral());

        // Legacy Pattern JSON without fx_seq_enabled / fx_steps
        let mut pat_val = serde_json::to_value(Pattern::default()).expect("serialize Pattern");
        let obj = pat_val.as_object_mut().expect("Pattern JSON object");
        obj.remove("fx_seq_enabled");
        obj.remove("fx_steps");
        let parsed_pat: Pattern =
            serde_json::from_value(pat_val).expect("legacy Pattern JSON without fx_seq fields");
        assert!(!parsed_pat.fx_seq_enabled);
        assert!(parsed_pat
            .fx_steps
            .iter()
            .all(|s| s.punch_in == PunchInFx::Off && (s.x - 0.5).abs() < 1e-5));
    }

    #[test]
    fn t8_plus_modern_synths_sequencer_preview_clear_and_legacy_serde() {
        let sr = 48_000.0;
        let mut engine = SynthEngine::new(sr);
        // Load an empty silent pattern so only modern synths sound
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.shuffle = 0.0;
        engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(pat),
        });
        engine.apply_command(EngineCommand::SelectPattern { index: 0 });

        // 1. Preview commands when unmuted emit audible finite stereo audio
        engine.apply_command(EngineCommand::SetChordSynthParams {
            params: ChordSynthParams {
                chord_type: ChordType::House9th,
                muted: false,
                ..ChordSynthParams::default()
            },
        });
        engine.apply_command(EngineCommand::TriggerChordPreview {
            note: 60,
            velocity: 0.9,
        });
        let mut chord_peak = 0.0_f32;
        for _ in 0..2_400 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            chord_peak = chord_peak.max(l.abs()).max(r.abs());
        }
        assert!(chord_peak > 0.03, "TriggerChordPreview must emit audible audio (peak={chord_peak})");

        // Mute chord, test Lead preview
        engine.apply_command(EngineCommand::SetChordSynthParams {
            params: ChordSynthParams {
                muted: true,
                ..ChordSynthParams::default()
            },
        });
        engine.apply_command(EngineCommand::SetLeadSynthParams {
            params: LeadSynthParams {
                engine: LeadEngine::Supersaw,
                muted: false,
                ..LeadSynthParams::default()
            },
        });
        engine.apply_command(EngineCommand::TriggerLeadPreview {
            note: 67,
            velocity: 0.9,
        });
        let mut lead_peak = 0.0_f32;
        for _ in 0..2_400 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            lead_peak = lead_peak.max(l.abs()).max(r.abs());
        }
        assert!(lead_peak > 0.03, "TriggerLeadPreview must emit audible audio (peak={lead_peak})");

        // 2. Sequencer triggers ChordStep and LeadStep on step 0
        let mut seq_engine = SynthEngine::new(sr);
        let mut seq_pat = Pattern::default();
        seq_pat.bpm = 120.0;
        seq_pat.chord_synth.muted = false;
        seq_pat.lead_synth.muted = false;
        seq_engine.apply_command(EngineCommand::LoadPattern {
            index: 0,
            pattern: Box::new(seq_pat),
        });
        seq_engine.apply_command(EngineCommand::SelectPattern { index: 0 });
        seq_engine.apply_command(EngineCommand::SetChordStep {
            step: 0,
            value: SynthNoteStep {
                active: true,
                note: 60,
                velocity: 0.9,
                accent: true,
            },
        });
        seq_engine.apply_command(EngineCommand::SetLeadStep {
            step: 0,
            value: SynthNoteStep {
                active: true,
                note: 72,
                velocity: 0.85,
                accent: false,
            },
        });
        seq_engine.apply_command(EngineCommand::SetPlaying { playing: true });
        let mut seq_peak = 0.0_f32;
        for _ in 0..3_000 {
            let (l, r) = seq_engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
            seq_peak = seq_peak.max(l.abs()).max(r.abs());
        }
        assert!(seq_peak > 0.05, "Sequenced ChordStep/LeadStep must emit audible audio (peak={seq_peak})");

        // 3. ClearModernSynths clears both step lanes
        seq_engine.apply_command(EngineCommand::ClearModernSynths);
        assert!(seq_engine.active_pattern().chord_steps.iter().all(|s| !s.active));
        assert!(seq_engine.active_pattern().lead_steps.iter().all(|s| !s.active));

        // 4. Legacy Pattern JSON without chord_synth / lead_synth / chord_steps / lead_steps
        let mut pat_val = serde_json::to_value(Pattern::default()).expect("serialize Pattern");
        let obj = pat_val.as_object_mut().expect("Pattern JSON object");
        obj.remove("chord_synth");
        obj.remove("lead_synth");
        obj.remove("chord_steps");
        obj.remove("lead_steps");
        let parsed: Pattern = serde_json::from_value(pat_val)
            .expect("legacy Pattern JSON without modern synth fields");
        assert!(parsed.chord_synth.muted);
        assert!(parsed.lead_synth.muted);
        assert_eq!(parsed.chord_synth.chord_type, ChordType::DubTechno);
        assert_eq!(parsed.lead_synth.engine, LeadEngine::FmPluck);
        assert!(parsed.chord_steps.iter().all(|s| !s.active && s.note == 60));
        assert!(parsed.lead_steps.iter().all(|s| !s.active && s.note == 60));
    }

    #[test]
    fn live_jam_ui_json_payloads_deserialize_cleanly() {
        let mut engine = SynthEngine::new(48_000.0);

        // 1. Every DrumVoiceModel string sent by LiveJamPanel (set_drum_voice + lock_model)
        let bd_models = [
            ("tr909", DrumVoiceModel::Tr909),
            ("tr808", DrumVoiceModel::Tr808),
            ("tr606", DrumVoiceModel::Tr606),
            ("fm_punch", DrumVoiceModel::FmPunch),
            ("hard_rumble", DrumVoiceModel::HardRumble),
            ("melodic808", DrumVoiceModel::Melodic808),
            ("zap_sub", DrumVoiceModel::ZapSub),
        ];
        for (model_str, expected_model) in bd_models {
            let payload = format!(
                r#"{{
                    "type": "set_drum_voice",
                    "track": "BD",
                    "params": {{
                        "level": 0.9,
                        "tune": 0.45,
                        "decay": 0.6,
                        "tone": 0.52,
                        "pan": 0.0,
                        "delay_send": 0.0,
                        "reverb_send": 0.05,
                        "muted": false,
                        "model": "{model_str}",
                        "gain": 1.0,
                        "attack": 0.65,
                        "snappy": 0.5,
                        "color": 0.5,
                        "tom_mode": "tom1",
                        "hc_mode": "hand_clap",
                        "overdrive_send": 0.35,
                        "overdrive_on": true,
                        "drift": 0.25
                    }}
                }}"#
            );
            let cmd: EngineCommand = serde_json::from_str(&payload)
                .unwrap_or_else(|e| panic!("set_drum_voice failed for model {model_str}: {e}"));
            engine.apply_command(cmd);
            assert_eq!(engine.active_pattern().kit.voices[0].model, expected_model);
        }

        // 2. DrumStep P-Locks: explicit nulls, omitted optional fields, and populated locks
        let step_null_locks = r#"{
            "type": "set_drum_step",
            "track": "BD",
            "step": 0,
            "value": {
                "active": true,
                "velocity": 0.88,
                "accent": true,
                "probability": 100,
                "sub_step": "off",
                "sub_step_probability": 100,
                "lock_tune": null,
                "lock_decay": null,
                "lock_attack": null,
                "lock_drive": null,
                "lock_model": null,
                "lock_note": null
            }
        }"#;
        let cmd: EngineCommand =
            serde_json::from_str(step_null_locks).expect("set_drum_step with explicit null locks");
        engine.apply_command(cmd);
        assert!(engine.active_pattern().drum_steps[0][0].locks().is_empty());

        let step_omitted_locks = r#"{
            "type": "set_drum_step",
            "track": "BD",
            "step": 4,
            "value": {
                "active": true,
                "velocity": 0.85,
                "accent": false,
                "probability": 100,
                "sub_step": "off"
            }
        }"#;
        let cmd: EngineCommand =
            serde_json::from_str(step_omitted_locks).expect("set_drum_step with omitted locks");
        engine.apply_command(cmd);
        assert!(engine.active_pattern().drum_steps[0][4].locks().is_empty());

        let step_full_locks = r#"{
            "type": "set_drum_step",
            "track": "BD",
            "step": 15,
            "value": {
                "active": true,
                "velocity": 0.9,
                "accent": false,
                "probability": 100,
                "sub_step": "off",
                "sub_step_probability": 100,
                "lock_tune": 0.72,
                "lock_decay": 0.4,
                "lock_attack": 0.85,
                "lock_drive": 0.8,
                "lock_model": "zap_sub",
                "lock_note": 36
            }
        }"#;
        let cmd: EngineCommand =
            serde_json::from_str(step_full_locks).expect("set_drum_step with full locks");
        engine.apply_command(cmd);
        let locked = engine.active_pattern().drum_steps[0][15];
        assert_eq!(locked.lock_model, Some(DrumVoiceModel::ZapSub));
        assert_eq!(locked.lock_note, Some(36));
        assert!((locked.lock_tune.unwrap() - 0.72).abs() < 1e-5);

        // 3. BD Drift, Kit Morph, TriggerDrum, SetPlaying
        for payload in [
            r#"{"type":"set_drum_voice_drift","track":"BD","drift":0.45}"#,
            r#"{"type":"set_kit_morph","morph":0.48}"#,
            r#"{"type":"trigger_drum","track":"BD","velocity":0.95,"accent":false}"#,
            r#"{"type":"set_playing","playing":true}"#,
        ] {
            let cmd: EngineCommand = serde_json::from_str(payload)
                .unwrap_or_else(|e| panic!("failed payload {payload}: {e}"));
            engine.apply_command(cmd);
        }
        assert!((engine.active_pattern().kit.voices[0].drift - 0.45).abs() < 1e-5);
        assert!((engine.active_pattern().kit.kit_morph - 0.48).abs() < 1e-5);

        // 4. All PunchInFx strings used by LiveJamPanel + XY + Hold + FX Sequencer
        let punch_fxs = [
            ("beat_repeat_sixteenth", PunchInFx::BeatRepeatSixteenth),
            ("tape_stop", PunchInFx::TapeStop),
            ("crush", PunchInFx::Crush),
            ("comb", PunchInFx::Comb),
            ("gater", PunchInFx::Gater),
            ("wash_out", PunchInFx::WashOut),
            ("dub_freeze", PunchInFx::DubFreeze),
            ("reverse", PunchInFx::Reverse),
            ("off", PunchInFx::Off),
        ];
        for (idx, (fx_str, expected_fx)) in punch_fxs.iter().enumerate() {
            let cmd_fx: EngineCommand =
                serde_json::from_str(&format!(r#"{{"type":"set_punch_in_fx","fx":"{fx_str}"}}"#))
                    .unwrap_or_else(|e| panic!("set_punch_in_fx failed for {fx_str}: {e}"));
            engine.apply_command(cmd_fx);
            assert_eq!(engine.master_dj_params().punch_in, *expected_fx);

            let cmd_step: EngineCommand = serde_json::from_str(&format!(
                r#"{{"type":"set_fx_seq_step","step":{idx},"value":{{"punch_in":"{fx_str}","x":0.35,"y":0.75}}}}"#
            ))
            .unwrap_or_else(|e| panic!("set_fx_seq_step failed for {fx_str}: {e}"));
            engine.apply_command(cmd_step);
            assert_eq!(engine.active_pattern().fx_steps[idx].punch_in, *expected_fx);
        }

        for payload in [
            r#"{"type":"set_punch_in_xy","x":0.35,"y":0.75}"#,
            r#"{"type":"set_punch_in_hold","hold":true}"#,
            r#"{"type":"set_punch_in_hold","hold":false}"#,
            r#"{"type":"set_fx_seq_enabled","enabled":true}"#,
            r#"{"type":"clear_fx_seq"}"#,
        ] {
            let cmd: EngineCommand = serde_json::from_str(payload)
                .unwrap_or_else(|e| panic!("failed FX payload {payload}: {e}"));
            engine.apply_command(cmd);
        }

        // 5. All ChordType strings + ChordStep + TriggerChordPreview
        let chord_types = [
            ("minor", ChordType::Minor),
            ("major", ChordType::Major),
            ("minor7", ChordType::Minor7),
            ("sus4", ChordType::Sus4),
            ("dub_techno", ChordType::DubTechno),
            ("house9th", ChordType::House9th),
        ];
        for (ct_str, expected_ct) in chord_types {
            let payload = format!(
                r#"{{
                    "type": "set_chord_synth_params",
                    "params": {{
                        "chord_type": "{ct_str}",
                        "shape": 0.45,
                        "cutoff": 0.58,
                        "resonance": 0.32,
                        "decay": 0.44,
                        "sidechain": 0.55,
                        "level": 0.72,
                        "delay_send": 0.45,
                        "reverb_send": 0.38,
                        "muted": false
                    }}
                }}"#
            );
            let cmd: EngineCommand = serde_json::from_str(&payload)
                .unwrap_or_else(|e| panic!("set_chord_synth_params failed for {ct_str}: {e}"));
            engine.apply_command(cmd);
            assert_eq!(engine.active_pattern().chord_synth.chord_type, expected_ct);
        }

        // 6. All LeadEngine strings + LeadStep + TriggerLeadPreview + ClearModernSynths
        let lead_engines = [
            ("fm_pluck", LeadEngine::FmPluck),
            ("supersaw", LeadEngine::Supersaw),
            ("drone_pad", LeadEngine::DronePad),
        ];
        for (eng_str, expected_eng) in lead_engines {
            let payload = format!(
                r#"{{
                    "type": "set_lead_synth_params",
                    "params": {{
                        "engine": "{eng_str}",
                        "timbre": 0.68,
                        "cutoff": 0.72,
                        "decay": 0.34,
                        "drive": 0.3,
                        "sidechain": 0.45,
                        "level": 0.7,
                        "delay_send": 0.44,
                        "reverb_send": 0.32,
                        "muted": false
                    }}
                }}"#
            );
            let cmd: EngineCommand = serde_json::from_str(&payload)
                .unwrap_or_else(|e| panic!("set_lead_synth_params failed for {eng_str}: {e}"));
            engine.apply_command(cmd);
            assert_eq!(engine.active_pattern().lead_synth.engine, expected_eng);
        }

        for payload in [
            r#"{"type":"set_chord_step","step":2,"value":{"active":true,"note":57,"velocity":0.96,"accent":true}}"#,
            r#"{"type":"trigger_chord_preview","note":60,"velocity":0.9}"#,
            r#"{"type":"set_lead_step","step":0,"value":{"active":true,"note":60,"velocity":0.96,"accent":true}}"#,
            r#"{"type":"trigger_lead_preview","note":67,"velocity":0.9}"#,
            r#"{"type":"clear_modern_synths"}"#,
        ] {
            let cmd: EngineCommand = serde_json::from_str(payload)
                .unwrap_or_else(|e| panic!("failed synth payload {payload}: {e}"));
            engine.apply_command(cmd);
        }

        // Verify engine still produces clean finite stereo frames after applying all UI payloads
        for _ in 0..512 {
            let (l, r) = engine.process_frame();
            assert!(l.is_finite() && r.is_finite());
        }
    }
}
