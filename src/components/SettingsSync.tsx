"use client";

import { useEffect } from "react";
import { applySettingsToDocument, loadSettings, subscribeSettings } from "@/lib/settings";

/**
 * Syncs persisted user accessibility/performance settings (No Animation,
 * Low Power, Color Blind modes) onto <html> on mount and across tabs.
 */
export function SettingsSync() {
  useEffect(() => {
    applySettingsToDocument(loadSettings());
    return subscribeSettings((next) => applySettingsToDocument(next));
  }, []);

  return null;
}
