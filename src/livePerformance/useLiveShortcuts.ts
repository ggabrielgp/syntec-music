import { useEffect, useRef } from "react";
import { PunchInFx } from "../types/t8";
import { LivePerformanceActions } from "./types";

export interface UseLiveShortcutsOptions {
  enabled: boolean;
  actions: LivePerformanceActions;
}

const SLOT_KEYS: Record<string, number> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
};

const PUNCH_KEYS: Record<string, Exclude<PunchInFx, "off">> = {
  KeyQ: "beat_repeat_eighth",
  KeyW: "beat_repeat_sixteenth",
  KeyE: "tape_stop",
  KeyR: "noise_riser",
};

const KEY_TO_CODE_FALLBACK: Record<string, string> = {
  "1": "Digit1",
  "2": "Digit2",
  "3": "Digit3",
  "4": "Digit4",
  q: "KeyQ",
  w: "KeyW",
  e: "KeyE",
  r: "KeyR",
  f: "KeyF",
  d: "KeyD",
  a: "KeyA",
  s: "KeyS",
};

const MAPPED_CODES = new Set<string>([
  ...Object.keys(SLOT_KEYS),
  ...Object.keys(PUNCH_KEYS),
  "KeyF",
  "KeyD",
  "KeyA",
  "KeyS",
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return true;
  return target.isContentEditable;
}

function resolveKeyCode(e: KeyboardEvent): string | null {
  if (e.code && MAPPED_CODES.has(e.code)) return e.code;
  const fallback = KEY_TO_CODE_FALLBACK[e.key.toLowerCase()];
  return fallback ?? null;
}

export function useLiveShortcuts({
  enabled,
  actions,
}: UseLiveShortcutsOptions): void {
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const activePunchCodeRef = useRef<string | null>(null);

  useEffect(() => {
    const releaseActivePunch = () => {
      if (activePunchCodeRef.current === null) return;
      activePunchCodeRef.current = null;
      actionsRef.current.setPunchInFx("off");
    };

    if (!enabled) {
      releaseActivePunch();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Space" || e.key === " " || e.code === "Escape" || e.key === "Escape") {
        return;
      }
      if (isEditableTarget(e.target)) return;

      const code = resolveKeyCode(e);
      if (!code) return;

      e.preventDefault();
      e.stopPropagation();

      if (e.repeat) return;

      const current = actionsRef.current;

      if (code in SLOT_KEYS) {
        current.smartTriggerSlot(SLOT_KEYS[code]);
        return;
      }

      if (code in PUNCH_KEYS) {
        activePunchCodeRef.current = code;
        current.setPunchInFx(PUNCH_KEYS[code]);
        return;
      }

      switch (code) {
        case "KeyF":
          current.toggleTransitionFreeze(1);
          break;
        case "KeyD":
          if (current.snapbackArmed) {
            current.cancelDropSnapback();
          } else {
            current.armDropSnapback(true);
          }
          break;
        case "KeyA":
          current.updateMasterDj({ kill_low: !current.masterDj.kill_low });
          break;
        case "KeyS":
          current.updateMasterDj({ filter: 0 });
          break;
        default:
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === " " || e.code === "Escape" || e.key === "Escape") {
        return;
      }
      if (isEditableTarget(e.target)) return;

      const code = resolveKeyCode(e);
      if (!code) return;

      e.preventDefault();
      e.stopPropagation();

      if (code in PUNCH_KEYS && activePunchCodeRef.current === code) {
        releaseActivePunch();
      }
    };

    const onBlur = () => {
      releaseActivePunch();
    };

    // Capture phase intercepts mapped keys before App.tsx's bubbling bass keyboard listener.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
      releaseActivePunch();
    };
  }, [enabled]);
}
