import { useSyncExternalStore } from "react";
import type { Language } from "./locales.js";

export type PetDisplayMode = "pet" | "minimized" | "hidden";
export type PetSize = "mini" | "small" | "standard";
interface DisplayState {
  language: Language;
  mode: PetDisplayMode;
  size: PetSize;
  panelOpen: boolean;
  settingsOpen: boolean;
}
const storageKey = "dsh-risk-sprite.display-v1";
const defaults: DisplayState = {
  language: "en",
  mode: "pet",
  size: "small",
  panelOpen: false,
  settingsOpen: false,
};
function load(): DisplayState {
  try {
    if (typeof window === "undefined") return defaults;
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "null",
    );
    if (!saved || typeof saved !== "object" || Array.isArray(saved))
      return defaults;
    const value = saved as Record<string, unknown>;
    return {
      ...defaults,
      language: value.language === "zh" ? "zh" : "en",
      mode:
        value.mode === "pet" ||
        value.mode === "minimized" ||
        value.mode === "hidden"
          ? value.mode
          : defaults.mode,
      size:
        value.size === "mini" ||
        value.size === "small" ||
        value.size === "standard"
          ? value.size
          : defaults.size,
    };
  } catch {
    return defaults;
  }
}
let state = load();
const listeners = new Set<() => void>();
function update(patch: Partial<DisplayState>, persist = false): void {
  state = { ...state, ...patch };
  if (persist) {
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          mode: state.mode,
          size: state.size,
          language: state.language,
        }),
      );
    } catch {
      /* In-memory controls still work when storage is unavailable. */
    }
  }
  for (const listener of [...listeners]) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const displayControls = {
  setLanguage(language: Language): void {
    update({ language }, true);
  },
  setPanelOpen(open: boolean): void {
    update({ panelOpen: open, settingsOpen: false });
  },
  showSettings(): void {
    update({ panelOpen: true, settingsOpen: true });
  },
  toggleSettings(): void {
    update({ settingsOpen: !state.settingsOpen });
  },
  setMode(mode: PetDisplayMode): void {
    update(
      {
        mode,
        panelOpen: mode === "pet" ? state.panelOpen : false,
        settingsOpen: mode === "pet" ? state.settingsOpen : false,
      },
      true,
    );
  },
  setSize(size: PetSize): void {
    update({ size }, true);
  },
};
export function useDisplayPreferences(): DisplayState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => defaults,
  );
}
export const displayLanguage = () => state.language;
