import { useEffect, useState } from "react";
import { Download, Play, RotateCcw, Save, Square } from "lucide-react";
import { Display7Seg } from "./components/Display7Seg";
import { KeyboardOverlay } from "./components/KeyboardOverlay";
import { Knob } from "./components/Knob";
import { PatternBank } from "./components/PatternBank";
import { StepSequencer } from "./components/StepSequencer";
import { useT8Engine } from "./hooks/useT8Engine";
import {
  BassParams,
  DRUM_TRACKS,
  DrumTrack,
  DrumVoiceModel,
  DrumVoiceParams,
  FxParams,
  patternCode,
  SelectedTrack,
  trackIndex,
} from "./types/t8";

const VOICE_MODELS: { id: DrumVoiceModel; label: string }[] = [
  { id: "tr909", label: "909" },
  { id: "tr808", label: "808" },
  { id: "tr606", label: "606" },
];

export default function App() {
  const {
    bank,
    activePattern,
    telemetry,
    sampleRate,
    stepLoopLen,
    statusMessage,
    setStatusMessage,
    sendCommand,
    togglePlay,
    setStepLoop,
    saveBankToDisk,
    resetFactory,
    exportWav,
    replacePattern,
    isTauri,
  } = useT8Engine();

  const [selectedTrack, setSelectedTrack] = useState<SelectedTrack>("BD");
  const [page, setPage] = useState<0 | 1>(0);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [bottomMode, setBottomMode] = useState<"TR-REC" | "KYBD">("TR-REC");
  const [displayOverride, setDisplayOverride] = useState<string | null>(null);
  const [exportBars, setExportBars] = useState<number>(4);

  // Spacebar toggles Play/Stop globally
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay]);

  const activeDrumTrack: DrumTrack = selectedTrack === "BASS" ? "BD" : selectedTrack;
  const activeDrumParams = activePattern.kit.voices[trackIndex(activeDrumTrack)];

  const updateDrumVoice = (track: DrumTrack, patch: Partial<DrumVoiceParams>) => {
    const current = activePattern.kit.voices[trackIndex(track)];
    sendCommand({ type: "set_drum_voice", track, params: { ...current, ...patch } });
  };

  const updateBass = (patch: Partial<BassParams>) => {
    sendCommand({ type: "set_bass_params", params: { ...activePattern.bass, ...patch } });
  };

  const updateFx = (patch: Partial<FxParams>) => {
    sendCommand({ type: "set_fx_params", params: { ...activePattern.fx, ...patch } });
  };

  const displayText = displayOverride ?? `${Math.round(activePattern.bpm)}`;
  const displaySub = displayOverride
    ? "PARAM"
    : `${patternCode(bank.active_pattern)} · BPM`;

  return (
    <div className="t8-shell">
      <div className="t8-chassis">
        {/* TOP HARDWARE BAR */}
        <header className="t8-topbar">
          <div className="t8-brand">
            <div className="t8-brand-badge">
              <span className="t8-brand-title">SYNTEC T-8</span>
              <span className="t8-brand-sub">AIRA DIGITAL BEAT MACHINE</span>
            </div>
            <Display7Seg value={displayText} subtitle={displaySub} />
          </div>

          <div className="t8-transport">
            <button
              className={`t8-play-btn ${telemetry.playing ? "is-playing" : ""}`}
              onClick={togglePlay}
            >
              {telemetry.playing ? <Square size={14} /> : <Play size={14} />}
              {telemetry.playing ? "STOP" : "PLAY"}
            </button>

            <div className="t8-bpm-group">
              <span className="t8-mini-label">BPM</span>
              <input
                className="t8-num-input"
                type="number"
                min={40}
                max={300}
                value={Math.round(activePattern.bpm)}
                onChange={(e) =>
                  sendCommand({ type: "set_bpm", bpm: Number(e.target.value) || 120 })
                }
              />
              <span className="t8-mini-label">LEN</span>
              <select
                className="t8-select"
                value={activePattern.last_step}
                onChange={(e) =>
                  sendCommand({ type: "set_last_step", last_step: Number(e.target.value) })
                }
              >
                {[8, 12, 16, 24, 32].map((len) => (
                  <option key={len} value={len}>
                    {len}
                  </option>
                ))}
              </select>
              <Knob
                label="SHUF"
                size="sm"
                min={-0.5}
                max={0.5}
                defaultValue={0}
                value={activePattern.shuffle}
                accentColor="amber"
                formatValue={(v) => `${Math.round(v * 100)}`}
                onChange={(v) => sendCommand({ type: "set_shuffle", shuffle: v })}
                onPreview={setDisplayOverride}
              />
            </div>

            <div className="t8-loop-group">
              <span className="t8-mini-label">LOOP</span>
              {[0, 2, 4, 8].map((len) => (
                <button
                  key={len}
                  className={`t8-chip ${stepLoopLen === len ? (len === 0 ? "is-active" : "is-amber") : ""}`}
                  onClick={() => setStepLoop(len)}
                >
                  {len === 0 ? "OFF" : `${len}`}
                </button>
              ))}
            </div>

            <div className="t8-meters" title="Stereo Peak VU & Sidechain Gain">
              <div className="t8-meter-col">
                <div className="t8-meter-bar">
                  <div
                    className="t8-meter-fill"
                    style={{ width: `${Math.min(100, telemetry.peak_left * 100)}%` }}
                  />
                </div>
                <div className="t8-meter-bar">
                  <div
                    className="t8-meter-fill"
                    style={{ width: `${Math.min(100, telemetry.peak_right * 100)}%` }}
                  />
                </div>
                <div className="t8-meter-bar">
                  <div
                    className="t8-meter-fill is-sc"
                    style={{ width: `${Math.min(100, (1 - telemetry.sidechain_gain) * 140)}%` }}
                  />
                </div>
              </div>
              <span className="t8-mini-label">VU/SC</span>
            </div>

            <div className="t8-export-group">
              <select
                className="t8-select"
                value={exportBars}
                onChange={(e) => setExportBars(Number(e.target.value))}
                title="Bars to render"
              >
                {[1, 2, 4, 8].map((b) => (
                  <option key={b} value={b}>
                    {b}B
                  </option>
                ))}
              </select>
              <button className="t8-chip is-active" onClick={() => exportWav(exportBars)}>
                <Download size={12} /> WAV
              </button>
              <button className="t8-chip" onClick={saveBankToDisk} title="Save 64-pattern bank to disk">
                <Save size={12} /> SAVE
              </button>
              <button className="t8-chip" onClick={resetFactory} title="Restore factory presets">
                <RotateCcw size={12} />
              </button>
            </div>
          </div>
        </header>

        {/* 64-PATTERN BANK SELECTOR */}
        <PatternBank
          bank={bank}
          onSelectPattern={(index) => sendCommand({ type: "select_pattern", index })}
          onReplacePattern={replacePattern}
          onStatus={setStatusMessage}
        />

        {/* MAIN SPLIT FACEPLATE: RHYTHM (TR) + BASS (TB-303) */}
        <div className="t8-main-grid">
          {/* LEFT: RHYTHM SECTION */}
          <section className="t8-panel">
            <div className="t8-panel-header">
              <span className="t8-section-tag">RHYTHM · 6 TR VOICES ({activeDrumTrack})</span>
              <div style={{ display: "flex", gap: 4 }}>
                {VOICE_MODELS.map((m) => (
                  <button
                    key={m.id}
                    className={`t8-chip ${activeDrumParams.model === m.id ? "is-amber" : ""}`}
                    onClick={() => updateDrumVoice(activeDrumTrack, { model: m.id })}
                  >
                    TR-{m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="t8-drum-selector-row">
              {DRUM_TRACKS.map((track) => {
                const p = activePattern.kit.voices[trackIndex(track)];
                const isSel = selectedTrack === track;
                return (
                  <div
                    key={track}
                    className={`t8-track-card ${isSel ? "is-selected" : ""}`}
                    onClick={() => {
                      setSelectedTrack(track);
                      sendCommand({ type: "trigger_drum", track, velocity: 0.9, accent: false });
                    }}
                  >
                    <span className="t8-track-name">{track}</span>
                    <div className="t8-track-btns">
                      <button
                        className="t8-tiny-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          sendCommand({ type: "trigger_drum", track, velocity: 0.95, accent: true });
                        }}
                        title={`Audition ${track}`}
                      >
                        HIT
                      </button>
                      <button
                        className={`t8-tiny-btn ${p.muted ? "is-muted" : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateDrumVoice(track, { muted: !p.muted });
                        }}
                        title={`Mute ${track}`}
                      >
                        M
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="t8-knobs-row">
              <Knob
                label="LEVEL"
                value={activeDrumParams.level}
                defaultValue={0.8}
                accentColor="amber"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { level: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="TUNE"
                value={activeDrumParams.tune}
                defaultValue={0.5}
                accentColor="amber"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { tune: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DECAY"
                value={activeDrumParams.decay}
                defaultValue={0.5}
                accentColor="amber"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { decay: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="TONE"
                value={activeDrumParams.tone}
                defaultValue={0.55}
                accentColor="amber"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { tone: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="PAN"
                min={-1}
                max={1}
                defaultValue={0}
                value={activeDrumParams.pan}
                accentColor="cyan"
                formatValue={(v) => (Math.abs(v) < 0.05 ? "C" : v < 0 ? `L${Math.round(-v * 50)}` : `R${Math.round(v * 50)}`)}
                onChange={(v) => updateDrumVoice(activeDrumTrack, { pan: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DLY"
                value={activeDrumParams.delay_send}
                defaultValue={0.12}
                accentColor="cyan"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { delay_send: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="REV"
                value={activeDrumParams.reverb_send}
                defaultValue={0.18}
                accentColor="cyan"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { reverb_send: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </section>

          {/* RIGHT: TB-303 ACID BASS SECTION */}
          <section
            className="t8-panel t8-panel--bass"
            onClick={() => setSelectedTrack("BASS")}
          >
            <div className="t8-panel-header">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="t8-section-tag" style={{ color: "#00e676" }}>
                  BASS · TB-303 ACID SYNTH
                </span>
                <button
                  className={`t8-chip ${selectedTrack === "BASS" ? "is-active" : ""}`}
                  onClick={() => setSelectedTrack("BASS")}
                >
                  EDIT SEQ
                </button>
              </div>
              <div style={{ display: "flex", gap: 5 }}>
                <button
                  className={`t8-chip ${activePattern.bass.waveform === "saw" ? "is-active" : ""}`}
                  onClick={() => updateBass({ waveform: "saw" })}
                >
                  SAW
                </button>
                <button
                  className={`t8-chip ${activePattern.bass.waveform === "square" ? "is-active" : ""}`}
                  onClick={() => updateBass({ waveform: "square" })}
                >
                  SQR
                </button>
                <button
                  className={`t8-chip ${activePattern.bass.muted ? "is-red" : ""}`}
                  onClick={() => updateBass({ muted: !activePattern.bass.muted })}
                >
                  MUTE
                </button>
              </div>
            </div>

            <div className="t8-knobs-row">
              <Knob
                label="CUTOFF"
                size="lg"
                value={activePattern.bass.cutoff}
                defaultValue={0.36}
                accentColor="green"
                onChange={(v) => updateBass({ cutoff: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="RESO"
                size="lg"
                value={activePattern.bass.resonance}
                defaultValue={0.62}
                accentColor="green"
                onChange={(v) => updateBass({ resonance: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="ENV MOD"
                size="lg"
                value={activePattern.bass.env_mod}
                defaultValue={0.68}
                accentColor="green"
                onChange={(v) => updateBass({ env_mod: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DECAY"
                size="lg"
                value={activePattern.bass.decay}
                defaultValue={0.45}
                accentColor="green"
                onChange={(v) => updateBass({ decay: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="ACCENT"
                size="lg"
                value={activePattern.bass.accent_amount}
                defaultValue={0.65}
                accentColor="amber"
                onChange={(v) => updateBass({ accent_amount: v })}
                onPreview={setDisplayOverride}
              />
            </div>

            <div className="t8-knobs-row">
              <Knob
                label="LEVEL"
                size="sm"
                value={activePattern.bass.level}
                defaultValue={0.78}
                accentColor="green"
                onChange={(v) => updateBass({ level: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="PITCH"
                size="sm"
                min={-12}
                max={12}
                defaultValue={0}
                value={activePattern.bass.pitch_offset}
                accentColor="green"
                formatValue={(v) => `${v >= 0 ? "+" : ""}${v.toFixed(0)}`}
                onChange={(v) => updateBass({ pitch_offset: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DRIVE"
                size="sm"
                value={activePattern.bass.overdrive}
                defaultValue={0.25}
                accentColor="red"
                onChange={(v) => updateBass({ overdrive: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DLY"
                size="sm"
                value={activePattern.bass.delay_send}
                defaultValue={0.24}
                accentColor="cyan"
                onChange={(v) => updateBass({ delay_send: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="REV"
                size="sm"
                value={activePattern.bass.reverb_send}
                defaultValue={0.18}
                accentColor="cyan"
                onChange={(v) => updateBass({ reverb_send: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </section>
        </div>

        {/* MASTER & FX BUS STRIP */}
        <section className="t8-fx-strip">
          <div className="t8-fx-block">
            <span className="t8-section-tag">OVERDRIVE</span>
            <div className="t8-fx-knobs">
              <Knob
                label="DRIVE"
                size="sm"
                value={activePattern.fx.overdrive_drive}
                defaultValue={0.18}
                accentColor="red"
                onChange={(v) => updateFx({ overdrive_drive: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="TONE"
                size="sm"
                value={activePattern.fx.overdrive_tone}
                defaultValue={0.65}
                accentColor="red"
                onChange={(v) => updateFx({ overdrive_tone: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </div>

          <div className="t8-fx-block">
            <span className="t8-section-tag">DELAY</span>
            <div className="t8-fx-knobs">
              <Knob
                label="LEVEL"
                size="sm"
                value={activePattern.fx.delay_level}
                defaultValue={0.3}
                accentColor="cyan"
                onChange={(v) => updateFx({ delay_level: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="STEPS"
                size="sm"
                min={1}
                max={8}
                defaultValue={3}
                value={activePattern.fx.delay_time_steps}
                accentColor="cyan"
                formatValue={(v) => `${v.toFixed(1)}S`}
                onChange={(v) => updateFx({ delay_time_steps: Math.round(v * 2) / 2 })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="FDBK"
                size="sm"
                value={activePattern.fx.delay_feedback}
                max={0.88}
                defaultValue={0.38}
                accentColor="cyan"
                onChange={(v) => updateFx({ delay_feedback: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </div>

          <div className="t8-fx-block">
            <span className="t8-section-tag">REVERB</span>
            <div className="t8-fx-knobs">
              <Knob
                label="LEVEL"
                size="sm"
                value={activePattern.fx.reverb_level}
                defaultValue={0.26}
                accentColor="cyan"
                onChange={(v) => updateFx({ reverb_level: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DECAY"
                size="sm"
                value={activePattern.fx.reverb_decay}
                defaultValue={0.52}
                accentColor="cyan"
                onChange={(v) => updateFx({ reverb_decay: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </div>

          <div className="t8-fx-block">
            <span className="t8-section-tag">SIDECHAIN</span>
            <div className="t8-fx-knobs">
              <Knob
                label="DEPTH"
                size="sm"
                value={activePattern.fx.sidechain_depth}
                defaultValue={0.42}
                accentColor="amber"
                onChange={(v) => updateFx({ sidechain_depth: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="REL"
                size="sm"
                value={activePattern.fx.sidechain_release}
                defaultValue={0.35}
                accentColor="amber"
                onChange={(v) => updateFx({ sidechain_release: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </div>

          <div className="t8-fx-block">
            <span className="t8-section-tag">MASTER</span>
            <div className="t8-fx-knobs">
              <Knob
                label="VOLUME"
                size="md"
                value={activePattern.fx.master_volume}
                defaultValue={0.85}
                accentColor="green"
                onChange={(v) => updateFx({ master_volume: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </div>
        </section>

        {/* BOTTOM: TR-REC SEQUENCER OR KYBD MODE */}
        <section className="t8-bottom-panel">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                className={`t8-chip ${bottomMode === "TR-REC" ? "is-active" : ""}`}
                onClick={() => setBottomMode("TR-REC")}
              >
                TR-REC SEQUENCER
              </button>
              <button
                className={`t8-chip ${bottomMode === "KYBD" ? "is-active" : ""}`}
                onClick={() => {
                  setBottomMode("KYBD");
                  setSelectedTrack("BASS");
                }}
              >
                KYBD (LIVE 303)
              </button>
            </div>
            <span className="t8-seq-hint">
              Space: Play/Stop · Drag knobs vertically (Shift = fine, Double-click = reset)
            </span>
          </div>

          {bottomMode === "TR-REC" ? (
            <StepSequencer
              pattern={activePattern}
              selectedTrack={selectedTrack}
              page={page}
              selectedStep={selectedStep}
              playing={telemetry.playing}
              currentPlayhead={telemetry.current_step}
              onChangePage={(p) => {
                setPage(p);
                setSelectedStep(p * 16 + (selectedStep % 16));
              }}
              onSelectStep={setSelectedStep}
              onUpdateDrumStep={(track, step, value) =>
                sendCommand({ type: "set_drum_step", track, step, value })
              }
              onUpdateBassStep={(step, value) =>
                sendCommand({ type: "set_bass_step", step, value })
              }
              onPreview={setDisplayOverride}
            />
          ) : (
            <KeyboardOverlay
              onNoteOn={(note, accent, slide) =>
                sendCommand({ type: "trigger_bass_note", note, accent, slide })
              }
              onNoteOff={() => sendCommand({ type: "release_bass_note" })}
              onWriteStepNote={(note, accent, slide) => {
                const cur = activePattern.bass_steps[selectedStep];
                sendCommand({
                  type: "set_bass_step",
                  step: selectedStep,
                  value: { ...cur, active: true, note, accent, slide, gate: slide ? 0.95 : 0.55 },
                });
                setSelectedStep((s) => (s + 1) % activePattern.last_step);
              }}
            />
          )}
        </section>

        {/* HARDWARE STATUS BAR */}
        <footer className="t8-footer">
          <span className="t8-footer-status">{statusMessage}</span>
          <span>
            {isTauri ? `WASAPI ${Math.round(sampleRate)} Hz · Lock-Free SPSC` : "Browser Preview"}
          </span>
        </footer>
      </div>
    </div>
  );
}
