import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EngineCommand, Pattern, SelectedTrack } from "../types/t8";
import {
  cloneHowItWorksPattern,
  createHowItWorksSnapshot,
  getHowItWorksItem,
  HowItWorksDeckMode,
  HowItWorksDemo,
  HowItWorksDemoDeck,
  HowItWorksId,
  HowItWorksItem,
  HowItWorksSnapshot,
} from "./catalog";

export type HowItWorksVariant = "before" | "after" | null;

interface UseHowItWorksArgs {
  pattern: Pattern;
  patternIndex: number;
  bpm: number;
  playing: boolean;
  selectedTrack: SelectedTrack;
  col4Track: "HC" | "TOM";
  col5Track: "CH" | "OH";
  page: 0 | 1;
  deckMode: HowItWorksDeckMode;
  accentMode: boolean;
  shiftHeld: boolean;
  recMode: boolean;
  sendCommand: (cmd: EngineCommand) => void;
  replacePattern: (index: number, pattern: Pattern) => void;
  onApplyDeck: (deck: HowItWorksDemoDeck) => void;
  onBeforeEnter?: () => void;
}

export function useHowItWorks({
  pattern,
  patternIndex,
  bpm,
  playing,
  selectedTrack,
  col4Track,
  col5Track,
  page,
  deckMode,
  accentMode,
  shiftHeld,
  recMode,
  sendCommand,
  replacePattern,
  onApplyDeck,
  onBeforeEnter,
}: UseHowItWorksArgs) {
  const [active, setActive] = useState(false);
  const [selectedId, setSelectedId] = useState<HowItWorksId | null>(null);
  const [variant, setVariant] = useState<HowItWorksVariant>(null);

  const snapshotRef = useRef<HowItWorksSnapshot | null>(null);
  const demoCacheRef = useRef<{ id: HowItWorksId; demo: HowItWorksDemo } | null>(null);

  const liveStateRef = useRef({
    pattern,
    patternIndex,
    bpm,
    playing,
    selectedTrack,
    col4Track,
    col5Track,
    page,
    deckMode,
    accentMode,
    shiftHeld,
    recMode,
  });
  liveStateRef.current = {
    pattern,
    patternIndex,
    bpm,
    playing,
    selectedTrack,
    col4Track,
    col5Track,
    page,
    deckMode,
    accentMode,
    shiftHeld,
    recMode,
  };

  const selectedItem: HowItWorksItem | null = useMemo(
    () => (selectedId ? getHowItWorksItem(selectedId) ?? null : null),
    [selectedId]
  );

  const captureSnapshotIfNeeded = useCallback(() => {
    if (snapshotRef.current) return;
    const s = liveStateRef.current;
    snapshotRef.current = createHowItWorksSnapshot({
      patternIndex: s.patternIndex,
      pattern: s.pattern,
      bpm: s.bpm,
      playing: s.playing,
      selectedTrack: s.selectedTrack,
      col4Track: s.col4Track,
      col5Track: s.col5Track,
      page: s.page,
      deckMode: s.deckMode,
      accentMode: s.accentMode,
      shiftHeld: s.shiftHeld,
      recMode: s.recMode,
    });
  }, []);

  const enter = useCallback(() => {
    onBeforeEnter?.();
    captureSnapshotIfNeeded();
    setActive(true);
    setSelectedId(null);
    setVariant(null);
    demoCacheRef.current = null;
  }, [captureSnapshotIfNeeded, onBeforeEnter]);

  const exit = useCallback(() => {
    const snap = snapshotRef.current;
    snapshotRef.current = null;
    demoCacheRef.current = null;
    setActive(false);
    setSelectedId(null);
    setVariant(null);

    if (snap) {
      replacePattern(snap.patternIndex, cloneHowItWorksPattern(snap.pattern));
      sendCommand({ type: "set_bpm", bpm: snap.bpm });
      sendCommand({ type: "set_playing", playing: snap.playing });
      onApplyDeck({
        selectedTrack: snap.selectedTrack,
        col4Track: snap.col4Track,
        col5Track: snap.col5Track,
        page: snap.page,
        deckMode: snap.deckMode,
        accentMode: snap.accentMode,
        shiftHeld: snap.shiftHeld,
        recMode: snap.recMode,
      });
    }
  }, [onApplyDeck, replacePattern, sendCommand]);

  const dismissQuietly = useCallback(() => {
    snapshotRef.current = null;
    demoCacheRef.current = null;
    setActive(false);
    setSelectedId(null);
    setVariant(null);
  }, []);

  const toggle = useCallback(() => {
    if (active) {
      exit();
    } else {
      enter();
    }
  }, [active, enter, exit]);

  const stopDemo = useCallback(() => {
    setVariant(null);
    sendCommand({ type: "set_playing", playing: false });
  }, [sendCommand]);

  const inspect = useCallback(
    (id: HowItWorksId) => {
      if (!active) return;
      captureSnapshotIfNeeded();
      if (selectedId !== id) {
        demoCacheRef.current = null;
        setVariant(null);
        sendCommand({ type: "set_playing", playing: false });
      }
      setSelectedId(id);
    },
    [active, captureSnapshotIfNeeded, selectedId, sendCommand]
  );

  const playVariant = useCallback(
    (nextVariant: "before" | "after") => {
      if (!active || !selectedId) return;
      const item = getHowItWorksItem(selectedId);
      if (!item) return;

      captureSnapshotIfNeeded();
      let cached = demoCacheRef.current;
      if (!cached || cached.id !== selectedId) {
        cached = { id: selectedId, demo: item.buildDemo() };
        demoCacheRef.current = cached;
      }

      const targetPattern =
        nextVariant === "before"
          ? cloneHowItWorksPattern(cached.demo.before)
          : cloneHowItWorksPattern(cached.demo.after);
      const targetDeck =
        nextVariant === "before" ? cached.demo.beforeDeck : cached.demo.afterDeck;

      const targetIndex = snapshotRef.current?.patternIndex ?? liveStateRef.current.patternIndex;
      replacePattern(targetIndex, targetPattern);
      sendCommand({ type: "set_bpm", bpm: targetPattern.bpm });
      if (targetDeck) {
        onApplyDeck(targetDeck);
      }
      sendCommand({ type: "set_playing", playing: true });
      setVariant(nextVariant);
    },
    [active, captureSnapshotIfNeeded, onApplyDeck, replacePattern, selectedId, sendCommand]
  );

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        exit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, exit]);

  return useMemo(
    () => ({
      active,
      selectedId,
      selectedItem,
      variant,
      enter,
      exit,
      toggle,
      inspect,
      playVariant,
      stopDemo,
      dismissQuietly,
    }),
    [
      active,
      dismissQuietly,
      enter,
      exit,
      inspect,
      playVariant,
      selectedId,
      selectedItem,
      stopDemo,
      toggle,
      variant,
    ]
  );
}

export type HowItWorksController = ReturnType<typeof useHowItWorks>;
