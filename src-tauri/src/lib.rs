mod audio;
mod storage;

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use audio::AudioHost;
use syntec_dsp::{
    export_pattern_to_wav, export_song_to_wav_bytes, ControlAllParams, EngineCommand, FxSeqStep,
    MasterDjParams, PatternBank, PerformanceScene, ScaleLockParams, SongArrangement,
    SongAudioBuffer, StepMotion, TelemetrySnapshot, MAX_STEPS,
};
use tauri::{Manager, State};

#[derive(Default)]
struct SongMirrorState {
    arrangement: SongArrangement,
    buffers: BTreeMap<u32, SongAudioBuffer>,
    master_dj: MasterDjParams,
    scene_a: PerformanceScene,
    scene_b: PerformanceScene,
    crossfader: f32,
    control_all: ControlAllParams,
    scale_lock: ScaleLockParams,
}

struct AppState {
    audio: Mutex<AudioHost>,
    bank: Mutex<PatternBank>,
    song: Mutex<SongMirrorState>,
    bank_path: PathBuf,
}

fn sync_captured_buffers(state: &AppState) {
    let drained = match state.audio.lock() {
        Ok(audio) => audio.drain_captured_buffers(),
        Err(_) => return,
    };
    if drained.is_empty() {
        return;
    }
    if let Ok(mut guard) = state.song.lock() {
        for (id, buf) in drained {
            guard.buffers.insert(id, buf);
        }
    }
}

fn mirror_command_to_song(song: &mut SongMirrorState, cmd: &EngineCommand) {
    match cmd {
        EngineCommand::SetSongArrangement { arrangement } => {
            song.arrangement = (**arrangement).clone().normalized();
        }
        EngineCommand::LoadSongBuffer {
            buffer_id,
            samples_l,
            samples_r,
        } => {
            let len = samples_l.len().min(samples_r.len());
            if len == 0 {
                song.buffers.remove(buffer_id);
            } else {
                song.buffers.insert(
                    *buffer_id,
                    SongAudioBuffer {
                        samples_l: samples_l[..len].to_vec(),
                        samples_r: samples_r[..len].to_vec(),
                    },
                );
            }
        }
        EngineCommand::RemoveSongBuffer { buffer_id } => {
            song.buffers.remove(buffer_id);
        }
        EngineCommand::SetMasterDjParams { params } => {
            song.master_dj = *params;
        }
        EngineCommand::SetPunchInFx { fx } => {
            song.master_dj.punch_in = *fx;
        }
        EngineCommand::SetPunchInXy { x, y } => {
            song.master_dj.punch_in_x = x.clamp(0.0, 1.0);
            song.master_dj.punch_in_y = y.clamp(0.0, 1.0);
        }
        EngineCommand::SetPunchInHold { hold } => {
            song.master_dj.punch_in_hold = *hold;
        }
        EngineCommand::ResetMasterDj => {
            song.master_dj = MasterDjParams::default();
        }
        EngineCommand::SetSceneA { scene } => {
            song.scene_a = scene.clamped();
        }
        EngineCommand::SetSceneB { scene } => {
            song.scene_b = scene.clamped();
        }
        EngineCommand::SetCrossfader { position } => {
            song.crossfader = position.clamp(0.0, 1.0);
        }
        EngineCommand::SetControlAll { params } => {
            song.control_all = params.clamped();
        }
        EngineCommand::SetScaleLock { params } => {
            song.scale_lock = params.clamped();
        }
        _ => {}
    }
}

fn mirror_command_to_bank(bank: &mut PatternBank, cmd: &EngineCommand) {
    let active = bank.active_pattern;
    match cmd {
        EngineCommand::SetBpm { bpm } => {
            bank.patterns[active].bpm = syntec_dsp::quantize_bpm(*bpm);
        }
        EngineCommand::SetShuffle { shuffle } => {
            bank.patterns[active].shuffle = shuffle.clamp(-0.5, 0.5);
        }
        EngineCommand::SetBassTranspose { semitones } => {
            bank.patterns[active].bass_transpose = (*semitones).clamp(-12, 12);
        }
        EngineCommand::SetRhythmScale { scale } => {
            bank.patterns[active].rhythm_scale = *scale;
        }
        EngineCommand::SetBassTriplet { enabled } => {
            bank.patterns[active].bass_triplet = *enabled;
        }
        EngineCommand::SetPatternSync { mode } => {
            bank.patterns[active].pattern_sync = *mode;
        }
        EngineCommand::ShiftPattern { scope, steps } => {
            bank.patterns[active].shift_scope(*scope, *steps as i32);
        }
        EngineCommand::ShiftTrackSteps { track, steps } => {
            bank.patterns[active].shift_track_steps(*track, *steps);
        }
        EngineCommand::CopyPattern { dest, scope } => {
            if *dest < bank.patterns.len() {
                let src = bank.patterns[active].clone();
                bank.patterns[*dest].copy_scope_from(&src, *scope);
            }
        }
        EngineCommand::ReloadPattern { scope } => {
            let _ = scope;
        }
        EngineCommand::CommitBank => {}
        EngineCommand::SetLastStep { last_step } => {
            let next = (*last_step).clamp(1, MAX_STEPS);
            let prev = bank.patterns[active].last_step;
            bank.patterns[active].last_step = next;
            bank.patterns[active].maybe_autocopy_second_page(prev, next, false);
        }
        EngineCommand::SetBassLastStep { last_step } => {
            let next = (*last_step).clamp(1, MAX_STEPS);
            let prev = bank.patterns[active].bass_last_step;
            bank.patterns[active].bass_last_step = next;
            bank.patterns[active].maybe_autocopy_second_page(prev, next, true);
        }
        EngineCommand::SetFillPattern { pattern_index } => {
            bank.patterns[active].fill_pattern = *pattern_index;
        }
        EngineCommand::SetPatternChain { chain } => {
            bank.chain = chain.clone();
        }
        EngineCommand::SetMasterProbability { probability } => {
            bank.patterns[active].fx.master_probability = (*probability).min(100);
        }
        EngineCommand::SetMotionEnabled { enabled } => {
            bank.patterns[active].motion_enabled = *enabled;
        }
        EngineCommand::SetMotionStep { step, param, value } => {
            if *step < MAX_STEPS {
                bank.patterns[active].motion_steps[*step].set(*param, *value);
            }
        }
        EngineCommand::ClearMotion => {
            bank.patterns[active].motion_steps = [StepMotion::default(); MAX_STEPS];
        }
        EngineCommand::SetFxSeqEnabled { enabled } => {
            bank.patterns[active].fx_seq_enabled = *enabled;
        }
        EngineCommand::SetFxSeqStep { step, value } => {
            if *step < MAX_STEPS {
                bank.patterns[active].fx_steps[*step] = FxSeqStep {
                    punch_in: value.punch_in,
                    x: value.x.clamp(0.0, 1.0),
                    y: value.y.clamp(0.0, 1.0),
                };
            }
        }
        EngineCommand::ClearFxSeq => {
            bank.patterns[active].fx_steps = [FxSeqStep::default(); MAX_STEPS];
        }
        EngineCommand::SetChordSynthParams { params } => {
            bank.patterns[active].chord_synth = params.clamped();
        }
        EngineCommand::SetChordStep { step, value } => {
            if *step < MAX_STEPS {
                bank.patterns[active].chord_steps[*step] = value.clamped();
            }
        }
        EngineCommand::SetLeadSynthParams { params } => {
            bank.patterns[active].lead_synth = params.clamped();
        }
        EngineCommand::SetLeadStep { step, value } => {
            if *step < MAX_STEPS {
                bank.patterns[active].lead_steps[*step] = value.clamped();
            }
        }
        EngineCommand::ClearModernSynths => {
            bank.patterns[active].chord_steps = [syntec_dsp::SynthNoteStep::default(); MAX_STEPS];
            bank.patterns[active].lead_steps = [syntec_dsp::SynthNoteStep::default(); MAX_STEPS];
        }
        EngineCommand::SelectPattern { index } => {
            if *index < bank.patterns.len() {
                bank.active_pattern = *index;
            }
        }
        EngineCommand::LoadPattern { index, pattern } => {
            if *index < bank.patterns.len() {
                bank.patterns[*index] = (**pattern).clone();
            }
        }
        EngineCommand::SetDrumStep { track, step, value } => {
            if *step < MAX_STEPS {
                bank.patterns[active].drum_steps[track.index()][*step] = *value;
            }
        }
        EngineCommand::SetRhythmAccentStep { step, accent } => {
            if *step < MAX_STEPS {
                let pat = &mut bank.patterns[active];
                if pat.rhythm_accent_steps.len() < MAX_STEPS {
                    pat.rhythm_accent_steps.resize(MAX_STEPS, false);
                }
                pat.rhythm_accent_steps[*step] = *accent;
            }
        }
        EngineCommand::SetBassStep { step, value } => {
            if *step < MAX_STEPS {
                bank.patterns[active].bass_steps[*step] = *value;
            }
        }
        EngineCommand::SetDrumVoice { track, params } => {
            bank.patterns[active].kit.voices[track.index()] = *params;
        }
        EngineCommand::SetDrumVoiceDrift { track, drift } => {
            bank.patterns[active].kit.voices[track.index()].drift = drift.clamp(0.0, 1.0);
        }
        EngineCommand::SetKitMorph { morph } => {
            bank.patterns[active].kit.kit_morph = morph.clamp(0.0, 1.0);
        }
        EngineCommand::SetKitParams { params } => {
            bank.patterns[active].kit = params.clone();
        }
        EngineCommand::SetBassParams { params } => {
            bank.patterns[active].bass = *params;
        }
        EngineCommand::SetFxParams { params } => {
            bank.patterns[active].fx = *params;
        }
        EngineCommand::SetPlaying { .. }
        | EngineCommand::SetStepLoop { .. }
        | EngineCommand::TriggerFill
        | EngineCommand::TriggerDrum { .. }
        | EngineCommand::TriggerBassNote { .. }
        | EngineCommand::ReleaseBassNote
        | EngineCommand::TriggerChordPreview { .. }
        | EngineCommand::TriggerLeadPreview { .. }
        | EngineCommand::LoadMixIn { .. }
        | EngineCommand::SetMixInPlaying { .. }
        | EngineCommand::ClearMixIn
        | EngineCommand::SetMasterDjParams { .. }
        | EngineCommand::SetPunchInFx { .. }
        | EngineCommand::SetPunchInXy { .. }
        | EngineCommand::SetPunchInHold { .. }
        | EngineCommand::TriggerReleaseFx { .. }
        | EngineCommand::ResetMasterDj
        | EngineCommand::SetSceneA { .. }
        | EngineCommand::SetSceneB { .. }
        | EngineCommand::SetCrossfader { .. }
        | EngineCommand::SetControlAll { .. }
        | EngineCommand::ArmDropSnapback { .. }
        | EngineCommand::CancelDropSnapback
        | EngineCommand::SetTransitionLooper { .. }
        | EngineCommand::ToggleTransitionFreeze { .. }
        | EngineCommand::SetScaleLock { .. }
        | EngineCommand::LoadLoopSlot { .. }
        | EngineCommand::LoadBuiltinLoopSlot { .. }
        | EngineCommand::SetLoopSlotParams { .. }
        | EngineCommand::TriggerLoopSlot { .. }
        | EngineCommand::StopLoopSlot { .. }
        | EngineCommand::ClearLoopSlot { .. }
        | EngineCommand::TriggerSlotPitchNote { .. }
        | EngineCommand::ReleaseSlotPitchNote { .. }
        | EngineCommand::ArmSlotResample { .. }
        | EngineCommand::CancelSlotResample
        | EngineCommand::SetSongMode { .. }
        | EngineCommand::SetSongArrangement { .. }
        | EngineCommand::SeekSongBar { .. }
        | EngineCommand::SeekSongPosition { .. }
        | EngineCommand::LoadSongBuffer { .. }
        | EngineCommand::RemoveSongBuffer { .. }
        | EngineCommand::ArmSongCapture { .. }
        | EngineCommand::CancelSongCapture
        | EngineCommand::FinishSongCaptureEarly => {}
    }
}

#[tauri::command]
fn get_bank(state: State<'_, AppState>) -> Result<PatternBank, String> {
    let guard = state
        .bank
        .lock()
        .map_err(|_| "Pattern bank lock poisoned".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
fn send_command(state: State<'_, AppState>, cmd: EngineCommand) -> Result<(), String> {
    {
        let mut guard = state
            .bank
            .lock()
            .map_err(|_| "Pattern bank lock poisoned".to_string())?;
        mirror_command_to_bank(&mut guard, &cmd);
    }
    {
        if let Ok(mut song_guard) = state.song.lock() {
            mirror_command_to_song(&mut song_guard, &cmd);
        }
    }
    let audio = state
        .audio
        .lock()
        .map_err(|_| "Audio host lock poisoned".to_string())?;
    audio.push_command(cmd)
}

#[tauri::command]
fn get_telemetry(state: State<'_, AppState>) -> TelemetrySnapshot {
    state
        .audio
        .lock()
        .map(|audio| audio.telemetry())
        .unwrap_or_default()
}

#[tauri::command]
fn list_audio_output_devices() -> Vec<String> {
    AudioHost::list_output_devices()
}

#[tauri::command]
fn get_audio_output_device(state: State<'_, AppState>) -> Result<String, String> {
    let audio = state
        .audio
        .lock()
        .map_err(|_| "Audio host lock poisoned".to_string())?;
    Ok(audio.device_name().to_string())
}

#[tauri::command]
fn set_audio_output_device(
    state: State<'_, AppState>,
    device_name: String,
) -> Result<String, String> {
    sync_captured_buffers(&state);

    let bank = state
        .bank
        .lock()
        .map_err(|_| "Pattern bank lock poisoned".to_string())?
        .clone();

    let (arrangement, buffers, master_dj, scene_a, scene_b, crossfader, control_all, scale_lock) = {
        let song = state
            .song
            .lock()
            .map_err(|_| "Song state lock poisoned".to_string())?;
        (
            song.arrangement.clone(),
            song.buffers.clone(),
            song.master_dj,
            song.scene_a,
            song.scene_b,
            song.crossfader,
            song.control_all,
            song.scale_lock,
        )
    };

    let (was_playing, was_song_mode) = state
        .audio
        .lock()
        .map(|audio| {
            let t = audio.telemetry();
            (t.playing, t.song_mode)
        })
        .unwrap_or((false, false));

    let preferred = if device_name.trim().is_empty() {
        None
    } else {
        Some(device_name.as_str())
    };
    let new_audio = AudioHost::start_with_device(&bank, preferred)?;

    for (buffer_id, buf) in buffers {
        new_audio.push_command(EngineCommand::LoadSongBuffer {
            buffer_id,
            samples_l: buf.samples_l,
            samples_r: buf.samples_r,
        })?;
    }
    new_audio.push_command(EngineCommand::SetSongArrangement {
        arrangement: Box::new(arrangement),
    })?;
    new_audio.push_command(EngineCommand::SetMasterDjParams { params: master_dj })?;
    new_audio.push_command(EngineCommand::SetSceneA { scene: scene_a })?;
    new_audio.push_command(EngineCommand::SetSceneB { scene: scene_b })?;
    new_audio.push_command(EngineCommand::SetCrossfader {
        position: crossfader,
    })?;
    new_audio.push_command(EngineCommand::SetControlAll {
        params: control_all,
    })?;
    new_audio.push_command(EngineCommand::SetScaleLock { params: scale_lock })?;
    if was_song_mode {
        new_audio.push_command(EngineCommand::SetSongMode { enabled: true })?;
    }
    if was_playing {
        new_audio.push_command(EngineCommand::SetPlaying { playing: true })?;
    }

    let active_name = new_audio.device_name().to_string();
    let mut audio_guard = state
        .audio
        .lock()
        .map_err(|_| "Audio host lock poisoned".to_string())?;
    *audio_guard = new_audio;

    Ok(active_name)
}

#[tauri::command]
fn save_bank(state: State<'_, AppState>) -> Result<String, String> {
    let guard = state
        .bank
        .lock()
        .map_err(|_| "Pattern bank lock poisoned".to_string())?;
    storage::save_bank(&state.bank_path, &guard)?;
    Ok(state.bank_path.display().to_string())
}

#[tauri::command]
fn reset_factory_bank(state: State<'_, AppState>) -> Result<PatternBank, String> {
    let fresh = PatternBank::default();
    {
        let audio = state
            .audio
            .lock()
            .map_err(|_| "Audio host lock poisoned".to_string())?;
        for (idx, pattern) in fresh.patterns.iter().enumerate() {
            audio.push_command(EngineCommand::LoadPattern {
                index: idx,
                pattern: Box::new(pattern.clone()),
            })?;
        }
        audio.push_command(EngineCommand::SelectPattern {
            index: fresh.active_pattern,
        })?;
    }
    {
        let mut guard = state
            .bank
            .lock()
            .map_err(|_| "Pattern bank lock poisoned".to_string())?;
        *guard = fresh.clone();
    }
    Ok(fresh)
}

#[tauri::command]
fn get_sample_rate(state: State<'_, AppState>) -> f32 {
    state
        .audio
        .lock()
        .map(|audio| audio.sample_rate())
        .unwrap_or(48_000.0)
}

#[tauri::command]
fn export_wav(state: State<'_, AppState>, path: String, bars: u32) -> Result<String, String> {
    let pattern = {
        let guard = state
            .bank
            .lock()
            .map_err(|_| "Pattern bank lock poisoned".to_string())?;
        guard.patterns[guard.active_pattern].clone()
    };
    let sr = state
        .audio
        .lock()
        .map(|audio| audio.sample_rate().round() as u32)
        .unwrap_or(48_000);
    let out_path = PathBuf::from(&path);
    let frames = export_pattern_to_wav(&pattern, bars, sr, &out_path)?;
    Ok(format!("Exported {} frames ({} bars) to {}", frames, bars, out_path.display()))
}

#[tauri::command]
fn load_mix_in_wav(state: State<'_, AppState>, path: String) -> Result<String, String> {
    let mut reader = hound::WavReader::open(&path)
        .map_err(|e| format!("Failed to open WAV file: {e}"))?;
    let spec = reader.spec();
    let channels = spec.channels.max(1) as usize;
    let src_sr = spec.sample_rate as f32;
    let dst_sr = state
        .audio
        .lock()
        .map(|audio| audio.sample_rate())
        .unwrap_or(48_000.0);

    let raw_interleaved: Vec<f32> = match spec.sample_format {
        hound::SampleFormat::Float => reader
            .samples::<f32>()
            .filter_map(Result::ok)
            .collect(),
        hound::SampleFormat::Int => {
            let max_val = ((1_i64 << (spec.bits_per_sample.saturating_sub(1))) - 1).max(1) as f32;
            reader
                .samples::<i32>()
                .filter_map(Result::ok)
                .map(|s| s as f32 / max_val)
                .collect()
        }
    };

    let src_frames = raw_interleaved.len() / channels;
    if src_frames == 0 {
        return Err("WAV file contains no audio frames".to_string());
    }

    let ratio = src_sr / dst_sr;
    let dst_frames = ((src_frames as f32 / ratio).round() as usize).min((dst_sr * 120.0) as usize);
    let mut left = Vec::with_capacity(dst_frames);
    let mut right = Vec::with_capacity(dst_frames);

    for i in 0..dst_frames {
        let src_pos = (i as f32 * ratio) as usize;
        let f_idx = src_pos.min(src_frames - 1) * channels;
        let l = raw_interleaved[f_idx];
        let r = if channels >= 2 { raw_interleaved[f_idx + 1] } else { l };
        left.push(l);
        right.push(r);
    }

    state
        .audio
        .lock()
        .map_err(|_| "Audio host lock poisoned".to_string())?
        .push_command(EngineCommand::LoadMixIn {
            samples_l: left,
            samples_r: right,
            looping: true,
        })?;

    Ok(format!("Loaded MIX IN ({:.1}s loop)", dst_frames as f32 / dst_sr))
}

#[tauri::command]
fn get_song_buffer_waveform(
    state: State<'_, AppState>,
    buffer_id: u32,
    bins: usize,
) -> Result<Vec<f32>, String> {
    sync_captured_buffers(&state);
    let guard = state
        .song
        .lock()
        .map_err(|_| "Song state lock poisoned".to_string())?;
    let Some(buf) = guard.buffers.get(&buffer_id) else {
        return Ok(Vec::new());
    };
    let len = buf.samples_l.len().min(buf.samples_r.len());
    let safe_bins = bins.clamp(8, 256);
    if len == 0 {
        return Ok(Vec::new());
    }
    let mut peaks = vec![0.0_f32; safe_bins];
    let mut global_max = 0.0_f32;
    for (i, peak) in peaks.iter_mut().enumerate() {
        let start = (i * len) / safe_bins;
        let end = (((i + 1) * len) / safe_bins).max(start + 1).min(len);
        let mut local_max = 0.0_f32;
        for idx in start..end {
            let amp = buf.samples_l[idx].abs().max(buf.samples_r[idx].abs());
            if amp > local_max {
                local_max = amp;
            }
        }
        *peak = local_max;
        if local_max > global_max {
            global_max = local_max;
        }
    }
    if global_max > 1.0e-6 {
        for p in &mut peaks {
            *p = (*p / global_max).clamp(0.0, 1.0);
        }
    }
    Ok(peaks)
}

#[tauri::command]
fn get_song_buffer_pcm(
    state: State<'_, AppState>,
    buffer_id: u32,
) -> Result<(Vec<f32>, Vec<f32>), String> {
    sync_captured_buffers(&state);
    let guard = state
        .song
        .lock()
        .map_err(|_| "Song state lock poisoned".to_string())?;
    let Some(buf) = guard.buffers.get(&buffer_id) else {
        return Ok((Vec::new(), Vec::new()));
    };
    Ok((buf.samples_l.clone(), buf.samples_r.clone()))
}

#[tauri::command]
fn export_song_wav(state: State<'_, AppState>) -> Result<Vec<u8>, String> {
    sync_captured_buffers(&state);
    let bank = state
        .bank
        .lock()
        .map_err(|_| "Pattern bank lock poisoned".to_string())?
        .clone();
    let song = state
        .song
        .lock()
        .map_err(|_| "Song state lock poisoned".to_string())?;
    let sr = state
        .audio
        .lock()
        .map(|audio| audio.sample_rate().round() as u32)
        .unwrap_or(48_000);
    let (bytes, _) = export_song_to_wav_bytes(
        &bank,
        &song.arrangement,
        &song.buffers,
        song.master_dj,
        song.scene_a,
        song.scene_b,
        song.crossfader,
        song.control_all,
        song.scale_lock,
        sr,
    )?;
    Ok(bytes)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let bank_path = storage::default_bank_path(&app_dir);
            let initial_bank = storage::load_bank(&bank_path);
            let audio = AudioHost::start(&initial_bank)?;

            app.manage(AppState {
                audio: Mutex::new(audio),
                bank: Mutex::new(initial_bank),
                song: Mutex::new(SongMirrorState::default()),
                bank_path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_bank,
            send_command,
            get_telemetry,
            list_audio_output_devices,
            get_audio_output_device,
            set_audio_output_device,
            save_bank,
            reset_factory_bank,
            get_sample_rate,
            export_wav,
            load_mix_in_wav,
            get_song_buffer_waveform,
            get_song_buffer_pcm,
            export_song_wav
        ])
        .run(tauri::generate_context!())
        .expect("error while running syntec-music tauri application");
}
