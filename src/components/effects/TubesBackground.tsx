import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  checkWebGLSupport,
  clamp,
  hslToRgb,
  parseColorToRgb,
  rgbToHex,
  usePrefersReducedMotion,
  useViewportVisibility,
} from "./effectUtils";

export interface TubesBackgroundProps {
  colors?: string[];
  lightColors?: string[];
  enableClickInteraction?: boolean;
  intensity?: number;
  className?: string;
}

const DEFAULT_TUBE_COLORS: string[] = ["#10b981", "#38bdf8", "#818cf8"];
const DEFAULT_LIGHT_COLORS: string[] = ["#34d399", "#06b6d4", "#a78bfa", "#2dd4bf"];

const NODE_COUNT = 22;

interface TubeStrand {
  offsetPhase: number;
  speedMult: number;
  spread: number;
  radius: number;
  nodes: Array<{ x: number; y: number }>;
}

function generateRandomPalette(count: number): string[] {
  const baseHue = Math.random() * 360;
  return Array.from({ length: count }, (_, idx) => {
    const hue = (baseHue + idx * 42 + Math.random() * 18) % 360;
    return rgbToHex(hslToRgb(hue, 0.82, 0.56));
  });
}

function detectDarkMode(): boolean {
  if (typeof document === "undefined") return true;
  return document.documentElement.classList.contains("dark");
}

/**
 * Transparent-canvas interactive 3D neon/glossy tubes cursor effect.
 * Renders on a clear transparent canvas (no opaque black WebGL buffer)
 * and automatically adapts cylinder shading between dark & light themes.
 */
const TubesBackground = ({
  colors,
  lightColors,
  enableClickInteraction = true,
  intensity = 0.65,
  className,
}: TubesBackgroundProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const prefersReducedMotion = usePrefersReducedMotion();
  const { isActive } = useViewportVisibility(containerRef);
  const [unavailable, setUnavailable] = useState<boolean>(false);
  const [clickPalette, setClickPalette] = useState<{
    colors: string[];
    lights: string[];
  } | null>(null);

  const resolvedColors = useMemo(
    () =>
      clickPalette?.colors ??
      (colors && colors.length > 0 ? colors : DEFAULT_TUBE_COLORS),
    [clickPalette, colors]
  );

  const resolvedLightColors = useMemo(
    () =>
      clickPalette?.lights ??
      (lightColors && lightColors.length > 0 ? lightColors : DEFAULT_LIGHT_COLORS),
    [clickPalette, lightColors]
  );

  // Reset manual click override if theme palette prop changes externally
  useEffect(() => {
    setClickPalette(null);
  }, [colors]);

  const containerOpacity = clamp(0.28 + clamp(intensity, 0, 1) * 0.62, 0.25, 0.9);
  const scaleFactor = clamp(intensity, 0.15, 1.2);

  const stateRef = useRef({
    colors: resolvedColors,
    lightColors: resolvedLightColors,
    scaleFactor,
    enableClickInteraction,
    isActive,
    isDark: detectDarkMode(),
  });
  stateRef.current = {
    colors: resolvedColors,
    lightColors: resolvedLightColors,
    scaleFactor,
    enableClickInteraction,
    isActive,
    isDark: detectDarkMode(),
  };

  // Watch .dark class toggles on <html> so light/dark tube shading stays live
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return;
    }
    const observer = new MutationObserver(() => {
      stateRef.current.isDark = detectDarkMode();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || typeof window === "undefined") {
      return;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setUnavailable(true);
      return;
    }

    if (!checkWebGLSupport()) {
      setUnavailable(true);
      return;
    }

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setUnavailable(true);
      return;
    }

    setUnavailable(false);

    let width = container.clientWidth || window.innerWidth || 800;
    let height = container.clientHeight || 520;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width || container.clientWidth || 800);
      height = Math.max(1, rect.height || container.clientHeight || 520);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();

    // Pointer state: gently orbits hero right-hand / center area until user moves cursor
    const pointer = {
      x: width * 0.72,
      y: height * 0.45,
      activeUntil: 0,
    };

    const makeStrand = (
      offsetPhase: number,
      speedMult: number,
      spread: number,
      radius: number
    ): TubeStrand => ({
      offsetPhase,
      speedMult,
      spread,
      radius,
      nodes: Array.from({ length: NODE_COUNT }, (_, idx) => ({
        x: width * 0.68 + Math.cos(offsetPhase + idx * 0.2) * spread,
        y: height * 0.48 + Math.sin(offsetPhase + idx * 0.2) * (spread * 0.7),
      })),
    });

    const strands: TubeStrand[] = [
      makeStrand(0, 1.0, 44, 15),
      makeStrand(2.1, 0.88, 58, 12),
      makeStrand(4.2, 1.12, 34, 9.5),
    ];

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      // Only steer toward pointer when inside or reasonably close to Hero vertical band
      if (e.clientY >= rect.top - 120 && e.clientY <= rect.bottom + 120) {
        pointer.x = clamp(e.clientX - rect.left, 24, width - 24);
        pointer.y = clamp(e.clientY - rect.top, 24, height - 24);
        pointer.activeUntil = performance.now() + 2800;
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => syncSize())
        : null;
    resizeObserver?.observe(container);

    let rafId: number | null = null;
    let timeSec = 0;
    let lastTs = performance.now();

    const drawSmoothTube = (
      strand: TubeStrand,
      strokeColor: string,
      highlightColor: string,
      isDark: boolean,
      intensityScale: number
    ) => {
      const pts = strand.nodes;
      if (pts.length < 3) return;

      const tracePath = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i].x + pts[i + 1].x) * 0.5;
          const yc = (pts[i].y + pts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
      };

      const [r, g, b] = parseColorToRgb(strokeColor);
      const baseWidth = strand.radius * (0.75 + intensityScale * 0.45);

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Layer 1: Soft outer aura (screen glow on dark, rich watercolor shadow on light)
      tracePath();
      if (isDark) {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.24)`;
        ctx.lineWidth = baseWidth * 2.4;
        ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.14)`;
        ctx.lineWidth = baseWidth * 2.1;
        ctx.stroke();

        // Dark depth rim so glossy tube clearly detaches from light cream backgrounds
        tracePath();
        ctx.strokeStyle = `rgba(${Math.round(r * 0.32)}, ${Math.round(
          g * 0.32
        )}, ${Math.round(b * 0.32)}, 0.45)`;
        ctx.lineWidth = baseWidth + 3;
        ctx.stroke();
      }

      // Layer 2: Rich saturated 3D tube body
      tracePath();
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${isDark ? 0.85 : 0.92})`;
      ctx.lineWidth = baseWidth;
      ctx.stroke();

      // Layer 3: Specular glossy cylinder highlight ridge
      const [hr, hg, hb] = parseColorToRgb(highlightColor);
      tracePath();
      ctx.strokeStyle = isDark
        ? `rgba(${Math.min(255, Math.round((hr + 255) * 0.5))}, ${Math.min(
            255,
            Math.round((hg + 255) * 0.5)
          )}, ${Math.min(255, Math.round((hb + 255) * 0.5))}, 0.72)`
        : "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = Math.max(1.75, baseWidth * 0.28);
      ctx.stroke();

      ctx.restore();
    };

    const tick = (now: number) => {
      rafId = null;
      const st = stateRef.current;
      if (!st.isActive) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
      lastTs = now;
      timeSec += dt;

      ctx.clearRect(0, 0, width, height);

      const useAmbientTarget = now > pointer.activeUntil;
      const orbitCenterX = width * 0.7;
      const orbitCenterY = height * 0.46;
      const anchorX = useAmbientTarget
        ? orbitCenterX + Math.sin(timeSec * 0.75) * Math.min(width * 0.2, 170)
        : pointer.x;
      const anchorY = useAmbientTarget
        ? orbitCenterY + Math.sin(timeSec * 1.15) * Math.min(height * 0.22, 95)
        : pointer.y;

      for (let sIdx = 0; sIdx < strands.length; sIdx++) {
        const strand = strands[sIdx];
        const targetX =
          anchorX +
          Math.cos(timeSec * 1.3 * strand.speedMult + strand.offsetPhase) *
            strand.spread;
        const targetY =
          anchorY +
          Math.sin(timeSec * 1.6 * strand.speedMult + strand.offsetPhase) *
            (strand.spread * 0.68);

        // Smooth head chase + spring-chain follow along the remaining tube segments
        const head = strand.nodes[0];
        head.x += (targetX - head.x) * Math.min(1, dt * 8.5);
        head.y += (targetY - head.y) * Math.min(1, dt * 8.5);

        const segFollow = Math.min(1, dt * 18);
        for (let i = 1; i < strand.nodes.length; i++) {
          const prev = strand.nodes[i - 1];
          const curr = strand.nodes[i];
          curr.x += (prev.x - curr.x) * segFollow;
          curr.y += (prev.y - curr.y) * segFollow;
        }

        const primaryColor =
          st.colors[sIdx % st.colors.length] || DEFAULT_TUBE_COLORS[sIdx];
        const lightColor =
          st.lightColors[sIdx % st.lightColors.length] || primaryColor;

        drawSmoothTube(strand, primaryColor, lightColor, st.isDark, st.scaleFactor);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    if (stateRef.current.isActive) {
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("pointermove", onPointerMove);
      resizeObserver?.disconnect();
    };
  }, [prefersReducedMotion, isActive]);

  // Click anywhere non-interactive inside viewport to randomize tube colors
  useEffect(() => {
    if (prefersReducedMotion || unavailable || !enableClickInteraction) {
      return;
    }

    const handleWindowClick = (event: MouseEvent) => {
      if (!stateRef.current.isActive || !stateRef.current.enableClickInteraction) {
        return;
      }

      const target =
        event.target instanceof Element
          ? event.target
          : (event.target as Node | null)?.parentElement ?? null;
      if (
        target?.closest(
          "a,button,input,textarea,select,[role='button'],[role='link'],label,summary"
        )
      ) {
        return;
      }

      setClickPalette({
        colors: generateRandomPalette(3),
        lights: generateRandomPalette(4),
      });
    };

    window.addEventListener("click", handleWindowClick, { passive: true });
    return () => {
      window.removeEventListener("click", handleWindowClick);
    };
  }, [prefersReducedMotion, unavailable, enableClickInteraction]);

  if (prefersReducedMotion || unavailable) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500",
        className
      )}
      style={{ opacity: isActive ? containerOpacity : 0 }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full"
      />
    </div>
  );
};

export default TubesBackground;
