import React from "react";
import { Upload } from "lucide-react";
import {
  BassParams,
  DRUM_TRACKS,
  DrumTrack,
  DrumVoiceModel,
  DrumVoiceParams,
  DELAY_DIVISIONS,
  EngineCommand,
  FxParams,
  HcMode,
  midiToNoteName,
  Pattern,
  PatternBank,
  PATTERN_SYNC_MODES,
  PatternScope,
  patternCode,
  RHYTHM_SCALES,
  SelectedTrack,
  SubStepMode,
  TelemetrySnapshot,
  TomMode,
  trackIndex,
} from "../types/t8";
import { FullTrackPresetLoader, T8_PRESETS, T8Preset } from "../presets/t8Presets";
import {
  KnobSensitivity,
  LiveHelperAssistMode,
  LiveHelperPhraseBars,
  useAppSettings,
  VernierPosition,
} from "../settings/appSettings";
import { TutorialShaperId } from "../tutorial/lessons";
import { BackupResetSection } from "./BackupResetSection";

export type DrawerTab = "MIXER" | "STEP" | "SOUND" | "SONG" | "PRESETS" | "CONFIG";

interface StudioMenuDrawerProps {
  tab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  bank: PatternBank;
  pattern: Pattern;
  telemetry: TelemetrySnapshot;
  selectedTrack: SelectedTrack;
  onSelectTrack: (track: SelectedTrack) => void;
  page: 0 | 1;
  selectedStep: number;
  onSelectStep: (step: number) => void;
  patternBankIdx: number;
  onSelectPatternBank: (idx: number) => void;
  onEnterPatternMode: () => void;
  sendCommand: (cmd: EngineCommand) => void;
  updateDrumVoice: (track: DrumTrack, patch: Partial<DrumVoiceParams>) => void;
  updateBass: (patch: Partial<BassParams>) => void;
  updateFx: (patch: Partial<FxParams>) => void;
  onLoadMixIn: () => void;
  onLoadPreset: (preset: T8Preset) => void;
  onLoadFullTrackPreset?: (loader: FullTrackPresetLoader) => void;
  onOpenTutorial: () => void;
  onRestoreBank: (bank: PatternBank) => void;
  onFactoryReset: () => void;
  onBeforeBackupMutate: () => void;
  isShaperTarget?: (id: TutorialShaperId) => boolean;
  isShaperArrowTarget?: (id: TutorialShaperId) => boolean;
  onClose: () => void;
}

const SUB_STEPS: { mode: SubStepMode; label: string }[] = [
  { mode: "off", label: "OFF" },
  { mode: "flam", label: "FLAM" },
  { mode: "double", label: "2X" },
  { mode: "triple", label: "3X" },
  { mode: "quad", label: "4X" },
];

const VOICE_MODELS: { id: DrumVoiceModel; label: string }[] = [
  { id: "tr909", label: "TR-909" },
  { id: "tr808", label: "TR-808" },
  { id: "tr606", label: "TR-606" },
];

const HC_MODES: { id: HcMode; label: string }[] = [
  { id: "hand_clap", label: "CLAP" },
  { id: "noise_tom", label: "NOISE TOM" },
  { id: "high_tom", label: "HIGH TOM" },
];

const TOM_MODES: { id: TomMode; label: string }[] = [
  { id: "tom1", label: "tON1 (LOW)" },
  { id: "tom2", label: "tON2 (MID)" },
];

export const StudioMenuDrawer: React.FC<StudioMenuDrawerProps> = ({
  tab,
  onChangeTab,
  bank,
  pattern,
  telemetry,
  selectedTrack,
  onSelectTrack,
  page,
  selectedStep,
  onSelectStep,
  patternBankIdx,
  onSelectPatternBank,
  onEnterPatternMode,
  sendCommand,
  updateDrumVoice,
  updateBass,
  updateFx,
  onLoadMixIn,
  onLoadPreset,
  onLoadFullTrackPreset,
  onOpenTutorial,
  onRestoreBank,
  onFactoryReset,
  onBeforeBackupMutate,
  isShaperTarget,
  isShaperArrowTarget,
  onClose,
}) => {
  const { settings, updateSettings, resetSettings } = useAppSettings();
  const [presetFilter, setPresetFilter] = React.useState<
    "all" | "style" | "classic" | "modern" | "session"
  >("all");
  const shaperAttr = (id: TutorialShaperId, allowArrow = true) => ({
    ...(isShaperTarget?.(id) ? ({ "data-tutorial-active": "true" } as const) : {}),
    ...(allowArrow && isShaperArrowTarget?.(id) ? ({ "data-tutorial-arrow": "true" } as const) : {}),
  });
  const shaperMultiAttr = (
    primary: TutorialShaperId,
    fallback?: TutorialShaperId,
    fallbackArrow = false
  ) => {
    const active = Boolean(isShaperTarget?.(primary) || (fallback && isShaperTarget?.(fallback)));
    const arrow = Boolean(
      isShaperArrowTarget?.(primary) ||
        (fallbackArrow && fallback && isShaperArrowTarget?.(fallback))
    );
    return {
      ...(active ? ({ "data-tutorial-active": "true" } as const) : {}),
      ...(arrow ? ({ "data-tutorial-arrow": "true" } as const) : {}),
    };
  };
  const isBass = selectedTrack === "BASS";
  const activeDrumTrack: DrumTrack = isBass ? "BD" : selectedTrack;
  const activeDrumParams = pattern.kit.voices[trackIndex(activeDrumTrack)];
  const bdParams = pattern.kit.voices[trackIndex("BD")];
  const sdParams = pattern.kit.voices[trackIndex("SD")];
  const tomParams = pattern.kit.voices[trackIndex("TOM")];
  const hcParams = pattern.kit.voices[trackIndex("HC")];

  const focusedDrum = !isBass ? pattern.drum_steps[trackIndex(selectedTrack)][selectedStep] : null;
  const focusedBass = isBass ? pattern.bass_steps[selectedStep] : null;
  const offset = page * 16;

  const motionCount = pattern.motion_steps.filter((m) =>
    Object.values(m).some((v) => v !== null && v !== undefined)
  ).length;

  return (
    <section className="t8-menu-drawer">
      {/* Studio Drawer Tab Header */}
      <div className="t8-drawer-tabs">
        <div className="t8-seg-switch">
          {(["MIXER", "STEP", "SOUND", "SONG", "PRESETS", "CONFIG"] as DrawerTab[]).map((t) => (
            <button key={t} className={tab === t ? "is-on" : ""} onClick={() => onChangeTab(t)}>
              {t === "MIXER"
                ? "MIXER (7 TRACKS)"
                : t === "STEP"
                ? "STEP & MOTION"
                : t === "SOUND"
                ? "SOUND SHAPERS"
                : t === "SONG"
                ? "FILL · CHAIN · MIX IN"
                : t === "PRESETS"
                ? "PRESETS"
                : "CONFIG"}
            </button>
          ))}
        </div>
        <span className="t8-drawer-hint">
          {tab === "MIXER"
            ? "Mezcla las 7 pistas juntas, haz clic en la matriz para combinar sonidos al instante"
            : tab === "STEP"
            ? "Activa ● REC + ▶ PLAY y mueve perillas para grabar Motion en vivo"
            : tab === "SOUND"
            ? "Parámetros oficiales del MENU T-8 v1.02 (AtK, SnPy, CoLr, r.ACC, O.tNp, Od, S.dG, d.Syn)"
            : tab === "SONG"
            ? "Dispara FILL TRG (o SHIFT+F#), encadena patrones y mezcla audio externo en MIX IN"
            : tab === "PRESETS"
            ? "Carga un mix completo en el patrón activo · el resto del banco no se modifica"
            : "Personaliza la barra de perillas, el Live Session Helper y la interacción táctil"}
        </span>
        <button className="t8-desk-pill t8-drawer-close" onClick={onClose} title="Cerrar MIXER / MENU">
          CLOSE
        </button>
      </div>

      <button
        type="button"
        className="t8-tutorial-drawer-entry"
        onClick={onOpenTutorial}
      >
        TUTORIAL INTERACTIVO
      </button>

      <BackupResetSection
        bank={bank}
        onRestoreBank={onRestoreBank}
        onFactoryReset={onFactoryReset}
        onBeforeMutate={onBeforeBackupMutate}
      />

      {tab === "PRESETS" && (() => {
        const stylePresets = T8_PRESETS.filter(
          (preset) => preset.category !== "song" && preset.category !== "session"
        );
        const classicSongPresets = T8_PRESETS.filter(
          (preset) => preset.category === "song" && preset.era === "classic"
        );
        const modernSongPresets = T8_PRESETS.filter(
          (preset) => preset.category === "song" && preset.era === "modern"
        );
        const sessionPresets = T8_PRESETS.filter((preset) => preset.category === "session");
        const renderPresetCard = (preset: T8Preset) => {
          const loaded = pattern.name === preset.pattern.name;
          const cardClasses = [
            "t8-preset-card",
            preset.category === "song" ? "is-song" : "",
            preset.category === "session" ? "is-session" : "",
            preset.era ? `is-${preset.era}` : "",
            loaded ? "is-loaded" : "",
          ]
            .filter(Boolean)
            .join(" ");
          const cardTitle = `Cargar ${preset.name}${
            preset.artist ? ` — ${preset.artist}` : ""
          } (${preset.bpm} BPM) en el patrón activo`;
          const cardContent = (
            <>
              <span className="t8-preset-style">{preset.style}</span>
              <span className="t8-preset-name">{preset.name}</span>
              {preset.artist && (
                <span className="t8-preset-artist" style={{ fontSize: 11, color: "#c2cbd8" }}>
                  {preset.artist}
                </span>
              )}
              {preset.sessionBadge && (
                <span className="t8-preset-session-badge">{preset.sessionBadge}</span>
              )}
              <span className="t8-preset-bpm">{preset.bpm.toFixed(0)} BPM</span>
              <span className="t8-preset-blurb">{preset.blurb}</span>
            </>
          );

          if (preset.fullTrackLoader && onLoadFullTrackPreset) {
            const loader = preset.fullTrackLoader;
            return (
              <div key={preset.id} className={`${cardClasses} has-studio-action`}>
                <button
                  type="button"
                  className="t8-preset-card-main"
                  onClick={() => onLoadPreset(preset)}
                  title={cardTitle}
                >
                  {cardContent}
                </button>
                <button
                  type="button"
                  className="t8-preset-studio-btn"
                  onClick={() => onLoadFullTrackPreset(loader)}
                  title={`Cargar track completo de 64 compases de ${preset.name} y abrir STUDIO`}
                >
                  ⚡ Abrir 64B en STUDIO
                </button>
              </div>
            );
          }

          return (
            <button
              key={preset.id}
              type="button"
              className={cardClasses}
              onClick={() => onLoadPreset(preset)}
              title={cardTitle}
            >
              {cardContent}
            </button>
          );
        };

        return (
          <div
            className="t8-presets-groups"
            style={{ display: "flex", flexDirection: "column", gap: 12 }}
          >
            <div className="t8-presets-filter" role="tablist" aria-label="Filtrar presets">
              <button
                type="button"
                className={`t8-presets-filter-btn ${presetFilter === "all" ? "is-on" : ""}`}
                onClick={() => setPresetFilter("all")}
              >
                Todos ({T8_PRESETS.length})
              </button>
              <button
                type="button"
                className={`t8-presets-filter-btn ${presetFilter === "style" ? "is-on" : ""}`}
                onClick={() => setPresetFilter("style")}
              >
                Estilos ({stylePresets.length})
              </button>
              <button
                type="button"
                className={`t8-presets-filter-btn ${presetFilter === "classic" ? "is-on" : ""}`}
                onClick={() => setPresetFilter("classic")}
              >
                Clásicos ({classicSongPresets.length})
              </button>
              <button
                type="button"
                className={`t8-presets-filter-btn ${presetFilter === "modern" ? "is-on" : ""}`}
                onClick={() => setPresetFilter("modern")}
              >
                DJs Actuales ({modernSongPresets.length})
              </button>
              <button
                type="button"
                className={`t8-presets-filter-btn is-session ${
                  presetFilter === "session" ? "is-on" : ""
                }`}
                onClick={() => setPresetFilter("session")}
              >
                Sesiones ({sessionPresets.length})
              </button>
            </div>

            {(presetFilter === "all" || presetFilter === "style") && (
              <div
                className="t8-presets-group"
                style={{ display: "flex", flexDirection: "column", gap: 6 }}
              >
                <span className="t8-drawer-tag t8-presets-group-title">
                  Estilos ({stylePresets.length})
                </span>
                <div className="t8-preset-grid">{stylePresets.map(renderPresetCard)}</div>
              </div>
            )}

            {(presetFilter === "all" || presetFilter === "classic") && (
              <div
                className="t8-presets-group"
                style={{ display: "flex", flexDirection: "column", gap: 6 }}
              >
                <span className="t8-drawer-tag t8-presets-group-title">
                  Canciones · Clásicos ({classicSongPresets.length})
                </span>
                <div className="t8-preset-grid">{classicSongPresets.map(renderPresetCard)}</div>
              </div>
            )}

            {(presetFilter === "all" || presetFilter === "modern") && (
              <div
                className="t8-presets-group"
                style={{ display: "flex", flexDirection: "column", gap: 6 }}
              >
                <span className="t8-drawer-tag t8-presets-group-title">
                  Canciones · DJs Actuales ({modernSongPresets.length})
                </span>
                <div className="t8-preset-grid">{modernSongPresets.map(renderPresetCard)}</div>
              </div>
            )}

            {(presetFilter === "all" || presetFilter === "session") && (
              <div
                className="t8-presets-group"
                style={{ display: "flex", flexDirection: "column", gap: 6 }}
              >
                <span className="t8-drawer-tag t8-presets-group-title">
                  Sesiones ({sessionPresets.length})
                </span>
                <div className="t8-preset-grid">{sessionPresets.map(renderPresetCard)}</div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ============================================================
          TAB 1: 7-TRACK MULTI-TRACK MATRIX + CHANNEL MIXER CONSOLE
          ============================================================ */}
      {tab === "MIXER" && (
        <div className="t8-mixer-wrap">
          {/* Interactive 7 x 16 Multi-Track Step Matrix */}
          <div className="t8-matrix">
            {DRUM_TRACKS.map((track) => {
              const idx = trackIndex(track);
              const v = pattern.kit.voices[idx];
              return (
                <div key={track} className="t8-matrix-row">
                  <button
                    className={`t8-matrix-label ${selectedTrack === track ? "is-sel" : ""} ${
                      v.muted ? "is-muted" : ""
                    }`}
                    onClick={() => {
                      onSelectTrack(track);
                      sendCommand({ type: "trigger_drum", track, velocity: 0.9, accent: false });
                    }}
                  >
                    {track}
                  </button>
                  <div className="t8-matrix-cells">
                    {Array.from({ length: 16 }, (_, i) => {
                      const s = offset + i;
                      const st = pattern.drum_steps[idx][s];
                      const isPlay = telemetry.playing && telemetry.current_step === s;
                      const out = s >= pattern.last_step;
                      return (
                        <button
                          key={s}
                          className={[
                            "t8-mcell",
                            i % 4 === 0 ? "is-beat" : "",
                            st.active ? (st.accent ? "is-acc" : "is-on") : "",
                            isPlay ? "is-play" : "",
                            out ? "is-out" : "",
                          ].join(" ")}
                          onClick={() => {
                            onSelectTrack(track);
                            onSelectStep(s);
                            sendCommand({
                              type: "set_drum_step",
                              track,
                              step: s,
                              value: { ...st, active: !st.active },
                            });
                          }}
                          title={`${track} paso ${s + 1}`}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Row 7: BASS TB-303 */}
            <div className="t8-matrix-row">
              <button
                className={`t8-matrix-label is-bass ${isBass ? "is-sel" : ""} ${
                  pattern.bass.muted ? "is-muted" : ""
                }`}
                onClick={() => onSelectTrack("BASS")}
              >
                BASS
              </button>
              <div className="t8-matrix-cells">
                {Array.from({ length: 16 }, (_, i) => {
                  const s = offset + i;
                  const st = pattern.bass_steps[s];
                  const isPlay = telemetry.playing && telemetry.bass_step === s;
                  const out = s >= pattern.bass_last_step;
                  return (
                    <button
                      key={s}
                      className={[
                        "t8-mcell",
                        "is-bass-cell",
                        i % 4 === 0 ? "is-beat" : "",
                        st.active ? (st.accent ? "is-acc" : "is-on") : "",
                        isPlay ? "is-play" : "",
                        out ? "is-out" : "",
                      ].join(" ")}
                      onClick={() => {
                        onSelectTrack("BASS");
                        onSelectStep(s);
                        sendCommand({
                          type: "set_bass_step",
                          step: s,
                          value: { ...st, active: !st.active },
                        });
                      }}
                      title={`BASS paso ${s + 1} (${midiToNoteName(st.note)})`}
                    >
                      {st.active ? midiToNoteName(st.note).replace(/\d/, "") : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 7-Channel Console Mixer Strips (LEVEL, GAIN, PAN, DLY, REV, OD, MUTE) */}
          <div className="t8-mixer-strips">
            {DRUM_TRACKS.map((track) => {
              const v = pattern.kit.voices[trackIndex(track)];
              return (
                <div
                  key={track}
                  className={`t8-ch-strip ${selectedTrack === track ? "is-sel" : ""}`}
                  onClick={() => onSelectTrack(track)}
                >
                  <div className="t8-ch-head">
                    <span>{track}</span>
                    <button
                      className={`t8-ch-mute ${v.muted ? "is-muted" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateDrumVoice(track, { muted: !v.muted });
                      }}
                    >
                      M
                    </button>
                  </div>
                  <label className="t8-ch-param">
                    <span>LVL</span>
                    <input
                      type="range"
                      min={0}
                      max={120}
                      value={Math.round(v.level * 100)}
                      onChange={(e) => updateDrumVoice(track, { level: Number(e.target.value) / 100 })}
                    />
                  </label>
                  <label className="t8-ch-param">
                    <span>GAIN</span>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      value={Math.round(v.gain * 100)}
                      onChange={(e) => updateDrumVoice(track, { gain: Number(e.target.value) / 100 })}
                    />
                  </label>
                  <label className="t8-ch-param">
                    <span>PAN</span>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={Math.round(v.pan * 100)}
                      onChange={(e) => updateDrumVoice(track, { pan: Number(e.target.value) / 100 })}
                    />
                  </label>
                  <label className="t8-ch-param">
                    <span>DLY</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(v.delay_send * 100)}
                      onChange={(e) =>
                        updateDrumVoice(track, { delay_send: Number(e.target.value) / 100 })
                      }
                    />
                  </label>
                  <label className="t8-ch-param">
                    <span>REV</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(v.reverb_send * 100)}
                      onChange={(e) =>
                        updateDrumVoice(track, { reverb_send: Number(e.target.value) / 100 })
                      }
                    />
                  </label>
                  <label className="t8-ch-param">
                    <span>OD</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(v.overdrive_send * 100)}
                      onChange={(e) =>
                        updateDrumVoice(track, { overdrive_send: Number(e.target.value) / 100 })
                      }
                    />
                  </label>
                </div>
              );
            })}

            {/* Channel 7: BASS TB-303 */}
            <div
              className={`t8-ch-strip is-bass ${isBass ? "is-sel" : ""}`}
              onClick={() => onSelectTrack("BASS")}
            >
              <div className="t8-ch-head">
                <span>BASS</span>
                <button
                  className={`t8-ch-mute ${pattern.bass.muted ? "is-muted" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateBass({ muted: !pattern.bass.muted });
                  }}
                >
                  M
                </button>
              </div>
              <label className="t8-ch-param">
                <span>LVL</span>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={Math.round(pattern.bass.level * 100)}
                  onChange={(e) => updateBass({ level: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="t8-ch-param">
                <span>ACC</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(pattern.bass.accent_amount * 100)}
                  onChange={(e) => updateBass({ accent_amount: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="t8-ch-param">
                <span>OD</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(pattern.bass.overdrive * 100)}
                  onChange={(e) => updateBass({ overdrive: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="t8-ch-param">
                <span>DLY</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(pattern.bass.delay_send * 100)}
                  onChange={(e) => updateBass({ delay_send: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="t8-ch-param">
                <span>REV</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(pattern.bass.reverb_send * 100)}
                  onChange={(e) => updateBass({ reverb_send: Number(e.target.value) / 100 })}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 2: STEP INSPECTOR + POLYRHYTHM LAST STEP + MOTION REC
          ============================================================ */}
      {tab === "STEP" && (
        <>
          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">
                STEP {(selectedStep + 1).toString().padStart(2, "0")} · {selectedTrack}
              </span>

              {!isBass && focusedDrum && (
                <>
                  <label className="t8-mini-slider">
                    VEL {Math.round(focusedDrum.velocity * 100)}
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(focusedDrum.velocity * 100)}
                      onChange={(e) =>
                        sendCommand({
                          type: "set_drum_step",
                          track: selectedTrack,
                          step: selectedStep,
                          value: { ...focusedDrum, velocity: Number(e.target.value) / 100 },
                        })
                      }
                    />
                  </label>
                  <label className="t8-mini-slider">
                    PROB {focusedDrum.probability}%
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={focusedDrum.probability}
                      onChange={(e) =>
                        sendCommand({
                          type: "set_drum_step",
                          track: selectedTrack,
                          step: selectedStep,
                          value: { ...focusedDrum, probability: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="t8-mini-slider">
                    SUB P {focusedDrum.sub_step_probability ?? 100}%
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={focusedDrum.sub_step_probability ?? 100}
                      onChange={(e) =>
                        sendCommand({
                          type: "set_drum_step",
                          track: selectedTrack,
                          step: selectedStep,
                          value: {
                            ...focusedDrum,
                            sub_step_probability: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                  <div className="t8-seg-switch">
                    {SUB_STEPS.map((s) => (
                      <button
                        key={s.mode}
                        className={focusedDrum.sub_step === s.mode ? "is-on" : ""}
                        onClick={() =>
                          sendCommand({
                            type: "set_drum_step",
                            track: selectedTrack,
                            step: selectedStep,
                            value: { ...focusedDrum, sub_step: s.mode },
                          })
                        }
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {isBass && focusedBass && (
                <>
                  <div className="t8-seg-switch">
                    <button
                      onClick={() =>
                        sendCommand({
                          type: "set_bass_step",
                          step: selectedStep,
                          value: { ...focusedBass, note: Math.max(12, focusedBass.note - 12) },
                        })
                      }
                    >
                      -OCT
                    </button>
                    <button
                      onClick={() =>
                        sendCommand({
                          type: "set_bass_step",
                          step: selectedStep,
                          value: { ...focusedBass, note: Math.max(12, focusedBass.note - 1) },
                        })
                      }
                    >
                      -
                    </button>
                    <button className="is-on">{midiToNoteName(focusedBass.note)}</button>
                    <button
                      onClick={() =>
                        sendCommand({
                          type: "set_bass_step",
                          step: selectedStep,
                          value: { ...focusedBass, note: Math.min(96, focusedBass.note + 1) },
                        })
                      }
                    >
                      +
                    </button>
                    <button
                      onClick={() =>
                        sendCommand({
                          type: "set_bass_step",
                          step: selectedStep,
                          value: { ...focusedBass, note: Math.min(96, focusedBass.note + 12) },
                        })
                      }
                    >
                      +OCT
                    </button>
                  </div>
                  <button
                    className={`t8-desk-pill ${focusedBass.slide ? "is-active" : ""}`}
                    onClick={() =>
                      sendCommand({
                        type: "set_bass_step",
                        step: selectedStep,
                        value: {
                          ...focusedBass,
                          slide: !focusedBass.slide,
                          gate: !focusedBass.slide ? 0.95 : 0.55,
                        },
                      })
                    }
                  >
                    SLIDE
                  </button>
                  <button
                    className={`t8-desk-pill ${focusedBass.tie ? "is-active" : ""}`}
                    onClick={() =>
                      sendCommand({
                        type: "set_bass_step",
                        step: selectedStep,
                        value: {
                          ...focusedBass,
                          active: true,
                          tie: !focusedBass.tie,
                          slide: false,
                          gate: !focusedBass.tie ? 0.98 : 0.55,
                        },
                      })
                    }
                  >
                    TIE
                  </button>
                  <label className="t8-mini-slider">
                    TRANS {pattern.bass_transpose ?? 0}
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      value={pattern.bass_transpose ?? 0}
                      onChange={(e) =>
                        sendCommand({ type: "set_bass_transpose", semitones: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="t8-mini-slider">
                    GATE {Math.round(focusedBass.gate * 100)}%
                    <input
                      type="range"
                      min={15}
                      max={95}
                      step={5}
                      value={Math.round(focusedBass.gate * 100)}
                      onChange={(e) =>
                        sendCommand({
                          type: "set_bass_step",
                          step: selectedStep,
                          value: { ...focusedBass, gate: Number(e.target.value) / 100 },
                        })
                      }
                    />
                  </label>
                  <label className="t8-mini-slider">
                    PROB {focusedBass.probability}%
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={focusedBass.probability}
                      onChange={(e) =>
                        sendCommand({
                          type: "set_bass_step",
                          step: selectedStep,
                          value: { ...focusedBass, probability: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                </>
              )}
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">POLYRHYTHM LAST STEP</span>
              <label className="t8-mini-slider">
                RHYTHM {pattern.last_step}
                <input
                  type="range"
                  min={1}
                  max={32}
                  value={pattern.last_step}
                  onChange={(e) =>
                    sendCommand({ type: "set_last_step", last_step: Number(e.target.value) })
                  }
                />
              </label>
              <label className="t8-mini-slider">
                BASS {pattern.bass_last_step}
                <input
                  type="range"
                  min={1}
                  max={32}
                  value={pattern.bass_last_step}
                  onChange={(e) =>
                    sendCommand({ type: "set_bass_last_step", last_step: Number(e.target.value) })
                  }
                />
              </label>
              <div className="t8-seg-switch" title="r.SCL rhythm step scale">
                {RHYTHM_SCALES.map((scale) => (
                  <button
                    key={scale}
                    className={(pattern.rhythm_scale ?? "16") === scale ? "is-on" : ""}
                    onClick={() => sendCommand({ type: "set_rhythm_scale", scale })}
                  >
                    r.SCL {scale}
                  </button>
                ))}
              </div>
              <button
                className={`t8-desk-pill ${pattern.bass_triplet ? "is-active" : ""}`}
                onClick={() =>
                  sendCommand({ type: "set_bass_triplet", enabled: !pattern.bass_triplet })
                }
              >
                b.Tri {pattern.bass_triplet ? "ON" : "OFF"}
              </button>
              <div className="t8-seg-switch" title="P.Syn pattern sync">
                {PATTERN_SYNC_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    className={(pattern.pattern_sync ?? "off") === mode.id ? "is-on" : ""}
                    onClick={() => sendCommand({ type: "set_pattern_sync", mode: mode.id })}
                  >
                    P.Syn {mode.label}
                  </button>
                ))}
              </div>
              <label className="t8-mini-slider">
                MASTER PROB {pattern.fx.master_probability}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={pattern.fx.master_probability}
                  onChange={(e) =>
                    sendCommand({
                      type: "set_master_probability",
                      probability: Number(e.target.value),
                    })
                  }
                />
              </label>
            </div>

            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">MOTION ({motionCount} steps)</span>
              <button
                className={`t8-desk-pill ${pattern.motion_enabled ? "is-active" : ""}`}
                onClick={() =>
                  sendCommand({ type: "set_motion_enabled", enabled: !pattern.motion_enabled })
                }
              >
                {pattern.motion_enabled ? "MOTION ON" : "MOTION OFF"}
              </button>
              <button className="t8-desk-pill" onClick={() => sendCommand({ type: "clear_motion" })}>
                CLEAR MOTION
              </button>
            </div>
          </div>
        </>
      )}

      {/* ============================================================
          TAB 3: OFFICIAL T-8 v1.02 SOUND SHAPERS & SIDECHAIN SOURCE
          ============================================================ */}
      {tab === "SOUND" && (
        <>
          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">BD / SD / TOM / HC SHAPERS</span>
              <label className="t8-mini-slider" {...shaperMultiAttr("bd_attack", "shaper_character", true)}>
                BD AtK {Math.round(bdParams.attack * 255)}
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={Math.round(bdParams.attack * 255)}
                  onChange={(e) => updateDrumVoice("BD", { attack: Number(e.target.value) / 255 })}
                />
              </label>
              <label className="t8-mini-slider" {...shaperMultiAttr("sd_snappy", "shaper_character", false)}>
                SD SnPy {Math.round(sdParams.snappy * 255)}
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={Math.round(sdParams.snappy * 255)}
                  onChange={(e) => updateDrumVoice("SD", { snappy: Number(e.target.value) / 255 })}
                />
              </label>
              <label className="t8-mini-slider" {...shaperMultiAttr("tom_color", "shaper_character", false)}>
                TOM CoLr {Math.round(tomParams.color * 100)}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(tomParams.color * 100)}
                  onChange={(e) => updateDrumVoice("TOM", { color: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="t8-mini-slider" {...shaperMultiAttr("hc_color", "shaper_character", false)}>
                HC CoLr {Math.round(hcParams.color * 100)}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(hcParams.color * 100)}
                  onChange={(e) => updateDrumVoice("HC", { color: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="t8-mini-slider">
                r.ACC {(pattern.kit.rhythm_accent ?? 180) === 0 ? "OFF" : pattern.kit.rhythm_accent ?? 180}
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={pattern.kit.rhythm_accent ?? 180}
                  onChange={(e) =>
                    sendCommand({
                      type: "set_kit_params",
                      params: { ...pattern.kit, rhythm_accent: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <label className="t8-mini-slider">
                b.ACC{" "}
                {Math.round(pattern.bass.accent_amount * 255) === 0
                  ? "OFF"
                  : Math.round(pattern.bass.accent_amount * 255)}
                <input
                  type="range"
                  min={0}
                  max={255}
                  value={Math.round(pattern.bass.accent_amount * 255)}
                  onChange={(e) => updateBass({ accent_amount: Number(e.target.value) / 255 })}
                />
              </label>
              <button
                className={`t8-desk-pill ${pattern.kit.oh_tempo_sync ? "is-active" : ""}`}
                onClick={() =>
                  sendCommand({
                    type: "set_kit_params",
                    params: { ...pattern.kit, oh_tempo_sync: !pattern.kit.oh_tempo_sync },
                  })
                }
              >
                O.tNp {pattern.kit.oh_tempo_sync ? "ON" : "OFF"}
              </button>
              <div className="t8-seg-switch">
                {TOM_MODES.map((m) => {
                  const tomShaperId: TutorialShaperId = m.id === "tom1" ? "tom_low" : "tom_mid";
                  return (
                    <button
                      key={m.id}
                      className={tomParams.tom_mode === m.id ? "is-on" : ""}
                      onClick={() => updateDrumVoice("TOM", { tom_mode: m.id })}
                      {...shaperAttr(tomShaperId)}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              <div className="t8-seg-switch">
                {HC_MODES.map((m) => {
                  const hcShaperId: TutorialShaperId =
                    m.id === "hand_clap"
                      ? "hc_clap"
                      : m.id === "noise_tom"
                      ? "hc_noise_tom"
                      : "hc_high_tom";
                  return (
                    <button
                      key={m.id}
                      className={hcParams.hc_mode === m.id ? "is-on" : ""}
                      onClick={() => updateDrumVoice("HC", { hc_mode: m.id })}
                      {...shaperAttr(hcShaperId)}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">VOICE / 303</span>
              <div className="t8-seg-switch">
                <button
                  className={pattern.bass.waveform === "saw" ? "is-on" : ""}
                  onClick={() => updateBass({ waveform: "saw" })}
                  {...shaperAttr("bass_wave_saw")}
                >
                  303 SAW
                </button>
                <button
                  className={pattern.bass.waveform === "square" ? "is-on" : ""}
                  onClick={() => updateBass({ waveform: "square" })}
                  {...shaperAttr("bass_wave_square")}
                >
                  303 SQR
                </button>
              </div>
              <label className="t8-mini-slider">
                TRANS {pattern.bass_transpose ?? 0}
                <input
                  type="range"
                  min={-12}
                  max={12}
                  value={pattern.bass_transpose ?? 0}
                  onChange={(e) =>
                    sendCommand({ type: "set_bass_transpose", semitones: Number(e.target.value) })
                  }
                />
              </label>
              <div className="t8-seg-switch">
                {VOICE_MODELS.map((m) => {
                  const modelShaperId: TutorialShaperId =
                    m.id === "tr909"
                      ? "bd_model_909"
                      : m.id === "tr808"
                      ? "bd_model_808"
                      : "bd_model_606";
                  return (
                    <button
                      key={m.id}
                      className={activeDrumParams.model === m.id ? "is-on" : ""}
                      onClick={() => updateDrumVoice(activeDrumTrack, { model: m.id })}
                      {...shaperAttr(modelShaperId)}
                    >
                      {activeDrumTrack}: {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">SIDECHAIN (SŹSr) & FX</span>
              <div className="t8-seg-switch" title="Pista que dispara el compresor Sidechain">
                {DRUM_TRACKS.map((tr) => (
                  <button
                    key={tr}
                    className={pattern.fx.sidechain_source === tr ? "is-on" : ""}
                    onClick={() => updateFx({ sidechain_source: tr })}
                  >
                    {tr}
                  </button>
                ))}
              </div>
              <label
                className="t8-mini-slider"
                title="1–50 depth · 51–100 sustain"
                {...shaperAttr("sidechain")}
              >
                <span>
                  SC{" "}
                  {Math.round(pattern.fx.sidechain_depth * 100) === 0
                    ? "OFF"
                    : Math.round(pattern.fx.sidechain_depth * 100)}
                  <small className="t8-param-hint">1–50 depth · 51–100 sustain</small>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(pattern.fx.sidechain_depth * 100)}
                  onChange={(e) => updateFx({ sidechain_depth: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="t8-mini-slider">
                S.ti {Number(pattern.fx.sidechain_time_ratio ?? 1).toFixed(1)}
                <input
                  type="range"
                  min={5}
                  max={20}
                  value={Math.round((pattern.fx.sidechain_time_ratio ?? 1) * 10)}
                  onChange={(e) => updateFx({ sidechain_time_ratio: Number(e.target.value) / 10 })}
                />
              </label>
              <label className="t8-mini-slider" {...shaperAttr("delay_feedback")}>
                DLY FB {Math.round(pattern.fx.delay_feedback * 100)}
                <input
                  type="range"
                  min={0}
                  max={88}
                  value={Math.round(pattern.fx.delay_feedback * 100)}
                  onChange={(e) => updateFx({ delay_feedback: Number(e.target.value) / 100 })}
                />
              </label>
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">OVERDRIVE Od.On / Od.dr / Od.Lv</span>
              <label className="t8-mini-slider" {...shaperAttr("od_drive")}>
                Od.dr {Math.round(pattern.fx.overdrive_drive * 127)}
                <input
                  type="range"
                  min={0}
                  max={127}
                  value={Math.round(pattern.fx.overdrive_drive * 127)}
                  onChange={(e) => updateFx({ overdrive_drive: Number(e.target.value) / 127 })}
                />
              </label>
              {DRUM_TRACKS.map((track) => {
                const v = pattern.kit.voices[trackIndex(track)];
                const odShaper =
                  track === "BD"
                    ? shaperAttr("bd_od")
                    : track === "SD"
                    ? shaperAttr("sd_od")
                    : {};
                return (
                  <span key={track} className="t8-od-chip">
                    <button
                      className={`t8-desk-pill ${v.overdrive_on ? "is-active" : ""}`}
                      onClick={() => updateDrumVoice(track, { overdrive_on: !v.overdrive_on })}
                      {...odShaper}
                    >
                      {track} Od.On
                    </button>
                    <label className="t8-mini-slider">
                      Lv {Math.round((v.overdrive_send ?? 0) * 127)}
                      <input
                        type="range"
                        min={0}
                        max={127}
                        value={Math.round((v.overdrive_send ?? 0) * 127)}
                        onChange={(e) =>
                          updateDrumVoice(track, { overdrive_send: Number(e.target.value) / 127 })
                        }
                      />
                    </label>
                  </span>
                );
              })}
              <button
                className={`t8-desk-pill ${pattern.bass.overdrive_on ? "is-active" : ""}`}
                onClick={() => updateBass({ overdrive_on: !pattern.bass.overdrive_on })}
                {...shaperAttr("bass_od")}
              >
                BASS Od.On
              </button>
              <label className="t8-mini-slider">
                BASS Od.Lv {Math.round((pattern.bass.overdrive_send ?? pattern.bass.overdrive) * 127)}
                <input
                  type="range"
                  min={0}
                  max={127}
                  value={Math.round((pattern.bass.overdrive_send ?? pattern.bass.overdrive) * 127)}
                  onChange={(e) => updateBass({ overdrive_send: Number(e.target.value) / 127 })}
                />
              </label>
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">SIDECHAIN S.dG DESTINATIONS</span>
              {DRUM_TRACKS.map((track, idx) => (
                <label key={track} className="t8-mini-slider">
                  {track} {Math.round((pattern.fx.sidechain_dg_drums?.[idx] ?? 0) * 50)}
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={Math.round((pattern.fx.sidechain_dg_drums?.[idx] ?? 0) * 50)}
                    onChange={(e) => {
                      const next = [...(pattern.fx.sidechain_dg_drums ?? [0, 0, 0, 0, 0, 0])];
                      next[idx] = Number(e.target.value) / 50;
                      updateFx({ sidechain_dg_drums: next });
                    }}
                  />
                </label>
              ))}
              <label className="t8-mini-slider">
                BASS {Math.round((pattern.fx.sidechain_dg_bass ?? 0.42) * 50)}
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={Math.round((pattern.fx.sidechain_dg_bass ?? 0.42) * 50)}
                  onChange={(e) => updateFx({ sidechain_dg_bass: Number(e.target.value) / 50 })}
                />
              </label>
              <label className="t8-mini-slider">
                FX {Math.round((pattern.fx.sidechain_dg_fx ?? 0) * 50)}
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={Math.round((pattern.fx.sidechain_dg_fx ?? 0) * 50)}
                  onChange={(e) => updateFx({ sidechain_dg_fx: Number(e.target.value) / 50 })}
                />
              </label>
              <label className="t8-mini-slider">
                MIX IN {Math.round((pattern.fx.sidechain_dg_mix_in ?? 0.42) * 50)}
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={Math.round((pattern.fx.sidechain_dg_mix_in ?? 0.42) * 50)}
                  onChange={(e) => updateFx({ sidechain_dg_mix_in: Number(e.target.value) / 50 })}
                />
              </label>
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">DELAY d.Syn / DIV / d.rSE</span>
              <button
                className={`t8-desk-pill ${pattern.fx.delay_sync ? "is-active" : ""}`}
                onClick={() => updateFx({ delay_sync: !pattern.fx.delay_sync })}
                {...shaperAttr("delay_sync")}
              >
                d.Syn {pattern.fx.delay_sync ? "ON" : "OFF"}
              </button>
              <select
                className="t8-desk-select"
                value={pattern.fx.delay_division ?? 8}
                onChange={(e) => updateFx({ delay_division: Number(e.target.value) })}
                disabled={!pattern.fx.delay_sync}
              >
                {DELAY_DIVISIONS.map((label, idx) => (
                  <option key={label} value={idx}>
                    {label}
                  </option>
                ))}
              </select>
              <label className="t8-mini-slider">
                TIME {Math.round(pattern.fx.delay_time_ms ?? 250)} ms
                <input
                  type="range"
                  min={20}
                  max={1800}
                  value={Math.round(pattern.fx.delay_time_ms ?? 250)}
                  disabled={pattern.fx.delay_sync}
                  onChange={(e) => updateFx({ delay_time_ms: Number(e.target.value) })}
                />
              </label>
              <label className="t8-mini-slider">
                d.rSE {Math.round((pattern.fx.delay_reverb_send ?? 0.15) * 127)}
                <input
                  type="range"
                  min={0}
                  max={127}
                  value={Math.round((pattern.fx.delay_reverb_send ?? 0.15) * 127)}
                  onChange={(e) => updateFx({ delay_reverb_send: Number(e.target.value) / 127 })}
                />
              </label>
            </div>
          </div>

          <details className="t8-shortcuts-ref">
            <summary className="t8-shortcuts-summary">Atajos Roland T-8 (v1.02)</summary>
            <div className="t8-shortcuts-grid">
              <div className="t8-shortcut-item">
                <strong>PATTERN + 1–4 / 10 / 11 / 12</strong>
                <span>Bancos A–D · Overdrive · Bass SAW/SQR · Sidechain SC</span>
              </div>
              <div className="t8-shortcut-item">
                <strong>PATTERN + 14 / 15 / 16 · TEMPO</strong>
                <span>Reload Rhythm / Bass / Pattern · Master Probability</span>
              </div>
              <div className="t8-shortcut-item">
                <strong>SHIFT + TEMPO / DELAY / 3</strong>
                <span>BPM fino 0.1 · División Delay (`1_32..1_1`) · Shuffle</span>
              </div>
              <div className="t8-shortcut-item">
                <strong>SHIFT + 13 / 14 / 16 / 17–32</strong>
                <span>Delay/Reverb Send (`+ ACCENT` Mix In) · Write (`Ptn`/`ALL`) · Extiende y copia 1–16</span>
              </div>
              <div className="t8-shortcut-item">
                <strong>Mantener STEP / INST / ACCENT</strong>
                <span>Prob/Vel o Nota/Acc/Sld · Sub-steps y Shift · Nivel `r.ACC`/`b.ACC`</span>
              </div>
              <div className="t8-shortcut-item">
                <strong>BASS + KYBD + TEMPO</strong>
                <span>Transposición en vivo (-12..+12 st)</span>
              </div>
              <div className="t8-shortcut-item">
                <strong>BASS + ACCENT · KYBD + SLIDE</strong>
                <span>Cicla `STEP → b.ACC → b.SLd` · Tie (`n.tIE`) · `KYBD + REC` paso a paso (`St. 1–32`)</span>
              </div>
              <div className="t8-shortcut-item">
                <strong>REC + PLAY · SHIFT + PATTERN</strong>
                <span>Grabación en vivo (pads / BASS C2 / KYBD) · Step Loop multi-paso</span>
              </div>
            </div>
          </details>
        </>
      )}

      {/* ============================================================
          TAB 4: FILL-IN, PATTERN CHAIN & MIX IN EXTERNAL AUDIO
          ============================================================ */}
      {tab === "SONG" && (
        <>
          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">FILL-IN</span>
              <select
                className="t8-desk-select"
                value={pattern.fill_pattern ?? 2}
                onChange={(e) =>
                  sendCommand({ type: "set_fill_pattern", pattern_index: Number(e.target.value) })
                }
              >
                {bank.patterns.slice(0, 16).map((p, idx) => (
                  <option key={idx} value={idx}>
                    {patternCode(idx)} · {p.name}
                  </option>
                ))}
              </select>
              <button
                className={`t8-desk-pill ${telemetry.fill_active ? "is-active" : ""}`}
                onClick={() => sendCommand({ type: "trigger_fill" })}
              >
                {telemetry.fill_active ? "FILL PLAYING..." : "FILL TRG NOW"}
              </button>

              <span className="t8-drawer-tag" style={{ marginLeft: 8 }}>
                BANK
              </span>
              <div className="t8-seg-switch">
                {["A", "B", "C", "D"].map((letter, idx) => (
                  <button
                    key={letter}
                    className={patternBankIdx === idx ? "is-on" : ""}
                    onClick={() => {
                      onSelectPatternBank(idx);
                      onEnterPatternMode();
                    }}
                  >
                    {letter}
                  </button>
                ))}
              </div>
            </div>

            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">MIX IN AUDIO</span>
              <button className="t8-desk-pill" onClick={onLoadMixIn}>
                <Upload size={11} /> LOAD WAV
              </button>
              {telemetry.mix_in_loaded && (
                <>
                  <button
                    className={`t8-desk-pill ${telemetry.mix_in_playing ? "is-active" : ""}`}
                    onClick={() =>
                      sendCommand({ type: "set_mix_in_playing", playing: !telemetry.mix_in_playing })
                    }
                  >
                    {telemetry.mix_in_playing ? "STOP MIX" : "PLAY MIX"}
                  </button>
                  <label className="t8-mini-slider">
                    LVL {Math.round(pattern.fx.mix_in_level * 100)}
                    <input
                      type="range"
                      min={0}
                      max={150}
                      value={Math.round(pattern.fx.mix_in_level * 100)}
                      onChange={(e) => updateFx({ mix_in_level: Number(e.target.value) / 100 })}
                    />
                  </label>
                  <button
                    className={`t8-desk-pill ${pattern.fx.mix_in_sidechain ? "is-active" : ""}`}
                    onClick={() => updateFx({ mix_in_sidechain: !pattern.fx.mix_in_sidechain })}
                  >
                    SC DUCK
                  </button>
                  <button
                    className="t8-desk-pill"
                    onClick={() => sendCommand({ type: "clear_mix_in" })}
                  >
                    EJECT
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">PATTERN CHAIN</span>
              <button
                className="t8-desk-pill"
                onClick={() =>
                  sendCommand({
                    type: "set_pattern_chain",
                    chain: [...bank.chain, bank.active_pattern],
                  })
                }
              >
                + ADD {patternCode(bank.active_pattern)}
              </button>
              <div className="t8-chain-list">
                {bank.chain.length === 0 ? (
                  <span className="t8-drawer-hint">Sin cadena (repite patrón actual)</span>
                ) : (
                  bank.chain.map((patIdx, pos) => (
                    <button
                      key={`${patIdx}-${pos}`}
                      className={`t8-desk-pill ${telemetry.chain_pos === pos ? "is-active" : ""}`}
                      onClick={() => {
                        const next = bank.chain.filter((_, i) => i !== pos);
                        sendCommand({ type: "set_pattern_chain", chain: next });
                      }}
                      title="Clic para quitar de la cadena"
                    >
                      {patternCode(patIdx)}
                    </button>
                  ))
                )}
              </div>
              {bank.chain.length > 0 && (
                <button
                  className="t8-desk-pill"
                  onClick={() => sendCommand({ type: "set_pattern_chain", chain: [] })}
                >
                  CLEAR CHAIN
                </button>
              )}
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">PATTERN SHIFT</span>
              {(["rhythm", "bass", "all"] as PatternScope[]).map((scope) => (
                <span key={scope} className="t8-od-chip">
                  <button
                    className="t8-desk-pill"
                    onClick={() => sendCommand({ type: "shift_pattern", scope, steps: -1 })}
                  >
                    {scope.toUpperCase()} ◀
                  </button>
                  <button
                    className="t8-desk-pill"
                    onClick={() => sendCommand({ type: "shift_pattern", scope, steps: 1 })}
                  >
                    {scope.toUpperCase()} ▶
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="t8-drawer-row">
            <div className="t8-drawer-section">
              <span className="t8-drawer-tag">COPY / RELOAD</span>
              <select
                className="t8-desk-select"
                defaultValue={Math.min(63, bank.active_pattern + 1)}
                id="t8-copy-dest"
              >
                {bank.patterns.map((p, idx) => (
                  <option key={idx} value={idx}>
                    {patternCode(idx)} · {p.name}
                  </option>
                ))}
              </select>
              {(["all", "rhythm", "bass"] as PatternScope[]).map((scope) => (
                <button
                  key={`copy-${scope}`}
                  className="t8-desk-pill"
                  onClick={() => {
                    const el = document.getElementById("t8-copy-dest") as HTMLSelectElement | null;
                    const dest = Number(el?.value ?? bank.active_pattern);
                    sendCommand({ type: "copy_pattern", dest, scope });
                  }}
                >
                  COPY {scope.toUpperCase()}
                </button>
              ))}
              {(["all", "rhythm", "bass"] as PatternScope[]).map((scope) => (
                <button
                  key={`reload-${scope}`}
                  className="t8-desk-pill"
                  onClick={() => sendCommand({ type: "reload_pattern", scope })}
                >
                  RELOAD {scope.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === "CONFIG" && (
        <div className="t8-config-grid">
          <div className="t8-config-card">
            <div className="t8-config-card-head">
              <span className="t8-drawer-tag">PERILLAS · BARRA DE MEDIDA (VERNIER)</span>
              <span className="t8-config-desc">
                Controla si aparece la regla de precisión al ajustar perillas y dónde se ubica.
              </span>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Mostrar barra de medida</span>
              <div className="t8-seg-switch">
                <button
                  type="button"
                  className={settings.vernierEnabled ? "is-on" : ""}
                  onClick={() => updateSettings({ vernierEnabled: true })}
                >
                  Activada
                </button>
                <button
                  type="button"
                  className={!settings.vernierEnabled ? "is-on" : ""}
                  onClick={() => updateSettings({ vernierEnabled: false })}
                >
                  Oculta
                </button>
              </div>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Posición de la barra</span>
              <div className="t8-seg-switch">
                {(
                  [
                    { id: "top", label: "Arriba" },
                    { id: "bottom", label: "Abajo" },
                    { id: "left", label: "Izquierda" },
                    { id: "right", label: "Derecha" },
                  ] as { id: VernierPosition; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={settings.vernierPosition === opt.id ? "is-on" : ""}
                    disabled={!settings.vernierEnabled}
                    onClick={() => updateSettings({ vernierPosition: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Sensibilidad de arrastre</span>
              <div className="t8-seg-switch">
                {(
                  [
                    { id: "normal", label: "Normal" },
                    { id: "fine", label: "Fina (precisión)" },
                  ] as { id: KnobSensitivity; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={settings.knobSensitivity === opt.id ? "is-on" : ""}
                    onClick={() => updateSettings({ knobSensitivity: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="t8-config-card">
            <div className="t8-config-card-head">
              <span className="t8-drawer-tag">LIVE SESSION HELPER (COPILOTO EN VIVO)</span>
              <span className="t8-config-desc">
                Sugiere variaciones, breakdowns y drops adaptados en tiempo real a lo que estás tocando.
              </span>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Modo de asistencia</span>
              <div className="t8-seg-switch">
                {(
                  [
                    { id: "hybrid", label: "Híbrido (Manual + Botón)" },
                    { id: "manual", label: "Solo manual" },
                  ] as { id: LiveHelperAssistMode; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={settings.liveHelperAssistMode === opt.id ? "is-on" : ""}
                    onClick={() => updateSettings({ liveHelperAssistMode: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Resaltado visual en el panel</span>
              <div className="t8-seg-switch">
                <button
                  type="button"
                  className={settings.liveHelperHighlight ? "is-on" : ""}
                  onClick={() => updateSettings({ liveHelperHighlight: true })}
                >
                  Panel + Vernier
                </button>
                <button
                  type="button"
                  className={!settings.liveHelperHighlight ? "is-on" : ""}
                  onClick={() => updateSettings({ liveHelperHighlight: false })}
                >
                  Solo texto
                </button>
              </div>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Fraseo de sugerencias</span>
              <div className="t8-seg-switch">
                {([4, 8, 16] as LiveHelperPhraseBars[]).map((bars) => (
                  <button
                    key={bars}
                    type="button"
                    className={settings.liveHelperPhraseBars === bars ? "is-on" : ""}
                    onClick={() => updateSettings({ liveHelperPhraseBars: bars })}
                  >
                    {bars} compases
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="t8-config-card">
            <div className="t8-config-card-head">
              <span className="t8-drawer-tag">INTERACCIÓN Y VISTA</span>
              <span className="t8-config-desc">
                Preferencias guardadas automáticamente en este navegador/dispositivo.
              </span>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Arrastrar para pintar pasos (1–16)</span>
              <div className="t8-seg-switch">
                <button
                  type="button"
                  className={settings.swipeToPaint ? "is-on" : ""}
                  onClick={() => updateSettings({ swipeToPaint: true })}
                >
                  Activado
                </button>
                <button
                  type="button"
                  className={!settings.swipeToPaint ? "is-on" : ""}
                  onClick={() => updateSettings({ swipeToPaint: false })}
                >
                  Solo clic
                </button>
              </div>
            </div>

            <div className="t8-config-row">
              <span className="t8-config-label">Vista inicial al abrir</span>
              <div className="t8-seg-switch">
                <button
                  type="button"
                  className={settings.defaultView3D ? "is-on" : ""}
                  onClick={() => updateSettings({ defaultView3D: true })}
                >
                  3D VIEW
                </button>
                <button
                  type="button"
                  className={!settings.defaultView3D ? "is-on" : ""}
                  onClick={() => updateSettings({ defaultView3D: false })}
                >
                  TOP VIEW
                </button>
              </div>
            </div>

            <div className="t8-config-footer">
              <button type="button" className="t8-desk-pill" onClick={resetSettings}>
                Restaurar configuración por defecto
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
