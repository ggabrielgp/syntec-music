use syntec_dsp::{export_pattern_to_wav_bytes, EngineCommand, PatternBank, SynthEngine};
use wasm_bindgen::prelude::*;

/// WebAssembly bridge wrapping the pure Rust `syntec-dsp` engine for real-time
/// Web Audio API `AudioWorklet` execution and offline browser WAV export.
#[wasm_bindgen]
pub struct WasmT8Engine {
    engine: SynthEngine,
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
}
