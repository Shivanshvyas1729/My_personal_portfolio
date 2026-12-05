import { useEffect, useState, type RefObject } from "react";

export type RgbTuple = [number, number, number];

export const DEFAULT_ACCENT_RGB: RgbTuple = [16, 185, 129]; // #10b981
export const DEFAULT_FLUID_COLORS: readonly string[] = [
  "#10b981",
  "#06b6d4",
  "#6366f1",
];

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function getPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() =>
    getPrefersReducedMotion()
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReduced(mediaQuery.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReduced(event.matches);
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", onChange);
      return () => mediaQuery.removeEventListener("change", onChange);
    }

    // Legacy Safari fallback
    mediaQuery.addListener(onChange);
    return () => mediaQuery.removeListener(onChange);
  }, []);

  return prefersReduced;
}

export function getIsCoarsePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(pointer: coarse)").matches;
}

export function useCoarsePointer(): boolean {
  const [isCoarse, setIsCoarse] = useState<boolean>(() => getIsCoarsePointer());

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia("(pointer: coarse)");
    setIsCoarse(mediaQuery.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setIsCoarse(event.matches);
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", onChange);
      return () => mediaQuery.removeEventListener("change", onChange);
    }

    mediaQuery.addListener(onChange);
    return () => mediaQuery.removeListener(onChange);
  }, []);

  return isCoarse;
}

export interface ViewportVisibilityState {
  isIntersecting: boolean;
  isDocumentVisible: boolean;
  isActive: boolean;
}

export function useViewportVisibility(
  targetRef: RefObject<HTMLElement | null>,
  rootMargin = "80px"
): ViewportVisibilityState {
  const [isIntersecting, setIsIntersecting] = useState<boolean>(true);
  const [isDocumentVisible, setIsDocumentVisible] = useState<boolean>(() =>
    typeof document === "undefined" ? true : !document.hidden
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsDocumentVisible(!document.hidden);
    };

    setIsDocumentVisible(typeof document === "undefined" ? true : !document.hidden);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const element = targetRef.current;
    if (!element || typeof window === "undefined") {
      return;
    }

    // Check initial rough viewport bounds synchronously to avoid starting below-the-fold work
    if (typeof element.getBoundingClientRect === "function") {
      const rect = element.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
      if (rect.width > 0 || rect.height > 0) {
        const margin = 100;
        const initiallyVisible =
          rect.bottom >= -margin &&
          rect.top <= viewportHeight + margin &&
          rect.right >= -margin &&
          rect.left <= viewportWidth + margin;
        setIsIntersecting(initiallyVisible);
      }
    }

    if (typeof IntersectionObserver === "undefined") {
      setIsIntersecting(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsIntersecting(entry.isIntersecting);
        }
      },
      { rootMargin, threshold: 0 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [targetRef, rootMargin]);

  return {
    isIntersecting,
    isDocumentVisible,
    isActive: isIntersecting && isDocumentVisible,
  };
}

export function hslToRgb(h: number, s: number, l: number): RgbTuple {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);

  if (sat === 0) {
    const gray = Math.round(light * 255);
    return [gray, gray, gray];
  }

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const hue2rgb = (t: number): number => {
    let wrapped = t;
    if (wrapped < 0) wrapped += 1;
    if (wrapped > 1) wrapped -= 1;
    if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
    if (wrapped < 1 / 2) return q;
    if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
    return p;
  };

  return [
    Math.round(hue2rgb(hue + 1 / 3) * 255),
    Math.round(hue2rgb(hue) * 255),
    Math.round(hue2rgb(hue - 1 / 3) * 255),
  ];
}

export function rgbToHsl(rgb: RgbTuple): [number, number, number] {
  const r = clamp(rgb[0] / 255, 0, 1);
  const g = clamp(rgb[1] / 255, 0, 1);
  const b = clamp(rgb[2] / 255, 0, 1);

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
      break;
  }

  return [h * 60, s, l];
}

export function rgbToHsvHue(rgb: RgbTuple): number {
  const r = clamp(rgb[0] / 255, 0, 1);
  const g = clamp(rgb[1] / 255, 0, 1);
  const b = clamp(rgb[2] / 255, 0, 1);

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;

  let h = 0;
  if (max === r) {
    h = ((g - b) / d) % 6;
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }

  const deg = h * 60;
  return ((deg % 360) + 360) % 360;
}

export function rgbToHex(rgb: RgbTuple): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

function resolveCssVarColor(input: string): string {
  if (typeof document === "undefined" || !input.includes("var(")) {
    return input;
  }
  const match = input.match(/var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/);
  if (!match) return input;
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(match[1])
    .trim();
  if (!raw) return input;
  // Handle Tailwind CSS triplet tokens like "160 84% 39%"
  if (/^\d+(\.\d+)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%$/.test(raw)) {
    return `hsl(${raw})`;
  }
  return input.replace(match[0], raw);
}

export function parseColorToRgb(
  color?: string,
  fallback: RgbTuple = DEFAULT_ACCENT_RGB
): RgbTuple {
  if (!color || typeof color !== "string") return fallback;
  const normalized = resolveCssVarColor(color.trim());

  // Hex formats: #rgb, #rgba, #rrggbb, #rrggbbaa
  if (normalized.startsWith("#")) {
    const hex = normalized.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r, g, b];
      }
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r, g, b];
      }
    }
  }

  // rgb(...) or rgba(...)
  const rgbMatch = normalized.match(
    /^rgba?\(\s*([+-]?\d*\.?\d+)(?:%?)[\s,]+([+-]?\d*\.?\d+)(?:%?)[\s,]+([+-]?\d*\.?\d+)(?:%?)/i
  );
  if (rgbMatch) {
    return [
      clamp(Math.round(parseFloat(rgbMatch[1])), 0, 255),
      clamp(Math.round(parseFloat(rgbMatch[2])), 0, 255),
      clamp(Math.round(parseFloat(rgbMatch[3])), 0, 255),
    ];
  }

  // hsl(...) or hsla(...)
  const hslMatch = normalized.match(
    /^hsla?\(\s*([+-]?\d*\.?\d+)(?:deg)?[\s,]+([+-]?\d*\.?\d+)%[\s,]+([+-]?\d*\.?\d+)%/i
  );
  if (hslMatch) {
    return hslToRgb(
      parseFloat(hslMatch[1]),
      parseFloat(hslMatch[2]) / 100,
      parseFloat(hslMatch[3]) / 100
    );
  }

  return fallback;
}

export function colorToHue(color?: string, fallbackHue = 160): number {
  if (!color || typeof color !== "string") {
    return ((fallbackHue % 360) + 360) % 360;
  }
  const rgb = parseColorToRgb(color, hslToRgb(fallbackHue, 0.8, 0.5));
  return rgbToHsvHue(rgb);
}

export function deriveAccentPalette(accentColor?: string): [string, string, string] {
  if (!accentColor) {
    return [
      DEFAULT_FLUID_COLORS[0],
      DEFAULT_FLUID_COLORS[1],
      DEFAULT_FLUID_COLORS[2],
    ];
  }

  const baseRgb = parseColorToRgb(accentColor, DEFAULT_ACCENT_RGB);
  const [h, s, l] = rgbToHsl(baseRgb);
  const sat = clamp(s < 0.2 ? 0.65 : s, 0.35, 0.95);
  const light = clamp(l, 0.35, 0.68);

  const primaryHex = rgbToHex(baseRgb);
  const analog1 = rgbToHex(hslToRgb((h + 28) % 360, sat, clamp(light + 0.08, 0.3, 0.78)));
  const analog2 = rgbToHex(hslToRgb((h + 332) % 360, sat, clamp(light - 0.04, 0.28, 0.72)));

  return [primaryHex, analog1, analog2];
}

export function checkWebGLSupport(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const testCanvas = document.createElement("canvas");
    const gl =
      testCanvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      testCanvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      testCanvas.getContext("experimental-webgl");

    if (!gl) return false;
    const webgl = gl as WebGLRenderingContext;
    const loseExt = webgl.getExtension("WEBGL_lose_context");
    loseExt?.loseContext();
    return true;
  } catch {
    return false;
  }
}
