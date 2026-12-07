import { useEffect, useState } from "react";
import { resolveEffectiveThemeSettings, type Settings } from "@/data/portfolioData";

const MAX_TIMEOUT_MS = 2_147_483_000;

/**
 * Resolves active Design Studio / Auto-Swap theme settings and keeps
 * every consumer synchronized when an interval boundary passes, the tab
 * wakes from sleep, or a live second-by-second countdown is requested.
 */
export function useEffectiveTheme(
  settings?: Partial<Settings> | null,
  options?: { liveCountdown?: boolean },
) {
  const liveCountdown = Boolean(options?.liveCountdown);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const resolved = resolveEffectiveThemeSettings(settings, nowMs);
  const nextSwapAtMs = resolved.nextSwapAtMs;
  const autoSwapEnabled = Boolean(settings?.themeAutoSwapEnabled);

  useEffect(() => {
    setNowMs(Date.now());
  }, [
    settings?.themePreset,
    settings?.themeAutoSwapEnabled,
    settings?.themeAutoSwapDays,
    settings?.themeAutoSwapAnchor,
    settings?.themePrimaryColor,
    settings?.themeFontFamily,
  ]);

  useEffect(() => {
    if (!autoSwapEnabled || !nextSwapAtMs) return;

    const syncClock = () => setNowMs(Date.now());
    const onVisibility = () => {
      if (typeof document === "undefined" || !document.hidden) {
        syncClock();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", syncClock);

    if (liveCountdown) {
      const interval = window.setInterval(syncClock, 1000);
      return () => {
        window.clearInterval(interval);
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("focus", syncClock);
      };
    }

    const delayMs = Math.max(
      1000,
      Math.min(nextSwapAtMs - Date.now() + 300, MAX_TIMEOUT_MS),
    );
    const timer = window.setTimeout(syncClock, delayMs);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", syncClock);
    };
  }, [autoSwapEnabled, nextSwapAtMs, liveCountdown, nowMs]);

  return resolved;
}
