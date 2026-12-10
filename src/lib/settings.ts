"use client";

export interface UserSettings {
  noAnimations: boolean;
  lowPower: boolean;
  colorBlind: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  noAnimations: false,
  lowPower: false,
  colorBlind: false,
};

const STORAGE_KEY = "offmeta_settings";
const SETTINGS_EVENT = "offmeta:settings-change";

export function loadSettings(): UserSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      noAnimations: Boolean(parsed.noAnimations),
      lowPower: Boolean(parsed.lowPower),
      colorBlind: Boolean(parsed.colorBlind),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function applySettingsToDocument(settings: UserSettings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (settings.noAnimations) {
    root.setAttribute("data-no-animations", "true");
  } else {
    root.removeAttribute("data-no-animations");
  }

  if (settings.lowPower) {
    root.setAttribute("data-low-power", "true");
  } else {
    root.removeAttribute("data-low-power");
  }

  if (settings.colorBlind) {
    root.setAttribute("data-colorblind", "true");
  } else {
    root.removeAttribute("data-colorblind");
  }
}

export function saveSettings(next: UserSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota/private mode errors
  }
  applySettingsToDocument(next);
  window.dispatchEvent(new CustomEvent<UserSettings>(SETTINGS_EVENT, { detail: next }));
}

export function updateSetting<K extends keyof UserSettings>(
  key: K,
  value: UserSettings[K]
): UserSettings {
  const current = loadSettings();
  const next = { ...current, [key]: value };
  saveSettings(next);
  return next;
}

export function resetSettings(): UserSettings {
  saveSettings(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export function subscribeSettings(cb: (settings: UserSettings) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (e: Event) => {
    const ce = e as CustomEvent<UserSettings>;
    cb(ce.detail ?? loadSettings());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb(loadSettings());
  };
  window.addEventListener(SETTINGS_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

/** True when animations/motion should be disabled via user setting or OS preference */
export function shouldReduceMotion(): boolean {
  if (typeof window === "undefined") return false;
  const s = loadSettings();
  if (s.noAnimations || s.lowPower) return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
