use std::fs;
use std::path::{Path, PathBuf};

use syntec_dsp::{PatternBank, NUM_PATTERNS};

pub fn default_bank_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("syntec-t8-bank.json")
}

pub fn load_bank(path: &Path) -> PatternBank {
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(mut bank) = serde_json::from_str::<PatternBank>(&raw) {
            if bank.patterns.len() == NUM_PATTERNS {
                bank.active_pattern = bank.active_pattern.min(NUM_PATTERNS - 1);
                return bank;
            }
        }
    }
    PatternBank::default()
}

pub fn save_bank(path: &Path, bank: &PatternBank) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create storage directory: {e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(bank)
        .map_err(|e| format!("Failed to serialize pattern bank: {e}"))?;
    fs::write(&tmp, json).map_err(|e| format!("Failed to write temporary bank file: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("Failed to finalize bank file: {e}"))?;
    Ok(())
}
