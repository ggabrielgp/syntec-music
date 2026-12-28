use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::params::{PunchInFx, ReleaseFx, SamplePitchMode};

pub const MAX_SONG_AUDIO_TRACKS: usize = 8;
pub const MAX_SONG_BARS: u16 = 128;
pub const MAX_AUTOMATION_PER_FRAME: usize = 8;

fn default_song_name() -> String {
    "Untitled Track".to_string()
}

fn default_total_bars() -> u16 {
    16
}

fn default_true() -> bool {
    true
}

fn default_one() -> f32 {
    1.0
}

fn default_track_level() -> f32 {
    0.85
}

fn default_track_sidechain() -> f32 {
    0.25
}

fn default_length_bars() -> f32 {
    4.0
}

/// Audio source tapped by the internal multi-layer capture recorder.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum SongCaptureSource {
    /// Clean T-8 drums + 303 bass mix, excluding already-recorded Song audio tracks (zero bleed).
    #[default]
    LiveT8NoSong,
    /// Only the 6 T-8 drum voices (dry stereo bus).
    DrumsOnly,
    /// Only the T-8 TB-303 bassline synth.
    BassOnly,
    /// Full post-Master-DJ stereo output (including DJ filters, FX, and existing layers).
    FullMix,
}

/// Per-track mixer and DJ shaping controls for one of the 8 Song audio layers.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SongTrackParams {
    pub name: String,
    #[serde(default = "default_track_level")]
    pub level: f32,
    #[serde(default)]
    pub pan: f32,
    #[serde(default)]
    pub muted: bool,
    #[serde(default)]
    pub solo: bool,
    /// Bipolar DJ filter (-1.0 = LP, 0.0 = bypass, +1.0 = HP).
    #[serde(default)]
    pub filter: f32,
    /// Kick sidechain ducking depth (0.0..=1.0).
    #[serde(default = "default_track_sidechain")]
    pub sidechain: f32,
    /// Send level into T-8 stereo Delay + Reverb bus (0.0..=1.0).
    #[serde(default)]
    pub fx_send: f32,
}

impl SongTrackParams {
    pub fn default_for_index(index: usize) -> Self {
        Self {
            name: format!("Layer {}", index + 1),
            level: default_track_level(),
            pan: 0.0,
            muted: false,
            solo: false,
            filter: 0.0,
            sidechain: default_track_sidechain(),
            fx_send: 0.0,
        }
    }

    pub fn clamped(mut self) -> Self {
        self.level = self.level.clamp(0.0, 2.0);
        self.pan = self.pan.clamp(-1.0, 1.0);
        self.filter = self.filter.clamp(-1.0, 1.0);
        self.sidechain = self.sidechain.clamp(0.0, 1.0);
        self.fx_send = self.fx_send.clamp(0.0, 1.0);
        self
    }
}

/// A T-8 pattern block placed on the Song Pattern Lane.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SongPatternClip {
    pub id: u32,
    pub start_bar: f32,
    #[serde(default = "default_length_bars")]
    pub length_bars: f32,
    pub pattern_index: usize,
    #[serde(default)]
    pub muted: bool,
    /// Bitmask over DrumTrack::ALL (bit 0 = BD .. bit 5 = OH); set bit mutes that drum voice for this clip.
    #[serde(default)]
    pub drum_mute_mask: u8,
    /// When true, silences the Bass 303 during this clip without mutating the saved pattern.
    #[serde(default)]
    pub bass_muted: bool,
    #[serde(default)]
    pub label: String,
}

/// An audio clip placed on one of the 8 Song multi-layer audio tracks.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SongAudioClip {
    pub id: u32,
    pub track_index: usize,
    pub buffer_id: u32,
    pub start_bar: f32,
    #[serde(default = "default_length_bars")]
    pub length_bars: f32,
    #[serde(default = "default_one")]
    pub gain: f32,
    #[serde(default)]
    pub muted: bool,
    #[serde(default = "default_true")]
    pub loop_buffer: bool,
    #[serde(default)]
    pub label: String,
    #[serde(default = "default_one")]
    pub playback_rate: f32,
    #[serde(default)]
    pub stretch_mode: SamplePitchMode,
    #[serde(default)]
    pub source_bars: f32,
}

/// Sample-accurate automation & drop action scheduled on the Drops/FX lane.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SongAutomationAction {
    SetMasterFilter {
        value: f32,
        #[serde(default)]
        ramp_bars: u8,
    },
    SetCrossfader {
        value: f32,
        #[serde(default)]
        ramp_bars: u8,
    },
    SetIsolator {
        low: f32,
        mid: f32,
        high: f32,
        #[serde(default)]
        low_kill: bool,
        #[serde(default)]
        mid_kill: bool,
        #[serde(default)]
        high_kill: bool,
    },
    SetPunchInFx {
        fx: PunchInFx,
    },
    TriggerReleaseFx {
        fx: ReleaseFx,
    },
    TriggerDropSnapback {
        release_fx: ReleaseFx,
    },
    ResetMasterDj,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SongAutomationEvent {
    pub id: u32,
    pub bar: u16,
    /// Quarter-note beat inside the bar (0..=3).
    #[serde(default)]
    pub beat: u8,
    /// Bounded FX region duration in bars (`0.0` = legacy point-in-time event).
    #[serde(default)]
    pub duration_bars: f32,
    #[serde(default)]
    pub label: String,
    pub action: SongAutomationAction,
}

/// Full serializable Song Studio arrangement (Pattern lane + 8 Audio Tracks + Drops/FX lane).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SongArrangement {
    #[serde(default = "default_song_name")]
    pub name: String,
    #[serde(default = "default_total_bars")]
    pub total_bars: u16,
    #[serde(default = "default_true")]
    pub loop_enabled: bool,
    #[serde(default)]
    pub loop_start_bar: u16,
    #[serde(default = "default_total_bars")]
    pub loop_end_bar: u16,
    #[serde(default)]
    pub tracks: Vec<SongTrackParams>,
    #[serde(default)]
    pub pattern_clips: Vec<SongPatternClip>,
    #[serde(default)]
    pub audio_clips: Vec<SongAudioClip>,
    #[serde(default)]
    pub automation_events: Vec<SongAutomationEvent>,
    /// When true, silences the live T-8 drums & 303 in Song mode so recorded audio layers can be auditioned alone.
    #[serde(default)]
    pub t8_muted: bool,
    /// When true, solos the live T-8 in Song mode (silencing non-soloed audio layers).
    #[serde(default)]
    pub t8_solo: bool,
}

impl Default for SongArrangement {
    fn default() -> Self {
        Self {
            name: default_song_name(),
            total_bars: default_total_bars(),
            loop_enabled: true,
            loop_start_bar: 0,
            loop_end_bar: default_total_bars(),
            tracks: (0..MAX_SONG_AUDIO_TRACKS)
                .map(SongTrackParams::default_for_index)
                .collect(),
            pattern_clips: Vec::new(),
            audio_clips: Vec::new(),
            automation_events: Vec::new(),
            t8_muted: false,
            t8_solo: false,
        }
    }
}

impl SongArrangement {
    pub fn normalized(mut self) -> Self {
        self.total_bars = self.total_bars.clamp(1, MAX_SONG_BARS);
        self.loop_start_bar = self.loop_start_bar.min(self.total_bars.saturating_sub(1));
        self.loop_end_bar = self
            .loop_end_bar
            .clamp(self.loop_start_bar.saturating_add(1), self.total_bars);
        while self.tracks.len() < MAX_SONG_AUDIO_TRACKS {
            let idx = self.tracks.len();
            self.tracks.push(SongTrackParams::default_for_index(idx));
        }
        self.tracks.truncate(MAX_SONG_AUDIO_TRACKS);
        for t in &mut self.tracks {
            *t = t.clone().clamped();
        }
        for c in &mut self.pattern_clips {
            c.start_bar = if c.start_bar.is_finite() {
                c.start_bar.max(0.0)
            } else {
                0.0
            };
            c.length_bars = if c.length_bars.is_finite() {
                c.length_bars.max(0.25)
            } else {
                1.0
            };
        }
        for c in &mut self.audio_clips {
            c.track_index = c.track_index.min(MAX_SONG_AUDIO_TRACKS - 1);
            c.start_bar = if c.start_bar.is_finite() {
                c.start_bar.max(0.0)
            } else {
                0.0
            };
            c.length_bars = if c.length_bars.is_finite() {
                c.length_bars.max(0.0625)
            } else {
                1.0
            };
            c.gain = c.gain.clamp(0.0, 2.0);
            c.playback_rate = if c.playback_rate.is_finite() {
                c.playback_rate.clamp(0.25, 4.0)
            } else {
                1.0
            };
            c.source_bars = if c.source_bars.is_finite() && c.source_bars > 0.0 {
                c.source_bars.max(0.0625)
            } else {
                c.length_bars
            };
        }
        for e in &mut self.automation_events {
            e.beat = e.beat.min(3);
            e.duration_bars = if e.duration_bars.is_finite() {
                e.duration_bars.clamp(0.0, MAX_SONG_BARS as f32)
            } else {
                0.0
            };
        }
        self
    }
}

#[derive(Debug, Clone)]
pub struct SongAudioBuffer {
    pub samples_l: Vec<f32>,
    pub samples_r: Vec<f32>,
}

#[derive(Debug, Clone, Copy, Default)]
pub struct SongPatternEval {
    /// True when the arrangement defines at least one pattern clip (so the Pattern Lane owns pattern routing).
    pub lane_controls_pattern: bool,
    pub active_pattern: Option<usize>,
    pub drum_mute_mask: u8,
    pub bass_muted: bool,
    pub pattern_changed: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct SongFrameDirective {
    pub pattern_eval: SongPatternEval,
    pub automation_actions: [Option<SongAutomationAction>; MAX_AUTOMATION_PER_FRAME],
    pub automation_count: usize,
    pub master_filter_override: Option<f32>,
    pub crossfader_override: Option<f32>,
    pub isolator_override: Option<(f32, f32, f32, bool, bool, bool)>,
    pub punch_in_override: Option<PunchInFx>,
    pub song_ended: bool,
}

impl Default for SongFrameDirective {
    fn default() -> Self {
        Self {
            pattern_eval: SongPatternEval::default(),
            automation_actions: [None; MAX_AUTOMATION_PER_FRAME],
            automation_count: 0,
            master_filter_override: None,
            crossfader_override: None,
            isolator_override: None,
            punch_in_override: None,
            song_ended: false,
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
pub struct SongMixOut {
    pub left: f32,
    pub right: f32,
    pub fx_send_l: f32,
    pub fx_send_r: f32,
}

#[derive(Debug, Clone, Copy, Default)]
struct BipolarTrackFilter {
    lp_l: f32,
    lp_r: f32,
    hp_l: f32,
    hp_r: f32,
    prev_in_l: f32,
    prev_in_r: f32,
}

impl BipolarTrackFilter {
    fn reset(&mut self) {
        *self = Self::default();
    }

    #[inline]
    fn process(&mut self, l: f32, r: f32, filter: f32, sample_rate: f32) -> (f32, f32) {
        let f = filter.clamp(-1.0, 1.0);
        if f.abs() < 0.008 {
            self.lp_l = l;
            self.lp_r = r;
            self.hp_l = l;
            self.hp_r = r;
            self.prev_in_l = l;
            self.prev_in_r = r;
            return (l, r);
        }
        let sr = sample_rate.max(8_000.0);
        if f < 0.0 {
            // Low-pass sweep: 14 kHz down to 140 Hz
            let amt = -f;
            let cutoff = 14_000.0 * (140.0_f32 / 14_000.0_f32).powf(amt);
            let alpha = 1.0 - (-2.0 * std::f32::consts::PI * cutoff / sr).exp();
            self.lp_l += alpha * (l - self.lp_l);
            self.lp_r += alpha * (r - self.lp_r);
            (self.lp_l, self.lp_r)
        } else {
            // High-pass sweep: 35 Hz up to 6.5 kHz
            let cutoff = 35.0 * (6_500.0_f32 / 35.0_f32).powf(f);
            let rc = 1.0 / (2.0 * std::f32::consts::PI * cutoff);
            let dt = 1.0 / sr;
            let alpha = rc / (rc + dt);
            let out_l = alpha * (self.hp_l + l - self.prev_in_l);
            let out_r = alpha * (self.hp_r + r - self.prev_in_r);
            self.hp_l = out_l;
            self.hp_r = out_r;
            self.prev_in_l = l;
            self.prev_in_r = r;
            (out_l, out_r)
        }
    }
}

#[derive(Debug, Clone, Copy)]
struct LinearRamp {
    start_bar: f64,
    end_bar: f64,
    start_val: f32,
    end_val: f32,
}

impl LinearRamp {
    fn eval(&self, pos_bars: f64) -> (f32, bool) {
        if pos_bars >= self.end_bar || self.end_bar <= self.start_bar {
            (self.end_val, true)
        } else {
            let t = ((pos_bars - self.start_bar) / (self.end_bar - self.start_bar)).clamp(0.0, 1.0)
                as f32;
            (self.start_val + (self.end_val - self.start_val) * t, false)
        }
    }
}

#[derive(Debug, Clone)]
struct SongCaptureState {
    armed: bool,
    recording: bool,
    track_index: usize,
    start_bar: f32,
    bars: u8,
    duration_bars: f32,
    source: SongCaptureSource,
    buffer_id: u32,
    clip_id: u32,
    label: String,
    target_len: usize,
    write_pos: usize,
    buf_l: Vec<f32>,
    buf_r: Vec<f32>,
    last_captured_buffer_id: Option<u32>,
    last_captured_clip_id: Option<u32>,
}

impl Default for SongCaptureState {
    fn default() -> Self {
        Self {
            armed: false,
            recording: false,
            track_index: 0,
            start_bar: 0.0,
            bars: 4,
            duration_bars: 4.0,
            source: SongCaptureSource::LiveT8NoSong,
            buffer_id: 0,
            clip_id: 0,
            label: String::new(),
            target_len: 0,
            write_pos: 0,
            buf_l: Vec::new(),
            buf_r: Vec::new(),
            last_captured_buffer_id: None,
            last_captured_clip_id: None,
        }
    }
}

#[derive(Debug, Clone)]
pub struct SongStudio {
    enabled: bool,
    arrangement: SongArrangement,
    buffers: BTreeMap<u32, SongAudioBuffer>,
    track_filters: [BipolarTrackFilter; MAX_SONG_AUDIO_TRACKS],
    playhead_bars: f64,
    last_evaluated_beat: Option<u32>,
    last_pattern_index: Option<usize>,
    filter_ramp: Option<LinearRamp>,
    crossfader_ramp: Option<LinearRamp>,
    bounded_isolator_active: bool,
    bounded_filter_active: bool,
    bounded_crossfader_active: bool,
    bounded_punch_in_active: bool,
    capture: SongCaptureState,
}

impl Default for SongStudio {
    fn default() -> Self {
        Self::new()
    }
}

impl SongStudio {
    pub fn new() -> Self {
        Self {
            enabled: false,
            arrangement: SongArrangement::default(),
            buffers: BTreeMap::new(),
            track_filters: [BipolarTrackFilter::default(); MAX_SONG_AUDIO_TRACKS],
            playhead_bars: 0.0,
            last_evaluated_beat: None,
            last_pattern_index: None,
            filter_ramp: None,
            crossfader_ramp: None,
            bounded_isolator_active: false,
            bounded_filter_active: false,
            bounded_crossfader_active: false,
            bounded_punch_in_active: false,
            capture: SongCaptureState::default(),
        }
    }

    pub fn enabled(&self) -> bool {
        self.enabled
    }

    pub fn set_enabled(&mut self, enabled: bool) {
        self.enabled = enabled;
        if !enabled {
            self.filter_ramp = None;
            self.crossfader_ramp = None;
            self.bounded_isolator_active = false;
            self.bounded_filter_active = false;
            self.bounded_crossfader_active = false;
            self.bounded_punch_in_active = false;
            for f in &mut self.track_filters {
                f.reset();
            }
        } else {
            self.last_evaluated_beat = None;
        }
    }

    pub fn arrangement(&self) -> &SongArrangement {
        &self.arrangement
    }

    pub fn set_arrangement(&mut self, arrangement: SongArrangement) {
        self.arrangement = arrangement.normalized();
        if self.playhead_bars >= self.arrangement.total_bars as f64 {
            self.playhead_bars = 0.0;
            self.last_evaluated_beat = None;
        }
    }

    pub fn seek_bar(&mut self, bar: u16) {
        let clamped = bar.min(self.arrangement.total_bars.saturating_sub(1));
        self.seek_position(clamped as f32);
    }

    pub fn seek_position(&mut self, bar_pos: f32) {
        let max_pos = (self.arrangement.total_bars as f32 - 0.0625).max(0.0);
        let clamped = if bar_pos.is_finite() {
            bar_pos.clamp(0.0, max_pos)
        } else {
            0.0
        };
        self.playhead_bars = clamped as f64;
        self.last_evaluated_beat = None;
        self.last_pattern_index = None;
        self.filter_ramp = None;
        self.crossfader_ramp = None;
        for f in &mut self.track_filters {
            f.reset();
        }
    }

    pub fn reset_playhead_for_start(&mut self) {
        self.last_evaluated_beat = None;
        self.last_pattern_index = None;
        self.filter_ramp = None;
        self.crossfader_ramp = None;
        for f in &mut self.track_filters {
            f.reset();
        }
    }

    pub fn load_buffer(&mut self, buffer_id: u32, samples_l: Vec<f32>, samples_r: Vec<f32>) {
        let len = samples_l.len().min(samples_r.len());
        if len == 0 {
            self.buffers.remove(&buffer_id);
            return;
        }
        self.buffers.insert(
            buffer_id,
            SongAudioBuffer {
                samples_l: samples_l[..len].to_vec(),
                samples_r: samples_r[..len].to_vec(),
            },
        );
    }

    pub fn remove_buffer(&mut self, buffer_id: u32) {
        self.buffers.remove(&buffer_id);
    }

    pub fn buffer(&self, buffer_id: u32) -> Option<&SongAudioBuffer> {
        self.buffers.get(&buffer_id)
    }

    pub fn clone_buffers(&self) -> BTreeMap<u32, SongAudioBuffer> {
        self.buffers.clone()
    }

    pub fn buffer_waveform_peaks(&self, buffer_id: u32, bins: usize) -> Vec<f32> {
        let Some(buf) = self.buffers.get(&buffer_id) else {
            return Vec::new();
        };
        let len = buf.samples_l.len().min(buf.samples_r.len());
        let safe_bins = bins.clamp(8, 256);
        if len == 0 {
            return Vec::new();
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
        peaks
    }

    #[allow(clippy::too_many_arguments)]
    pub fn arm_capture(
        &mut self,
        track_index: usize,
        start_bar: f32,
        bars: u8,
        duration_bars: f32,
        source: SongCaptureSource,
        buffer_id: u32,
        clip_id: u32,
        label: String,
        bpm: f32,
        sample_rate: f32,
        engine_playing: bool,
    ) {
        let effective_bars = if duration_bars.is_finite() && duration_bars > 0.0 {
            duration_bars.clamp(0.0625, 16.0)
        } else if bars == 0 {
            // FREE mode: record up to 16 bars until stopped early
            16.0
        } else {
            bars.clamp(1, 16) as f32
        };
        let safe_bpm = bpm.clamp(40.0, 300.0);
        let sr = sample_rate.max(8_000.0);
        // Cap capture at ~40 seconds stereo (~1.92M frames @ 48 kHz) to bound RAM safely on iPad/WASM.
        let max_frames = (sr * 40.0).ceil() as usize;
        let target_len = ((60.0 / safe_bpm) * 4.0 * effective_bars * sr)
            .round()
            .clamp(64.0, max_frames as f32) as usize;
        let max_start = (self.arrangement.total_bars as f32 - 0.0625).max(0.0);
        self.capture.track_index = track_index.min(MAX_SONG_AUDIO_TRACKS - 1);
        self.capture.start_bar = if start_bar.is_finite() {
            start_bar.clamp(0.0, max_start)
        } else {
            0.0
        };
        self.capture.bars = bars;
        self.capture.duration_bars = effective_bars;
        self.capture.source = source;
        self.capture.buffer_id = buffer_id;
        self.capture.clip_id = clip_id;
        self.capture.label = if label.is_empty() {
            format!("Layer {} Take", self.capture.track_index + 1)
        } else {
            label
        };
        self.capture.target_len = target_len;
        self.capture.write_pos = 0;
        self.capture.buf_l = vec![0.0_f32; target_len];
        self.capture.buf_r = vec![0.0_f32; target_len];
        if engine_playing {
            self.capture.armed = true;
            self.capture.recording = false;
        } else {
            self.capture.armed = false;
            self.capture.recording = true;
        }
    }

    pub fn finish_capture_early(&mut self, bpm: f32, sample_rate: f32) {
        if !self.capture.recording || self.capture.write_pos < 64 {
            self.cancel_capture();
            return;
        }
        self.finalize_capture_buffer(bpm, sample_rate);
    }

    fn finalize_capture_buffer(&mut self, bpm: f32, sample_rate: f32) {
        let len = self.capture.write_pos.min(self.capture.buf_l.len());
        if len < 64 {
            self.cancel_capture();
            return;
        }
        let buffer_id = self.capture.buffer_id;
        let clip_id = self.capture.clip_id;
        let mut samples_l = self.capture.buf_l[..len].to_vec();
        let mut samples_r = self.capture.buf_r[..len].to_vec();

        // Short 64-sample click-free linear fade-out at the end
        let fade = len.min(64);
        for i in 0..fade {
            let gain = (fade - 1 - i) as f32 / fade as f32;
            let idx = len - fade + i;
            samples_l[idx] *= gain;
            samples_r[idx] *= gain;
        }

        let safe_bpm = bpm.clamp(40.0, 300.0);
        let sr = sample_rate.max(8_000.0);
        let samples_per_bar = (60.0 / safe_bpm) * 4.0 * sr;
        let captured_bars = (len as f32 / samples_per_bar).max(0.0625);

        self.load_buffer(buffer_id, samples_l, samples_r);

        // Replace or append clip on the arrangement so audio plays immediately in Song mode
        self.arrangement.audio_clips.retain(|c| c.id != clip_id);
        self.arrangement.audio_clips.push(SongAudioClip {
            id: clip_id,
            track_index: self.capture.track_index,
            buffer_id,
            start_bar: self.capture.start_bar,
            length_bars: captured_bars,
            gain: 1.0,
            muted: false,
            loop_buffer: true,
            label: self.capture.label.clone(),
            playback_rate: 1.0,
            stretch_mode: SamplePitchMode::Varispeed,
            source_bars: captured_bars,
        });

        self.capture.last_captured_buffer_id = Some(buffer_id);
        self.capture.last_captured_clip_id = Some(clip_id);
        self.capture.recording = false;
        self.capture.armed = false;
        self.capture.write_pos = 0;
        self.capture.target_len = 0;
        self.capture.buf_l.clear();
        self.capture.buf_r.clear();
    }

    pub fn cancel_capture(&mut self) {
        self.capture.armed = false;
        self.capture.recording = false;
        self.capture.write_pos = 0;
        self.capture.target_len = 0;
        self.capture.buf_l.clear();
        self.capture.buf_r.clear();
    }

    pub fn on_bar_wrapped(&mut self) {
        if self.capture.armed {
            self.capture.armed = false;
            self.capture.recording = true;
            self.capture.write_pos = 0;
        }
    }

    pub fn current_bar(&self) -> u16 {
        let pos = (self.playhead_bars + 1.0e-9).max(0.0);
        (pos.floor() as u16).min(self.arrangement.total_bars.saturating_sub(1))
    }

    pub fn current_beat(&self) -> u8 {
        let pos = (self.playhead_bars + 1.0e-9).max(0.0);
        (((pos - pos.floor()) * 4.0).floor() as u8).min(3)
    }

    pub fn playhead_bars(&self) -> f32 {
        self.playhead_bars as f32
    }

    pub fn capture_armed(&self) -> bool {
        self.capture.armed
    }

    pub fn capture_recording(&self) -> bool {
        self.capture.recording
    }

    pub fn capture_progress(&self) -> f32 {
        if self.capture.recording && self.capture.target_len > 0 {
            (self.capture.write_pos as f32 / self.capture.target_len as f32).clamp(0.0, 1.0)
        } else {
            0.0
        }
    }

    pub fn last_captured_buffer_id(&self) -> Option<u32> {
        self.capture.last_captured_buffer_id
    }

    pub fn last_captured_clip_id(&self) -> Option<u32> {
        self.capture.last_captured_clip_id
    }

    /// Evaluates Song clock, pattern lane, automation triggers, and smooth ramps for the current sample.
    pub fn advance_frame(
        &mut self,
        bpm: f32,
        sample_rate: f32,
        current_master_filter: f32,
        current_crossfader: f32,
    ) -> SongFrameDirective {
        let mut dir = SongFrameDirective::default();
        if !self.enabled {
            return dir;
        }

        let bar_idx = self.current_bar();
        let beat_idx = self.current_beat();
        let global_beat = (bar_idx as u32) * 4 + (beat_idx as u32);

        // 1. Evaluate Pattern Lane for current bar
        let any_audio_solo = self.arrangement.tracks.iter().any(|t| t.solo);
        let t8_silenced = self.arrangement.t8_muted || (any_audio_solo && !self.arrangement.t8_solo);

        if !self.arrangement.pattern_clips.is_empty() {
            dir.pattern_eval.lane_controls_pattern = true;
            let pos_bars = (self.playhead_bars + 1.0e-9).max(0.0);
            if let Some(clip) = self.arrangement.pattern_clips.iter().find(|c| {
                !c.muted
                    && pos_bars >= c.start_bar as f64
                    && pos_bars < (c.start_bar as f64 + c.length_bars as f64)
            }) {
                dir.pattern_eval.active_pattern = Some(clip.pattern_index);
                dir.pattern_eval.drum_mute_mask = if t8_silenced { 0x3F } else { clip.drum_mute_mask };
                dir.pattern_eval.bass_muted = t8_silenced || clip.bass_muted;
                if self.last_pattern_index != Some(clip.pattern_index) {
                    dir.pattern_eval.pattern_changed = true;
                    self.last_pattern_index = Some(clip.pattern_index);
                }
            } else {
                // Breakdown bar: no active pattern clip -> mute T-8 drums & bass during this bar
                dir.pattern_eval.active_pattern = None;
                dir.pattern_eval.drum_mute_mask = 0x3F;
                dir.pattern_eval.bass_muted = true;
                self.last_pattern_index = None;
            }
        } else if t8_silenced {
            // No pattern clips yet, but user muted T-8 or soloed an audio layer -> silence live T-8 cleanly
            dir.pattern_eval.drum_mute_mask = 0x3F;
            dir.pattern_eval.bass_muted = true;
        }

        // 2. Fire bar/beat-aligned point-in-time Automation Events (duration_bars == 0.0) on beat entry
        if self.last_evaluated_beat != Some(global_beat) {
            self.last_evaluated_beat = Some(global_beat);
            for ev in &self.arrangement.automation_events {
                if ev.duration_bars > 0.0 {
                    continue;
                }
                if ev.bar == bar_idx && ev.beat == beat_idx {
                    match ev.action {
                        SongAutomationAction::SetMasterFilter { value, ramp_bars }
                            if ramp_bars > 0 =>
                        {
                            self.filter_ramp = Some(LinearRamp {
                                start_bar: self.playhead_bars,
                                end_bar: self.playhead_bars + ramp_bars as f64,
                                start_val: current_master_filter.clamp(-1.0, 1.0),
                                end_val: value.clamp(-1.0, 1.0),
                            });
                        }
                        SongAutomationAction::SetCrossfader { value, ramp_bars }
                            if ramp_bars > 0 =>
                        {
                            self.crossfader_ramp = Some(LinearRamp {
                                start_bar: self.playhead_bars,
                                end_bar: self.playhead_bars + ramp_bars as f64,
                                start_val: current_crossfader.clamp(0.0, 1.0),
                                end_val: value.clamp(0.0, 1.0),
                            });
                        }
                        other => {
                            // Clear any conflicting ramp when an instant filter/crossfader/reset fires
                            match other {
                                SongAutomationAction::SetMasterFilter { .. }
                                | SongAutomationAction::ResetMasterDj
                                | SongAutomationAction::TriggerDropSnapback { .. } => {
                                    self.filter_ramp = None;
                                }
                                _ => {}
                            }
                            match other {
                                SongAutomationAction::SetCrossfader { .. }
                                | SongAutomationAction::TriggerDropSnapback { .. } => {
                                    self.crossfader_ramp = None;
                                }
                                _ => {}
                            }
                            if dir.automation_count < MAX_AUTOMATION_PER_FRAME {
                                dir.automation_actions[dir.automation_count] = Some(other);
                                dir.automation_count += 1;
                            }
                        }
                    }
                }
            }
        }

        // 3. Evaluate continuous smooth ramps (legacy point-in-time events)
        if let Some(ramp) = self.filter_ramp {
            let (val, done) = ramp.eval(self.playhead_bars);
            dir.master_filter_override = Some(val);
            if done {
                self.filter_ramp = None;
            }
        }
        if let Some(ramp) = self.crossfader_ramp {
            let (val, done) = ramp.eval(self.playhead_bars);
            dir.crossfader_override = Some(val);
            if done {
                self.crossfader_ramp = None;
            }
        }

        // 3b. Evaluate WYSIWYG bounded FX regions (duration_bars > 0.0) with auto-restore on exit/seek
        let pos_bars_fx = (self.playhead_bars + 1.0e-9).max(0.0);
        let mut active_isolator: Option<(f32, f32, f32, bool, bool, bool)> = None;
        let mut active_filter: Option<f32> = None;
        let mut active_crossfader: Option<f32> = None;
        let mut active_punch_in: Option<PunchInFx> = None;

        for ev in &self.arrangement.automation_events {
            if ev.duration_bars <= 0.0 {
                continue;
            }
            let ev_start = ev.bar as f64 + ev.beat as f64 * 0.25;
            let ev_dur = ev.duration_bars as f64;
            let ev_end = ev_start + ev_dur;
            if pos_bars_fx < ev_start || pos_bars_fx >= ev_end {
                continue;
            }
            match ev.action {
                SongAutomationAction::SetIsolator {
                    low,
                    mid,
                    high,
                    low_kill,
                    mid_kill,
                    high_kill,
                } => {
                    active_isolator = Some((
                        low.clamp(0.0, 2.0),
                        mid.clamp(0.0, 2.0),
                        high.clamp(0.0, 2.0),
                        low_kill,
                        mid_kill,
                        high_kill,
                    ));
                }
                SongAutomationAction::SetMasterFilter { value, ramp_bars } => {
                    let target = value.clamp(-1.0, 1.0);
                    let v = if ramp_bars > 0 {
                        let t = ((pos_bars_fx - ev_start) / ev_dur).clamp(0.0, 1.0) as f32;
                        target * t
                    } else {
                        target
                    };
                    active_filter = Some(v);
                }
                SongAutomationAction::SetCrossfader { value, ramp_bars } => {
                    let target = value.clamp(0.0, 1.0);
                    let v = if ramp_bars > 0 {
                        let t = ((pos_bars_fx - ev_start) / ev_dur).clamp(0.0, 1.0) as f32;
                        target * t
                    } else {
                        target
                    };
                    active_crossfader = Some(v);
                }
                SongAutomationAction::SetPunchInFx { fx } => {
                    active_punch_in = Some(fx);
                }
                _ => {}
            }
        }

        if let Some(iso) = active_isolator {
            dir.isolator_override = Some(iso);
            self.bounded_isolator_active = true;
        } else if self.bounded_isolator_active {
            dir.isolator_override = Some((1.0, 1.0, 1.0, false, false, false));
            self.bounded_isolator_active = false;
        }

        if let Some(f) = active_filter {
            dir.master_filter_override = Some(f);
            self.bounded_filter_active = true;
        } else if self.bounded_filter_active {
            dir.master_filter_override = Some(0.0);
            self.bounded_filter_active = false;
        }

        if let Some(xf) = active_crossfader {
            dir.crossfader_override = Some(xf);
            self.bounded_crossfader_active = true;
        } else if self.bounded_crossfader_active {
            dir.crossfader_override = Some(0.0);
            self.bounded_crossfader_active = false;
        }

        if let Some(fx) = active_punch_in {
            dir.punch_in_override = Some(fx);
            self.bounded_punch_in_active = true;
        } else if self.bounded_punch_in_active {
            dir.punch_in_override = Some(PunchInFx::Off);
            self.bounded_punch_in_active = false;
        }

        // 4. Advance continuous playhead by 1 sample
        let safe_bpm = bpm.clamp(40.0, 300.0) as f64;
        let samples_per_bar = (60.0 / safe_bpm) * 4.0 * sample_rate.max(8_000.0) as f64;
        self.playhead_bars += 1.0 / samples_per_bar;

        if self.arrangement.loop_enabled {
            let loop_end = self.arrangement.loop_end_bar.max(1) as f64;
            let loop_start = self
                .arrangement
                .loop_start_bar
                .min(self.arrangement.loop_end_bar.saturating_sub(1)) as f64;
            if self.playhead_bars >= loop_end {
                self.playhead_bars = loop_start + (self.playhead_bars - loop_end);
                self.last_evaluated_beat = None;
            }
        } else if self.playhead_bars >= self.arrangement.total_bars as f64 {
            self.playhead_bars = self.arrangement.total_bars as f64;
            dir.song_ended = true;
        }

        dir
    }

    /// Mixes all active Song audio clips across the 8 tracks for the current playhead sample.
    pub fn process_audio_tracks(&mut self, bpm: f32, sample_rate: f32, sc_env: f32) -> SongMixOut {
        if !self.enabled || self.arrangement.audio_clips.is_empty() {
            return SongMixOut::default();
        }

        let safe_bpm = bpm.clamp(40.0, 300.0) as f64;
        let sr = sample_rate.max(8_000.0);
        let samples_per_bar = (60.0 / safe_bpm) * 4.0 * sr as f64;
        let pos_bars = self.playhead_bars;

        let any_solo = self.arrangement.t8_solo || self.arrangement.tracks.iter().any(|t| t.solo);
        let mut track_l = [0.0_f32; MAX_SONG_AUDIO_TRACKS];
        let mut track_r = [0.0_f32; MAX_SONG_AUDIO_TRACKS];
        let mut track_active = [false; MAX_SONG_AUDIO_TRACKS];

        for clip in &self.arrangement.audio_clips {
            if clip.muted {
                continue;
            }
            let start = clip.start_bar as f64;
            let end = clip.start_bar as f64 + clip.length_bars as f64;
            if pos_bars < start || pos_bars >= end {
                continue;
            }
            let t_idx = clip.track_index.min(MAX_SONG_AUDIO_TRACKS - 1);
            let track = &self.arrangement.tracks[t_idx];
            if track.muted || (any_solo && !track.solo) {
                continue;
            }
            let Some(buf) = self.buffers.get(&clip.buffer_id) else {
                continue;
            };
            let buf_len = buf.samples_l.len().min(buf.samples_r.len());
            if buf_len == 0 {
                continue;
            }
            let offset_samples = ((pos_bars - start) * samples_per_bar).max(0.0);
            let rate = clip.playback_rate.clamp(0.25, 4.0) as f64;
            let (sl, sr_sample) = if clip.stretch_mode == SamplePitchMode::TimeStretch
                && (rate - 1.0).abs() > 1e-3
            {
                // Stateless, deterministic, zero-allocation 2-grain Hann OLA Time-Stretch (~42ms grain)
                let g = (sr as f64 * 0.042).clamp(512.0, 4096.0);
                let half_g = g * 0.5;

                // Grain 0
                let k0 = (offset_samples / g).floor();
                let grain0_start_out = k0 * g;
                let phase0 = (offset_samples - grain0_start_out) / g;
                let win0 = (0.5 * (1.0 - (2.0 * std::f64::consts::PI * phase0).cos())) as f32;
                let src_pos0 = grain0_start_out * rate + (offset_samples - grain0_start_out);

                // Grain 1 (shifted by G * 0.5 so win0 + win1 == 1.0 exactly)
                let k1 = ((offset_samples + half_g) / g).floor();
                let grain1_start_out = k1 * g - half_g;
                let phase1 = (offset_samples - grain1_start_out) / g;
                let win1 = (0.5 * (1.0 - (2.0 * std::f64::consts::PI * phase1).cos())) as f32;
                let anchor1 = grain1_start_out.max(0.0);
                let src_pos1 = anchor1 * rate + (offset_samples - anchor1);

                let (l0, r0) = read_buf_interp(buf, buf_len, src_pos0, clip.loop_buffer);
                let (l1, r1) = read_buf_interp(buf, buf_len, src_pos1, clip.loop_buffer);
                (l0 * win0 + l1 * win1, r0 * win0 + r1 * win1)
            } else {
                // Varispeed (or unity 1.0x): fractional linear interpolation
                let src_pos = offset_samples * rate;
                read_buf_interp(buf, buf_len, src_pos, clip.loop_buffer)
            };

            let gain = clip.gain.clamp(0.0, 2.0);
            track_l[t_idx] += sl * gain;
            track_r[t_idx] += sr_sample * gain;
            track_active[t_idx] = true;
        }

        let mut out = SongMixOut::default();
        for t_idx in 0..MAX_SONG_AUDIO_TRACKS {
            if !track_active[t_idx] {
                continue;
            }
            let track = &self.arrangement.tracks[t_idx];
            let (fl, fr) = self.track_filters[t_idx].process(
                track_l[t_idx],
                track_r[t_idx],
                track.filter,
                sr,
            );
            let sc_duck = 1.0 - (track.sidechain.clamp(0.0, 1.0) * sc_env.clamp(0.0, 1.0) * 0.85);
            let level = track.level.clamp(0.0, 2.0) * sc_duck;
            // Constant-power-ish balance pan
            let pan = track.pan.clamp(-1.0, 1.0);
            let gain_l = level * (1.0 - pan.max(0.0));
            let gain_r = level * (1.0 + pan.min(0.0));
            let sl = fl * gain_l;
            let sr_val = fr * gain_r;
            out.left += sl;
            out.right += sr_val;
            let send = track.fx_send.clamp(0.0, 1.0);
            if send > 0.001 {
                out.fx_send_l += sl * send;
                out.fx_send_r += sr_val * send;
            }
        }

        out
    }

    /// Captures one stereo sample into the active internal layer recording buffer if recording.
    #[allow(clippy::too_many_arguments)]
    pub fn feed_capture_frame(
        &mut self,
        live_t8_l: f32,
        live_t8_r: f32,
        drums_l: f32,
        drums_r: f32,
        bass: f32,
        full_l: f32,
        full_r: f32,
        bpm: f32,
        sample_rate: f32,
    ) {
        if !self.capture.recording {
            return;
        }
        let (in_l, in_r) = match self.capture.source {
            SongCaptureSource::LiveT8NoSong => (live_t8_l.tanh(), live_t8_r.tanh()),
            SongCaptureSource::DrumsOnly => (drums_l.tanh(), drums_r.tanh()),
            SongCaptureSource::BassOnly => (bass.tanh(), bass.tanh()),
            SongCaptureSource::FullMix => (full_l, full_r),
        };
        if self.capture.write_pos < self.capture.buf_l.len() {
            self.capture.buf_l[self.capture.write_pos] = in_l;
            self.capture.buf_r[self.capture.write_pos] = in_r;
            self.capture.write_pos += 1;
        }
        if self.capture.write_pos >= self.capture.target_len {
            self.finalize_capture_buffer(bpm, sample_rate);
        }
    }
}

#[inline]
fn read_buf_interp(
    buf: &SongAudioBuffer,
    buf_len: usize,
    pos: f64,
    loop_buffer: bool,
) -> (f32, f32) {
    if buf_len == 0 || pos < 0.0 {
        return (0.0, 0.0);
    }
    let len_f = buf_len as f64;
    let wrapped = if pos < len_f {
        pos
    } else if loop_buffer {
        pos.rem_euclid(len_f)
    } else {
        return (0.0, 0.0);
    };
    let i0 = (wrapped.floor() as usize).min(buf_len - 1);
    let frac = (wrapped - i0 as f64) as f32;
    let i1 = if i0 + 1 < buf_len {
        i0 + 1
    } else if loop_buffer {
        0
    } else {
        i0
    };
    let l = buf.samples_l[i0] + (buf.samples_l[i1] - buf.samples_l[i0]) * frac;
    let r = buf.samples_r[i0] + (buf.samples_r[i1] - buf.samples_r[i0]) * frac;
    (l, r)
}
