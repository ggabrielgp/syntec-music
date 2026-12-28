use std::sync::{
    atomic::{AtomicBool, AtomicU16, AtomicU32, AtomicU8, AtomicUsize, Ordering},
    mpsc::{self, Receiver, Sender},
    Arc, Mutex,
};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use rtrb::{Consumer, Producer, RingBuffer};
use syntec_dsp::{
    EngineCommand, PatternBank, SongAudioBuffer, SynthEngine, TelemetrySnapshot, NUM_LOOP_SLOTS,
};

/// Lock-free atomic snapshot shared between the real-time audio callback (single writer)
/// and UI/Tauri polling threads (readers).
#[derive(Default)]
pub struct AtomicTelemetry {
    playing: AtomicBool,
    current_step: AtomicUsize,
    bass_step: AtomicUsize,
    active_pattern: AtomicUsize,
    bpm_bits: AtomicU32,
    peak_left_bits: AtomicU32,
    peak_right_bits: AtomicU32,
    sidechain_gain_bits: AtomicU32,
    fill_active: AtomicBool,
    chain_pos_plus_one: AtomicUsize,
    mix_in_loaded: AtomicBool,
    mix_in_playing: AtomicBool,
    bar_count: AtomicU32,
    phrase_step: AtomicU8,
    beat_phase_bits: AtomicU32,
    band_low_bits: AtomicU32,
    band_mid_bits: AtomicU32,
    band_high_bits: AtomicU32,
    punch_in_active: AtomicBool,
    release_fx_active: AtomicBool,
    looper_frozen: AtomicBool,
    looper_phase_bits: AtomicU32,
    snapback_armed: AtomicBool,
    crossfader_bits: AtomicU32,
    scale_lock_enabled: AtomicBool,
    scale_root: AtomicU8,
    loop_slot_loaded_mask: AtomicU8,
    loop_slot_playing_mask: AtomicU8,
    loop_slot_queued_mask: AtomicU8,
    loop_slot_phase_bits: [AtomicU32; NUM_LOOP_SLOTS],
    resample_slot_plus_one: AtomicU8,
    resample_recording: AtomicBool,
    resample_progress_bits: AtomicU32,
    song_mode: AtomicBool,
    song_bar: AtomicU16,
    song_beat: AtomicU8,
    song_playhead_bars_bits: AtomicU32,
    song_capture_armed: AtomicBool,
    song_capture_recording: AtomicBool,
    song_capture_progress_bits: AtomicU32,
    song_last_captured_buffer_id_plus_one: AtomicU32,
    song_last_captured_clip_id_plus_one: AtomicU32,
}

fn pack_bool4(flags: [bool; NUM_LOOP_SLOTS]) -> u8 {
    let mut mask = 0u8;
    for (i, &flag) in flags.iter().enumerate() {
        if flag {
            mask |= 1u8 << i;
        }
    }
    mask
}

fn unpack_bool4(mask: u8) -> [bool; NUM_LOOP_SLOTS] {
    std::array::from_fn(|i| (mask & (1u8 << i)) != 0)
}

impl AtomicTelemetry {
    pub fn store(&self, snap: TelemetrySnapshot) {
        self.playing.store(snap.playing, Ordering::Relaxed);
        self.current_step.store(snap.current_step, Ordering::Relaxed);
        self.bass_step.store(snap.bass_step, Ordering::Relaxed);
        self.active_pattern
            .store(snap.active_pattern, Ordering::Relaxed);
        self.bpm_bits.store(snap.bpm.to_bits(), Ordering::Relaxed);
        self.peak_left_bits
            .store(snap.peak_left.to_bits(), Ordering::Relaxed);
        self.peak_right_bits
            .store(snap.peak_right.to_bits(), Ordering::Relaxed);
        self.sidechain_gain_bits
            .store(snap.sidechain_gain.to_bits(), Ordering::Relaxed);
        self.fill_active.store(snap.fill_active, Ordering::Relaxed);
        self.chain_pos_plus_one.store(
            snap.chain_pos.map(|p| p + 1).unwrap_or(0),
            Ordering::Relaxed,
        );
        self.mix_in_loaded
            .store(snap.mix_in_loaded, Ordering::Relaxed);
        self.mix_in_playing
            .store(snap.mix_in_playing, Ordering::Relaxed);
        self.bar_count.store(snap.bar_count, Ordering::Relaxed);
        self.phrase_step
            .store(snap.phrase_step.clamp(1, 16), Ordering::Relaxed);
        self.beat_phase_bits
            .store(snap.beat_phase.to_bits(), Ordering::Relaxed);
        self.band_low_bits
            .store(snap.band_low.to_bits(), Ordering::Relaxed);
        self.band_mid_bits
            .store(snap.band_mid.to_bits(), Ordering::Relaxed);
        self.band_high_bits
            .store(snap.band_high.to_bits(), Ordering::Relaxed);
        self.punch_in_active
            .store(snap.punch_in_active, Ordering::Relaxed);
        self.release_fx_active
            .store(snap.release_fx_active, Ordering::Relaxed);
        self.looper_frozen
            .store(snap.looper_frozen, Ordering::Relaxed);
        self.looper_phase_bits
            .store(snap.looper_phase.to_bits(), Ordering::Relaxed);
        self.snapback_armed
            .store(snap.snapback_armed, Ordering::Relaxed);
        self.crossfader_bits
            .store(snap.crossfader.to_bits(), Ordering::Relaxed);
        self.scale_lock_enabled
            .store(snap.scale_lock_enabled, Ordering::Relaxed);
        self.scale_root.store(snap.scale_root, Ordering::Relaxed);
        self.loop_slot_loaded_mask
            .store(pack_bool4(snap.loop_slot_loaded), Ordering::Relaxed);
        self.loop_slot_playing_mask
            .store(pack_bool4(snap.loop_slot_playing), Ordering::Relaxed);
        self.loop_slot_queued_mask
            .store(pack_bool4(snap.loop_slot_queued), Ordering::Relaxed);
        for (i, phase) in snap.loop_slot_phase.iter().enumerate() {
            self.loop_slot_phase_bits[i].store(phase.to_bits(), Ordering::Relaxed);
        }
        self.resample_slot_plus_one.store(
            snap.resample_slot.map(|s| s.saturating_add(1)).unwrap_or(0),
            Ordering::Relaxed,
        );
        self.resample_recording
            .store(snap.resample_recording, Ordering::Relaxed);
        self.resample_progress_bits
            .store(snap.resample_progress.to_bits(), Ordering::Relaxed);
        self.song_mode.store(snap.song_mode, Ordering::Relaxed);
        self.song_bar.store(snap.song_bar, Ordering::Relaxed);
        self.song_beat.store(snap.song_beat, Ordering::Relaxed);
        self.song_playhead_bars_bits
            .store(snap.song_playhead_bars.to_bits(), Ordering::Relaxed);
        self.song_capture_armed
            .store(snap.song_capture_armed, Ordering::Relaxed);
        self.song_capture_recording
            .store(snap.song_capture_recording, Ordering::Relaxed);
        self.song_capture_progress_bits
            .store(snap.song_capture_progress.to_bits(), Ordering::Relaxed);
        self.song_last_captured_buffer_id_plus_one.store(
            snap.song_last_captured_buffer_id
                .map(|id| id.saturating_add(1))
                .unwrap_or(0),
            Ordering::Relaxed,
        );
        self.song_last_captured_clip_id_plus_one.store(
            snap.song_last_captured_clip_id
                .map(|id| id.saturating_add(1))
                .unwrap_or(0),
            Ordering::Relaxed,
        );
    }

    pub fn load(&self) -> TelemetrySnapshot {
        let cp = self.chain_pos_plus_one.load(Ordering::Relaxed);
        let phrase = self.phrase_step.load(Ordering::Relaxed);
        let rs = self.resample_slot_plus_one.load(Ordering::Relaxed);
        let sbuf = self.song_last_captured_buffer_id_plus_one.load(Ordering::Relaxed);
        let sclip = self.song_last_captured_clip_id_plus_one.load(Ordering::Relaxed);
        TelemetrySnapshot {
            playing: self.playing.load(Ordering::Relaxed),
            current_step: self.current_step.load(Ordering::Relaxed),
            bass_step: self.bass_step.load(Ordering::Relaxed),
            active_pattern: self.active_pattern.load(Ordering::Relaxed),
            bpm: f32::from_bits(self.bpm_bits.load(Ordering::Relaxed)),
            peak_left: f32::from_bits(self.peak_left_bits.load(Ordering::Relaxed)),
            peak_right: f32::from_bits(self.peak_right_bits.load(Ordering::Relaxed)),
            sidechain_gain: f32::from_bits(self.sidechain_gain_bits.load(Ordering::Relaxed)),
            fill_active: self.fill_active.load(Ordering::Relaxed),
            chain_pos: if cp == 0 { None } else { Some(cp - 1) },
            mix_in_loaded: self.mix_in_loaded.load(Ordering::Relaxed),
            mix_in_playing: self.mix_in_playing.load(Ordering::Relaxed),
            bar_count: self.bar_count.load(Ordering::Relaxed),
            phrase_step: if phrase == 0 { 1 } else { phrase },
            beat_phase: f32::from_bits(self.beat_phase_bits.load(Ordering::Relaxed)),
            band_low: f32::from_bits(self.band_low_bits.load(Ordering::Relaxed)),
            band_mid: f32::from_bits(self.band_mid_bits.load(Ordering::Relaxed)),
            band_high: f32::from_bits(self.band_high_bits.load(Ordering::Relaxed)),
            punch_in_active: self.punch_in_active.load(Ordering::Relaxed),
            release_fx_active: self.release_fx_active.load(Ordering::Relaxed),
            looper_frozen: self.looper_frozen.load(Ordering::Relaxed),
            looper_phase: f32::from_bits(self.looper_phase_bits.load(Ordering::Relaxed)),
            snapback_armed: self.snapback_armed.load(Ordering::Relaxed),
            crossfader: f32::from_bits(self.crossfader_bits.load(Ordering::Relaxed)),
            scale_lock_enabled: self.scale_lock_enabled.load(Ordering::Relaxed),
            scale_root: self.scale_root.load(Ordering::Relaxed),
            loop_slot_loaded: unpack_bool4(self.loop_slot_loaded_mask.load(Ordering::Relaxed)),
            loop_slot_playing: unpack_bool4(self.loop_slot_playing_mask.load(Ordering::Relaxed)),
            loop_slot_queued: unpack_bool4(self.loop_slot_queued_mask.load(Ordering::Relaxed)),
            loop_slot_phase: std::array::from_fn(|i| {
                f32::from_bits(self.loop_slot_phase_bits[i].load(Ordering::Relaxed))
            }),
            resample_slot: if rs == 0 { None } else { Some(rs - 1) },
            resample_recording: self.resample_recording.load(Ordering::Relaxed),
            resample_progress: f32::from_bits(self.resample_progress_bits.load(Ordering::Relaxed)),
            song_mode: self.song_mode.load(Ordering::Relaxed),
            song_bar: self.song_bar.load(Ordering::Relaxed),
            song_beat: self.song_beat.load(Ordering::Relaxed),
            song_playhead_bars: f32::from_bits(self.song_playhead_bars_bits.load(Ordering::Relaxed)),
            song_capture_armed: self.song_capture_armed.load(Ordering::Relaxed),
            song_capture_recording: self.song_capture_recording.load(Ordering::Relaxed),
            song_capture_progress: f32::from_bits(
                self.song_capture_progress_bits.load(Ordering::Relaxed),
            ),
            song_last_captured_buffer_id: if sbuf == 0 { None } else { Some(sbuf - 1) },
            song_last_captured_clip_id: if sclip == 0 { None } else { Some(sclip - 1) },
        }
    }
}

/// Manages the real-time audio stream and lock-free command producer.
pub struct AudioHost {
    producer: Mutex<Producer<EngineCommand>>,
    telemetry: Arc<AtomicTelemetry>,
    captured_rx: Mutex<Receiver<(u32, SongAudioBuffer)>>,
    sample_rate: f32,
    device_name: String,
    _stream: Option<cpal::Stream>,
}

// cpal::Stream is kept alive inside AudioHost for the lifetime of the Tauri app.
unsafe impl Send for AudioHost {}
unsafe impl Sync for AudioHost {}

impl AudioHost {
    pub fn list_output_devices() -> Vec<String> {
        let host = cpal::default_host();
        let Ok(devices) = host.output_devices() else {
            return Vec::new();
        };
        let mut names = Vec::new();
        for dev in devices {
            if let Ok(name) = dev.name() {
                if !names.contains(&name) {
                    names.push(name);
                }
            }
        }
        names
    }

    pub fn start(initial_bank: &PatternBank) -> Result<Self, String> {
        Self::start_with_device(initial_bank, None)
    }

    pub fn start_with_device(
        initial_bank: &PatternBank,
        preferred_device: Option<&str>,
    ) -> Result<Self, String> {
        let (mut producer, consumer) = RingBuffer::<EngineCommand>::new(1024);
        let (captured_tx, captured_rx) = mpsc::channel::<(u32, SongAudioBuffer)>();
        let telemetry = Arc::new(AtomicTelemetry::default());

        // Pre-seed the audio engine with the loaded pattern bank via commands before stream starts
        // or directly inside the engine constructor.
        let host = cpal::default_host();
        let device = if let Some(target_name) = preferred_device.filter(|s| !s.trim().is_empty()) {
            let devices = host
                .output_devices()
                .map_err(|e| format!("Failed to enumerate audio output devices: {e}"))?;
            let found = devices
                .into_iter()
                .find(|d| d.name().ok().as_deref() == Some(target_name));
            match found {
                Some(dev) => Some(dev),
                None => return Err(format!("Audio output device not found: {target_name}")),
            }
        } else {
            host.default_output_device()
        };

        let Some(device) = device else {
            // Headless / CI fallback: keep queue & telemetry active without a hardware stream
            let mut engine = SynthEngine::new(48_000.0);
            load_bank_into_engine(&mut engine, initial_bank);
            telemetry.store(engine.telemetry());
            return Ok(Self {
                producer: Mutex::new(producer),
                telemetry,
                captured_rx: Mutex::new(captured_rx),
                sample_rate: 48_000.0,
                device_name: "Headless (No Audio Device)".to_string(),
                _stream: None,
            });
        };

        let device_name = device
            .name()
            .unwrap_or_else(|_| "Default Output".to_string());

        let supported_config = device
            .default_output_config()
            .map_err(|e| format!("Failed to read default output config: {e}"))?;
        let sample_rate = supported_config.sample_rate().0 as f32;
        let channels = supported_config.channels() as usize;

        let mut engine = SynthEngine::new(sample_rate);
        load_bank_into_engine(&mut engine, initial_bank);
        telemetry.store(engine.telemetry());

        let telemetry_cb = Arc::clone(&telemetry);
        let err_fn = |err| {
            eprintln!("[syntec-audio] stream error: {err}");
        };

        let config: cpal::StreamConfig = supported_config.clone().into();
        let stream = match supported_config.sample_format() {
            cpal::SampleFormat::F32 => build_stream::<f32>(
                &device,
                &config,
                channels,
                engine,
                consumer,
                telemetry_cb,
                captured_tx,
                err_fn,
            ),
            cpal::SampleFormat::I16 => build_stream::<i16>(
                &device,
                &config,
                channels,
                engine,
                consumer,
                telemetry_cb,
                captured_tx,
                err_fn,
            ),
            cpal::SampleFormat::U16 => build_stream::<u16>(
                &device,
                &config,
                channels,
                engine,
                consumer,
                telemetry_cb,
                captured_tx,
                err_fn,
            ),
            other => {
                let _ = producer.push(EngineCommand::SetPlaying { playing: false });
                return Err(format!("Unsupported sample format: {other:?}"));
            }
        }?;

        stream
            .play()
            .map_err(|e| format!("Failed to start audio stream: {e}"))?;

        Ok(Self {
            producer: Mutex::new(producer),
            telemetry,
            captured_rx: Mutex::new(captured_rx),
            sample_rate,
            device_name,
            _stream: Some(stream),
        })
    }

    pub fn device_name(&self) -> &str {
        &self.device_name
    }

    pub fn drain_captured_buffers(&self) -> Vec<(u32, SongAudioBuffer)> {
        let mut out = Vec::new();
        if let Ok(guard) = self.captured_rx.lock() {
            while let Ok(item) = guard.try_recv() {
                out.push(item);
            }
        }
        out
    }

    pub fn push_command(&self, cmd: EngineCommand) -> Result<(), String> {
        let mut guard = self
            .producer
            .lock()
            .map_err(|_| "Command producer lock poisoned".to_string())?;
        guard
            .push(cmd)
            .map_err(|_| "Audio command ring buffer full".to_string())
    }

    pub fn telemetry(&self) -> TelemetrySnapshot {
        self.telemetry.load()
    }

    pub fn sample_rate(&self) -> f32 {
        self.sample_rate
    }
}

fn load_bank_into_engine(engine: &mut SynthEngine, bank: &PatternBank) {
    for (idx, pattern) in bank.patterns.iter().enumerate() {
        engine.apply_command(EngineCommand::LoadPattern {
            index: idx,
            pattern: Box::new(pattern.clone()),
        });
    }
    engine.apply_command(EngineCommand::SelectPattern {
        index: bank.active_pattern,
    });
    if !bank.chain.is_empty() {
        engine.apply_command(EngineCommand::SetPatternChain {
            chain: bank.chain.clone(),
        });
    }
}

#[allow(clippy::too_many_arguments)]
fn build_stream<T>(
    device: &cpal::Device,
    config: &cpal::StreamConfig,
    channels: usize,
    mut engine: SynthEngine,
    mut consumer: Consumer<EngineCommand>,
    telemetry: Arc<AtomicTelemetry>,
    captured_tx: Sender<(u32, SongAudioBuffer)>,
    err_fn: impl FnMut(cpal::StreamError) + Send + 'static,
) -> Result<cpal::Stream, String>
where
    T: cpal::SizedSample + cpal::FromSample<f32>,
{
    let mut last_sent_capture: Option<(u32, u32)> = None;
    device
        .build_output_stream(
            config,
            move |data: &mut [T], _| {
                // Drain all pending UI commands without blocking or allocating
                while let Ok(cmd) = consumer.pop() {
                    engine.apply_command(cmd);
                }

                let ch = channels.max(1);
                for frame in data.chunks_mut(ch) {
                    let (l, r) = engine.process_frame();
                    let l_s = T::from_sample(l.clamp(-1.0, 1.0));
                    let r_s = T::from_sample(r.clamp(-1.0, 1.0));
                    if ch == 1 {
                        frame[0] = T::from_sample(((l + r) * 0.5).clamp(-1.0, 1.0));
                    } else {
                        frame[0] = l_s;
                        frame[1] = r_s;
                        for extra in &mut frame[2..] {
                            *extra = T::from_sample(0.0);
                        }
                    }
                }

                let snap = engine.telemetry();
                if let (Some(buf_id), Some(clip_id)) = (
                    snap.song_last_captured_buffer_id,
                    snap.song_last_captured_clip_id,
                ) {
                    let key = (buf_id, clip_id);
                    if last_sent_capture != Some(key) {
                        last_sent_capture = Some(key);
                        if let Some(buf) = engine.song_buffer(buf_id) {
                            let _ = captured_tx.send((buf_id, buf.clone()));
                        }
                    }
                }

                telemetry.store(snap);
            },
            err_fn,
            None,
        )
        .map_err(|e| format!("Failed to build audio output stream: {e}"))
}
