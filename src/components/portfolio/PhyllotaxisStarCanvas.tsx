import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  clamp,
  parseColorToRgb,
  usePrefersReducedMotion,
  useViewportVisibility,
  type RgbTuple,
} from "@/components/effects/effectUtils";

export interface PhyllotaxisStarCanvasProps {
  accentColor?: string;
  intensity?: number;
  className?: string;
}

const STAR_COUNT = 220;
const GOLDEN_ANGLE = 2.399963;
const ROTATION_SPEED = 0.035; // rad/s
const DEFAULT_STAR_ACCENT = "#C64A32";
const STATIC_PHASE_SEC = 0.8;

interface StarSeed {
  angle: number;
  normRadius: number;
  twinklePhase: number;
  isHighlight: boolean;
  baseSize: number;
}

const STAR_SEEDS: StarSeed[] = Array.from({ length: STAR_COUNT }, (_, i) => ({
  angle: i * GOLDEN_ANGLE,
  normRadius: Math.sqrt(i / STAR_COUNT),
  twinklePhase: (i * 1.6180339) % (Math.PI * 2),
  isHighlight: i % 23 === 0,
  baseSize: i % 5 === 0 ? 1.65 : 1.05,
}));

function resolveForegroundRgb(el: HTMLElement): RgbTuple {
  if (typeof window === "undefined" || typeof getComputedStyle !== "function") {
    return [242, 231, 213];
  }
  const color = getComputedStyle(el).color;
  return parseColorToRgb(color, [242, 231, 213]);
}

const PhyllotaxisStarCanvas = ({
  accentColor,
  intensity = 0.55,
  className,
}: PhyllotaxisStarCanvasProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const prefersReducedMotion = usePrefersReducedMotion();
  const { isActive } = useViewportVisibility(containerRef);

  const accentRgb = useMemo(
    () => parseColorToRgb(accentColor || DEFAULT_STAR_ACCENT, [198, 74, 50]),
    [accentColor]
  );

  const clampedIntensity = clamp(intensity, 0.15, 1);

  const configRef = useRef({
    accentRgb,
    fgRgb: [242, 231, 213] as RgbTuple,
    intensity: clampedIntensity,
    isActive,
    prefersReducedMotion,
  });
  configRef.current.accentRgb = accentRgb;
  configRef.current.intensity = clampedIntensity;
  configRef.current.isActive = isActive;
  configRef.current.prefersReducedMotion = prefersReducedMotion;

  const controllerRef = useRef<{
    drawFrame: (elapsedSec: number) => void;
    startLoop: () => void;
    stopLoop: () => void;
  } | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === "undefined") return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    let width = 320;
    let height = 320;
    let dpr = 1;

    const syncThemeColor = () => {
      configRef.current.fgRgb = resolveForegroundRgb(container);
    };

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width || container.clientWidth || 320);
      height = Math.max(1, rect.height || container.clientHeight || 320);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      const targetW = Math.max(1, Math.round(width * dpr));
      const targetH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncThemeColor();
    };

    syncSize();

    let rafId: number | null = null;
    let elapsedSec = STATIC_PHASE_SEC;
    let lastTime = performance.now();

    const drawFrame = (timeSec: number) => {
      if (!ctx) return;
      const {
        accentRgb: starAccentRgb,
        fgRgb,
        intensity: currIntensity,
      } = configRef.current;

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxRadius = Math.min(width, height) * 0.43;

      // Horizon concentric observatory rings + subtle cardinal axes
      const ringAlpha = 0.08 + currIntensity * 0.08;
      ctx.strokeStyle = `rgba(${fgRgb[0]}, ${fgRgb[1]}, ${fgRgb[2]}, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = 1;

      const ringFractions = [0.25, 0.5, 0.75, 1];
      for (const fraction of ringFractions) {
        ctx.beginPath();
        ctx.arc(cx, cy, maxRadius * fraction, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(cx - maxRadius, cy);
      ctx.lineTo(cx + maxRadius, cy);
      ctx.moveTo(cx, cy - maxRadius);
      ctx.lineTo(cx, cy + maxRadius);
      ctx.stroke();

      const rotation = timeSec * ROTATION_SPEED;

      for (let i = 0; i < STAR_SEEDS.length; i++) {
        const star = STAR_SEEDS[i];
        const angle = star.angle + rotation;
        const r = star.normRadius * maxRadius;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;

        const twinkle =
          0.55 + 0.45 * Math.sin(timeSec * 1.65 + star.twinklePhase);
        const starAlpha = clamp(
          (0.32 + 0.58 * twinkle) * (0.45 + 0.55 * currIntensity),
          0.14,
          0.95
        );

        if (star.isHighlight) {
          const highlightR = star.baseSize + 0.9 + currIntensity * 0.7;
          ctx.fillStyle = `rgba(${starAccentRgb[0]}, ${starAccentRgb[1]}, ${starAccentRgb[2]}, ${(starAlpha * 0.24).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, highlightR * 2.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(${starAccentRgb[0]}, ${starAccentRgb[1]}, ${starAccentRgb[2]}, ${Math.min(1, starAlpha + 0.12).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, highlightR, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${fgRgb[0]}, ${fgRgb[1]}, ${fgRgb[2]}, ${starAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, star.baseSize, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      rafId = null;
      const cfg = configRef.current;
      if (cfg.prefersReducedMotion || !cfg.isActive) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      elapsedSec += dt;

      drawFrame(elapsedSec);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      const cfg = configRef.current;
      if (cfg.prefersReducedMotion) {
        stopLoop();
        drawFrame(STATIC_PHASE_SEC);
        return;
      }
      if (rafId === null && cfg.isActive) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            syncSize();
            drawFrame(
              configRef.current.prefersReducedMotion
                ? STATIC_PHASE_SEC
                : elapsedSec
            );
          })
        : null;
    resizeObserver?.observe(container);

    const mutationObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            syncThemeColor();
            if (configRef.current.prefersReducedMotion || !configRef.current.isActive) {
              drawFrame(
                configRef.current.prefersReducedMotion
                  ? STATIC_PHASE_SEC
                  : elapsedSec
              );
            }
          })
        : null;
    mutationObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });

    controllerRef.current = {
      drawFrame,
      startLoop,
      stopLoop,
    };

    if (configRef.current.prefersReducedMotion) {
      drawFrame(STATIC_PHASE_SEC);
    } else if (configRef.current.isActive) {
      startLoop();
    } else {
      drawFrame(elapsedSec);
    }

    return () => {
      controllerRef.current = null;
      mountedRef.current = false;
      stopLoop();
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, []);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }

    if (prefersReducedMotion) {
      controller.stopLoop();
      controller.drawFrame(STATIC_PHASE_SEC);
    } else if (isActive) {
      controller.startLoop();
    } else {
      controller.stopLoop();
    }
  }, [isActive, prefersReducedMotion, accentRgb, clampedIntensity]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      className={cn(
        "relative w-full h-full min-h-[260px] text-foreground overflow-hidden",
        className
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full"
      />
    </div>
  );
};

export default PhyllotaxisStarCanvas;
