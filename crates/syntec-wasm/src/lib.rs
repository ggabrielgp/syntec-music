use syntec_dsp::{
    export_pattern_to_wav_bytes, EngineCommand, LoopSlotParams, PatternBank, SynthEngine,
};
use wasm_bindgen::prelude::*;

/// WebAssembly bridge wrapping the pure Rust `syntec-dsp` engine for real-time
/// Web Audio API `AudioWorklet` execution and offline browser WAV export.
#[wasm_bindgen]
pub struct WasmT8Engine {
    engine: SynthEngine,
}

impl WasmT8Engine {
    fn load_loop_slot_pcm_inner(
        &mut self,
        slot: usize,
        samples_l: &[f32],
        samples_r: &[f32],
        params_json: &str,
    ) -> Result<(), String> {
        let params: LoopSlotParams = serde_json::from_str(params_json)
            .map_err(|e| format!("Invalid LoopSlotParams JSON: {e}"))?;
        self.engine.apply_command(EngineCommand::LoadLoopSlot {
            slot,
            samples_l: samples_l.to_vec(),
            samples_r: samples_r.to_vec(),
            params,
        });
        Ok(())
    }

    fn export_song_wav_bytes_inner(&self) -> Result<Vec<u8>, String> {
        let (bytes, _) = self.engine.export_song_wav_bytes()?;
        Ok(bytes)
    }
}

#[wasm_bindgen]
impl WasmT8Engine {
    #[wasm_bindgen(constructor)]
    pub fn new(sample_rate: f32) -> Self {
        Self {
            engine: SynthEngine::new(sample_rate),
        }
    }

    pub fn apply_command_json(&mut self, cmd_json: &str) -> Result<(), JsValue> {
        let cmd: EngineCommand = serde_json::from_str(cmd_json)
            .map_err(|e| JsValue::from_str(&format!("Invalid EngineCommand JSON: {e}")))?;
        self.engine.apply_command(cmd);
        Ok(())
    }

    /// Loads stereo Float32 PCM directly into a LoopDeck slot without JSON float serialization.
    pub fn load_loop_slot_pcm(
        &mut self,
        slot: usize,
        samples_l: &[f32],
        samples_r: &[f32],
        params_json: &str,
    ) -> Result<(), JsValue> {
        self.load_loop_slot_pcm_inner(slot, samples_l, samples_r, params_json)
            .map_err(|e| JsValue::from_str(&e))
    }

    pub fn load_bank_json(&mut self, bank_json: &str) -> Result<(), JsValue> {
        let bank: PatternBank = serde_json::from_str(bank_json)
            .map_err(|e| JsValue::from_str(&format!("Invalid PatternBank JSON: {e}")))?;
        for (idx, pattern) in bank.patterns.into_iter().enumerate() {
            self.engine.apply_command(EngineCommand::LoadPattern {
                index: idx,
                pattern: Box::new(pattern),
            });
        }
        self.engine.apply_command(EngineCommand::SetPatternChain { chain: bank.chain });
        self.engine.apply_command(EngineCommand::SelectPattern {
            index: bank.active_pattern,
        });
        self.engine.apply_command(EngineCommand::CommitBank);
        Ok(())
    }

    pub fn get_bank_json(&self) -> Result<String, JsValue> {
        serde_json::to_string(self.engine.bank())
            .map_err(|e| JsValue::from_str(&format!("Failed to serialize bank: {e}")))
    }

    pub fn get_telemetry_json(&self) -> Result<String, JsValue> {
        serde_json::to_string(&self.engine.telemetry())
            .map_err(|e| JsValue::from_str(&format!("Failed to serialize telemetry: {e}")))
    }

    pub fn get_slot_waveform_json(&self, slot: usize, bins: usize) -> String {
        let peaks = self.engine.slot_waveform_peaks(slot, bins);
        serde_json::to_string(&peaks).unwrap_or_else(|_| "[]".to_string())
    }

    /// Loads stereo Float32 PCM directly into a Song Studio audio buffer without JSON float serialization.
    pub fn load_song_buffer_pcm(&mut self, buffer_id: u32, samples_l: &[f32], samples_r: &[f32]) {
        self.engine.apply_command(EngineCommand::LoadSongBuffer {
            buffer_id,
            samples_l: samples_l.to_vec(),
            samples_r: samples_r.to_vec(),
        });
    }

    pub fn get_song_buffer_waveform_json(&self, buffer_id: u32, bins: usize) -> String {
        let peaks = self.engine.song_buffer_waveform_peaks(buffer_id, bins);
        serde_json::to_string(&peaks).unwrap_or_else(|_| "[]".to_string())
    }

    pub fn get_song_buffer_pcm_l(&self, buffer_id: u32) -> Vec<f32> {
        self.engine
            .song_buffer(buffer_id)
            .map(|buf| buf.samples_l.clone())
            .unwrap_or_default()
    }

    pub fn get_song_buffer_pcm_r(&self, buffer_id: u32) -> Vec<f32> {
        self.engine
            .song_buffer(buffer_id)
            .map(|buf| buf.samples_r.clone())
            .unwrap_or_default()
    }

    /// Renders one AudioWorklet stereo quantum (typically 128 samples) with zero allocations.
    pub fn process_block(&mut self, out_left: &mut [f32], out_right: &mut [f32]) {
        let frames = out_left.len().min(out_right.len());
        for i in 0..frames {
            let (l, r) = self.engine.process_frame();
            out_left[i] = l;
            out_right[i] = r;
        }
    }

    /// Renders `bars` bars of the active pattern into a 16-bit stereo PCM WAV byte buffer.
    pub fn export_wav_bytes(&self, bars: u32) -> Result<Vec<u8>, JsValue> {
        let pattern = self.engine.active_pattern();
        let sr = self.engine.sample_rate().round() as u32;
        let (bytes, _) = export_pattern_to_wav_bytes(pattern, bars, sr)
            .map_err(|e| JsValue::from_str(&e))?;
        Ok(bytes)
    }

    /// Renders the full Song Studio arrangement into a 16-bit stereo PCM WAV byte buffer.
    pub fn export_song_wav_bytes(&self) -> Result<Vec<u8>, JsValue> {
        self.export_song_wav_bytes_inner()
            .map_err(|e| JsValue::from_str(&e))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use syntec_dsp::{Pattern, PatternBank};

    #[test]
    fn wasm_engine_loads_legacy_bank_json_with_serde_defaults() {
        let bank = PatternBank::default();
        let json = serde_json::to_string(&bank).unwrap();
        let mut value: serde_json::Value = serde_json::from_str(&json).unwrap();
        if let Some(pats) = value.get_mut("patterns").and_then(|p| p.as_array_mut()) {
            for pat in pats {
                if let Some(obj) = pat.as_object_mut() {
                    obj.remove("bass_transpose");
                    obj.remove("rhythm_scale");
                    obj.remove("bass_triplet");
                    obj.remove("pattern_sync");
                    if let Some(steps) = obj.get_mut("bass_steps").and_then(|s| s.as_array_mut()) {
                        for st in steps {
                            if let Some(s) = st.as_object_mut() {
                                s.remove("tie");
                            }
                        }
                    }
                    if let Some(rows) = obj.get_mut("drum_steps").and_then(|s| s.as_array_mut()) {
                        for row in rows {
                            if let Some(arr) = row.as_array_mut() {
                                for st in arr {
                                    if let Some(s) = st.as_object_mut() {
                                        s.remove("sub_step_probability");
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        let stripped = serde_json::to_string(&value).unwrap();
        let mut engine = WasmT8Engine::new(48_000.0);
        engine
            .load_bank_json(&stripped)
            .expect("legacy localStorage bank JSON must load");
        let parsed: PatternBank =
            serde_json::from_str(&engine.get_bank_json().unwrap()).expect("roundtrip bank");
        assert_eq!(parsed.patterns.len(), 64);
        assert_eq!(parsed.patterns[0].bass_transpose, 0);
        assert!(!parsed.patterns[0].bass_steps[0].tie);
    }

    #[test]
    fn wasm_engine_loads_factory_acid_pattern_command() {
        let mut engine = WasmT8Engine::new(44_100.0);
        let pattern = Pattern::factory_acid_house();
        let cmd = serde_json::json!({
            "type": "load_pattern",
            "index": 0,
            "pattern": pattern
        });
        engine
            .apply_command_json(&cmd.to_string())
            .expect("factory pattern command");
        engine
            .apply_command_json(r#"{"type":"set_playing","playing":true}"#)
            .unwrap();
        let mut left = [0.0_f32; 128];
        let mut right = [0.0_f32; 128];
        engine.process_block(&mut left, &mut right);
        assert!(left.iter().chain(right.iter()).all(|s| s.is_finite()));
    }

    #[test]
    fn wasm_engine_exposes_slot_waveform_json_and_handles_phase5_commands() {
        let mut engine = WasmT8Engine::new(48_000.0);
        assert_eq!(engine.get_slot_waveform_json(0, 16), "[]");

        let samples: Vec<f32> = (0..128)
            .map(|i| (i as f32 * 0.25).sin() * 0.8)
            .collect();
        let load_cmd = serde_json::json!({
            "type": "load_loop_slot",
            "slot": 0,
            "samples_l": samples,
            "samples_r": samples,
            "params": {
                "level": 0.9,
                "pan": 0.0,
                "one_shot": false,
                "sidechain": 0.0,
                "muted": false,
                "quantized_launch": false
            }
        });
        engine
            .apply_command_json(&load_cmd.to_string())
            .expect("legacy load_loop_slot JSON must work");

        let peaks: Vec<f32> =
            serde_json::from_str(&engine.get_slot_waveform_json(0, 16)).expect("parse peaks");
        assert_eq!(peaks.len(), 16);
        assert!(peaks.iter().any(|&p| p > 0.5));

        for cmd in [
            r#"{"type":"trigger_slot_pitch_note","slot":0,"semitones":7.0}"#,
            r#"{"type":"release_slot_pitch_note","slot":0}"#,
            r#"{"type":"arm_slot_resample","slot":1,"bars":1}"#,
            r#"{"type":"cancel_slot_resample"}"#,
        ] {
            engine.apply_command_json(cmd).expect("phase5 wasm command");
        }

        let tel: serde_json::Value =
            serde_json::from_str(&engine.get_telemetry_json().unwrap()).unwrap();
        assert!(tel.get("resample_slot").is_some());
        assert!(tel.get("resample_recording").is_some());
        assert!(tel.get("resample_progress").is_some());
    }

    #[test]
    fn wasm_loop_slot_phase_is_buffer_absolute_and_descends_in_reverse() {
        let mut engine = WasmT8Engine::new(48_000.0);
        let ramp: Vec<f32> = (0..10_000).map(|i| i as f32 / 10_000.0).collect();
        let load = serde_json::json!({
            "type": "load_loop_slot",
            "slot": 0,
            "samples_l": ramp,
            "samples_r": ramp,
            "params": {
                "level": 1.0, "pan": 0.0, "one_shot": false, "sidechain": 0.0,
                "muted": false, "quantized_launch": false,
                "pitch_semitones": 0.0, "pitch_mode": "varispeed",
                "start_norm": 0.25, "end_norm": 0.75, "reverse": true
            }
        });
        engine.apply_command_json(&load.to_string()).unwrap();
        engine
            .apply_command_json(r#"{"type":"trigger_loop_slot","slot":0}"#)
            .unwrap();

        let (mut l, mut r) = ([0.0_f32; 128], [0.0_f32; 128]);
        engine.process_block(&mut l, &mut r);
        let tel1: serde_json::Value =
            serde_json::from_str(&engine.get_telemetry_json().unwrap()).unwrap();
        let p1 = tel1["loop_slot_phase"][0].as_f64().unwrap();
        for _ in 0..15 {
            engine.process_block(&mut l, &mut r);
        }
        let tel2: serde_json::Value =
            serde_json::from_str(&engine.get_telemetry_json().unwrap()).unwrap();
        let p2 = tel2["loop_slot_phase"][0].as_f64().unwrap();

        assert!((0.25..=0.75).contains(&p1) && (0.25..=0.75).contains(&p2));
        assert!(
            p2 < p1 - 0.1,
            "reverse phase must descend within [0.25, 0.75] (p1={p1}, p2={p2})"
        );
    }

    #[test]
    fn wasm_load_loop_slot_pcm_loads_audio_and_renders_sound() {
        let mut engine = WasmT8Engine::new(48_000.0);
        let samples: Vec<f32> = (0..4096)
            .map(|i| (i as f32 * 0.08).sin() * 0.75)
            .collect();
        let params_json = r#"{"level":0.95,"pan":0.0,"one_shot":true,"sidechain":0.0,"muted":false,"quantized_launch":false,"pitch_semitones":0.0,"pitch_mode":"varispeed","start_norm":0.0,"end_norm":1.0,"reverse":false}"#;

        engine
            .load_loop_slot_pcm(0, &samples, &samples, params_json)
            .expect("binary PCM load should succeed");
        engine
            .apply_command_json(r#"{"type":"trigger_loop_slot","slot":0}"#)
            .unwrap();

        let (mut l, mut r) = ([0.0_f32; 128], [0.0_f32; 128]);
        let mut max_peak = 0.0_f32;
        for _ in 0..8 {
            engine.process_block(&mut l, &mut r);
            for (&sl, &sr) in l.iter().zip(r.iter()) {
                max_peak = max_peak.max(sl.abs()).max(sr.abs());
            }
        }
        let tel: serde_json::Value =
            serde_json::from_str(&engine.get_telemetry_json().unwrap()).unwrap();
        assert_eq!(tel["loop_slot_loaded"][0], serde_json::Value::Bool(true));
        assert!(
            max_peak > 0.35,
            "PCM-loaded slot should produce audible output (max_peak={max_peak})"
        );
        let peaks: Vec<f32> =
            serde_json::from_str(&engine.get_slot_waveform_json(0, 16)).unwrap();
        assert_eq!(peaks.len(), 16);
        assert!(peaks.iter().any(|&p| p > 0.5));
    }

    #[test]
    fn wasm_load_loop_slot_pcm_rejects_invalid_params_without_mutating_slot() {
        let mut engine = WasmT8Engine::new(48_000.0);
        let samples = vec![0.5_f32; 256];
        assert!(engine
            .load_loop_slot_pcm_inner(0, &samples, &samples, "{invalid-json")
            .is_err());
        let tel: serde_json::Value =
            serde_json::from_str(&engine.get_telemetry_json().unwrap()).unwrap();
        assert_eq!(tel["loop_slot_loaded"][0], serde_json::Value::Bool(false));
    }

    #[test]
    fn wasm_load_loop_slot_pcm_supports_sculpt_fields_and_legacy_defaults() {
        let mut engine = WasmT8Engine::new(48_000.0);
        let samples: Vec<f32> = (0..1_024)
            .map(|i| (i as f32 * 0.08).sin() * 0.3)
            .collect();

        // Legacy JSON omitting drive, filter, fx_send, level must deserialize with neutral defaults
        let legacy_params = r#"{"pan":0.0,"one_shot":true,"sidechain":0.0,"muted":false,"quantized_launch":false}"#;
        engine
            .load_loop_slot_pcm(0, &samples, &samples, legacy_params)
            .expect("legacy LoopSlotParams JSON should deserialize with defaults");
        let parsed_legacy: LoopSlotParams = serde_json::from_str(legacy_params).unwrap();
        assert_eq!(parsed_legacy.level, 0.85);
        assert_eq!(parsed_legacy.drive, 0.0);
        assert_eq!(parsed_legacy.filter, 0.0);
        assert_eq!(parsed_legacy.fx_send, 0.0);

        // New JSON with level > 1.5, drive, filter, fx_send must deserialize and render cleanly
        let sculpt_params = r#"{"level":2.5,"pan":0.0,"one_shot":true,"sidechain":0.0,"muted":false,"quantized_launch":false,"drive":0.6,"filter":0.25,"fx_send":0.4}"#;
        engine
            .load_loop_slot_pcm(1, &samples, &samples, sculpt_params)
            .expect("sculpt LoopSlotParams JSON should load");
        engine
            .apply_command_json(r#"{"type":"trigger_loop_slot","slot":1}"#)
            .unwrap();
        let (mut l, mut r) = ([0.0_f32; 128], [0.0_f32; 128]);
        let mut peak = 0.0_f32;
        for _ in 0..8 {
            engine.process_block(&mut l, &mut r);
            for (&sl, &sr) in l.iter().zip(r.iter()) {
                assert!(sl.is_finite() && sr.is_finite());
                peak = peak.max(sl.abs()).max(sr.abs());
            }
        }
        assert!(peak > 0.2, "sculpted PCM slot should emit audible output (peak={peak})");
    }

    #[test]
    fn wasm_song_studio_pcm_waveform_readback_and_wav_export() {
        let mut engine = WasmT8Engine::new(48_000.0);
        assert_eq!(engine.get_song_buffer_waveform_json(42, 16), "[]");
        assert!(engine.get_song_buffer_pcm_l(42).is_empty());
        assert!(engine.get_song_buffer_pcm_r(42).is_empty());

        let samples_l: Vec<f32> = (0..4096)
            .map(|i| (i as f32 * 0.05).sin() * 0.6)
            .collect();
        let samples_r: Vec<f32> = (0..4096)
            .map(|i| (i as f32 * 0.07).cos() * 0.5)
            .collect();
        engine.load_song_buffer_pcm(42, &samples_l, &samples_r);

        assert_eq!(engine.get_song_buffer_pcm_l(42), samples_l);
        assert_eq!(engine.get_song_buffer_pcm_r(42), samples_r);

        let peaks: Vec<f32> =
            serde_json::from_str(&engine.get_song_buffer_waveform_json(42, 16)).unwrap();
        assert_eq!(peaks.len(), 16);
        assert!(peaks.iter().any(|&p| p > 0.5));

        let arrangement_cmd = serde_json::json!({
            "type": "set_song_arrangement",
            "arrangement": {
                "name": "WASM Test Track",
                "total_bars": 1,
                "loop_enabled": false,
                "loop_start_bar": 0,
                "loop_end_bar": 1,
                "tracks": [
                    {
                        "name": "Layer 1",
                        "level": 0.9,
                        "pan": 0.0,
                        "muted": false,
                        "solo": false,
                        "filter": 0.0,
                        "sidechain": 0.0,
                        "fx_send": 0.0
                    }
                ],
                "pattern_clips": [
                    {
                        "id": 1,
                        "start_bar": 0,
                        "length_bars": 1,
                        "pattern_index": 0,
                        "muted": false,
                        "drum_mute_mask": 0,
                        "bass_muted": false,
                        "label": "Intro"
                    }
                ],
                "audio_clips": [
                    {
                        "id": 10,
                        "track_index": 0,
                        "buffer_id": 42,
                        "start_bar": 0,
                        "length_bars": 1,
                        "gain": 1.0,
                        "muted": false,
                        "loop_buffer": true,
                        "label": "Layer 1 Clip"
                    }
                ],
                "automation_events": [
                    {
                        "id": 100,
                        "bar": 0,
                        "beat": 2,
                        "label": "Filter Sweep",
                        "action": {
                            "kind": "set_master_filter",
                            "value": -0.35,
                            "ramp_bars": 0
                        }
                    }
                ]
            }
        });
        engine
            .apply_command_json(&arrangement_cmd.to_string())
            .expect("set_song_arrangement command should succeed");
        engine
            .apply_command_json(r#"{"type":"set_song_mode","enabled":true}"#)
            .expect("set_song_mode command should succeed");

        let tel: serde_json::Value =
            serde_json::from_str(&engine.get_telemetry_json().unwrap()).unwrap();
        assert_eq!(tel["song_mode"], serde_json::Value::Bool(true));
        assert!(tel.get("song_bar").is_some());
        assert!(tel.get("song_playhead_bars").is_some());
        assert!(tel.get("song_capture_armed").is_some());

        let wav_bytes = engine
            .export_song_wav_bytes_inner()
            .expect("export_song_wav_bytes_inner should succeed");
        assert!(wav_bytes.len() > 44, "WAV buffer must include RIFF header and PCM data");
        assert_eq!(&wav_bytes[0..4], b"RIFF");
        assert_eq!(&wav_bytes[8..12], b"WAVE");

        let max_sample = wav_bytes[44..]
            .chunks_exact(2)
            .map(|c| i16::from_le_bytes([c[0], c[1]]).unsigned_abs())
            .max()
            .unwrap_or(0);
        assert!(
            max_sample > 2_000,
            "exported song WAV should be audible (max_sample={max_sample})"
        );
    }
}
