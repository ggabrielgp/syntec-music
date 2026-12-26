import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type VernierPosition = "top" | "bottom" | "left" | "right";
export type KnobSensitivity = "normal" | "fine";
export type LiveHelperAssistMode = "hybrid" | "manual";
export type LiveHelperPhraseBars = 4 | 8 | 16;

export interface AppSettings {
  vernierEnabled: boolean;
  vernierPosition: VernierPosition;
  knobSensitivity: KnobSensitivity;
  swipeToPaint: boolean;
  defaultView3D: boolean;
  liveHelperAssistMode: LiveHelperAssistMode;
  liveHelperHighlight: boolean;
  liveHelperPhraseBars: LiveHelperPhraseBars;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  vernierEnabled: true,
  vernierPosition: "top",
  knobSensitivity: "normal",
  swipeToPaint: true,
  defaultView3D: true,
  liveHelperAssistMode: "hybrid",
  liveHelperHighlight: true,
  liveHelperPhraseBars: 8,
};

const STORAGE_KEY = "syntec_t8_settings_v1";

function isVernierPosition(v: unknown): v is VernierPosition {
  return v === "top" || v === "bottom" || v === "left" || v === "right";
}

function isPhraseBars(v: unknown): v is LiveHelperPhraseBars {
  return v === 4 || v === 8 || v === 16;
}

export function normalizeAppSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_APP_SETTINGS };
  const obj = raw as Record<string, unknown>;
  return {
    vernierEnabled:
      typeof obj.vernierEnabled === "boolean"
        ? obj.vernierEnabled
        : DEFAULT_APP_SETTINGS.vernierEnabled,
    vernierPosition: isVernierPosition(obj.vernierPosition)
      ? obj.vernierPosition
      : DEFAULT_APP_SETTINGS.vernierPosition,
    knobSensitivity:
      obj.knobSensitivity === "fine" || obj.knobSensitivity === "normal"
        ? obj.knobSensitivity
        : DEFAULT_APP_SETTINGS.knobSensitivity,
    swipeToPaint:
      typeof obj.swipeToPaint === "boolean"
        ? obj.swipeToPaint
        : DEFAULT_APP_SETTINGS.swipeToPaint,
    defaultView3D:
      typeof obj.defaultView3D === "boolean"
        ? obj.defaultView3D
        : DEFAULT_APP_SETTINGS.defaultView3D,
    liveHelperAssistMode:
      obj.liveHelperAssistMode === "manual" || obj.liveHelperAssistMode === "hybrid"
        ? obj.liveHelperAssistMode
        : DEFAULT_APP_SETTINGS.liveHelperAssistMode,
    liveHelperHighlight:
      typeof obj.liveHelperHighlight === "boolean"
        ? obj.liveHelperHighlight
        : DEFAULT_APP_SETTINGS.liveHelperHighlight,
    liveHelperPhraseBars: isPhraseBars(obj.liveHelperPhraseBars)
      ? obj.liveHelperPhraseBars
      : DEFAULT_APP_SETTINGS.liveHelperPhraseBars,
  };
}

export function loadAppSettings(): AppSettings {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ...DEFAULT_APP_SETTINGS };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    return normalizeAppSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota or storage restriction errors.
  }
}

interface AppSettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
}

const AppSettingsContext = createContext<AppSettingsContextValue>({
  settings: DEFAULT_APP_SETTINGS,
  updateSettings: () => {},
  resetSettings: () => {},
});

export const AppSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = normalizeAppSettings({ ...prev, ...patch });
      saveAppSettings(next);
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    const next = { ...DEFAULT_APP_SETTINGS };
    saveAppSettings(next);
    setSettings(next);
  }, []);

  useEffect(() => {
    saveAppSettings(settings);
  }, [settings]);

  const value = useMemo(
    () => ({ settings, updateSettings, resetSettings }),
    [resetSettings, settings, updateSettings]
  );

  return React.createElement(AppSettingsContext.Provider, { value }, children);
};

export function useAppSettings(): AppSettingsContextValue {
  return useContext(AppSettingsContext);
}
