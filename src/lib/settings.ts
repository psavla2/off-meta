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

/**
 * Detects phones & small touch devices so we can automatically default to
 * No Animation + Low Power mode for silky-smooth mobile performance.
 */
export function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const narrow = window.matchMedia("(max-width: 767px)").matches;
    if (narrow || (coarse && window.matchMedia("(max-width: 1024px)").matches)) {
      return true;
    }
    return /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

/** Device-aware defaults: mobile defaults to No Animation + Low Power on. */
export function getDefaultSettings(): UserSettings {
  if (isMobileDevice()) {
    return {
      noAnimations: true,
      lowPower: true,
      colorBlind: false,
    };
  }
  return DEFAULT_SETTINGS;
}

/** True when the user has explicitly saved custom settings in localStorage. */
export function hasSavedSettings(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadSettings(): UserSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      noAnimations: Boolean(parsed.noAnimations),
      lowPower: Boolean(parsed.lowPower),
      colorBlind: Boolean(parsed.colorBlind),
    };
  } catch {
    return getDefaultSettings();
  }
}

export function applySettingsToDocument(settings: UserSettings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (isMobileDevice()) {
    root.setAttribute("data-mobile", "true");
  } else {
    root.removeAttribute("data-mobile");
  }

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
  const defaults = getDefaultSettings();
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    applySettingsToDocument(defaults);
    window.dispatchEvent(new CustomEvent<UserSettings>(SETTINGS_EVENT, { detail: defaults }));
  }
  return defaults;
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
