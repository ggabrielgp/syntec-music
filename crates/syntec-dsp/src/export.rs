use std::path::Path;

use crate::params::{EngineCommand, Pattern};
use crate::SynthEngine;

/// Offline deterministic WAV renderer for exporting Syntec T-8 patterns.
/// Renders `bars` full 16-step bars (plus a short reverb/delay tail) as 16-bit stereo PCM WAV.
pub fn export_pattern_to_wav(
    pattern: &Pattern,
    bars: u32,
    sample_rate: u32,
    output_path: &Path,
) -> Result<usize, String> {
    let sr = sample_rate.clamp(22_050, 96_000);
    let bars = bars.clamp(1, 32);

    let mut engine = SynthEngine::new(sr as f32);
    engine.apply_command(EngineCommand::LoadPattern {
        index: 0,
        pattern: Box::new(pattern.clone()),
    });
    engine.apply_command(EngineCommand::SelectPattern { index: 0 });
    engine.apply_command(EngineCommand::SetPlaying { playing: true });

    let bpm = pattern.bpm.clamp(40.0, 300.0);
    let bar_seconds = (60.0 / bpm) * 4.0; // 4 quarter notes = 16 sixteenth steps per bar
    let main_frames = (bar_seconds * bars as f32 * sr as f32).round() as usize;
    // Add 0.75s tail for clean delay/reverb decay fadeout
    let tail_frames = (0.75 * sr as f32) as usize;

    let spec = hound::WavSpec {
        channels: 2,
        sample_rate: sr,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };

    let mut writer = hound::WavWriter::create(output_path, spec)
        .map_err(|e| format!("Failed to create WAV file: {e}"))?;

    for _ in 0..main_frames {
        let (l, r) = engine.process_frame();
        write_stereo_i16(&mut writer, l, r)?;
    }

    // Stop sequencer and render FX tail with gentle fadeout on last 150ms
    engine.apply_command(EngineCommand::SetPlaying { playing: false });
    let fade_len = (0.15 * sr as f32) as usize;
    for i in 0..tail_frames {
        let (mut l, mut r) = engine.process_frame();
        if i + fade_len >= tail_frames {
            let rem = (tail_frames - i) as f32 / fade_len.max(1) as f32;
            l *= rem;
            r *= rem;
        }
        write_stereo_i16(&mut writer, l, r)?;
    }

    writer
        .finalize()
        .map_err(|e| format!("Failed to finalize WAV file: {e}"))?;

    Ok(main_frames + tail_frames)
}

#[inline]
fn write_stereo_i16<W: std::io::Write + std::io::Seek>(
    writer: &mut hound::WavWriter<W>,
    l: f32,
    r: f32,
) -> Result<(), String> {
    let li = (l.clamp(-1.0, 1.0) * i16::MAX as f32).round() as i16;
    let ri = (r.clamp(-1.0, 1.0) * i16::MAX as f32).round() as i16;
    writer
        .write_sample(li)
        .and_then(|_| writer.write_sample(ri))
        .map_err(|e| format!("Failed writing WAV sample: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_valid_non_silent_stereo_wav_file() {
        let pat = Pattern::factory_acid_house();
        let tmp_path = std::env::temp_dir().join("syntec_t8_test_export.wav");
        let frames = export_pattern_to_wav(&pat, 1, 48_000, &tmp_path).expect("export wav");
        assert!(frames > 48_000);

        let mut reader = hound::WavReader::open(&tmp_path).expect("read exported wav");
        let spec = reader.spec();
        assert_eq!(spec.channels, 2);
        assert_eq!(spec.sample_rate, 48_000);
        assert_eq!(spec.bits_per_sample, 16);

        let samples: Vec<i16> = reader.samples::<i16>().map(|s| s.unwrap()).collect();
        assert_eq!(samples.len(), frames * 2);
        let peak = samples.iter().map(|&s| s.unsigned_abs()).max().unwrap_or(0);
        assert!(peak > 2_000, "Exported Acid 303 pattern should be clearly audible, peak={peak}");

        let _ = std::fs::remove_file(&tmp_path);
    }
}
