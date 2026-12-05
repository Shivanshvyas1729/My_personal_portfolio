import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_ACCENT_RGB,
  clamp,
  parseColorToRgb,
  usePrefersReducedMotion,
  useViewportVisibility,
} from "./effectUtils";

export interface ContourWaveCanvasProps {
  accentColor?: string;
  intensity?: number;
  className?: string;
}

const CONTOUR_LINE_COUNT = 22;
const STATIC_PHASE = 0.65;

const ContourWaveCanvas = ({
  accentColor,
  intensity = 0.55,
  className,
}: ContourWaveCanvasProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const { isActive } = useViewportVisibility(containerRef);

  const rgb = useMemo(
    () => parseColorToRgb(accentColor, DEFAULT_ACCENT_RGB),
    [accentColor]
  );

  const containerOpacity = clamp(0.15 + clamp(intensity, 0, 1) * 0.7, 0.15, 0.85);

  const configRef = useRef({
    rgb,
    intensity: clamp(intensity, 0, 1),
    isActive,
    prefersReducedMotion,
  });
  configRef.current = {
    rgb,
    intensity: clamp(intensity, 0, 1),
    isActive,
    prefersReducedMotion,
  };

  const controllerRef = useRef<{
    drawFrame: (phase: number) => void;
    startLoop: () => void;
    stopLoop: () => void;
  } | null>(null);
  const mountedRef = useRef<boolean>(false);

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

    let width = 640;
    let height = 480;
    let dpr = 1;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width || container.clientWidth || 640);
      height = Math.max(1, rect.height || container.clientHeight || 480);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      const targetW = Math.max(1, Math.round(width * dpr));
      const targetH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();

    let rafId: number | null = null;
    let phase = STATIC_PHASE;
    let lastTime = performance.now();

    const drawFrame = (currentPhase: number) => {
      if (!ctx) return;
      const { rgb: strokeRgb, intensity: currentIntensity } = configRef.current;

      ctx.clearRect(0, 0, width, height);

      const topMargin = height * 0.12;
      const usableHeight = height * 0.76;
      const stepCount = 56;
      const dx = width / stepCount;

      const baseAmp = Math.min(height * 0.055, 34);
      const baseAlpha = 0.14 + currentIntensity * 0.24;

      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let i = 0; i < CONTOUR_LINE_COUNT; i++) {
        const tLine = i / (CONTOUR_LINE_COUNT - 1);
        const ridgeEnvelope = Math.sin(tLine * Math.PI);
        const lineAlpha = baseAlpha * (0.28 + 0.72 * ridgeEnvelope);

        ctx.strokeStyle = `rgba(${strokeRgb[0]}, ${strokeRgb[1]}, ${strokeRgb[2]}, ${lineAlpha.toFixed(3)})`;
        ctx.lineWidth = i % 5 === 0 ? 1.35 : 0.95;

        const baseY = topMargin + tLine * usableHeight;
        const amp1 = baseAmp * (0.6 + 0.4 * ridgeEnvelope);
        const amp2 = baseAmp * 0.36;
        const amp3 = baseAmp * 0.22;

        const computeY = (stepIndex: number): number => {
          const nx = stepIndex / stepCount;
          const wave1 = Math.sin(nx * Math.PI * 2.15 + currentPhase + i * 0.23) * amp1;
          const wave2 =
            Math.sin(nx * Math.PI * 4.4 - currentPhase * 0.65 + i * 0.17) * amp2;
          const wave3 =
            Math.cos(nx * Math.PI * 1.15 + currentPhase * 0.4 + i * 0.34) * amp3;
          // Subtle diagonal editorial drift across the plate
          const tilt = (nx - 0.5) * (height * 0.06) * (tLine - 0.5);
          return baseY + wave1 + wave2 + wave3 + tilt;
        };

        ctx.beginPath();
        let prevX = 0;
        let prevY = computeY(0);
        ctx.moveTo(prevX, prevY);

        for (let s = 1; s < stepCount; s++) {
          const x = s * dx;
          const y = computeY(s);
          const midX = (prevX + x) * 0.5;
          const midY = (prevY + y) * 0.5;
          ctx.quadraticCurveTo(prevX, prevY, midX, midY);
          prevX = x;
          prevY = y;
        }

        const endY = computeY(stepCount);
        ctx.quadraticCurveTo(prevX, prevY, width, endY);
        ctx.stroke();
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
      phase += dt * 0.42;

      drawFrame(phase);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      const cfg = configRef.current;
      if (cfg.prefersReducedMotion) {
        stopLoop();
        drawFrame(STATIC_PHASE);
        return;
      }
      if (rafId === null && cfg.isActive) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      syncSize();
      drawFrame(configRef.current.prefersReducedMotion ? STATIC_PHASE : phase);
    });
    resizeObserver.observe(container);

    controllerRef.current = {
      drawFrame,
      startLoop,
      stopLoop,
    };

    if (configRef.current.prefersReducedMotion) {
      drawFrame(STATIC_PHASE);
    } else if (configRef.current.isActive) {
      startLoop();
    } else {
      drawFrame(phase);
    }

    return () => {
      controllerRef.current = null;
      mountedRef.current = false;
      stopLoop();
      resizeObserver.disconnect();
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
      controller.drawFrame(STATIC_PHASE);
    } else if (isActive) {
      controller.startLoop();
    } else {
      controller.stopLoop();
    }
  }, [isActive, prefersReducedMotion, rgb, intensity]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500",
        className
      )}
      style={{
        opacity: containerOpacity,
        maskImage:
          "radial-gradient(ellipse 92% 86% at 50% 50%, rgba(0, 0, 0, 1) 42%, rgba(0, 0, 0, 0) 100%)",
        WebkitMaskImage:
          "radial-gradient(ellipse 92% 86% at 50% 50%, rgba(0, 0, 0, 1) 42%, rgba(0, 0, 0, 0) 100%)",
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full"
      />
    </div>
  );
};

export default ContourWaveCanvas;
