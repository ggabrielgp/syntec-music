use crate::params::{
    BassParams, ControlAllParams, DrumTrack, FxParams, KitParams, MasterDjParams, PerformanceScene,
};

/// Zero-allocation, Copy/stack performance processor owning per-sample slewed
/// Scene A<->B crossfader, morphed Scene offsets, and Control All live offsets.
#[derive(Debug, Clone, Copy)]
pub struct PerformanceProcessor {
    slew_coeff: f32,
    slew_crossfader: f32,
    slew_scene: PerformanceScene,
    slew_ctrl_decay: f32,
    slew_ctrl_tune: f32,
    slew_ctrl_filter: f32,
    slew_ctrl_drive: f32,
    slew_ctrl_send: f32,
}

impl PerformanceProcessor {
    pub fn new(sample_rate: f32) -> Self {
        let sr = sample_rate.max(8_000.0);
        let slew_coeff = 1.0 - (-1.0 / (0.008 * sr)).exp();
        Self {
            slew_coeff,
            slew_crossfader: 0.0,
            slew_scene: PerformanceScene::default(),
            slew_ctrl_decay: 0.0,
            slew_ctrl_tune: 0.0,
            slew_ctrl_filter: 0.0,
            slew_ctrl_drive: 0.0,
            slew_ctrl_send: 0.0,
        }
    }

    pub fn crossfader(&self) -> f32 {
        self.slew_crossfader
    }

    pub fn reset(&mut self) {
        self.slew_crossfader = 0.0;
        self.slew_scene = PerformanceScene::default();
        self.slew_ctrl_decay = 0.0;
        self.slew_ctrl_tune = 0.0;
        self.slew_ctrl_filter = 0.0;
        self.slew_ctrl_drive = 0.0;
        self.slew_ctrl_send = 0.0;
    }

    #[inline]
    fn slew_value(current: f32, target: f32, coeff: f32) -> f32 {
        let next = current + (target - current) * coeff;
        if (next - target).abs() < 1e-5 {
            target
        } else {
            next
        }
    }

    #[inline]
    fn lerp(a: f32, b: f32, t: f32) -> f32 {
        a + (b - a) * t
    }

    #[inline]
    fn lerp_scene(a: PerformanceScene, b: PerformanceScene, t: f32) -> PerformanceScene {
        PerformanceScene {
            bass_cutoff: Self::lerp(a.bass_cutoff, b.bass_cutoff, t),
            bass_resonance: Self::lerp(a.bass_resonance, b.bass_resonance, t),
            bass_env_mod: Self::lerp(a.bass_env_mod, b.bass_env_mod, t),
            bass_decay: Self::lerp(a.bass_decay, b.bass_decay, t),
            drum_decay: Self::lerp(a.drum_decay, b.drum_decay, t),
            drum_tune: Self::lerp(a.drum_tune, b.drum_tune, t),
            delay_send: Self::lerp(a.delay_send, b.delay_send, t),
            reverb_send: Self::lerp(a.reverb_send, b.reverb_send, t),
            overdrive_drive: Self::lerp(a.overdrive_drive, b.overdrive_drive, t),
            dj_filter: Self::lerp(a.dj_filter, b.dj_filter, t),
            iso_low: Self::lerp(a.iso_low, b.iso_low, t),
            iso_mid: Self::lerp(a.iso_mid, b.iso_mid, t),
            iso_high: Self::lerp(a.iso_high, b.iso_high, t),
        }
    }

    pub fn snap_to(
        &mut self,
        scene_a: &PerformanceScene,
        scene_b: &PerformanceScene,
        crossfader: f32,
        control_all: &ControlAllParams,
    ) {
        let cf = crossfader.clamp(0.0, 1.0);
        let a = scene_a.clamped();
        let b = scene_b.clamped();
        let c = control_all.clamped();
        self.slew_crossfader = cf;
        self.slew_scene = Self::lerp_scene(a, b, cf);
        self.slew_ctrl_decay = c.decay;
        self.slew_ctrl_tune = c.tune;
        self.slew_ctrl_filter = c.filter;
        self.slew_ctrl_drive = c.drive;
        self.slew_ctrl_send = c.send;
    }

    #[allow(clippy::too_many_arguments)]
    pub fn apply_to_frame(
        &mut self,
        scene_a: &PerformanceScene,
        scene_b: &PerformanceScene,
        crossfader: f32,
        control_all: &ControlAllParams,
        kit: &mut KitParams,
        bass: &mut BassParams,
        fx: &mut FxParams,
        dj: &mut MasterDjParams,
    ) {
        let cf_target = crossfader.clamp(0.0, 1.0);
        self.slew_crossfader = Self::slew_value(self.slew_crossfader, cf_target, self.slew_coeff);

        let a = scene_a.clamped();
        let b = scene_b.clamped();
        let c = control_all.clamped();
        let target_scene = Self::lerp_scene(a, b, self.slew_crossfader);
        let k = self.slew_coeff;

        self.slew_scene = PerformanceScene {
            bass_cutoff: Self::slew_value(self.slew_scene.bass_cutoff, target_scene.bass_cutoff, k),
            bass_resonance: Self::slew_value(self.slew_scene.bass_resonance, target_scene.bass_resonance, k),
            bass_env_mod: Self::slew_value(self.slew_scene.bass_env_mod, target_scene.bass_env_mod, k),
            bass_decay: Self::slew_value(self.slew_scene.bass_decay, target_scene.bass_decay, k),
            drum_decay: Self::slew_value(self.slew_scene.drum_decay, target_scene.drum_decay, k),
            drum_tune: Self::slew_value(self.slew_scene.drum_tune, target_scene.drum_tune, k),
            delay_send: Self::slew_value(self.slew_scene.delay_send, target_scene.delay_send, k),
            reverb_send: Self::slew_value(self.slew_scene.reverb_send, target_scene.reverb_send, k),
            overdrive_drive: Self::slew_value(self.slew_scene.overdrive_drive, target_scene.overdrive_drive, k),
            dj_filter: Self::slew_value(self.slew_scene.dj_filter, target_scene.dj_filter, k),
            iso_low: Self::slew_value(self.slew_scene.iso_low, target_scene.iso_low, k),
            iso_mid: Self::slew_value(self.slew_scene.iso_mid, target_scene.iso_mid, k),
            iso_high: Self::slew_value(self.slew_scene.iso_high, target_scene.iso_high, k),
        };
        self.slew_ctrl_decay = Self::slew_value(self.slew_ctrl_decay, c.decay, k);
        self.slew_ctrl_tune = Self::slew_value(self.slew_ctrl_tune, c.tune, k);
        self.slew_ctrl_filter = Self::slew_value(self.slew_ctrl_filter, c.filter, k);
        self.slew_ctrl_drive = Self::slew_value(self.slew_ctrl_drive, c.drive, k);
        self.slew_ctrl_send = Self::slew_value(self.slew_ctrl_send, c.send, k);

        let scene_neutral = self.slew_scene.is_neutral();
        let ctrl_neutral = self.slew_ctrl_decay == 0.0
            && self.slew_ctrl_tune == 0.0
            && self.slew_ctrl_filter == 0.0
            && self.slew_ctrl_drive == 0.0
            && self.slew_ctrl_send == 0.0;

        // Fast-path transparency: preserve bit-identical Phase 1 neutral output.
        if scene_neutral && ctrl_neutral {
            return;
        }

        let s = self.slew_scene;
        let c_decay = self.slew_ctrl_decay;
        let c_tune = self.slew_ctrl_tune;
        let c_filter = self.slew_ctrl_filter;
        let c_drive = self.slew_ctrl_drive;
        let c_send = self.slew_ctrl_send;

        // Bass offsets (Scene + Control All)
        if s.bass_cutoff != 0.0 || c_filter != 0.0 {
            bass.cutoff = (bass.cutoff + s.bass_cutoff + c_filter).clamp(0.0, 1.0);
        }
        if s.bass_resonance != 0.0 {
            bass.resonance = (bass.resonance + s.bass_resonance).clamp(0.0, 1.0);
        }
        if s.bass_env_mod != 0.0 {
            bass.env_mod = (bass.env_mod + s.bass_env_mod).clamp(0.0, 1.0);
        }
        if s.bass_decay != 0.0 || c_decay != 0.0 {
            bass.decay = (bass.decay + s.bass_decay + c_decay).clamp(0.0, 1.0);
        }
        if s.delay_send != 0.0 || c_send != 0.0 {
            bass.delay_send = (bass.delay_send + s.delay_send + c_send).clamp(0.0, 1.0);
        }
        if s.reverb_send != 0.0 || c_send != 0.0 {
            bass.reverb_send = (bass.reverb_send + s.reverb_send + c_send).clamp(0.0, 1.0);
        }
        let bass_drive_delta = s.overdrive_drive + c_drive;
        if bass_drive_delta != 0.0 {
            let base_od = if bass.overdrive_send > 1e-4 {
                bass.overdrive_send
            } else {
                bass.overdrive
            };
            let next_od = (base_od + bass_drive_delta).clamp(0.0, 1.0);
            bass.overdrive_send = next_od;
            bass.overdrive = next_od;
        }

        // Drum voice offsets (Control All respects Safe Kick on DrumTrack::Bd)
        for track in DrumTrack::ALL {
            let protect_bd = c.safe_kick && track == DrumTrack::Bd;
            let d_decay = s.drum_decay + if protect_bd { 0.0 } else { c_decay };
            let d_tune = s.drum_tune + if protect_bd { 0.0 } else { c_tune };
            let d_delay = s.delay_send + if protect_bd { 0.0 } else { c_send };
            let d_reverb = s.reverb_send + if protect_bd { 0.0 } else { c_send };
            let d_drive = if protect_bd { 0.0 } else { c_drive };

            let v = &mut kit.voices[track.index()];
            if d_decay != 0.0 {
                v.decay = (v.decay + d_decay).clamp(0.0, 1.0);
            }
            if d_tune != 0.0 {
                v.tune = (v.tune + d_tune).clamp(0.0, 1.0);
            }
            if d_delay != 0.0 {
                v.delay_send = (v.delay_send + d_delay).clamp(0.0, 1.0);
            }
            if d_reverb != 0.0 {
                v.reverb_send = (v.reverb_send + d_reverb).clamp(0.0, 1.0);
            }
            if d_drive != 0.0 {
                v.overdrive_send = (v.overdrive_send + d_drive).clamp(0.0, 1.0);
                if v.overdrive_send > 1e-4 {
                    v.overdrive_on = true;
                }
            }
        }

        // Master FX bus overdrive offset
        let fx_drive_delta = s.overdrive_drive + c_drive;
        if fx_drive_delta != 0.0 {
            fx.overdrive_drive = (fx.overdrive_drive + fx_drive_delta).clamp(0.0, 1.0);
        }

        // Master DJ Stage offsets from Scene A<->B
        if s.dj_filter != 0.0 {
            dj.filter = (dj.filter + s.dj_filter).clamp(-1.0, 1.0);
        }
        if s.iso_low != 0.0 {
            dj.iso_low = (dj.iso_low + s.iso_low).clamp(0.0, 2.0);
        }
        if s.iso_mid != 0.0 {
            dj.iso_mid = (dj.iso_mid + s.iso_mid).clamp(0.0, 2.0);
        }
        if s.iso_high != 0.0 {
            dj.iso_high = (dj.iso_high + s.iso_high).clamp(0.0, 2.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn neutral_performance_processor_is_strict_noop() {
        let mut proc = PerformanceProcessor::new(48_000.0);
        let scene_a = PerformanceScene::default();
        let scene_b = PerformanceScene::default();
        let ctrl = ControlAllParams::default();

        let base_kit = KitParams::default();
        let base_bass = BassParams::default();
        let base_fx = FxParams::default();
        let base_dj = MasterDjParams::default();

        for i in 0..256 {
            let mut kit = base_kit;
            let mut bass = base_bass;
            let mut fx = base_fx;
            let mut dj = base_dj;
            let cf = (i as f32 / 255.0).clamp(0.0, 1.0);
            proc.apply_to_frame(&scene_a, &scene_b, cf, &ctrl, &mut kit, &mut bass, &mut fx, &mut dj);
            assert_eq!(kit, base_kit);
            assert_eq!(bass, base_bass);
            assert_eq!(fx, base_fx);
            assert_eq!(dj, base_dj);
        }
    }

    #[test]
    fn crossfader_morphs_smoothly_between_scene_a_and_scene_b() {
        let mut proc = PerformanceProcessor::new(48_000.0);
        let scene_a = PerformanceScene {
            bass_cutoff: -0.2,
            drum_decay: -0.1,
            dj_filter: -0.4,
            iso_low: 0.2,
            ..PerformanceScene::default()
        };
        let scene_b = PerformanceScene {
            bass_cutoff: 0.4,
            drum_decay: 0.3,
            dj_filter: 0.6,
            iso_low: -0.6,
            ..PerformanceScene::default()
        };
        let ctrl = ControlAllParams::default();

        let mut kit = KitParams::default();
        let mut bass = BassParams::default();
        let mut fx = FxParams::default();
        let mut dj = MasterDjParams::default();
        let base_cutoff = bass.cutoff;
        let base_sd_decay = kit.voices[DrumTrack::Sd.index()].decay;

        proc.snap_to(&scene_a, &scene_b, 0.0, &ctrl);
        proc.apply_to_frame(&scene_a, &scene_b, 0.0, &ctrl, &mut kit, &mut bass, &mut fx, &mut dj);
        assert!((bass.cutoff - (base_cutoff - 0.2).clamp(0.0, 1.0)).abs() < 1e-4);
        assert!((kit.voices[DrumTrack::Sd.index()].decay - (base_sd_decay - 0.1).clamp(0.0, 1.0)).abs() < 1e-4);
        assert!((dj.filter - (-0.4)).abs() < 1e-4);
        assert!((dj.iso_low - 1.2).abs() < 1e-4);

        // Slew partway to Scene B (1.0)
        for _ in 0..4_000 {
            kit = KitParams::default();
            bass = BassParams::default();
            fx = FxParams::default();
            dj = MasterDjParams::default();
            proc.apply_to_frame(&scene_a, &scene_b, 1.0, &ctrl, &mut kit, &mut bass, &mut fx, &mut dj);
        }
        assert!((bass.cutoff - (base_cutoff + 0.4).clamp(0.0, 1.0)).abs() < 1e-3);
        assert!((dj.filter - 0.6).abs() < 1e-3);
        assert!((dj.iso_low - 0.4).abs() < 1e-3);

        // Midpoint check via snap_to
        kit = KitParams::default();
        bass = BassParams::default();
        fx = FxParams::default();
        dj = MasterDjParams::default();
        proc.snap_to(&scene_a, &scene_b, 0.5, &ctrl);
        proc.apply_to_frame(&scene_a, &scene_b, 0.5, &ctrl, &mut kit, &mut bass, &mut fx, &mut dj);
        assert!((bass.cutoff - (base_cutoff + 0.1).clamp(0.0, 1.0)).abs() < 1e-4);
        assert!((dj.filter - 0.1).abs() < 1e-4);
        assert!((dj.iso_low - 0.8).abs() < 1e-4);
    }

    #[test]
    fn control_all_safe_kick_protects_bd_while_modulating_other_tracks_and_bass() {
        let mut proc = PerformanceProcessor::new(48_000.0);
        let zero = PerformanceScene::default();
        let ctrl_safe = ControlAllParams {
            decay: 0.25,
            tune: 0.2,
            filter: 0.3,
            drive: 0.35,
            send: 0.2,
            safe_kick: true,
        };

        let base_kit = KitParams::default();
        let base_bass = BassParams::default();
        let base_fx = FxParams::default();
        let mut kit = base_kit;
        let mut bass = base_bass;
        let mut fx = base_fx;
        let mut dj = MasterDjParams::default();

        proc.snap_to(&zero, &zero, 0.0, &ctrl_safe);
        proc.apply_to_frame(&zero, &zero, 0.0, &ctrl_safe, &mut kit, &mut bass, &mut fx, &mut dj);

        // BD must be strictly untouched
        let bd = kit.voices[DrumTrack::Bd.index()];
        let base_bd = base_kit.voices[DrumTrack::Bd.index()];
        assert_eq!(bd.decay, base_bd.decay);
        assert_eq!(bd.tune, base_bd.tune);
        assert_eq!(bd.overdrive_send, base_bd.overdrive_send);
        assert_eq!(bd.overdrive_on, base_bd.overdrive_on);
        assert_eq!(bd.delay_send, base_bd.delay_send);
        assert_eq!(bd.reverb_send, base_bd.reverb_send);

        // Other drum tracks must be modulated
        for track in [DrumTrack::Sd, DrumTrack::Tom, DrumTrack::Hc, DrumTrack::Ch, DrumTrack::Oh] {
            let v = kit.voices[track.index()];
            let bv = base_kit.voices[track.index()];
            assert!(v.decay > bv.decay, "{track:?} decay should increase");
            assert!(v.tune > bv.tune, "{track:?} tune should increase");
            assert!(v.delay_send > bv.delay_send, "{track:?} delay_send should increase");
            assert!(v.reverb_send > bv.reverb_send, "{track:?} reverb_send should increase");
            assert!(v.overdrive_send > bv.overdrive_send, "{track:?} overdrive_send should increase");
        }

        // Bass and master overdrive must be modulated
        assert!(bass.cutoff > base_bass.cutoff);
        assert!(bass.decay > base_bass.decay);
        assert!(bass.overdrive_send > base_bass.overdrive_send);
        assert!(bass.delay_send > base_bass.delay_send);
        assert!(bass.reverb_send > base_bass.reverb_send);
        assert!(fx.overdrive_drive > base_fx.overdrive_drive);

        // With safe_kick: false, BD MUST also be modulated
        let ctrl_unsafe = ControlAllParams {
            safe_kick: false,
            ..ctrl_safe
        };
        let mut kit2 = base_kit;
        let mut bass2 = base_bass;
        let mut fx2 = base_fx;
        let mut dj2 = MasterDjParams::default();
        proc.snap_to(&zero, &zero, 0.0, &ctrl_unsafe);
        proc.apply_to_frame(&zero, &zero, 0.0, &ctrl_unsafe, &mut kit2, &mut bass2, &mut fx2, &mut dj2);
        let bd2 = kit2.voices[DrumTrack::Bd.index()];
        assert!(bd2.decay > base_bd.decay);
        assert!(bd2.tune > base_bd.tune);
        assert!(bd2.overdrive_send > base_bd.overdrive_send);
        assert!(bd2.delay_send > base_bd.delay_send);
        assert!(bd2.reverb_send > base_bd.reverb_send);
    }

    #[test]
    fn returning_to_neutral_settles_to_exact_noop() {
        let mut proc = PerformanceProcessor::new(48_000.0);
        let scene_a = PerformanceScene {
            bass_cutoff: 0.5,
            drum_tune: -0.4,
            ..PerformanceScene::default()
        };
        let zero = PerformanceScene::default();
        let ctrl_on = ControlAllParams {
            decay: 0.3,
            ..ControlAllParams::default()
        };
        let ctrl_off = ControlAllParams::default();

        proc.snap_to(&scene_a, &zero, 0.0, &ctrl_on);
        for _ in 0..8_000 {
            let mut kit = KitParams::default();
            let mut bass = BassParams::default();
            let mut fx = FxParams::default();
            let mut dj = MasterDjParams::default();
            proc.apply_to_frame(&zero, &zero, 0.0, &ctrl_off, &mut kit, &mut bass, &mut fx, &mut dj);
        }

        let base_kit = KitParams::default();
        let base_bass = BassParams::default();
        let base_fx = FxParams::default();
        let base_dj = MasterDjParams::default();
        let mut kit = base_kit;
        let mut bass = base_bass;
        let mut fx = base_fx;
        let mut dj = base_dj;
        proc.apply_to_frame(&zero, &zero, 0.0, &ctrl_off, &mut kit, &mut bass, &mut fx, &mut dj);
        assert_eq!(kit, base_kit);
        assert_eq!(bass, base_bass);
        assert_eq!(fx, base_fx);
        assert_eq!(dj, base_dj);
    }
}
