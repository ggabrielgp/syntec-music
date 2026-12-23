mod audio;
mod storage;

use std::path::PathBuf;
use std::sync::Mutex;

use audio::AudioHost;
use syntec_dsp::{export_pattern_to_wav, EngineCommand, PatternBank, TelemetrySnapshot, MAX_STEPS};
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
            bank.patterns[active].bpm = bpm.clamp(40.0, 300.0);
        }
        EngineCommand::SetShuffle { shuffle } => {
            bank.patterns[active].shuffle = shuffle.clamp(-0.5, 0.5);
        }
        EngineCommand::SetLastStep { last_step } => {
            bank.patterns[active].last_step = (*last_step).clamp(1, MAX_STEPS);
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
        EngineCommand::SetBassStep { step, value } => {
            if *step < MAX_STEPS {
                bank.patterns[active].bass_steps[*step] = *value;
            }
        }
        EngineCommand::SetDrumVoice { track, params } => {
            bank.patterns[active].kit.voices[track.index()] = *params;
        }
        EngineCommand::SetBassParams { params } => {
            bank.patterns[active].bass = *params;
        }
        EngineCommand::SetFxParams { params } => {
            bank.patterns[active].fx = *params;
        }
        EngineCommand::SetPlaying { .. }
        | EngineCommand::SetStepLoop { .. }
        | EngineCommand::TriggerDrum { .. }
        | EngineCommand::TriggerBassNote { .. }
        | EngineCommand::ReleaseBassNote => {}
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
            export_wav
        ])
        .run(tauri::generate_context!())
        .expect("error while running syntec-music tauri application");
}
