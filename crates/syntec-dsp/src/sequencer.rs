use crate::params::{DrumTrack, Pattern, StepMotion, SubStepMode, MAX_STEPS, NUM_DRUM_TRACKS};

/// Fixed-capacity stack events emitted by the sequencer for a single audio sample (zero allocations).
#[derive(Debug, Clone, Copy, Default)]
pub struct SequencerEvents {
    /// Per-drum-track trigger: `Some((velocity, accent))`.
    pub drum_triggers: [Option<(f32, bool)>; NUM_DRUM_TRACKS],
    /// TB-303 bass note trigger: `Some((midi_note, accent, slide))`.
    pub bass_note_on: Option<(u8, bool, bool)>,
    /// True when the current bass step is a `n.tie` sustain of the previous note.
    pub bass_tie: bool,
    /// True when the active bass note's gate expires.
    pub bass_note_off: bool,
    /// True on the exact sample when the rhythm pattern completes a full cycle and wraps to step 0.
    pub cycle_wrapped: bool,
    /// Active motion snapshot for the current step (when `motion_enabled` is true).
    pub motion: Option<StepMotion>,
}

#[derive(Debug, Clone, Copy, Default)]
struct PendingSubSteps {
    offsets: [u64; 4],
    count: usize,
    next_idx: usize,
    velocity: f32,
    accent: bool,
}

impl PendingSubSteps {
    fn clear(&mut self) {
        self.count = 0;
        self.next_idx = 0;
    }

    fn schedule(&mut self, mode: SubStepMode, step_len: u64, velocity: f32, accent: bool) {
        let fracs = mode.trigger_offsets();
        self.count = fracs.len().min(4);
        self.next_idx = 0;
        self.velocity = velocity;
        self.accent = accent;
        for (i, &f) in fracs.iter().take(4).enumerate() {
            let sample_off = ((f * step_len as f32).round() as u64).min(step_len.saturating_sub(1));
            self.offsets[i] = sample_off;
        }
    }

    fn pop_due(&mut self, sample_in_step: u64) -> Option<(f32, bool)> {
        if self.next_idx < self.count && sample_in_step >= self.offsets[self.next_idx] {
            self.next_idx += 1;
            Some((self.velocity, self.accent))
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
/// - Authentic Step Loop (loops Rhythm steps while Bass continues independently underneath)
/// - Shuffle, Sub-steps, Per-step + Master Probability, Velocity/Accent, Bass Slide & Motion
#[derive(Debug, Clone)]
pub struct Sequencer {
    rhythm_step: usize,
    bass_step: usize,
    tick_index: usize,
    sample_in_step: u64,
    current_step_len: u64,
    step_initialized: bool,
    step_loop_start: Option<usize>,
    step_loop_len: usize,
    sub_steps: [PendingSubSteps; NUM_DRUM_TRACKS],
    bass_gate_off_sample: Option<u64>,
    bass_gate_active: bool,
    rng: ProbRng,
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
            tick_index: 0,
            sample_in_step: 0,
            current_step_len: 1,
            step_initialized: false,
            step_loop_start: None,
            step_loop_len: 4,
            sub_steps: [PendingSubSteps::default(); NUM_DRUM_TRACKS],
            bass_gate_off_sample: None,
            bass_gate_active: false,
            rng: ProbRng::new(0x7808_3030),
        }
    }

    pub fn reset(&mut self) {
        self.rhythm_step = self.step_loop_start.unwrap_or(0);
        self.bass_step = 0;
        self.tick_index = 0;
        self.sample_in_step = 0;
        self.current_step_len = 1;
        self.step_initialized = false;
        for s in &mut self.sub_steps {
            s.clear();
        }
        self.bass_gate_off_sample = None;
        self.bass_gate_active = false;
    }

    pub fn current_step(&self) -> usize {
        self.rhythm_step
    }

    pub fn bass_step(&self) -> usize {
        self.bass_step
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

    fn compute_step_samples(tick: usize, bpm: f32, shuffle: f32, sample_rate: f32) -> u64 {
        let base_sixteenth = (60.0 / bpm.clamp(40.0, 300.0) / 4.0) * sample_rate.max(8_000.0);
        let swing_offset = shuffle.clamp(-0.5, 0.5) * 0.66;
        let factor = if tick % 2 == 0 {
            1.0 + swing_offset
        } else {
            1.0 - swing_offset
        };
        (base_sixteenth * factor).round().max(1.0) as u64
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

    fn next_bass_step(&self, pattern: &Pattern) -> usize {
        let bass_last = pattern.bass_last_step.clamp(1, MAX_STEPS);
        (self.bass_step + 1) % bass_last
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

    pub fn advance_sample(&mut self, pattern: &Pattern, sample_rate: f32) -> SequencerEvents {
        let mut events = SequencerEvents::default();
        let rhythm_last = pattern.last_step.clamp(1, MAX_STEPS);
        let bass_last = pattern.bass_last_step.clamp(1, MAX_STEPS);

        if self.rhythm_step >= rhythm_last {
            self.rhythm_step %= rhythm_last;
        }
        if self.bass_step >= bass_last {
            self.bass_step %= bass_last;
        }

        if !self.step_initialized {
            self.step_initialized = true;
            self.sample_in_step = 0;
            self.current_step_len =
                Self::compute_step_samples(self.tick_index, pattern.bpm, pattern.shuffle, sample_rate);

            let master_prob = pattern.fx.master_probability;

            // Schedule drum tracks + sub-steps for entering rhythm_step
            for track in DrumTrack::ALL {
                let idx = track.index();
                self.sub_steps[idx].clear();
                let st = pattern.drum_steps[idx][self.rhythm_step];
                let eff_prob = Self::effective_prob(st.probability, master_prob);
                if st.active && self.rng.passes(eff_prob) {
                    self.sub_steps[idx].schedule(
                        st.sub_step,
                        self.current_step_len,
                        st.velocity,
                        st.accent,
                    );
                }
            }

            // Evaluate TB-303 bass step (runs independently on bass_step!)
            let bass_st = pattern.bass_steps[self.bass_step];
            let next_b = self.next_bass_step(pattern);
            let next_bass_active = pattern.bass_steps[next_b].active;
            let eff_bass_prob = Self::effective_prob(bass_st.probability, master_prob);

            if bass_st.tie {
                // Official T-8 `n.tie`: sustain the previous note with no slide / re-attack.
                events.bass_tie = true;
                self.bass_gate_active = true;
                let next_tie = pattern.bass_steps[next_b].tie;
                if next_tie || (bass_st.slide && next_bass_active) {
                    self.bass_gate_off_sample = None;
                } else {
                    self.bass_gate_off_sample = Some(self.current_step_len.saturating_sub(1).max(1));
                }
            } else if bass_st.active && self.rng.passes(eff_bass_prob) {
                let note = transpose_bass_note(bass_st.note, pattern.bass_transpose);
                events.bass_note_on = Some((note, bass_st.accent, bass_st.slide));
                self.bass_gate_active = true;
                let next_tie = pattern.bass_steps[next_b].tie;
                if (bass_st.slide && next_bass_active) || next_tie {
                    self.bass_gate_off_sample = None;
                } else {
                    let gate_samples = ((self.current_step_len as f32) * bass_st.gate.clamp(0.1, 0.98))
                        .round()
                        .max(1.0) as u64;
                    self.bass_gate_off_sample = Some(gate_samples.min(self.current_step_len - 1));
                }
            } else if self.bass_gate_active {
                events.bass_note_off = true;
                self.bass_gate_active = false;
                self.bass_gate_off_sample = None;
            }

            if pattern.motion_enabled {
                events.motion = Some(pattern.motion_steps[self.rhythm_step]);
            }
        }

        // Fire due drum sub-step triggers
        for track in DrumTrack::ALL {
            let idx = track.index();
            if let Some(trig) = self.sub_steps[idx].pop_due(self.sample_in_step) {
                events.drum_triggers[idx] = Some(trig);
            }
        }

        // Fire bass gate release if due
        if let Some(off_at) = self.bass_gate_off_sample {
            if self.sample_in_step >= off_at {
                events.bass_note_off = true;
                self.bass_gate_active = false;
                self.bass_gate_off_sample = None;
            }
        }

        // Advance sample position and step boundary
        self.sample_in_step += 1;
        if self.sample_in_step >= self.current_step_len {
            self.sample_in_step = 0;
            let (next_r, wrapped) = self.next_rhythm_step(pattern);
            self.rhythm_step = next_r;
            self.bass_step = self.next_bass_step(pattern);
            self.tick_index = self.tick_index.wrapping_add(1);
            self.step_initialized = false;
            events.cycle_wrapped = wrapped;
        }

        events
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::params::{BassStep, DrumStep};

    #[test]
    fn wraps_cleanly_at_16_and_32_steps() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.last_step = 32;
        pat.bass_last_step = 32;

        let mut seq = Sequencer::new();
        for _ in 0..(6_000 * 31 + 10) {
            seq.advance_sample(&pat, sr);
        }
        assert_eq!(seq.current_step(), 31);
        for _ in 0..6_000 {
            seq.advance_sample(&pat, sr);
        }
        assert_eq!(seq.current_step(), 0);
    }

    #[test]
    fn independent_bass_last_step_creates_polyrhythm() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.last_step = 16;
        pat.bass_last_step = 12;

        let mut seq = Sequencer::new();
        // Advance 12 steps -> rhythm at 12, bass wrapped back to 0!
        for _ in 0..(12 * 6_000) {
            seq.advance_sample(&pat, sr);
        }
        assert_eq!(seq.current_step(), 12);
        assert_eq!(seq.bass_step(), 0);
    }

    #[test]
    fn step_loop_loops_rhythm_while_bass_keeps_advancing() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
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
                seq.advance_sample(&pat, sr);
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
            let ev = seq.advance_sample(&pat, sr);
            assert!(ev.drum_triggers.iter().all(|t| t.is_none()));
            assert!(ev.bass_note_on.is_none());
        }
    }

    #[test]
    fn shuffle_shifts_odd_steps_while_preserving_pair_duration() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.shuffle = 0.25;
        pat.drum_steps[DrumTrack::Ch.index()][0].active = true;
        pat.drum_steps[DrumTrack::Ch.index()][1].active = true;
        pat.drum_steps[DrumTrack::Ch.index()][2].active = true;

        let mut seq = Sequencer::new();
        let mut hit_samples = Vec::new();
        for n in 0..13_000_u64 {
            let ev = seq.advance_sample(&pat, sr);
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
            let mut pat = Pattern::default();
            pat.bpm = 120.0;
            pat.drum_steps[DrumTrack::Sd.index()][0] = DrumStep {
                active: true,
                velocity: 0.9,
                accent: false,
                probability: 100,
                sub_step: mode,
            };

            let mut seq = Sequencer::new();
            let mut hits = 0;
            for _ in 0..6_000 {
                if seq.advance_sample(&pat, sr).drum_triggers[DrumTrack::Sd.index()].is_some() {
                    hits += 1;
                }
            }
            assert_eq!(hits, expected, "SubStepMode::{mode:?} should emit {expected} hits");
        }
    }

    #[test]
    fn bass_slide_holds_gate_across_step_boundary() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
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
            let ev = seq.advance_sample(&pat, sr);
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
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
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
            let ev = seq.advance_sample(&pat, sr);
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
}
