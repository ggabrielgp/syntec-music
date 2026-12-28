mod audio;
mod storage;

use std::path::PathBuf;
use std::sync::Mutex;

use audio::AudioHost;
use syntec_dsp::{
    export_pattern_to_wav, EngineCommand, PatternBank, StepMotion, TelemetrySnapshot, MAX_STEPS,
};
use tauri::{Manager, State};

struct AppState {
    audio: AudioHost,
    bank: Mutex<PatternBank>,
    bank_path: PathBuf,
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
        | EngineCommand::LoadMixIn { .. }
        | EngineCommand::SetMixInPlaying { .. }
        | EngineCommand::ClearMixIn
        | EngineCommand::SetMasterDjParams { .. }
        | EngineCommand::SetPunchInFx { .. }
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
        | EngineCommand::LoadSongBuffer { .. }
        | EngineCommand::RemoveSongBuffer { .. }
        | EngineCommand::ArmSongCapture { .. }
        | EngineCommand::CancelSongCapture => {}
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
    state.audio.push_command(cmd)
}

#[tauri::command]
fn get_telemetry(state: State<'_, AppState>) -> TelemetrySnapshot {
    state.audio.telemetry()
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
    for (idx, pattern) in fresh.patterns.iter().enumerate() {
        state.audio.push_command(EngineCommand::LoadPattern {
            index: idx,
            pattern: Box::new(pattern.clone()),
        })?;
    }
    state.audio.push_command(EngineCommand::SelectPattern {
        index: fresh.active_pattern,
    })?;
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
    state.audio.sample_rate()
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
    let sr = state.audio.sample_rate().round() as u32;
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
    let dst_sr = state.audio.sample_rate();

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

    state.audio.push_command(EngineCommand::LoadMixIn {
        samples_l: left,
        samples_r: right,
        looping: true,
    })?;

    Ok(format!("Loaded MIX IN ({:.1}s loop)", dst_frames as f32 / dst_sr))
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
                audio,
                bank: Mutex::new(initial_bank),
                bank_path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_bank,
            send_command,
            get_telemetry,
            save_bank,
            reset_factory_bank,
            get_sample_rate,
            export_wav,
            load_mix_in_wav
        ])
        .run(tauri::generate_context!())
        .expect("error while running syntec-music tauri application");
}
