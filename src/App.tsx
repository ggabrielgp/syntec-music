import { useEffect, useState } from "react";
import { Download, Play, RotateCcw, Save, Square } from "lucide-react";
import { Display7Seg } from "./components/Display7Seg";
import { Knob } from "./components/Knob";
import { useT8Engine } from "./hooks/useT8Engine";
import {
  BassParams,
  createEmptyPattern,
  DRUM_TRACKS,
  DrumTrack,
  DrumVoiceModel,
  DrumVoiceParams,
  FxParams,
  midiToNoteName,
  Pattern,
  patternCode,
  SelectedTrack,
  SubStepMode,
  trackIndex,
} from "./types/t8";

type DeckMode = "STEP" | "KYBD" | "PATTERN";

const PIANO_SILKSCREEN: { note: string; semitone: number | null; black: boolean; keyHint: string }[] = [
  { note: "C", semitone: 0, black: false, keyHint: "A" },
  { note: "C#", semitone: 1, black: true, keyHint: "W" },
  { note: "D", semitone: 2, black: false, keyHint: "S" },
  { note: "D#", semitone: 3, black: true, keyHint: "E" },
  { note: "E", semitone: 4, black: false, keyHint: "D" },
  { note: "F", semitone: 5, black: false, keyHint: "F" },
  { note: "F#", semitone: 6, black: true, keyHint: "T" },
  { note: "G", semitone: 7, black: false, keyHint: "G" },
  { note: "G#", semitone: 8, black: true, keyHint: "Y" },
  { note: "A", semitone: 9, black: false, keyHint: "H" },
  { note: "A#", semitone: 10, black: true, keyHint: "U" },
  { note: "B", semitone: 11, black: false, keyHint: "J" },
  { note: "C+", semitone: 12, black: false, keyHint: "K" },
  { note: "OCT-", semitone: null, black: false, keyHint: "Z" },
  { note: "OCT+", semitone: null, black: false, keyHint: "X" },
  { note: "TIE", semitone: null, black: false, keyHint: "" },
];

const KEY_TO_SEMITONE: Record<string, number> = Object.fromEntries(
  PIANO_SILKSCREEN.filter((k) => k.semitone !== null).map((k) => [
    k.keyHint.toLowerCase(),
    k.semitone as number,
  ])
);

const STEP_SHORTCUTS = [
  "BD", "SD", "TOM", "HC", "CH", "OH", "BASS", "MUTE",
  "FLAM", "2X", "3X", "4X", "LOOP2", "LOOP4", "COPY", "CLEAR",
];

const SUB_STEPS: { mode: SubStepMode; label: string }[] = [
  { mode: "off", label: "OFF" },
  { mode: "flam", label: "FLAM" },
  { mode: "double", label: "2X" },
  { mode: "triple", label: "3X" },
  { mode: "quad", label: "4X" },
];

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
  const [deckMode, setDeckMode] = useState<DeckMode>("STEP");
  const [page, setPage] = useState<0 | 1>(0);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [shiftHeld, setShiftHeld] = useState<boolean>(false);
  const [muteMode, setMuteMode] = useState<boolean>(false);
  const [patternBankIdx, setPatternBankIdx] = useState<number>(0); // 0=A, 1=B, 2=C, 3=D
  const [clipboard, setClipboard] = useState<Pattern | null>(null);
  const [displayOverride, setDisplayOverride] = useState<string | null>(null);
  const [exportBars, setExportBars] = useState<number>(4);

  // KYBD live play state
  const [kybdOctave, setKybdOctave] = useState<number>(2); // C2 = MIDI 36
  const [kybdAccent, setKybdAccent] = useState<boolean>(false);
  const [kybdSlide, setKybdSlide] = useState<boolean>(false);
  const [kybdStepWrite, setKybdStepWrite] = useState<boolean>(false);
  const [pressedMidi, setPressedMidi] = useState<number | null>(null);

  const isBass = selectedTrack === "BASS";
  const activeDrumTrack: DrumTrack = isBass ? "BD" : selectedTrack;
  const activeDrumParams = activePattern.kit.voices[trackIndex(activeDrumTrack)];
  const baseMidi = (kybdOctave + 1) * 12;

  const triggerKybdNote = (semitone: number) => {
    const midi = baseMidi + semitone;
    setPressedMidi(midi);
    setDisplayOverride(midiToNoteName(midi));
    sendCommand({ type: "trigger_bass_note", note: midi, accent: kybdAccent, slide: kybdSlide });
    if (kybdStepWrite) {
      const cur = activePattern.bass_steps[selectedStep];
      sendCommand({
        type: "set_bass_step",
        step: selectedStep,
        value: {
          ...cur,
          active: true,
          note: midi,
          accent: kybdAccent,
          slide: kybdSlide,
          gate: kybdSlide ? 0.95 : 0.55,
        },
      });
      setSelectedStep((s) => (s + 1) % activePattern.last_step);
    }
  };

  const releaseKybdNote = () => {
    setPressedMidi(null);
    setDisplayOverride(null);
    sendCommand({ type: "release_bass_note" });
  };

  // Global keyboard shortcuts: Spacebar Play/Stop + KYBD A-K playing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
        return;
      }
      if (deckMode === "KYBD") {
        const k = e.key.toLowerCase();
        if (k === "z") {
          setKybdOctave((o) => Math.max(1, o - 1));
          return;
        }
        if (k === "x") {
          setKybdOctave((o) => Math.min(4, o + 1));
          return;
        }
        if (k in KEY_TO_SEMITONE) {
          triggerKybdNote(KEY_TO_SEMITONE[k]);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (deckMode === "KYBD" && e.key.toLowerCase() in KEY_TO_SEMITONE) {
        releaseKybdNote();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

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

  const handleDrumButtonClick = (track: DrumTrack) => {
    if (muteMode || shiftHeld) {
      const p = activePattern.kit.voices[trackIndex(track)];
      updateDrumVoice(track, { muted: !p.muted });
      setStatusMessage(`${track} ${!p.muted ? "Muted" : "Unmuted"}`);
      return;
    }
    setSelectedTrack(track);
    if (deckMode === "KYBD") setDeckMode("STEP");
    sendCommand({ type: "trigger_drum", track, velocity: 0.92, accent: false });
  };

  const handleCopyPattern = () => {
    setClipboard(structuredClone(activePattern));
    setStatusMessage(`Copied ${patternCode(bank.active_pattern)}`);
  };

  const handlePastePattern = () => {
    if (!clipboard) return;
    const cloned = structuredClone(clipboard);
    replacePattern(bank.active_pattern, cloned);
    setStatusMessage(`Pasted into ${patternCode(bank.active_pattern)}`);
  };

  const handleClearPattern = () => {
    const empty = createEmptyPattern(`Pattern ${(bank.active_pattern + 1).toString().padStart(2, "0")}`);
    empty.bpm = activePattern.bpm;
    empty.kit = structuredClone(activePattern.kit);
    empty.bass = structuredClone(activePattern.bass);
    empty.fx = structuredClone(activePattern.fx);
    replacePattern(bank.active_pattern, empty);
    setStatusMessage(`Cleared steps in ${patternCode(bank.active_pattern)}`);
  };

  const handleHardwareKeyDown = (localIdx: number) => {
    // PATTERN MODE: 16 buttons select pattern 01..16 inside current bank A..D
    if (deckMode === "PATTERN") {
      const patIdx = patternBankIdx * 16 + localIdx;
      sendCommand({ type: "select_pattern", index: patIdx });
      setStatusMessage(`Loaded ${patternCode(patIdx)} · ${bank.patterns[patIdx]?.name ?? ""}`);
      return;
    }

    // KYBD MODE: keys 1..13 play chromatic 303 scale, 14/15 shift octave, 16 toggles slide
    if (deckMode === "KYBD") {
      const keyInfo = PIANO_SILKSCREEN[localIdx];
      if (keyInfo.semitone !== null) {
        triggerKybdNote(keyInfo.semitone);
      } else if (localIdx === 13) {
        setKybdOctave((o) => Math.max(1, o - 1));
      } else if (localIdx === 14) {
        setKybdOctave((o) => Math.min(4, o + 1));
      } else if (localIdx === 15) {
        setKybdSlide((s) => !s);
      }
      return;
    }

    // STEP MODE: toggle or focus TR-REC step
    const stepIdx = page * 16 + localIdx;
    setSelectedStep(stepIdx);
    if (shiftHeld) {
      // Shift + Step toggles accent on that step
      if (isBass) {
        const prev = activePattern.bass_steps[stepIdx];
        sendCommand({ type: "set_bass_step", step: stepIdx, value: { ...prev, accent: !prev.accent } });
      } else {
        const prev = activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
        sendCommand({
          type: "set_drum_step",
          track: selectedTrack,
          step: stepIdx,
          value: { ...prev, accent: !prev.accent },
        });
      }
      return;
    }

    if (isBass) {
      const prev = activePattern.bass_steps[stepIdx];
      sendCommand({ type: "set_bass_step", step: stepIdx, value: { ...prev, active: !prev.active } });
    } else {
      const prev = activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
      sendCommand({
        type: "set_drum_step",
        track: selectedTrack,
        step: stepIdx,
        value: { ...prev, active: !prev.active },
      });
    }
  };

  const displayValue =
    displayOverride ??
    (deckMode === "PATTERN"
      ? patternCode(bank.active_pattern)
      : `${Math.round(activePattern.bpm)}`);

  const displayTag = displayOverride
    ? shiftHeld
      ? "SHIFT"
      : "VALUE"
    : deckMode === "PATTERN"
    ? "PATTERN"
    : `${patternCode(bank.active_pattern)} BPM`;

  const focusedDrum = !isBass
    ? activePattern.drum_steps[trackIndex(selectedTrack)][selectedStep]
    : null;
  const focusedBass = isBass ? activePattern.bass_steps[selectedStep] : null;
  const playheadPage = telemetry.current_step >= 16 ? 1 : 0;

  return (
    <div className="t8-desk">
      {/* SUBTLE STUDIO BAR ABOVE THE HARDWARE UNIT */}
      <div className="t8-studio-bar">
        <div className="t8-studio-left">
          <span className="t8-power-dot" />
          <span>{statusMessage}</span>
          <span style={{ opacity: 0.6 }}>
            · {isTauri ? `WASAPI ${Math.round(sampleRate)} Hz` : "Preview"}
          </span>
        </div>
        <div className="t8-studio-actions">
          <select
            className="t8-util-select"
            value={exportBars}
            onChange={(e) => setExportBars(Number(e.target.value))}
            title="Compases a exportar"
          >
            {[1, 2, 4, 8].map((b) => (
              <option key={b} value={b}>
                {b} BARS
              </option>
            ))}
          </select>
          <button className="t8-util-btn t8-util-btn--green" onClick={() => exportWav(exportBars)}>
            <Download size={12} /> EXPORT WAV
          </button>
          <button className="t8-util-btn" onClick={saveBankToDisk}>
            <Save size={12} /> SAVE BANK
          </button>
          <button className="t8-util-btn" onClick={resetFactory} title="Restaurar 64 patrones de fábrica">
            <RotateCcw size={12} /> FACTORY
          </button>
        </div>
      </div>

      {/* =========================================================
          THE ROLAND AIRA COMPACT T-8 PHYSICAL HARDWARE UNIT
          ========================================================= */}
      <main className="t8-unit">
        {/* Top Rear I/O Silkscreen */}
        <div className="t8-jacks-row" aria-hidden="true">
          <div className="t8-jack-group">
            <span className="t8-jack-label">SYNC IN</span>
            <span className="t8-jack-label">SYNC OUT</span>
            <span className="t8-jack-label">MIX IN</span>
            <span className="t8-jack-label">MIX OUT / PHONES</span>
          </div>
          <div className="t8-jack-group">
            <span className="t8-jack-label">MIDI IN</span>
            <span className="t8-jack-label">MIDI OUT</span>
            <span className="t8-jack-label">USB-C AUDIO</span>
          </div>
        </div>

        {/* UPPER FACEPLATE: GLOBAL | RHYTHM (TR) | BASS (TB-303) */}
        <div className="t8-faceplate-top">
          {/* LEFT: BRAND, 7-SEG LED DISPLAY, TEMPO & MASTER FX KNOBS */}
          <section className="t8-zone-global">
            <div className="t8-logo-block">
              <span className="t8-logo-brand">SYNTEC</span>
              <span className="t8-logo-series">AIRA COMPACT</span>
            </div>

            <div className="t8-model-row">
              <div className="t8-model-badge">
                <span className="t8-model-t8">T-8</span>
                <span className="t8-model-sub">BEAT MACHINE</span>
              </div>
              <Display7Seg value={displayValue} modeTag={displayTag} />
            </div>

            <div className="t8-global-knobs">
              <Knob
                label={shiftHeld ? "SHUFFLE" : "TEMPO"}
                subLabel={shiftHeld ? "SWING" : "VALUE"}
                size="md"
                min={shiftHeld ? -0.5 : 40}
                max={shiftHeld ? 0.5 : 300}
                defaultValue={shiftHeld ? 0 : 124}
                value={shiftHeld ? activePattern.shuffle : activePattern.bpm}
                ringColor="white"
                formatValue={(v) => (shiftHeld ? `${Math.round(v * 100)}` : `${Math.round(v)}`)}
                onChange={(v) =>
                  shiftHeld
                    ? sendCommand({ type: "set_shuffle", shuffle: v })
                    : sendCommand({ type: "set_bpm", bpm: Math.round(v) })
                }
                onPreview={setDisplayOverride}
              />
              <Knob
                label={shiftHeld ? "DLY TIME" : "DELAY"}
                subLabel={shiftHeld ? "STEPS" : "LEVEL"}
                size="sm"
                min={shiftHeld ? 1 : 0}
                max={shiftHeld ? 8 : 1}
                defaultValue={shiftHeld ? 3 : 0.3}
                value={shiftHeld ? activePattern.fx.delay_time_steps : activePattern.fx.delay_level}
                ringColor="green"
                formatValue={(v) =>
                  shiftHeld ? `${(Math.round(v * 2) / 2).toFixed(1)}` : `${Math.round(v * 100)}`
                }
                onChange={(v) =>
                  shiftHeld
                    ? updateFx({ delay_time_steps: Math.round(v * 2) / 2 })
                    : updateFx({ delay_level: v })
                }
                onPreview={setDisplayOverride}
              />
              <Knob
                label={shiftHeld ? "REV TIME" : "REVERB"}
                subLabel={shiftHeld ? "DECAY" : "LEVEL"}
                size="sm"
                defaultValue={shiftHeld ? 0.52 : 0.26}
                value={shiftHeld ? activePattern.fx.reverb_decay : activePattern.fx.reverb_level}
                ringColor="green"
                onChange={(v) =>
                  shiftHeld ? updateFx({ reverb_decay: v }) : updateFx({ reverb_level: v })
                }
                onPreview={setDisplayOverride}
              />
            </div>

            <div className="t8-global-knobs">
              <Knob
                label="OVERDRIVE"
                subLabel={shiftHeld ? "TONE" : "DRIVE"}
                size="xs"
                defaultValue={shiftHeld ? 0.65 : 0.18}
                value={shiftHeld ? activePattern.fx.overdrive_tone : activePattern.fx.overdrive_drive}
                ringColor="red"
                onChange={(v) =>
                  shiftHeld ? updateFx({ overdrive_tone: v }) : updateFx({ overdrive_drive: v })
                }
                onPreview={setDisplayOverride}
              />
              <Knob
                label="SIDECHAIN"
                subLabel={shiftHeld ? "REL" : "DEPTH"}
                size="xs"
                defaultValue={shiftHeld ? 0.35 : 0.42}
                value={shiftHeld ? activePattern.fx.sidechain_release : activePattern.fx.sidechain_depth}
                ringColor="orange"
                onChange={(v) =>
                  shiftHeld ? updateFx({ sidechain_release: v }) : updateFx({ sidechain_depth: v })
                }
                onPreview={setDisplayOverride}
              />
              <Knob
                label="VOLUME"
                subLabel="MASTER"
                size="xs"
                defaultValue={0.85}
                value={activePattern.fx.master_volume}
                ringColor="white"
                onChange={(v) => updateFx({ master_volume: v })}
                onPreview={setDisplayOverride}
              />
            </div>

            <div className="t8-hw-meters" title="Nivel L/R y Sidechain Ducking">
              <span className="hw-knob-sublabel">OUT</span>
              <div className="t8-hw-meter-bars">
                <div className="t8-hw-meter-track">
                  <div
                    className="t8-hw-meter-fill"
                    style={{ width: `${Math.min(100, telemetry.peak_left * 100)}%` }}
                  />
                </div>
                <div className="t8-hw-meter-track">
                  <div
                    className="t8-hw-meter-fill"
                    style={{ width: `${Math.min(100, telemetry.peak_right * 100)}%` }}
                  />
                </div>
                <div className="t8-hw-meter-track">
                  <div
                    className="t8-hw-meter-fill t8-hw-meter-fill--sc"
                    style={{ width: `${Math.min(100, (1 - telemetry.sidechain_gain) * 145)}%` }}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* CENTER: RHYTHM SECTION (6 TR VOICES WITH DEDICATED LEVEL KNOBS + VOICE SHAPER) */}
          <section className="t8-zone-rhythm">
            <div className="t8-zone-header">
              <span className="t8-zone-title t8-zone-title--rhythm">
                RHYTHM · {activeDrumTrack}
              </span>
              <div className="hw-mini-switch" title="Modelo ACB de la pista seleccionada">
                {VOICE_MODELS.map((m) => (
                  <button
                    key={m.id}
                    className={activeDrumParams.model === m.id ? "is-on-orange" : ""}
                    onClick={() => updateDrumVoice(activeDrumTrack, { model: m.id })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Top row: 6 real dedicated instrument level knobs + pad selectors */}
            <div className="t8-rhythm-levels">
              {DRUM_TRACKS.map((track) => {
                const p = activePattern.kit.voices[trackIndex(track)];
                const isSel = selectedTrack === track;
                return (
                  <div
                    key={track}
                    className={`t8-rhythm-channel ${isSel ? "is-selected" : ""}`}
                  >
                    <Knob
                      label={track}
                      size="sm"
                      value={p.level}
                      defaultValue={track === "BD" ? 0.9 : 0.72}
                      ringColor="orange"
                      onChange={(v) => updateDrumVoice(track, { level: v })}
                      onPreview={setDisplayOverride}
                    />
                    <button
                      className={`t8-inst-pad ${isSel ? "is-selected" : ""} ${p.muted ? "is-muted" : ""}`}
                      onClick={() => handleDrumButtonClick(track)}
                      title={`${track}: clic selecciona y dispara · con MUTE/SHIFT silencia`}
                    >
                      <span
                        className={`hw-dot-led ${
                          p.muted
                            ? "hw-dot-led--red"
                            : isSel
                            ? "hw-dot-led--orange"
                            : ""
                        }`}
                      />
                      {track}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Bottom row: Sound shaping for the selected TR drum voice */}
            <div className="t8-rhythm-shaper">
              <Knob
                label="TUNE"
                subLabel={activeDrumTrack}
                size="sm"
                value={activeDrumParams.tune}
                defaultValue={0.5}
                ringColor="orange"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { tune: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DECAY"
                subLabel={activeDrumTrack}
                size="sm"
                value={activeDrumParams.decay}
                defaultValue={0.5}
                ringColor="orange"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { decay: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="TONE"
                subLabel="SNAP"
                size="sm"
                value={activeDrumParams.tone}
                defaultValue={0.55}
                ringColor="orange"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { tone: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="PAN"
                subLabel="L / R"
                size="sm"
                min={-1}
                max={1}
                defaultValue={0}
                value={activeDrumParams.pan}
                ringColor="white"
                formatValue={(v) =>
                  Math.abs(v) < 0.05 ? "C" : v < 0 ? `L${Math.round(-v * 50)}` : `R${Math.round(v * 50)}`
                }
                onChange={(v) => updateDrumVoice(activeDrumTrack, { pan: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="DLY SND"
                subLabel={activeDrumTrack}
                size="sm"
                value={activeDrumParams.delay_send}
                defaultValue={0.12}
                ringColor="green"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { delay_send: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="REV SND"
                subLabel={activeDrumTrack}
                size="sm"
                value={activeDrumParams.reverb_send}
                defaultValue={0.18}
                ringColor="green"
                onChange={(v) => updateDrumVoice(activeDrumTrack, { reverb_send: v })}
                onPreview={setDisplayOverride}
              />
            </div>
          </section>

          {/* RIGHT: SIGNATURE NEON-GREEN TB-303 BASS SECTION */}
          <section
            className="t8-zone-bass"
            onClick={() => setSelectedTrack("BASS")}
          >
            <div className="t8-zone-header">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="t8-zone-title t8-zone-title--bass">BASS · 303</span>
                <button
                  className={`t8-inst-pad ${isBass ? "is-selected" : ""} ${activePattern.bass.muted ? "is-muted" : ""}`}
                  style={{ width: 64, borderColor: isBass ? "#00e676" : undefined }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (muteMode || shiftHeld) {
                      updateBass({ muted: !activePattern.bass.muted });
                    } else {
                      setSelectedTrack("BASS");
                    }
                  }}
                >
                  <span
                    className={`hw-dot-led ${
                      activePattern.bass.muted
                        ? "hw-dot-led--red"
                        : isBass
                        ? "hw-dot-led--green"
                        : ""
                    }`}
                  />
                  BASS
                </button>
              </div>
              <div className="hw-mini-switch">
                <button
                  className={activePattern.bass.waveform === "saw" ? "is-on-green" : ""}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateBass({ waveform: "saw" });
                  }}
                >
                  SAW
                </button>
                <button
                  className={activePattern.bass.waveform === "square" ? "is-on-green" : ""}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateBass({ waveform: "square" });
                  }}
                >
                  SQR
                </button>
              </div>
            </div>

            {/* Iconic 303 Big Primary Acid Knobs */}
            <div className="t8-bass-knobs-primary">
              <Knob
                label="CUTOFF"
                subLabel="FREQ"
                size="lg"
                value={activePattern.bass.cutoff}
                defaultValue={0.36}
                ringColor="green"
                onChange={(v) => updateBass({ cutoff: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="RESONANCE"
                subLabel="PEAK"
                size="lg"
                value={activePattern.bass.resonance}
                defaultValue={0.62}
                ringColor="green"
                onChange={(v) => updateBass({ resonance: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="ENV MOD"
                subLabel="DEPTH"
                size="lg"
                value={activePattern.bass.env_mod}
                defaultValue={0.68}
                ringColor="green"
                onChange={(v) => updateBass({ env_mod: v })}
                onPreview={setDisplayOverride}
              />
            </div>

            {/* Secondary 303 Knobs */}
            <div className="t8-bass-knobs-secondary">
              <Knob
                label="DECAY"
                size="sm"
                value={activePattern.bass.decay}
                defaultValue={0.45}
                ringColor="green"
                onChange={(v) => updateBass({ decay: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label="ACCENT"
                size="sm"
                value={activePattern.bass.accent_amount}
                defaultValue={0.65}
                ringColor="orange"
                onChange={(v) => updateBass({ accent_amount: v })}
                onPreview={setDisplayOverride}
              />
              <Knob
                label={shiftHeld ? "PITCH" : "LEVEL"}
                subLabel={shiftHeld ? "SEMI" : "BASS"}
                size="sm"
                min={shiftHeld ? -12 : 0}
                max={shiftHeld ? 12 : 1}
                defaultValue={shiftHeld ? 0 : 0.78}
                value={shiftHeld ? activePattern.bass.pitch_offset : activePattern.bass.level}
                ringColor="green"
                formatValue={(v) =>
                  shiftHeld ? `${v >= 0 ? "+" : ""}${v.toFixed(0)}` : `${Math.round(v * 100)}`
                }
                onChange={(v) =>
                  shiftHeld ? updateBass({ pitch_offset: v }) : updateBass({ level: v })
                }
                onPreview={setDisplayOverride}
              />
              <Knob
                label={shiftHeld ? "DLY/REV" : "DRIVE"}
                subLabel={shiftHeld ? "SEND" : "303 OD"}
                size="sm"
                defaultValue={shiftHeld ? 0.24 : 0.25}
                value={shiftHeld ? activePattern.bass.delay_send : activePattern.bass.overdrive}
                ringColor="red"
                onChange={(v) =>
                  shiftHeld
                    ? updateBass({ delay_send: v, reverb_send: v * 0.8 })
                    : updateBass({ overdrive: v })
                }
                onPreview={setDisplayOverride}
              />
            </div>
          </section>
        </div>

        {/* MIDDLE HARDWARE TRANSPORT & FUNCTION BUTTONS */}
        <div className="t8-func-strip">
          <div className="t8-func-group">
            <button
              className={`hw-btn ${shiftHeld ? "is-active-amber" : ""}`}
              onClick={() => setShiftHeld((s) => !s)}
              title="Activa funciones secundarias (Shift) en knobs y botones"
            >
              <span className={`hw-dot-led ${shiftHeld ? "hw-dot-led--amber" : ""}`} />
              SHIFT
            </button>

            <button
              className={`hw-btn ${deckMode === "PATTERN" ? "is-active-green" : ""}`}
              onClick={() => setDeckMode((m) => (m === "PATTERN" ? "STEP" : "PATTERN"))}
            >
              <span className={`hw-dot-led ${deckMode === "PATTERN" ? "hw-dot-led--green" : ""}`} />
              PATTERN
            </button>

            <button
              className={`hw-btn hw-btn--play ${telemetry.playing ? "is-on" : ""}`}
              onClick={togglePlay}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                {telemetry.playing ? <Square size={12} /> : <Play size={12} />}
                <span>{telemetry.playing ? "STOP" : "PLAY"}</span>
              </div>
            </button>

            <button
              className={`hw-btn ${deckMode === "STEP" ? "is-active-orange" : ""}`}
              onClick={() => setDeckMode("STEP")}
            >
              <span className={`hw-dot-led ${deckMode === "STEP" ? "hw-dot-led--orange" : ""}`} />
              TR-REC
            </button>

            <button
              className={`hw-btn ${deckMode === "KYBD" ? "is-active-green" : ""}`}
              onClick={() => {
                setDeckMode((m) => (m === "KYBD" ? "STEP" : "KYBD"));
                setSelectedTrack("BASS");
              }}
            >
              <span className={`hw-dot-led ${deckMode === "KYBD" ? "hw-dot-led--green" : ""}`} />
              KYBD
            </button>

            <button
              className={`hw-btn ${muteMode ? "is-active-red" : ""}`}
              onClick={() => setMuteMode((m) => !m)}
              title="Al estar activo, pulsar un pad BD..BASS lo silencia/activa"
            >
              <span className={`hw-dot-led ${muteMode ? "hw-dot-led--red" : ""}`} />
              MUTE
            </button>
          </div>

          <div className="t8-func-group">
            {/* Step Page 1-16 / 17-32 */}
            <div className="hw-mini-switch" title="Página del secuenciador (32 pasos)">
              <button
                className={page === 0 ? "is-on-orange" : ""}
                onClick={() => {
                  setPage(0);
                  setSelectedStep(selectedStep % 16);
                }}
              >
                {telemetry.playing && playheadPage === 0 ? "● " : ""}1–16
              </button>
              <button
                className={page === 1 ? "is-on-orange" : ""}
                onClick={() => {
                  setPage(1);
                  setSelectedStep(16 + (selectedStep % 16));
                }}
              >
                {telemetry.playing && playheadPage === 1 ? "● " : ""}17–32
              </button>
            </div>

            {/* Last Step Length */}
            <div className="hw-mini-switch" title="Last Step (longitud del patrón)">
              {[8, 16, 24, 32].map((len) => (
                <button
                  key={len}
                  className={activePattern.last_step === len ? "is-on-green" : ""}
                  onClick={() => sendCommand({ type: "set_last_step", last_step: len })}
                >
                  {len}S
                </button>
              ))}
            </div>

            {/* Step Loop Stutter */}
            <div className="hw-mini-switch" title="Step Loop (stutter en vivo)">
              {[0, 2, 4, 8].map((len) => (
                <button
                  key={len}
                  className={stepLoopLen === len ? (len === 0 ? "is-on-green" : "is-on-orange") : ""}
                  onClick={() => setStepLoop(len)}
                >
                  {len === 0 ? "LOOP OFF" : `L${len}`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* BOTTOM DECK: ICONIC 16 HARDWARE STEP / KYBD / PATTERN KEYS */}
        <section className="t8-step-deck">
          <div className="t8-deck-top-labels">
            <span>
              {deckMode === "PATTERN"
                ? `SELECT PATTERN — BANK ${["A", "B", "C", "D"][patternBankIdx]} (${patternCode(bank.active_pattern)} · ${activePattern.name})`
                : deckMode === "KYBD"
                ? `KYBD LIVE 303 — OCTAVE C${kybdOctave} (Teclas A–K, Z/X octava)`
                : `TR-REC STEP KEYS · TRACK: ${selectedTrack} · PAGE ${page === 0 ? "1–16" : "17–32"}`}
            </span>
            {deckMode === "PATTERN" && (
              <div style={{ display: "flex", gap: 6 }}>
                <div className="hw-mini-switch">
                  {["A", "B", "C", "D"].map((letter, idx) => (
                    <button
                      key={letter}
                      className={patternBankIdx === idx ? "is-on-green" : ""}
                      onClick={() => setPatternBankIdx(idx)}
                    >
                      BANK {letter}
                    </button>
                  ))}
                </div>
                <button className="t8-util-btn" onClick={handleCopyPattern}>COPY</button>
                <button className="t8-util-btn" onClick={handlePastePattern} disabled={!clipboard}>PASTE</button>
                <button className="t8-util-btn" onClick={handleClearPattern}>CLEAR</button>
              </div>
            )}
            {deckMode === "KYBD" && (
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  className={`t8-util-btn ${kybdAccent ? "t8-util-btn--green" : ""}`}
                  onClick={() => setKybdAccent((a) => !a)}
                >
                  ACCENT {kybdAccent ? "ON" : "OFF"}
                </button>
                <button
                  className={`t8-util-btn ${kybdSlide ? "t8-util-btn--green" : ""}`}
                  onClick={() => setKybdSlide((s) => !s)}
                >
                  SLIDE {kybdSlide ? "ON" : "OFF"}
                </button>
                <button
                  className={`t8-util-btn ${kybdStepWrite ? "t8-util-btn--green" : ""}`}
                  onClick={() => setKybdStepWrite((w) => !w)}
                >
                  STEP WRITE {kybdStepWrite ? "●" : "OFF"}
                </button>
              </div>
            )}
            {deckMode === "STEP" && (
              <span>Clic izq: activar · Clic der: inspeccionar paso · Espacio: Play/Stop</span>
            )}
          </div>

          {/* Authentic T-8 Chromatic Piano Silkscreen Row printed right above the 16 keys */}
          <div className="t8-piano-silkscreen">
            {PIANO_SILKSCREEN.map((k, i) => (
              <div
                key={i}
                className={`t8-piano-mark ${k.black ? "is-black-key" : "is-white-key"} ${
                  deckMode === "KYBD" ? "is-kybd-active" : ""
                }`}
              >
                {k.note}
              </div>
            ))}
          </div>

          {/* THE 16 HARDWARE STEP BUTTONS */}
          <div className="t8-hw-steps-grid">
            {Array.from({ length: 16 }, (_, localIdx) => {
              const grp = Math.floor(localIdx / 4);
              const stepIdx = page * 16 + localIdx;
              const patIdx = patternBankIdx * 16 + localIdx;

              // Determine LED and button visual state based on DeckMode
              let ledClass = "";
              let keyStateClass = "";
              let mainText = `${localIdx + 1}`;
              let subText = "";
              let hasAcc = false;
              let hasSld = false;
              let subTag = "";
              let dimmed = false;
              let focused = false;

              if (deckMode === "PATTERN") {
                const p = bank.patterns[patIdx];
                const isCur = bank.active_pattern === patIdx;
                const hasData =
                  p &&
                  (p.drum_steps.some((r) => r.some((s) => s.active)) ||
                    p.bass_steps.some((s) => s.active));
                mainText = `${(localIdx + 1).toString().padStart(2, "0")}`;
                subText = p?.name.slice(0, 6) ?? "";
                if (isCur) {
                  ledClass = "is-green";
                  keyStateClass = "is-on-bass";
                } else if (hasData) {
                  ledClass = "is-orange";
                }
              } else if (deckMode === "KYBD") {
                const k = PIANO_SILKSCREEN[localIdx];
                mainText = k.note;
                subText = k.keyHint;
                const midi = k.semitone !== null ? baseMidi + k.semitone : null;
                const isPressed = midi !== null && pressedMidi === midi;
                if (isPressed || (localIdx === 15 && kybdSlide)) {
                  ledClass = "is-green";
                  keyStateClass = "is-on-bass is-pressed";
                }
              } else {
                const isPlayhead = telemetry.playing && telemetry.current_step === stepIdx;
                dimmed = stepIdx >= activePattern.last_step;
                focused = selectedStep === stepIdx;
                mainText = `${stepIdx + 1}`;

                if (isBass) {
                  const st = activePattern.bass_steps[stepIdx];
                  subText = st.active ? midiToNoteName(st.note) : "—";
                  hasAcc = st.accent;
                  hasSld = st.slide;
                  if (isPlayhead) ledClass = "is-playhead";
                  else if (st.active) ledClass = "is-green";
                  if (st.active) keyStateClass = "is-on-bass";
                  if (isPlayhead) keyStateClass += " is-playhead";
                } else {
                  const st = activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
                  subText = st.active ? `${Math.round(st.velocity * 100)}` : "—";
                  hasAcc = st.accent;
                  subTag = st.sub_step !== "off" ? st.sub_step.slice(0, 3).toUpperCase() : "";
                  if (isPlayhead) ledClass = "is-playhead";
                  else if (st.active) ledClass = st.accent ? "is-red" : "is-orange";
                  if (st.active) keyStateClass = "is-on-rhythm";
                  if (isPlayhead) keyStateClass += " is-playhead";
                }
              }

              return (
                <div key={localIdx} className="t8-hw-key-col">
                  <span className={`t8-key-led ${ledClass}`} />
                  <button
                    className={`t8-hw-key grp-${grp} ${keyStateClass} ${focused ? "is-focused" : ""} ${
                      dimmed ? "is-dimmed" : ""
                    }`}
                    onPointerDown={() => handleHardwareKeyDown(localIdx)}
                    onPointerUp={() => {
                      if (deckMode === "KYBD" && PIANO_SILKSCREEN[localIdx].semitone !== null) {
                        releaseKybdNote();
                      }
                    }}
                    onPointerLeave={() => {
                      if (deckMode === "KYBD" && pressedMidi !== null) {
                        releaseKybdNote();
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (deckMode === "STEP") setSelectedStep(stepIdx);
                    }}
                  >
                    <span className="t8-hw-key-num">{mainText}</span>
                    <span className="t8-hw-key-sub">{subText}</span>
                    <span className="t8-hw-key-tags">
                      {hasAcc && <i className="tag-acc">A</i>}
                      {hasSld && <i className="tag-sld">S</i>}
                      {subTag && <i className="tag-sub">{subTag}</i>}
                    </span>
                  </button>
                  <span className="t8-key-shortcut">{STEP_SHORTCUTS[localIdx]}</span>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* SLIM DIGITAL PRECISION TRAY FOR FINE STEP EDITING (TUCKED UNDER THE HARDWARE) */}
      <section className="t8-digital-tray">
        <span className="t8-tray-title">
          STEP {(selectedStep + 1).toString().padStart(2, "0")} · {selectedTrack}
        </span>

        {!isBass && focusedDrum && (
          <div className="t8-tray-group">
            <label className="t8-slider">
              VEL {Math.round(focusedDrum.velocity * 100)}
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(focusedDrum.velocity * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  sendCommand({
                    type: "set_drum_step",
                    track: selectedTrack,
                    step: selectedStep,
                    value: { ...focusedDrum, velocity: v },
                  });
                  setDisplayOverride(`V${Math.round(v * 100)}`);
                }}
                onMouseUp={() => setDisplayOverride(null)}
              />
            </label>

            <label className="t8-slider">
              PROB {focusedDrum.probability}%
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={focusedDrum.probability}
                onChange={(e) => {
                  const p = Number(e.target.value);
                  sendCommand({
                    type: "set_drum_step",
                    track: selectedTrack,
                    step: selectedStep,
                    value: { ...focusedDrum, probability: p },
                  });
                  setDisplayOverride(`P${p}`);
                }}
                onMouseUp={() => setDisplayOverride(null)}
              />
            </label>

            <button
              className={`t8-util-btn ${focusedDrum.accent ? "t8-util-btn--green" : ""}`}
              onClick={() =>
                sendCommand({
                  type: "set_drum_step",
                  track: selectedTrack,
                  step: selectedStep,
                  value: { ...focusedDrum, accent: !focusedDrum.accent },
                })
              }
            >
              ACCENT
            </button>

            <div className="hw-mini-switch">
              {SUB_STEPS.map((s) => (
                <button
                  key={s.mode}
                  className={focusedDrum.sub_step === s.mode ? "is-on-orange" : ""}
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
          </div>
        )}

        {isBass && focusedBass && (
          <div className="t8-tray-group">
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button
                className="t8-util-btn"
                onClick={() =>
                  sendCommand({
                    type: "set_bass_step",
                    step: selectedStep,
                    value: { ...focusedBass, note: Math.max(24, focusedBass.note - 12) },
                  })
                }
              >
                -OCT
              </button>
              <button
                className="t8-util-btn"
                onClick={() =>
                  sendCommand({
                    type: "set_bass_step",
                    step: selectedStep,
                    value: { ...focusedBass, note: Math.max(24, focusedBass.note - 1) },
                  })
                }
              >
                -
              </button>
              <span className="t8-note-badge">{midiToNoteName(focusedBass.note)}</span>
              <button
                className="t8-util-btn"
                onClick={() =>
                  sendCommand({
                    type: "set_bass_step",
                    step: selectedStep,
                    value: { ...focusedBass, note: Math.min(72, focusedBass.note + 1) },
                  })
                }
              >
                +
              </button>
              <button
                className="t8-util-btn"
                onClick={() =>
                  sendCommand({
                    type: "set_bass_step",
                    step: selectedStep,
                    value: { ...focusedBass, note: Math.min(72, focusedBass.note + 12) },
                  })
                }
              >
                +OCT
              </button>
            </div>

            <button
              className={`t8-util-btn ${focusedBass.accent ? "t8-util-btn--green" : ""}`}
              onClick={() =>
                sendCommand({
                  type: "set_bass_step",
                  step: selectedStep,
                  value: { ...focusedBass, accent: !focusedBass.accent },
                })
              }
            >
              ACCENT
            </button>

            <button
              className={`t8-util-btn ${focusedBass.slide ? "t8-util-btn--green" : ""}`}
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

            <label className="t8-slider">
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

            <label className="t8-slider">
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
          </div>
        )}
      </section>
    </div>
  );
}
