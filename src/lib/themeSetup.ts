export const hexToHslString = (hex: string, lightnessModifier = 0): string => {
  const clean = (hex || "").replace("#", "").trim();
  let r = 0, g = 0, b = 0;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16) / 255;
    g = parseInt(clean[1] + clean[1], 16) / 255;
    b = parseInt(clean[2] + clean[2], 16) / 255;
  } else if (clean.length >= 6) {
    r = parseInt(clean.substring(0, 2), 16) / 255;
    g = parseInt(clean.substring(2, 4), 16) / 255;
    b = parseInt(clean.substring(4, 6), 16) / 255;
  } else {
    return "";
  }

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }

  h = Math.round(h * 360);
  s = Math.round(s * 100);
  l = Math.round(Math.min(100, Math.max(0, l * 100 + lightnessModifier)));

  return `${h} ${s}% ${l}%`;
};

const INLINE_THEME_VARS = [
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--popover",
  "--popover-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--border",
  "--input",
  "--ring",
  "--sidebar-background",
  "--sidebar-foreground",
  "--sidebar-primary",
  "--sidebar-accent",
  "--glass-bg",
  "--glass-border",
  "--glow-primary",
  "--glow-accent",
  "--particle-opacity",
  "--gradient-primary",
  "--gradient-text",
];

/**
 * Ensures the root element class matches stored preference ("dark" default)
 * and clears any legacy inline CSS variable overrides so index.css tokens stay authoritative.
 */
export const applyThemeSetup = () => {
  if (typeof window === "undefined") return;

  try {
    const root = document.documentElement;
    for (const prop of INLINE_THEME_VARS) {
      root.style.removeProperty(prop);
    }

    const stored = localStorage.getItem("vite-ui-theme") || "dark";
    const isDark =
      stored === "dark" ||
      (stored === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

    root.classList.remove("light", "dark");
    root.classList.add(isDark ? "dark" : "light");
  } catch (e) {
    console.warn("Theme setup failed during initialization:", e);
  }
};
