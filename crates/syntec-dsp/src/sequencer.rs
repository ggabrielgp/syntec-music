use crate::params::{
    DrumStepLocks, DrumTrack, FxSeqStep, Pattern, PatternSync, StepMotion, SubStepMode, MAX_STEPS,
    NUM_DRUM_TRACKS,
};

/// Fixed-capacity stack events emitted by the sequencer for a single audio sample (zero allocations).
#[derive(Debug, Clone, Copy, Default)]
pub struct SequencerEvents {
    /// Per-drum-track trigger: `Some((velocity, accent))`.
    pub drum_triggers: [Option<(f32, bool)>; NUM_DRUM_TRACKS],
    /// Per-drum-track parameter locks paired with `drum_triggers`.
    pub drum_locks: [DrumStepLocks; NUM_DRUM_TRACKS],
    /// TB-303 bass note trigger: `Some((midi_note, accent, slide))`.
    pub bass_note_on: Option<(u8, bool, bool)>,
    /// True when the current bass step is a `n.tie` sustain of the previous note.
    pub bass_tie: bool,
    /// True when the active bass note's gate expires.
    pub bass_note_off: bool,
    /// True on the exact sample when the rhythm pattern completes a full cycle and wraps to step 0.
    pub cycle_wrapped: bool,
    /// True when the bass pattern wraps to step 0.
    pub bass_wrapped: bool,
    /// True on the exact sample a quarter-note beat completes.
    pub beat_wrapped: bool,
    /// True on the exact sample a 4-beat bar completes.
    pub bar_wrapped: bool,
    /// Active motion snapshot for the current rhythm step (when `motion_enabled` is true).
    pub motion: Option<StepMotion>,
    /// Active Punch-In FX sequencer step (when `fx_seq_enabled` is true on step start).
    pub fx_seq_step: Option<FxSeqStep>,
    /// SYNTEC T-8+ ChordSynth note trigger at rhythm step start: `Some((midi_note, velocity, accent))`.
    pub chord_trigger: Option<(u8, f32, bool)>,
    /// SYNTEC T-8+ LeadSynth note trigger at rhythm step start: `Some((midi_note, velocity, accent))`.
    pub lead_trigger: Option<(u8, f32, bool)>,
}

#[derive(Debug, Clone, Copy, Default)]
struct PendingSubSteps {
    offsets: [u64; 4],
    count: usize,
    next_idx: usize,
    velocity: f32,
    accent: bool,
    locks: DrumStepLocks,
}

impl PendingSubSteps {
    fn clear(&mut self) {
        self.count = 0;
        self.next_idx = 0;
        self.locks = DrumStepLocks::default();
    }

    fn schedule(
        &mut self,
        mode: SubStepMode,
        step_len: u64,
        velocity: f32,
        accent: bool,
        sub_probability: u8,
        locks: DrumStepLocks,
        rng: &mut ProbRng,
    ) {
        let fracs = mode.trigger_offsets();
        self.count = 0;
        self.next_idx = 0;
        self.velocity = velocity;
        self.accent = accent;
        self.locks = locks;
        for (i, &f) in fracs.iter().take(4).enumerate() {
            if i > 0 && !rng.passes(sub_probability) {
                continue;
            }
            let sample_off = ((f * step_len as f32).round() as u64).min(step_len.saturating_sub(1));
            self.offsets[self.count] = sample_off;
            self.count += 1;
        }
    }

    fn pop_due(&mut self, sample_in_step: u64) -> Option<(f32, bool, DrumStepLocks)> {
        if self.next_idx < self.count && sample_in_step >= self.offsets[self.next_idx] {
            self.next_idx += 1;
            Some((self.velocity, self.accent, self.locks))
        } else {
            None
        }
    }
}

/// Fast deterministic xorshift32 PRNG for reproducible step probability evaluation.
#[derive(Debug, Clone)]
struct ProbRng {
    state: u32,
}

impl ProbRng {
    fn new(seed: u32) -> Self {
        Self {
            state: if seed == 0 { 0xA511_E9B3 } else { seed },
        }
    }

    fn passes(&mut self, probability: u8) -> bool {
        if probability >= 100 {
            return true;
        }
        if probability == 0 {
            return false;
        }
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.state = x;
        (x % 100) < probability as u32
    }
}

/// Sample-accurate, allocation-free TR-REC 32-step sequencer supporting:
/// - Independent Rhythm (`last_step`) and Bass (`bass_last_step`) lengths (polyrhythms)
/// - Official `r.SCL` / `b.Tri` independent rhythm and bass clocks
/// - Authentic Step Loop (loops Rhythm steps while Bass continues independently underneath)
/// - Shuffle, Sub-steps, Per-step + Master + Sub-step Probability, Velocity/Accent, Bass Slide & Motion
#[derive(Debug, Clone)]
pub struct Sequencer {
    rhythm_step: usize,
    bass_step: usize,
    rhythm_tick: usize,
    bass_tick: usize,
    rhythm_sample_in_step: u64,
    bass_sample_in_step: u64,
    rhythm_step_len: u64,
    bass_step_len: u64,
    rhythm_initialized: bool,
    bass_initialized: bool,
    step_loop_start: Option<usize>,
    step_loop_len: usize,
    sub_steps: [PendingSubSteps; NUM_DRUM_TRACKS],
    bass_gate_off_sample: Option<u64>,
    bass_gate_active: bool,
    rng: ProbRng,
    once_realign_pending: bool,
    // Sample-accurate 4/4 DJ phrase clock (independent of polyrhythms and step loops)
    total_beats: u64,
    beat_sample_pos: f64,
    beat_len_samples: f64,
}

impl Default for Sequencer {
    fn default() -> Self {
        Self::new()
    }
}

impl Sequencer {
    pub fn new() -> Self {
        Self {
            rhythm_step: 0,
            bass_step: 0,
            rhythm_tick: 0,
            bass_tick: 0,
            rhythm_sample_in_step: 0,
            bass_sample_in_step: 0,
            rhythm_step_len: 1,
            bass_step_len: 1,
            rhythm_initialized: false,
            bass_initialized: false,
            step_loop_start: None,
            step_loop_len: 4,
            sub_steps: [PendingSubSteps::default(); NUM_DRUM_TRACKS],
            bass_gate_off_sample: None,
            bass_gate_active: false,
            rng: ProbRng::new(0x7808_3030),
            once_realign_pending: false,
            total_beats: 0,
            beat_sample_pos: 0.0,
            beat_len_samples: 1.0,
        }
    }

    pub fn reset(&mut self) {
        self.rhythm_step = self.step_loop_start.unwrap_or(0);
        self.bass_step = 0;
        self.rhythm_tick = 0;
        self.bass_tick = 0;
        self.rhythm_sample_in_step = 0;
        self.bass_sample_in_step = 0;
        self.rhythm_step_len = 1;
        self.bass_step_len = 1;
        self.rhythm_initialized = false;
        self.bass_initialized = false;
        for s in &mut self.sub_steps {
            s.clear();
        }
        self.bass_gate_off_sample = None;
        self.bass_gate_active = false;
        self.once_realign_pending = false;
        self.total_beats = 0;
        self.beat_sample_pos = 0.0;
        self.beat_len_samples = 1.0;
    }

    pub fn reset_bass(&mut self) {
        self.bass_step = 0;
        self.bass_tick = 0;
        self.bass_sample_in_step = 0;
        self.bass_initialized = false;
        self.bass_gate_off_sample = None;
    }

    pub fn request_once_realign(&mut self) {
        self.once_realign_pending = true;
    }

    pub fn current_step(&self) -> usize {
        self.rhythm_step
    }

    pub fn bass_step(&self) -> usize {
        self.bass_step
    }

    /// Number of completed 4-beat bars since transport start/reset.
    pub fn bar_count(&self) -> u32 {
        (self.total_beats / 4) as u32
    }

    /// 1-based beat index (1..=16) inside the current 4-bar phrase.
    pub fn phrase_step(&self) -> u8 {
        ((self.total_beats % 16) as u8) + 1
    }

    /// Continuous phase in `[0.0, 1.0)` within the active quarter-note beat.
    pub fn beat_phase(&self) -> f32 {
        if self.beat_len_samples <= 0.0 {
            return 0.0;
        }
        (self.beat_sample_pos / self.beat_len_samples).clamp(0.0, 0.999_999) as f32
    }

    pub fn set_step_loop(&mut self, start: Option<usize>, length: usize) {
        self.step_loop_start = start.map(|s| s % MAX_STEPS);
        self.step_loop_len = length.clamp(1, MAX_STEPS);
        if let Some(s) = self.step_loop_start {
            if self.rhythm_step < s || self.rhythm_step >= s + self.step_loop_len {
                self.rhythm_step = s;
            }
        }
    }

    pub fn compute_step_samples(
        tick: usize,
        bpm: f32,
        shuffle: f32,
        sample_rate: f32,
        steps_per_quarter: f32,
        apply_shuffle: bool,
    ) -> u64 {
        let bpm = crate::params::quantize_bpm(bpm);
        let base = (60.0 / bpm / steps_per_quarter.max(0.25)) * sample_rate.max(8_000.0);
        let factor = if apply_shuffle {
            let swing_offset = shuffle.clamp(-0.5, 0.5) * 0.66;
            if tick % 2 == 0 {
                1.0 + swing_offset
            } else {
                1.0 - swing_offset
            }
        } else {
            1.0
        };
        (base * factor).round().max(1.0) as u64
    }

    fn next_rhythm_step(&self, pattern: &Pattern) -> (usize, bool) {
        let last = pattern.last_step.clamp(1, MAX_STEPS);
        if let Some(loop_start) = self.step_loop_start {
            let start = loop_start % last;
            let len = self.step_loop_len.clamp(1, last);
            let rel = if self.rhythm_step >= start {
                self.rhythm_step - start
            } else {
                (self.rhythm_step + last - start) % last
            };
            let next = (start + ((rel + 1) % len)) % last;
            (next, false)
        } else {
            let next = (self.rhythm_step + 1) % last;
            (next, next == 0)
        }
    }

    fn next_bass_step(&self, pattern: &Pattern) -> (usize, bool) {
        let bass_last = pattern.bass_last_step.clamp(1, MAX_STEPS);
        let next = (self.bass_step + 1) % bass_last;
        (next, next == 0)
    }
}

#[inline]
fn transpose_bass_note(note: u8, transpose: i8) -> u8 {
    (note as i16 + transpose as i16).clamp(12, 96) as u8
}

impl Sequencer {
    #[inline]
    fn effective_prob(step_prob: u8, master_prob: u8) -> u8 {
        ((step_prob.min(100) as u32 * master_prob.min(100) as u32) / 100) as u8
    }

    fn init_rhythm_step(&mut self, pattern: &Pattern, sample_rate: f32) {
        self.rhythm_initialized = true;
        self.rhythm_sample_in_step = 0;
        let scale = pattern.rhythm_scale;
        self.rhythm_step_len = Self::compute_step_samples(
            self.rhythm_tick,
            pattern.bpm,
            pattern.shuffle,
            sample_rate,
            scale.steps_per_quarter(),
            scale.uses_shuffle(),
        );

        let master_prob = pattern.fx.master_probability;
        let global_accent = pattern
            .rhythm_accent_steps
            .get(self.rhythm_step)
            .copied()
            .unwrap_or(false);
        for track in DrumTrack::ALL {
            let idx = track.index();
            self.sub_steps[idx].clear();
            let st = pattern.drum_steps[idx][self.rhythm_step];
            let eff_prob = Self::effective_prob(st.probability, master_prob);
            if st.active && self.rng.passes(eff_prob) {
                let sub_prob = Self::effective_prob(st.sub_step_probability, master_prob);
                let effective_accent = st.accent || global_accent;
                self.sub_steps[idx].schedule(
                    st.sub_step,
                    self.rhythm_step_len,
                    st.velocity,
                    effective_accent,
                    sub_prob,
                    st.locks(),
                    &mut self.rng,
                );
            }
        }
    }

    fn init_bass_step(&mut self, pattern: &Pattern, sample_rate: f32, events: &mut SequencerEvents) {
        self.bass_initialized = true;
        self.bass_sample_in_step = 0;
        let triplet = pattern.bass_triplet;
        self.bass_step_len = Self::compute_step_samples(
            self.bass_tick,
            pattern.bpm,
            pattern.shuffle,
            sample_rate,
            if triplet { 3.0 } else { 4.0 },
            !triplet,
        );

        let master_prob = pattern.fx.master_probability;
        let bass_st = pattern.bass_steps[self.bass_step];
        let (next_b, _) = self.next_bass_step(pattern);
        let next_bass_active = pattern.bass_steps[next_b].active;
        let eff_bass_prob = Self::effective_prob(bass_st.probability, master_prob);

        if bass_st.tie {
            events.bass_tie = true;
            self.bass_gate_active = true;
            let next_tie = pattern.bass_steps[next_b].tie;
            if next_tie || (bass_st.slide && next_bass_active) {
                self.bass_gate_off_sample = None;
            } else {
                self.bass_gate_off_sample = Some(self.bass_step_len.saturating_sub(1).max(1));
            }
        } else if bass_st.active && self.rng.passes(eff_bass_prob) {
            let note = transpose_bass_note(bass_st.note, pattern.bass_transpose);
            events.bass_note_on = Some((note, bass_st.accent, bass_st.slide));
            self.bass_gate_active = true;
            let next_tie = pattern.bass_steps[next_b].tie;
            if (bass_st.slide && next_bass_active) || next_tie {
                self.bass_gate_off_sample = None;
            } else {
                let gate_samples = ((self.bass_step_len as f32) * bass_st.gate.clamp(0.1, 0.98))
                    .round()
                    .max(1.0) as u64;
                self.bass_gate_off_sample = Some(gate_samples.min(self.bass_step_len.saturating_sub(1).max(1)));
            }
        } else if self.bass_gate_active {
            events.bass_note_off = true;
            self.bass_gate_active = false;
            self.bass_gate_off_sample = None;
        }
    }

    pub fn advance_sample(
        &mut self,
        rhythm_pattern: &Pattern,
        bass_pattern: &Pattern,
        sample_rate: f32,
    ) -> SequencerEvents {
        let mut events = SequencerEvents::default();
        let rhythm_last = rhythm_pattern.last_step.clamp(1, MAX_STEPS);
        let bass_last = bass_pattern.bass_last_step.clamp(1, MAX_STEPS);

        if self.rhythm_step >= rhythm_last {
            self.rhythm_step %= rhythm_last;
        }
        if self.bass_step >= bass_last {
            self.bass_step %= bass_last;
        }

        if !self.rhythm_initialized {
            self.init_rhythm_step(rhythm_pattern, sample_rate);
            if rhythm_pattern.motion_enabled {
                events.motion = Some(rhythm_pattern.motion_steps[self.rhythm_step]);
            }
            if rhythm_pattern.fx_seq_enabled {
                events.fx_seq_step = Some(rhythm_pattern.fx_steps[self.rhythm_step]);
            }
            let master_prob = rhythm_pattern.fx.master_probability;
            let chord_st = rhythm_pattern.chord_steps[self.rhythm_step];
            if chord_st.active && self.rng.passes(master_prob) {
                events.chord_trigger = Some((chord_st.note, chord_st.velocity, chord_st.accent));
            }
            let lead_st = rhythm_pattern.lead_steps[self.rhythm_step];
            if lead_st.active && self.rng.passes(master_prob) {
                events.lead_trigger = Some((lead_st.note, lead_st.velocity, lead_st.accent));
            }
        }
        if !self.bass_initialized {
            self.init_bass_step(bass_pattern, sample_rate, &mut events);
        }

        for track in DrumTrack::ALL {
            let idx = track.index();
            if let Some((vel, acc, locks)) = self.sub_steps[idx].pop_due(self.rhythm_sample_in_step)
            {
                events.drum_triggers[idx] = Some((vel, acc));
                events.drum_locks[idx] = locks;
            }
        }

        if let Some(off_at) = self.bass_gate_off_sample {
            if self.bass_sample_in_step >= off_at {
                events.bass_note_off = true;
                self.bass_gate_active = false;
                self.bass_gate_off_sample = None;
            }
        }

        self.rhythm_sample_in_step += 1;
        if self.rhythm_sample_in_step >= self.rhythm_step_len {
            self.rhythm_sample_in_step = 0;
            let (next_r, wrapped) = self.next_rhythm_step(rhythm_pattern);
            self.rhythm_step = next_r;
            self.rhythm_tick = self.rhythm_tick.wrapping_add(1);
            self.rhythm_initialized = false;
            events.cycle_wrapped = wrapped;
        }

        self.bass_sample_in_step += 1;
        if self.bass_sample_in_step >= self.bass_step_len {
            self.bass_sample_in_step = 0;
            let (next_b, wrapped) = self.next_bass_step(bass_pattern);
            self.bass_step = next_b;
            self.bass_tick = self.bass_tick.wrapping_add(1);
            self.bass_initialized = false;
            events.bass_wrapped = wrapped;
        }

        if events.cycle_wrapped {
            match rhythm_pattern.pattern_sync {
                PatternSync::Always => self.reset_bass(),
                PatternSync::Once if self.once_realign_pending => {
                    self.reset_bass();
                    self.once_realign_pending = false;
                }
                _ => {}
            }
        }

        // Advance sample-accurate 4/4 beat/bar/phrase clock (preserve phase proportionally across BPM jumps)
        let bpm = crate::params::quantize_bpm(rhythm_pattern.bpm) as f64;
        let sr = sample_rate.max(8_000.0) as f64;
        let new_beat_len = ((60.0 / bpm) * sr).max(1.0);
        if self.beat_len_samples > 1.0 && (new_beat_len - self.beat_len_samples).abs() > 1e-6 {
            let phase = (self.beat_sample_pos / self.beat_len_samples).clamp(0.0, 0.999_999);
            self.beat_sample_pos = phase * new_beat_len;
        }
        self.beat_len_samples = new_beat_len;
        self.beat_sample_pos += 1.0;
        if self.beat_sample_pos >= self.beat_len_samples {
            self.beat_sample_pos -= self.beat_len_samples;
            self.total_beats = self.total_beats.wrapping_add(1);
            events.beat_wrapped = true;
            if self.total_beats % 4 == 0 {
                events.bar_wrapped = true;
            }
        }

        events
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::params::{BassStep, DrumStep, RhythmScale};

    fn default_pat() -> Pattern {
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.shuffle = 0.0;
        pat
    }

    #[test]
    fn wraps_cleanly_at_16_and_32_steps() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.last_step = 32;
        pat.bass_last_step = 32;

        let mut seq = Sequencer::new();
        for _ in 0..(6_000 * 31 + 10) {
            seq.advance_sample(&pat, &pat, sr);
        }
        assert_eq!(seq.current_step(), 31);
        for _ in 0..6_000 {
            seq.advance_sample(&pat, &pat, sr);
        }
        assert_eq!(seq.current_step(), 0);
    }

    #[test]
    fn independent_bass_last_step_creates_polyrhythm() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.last_step = 16;
        pat.bass_last_step = 12;

        let mut seq = Sequencer::new();
        for _ in 0..(12 * 6_000) {
            seq.advance_sample(&pat, &pat, sr);
        }
        assert_eq!(seq.current_step(), 12);
        assert_eq!(seq.bass_step(), 0);
    }

    #[test]
    fn step_loop_loops_rhythm_while_bass_keeps_advancing() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.last_step = 16;
        pat.bass_last_step = 16;

        let mut seq = Sequencer::new();
        seq.set_step_loop(Some(4), 2);
        let mut rhythm_visited = Vec::new();
        let mut bass_visited = Vec::new();
        for _ in 0..6 {
            rhythm_visited.push(seq.current_step());
            bass_visited.push(seq.bass_step());
            for _ in 0..6_000 {
                seq.advance_sample(&pat, &pat, sr);
            }
        }
        assert_eq!(rhythm_visited, vec![4, 5, 4, 5, 4, 5]);
        assert_eq!(bass_visited, vec![0, 1, 2, 3, 4, 5]);
    }

    #[test]
    fn master_probability_zero_silences_all_steps() {
        let sr = 48_000.0;
        let mut pat = Pattern::factory_acid_house();
        pat.bpm = 120.0;
        pat.shuffle = 0.0;
        pat.fx.master_probability = 0;

        let mut seq = Sequencer::new();
        for _ in 0..(16 * 6_000) {
            let ev = seq.advance_sample(&pat, &pat, sr);
            assert!(ev.drum_triggers.iter().all(|t| t.is_none()));
            assert!(ev.bass_note_on.is_none());
        }
    }

    #[test]
    fn shuffle_shifts_odd_steps_while_preserving_pair_duration() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.shuffle = 0.25;
        pat.drum_steps[DrumTrack::Ch.index()][0].active = true;
        pat.drum_steps[DrumTrack::Ch.index()][1].active = true;
        pat.drum_steps[DrumTrack::Ch.index()][2].active = true;

        let mut seq = Sequencer::new();
        let mut hit_samples = Vec::new();
        for n in 0..13_000_u64 {
            let ev = seq.advance_sample(&pat, &pat, sr);
            if ev.drum_triggers[DrumTrack::Ch.index()].is_some() {
                hit_samples.push(n);
            }
        }
        assert_eq!(hit_samples.len(), 3);
        assert_eq!(hit_samples[0], 0);
        assert!(hit_samples[1] > 6_500);
        assert!((hit_samples[2] as i64 - 12_000).abs() <= 1);
    }

    #[test]
    fn sub_steps_emit_exact_trigger_counts_within_one_step() {
        let sr = 48_000.0;
        let cases = [
            (SubStepMode::Off, 1),
            (SubStepMode::Flam, 2),
            (SubStepMode::Double, 2),
            (SubStepMode::Triple, 3),
            (SubStepMode::Quad, 4),
        ];

        for (mode, expected) in cases {
            let mut pat = default_pat();
            pat.drum_steps[DrumTrack::Sd.index()][0] = DrumStep {
                active: true,
                velocity: 0.9,
                accent: false,
                probability: 100,
                sub_step: mode,
                sub_step_probability: 100,
                ..DrumStep::default()
            };

            let mut seq = Sequencer::new();
            let mut hits = 0;
            for _ in 0..6_000 {
                if seq.advance_sample(&pat, &pat, sr).drum_triggers[DrumTrack::Sd.index()].is_some() {
                    hits += 1;
                }
            }
            assert_eq!(hits, expected, "SubStepMode::{mode:?} should emit {expected} hits");
        }
    }

    #[test]
    fn bass_slide_holds_gate_across_step_boundary() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.bass_steps[0] = BassStep {
            active: true,
            note: 36,
            accent: false,
            slide: true,
            probability: 100,
            gate: 0.5,
            tie: false,
        };
        pat.bass_steps[1] = BassStep {
            active: true,
            note: 48,
            accent: true,
            slide: false,
            probability: 100,
            gate: 0.5,
            tie: false,
        };

        let mut seq = Sequencer::new();
        let mut offs_in_step0 = 0;
        let mut offs_in_step1 = 0;
        for n in 0..12_000 {
            let ev = seq.advance_sample(&pat, &pat, sr);
            if ev.bass_note_off {
                if n < 6_000 {
                    offs_in_step0 += 1;
                } else {
                    offs_in_step1 += 1;
                }
            }
        }
        assert_eq!(offs_in_step0, 0);
        assert_eq!(offs_in_step1, 1);
    }

    #[test]
    fn bass_tie_holds_gate_without_note_off_and_transpose_shifts_pitch() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.bass_transpose = 5;
        pat.bass_steps[0] = BassStep {
            active: true,
            note: 36,
            accent: false,
            slide: false,
            probability: 100,
            gate: 0.4,
            tie: false,
        };
        pat.bass_steps[1] = BassStep {
            active: true,
            note: 36,
            accent: false,
            slide: false,
            probability: 100,
            gate: 0.4,
            tie: true,
        };

        let mut seq = Sequencer::new();
        let mut saw_note = None;
        let mut ties = 0;
        let mut offs_in_step0 = 0;
        for n in 0..12_000 {
            let ev = seq.advance_sample(&pat, &pat, sr);
            if let Some((note, _, _)) = ev.bass_note_on {
                saw_note = Some(note);
            }
            if ev.bass_tie {
                ties += 1;
            }
            if ev.bass_note_off && n < 6_000 {
                offs_in_step0 += 1;
            }
        }
        assert_eq!(saw_note, Some(41), "transpose +5 should lift C2 to F2");
        assert!(ties >= 1, "tie step must emit a bass_tie event");
        assert_eq!(offs_in_step0, 0, "tie must keep the previous gate open across the step boundary");
    }

    fn first_step_change(scale: RhythmScale, triplet: bool, sr: f32, bpm: f32) -> (u64, u64) {
        let mut pat = default_pat();
        pat.bpm = bpm;
        pat.rhythm_scale = scale;
        pat.bass_triplet = triplet;
        let mut seq = Sequencer::new();
        let mut rhythm_at = None;
        let mut bass_at = None;
        for n in 1..40_000_u64 {
            seq.advance_sample(&pat, &pat, sr);
            if rhythm_at.is_none() && seq.current_step() == 1 {
                rhythm_at = Some(n);
            }
            if bass_at.is_none() && seq.bass_step() == 1 {
                bass_at = Some(n);
            }
            if rhythm_at.is_some() && bass_at.is_some() {
                break;
            }
        }
        (rhythm_at.expect("rhythm step"), bass_at.expect("bass step"))
    }

    #[test]
    fn rhythm_scale_and_bass_triplet_are_sample_accurate_at_44100_and_48000() {
        let scales = [
            RhythmScale::Sixteen,
            RhythmScale::ThirtyTwo,
            RhythmScale::EightTriplet,
            RhythmScale::SixteenTriplet,
        ];
        for &sr in &[44_100.0_f32, 48_000.0] {
            for scale in scales {
                let expected = Sequencer::compute_step_samples(
                    0,
                    120.0,
                    0.0,
                    sr,
                    scale.steps_per_quarter(),
                    false,
                );
                let (rhythm_at, _) = first_step_change(scale, false, sr, 120.0);
                assert_eq!(
                    rhythm_at, expected,
                    "r.SCL {} at {sr} Hz expected {expected} samples, got {rhythm_at}",
                    scale.label()
                );
            }

            let expected_bass_16 = Sequencer::compute_step_samples(0, 120.0, 0.0, sr, 4.0, false);
            let expected_bass_tri = Sequencer::compute_step_samples(0, 120.0, 0.0, sr, 3.0, false);
            let (_, bass_off) = first_step_change(RhythmScale::Sixteen, false, sr, 120.0);
            let (_, bass_on) = first_step_change(RhythmScale::Sixteen, true, sr, 120.0);
            assert_eq!(bass_off, expected_bass_16, "b.Tri OFF 16th timing at {sr}");
            assert_eq!(bass_on, expected_bass_tri, "b.Tri ON triplet timing at {sr}");
        }
    }

    #[test]
    fn fine_tempo_tenth_bpm_changes_step_length() {
        let sr = 48_000.0;
        let len_120 = Sequencer::compute_step_samples(0, 120.0, 0.0, sr, 4.0, false);
        let len_120_1 = Sequencer::compute_step_samples(0, 120.1, 0.0, sr, 4.0, false);
        assert_eq!(len_120, 6_000);
        assert_ne!(len_120, len_120_1);
        let (rhythm_at, bass_at) = first_step_change(RhythmScale::Sixteen, false, sr, 120.1);
        assert_eq!(rhythm_at, len_120_1);
        assert_eq!(bass_at, len_120_1);
    }

    #[test]
    fn sub_step_probability_zero_keeps_only_the_main_hit() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.drum_steps[DrumTrack::Sd.index()][0] = DrumStep {
            active: true,
            velocity: 0.9,
            accent: false,
            probability: 100,
            sub_step: SubStepMode::Quad,
            sub_step_probability: 0,
            ..DrumStep::default()
        };
        let mut seq = Sequencer::new();
        let mut hits = 0;
        for _ in 0..6_000 {
            if seq.advance_sample(&pat, &pat, sr).drum_triggers[DrumTrack::Sd.index()].is_some() {
                hits += 1;
            }
        }
        assert_eq!(hits, 1, "sub-step probability 0 must suppress ratchets");
    }

    #[test]
    fn pattern_sync_always_realigns_bass_when_rhythm_wraps() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        pat.last_step = 4;
        pat.bass_last_step = 3;
        pat.pattern_sync = PatternSync::Always;
        let mut seq = Sequencer::new();
        for _ in 0..(4 * 6_000) {
            seq.advance_sample(&pat, &pat, sr);
        }
        assert_eq!(seq.current_step(), 0);
        assert_eq!(seq.bass_step(), 0, "P.Syn ALWy must restart bass with rhythm");
    }

    #[test]
    fn kybd_c0_and_c7_notes_survive_transpose_clamp() {
        assert_eq!(transpose_bass_note(12, 0), 12);
        assert_eq!(transpose_bass_note(96, 0), 96);
        assert_eq!(transpose_bass_note(12, -12), 12);
        assert_eq!(transpose_bass_note(96, 12), 96);
    }

    #[test]
    fn global_rhythm_accent_steps_triggers_drum_with_accent_and_preserves_per_track_accent() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        // Step 0: global rhythm accent ON, per-track accent OFF -> accented
        pat.drum_steps[DrumTrack::Bd.index()][0].active = true;
        pat.drum_steps[DrumTrack::Bd.index()][0].accent = false;
        pat.rhythm_accent_steps[0] = true;

        // Step 1: global rhythm accent OFF, per-track accent ON -> accented (backwards compat)
        pat.drum_steps[DrumTrack::Sd.index()][1].active = true;
        pat.drum_steps[DrumTrack::Sd.index()][1].accent = true;
        pat.rhythm_accent_steps[1] = false;

        // Step 2: both OFF -> unaccented
        pat.drum_steps[DrumTrack::Ch.index()][2].active = true;
        pat.drum_steps[DrumTrack::Ch.index()][2].accent = false;
        pat.rhythm_accent_steps[2] = false;

        let mut seq = Sequencer::new();
        let mut bd_accent = None;
        let mut sd_accent = None;
        let mut ch_accent = None;
        for _ in 0..(3 * 6_000) {
            let ev = seq.advance_sample(&pat, &pat, sr);
            if let Some((_, acc)) = ev.drum_triggers[DrumTrack::Bd.index()] {
                bd_accent = Some(acc);
            }
            if let Some((_, acc)) = ev.drum_triggers[DrumTrack::Sd.index()] {
                sd_accent = Some(acc);
            }
            if let Some((_, acc)) = ev.drum_triggers[DrumTrack::Ch.index()] {
                ch_accent = Some(acc);
            }
        }
        assert_eq!(bd_accent, Some(true), "global rhythm_accent_steps[0] must accent BD");
        assert_eq!(sd_accent, Some(true), "per-track step.accent must remain backwards-compatible");
        assert_eq!(ch_accent, Some(false), "unaccented step must trigger without accent");
    }

    #[test]
    fn tracks_sample_accurate_beat_bar_and_phrase_clock() {
        let sr = 48_000.0;
        let mut pat = default_pat();
        // Polyrhythm (5-step rhythm) should NOT disturb the 4/4 DJ phrase clock
        pat.last_step = 5;

        let mut seq = Sequencer::new();
        assert_eq!(seq.bar_count(), 0);
        assert_eq!(seq.phrase_step(), 1);
        assert!((seq.beat_phase() - 0.0).abs() < 1e-6);

        // At 120 BPM, 48kHz -> 24,000 samples per beat, 96,000 samples per 4-beat bar.
        let mut beat_wraps = 0u32;
        let mut bar_wraps = 0u32;
        for i in 0..12_000 {
            let ev = seq.advance_sample(&pat, &pat, sr);
            if ev.beat_wrapped {
                beat_wraps += 1;
            }
            if ev.bar_wrapped {
                bar_wraps += 1;
            }
            let _ = i;
        }
        assert_eq!(beat_wraps, 0);
        assert_eq!(bar_wraps, 0);
        assert!((seq.beat_phase() - 0.5).abs() < 0.01);

        // Finish 1 full bar (96,000 samples total)
        for _ in 12_000..96_000 {
            let ev = seq.advance_sample(&pat, &pat, sr);
            if ev.beat_wrapped {
                beat_wraps += 1;
            }
            if ev.bar_wrapped {
                bar_wraps += 1;
            }
        }
        assert_eq!(beat_wraps, 4);
        assert_eq!(bar_wraps, 1);
        assert_eq!(seq.bar_count(), 1);
        assert_eq!(seq.phrase_step(), 5);

        // Advance 3 more bars -> 4 bars = 16 beats -> phrase wraps back to step 1
        for _ in 0..(96_000 * 3) {
            let ev = seq.advance_sample(&pat, &pat, sr);
            if ev.bar_wrapped {
                bar_wraps += 1;
            }
        }
        assert_eq!(bar_wraps, 4);
        assert_eq!(seq.bar_count(), 4);
        assert_eq!(seq.phrase_step(), 1);

        seq.reset();
        assert_eq!(seq.bar_count(), 0);
        assert_eq!(seq.phrase_step(), 1);
        assert!((seq.beat_phase() - 0.0).abs() < 1e-6);
    }
}
