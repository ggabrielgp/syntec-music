use crate::params::{DrumTrack, Pattern, SubStepMode, MAX_STEPS, NUM_DRUM_TRACKS};

/// Fixed-capacity stack events emitted by the sequencer for a single audio sample (zero allocations).
#[derive(Debug, Clone, Copy, Default)]
pub struct SequencerEvents {
    /// Per-drum-track trigger: `Some((velocity, accent))`.
    pub drum_triggers: [Option<(f32, bool)>; NUM_DRUM_TRACKS],
    /// TB-303 bass note trigger: `Some((midi_note, accent, slide))`.
    pub bass_note_on: Option<(u8, bool, bool)>,
    /// True when the active bass note's gate expires.
    pub bass_note_off: bool,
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

/// Sample-accurate, allocation-free TR-REC 32-step sequencer supporting shuffle, sub-steps,
/// per-step probability, velocity/accent, TB-303 gate/legato slide, and live Step Loop.
#[derive(Debug, Clone)]
pub struct Sequencer {
    current_step: usize,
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
            current_step: 0,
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
        self.current_step = self.step_loop_start.unwrap_or(0);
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
        self.current_step
    }

    pub fn set_step_loop(&mut self, start: Option<usize>, length: usize) {
        self.step_loop_start = start.map(|s| s % MAX_STEPS);
        self.step_loop_len = length.clamp(1, MAX_STEPS);
        if let Some(s) = self.step_loop_start {
            if self.current_step < s || self.current_step >= s + self.step_loop_len {
                self.current_step = s;
            }
        }
    }

    fn compute_step_samples(step: usize, bpm: f32, shuffle: f32, sample_rate: f32) -> u64 {
        let base_sixteenth = (60.0 / bpm.clamp(40.0, 300.0) / 4.0) * sample_rate.max(8_000.0);
        let swing_offset = shuffle.clamp(-0.5, 0.5) * 0.66;
        let factor = if step % 2 == 0 {
            1.0 + swing_offset
        } else {
            1.0 - swing_offset
        };
        (base_sixteenth * factor).round().max(1.0) as u64
    }

    fn next_step_index(&self, pattern: &Pattern) -> usize {
        let last = pattern.last_step.clamp(1, MAX_STEPS);
        if let Some(loop_start) = self.step_loop_start {
            let start = loop_start % last;
            let len = self.step_loop_len.clamp(1, last);
            let rel = if self.current_step >= start {
                self.current_step - start
            } else {
                (self.current_step + last - start) % last
            };
            (start + ((rel + 1) % len)) % last
        } else {
            (self.current_step + 1) % last
        }
    }

    pub fn advance_sample(&mut self, pattern: &Pattern, sample_rate: f32) -> SequencerEvents {
        let mut events = SequencerEvents::default();
        let last = pattern.last_step.clamp(1, MAX_STEPS);
        if self.current_step >= last {
            self.current_step %= last;
        }

        if !self.step_initialized {
            self.step_initialized = true;
            self.sample_in_step = 0;
            self.current_step_len =
                Self::compute_step_samples(self.current_step, pattern.bpm, pattern.shuffle, sample_rate);

            // Schedule drum tracks + sub-steps for the entering step
            for track in DrumTrack::ALL {
                let idx = track.index();
                self.sub_steps[idx].clear();
                let st = pattern.drum_steps[idx][self.current_step];
                if st.active && self.rng.passes(st.probability) {
                    self.sub_steps[idx].schedule(
                        st.sub_step,
                        self.current_step_len,
                        st.velocity,
                        st.accent,
                    );
                }
            }

            // Evaluate TB-303 bass step
            let bass_st = pattern.bass_steps[self.current_step];
            let next_idx = self.next_step_index(pattern);
            let next_bass_active = pattern.bass_steps[next_idx].active;

            if bass_st.active && self.rng.passes(bass_st.probability) {
                events.bass_note_on = Some((bass_st.note, bass_st.accent, bass_st.slide));
                self.bass_gate_active = true;
                // Authentic TB-303 slide: hold gate into the next step when slide is active
                if bass_st.slide && next_bass_active {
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
            self.current_step = self.next_step_index(pattern);
            self.step_initialized = false;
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
        pat.bpm = 120.0; // 6000 samples per 16th step
        pat.last_step = 32;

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
    fn shuffle_shifts_odd_steps_while_preserving_pair_duration() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0; // straight 16th = 6000 samples, pair = 12000 samples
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
        // Step 1 delayed beyond 6000 samples
        assert!(hit_samples[1] > 6_500, "odd step should be delayed, got {}", hit_samples[1]);
        // Step 2 lands back at 12000 samples (within +-1 sample rounding)
        assert!((hit_samples[2] as i64 - 12_000).abs() <= 1, "pair duration must be preserved, got {}", hit_samples[2]);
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
            pat.bpm = 120.0; // 6000 samples per step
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
    fn probability_zero_never_fires_and_hundred_always_fires() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.last_step = 4;
        pat.drum_steps[DrumTrack::Bd.index()][0] = DrumStep {
            active: true,
            probability: 0,
            ..DrumStep::default()
        };
        pat.drum_steps[DrumTrack::Sd.index()][0] = DrumStep {
            active: true,
            probability: 100,
            ..DrumStep::default()
        };
        pat.drum_steps[DrumTrack::Hc.index()][0] = DrumStep {
            active: true,
            probability: 50,
            ..DrumStep::default()
        };

        let mut seq = Sequencer::new();
        let (mut bd_hits, mut sd_hits, mut hc_hits) = (0, 0, 0);
        // 40 cycles of 4 steps = 40 * 4 * 6000 samples
        for _ in 0..(40 * 4 * 6_000) {
            let ev = seq.advance_sample(&pat, sr);
            if ev.drum_triggers[DrumTrack::Bd.index()].is_some() { bd_hits += 1; }
            if ev.drum_triggers[DrumTrack::Sd.index()].is_some() { sd_hits += 1; }
            if ev.drum_triggers[DrumTrack::Hc.index()].is_some() { hc_hits += 1; }
        }
        assert_eq!(bd_hits, 0);
        assert_eq!(sd_hits, 40);
        assert!(hc_hits > 8 && hc_hits < 32, "50% probability over 40 cycles should be intermediate, got {hc_hits}");
    }

    #[test]
    fn step_loop_restricts_playback_to_selected_window() {
        let sr = 48_000.0;
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.last_step = 16;

        let mut seq = Sequencer::new();
        seq.set_step_loop(Some(4), 2); // loops steps 4 and 5 only
        let mut visited = Vec::new();
        for step_idx in 0..6 {
            visited.push(seq.current_step());
            for _ in 0..6_000 {
                seq.advance_sample(&pat, sr);
            }
            let _ = step_idx;
        }
        assert_eq!(visited, vec![4, 5, 4, 5, 4, 5]);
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
        };
        pat.bass_steps[1] = BassStep {
            active: true,
            note: 48,
            accent: true,
            slide: false,
            probability: 100,
            gate: 0.5,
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
        assert_eq!(offs_in_step0, 0, "slide step should hold gate without emitting note_off");
        assert_eq!(offs_in_step1, 1, "non-slide step 1 should emit note_off at gate end");
    }
}
