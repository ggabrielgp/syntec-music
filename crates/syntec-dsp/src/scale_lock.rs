use crate::params::{MusicalScale, ScaleLockParams};

/// Pitch-class intervals relative to root for each supported musical scale.
pub fn scale_intervals(scale: MusicalScale) -> &'static [u8] {
    match scale {
        MusicalScale::Minor => &[0, 2, 3, 5, 7, 8, 10],
        MusicalScale::Phrygian => &[0, 1, 3, 5, 7, 8, 10],
        MusicalScale::Dorian => &[0, 2, 3, 5, 7, 9, 10],
        MusicalScale::HarmonicMinor => &[0, 2, 3, 5, 7, 8, 11],
        MusicalScale::MinorPentatonic => &[0, 3, 5, 7, 10],
        MusicalScale::Major => &[0, 2, 4, 5, 7, 9, 11],
        MusicalScale::Mixolydian => &[0, 2, 4, 5, 7, 9, 10],
        MusicalScale::Chromatic => &[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    }
}

/// Quantize a MIDI note to the active musical scale without modifying stored patterns.
/// Returns `note` verbatim when Scale Lock is disabled or Chromatic.
pub fn quantize_midi_note(note: u8, params: &ScaleLockParams) -> u8 {
    if !params.enabled || params.scale == MusicalScale::Chromatic {
        return note;
    }
    let target = note.clamp(12, 96);
    let root = params.root % 12;
    let intervals = scale_intervals(params.scale);
    let mut best = target;
    let mut best_dist = i16::MAX;
    for candidate in 12_u8..=96 {
        let rel = (candidate as i16 - root as i16).rem_euclid(12) as u8;
        if intervals.contains(&rel) {
            let dist = (candidate as i16 - target as i16).abs();
            // Iterating ascending with strict `<` breaks ties downward.
            if dist < best_dist {
                best_dist = dist;
                best = candidate;
            }
        }
    }
    best
}

/// Generate a 4-note musical chord voicing (root, 3rd, 5th, 7th) aligned to the given scale.
pub fn chord_notes_for_scale(root: u8, scale: MusicalScale, base_octave_midi: u8) -> [u8; 4] {
    let intervals = scale_intervals(scale);
    let r = (root % 12) as i16;
    let base = base_octave_midi as i16;
    let degrees: [usize; 4] = match intervals.len() {
        5 => [0, 1, 3, 4],
        12 => [0, 3, 7, 10],
        _ => [0, 2, 4, 6],
    };
    let mut notes = [0_u8; 4];
    for (i, &deg) in degrees.iter().enumerate() {
        let oct = (deg / intervals.len()) as i16;
        let semi = intervals[deg % intervals.len()] as i16 + oct * 12;
        notes[i] = (base + r + semi).clamp(12, 96) as u8;
    }
    notes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn disabled_or_chromatic_is_strict_noop() {
        let disabled = ScaleLockParams::default();
        for note in [0_u8, 11, 12, 37, 42, 60, 96, 127] {
            assert_eq!(quantize_midi_note(note, &disabled), note);
        }
        let chromatic = ScaleLockParams {
            enabled: true,
            root: 5,
            scale: MusicalScale::Chromatic,
        };
        for note in 0..=127_u8 {
            assert_eq!(quantize_midi_note(note, &chromatic), note);
        }
    }

    #[test]
    fn quantizes_to_nearest_scale_degree_and_breaks_ties_downward() {
        let c_minor = ScaleLockParams {
            enabled: true,
            root: 0,
            scale: MusicalScale::Minor,
        };
        // C minor pitch classes: 0, 2, 3, 5, 7, 8, 10
        assert_eq!(quantize_midi_note(36, &c_minor), 36); // C2 stays C2
        assert_eq!(quantize_midi_note(37, &c_minor), 36); // C#2 ties C2 vs D2 -> snaps down to C2
        assert_eq!(quantize_midi_note(40, &c_minor), 39); // E2 ties Eb2 vs F2 -> snaps down to Eb2
        assert_eq!(quantize_midi_note(42, &c_minor), 41); // F#2 ties F2 vs G2 -> snaps down to F2
        assert_eq!(quantize_midi_note(45, &c_minor), 44); // A2 ties Ab2 vs Bb2 -> snaps down to Ab2
        assert_eq!(quantize_midi_note(47, &c_minor), 46); // B2 ties Bb2 vs C3 -> snaps down to Bb2

        // Transposed root (A = 9) Minor: 9, 11, 0, 2, 4, 5, 7
        let a_minor = ScaleLockParams {
            enabled: true,
            root: 9,
            scale: MusicalScale::Minor,
        };
        assert_eq!(quantize_midi_note(45, &a_minor), 45); // A2 in scale
        assert_eq!(quantize_midi_note(46, &a_minor), 45); // Bb2 ties A2 vs B2 -> A2
        assert_eq!(quantize_midi_note(37, &a_minor), 36); // C#2 ties C2 vs D2 -> C2

        // Root wrapping beyond 11
        let wrapped = ScaleLockParams {
            enabled: true,
            root: 12,
            scale: MusicalScale::Major,
        };
        // C major: 0, 2, 4, 5, 7, 9, 11 -> Eb (39) ties D (38) and E (40) -> D (38)
        assert_eq!(quantize_midi_note(39, &wrapped), 38);

        // Out-of-range notes clamp cleanly inside 12..=96
        assert!(quantize_midi_note(0, &c_minor) >= 12);
        assert!(quantize_midi_note(127, &c_minor) <= 96);
    }

    #[test]
    fn exact_interval_sets_match_spec() {
        assert_eq!(scale_intervals(MusicalScale::Minor), &[0, 2, 3, 5, 7, 8, 10]);
        assert_eq!(scale_intervals(MusicalScale::Phrygian), &[0, 1, 3, 5, 7, 8, 10]);
        assert_eq!(scale_intervals(MusicalScale::Dorian), &[0, 2, 3, 5, 7, 9, 10]);
        assert_eq!(scale_intervals(MusicalScale::HarmonicMinor), &[0, 2, 3, 5, 7, 8, 11]);
        assert_eq!(scale_intervals(MusicalScale::MinorPentatonic), &[0, 3, 5, 7, 10]);
        assert_eq!(scale_intervals(MusicalScale::Major), &[0, 2, 4, 5, 7, 9, 11]);
        assert_eq!(scale_intervals(MusicalScale::Mixolydian), &[0, 2, 4, 5, 7, 9, 10]);
        assert_eq!(
            scale_intervals(MusicalScale::Chromatic),
            &[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
        );
    }

    #[test]
    fn chord_notes_stay_in_scale_and_bounds() {
        for scale in [
            MusicalScale::Minor,
            MusicalScale::Phrygian,
            MusicalScale::Dorian,
            MusicalScale::HarmonicMinor,
            MusicalScale::MinorPentatonic,
            MusicalScale::Major,
            MusicalScale::Mixolydian,
            MusicalScale::Chromatic,
        ] {
            let root = 5_u8;
            let chord = chord_notes_for_scale(root, scale, 48);
            let params = ScaleLockParams {
                enabled: true,
                root,
                scale,
            };
            assert!(chord[0] < chord[1] && chord[1] < chord[2] && chord[2] < chord[3]);
            for note in chord {
                assert!((12..=96).contains(&note));
                assert_eq!(quantize_midi_note(note, &params), note);
            }
        }
    }
}
