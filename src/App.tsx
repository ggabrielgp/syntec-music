import { useEffect, useState } from "react";
import { Download, RotateCcw, Save, SlidersHorizontal } from "lucide-react";
import { Display7Seg } from "./components/Display7Seg";
import { Knob } from "./components/Knob";
import { DrawerTab, StudioMenuDrawer } from "./components/StudioMenuDrawer";
import { useT8Engine } from "./hooks/useT8Engine";
import { useViewportLayout } from "./hooks/useViewportLayout";
import { TutorialArrow, TutorialExitDialog, TutorialHud, TutorialSelector } from "./tutorial/TutorialUI";
import { useTutorial } from "./tutorial/useTutorial";
import { TutorialKnobId } from "./tutorial/lessons";
import { clonePresetPattern, T8Preset } from "./presets/t8Presets";
import {
  BassParams,
  createEmptyPattern,
  DrumTrack,
  DrumVoiceParams,
  FxParams,
  midiToNoteName,
  MotionParam,
  patternCode,
  quantizeBpm,
  SelectedTrack,
  trackIndex,
} from "./types/t8";

type DeckMode = "STEP" | "KYBD" | "PATTERN" | "STEPLOOP";

const KEY_DEFS: {
  face: string;
  semitone: number | null;
  pcKey: string;
}[] = [
  { face: "C", semitone: 0, pcKey: "a" },
  { face: "C#", semitone: 1, pcKey: "w" },
  { face: "D", semitone: 2, pcKey: "s" },
  { face: "D#", semitone: 3, pcKey: "e" },
  { face: "E", semitone: 4, pcKey: "d" },
  { face: "F", semitone: 5, pcKey: "f" },
  { face: "F#", semitone: 6, pcKey: "t" },
  { face: "G", semitone: 7, pcKey: "g" },
  { face: "G#", semitone: 8, pcKey: "y" },
  { face: "A", semitone: 9, pcKey: "h" },
  { face: "A#", semitone: 10, pcKey: "u" },
  { face: "B", semitone: 11, pcKey: "j" },
  { face: "C", semitone: 12, pcKey: "k" },
  { face: "OCT-", semitone: null, pcKey: "z" },
  { face: "OCT+", semitone: null, pcKey: "x" },
  { face: "SLIDE", semitone: null, pcKey: "" },
];

const PC_KEY_TO_SEMITONE: Record<string, number> = Object.fromEntries(
  KEY_DEFS.filter((k) => k.semitone !== null).map((k) => [k.pcKey, k.semitone as number])
);

const ACID_SCALE = [36, 36, 39, 41, 43, 46, 48, 51, 34, 48];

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
    applyBank,
    resetFactory,
    exportWav,
    loadMixInFile,
    replacePattern,
    isTauri,
  } = useT8Engine();

  const [selectedTrack, setSelectedTrack] = useState<SelectedTrack>("BD");
  const [col4Track, setCol4Track] = useState<"HC" | "TOM">("HC");
  const [col5Track, setCol5Track] = useState<"CH" | "OH">("CH");
  const [deckMode, setDeckMode] = useState<DeckMode>("STEP");
  const [page, setPage] = useState<0 | 1>(0);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [shiftHeld, setShiftHeld] = useState<boolean>(false);
  const [accentMode, setAccentMode] = useState<boolean>(false);
  const [recMode, setRecMode] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("MIXER");
  const [view3D, setView3D] = useState<boolean>(true);
  const { portraitLock, compactLandscape } = useViewportLayout(menuOpen);
  const tutorial = useTutorial({
    pattern: activePattern,
    patternIndex: bank.active_pattern,
    playing: telemetry.playing,
    selectedTrack,
    sendCommand,
    replacePattern,
    onSelectTrack: (track) => {
      setSelectedTrack(track);
      if (track === "HC" || track === "TOM") setCol4Track(track);
      if (track === "CH" || track === "OH") setCol5Track(track);
    },
    onPrepareDeck: () => {
      setDeckMode("STEP");
      setPage(0);
      setSelectedStep(0);
      setShiftHeld(false);
      setAccentMode(false);
      setMenuOpen(false);
    },
    onOpenDrawerTab: (tab) => {
      if (tab === "shapers") {
        setDrawerTab("SOUND");
        setMenuOpen(true);
        window.setTimeout(() => {
          document
            .querySelector<HTMLElement>(".t8-menu-drawer")
            ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }, 60);
      }
    },
  });
  const tutPlay = tutorial.isTarget({ play: true });
  const tutTrack = (track: SelectedTrack) => tutorial.isTarget({ track });
  const tutStep = (step: number) => tutorial.isTarget({ step });
  const tutKnob = (knob: TutorialKnobId) => tutorial.isTarget({ knob });
  const tutAttr = (on: boolean, arrow = false) => ({
    ...(on ? ({ "data-tutorial-active": "true" } as const) : {}),
    ...(arrow ? ({ "data-tutorial-arrow": "true" } as const) : {}),
  });
  const [patternBankIdx, setPatternBankIdx] = useState<number>(0);
  const [flashingTrack, setFlashingTrack] = useState<SelectedTrack | null>(null);
  const [heldLoopStep, setHeldLoopStep] = useState<number | null>(null);
  const [displayOverride, setDisplayOverride] = useState<string | null>(null);
  const [exportBars, setExportBars] = useState<number>(4);

  // KYBD live play state
  const [kybdOctave, setKybdOctave] = useState<number>(2);
  const [kybdSlide, setKybdSlide] = useState<boolean>(false);
  const [pressedMidi, setPressedMidi] = useState<number | null>(null);

  const isBass = selectedTrack === "BASS";
  const bdParams = activePattern.kit.voices[trackIndex("BD")];
  const sdParams = activePattern.kit.voices[trackIndex("SD")];
  const col4Params = activePattern.kit.voices[trackIndex(col4Track)];
  const col5Params = activePattern.kit.voices[trackIndex(col5Track)];
  const baseMidi = (kybdOctave + 1) * 12;

  const maybeRecordMotion = (param: MotionParam, value: number) => {
    if (recMode && telemetry.playing) {
      sendCommand({
        type: "set_motion_step",
        step: telemetry.current_step,
        param,
        value,
      });
    }
  };

  const updateDrumVoice = (track: DrumTrack, patch: Partial<DrumVoiceParams>) => {
    const current = activePattern.kit.voices[trackIndex(track)];
    sendCommand({ type: "set_drum_voice", track, params: { ...current, ...patch } });
    if (track === "BD" && patch.tune !== undefined) maybeRecordMotion("bd_tune", patch.tune);
    if (track === "BD" && patch.decay !== undefined) maybeRecordMotion("bd_decay", patch.decay);
    if (track === "SD" && patch.tune !== undefined) maybeRecordMotion("sd_tune", patch.tune);
    if (track === "SD" && patch.decay !== undefined) maybeRecordMotion("sd_decay", patch.decay);
  };

  const updateBass = (patch: Partial<BassParams>) => {
    sendCommand({ type: "set_bass_params", params: { ...activePattern.bass, ...patch } });
    if (patch.cutoff !== undefined) maybeRecordMotion("cutoff", patch.cutoff);
    if (patch.resonance !== undefined) maybeRecordMotion("resonance", patch.resonance);
    if (patch.env_mod !== undefined) maybeRecordMotion("env_mod", patch.env_mod);
    if (patch.decay !== undefined) maybeRecordMotion("bass_decay", patch.decay);
  };

  const updateFx = (patch: Partial<FxParams>) => {
    sendCommand({ type: "set_fx_params", params: { ...activePattern.fx, ...patch } });
    if (patch.delay_level !== undefined) maybeRecordMotion("delay_level", patch.delay_level);
    if (patch.reverb_level !== undefined) maybeRecordMotion("reverb_level", patch.reverb_level);
  };

  const flashDisplay = (text: string, ms = 900) => {
    setDisplayOverride(text);
    window.setTimeout(() => {
      setDisplayOverride((cur) => (cur === text ? null : cur));
    }, ms);
  };

  const triggerTrackFlash = (track: SelectedTrack) => {
    setFlashingTrack(track);
    window.setTimeout(() => {
      setFlashingTrack((cur) => (cur === track ? null : cur));
    }, 110);
  };

  const drumButtonClass = (track: DrumTrack) => {
    const idx = trackIndex(track);
    const muted = activePattern.kit.voices[idx].muted;
    const isSel = selectedTrack === track;
    const hasSteps = activePattern.drum_steps[idx]
      .slice(0, activePattern.last_step)
      .some((s) => s.active);
    const isHitting =
      !muted &&
      (flashingTrack === track ||
        (telemetry.playing && Boolean(activePattern.drum_steps[idx][telemetry.current_step]?.active)));

    return [
      "t8-rubber-btn",
      muted ? "is-muted" : "",
      !muted && hasSteps && !isSel ? "is-armed" : "",
      !muted && isSel ? "is-lit-orange" : "",
      isHitting ? "is-hitting" : "",
    ]
      .filter(Boolean)
      .join(" ");
  };

  const bassButtonClass = () => {
    const muted = activePattern.bass.muted;
    const hasSteps = activePattern.bass_steps
      .slice(0, activePattern.bass_last_step)
      .some((s) => s.active);
    const isHitting =
      !muted &&
      (pressedMidi !== null ||
        flashingTrack === "BASS" ||
        (telemetry.playing && Boolean(activePattern.bass_steps[telemetry.bass_step]?.active)));

    return [
      "t8-rubber-btn",
      muted ? "is-muted" : "",
      !muted && hasSteps && !isBass ? "is-armed" : "",
      !muted && isBass ? "is-lit-orange" : "",
      isHitting ? "is-hitting" : "",
    ]
      .filter(Boolean)
      .join(" ");
  };

  const triggerKybdNote = (semitone: number) => {
    const midi = Math.max(12, Math.min(96, baseMidi + semitone));
    setPressedMidi(midi);
    setDisplayOverride(midiToNoteName(midi));
    sendCommand({ type: "trigger_bass_note", note: midi, accent: accentMode, slide: kybdSlide });
    if (recMode) {
      const targetStep = telemetry.playing ? telemetry.bass_step : selectedStep;
      const cur = activePattern.bass_steps[targetStep];
      sendCommand({
        type: "set_bass_step",
        step: targetStep,
        value: {
          ...cur,
          active: true,
          note: midi,
          accent: accentMode,
          slide: kybdSlide,
          gate: kybdSlide ? 0.95 : 0.55,
        },
      });
      if (!telemetry.playing) {
        setSelectedStep((s) => (s + 1) % activePattern.bass_last_step);
      }
    }
  };

  const releaseKybdNote = () => {
    setPressedMidi(null);
    setDisplayOverride(null);
    sendCommand({ type: "release_bass_note" });
  };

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
          setKybdOctave((o) => Math.max(0, o - 1));
          return;
        }
        if (k === "x") {
          setKybdOctave((o) => Math.min(7, o + 1));
          return;
        }
        if (k in PC_KEY_TO_SEMITONE) {
          triggerKybdNote(PC_KEY_TO_SEMITONE[k]);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (deckMode === "KYBD" && e.key.toLowerCase() in PC_KEY_TO_SEMITONE) {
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

  const handleSelectDrum = (track: DrumTrack) => {
    if (shiftHeld) {
      const cur = activePattern.kit.voices[trackIndex(track)];
      updateDrumVoice(track, { muted: !cur.muted });
      flashDisplay(!cur.muted ? "MUTE" : track);
      setStatusMessage(`${track} ${!cur.muted ? "muted" : "unmuted"}`);
      return;
    }
    setSelectedTrack(track);
    if (track === "HC" || track === "TOM") setCol4Track(track);
    if (track === "CH" || track === "OH") setCol5Track(track);
    if (deckMode === "KYBD") setDeckMode("STEP");
    triggerTrackFlash(track);
    sendCommand({ type: "trigger_drum", track, velocity: 0.94, accent: accentMode });

    if (recMode && telemetry.playing) {
      const s = telemetry.current_step;
      const prev = activePattern.drum_steps[trackIndex(track)][s];
      sendCommand({
        type: "set_drum_step",
        track,
        step: s,
        value: { ...prev, active: true, accent: accentMode },
      });
    }
  };

  const handleRandomRhythm = () => {
    const next = structuredClone(activePattern);
    const len = next.last_step;
    for (let s = 0; s < len; s++) {
      next.drum_steps[0][s].active = s % 4 === 0 || (s === 14 && Math.random() > 0.55);
      next.drum_steps[0][s].accent = s === 0 || s === 8;
      next.drum_steps[1][s].active = s % 8 === 4 || (s % 4 === 3 && Math.random() > 0.78);
      next.drum_steps[2][s].active = Math.random() > 0.88;
      next.drum_steps[3][s].active = s % 8 === 4 && Math.random() > 0.35;
      next.drum_steps[4][s].active = s % 2 === 0 ? Math.random() > 0.15 : Math.random() > 0.72;
      next.drum_steps[5][s].active = s % 4 === 2 && Math.random() > 0.45;
    }
    replacePattern(bank.active_pattern, next);
    flashDisplay("R.RHY");
    setStatusMessage("Generated random TR rhythm pattern");
  };

  const handleRandomBass = () => {
    const next = structuredClone(activePattern);
    const len = next.bass_last_step;
    for (let s = 0; s < len; s++) {
      const active = Math.random() > 0.32;
      const note = ACID_SCALE[Math.floor(Math.random() * ACID_SCALE.length)];
      const accent = active && Math.random() > 0.62;
      const slide = active && Math.random() > 0.7;
      next.bass_steps[s] = {
        active,
        note,
        accent,
        slide,
        probability: 100,
        gate: slide ? 0.95 : 0.55,
        tie: false,
      };
    }
    replacePattern(bank.active_pattern, next);
    flashDisplay("R.BAS");
    setStatusMessage("Generated random TB-303 acid bassline");
  };

  const handleClearAll = () => {
    const empty = createEmptyPattern(`Pattern ${(bank.active_pattern + 1).toString().padStart(2, "0")}`);
    empty.bpm = activePattern.bpm;
    empty.kit = structuredClone(activePattern.kit);
    empty.bass = structuredClone(activePattern.bass);
    empty.fx = structuredClone(activePattern.fx);
    replacePattern(bank.active_pattern, empty);
    flashDisplay("CL.AL");
    setStatusMessage(`Cleared all tracks in ${patternCode(bank.active_pattern)}`);
  };

  const handleClearInst = () => {
    const next = structuredClone(activePattern);
    if (isBass) {
      next.bass_steps = next.bass_steps.map((s) => ({ ...s, active: false, accent: false, slide: false }));
    } else {
      const idx = trackIndex(selectedTrack);
      next.drum_steps[idx] = next.drum_steps[idx].map((s) => ({ ...s, active: false, accent: false }));
    }
    replacePattern(bank.active_pattern, next);
    flashDisplay("CL.IN");
    setStatusMessage(`Cleared ${selectedTrack} steps`);
  };

  const closeTutorialForBankChange = () => {
    if (tutorial.phase !== "idle") {
      tutorial.dismissQuietly();
    }
  };

  const handleRestoreBank = (nextBank: typeof bank) => {
    applyBank(nextBank, "Backup importado y sincronizado con el motor");
  };

  const handleFactoryResetFromDrawer = () => {
    void resetFactory();
  };

  const handleLoadPreset = (preset: T8Preset) => {
    const next = clonePresetPattern(preset);
    replacePattern(bank.active_pattern, next);
    if (next.last_step <= 16) {
      setPage(0);
      setSelectedStep((s) => s % 16);
    }
    flashDisplay(next.bpm.toFixed(1));
    setStatusMessage(
      `Loaded ${preset.name} · ${preset.bpm} BPM into ${patternCode(bank.active_pattern)}`
    );
  };

  const handleStepKeyDown = (localIdx: number) => {
    // Authentic T-8 SHIFT + bottom silkscreen functions
    if (shiftHeld) {
      switch (localIdx) {
        case 0: // EXIT
          setDeckMode("STEP");
          setStepLoop(0);
          setShiftHeld(false);
          setMenuOpen(false);
          return;
        case 1: // ENTER
          setShiftHeld(false);
          return;
        case 2: { // SHUFFLE
          const nextShuf = activePattern.shuffle >= 0.24 ? 0 : activePattern.shuffle + 0.08;
          sendCommand({ type: "set_shuffle", shuffle: nextShuf });
          flashDisplay(`SH.${Math.round(nextShuf * 100)}`);
          return;
        }
        case 3: { // LAST STEP (independent for Bass when Bass selected!)
          const curLen = isBass ? activePattern.bass_last_step : activePattern.last_step;
          const nextLen = curLen === 16 ? 32 : curLen === 32 ? 12 : curLen === 12 ? 8 : 16;
          sendCommand(
            isBass
              ? { type: "set_bass_last_step", last_step: nextLen }
              : { type: "set_last_step", last_step: nextLen }
          );
          flashDisplay(`L.${nextLen}`);
          return;
        }
        case 4: // STEP 1-16
          setPage(0);
          setSelectedStep(selectedStep % 16);
          flashDisplay("1-16");
          return;
        case 5: // STEP 17-32
          setPage(1);
          setSelectedStep(16 + (selectedStep % 16));
          if (isBass) {
            if (activePattern.bass_last_step <= 16) {
              sendCommand({ type: "set_bass_last_step", last_step: 32 });
            }
          } else if (activePattern.last_step <= 16) {
            sendCommand({ type: "set_last_step", last_step: 32 });
          }
          flashDisplay("17-32");
          return;
        case 6: // FILL TRG (fires real Fill-In pattern until end of bar!)
          sendCommand({ type: "trigger_fill" });
          flashDisplay("FILL");
          setShiftHeld(false);
          return;
        case 7: // FILL PTN (opens Fill & Chain drawer)
          setDrawerTab("SONG");
          setMenuOpen(true);
          setShiftHeld(false);
          flashDisplay("F.PTN");
          return;
        case 8: // RANDOM RHYTHM
          handleRandomRhythm();
          return;
        case 9: // RANDOM BASS
          handleRandomBass();
          return;
        case 10: // PTN CLEAR ALL
          handleClearAll();
          return;
        case 11: // PTN CLEAR INST
          handleClearInst();
          return;
        case 12: // DELAY toggle
          updateFx({ delay_level: activePattern.fx.delay_level > 0.05 ? 0 : 0.34 });
          flashDisplay(activePattern.fx.delay_level > 0.05 ? "D.OF" : "D.ON");
          return;
        case 13: // REVERB toggle
          updateFx({ reverb_level: activePattern.fx.reverb_level > 0.05 ? 0 : 0.3 });
          flashDisplay(activePattern.fx.reverb_level > 0.05 ? "R.OF" : "R.ON");
          return;
        case 14: // MENU toggle
          setMenuOpen((o) => !o);
          setShiftHeld(false);
          return;
        case 15: // WRITE (Save Bank)
          saveBankToDisk();
          flashDisplay("WRIT");
          setShiftHeld(false);
          return;
      }
    }

    // STEP LOOP mode: press & hold ANY step key to stutter-loop drums on that step while Bass continues!
    if (deckMode === "STEPLOOP") {
      const stepIdx = page * 16 + localIdx;
      setHeldLoopStep(stepIdx);
      setStepLoop(2, stepIdx);
      flashDisplay(`LP.${stepIdx + 1}`);
      return;
    }

    // PATTERN mode: 16 keys pick pattern 01..16 inside active Bank A–D
    if (deckMode === "PATTERN") {
      const idx = patternBankIdx * 16 + localIdx;
      sendCommand({ type: "select_pattern", index: idx });
      flashDisplay(patternCode(idx));
      setStatusMessage(`Pattern ${patternCode(idx)} · ${bank.patterns[idx]?.name ?? ""}`);
      return;
    }

    // KYBD mode: exact T-8 chromatic acid keys + OCT- / OCT+ / SLIDE
    if (deckMode === "KYBD") {
      const def = KEY_DEFS[localIdx];
      if (def.semitone !== null) {
        triggerKybdNote(def.semitone);
      } else if (localIdx === 13) {
        setKybdOctave((o) => {
          const n = Math.max(0, o - 1);
          flashDisplay(`OC.${n}`);
          return n;
        });
      } else if (localIdx === 14) {
        setKybdOctave((o) => {
          const n = Math.min(7, o + 1);
          flashDisplay(`OC.${n}`);
          return n;
        });
      } else if (localIdx === 15) {
        setKybdSlide((s) => {
          flashDisplay(!s ? "SL.ON" : "SL.OF");
          return !s;
        });
      }
      return;
    }

    // STEP mode: TR-REC step programming
    const stepIdx = page * 16 + localIdx;
    setSelectedStep(stepIdx);

    if (accentMode) {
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

  const handleStepKeyRelease = (localIdx: number) => {
    if (deckMode === "KYBD" && KEY_DEFS[localIdx].semitone !== null) {
      releaseKybdNote();
    }
    if (deckMode === "STEPLOOP" && heldLoopStep !== null) {
      setHeldLoopStep(null);
      setStepLoop(0);
    }
  };

  const displayText =
    displayOverride ??
    (telemetry.fill_active
      ? "FILL"
      : deckMode === "STEPLOOP"
      ? "LOOP"
      : deckMode === "PATTERN"
      ? patternCode(bank.active_pattern)
      : activePattern.bpm.toFixed(1));

  return (
    <div
      className={`t8-desk ${compactLandscape ? "is-compact-landscape" : ""} ${portraitLock ? "is-portrait-lock" : ""}`}
      data-engine-bpm={telemetry.bpm.toFixed(1)}
      data-engine-pattern={String(telemetry.active_pattern)}
      data-engine-playing={telemetry.playing ? "1" : "0"}
      data-pattern-name={activePattern.name}
      data-pattern-bpm={activePattern.bpm.toFixed(1)}
      data-bd-step0={activePattern.drum_steps[0][0]?.active ? "1" : "0"}
    >
      <div className="t8-studio-vignette" aria-hidden="true" />
      <div className="t8-studio-grain" aria-hidden="true" />
      {portraitLock && (
        <div className="t8-rotate-overlay" role="dialog" aria-label="Rotate to landscape">
          <div className="t8-rotate-card">
            <div className="t8-rotate-phone" aria-hidden="true">
              <span />
            </div>
            <h1>Rotate to landscape</h1>
            <p>Syntec T-8 is a hardware panel. Turn your phone sideways to play the full mixer, knobs, and 16 step keys.</p>
          </div>
        </div>
      )}
      {/* SUBTLE DESK UTILITY BAR */}
      <div className={`t8-top-status ${tutorial.hudVisible || tutorial.phase === "exit" ? "is-tutorial-hud" : ""}`}>
        <div className="t8-top-status-left">
          {tutorial.hudVisible ? (
            <TutorialHud
              tutorial={tutorial}
              compact={compactLandscape}
              onExplorePresets={() => {
                tutorial.keepWork();
                setDrawerTab("PRESETS");
                setMenuOpen(true);
              }}
              onUpgradeDifficulty={tutorial.upgradeDifficulty}
            />
          ) : (
            <>
              <span>{statusMessage}</span>
              <span style={{ opacity: 0.58 }}>
                · {patternCode(bank.active_pattern)} ({activePattern.name}) · RHY {activePattern.last_step}S / BAS{" "}
                {activePattern.bass_last_step}S
                {isTauri ? ` · ${Math.round(sampleRate)} Hz` : ""}
              </span>
            </>
          )}
        </div>
        <div className="t8-top-status-right">
          <button
            className={`t8-desk-pill t8-tutorial-entry ${tutorial.phase !== "idle" ? "is-active" : ""}`}
            onClick={() => {
              if (tutorial.phase === "running" || tutorial.phase === "confirm" || tutorial.phase === "complete") {
                tutorial.requestExit();
                return;
              }
              tutorial.openSelector();
            }}
            title="Abrir el tutorial interactivo"
          >
            TUTORIAL
          </button>
          <button
            className={`t8-desk-pill t8-view-toggle ${view3D ? "is-active" : ""}`}
            onClick={() => setView3D((v) => !v)}
            title="Alternar entre perspectiva 3D diagonal y vista superior plana"
          >
            {view3D ? "3D VIEW" : "TOP VIEW"}
          </button>
          <button
            className={`t8-desk-pill ${menuOpen ? "is-active" : ""}`}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <SlidersHorizontal size={11} /> MIXER / MENU
          </button>
          <span className="t8-export-cluster">
            <select
              className="t8-desk-select"
              value={exportBars}
              onChange={(e) => setExportBars(Number(e.target.value))}
              title="Compases a exportar a WAV"
            >
              {[1, 2, 4, 8].map((b) => (
                <option key={b} value={b}>
                  {b}B
                </option>
              ))}
            </select>
            <button className="t8-desk-pill" onClick={() => exportWav(exportBars)}>
              <Download size={11} /> WAV
            </button>
            <button className="t8-desk-pill" onClick={saveBankToDisk} title="Guardar banco de 64 patrones">
              <Save size={11} /> WRITE
            </button>
            <button className="t8-desk-pill" onClick={resetFactory} title="Restaurar presets de fábrica">
              <RotateCcw size={11} />
            </button>
          </span>
        </div>
      </div>

      {/* ================================================================
          3D STUDIO STAGE — PHOTOREALISTIC ROLAND AIRA COMPACT T-8
          ================================================================ */}
      <div className="t8-stage-slot">
      <div className={`t8-stage ${view3D ? "is-3d" : "is-flat"}`}>
        <div className="t8-rig">
          <div className="t8-desk-shadow" aria-hidden="true" />
          <main className="t8-hardware" {...(tutorial.active ? { "data-tutorial-focus": "true" } : {})}>
            <span className="t8-chassis-grain" aria-hidden="true" />
            {/* TOP HEADER BEZEL */}
            <header className="t8-bezel-header">
              <div className="t8-brand-mark">
                <div className="t8-roland-row">
                  <span className="t8-roland-glyph">S</span>
                  <span className="t8-roland-word">Syntec</span>
                </div>
                <span className="t8-model-name">T-8</span>
              </div>

              <div className="t8-charge-indicator" title="Motor DSP activo">
                <span className="t8-charge-led" />
                <span className="t8-charge-label">CHARGE</span>
              </div>

              <div className="t8-jacks-bank" aria-hidden="true">
                <div className="t8-jack-pair">
                  <div className="t8-jack-sockets">
                    <div className="t8-trs-jack"><div className="t8-trs-hole" /></div>
                    <div className="t8-trs-jack"><div className="t8-trs-hole" /></div>
                  </div>
                  <span className="t8-jack-caption">IN — SYNC — OUT</span>
                </div>

                <div className="t8-jack-pair">
                  <div className="t8-jack-sockets">
                    <div
                      className="t8-trs-jack"
                      style={{ cursor: "pointer", pointerEvents: "auto" }}
                      onClick={() => {
                        setDrawerTab("SONG");
                        setMenuOpen(true);
                      }}
                      title="Abrir MIX IN para cargar audio externo"
                    >
                      <div className="t8-trs-hole" />
                    </div>
                    <div className="t8-trs-jack"><div className="t8-trs-hole" /></div>
                  </div>
                  <span className="t8-jack-caption">
                    IN — MIX — OUT <span className="t8-headphone-icon">🎧</span>
                  </span>
                </div>
              </div>

              <div className="t8-volume-slot">
                <Knob
                  label="VOLUME"
                  variant="mini"
                  value={activePattern.fx.master_volume}
                  defaultValue={0.85}
                  onChange={(v) => updateFx({ master_volume: v })}
                  onPreview={setDisplayOverride}
                />
              </div>
            </header>

            {/* RECESSED JET-BLACK INNER FACEPLATE */}
            <div className="t8-faceplate">
              <span className="t8-face-grain" aria-hidden="true" />
              <div className="t8-columns-grid">
                {/* COL 1: DISPLAY + TEMPO + TRANSPORT */}
                <div className="t8-col t8-col-transport">
                  <Display7Seg value={displayText} />

                  <Knob
                    label="TEMPO / VALUE"
                    variant="encoder"
                    min={shiftHeld ? -0.5 : deckMode === "PATTERN" ? 0 : 40}
                    max={shiftHeld ? 0.5 : deckMode === "PATTERN" ? 100 : 300}
                    defaultValue={shiftHeld ? 0 : deckMode === "PATTERN" ? 100 : 124}
                    value={
                      shiftHeld
                        ? activePattern.shuffle
                        : deckMode === "PATTERN"
                        ? activePattern.fx.master_probability
                        : activePattern.bpm
                    }
                    formatValue={(v) =>
                      shiftHeld
                        ? `S.${Math.round(v * 100)}`
                        : deckMode === "PATTERN"
                        ? `P.${Math.round(v)}`
                        : v.toFixed(1)
                    }
                    onChange={(v) =>
                      shiftHeld
                        ? sendCommand({ type: "set_shuffle", shuffle: v })
                        : deckMode === "PATTERN"
                        ? sendCommand({ type: "set_master_probability", probability: Math.round(v) })
                        : sendCommand({ type: "set_bpm", bpm: quantizeBpm(v) })
                    }
                    onPreview={setDisplayOverride}
                  />

                  <div className="t8-transport-2x2">
                    <div className="t8-btn-cell">
                      <button
                        className={`t8-rubber-btn ${shiftHeld ? "is-lit-orange" : ""}`}
                        onClick={() => setShiftHeld((s) => !s)}
                        title="SHIFT: funciones secundarias, FILL, RANDOM, CLEAR, MUTE"
                      >
                        <span className="t8-btn-led" />
                        SHIFT
                      </button>
                    </div>

                    <div className="t8-btn-cell">
                      <button
                        className={`t8-rubber-btn ${
                          deckMode === "PATTERN" || deckMode === "STEPLOOP" || stepLoopLen > 0
                            ? "is-lit-orange"
                            : ""
                        }`}
                        onClick={() => {
                          if (shiftHeld) {
                            const entering = deckMode !== "STEPLOOP";
                            setDeckMode(entering ? "STEPLOOP" : "STEP");
                            setStepLoop(0);
                            setShiftHeld(false);
                            flashDisplay(entering ? "LOOP" : "STEP");
                            setStatusMessage(
                              entering
                                ? "STEP LOOP activo: mantén cualquier tecla 1–16 para loopear batería (el bajo sigue)"
                                : "Modo TR-REC"
                            );
                          } else {
                            setDeckMode((m) => (m === "PATTERN" ? "STEP" : "PATTERN"));
                          }
                        }}
                        title="PATTERN (con SHIFT activa STEP LOOP táctil)"
                      >
                        <span className="t8-btn-led" />
                        PATTERN
                      </button>
                      <span className="t8-sub-caption">STEP LOOP</span>
                    </div>

                    <div className="t8-btn-cell">
                      <button
                        className={`t8-rubber-btn ${telemetry.playing ? "is-lit-green" : ""}`}
                        onClick={togglePlay}
                        title="Play / Stop (Espacio)"
                        {...tutAttr(tutPlay, tutorial.isArrowTarget({ play: true }))}
                      >
                        <span className="t8-btn-led" />
                        <span className={`t8-play-tri ${telemetry.playing ? "is-playing" : ""}`} />
                      </button>
                    </div>

                    <div className="t8-btn-cell">
                      <button
                        className={`t8-rubber-btn ${recMode ? "is-lit-red" : ""}`}
                        onClick={() => {
                          setRecMode((r) => !r);
                          flashDisplay(!recMode ? "REC" : "STOP");
                          setStatusMessage(
                            !recMode
                              ? "REC activo: toca pads/KYBD o mueve perillas durante PLAY para grabar Motion"
                              : "REC desactivado"
                          );
                        }}
                        title="Grabación en vivo de golpes, notas 303 y Motion de perillas"
                      >
                        <span className="t8-btn-led" />
                        <span className={`t8-rec-dot ${recMode ? "is-rec" : ""}`} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* COL 2: BASS DRUM (RED HALO) */}
                <div className="t8-col">
                  <Knob
                    label="LEVEL"
                    variant="halo"
                    collar="red"
                    value={bdParams.level}
                    defaultValue={0.9}
                    onChange={(v) => updateDrumVoice("BD", { level: v })}
                    onPreview={setDisplayOverride}
                  />
                  <Knob
                    label="TUNE"
                    variant="mini"
                    value={bdParams.tune}
                    defaultValue={0.42}
                    onChange={(v) => updateDrumVoice("BD", { tune: v })}
                    onPreview={setDisplayOverride}
                    tutorialActive={tutKnob("bd_tune")}
                    tutorialArrow={tutorial.isArrowTarget({ knob: "bd_tune" })}
                  />
                  <Knob
                    label="DECAY"
                    variant="decay-dial"
                    value={bdParams.decay}
                    defaultValue={0.55}
                    onChange={(v) => updateDrumVoice("BD", { decay: v })}
                    onPreview={setDisplayOverride}
                    tutorialActive={tutKnob("bd_decay")}
                    tutorialArrow={tutorial.isArrowTarget({ knob: "bd_decay" })}
                  />
                  <button className={drumButtonClass("BD")} onClick={() => handleSelectDrum("BD")} {...tutAttr(tutTrack("BD"), tutorial.isArrowTarget({ track: "BD" }))}>
                    <span className="t8-btn-led" />
                    BASS<br />DRUM
                  </button>
                </div>

                {/* COL 3: SNARE DRUM (ORANGE HALO) */}
                <div className="t8-col">
                  <Knob
                    label="LEVEL"
                    variant="halo"
                    collar="orange"
                    value={sdParams.level}
                    defaultValue={0.8}
                    onChange={(v) => updateDrumVoice("SD", { level: v })}
                    onPreview={setDisplayOverride}
                  />
                  <Knob
                    label="TUNE"
                    variant="mini"
                    value={sdParams.tune}
                    defaultValue={0.5}
                    onChange={(v) => updateDrumVoice("SD", { tune: v })}
                    onPreview={setDisplayOverride}
                    tutorialActive={tutKnob("sd_tune")}
                    tutorialArrow={tutorial.isArrowTarget({ knob: "sd_tune" })}
                  />
                  <Knob
                    label="DECAY"
                    variant="decay-dial"
                    value={sdParams.decay}
                    defaultValue={0.45}
                    onChange={(v) => updateDrumVoice("SD", { decay: v })}
                    onPreview={setDisplayOverride}
                    tutorialActive={tutKnob("sd_decay")}
                    tutorialArrow={tutorial.isArrowTarget({ knob: "sd_decay" })}
                  />
                  <button className={drumButtonClass("SD")} onClick={() => handleSelectDrum("SD")} {...tutAttr(tutTrack("SD"), tutorial.isArrowTarget({ track: "SD" }))}>
                    <span className="t8-btn-led" />
                    SNARE<br />DRUM
                  </button>
                </div>

                {/* COL 4: HAND CLAP / TOM (YELLOW HALO) */}
                <div className="t8-col">
                  <Knob
                    label="LEVEL"
                    variant="halo"
                    collar="yellow"
                    value={col4Params.level}
                    defaultValue={0.74}
                    onChange={(v) => {
                      if (shiftHeld) {
                        updateDrumVoice("HC", { level: v });
                        updateDrumVoice("TOM", { level: v });
                      } else {
                        updateDrumVoice(col4Track, { level: v });
                      }
                    }}
                    onPreview={setDisplayOverride}
                    title={`LEVEL (${shiftHeld ? "HC + TOM" : col4Track})`}
                  />
                  <Knob
                    label="TUNE"
                    variant="mini"
                    value={col4Params.tune}
                    defaultValue={0.48}
                    onChange={(v) => updateDrumVoice(col4Track, { tune: v })}
                    onPreview={setDisplayOverride}
                    title={`TUNE (${col4Track})`}
                    tutorialActive={tutKnob("tom_tune") || tutKnob("hc_tune")}
                    tutorialArrow={
                      tutorial.isArrowTarget({ knob: "tom_tune" }) ||
                      tutorial.isArrowTarget({ knob: "hc_tune" })
                    }
                  />
                  <button className={drumButtonClass("HC")} onClick={() => handleSelectDrum("HC")} {...tutAttr(tutTrack("HC"), tutorial.isArrowTarget({ track: "HC" }))}>
                    <span className="t8-btn-led" />
                    HAND<br />CLAP
                  </button>
                  <button className={drumButtonClass("TOM")} onClick={() => handleSelectDrum("TOM")} {...tutAttr(tutTrack("TOM"), tutorial.isArrowTarget({ track: "TOM" }))}>
                    <span className="t8-btn-led" />
                    TOM
                  </button>
                </div>

                {/* COL 5: CLOSED HIHAT / OPEN HIHAT (WHITE HALO) */}
                <div className="t8-col">
                  <Knob
                    label="LEVEL"
                    variant="halo"
                    collar="white"
                    value={col5Params.level}
                    defaultValue={0.64}
                    onChange={(v) => {
                      if (shiftHeld) {
                        updateDrumVoice("CH", { level: v });
                        updateDrumVoice("OH", { level: v });
                      } else {
                        updateDrumVoice(col5Track, { level: v });
                      }
                    }}
                    onPreview={setDisplayOverride}
                    title={`LEVEL (${shiftHeld ? "CH + OH" : col5Track})`}
                  />
                  <Knob
                    label="DECAY"
                    variant="mini"
                    value={col5Params.decay}
                    defaultValue={col5Track === "CH" ? 0.22 : 0.6}
                    onChange={(v) => updateDrumVoice(col5Track, { decay: v })}
                    onPreview={setDisplayOverride}
                    title={`DECAY (${col5Track})`}
                    tutorialActive={tutKnob("ch_decay") || tutKnob("oh_decay")}
                    tutorialArrow={
                      tutorial.isArrowTarget({ knob: "ch_decay" }) ||
                      tutorial.isArrowTarget({ knob: "oh_decay" })
                    }
                  />
                  <button className={drumButtonClass("CH")} onClick={() => handleSelectDrum("CH")} {...tutAttr(tutTrack("CH"), tutorial.isArrowTarget({ track: "CH" }))}>
                    <span className="t8-btn-led" />
                    CLOSED<br />HIHAT
                  </button>
                  <button className={drumButtonClass("OH")} onClick={() => handleSelectDrum("OH")} {...tutAttr(tutTrack("OH"), tutorial.isArrowTarget({ track: "OH" }))}>
                    <span className="t8-btn-led" />
                    OPEN<br />HIHAT
                  </button>
                </div>

                {/* COL 6-7: BASS TB-303 */}
                <div className="t8-col t8-col-bass">
                  <div className="t8-bass-inner-grid">
                    <Knob
                      label="LEVEL"
                      variant="halo"
                      collar="white"
                      value={activePattern.bass.level}
                      defaultValue={0.78}
                      onChange={(v) => updateBass({ level: v })}
                      onPreview={setDisplayOverride}
                    />
                    <Knob
                      label="CUTOFF"
                      variant="mini"
                      value={activePattern.bass.cutoff}
                      defaultValue={0.36}
                      onChange={(v) => updateBass({ cutoff: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("cutoff")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "cutoff" })}
                    />

                    <Knob
                      label="PITCH"
                      variant="mini"
                      min={-12}
                      max={12}
                      defaultValue={0}
                      value={activePattern.bass.pitch_offset}
                      formatValue={(v) => `${v >= 0 ? "+" : ""}${v.toFixed(0)}`}
                      onChange={(v) => updateBass({ pitch_offset: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("bass_pitch")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "bass_pitch" })}
                    />
                    <Knob
                      label="RESO"
                      variant="mini"
                      value={activePattern.bass.resonance}
                      defaultValue={0.62}
                      onChange={(v) => updateBass({ resonance: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("resonance")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "resonance" })}
                    />

                    <Knob
                      label="DECAY"
                      variant="mini"
                      value={activePattern.bass.decay}
                      defaultValue={0.45}
                      onChange={(v) => updateBass({ decay: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("decay")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "decay" })}
                    />
                    <Knob
                      label="ENV MOD"
                      variant="mini"
                      value={activePattern.bass.env_mod}
                      defaultValue={0.68}
                      onChange={(v) => updateBass({ env_mod: v })}
                      onPreview={setDisplayOverride}
                      tutorialActive={tutKnob("env_mod")}
                      tutorialArrow={tutorial.isArrowTarget({ knob: "env_mod" })}
                    />

                    <div className="t8-bass-bottom-pair">
                      <button
                        className={bassButtonClass()}
                        {...tutAttr(tutTrack("BASS"), tutorial.isArrowTarget({ track: "BASS" }))}
                        onClick={() => {
                          if (shiftHeld) {
                            updateBass({ muted: !activePattern.bass.muted });
                            flashDisplay(!activePattern.bass.muted ? "MUTE" : "BASS");
                          } else {
                            setSelectedTrack("BASS");
                            triggerTrackFlash("BASS");
                            if (deckMode === "PATTERN") setDeckMode("STEP");
                          }
                        }}
                      >
                        <span className="t8-btn-led" />
                        BASS
                      </button>
                      <button
                        className={`t8-rubber-btn is-outlined ${deckMode === "KYBD" ? "is-lit-orange" : ""}`}
                        onClick={() => {
                          setSelectedTrack("BASS");
                          setDeckMode((m) => (m === "KYBD" ? "STEP" : "KYBD"));
                        }}
                      >
                        <span className="t8-btn-led" />
                        KYBD
                      </button>
                    </div>
                  </div>
                </div>

                {/* COL 8: DELAY + REVERB + ACCENT */}
                <div className="t8-col">
                  <Knob
                    label={shiftHeld ? "DLY TM" : "DELAY"}
                    variant="mini"
                    min={shiftHeld ? 1 : 0}
                    max={shiftHeld ? 8 : 1}
                    defaultValue={shiftHeld ? 3 : 0.3}
                    value={shiftHeld ? activePattern.fx.delay_time_steps : activePattern.fx.delay_level}
                    formatValue={(v) =>
                      shiftHeld ? `${(Math.round(v * 2) / 2).toFixed(1)}` : `${Math.round(v * 100)}`
                    }
                    onChange={(v) =>
                      shiftHeld
                        ? updateFx({ delay_time_steps: Math.round(v * 2) / 2 })
                        : updateFx({ delay_level: v })
                    }
                    onPreview={setDisplayOverride}
                    tutorialActive={!shiftHeld && tutKnob("delay")}
                    tutorialArrow={!shiftHeld && tutorial.isArrowTarget({ knob: "delay" })}
                  />
                  <Knob
                    label={shiftHeld ? "REV DC" : "REVERB"}
                    variant="mini"
                    defaultValue={shiftHeld ? 0.52 : 0.26}
                    value={shiftHeld ? activePattern.fx.reverb_decay : activePattern.fx.reverb_level}
                    onChange={(v) =>
                      shiftHeld ? updateFx({ reverb_decay: v }) : updateFx({ reverb_level: v })
                    }
                    onPreview={setDisplayOverride}
                    tutorialActive={!shiftHeld && tutKnob("reverb")}
                    tutorialArrow={!shiftHeld && tutorial.isArrowTarget({ knob: "reverb" })}
                  />
                  <div style={{ flex: 1 }} />
                  <button
                    className={`t8-rubber-btn ${accentMode ? "is-lit-orange" : ""}`}
                    onClick={() => {
                      setAccentMode((a) => !a);
                      flashDisplay(!accentMode ? "ACC" : "STEP");
                    }}
                    title="ACCENT: al estar activo, pulsar pasos alterna acentos"
                  >
                    <span className="t8-btn-led" />
                    ACCENT
                  </button>
                </div>
              </div>

              {/* 3 PARALLEL HORIZONTAL STRIPES */}
              <div className="t8-stripes" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              {/* 16 ICONIC TRANSLUCENT BACKLIT SILICONE STEP KEYS */}
              <div className="t8-keys-row">
                {KEY_DEFS.map((kdef, localIdx) => {
                  const stepIdx = page * 16 + localIdx;
                  const patIdx = patternBankIdx * 16 + localIdx;

                  let litClass = "";
                  let isPlayhead = false;
                  let isOut = false;
                  let isFocused = false;
                  let badge = "";
                  let faceText = kdef.face;

                  if (deckMode === "PATTERN") {
                    faceText = `${(localIdx + 1).toString().padStart(2, "0")}`;
                    const p = bank.patterns[patIdx];
                    const hasData =
                      p &&
                      (p.drum_steps.some((r) => r.some((s) => s.active)) ||
                        p.bass_steps.some((s) => s.active));
                    if (bank.active_pattern === patIdx) litClass = "is-accent";
                    else if (hasData) litClass = "is-orange";
                  } else if (deckMode === "KYBD") {
                    const midi =
                      kdef.semitone !== null ? Math.max(12, Math.min(96, baseMidi + kdef.semitone)) : null;
                    const isPressed = midi !== null && pressedMidi === midi;
                    if (isPressed || (localIdx === 15 && kybdSlide)) {
                      litClass = "is-orange is-pressed";
                    }
                  } else if (deckMode === "STEPLOOP") {
                    isPlayhead = telemetry.playing && telemetry.current_step === stepIdx;
                    if (heldLoopStep === stepIdx || heldLoopStep === stepIdx - 1) {
                      litClass = "is-accent is-pressed";
                    }
                  } else {
                    const activePlayStep = isBass ? telemetry.bass_step : telemetry.current_step;
                    const trackLast = isBass ? activePattern.bass_last_step : activePattern.last_step;
                    isPlayhead = telemetry.playing && activePlayStep === stepIdx;
                    isOut = stepIdx >= trackLast;
                    isFocused = menuOpen && selectedStep === stepIdx;

                    if (isBass) {
                      const st = activePattern.bass_steps[stepIdx];
                      if (st.active) litClass = st.accent ? "is-accent" : "is-orange";
                      if (st.slide) badge = "S";
                      else if (st.accent) badge = "A";
                    } else {
                      const st = activePattern.drum_steps[trackIndex(selectedTrack)][stepIdx];
                      if (st.active) litClass = st.accent ? "is-accent" : "is-orange";
                      if (st.sub_step !== "off") badge = st.sub_step.slice(0, 1).toUpperCase();
                      else if (st.accent) badge = "A";
                    }
                  }

                  return (
                    <div key={localIdx} className="t8-key-slot">
                      <button
                        className={[
                          "t8-silicone-key",
                          litClass,
                          isPlayhead ? "is-playhead" : "",
                          isFocused ? "is-focused" : "",
                          isOut ? "is-out" : "",
                        ].join(" ")}
                        {...tutAttr(
                          page === 0 && tutStep(stepIdx),
                          page === 0 && tutorial.isArrowTarget({ step: stepIdx })
                        )}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          handleStepKeyDown(localIdx);
                        }}
                        onPointerUp={(e) => {
                          if (e.button !== 0) return;
                          handleStepKeyRelease(localIdx);
                        }}
                        onPointerLeave={() => {
                          if (
                            (deckMode === "KYBD" && pressedMidi !== null) ||
                            (deckMode === "STEPLOOP" && heldLoopStep !== null)
                          ) {
                            handleStepKeyRelease(localIdx);
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setSelectedStep(stepIdx);
                          setDrawerTab("STEP");
                          setMenuOpen(true);
                        }}
                        title={
                          deckMode === "STEPLOOP"
                            ? `Mantén pulsado para Step Loop en paso ${stepIdx + 1}`
                            : deckMode === "STEP"
                            ? `Paso ${stepIdx + 1} (clic izq: activar · clic der: editar)`
                            : deckMode === "KYBD"
                            ? `Nota ${kdef.face} (tecla ${kdef.pcKey.toUpperCase()})`
                            : `Patrón ${patternCode(patIdx)}`
                        }
                      >
                        {badge && <span className="t8-key-badge-dot">{badge}</span>}
                        <span className="t8-key-face-note">{faceText}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* EXACT SILKSCREEN LABELS & BRACKETS UNDER THE 16 KEYS */}
              <div className="t8-bracket-row">
                <span className="t8-bracket-single">EXIT</span>
                <span className="t8-bracket-single">ENTER</span>
                <span className="t8-bracket-single">SHUFFLE</span>
                <span className="t8-bracket-single">LAST</span>
                <div className="t8-bracket-span">STEP</div>
                <div className="t8-bracket-span">FILL</div>
                <div className="t8-bracket-span">RANDOM</div>
                <div className="t8-bracket-span">PTN CLEAR</div>
                <span className="t8-bracket-single">DELAY</span>
                <span className="t8-bracket-single">REVERB</span>
                <span className="t8-bracket-single">MENU</span>
                <span className="t8-bracket-single">WRITE</span>
              </div>

              <div className="t8-bracket-row" style={{ marginTop: -6 }}>
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span
                  className="t8-key-sublabel"
                  style={{ color: page === 0 ? "#ff7b1c" : undefined, cursor: "pointer" }}
                  onClick={() => {
                    setPage(0);
                    setSelectedStep(selectedStep % 16);
                  }}
                >
                  1-16
                </span>
                <span
                  className="t8-key-sublabel"
                  style={{ color: page === 1 ? "#ff7b1c" : undefined, cursor: "pointer" }}
                  onClick={() => {
                    setPage(1);
                    setSelectedStep(16 + (selectedStep % 16));
                    if (isBass) {
                      if (activePattern.bass_last_step <= 16) {
                        sendCommand({ type: "set_bass_last_step", last_step: 32 });
                      }
                    } else if (activePattern.last_step <= 16) {
                      sendCommand({ type: "set_last_step", last_step: 32 });
                    }
                  }}
                >
                  17-32
                </span>
                <span
                  className="t8-key-sublabel"
                  style={{ color: telemetry.fill_active ? "#ff7b1c" : undefined, cursor: "pointer" }}
                  onClick={() => {
                    sendCommand({ type: "trigger_fill" });
                    flashDisplay("FILL");
                  }}
                >
                  TRG
                </span>
                <span
                  className="t8-key-sublabel"
                  style={{ cursor: "pointer" }}
                  onClick={() => {
                    setDrawerTab("SONG");
                    setMenuOpen(true);
                  }}
                >
                  PTN
                </span>
                <span className="t8-key-sublabel" style={{ cursor: "pointer" }} onClick={handleRandomRhythm}>
                  RHYTHM
                </span>
                <span className="t8-key-sublabel" style={{ cursor: "pointer" }} onClick={handleRandomBass}>
                  BASS
                </span>
                <span className="t8-key-sublabel" style={{ cursor: "pointer" }} onClick={handleClearAll}>
                  ALL
                </span>
                <span className="t8-key-sublabel" style={{ cursor: "pointer" }} onClick={handleClearInst}>
                  INST
                </span>
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
                <span className="t8-key-sublabel" />
              </div>
            </div>
          </main>
          <div className="t8-orange-base" aria-hidden="true">
            <span className="t8-base-grain" />
          </div>
        </div>
      </div>
      </div>

      {/* TABBED STUDIO MENU DRAWER (MIXER / STEP & MOTION / SOUND SHAPERS / FILL, CHAIN & MIX IN) */}
      {menuOpen && (
        <StudioMenuDrawer
          tab={drawerTab}
          onChangeTab={setDrawerTab}
          bank={bank}
          pattern={activePattern}
          telemetry={telemetry}
          selectedTrack={selectedTrack}
          onSelectTrack={setSelectedTrack}
          page={page}
          selectedStep={selectedStep}
          onSelectStep={setSelectedStep}
          patternBankIdx={patternBankIdx}
          onSelectPatternBank={setPatternBankIdx}
          onEnterPatternMode={() => setDeckMode("PATTERN")}
          sendCommand={sendCommand}
          updateDrumVoice={updateDrumVoice}
          updateBass={updateBass}
          updateFx={updateFx}
          onLoadMixIn={loadMixInFile}
          onLoadPreset={handleLoadPreset}
          onOpenTutorial={() => {
            setMenuOpen(false);
            tutorial.openSelector();
          }}
          onRestoreBank={handleRestoreBank}
          onFactoryReset={handleFactoryResetFromDrawer}
          onBeforeBackupMutate={closeTutorialForBankChange}
          isShaperTarget={(shaper) => tutorial.isTarget({ shaper })}
          isShaperArrowTarget={(shaper) => tutorial.isArrowTarget({ shaper })}
          onClose={() => setMenuOpen(false)}
        />
      )}

      <TutorialArrow
        enabled={tutorial.active}
        token={`${tutorial.stepIndex}-${tutorial.focus?.instruction ?? ""}-${selectedTrack}-${telemetry.playing}-${view3D}-${menuOpen}-${drawerTab}`}
      />

      <TutorialSelector
        open={tutorial.phase === "select"}
        difficulty={tutorial.difficulty}
        onSelectDifficulty={tutorial.setDifficulty}
        onSelect={(id, diff) => tutorial.startLesson(id, diff)}
        onClose={tutorial.closeSelector}
      />
      {tutorial.phase === "exit" && (
        <TutorialExitDialog onRestore={tutorial.restoreSnapshot} onKeep={tutorial.keepWork} />
      )}
    </div>
  );
}
