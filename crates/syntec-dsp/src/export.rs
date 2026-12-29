use std::collections::BTreeMap;
use std::io::Cursor;
use std::path::Path;

use crate::params::{
    ControlAllParams, EngineCommand, MasterDjParams, Pattern, PatternBank, PerformanceScene,
    ScaleLockParams,
};
use crate::song_studio::{SongArrangement, SongAudioBuffer};
use crate::SynthEngine;

/// Renders `bars` full 16-step bars (plus FX tail) into an in-memory 16-bit stereo PCM WAV buffer.
/// Used by both desktop file export and WebAssembly browser download.
pub fn export_pattern_to_wav_bytes(
    pattern: &Pattern,
    bars: u32,
    sample_rate: u32,
) -> Result<(Vec<u8>, usize), String> {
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
    let bar_seconds = (60.0 / bpm) * 4.0;
    let main_frames = (bar_seconds * bars as f32 * sr as f32).round() as usize;
    let tail_frames = (0.75 * sr as f32) as usize;

    let spec = hound::WavSpec {
        channels: 2,
        sample_rate: sr,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };

    let mut cursor = Cursor::new(Vec::with_capacity((main_frames + tail_frames) * 4 + 64));
    {
        let mut writer = hound::WavWriter::new(&mut cursor, spec)
            .map_err(|e| format!("Failed to initialize WAV writer: {e}"))?;

        for _ in 0..main_frames {
            let (l, r) = engine.process_frame();
            write_stereo_i16(&mut writer, l, r)?;
        }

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
            .map_err(|e| format!("Failed to finalize WAV stream: {e}"))?;
    }

    Ok((cursor.into_inner(), main_frames + tail_frames))
}

/// Offline deterministic WAV file renderer for exporting Syntec T-8 patterns to disk.
pub fn export_pattern_to_wav(
    pattern: &Pattern,
    bars: u32,
    sample_rate: u32,
    output_path: &Path,
) -> Result<usize, String> {
    let (bytes, frames) = export_pattern_to_wav_bytes(pattern, bars, sample_rate)?;
    std::fs::write(output_path, bytes)
        .map_err(|e| format!("Failed to write WAV file: {e}"))?;
    Ok(frames)
}

/// Renders an entire Song Studio arrangement (patterns, multi-layer audio clips, drops, and DJ FX)
/// into a 16-bit stereo PCM WAV byte buffer.
#[allow(clippy::too_many_arguments)]
pub fn export_song_to_wav_bytes(
    bank: &PatternBank,
    arrangement: &SongArrangement,
    buffers: &BTreeMap<u32, SongAudioBuffer>,
    master_dj: MasterDjParams,
    scene_a: PerformanceScene,
    scene_b: PerformanceScene,
    crossfader: f32,
    control_all: ControlAllParams,
    scale_lock: ScaleLockParams,
    sample_rate: u32,
) -> Result<(Vec<u8>, usize), String> {
    let sr = sample_rate.clamp(22_050, 96_000);
    let mut normalized = arrangement.clone().normalized();
    normalized.loop_enabled = false;
    let total_bars = normalized.total_bars.clamp(1, 128) as u32;

    let mut engine = SynthEngine::new(sr as f32);
    for (idx, pat) in bank.patterns.iter().enumerate() {
        engine.apply_command(EngineCommand::LoadPattern {
            index: idx,
            pattern: Box::new(pat.clone()),
        });
    }
    engine.apply_command(EngineCommand::SelectPattern {
        index: bank.active_pattern.min(bank.patterns.len().saturating_sub(1)),
    });
    engine.apply_command(EngineCommand::SetMasterDjParams { params: master_dj });
    engine.apply_command(EngineCommand::SetSceneA { scene: scene_a });
    engine.apply_command(EngineCommand::SetSceneB { scene: scene_b });
    engine.apply_command(EngineCommand::SetCrossfader {
        position: crossfader,
    });
    engine.apply_command(EngineCommand::SetControlAll {
        params: control_all,
    });
    engine.apply_command(EngineCommand::SetScaleLock { params: scale_lock });
    for (&buffer_id, buf) in buffers {
        engine.apply_command(EngineCommand::LoadSongBuffer {
            buffer_id,
            samples_l: buf.samples_l.clone(),
            samples_r: buf.samples_r.clone(),
        });
    }
    engine.apply_command(EngineCommand::SetSongArrangement {
        arrangement: Box::new(normalized),
    });
    engine.apply_command(EngineCommand::SetSongMode { enabled: true });
    engine.apply_command(EngineCommand::SeekSongBar { bar: 0 });
    engine.apply_command(EngineCommand::SetPlaying { playing: true });

    let bpm = bank.patterns[bank.active_pattern.min(bank.patterns.len().saturating_sub(1))]
        .bpm
        .clamp(40.0, 300.0);
    let bar_seconds = (60.0 / bpm) * 4.0;
    let main_frames = (bar_seconds * total_bars as f32 * sr as f32).round() as usize;
    let tail_frames = (1.0 * sr as f32) as usize;

    let spec = hound::WavSpec {
        channels: 2,
        sample_rate: sr,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };

    let mut cursor = Cursor::new(Vec::with_capacity((main_frames + tail_frames) * 4 + 64));
    {
        let mut writer = hound::WavWriter::new(&mut cursor, spec)
            .map_err(|e| format!("Failed to initialize WAV writer: {e}"))?;

        for _ in 0..main_frames {
            let (l, r) = engine.process_frame();
            write_stereo_i16(&mut writer, l, r)?;
        }

        engine.apply_command(EngineCommand::SetPlaying { playing: false });
        let fade_len = (0.20 * sr as f32) as usize;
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
            .map_err(|e| format!("Failed to finalize WAV stream: {e}"))?;
    }

    Ok((cursor.into_inner(), main_frames + tail_frames))
}

/// Offline deterministic WAV file renderer for exporting a full Song Studio arrangement to disk.
#[allow(clippy::too_many_arguments)]
pub fn export_song_to_wav(
    bank: &PatternBank,
    arrangement: &SongArrangement,
    buffers: &BTreeMap<u32, SongAudioBuffer>,
    master_dj: MasterDjParams,
    scene_a: PerformanceScene,
    scene_b: PerformanceScene,
    crossfader: f32,
    control_all: ControlAllParams,
    scale_lock: ScaleLockParams,
    sample_rate: u32,
    output_path: &Path,
) -> Result<usize, String> {
    let (bytes, frames) = export_song_to_wav_bytes(
        bank,
        arrangement,
        buffers,
        master_dj,
        scene_a,
        scene_b,
        crossfader,
        control_all,
        scale_lock,
        sample_rate,
    )?;
    std::fs::write(output_path, bytes)
        .map_err(|e| format!("Failed to write WAV file: {e}"))?;
    Ok(frames)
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

    #[test]
    fn exports_full_song_arrangement_with_audio_layers_and_drops() {
        use crate::song_studio::{
            SongAudioClip, SongAutomationAction, SongAutomationEvent, SongPatternClip,
        };

        let mut bank = PatternBank::default();
        bank.patterns[0].bpm = 120.0;
        bank.patterns[1].bpm = 120.0;

        let mut arr = SongArrangement::default();
        arr.total_bars = 2;
        arr.loop_enabled = false;
        arr.pattern_clips.push(SongPatternClip {
            id: 1,
            start_bar: 0.0,
            length_bars: 1.0,
            pattern_index: 0,
            muted: false,
            drum_mute_mask: 0,
            bass_muted: false,
            label: "Intro".to_string(),
        });
        arr.pattern_clips.push(SongPatternClip {
            id: 2,
            start_bar: 1.0,
            length_bars: 1.0,
            pattern_index: 1,
            muted: false,
            drum_mute_mask: 0,
            bass_muted: false,
            label: "Drop".to_string(),
        });
        arr.audio_clips.push(SongAudioClip {
            id: 10,
            track_index: 0,
            buffer_id: 99,
            start_bar: 0.0,
            length_bars: 2.0,
            gain: 0.7,
            muted: false,
            loop_buffer: true,
            label: "Layer 1".to_string(),
            playback_rate: 1.0,
            stretch_mode: crate::params::SamplePitchMode::Varispeed,
            source_bars: 2.0,
        });
        arr.automation_events.push(SongAutomationEvent {
            id: 5,
            bar: 1,
            beat: 0,
            duration_bars: 0.0,
            label: "Drop!".to_string(),
            action: SongAutomationAction::TriggerDropSnapback {
                release_fx: crate::params::ReleaseFx::EchoOut,
            },
        });

        let mut buffers = BTreeMap::new();
        buffers.insert(
            99,
            SongAudioBuffer {
                samples_l: vec![0.25; 48_000],
                samples_r: vec![0.25; 48_000],
            },
        );

        let (bytes, frames) = export_song_to_wav_bytes(
            &bank,
            &arr,
            &buffers,
            MasterDjParams::default(),
            PerformanceScene::default(),
            PerformanceScene::default(),
            0.0,
            ControlAllParams::default(),
            ScaleLockParams::default(),
            48_000,
        )
        .expect("export song wav");
        // 2 bars @ 120 BPM = 4.0s + 1.0s tail = 5.0s = 240,000 frames
        assert_eq!(frames, 240_000);
        assert!(bytes.len() > 900_000);

        let mut reader = hound::WavReader::new(Cursor::new(bytes)).expect("parse song wav");
        assert_eq!(reader.spec().channels, 2);
        assert_eq!(reader.spec().sample_rate, 48_000);
        let peak = reader
            .samples::<i16>()
            .map(|s| s.unwrap().unsigned_abs())
            .max()
            .unwrap_or(0);
        assert!(peak > 2_000, "Exported song WAV should be audible (peak={peak})");
    }

    #[test]
    fn exports_pattern_with_modern_synths_audible_in_wav() {
        let mut pat = Pattern::default();
        pat.bpm = 120.0;
        pat.chord_synth.muted = false;
        pat.lead_synth.muted = false;
        pat.chord_steps[0] = crate::params::SynthNoteStep {
            active: true,
            note: 60,
            velocity: 0.9,
            accent: true,
        };
        pat.lead_steps[4] = crate::params::SynthNoteStep {
            active: true,
            note: 72,
            velocity: 0.9,
            accent: false,
        };
        let (bytes, frames) =
            export_pattern_to_wav_bytes(&pat, 1, 48_000).expect("export modern synth wav");
        assert!(frames > 48_000);
        let mut reader = hound::WavReader::new(Cursor::new(bytes)).expect("parse wav");
        let peak = reader
            .samples::<i16>()
            .map(|s| s.unwrap().unsigned_abs())
            .max()
            .unwrap_or(0);
        assert!(
            peak > 1_500,
            "WAV export must render ChordSynth and LeadSynth audio (peak={peak})"
        );
    }
}
