import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_FLUID_COLORS,
  RgbTuple,
  clamp,
  deriveAccentPalette,
  parseColorToRgb,
  useCoarsePointer,
  usePrefersReducedMotion,
} from "./effectUtils";

export interface RibbonsCursorProps {
  colors?: string[];
  accentColor?: string;
  intensity?: number;
  ribbonCount?: number;
  pointCount?: number;
  baseThickness?: number;
  spring?: number;
  friction?: number;
  enableWave?: boolean;
  className?: string;
}

interface RibbonBuffer {
  x: Float64Array;
  y: Float64Array;
  vx: number;
  vy: number;
  spring: number;
  friction: number;
  offsetX: number;
  offsetY: number;
  wavePhase: number;
  rgb: RgbTuple;
  centerX: Float64Array;
  centerY: Float64Array;
  leftX: Float64Array;
  leftY: Float64Array;
  rightX: Float64Array;
  rightY: Float64Array;
}

const RibbonsCursor = ({
  colors,
  accentColor,
  intensity = 0.65,
  ribbonCount = 3,
  pointCount = 26,
  baseThickness = 14,
  spring = 0.032,
  friction = 0.88,
  enableWave = true,
  className,
}: RibbonsCursorProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const isCoarsePointer = useCoarsePointer();

  const resolvedPalette = useMemo<RgbTuple[]>(() => {
    const source =
      colors && colors.length > 0
        ? colors
        : accentColor
          ? deriveAccentPalette(accentColor)
          : [...DEFAULT_FLUID_COLORS];
    return source.map((hex) => parseColorToRgb(hex));
  }, [colors, accentColor]);

  const count = Math.round(clamp(ribbonCount, 1, 6));
  const points = Math.round(clamp(pointCount, 8, 60));

  const configRef = useRef({
    intensity: clamp(intensity, 0.05, 1),
    baseThickness: clamp(baseThickness, 4, 48),
    spring: clamp(spring, 0.005, 0.2),
    friction: clamp(friction, 0.6, 0.98),
    enableWave,
    palette: resolvedPalette,
  });
  configRef.current = {
    intensity: clamp(intensity, 0.05, 1),
    baseThickness: clamp(baseThickness, 4, 48),
    spring: clamp(spring, 0.005, 0.2),
    friction: clamp(friction, 0.6, 0.98),
    enableWave,
    palette: resolvedPalette,
  };

  useEffect(() => {
    if (prefersReducedMotion || isCoarsePointer || typeof window === "undefined") {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    let viewportWidth = window.innerWidth || 1024;
    let viewportHeight = window.innerHeight || 768;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncCanvasSize = () => {
      viewportWidth = window.innerWidth || 1024;
      viewportHeight = window.innerHeight || 768;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(viewportWidth * dpr));
      const targetH = Math.max(1, Math.round(viewportHeight * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();

    const sampleCount = points * 2 - 1;
    const ribbons: RibbonBuffer[] = Array.from({ length: count }, (_, idx) => {
      const spread = idx - (count - 1) / 2;
      return {
        x: new Float64Array(points),
        y: new Float64Array(points),
        vx: 0,
        vy: 0,
        spring: configRef.current.spring * (0.86 + idx * 0.14),
        friction: clamp(configRef.current.friction - idx * 0.015, 0.65, 0.97),
        offsetX: spread * 7,
        offsetY: spread * 5,
        wavePhase: idx * 2.1,
        rgb: configRef.current.palette[idx % configRef.current.palette.length],
        centerX: new Float64Array(sampleCount),
        centerY: new Float64Array(sampleCount),
        leftX: new Float64Array(sampleCount),
        leftY: new Float64Array(sampleCount),
        rightX: new Float64Array(sampleCount),
        rightY: new Float64Array(sampleCount),
      };
    });

    const resetRibbonPositions = (x: number, y: number) => {
      for (let r = 0; r < ribbons.length; r++) {
        const rib = ribbons[r];
        rib.vx = 0;
        rib.vy = 0;
        for (let i = 0; i < points; i++) {
          rib.x[i] = x + rib.offsetX;
          rib.y[i] = y + rib.offsetY;
        }
      }
    };

    let targetX = viewportWidth * 0.5;
    let targetY = viewportHeight * 0.5;
    let hasMoved = false;
    let lastMoveTime = 0;
    let activityAlpha = 0;
    let rafId: number | null = null;
    let lastFrameTime = performance.now();
    let elapsedTime = 0;

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const drawRibbon = (rib: RibbonBuffer, alphaScale: number) => {
      if (!ctx) return;

      // 1. Evaluate cubic Catmull-Rom control points + midpoints into centerX/centerY
      for (let i = 0; i < points; i++) {
        rib.centerX[i * 2] = rib.x[i];
        rib.centerY[i * 2] = rib.y[i];
        if (i < points - 1) {
          const i0 = Math.max(0, i - 1);
          const i1 = i;
          const i2 = i + 1;
          const i3 = Math.min(points - 1, i + 2);
          rib.centerX[i * 2 + 1] =
            (-rib.x[i0] + 9 * rib.x[i1] + 9 * rib.x[i2] - rib.x[i3]) * 0.0625;
          rib.centerY[i * 2 + 1] =
            (-rib.y[i0] + 9 * rib.y[i1] + 9 * rib.y[i2] - rib.y[i3]) * 0.0625;
        }
      }

      const lastIdx = sampleCount - 1;
      const totalSpan = Math.hypot(
        rib.centerX[lastIdx] - rib.centerX[0],
        rib.centerY[lastIdx] - rib.centerY[0]
      );

      // Compute normals and tapered ribbon edges
      const cfg = configRef.current;
      const maxHalfWidth = cfg.baseThickness * 0.5;
      let anyVisibleWidth = false;

      for (let k = 0; k < sampleCount; k++) {
        const prev = Math.max(0, k - 1);
        const next = Math.min(lastIdx, k + 1);
        const tx = rib.centerX[next] - rib.centerX[prev];
        const ty = rib.centerY[next] - rib.centerY[prev];
        const tLen = Math.hypot(tx, ty);

        const nx = tLen > 0.0001 ? -ty / tLen : 0;
        const ny = tLen > 0.0001 ? tx / tLen : 1;

        const u = k / lastIdx;
        const headRound = Math.sin(Math.min(1, u * 5.0) * (Math.PI * 0.5));
        const taper = Math.pow(1 - u, 1.25);
        const hw = maxHalfWidth * headRound * taper;
        if (hw > 0.12) anyVisibleWidth = true;

        const wave = cfg.enableWave
          ? Math.sin(elapsedTime * 5.2 - u * 6.5 + rib.wavePhase) *
            (2.8 * u * (1 - u) * alphaScale)
          : 0;

        const cx = rib.centerX[k] + nx * wave;
        const cy = rib.centerY[k] + ny * wave;

        rib.leftX[k] = cx + nx * hw;
        rib.leftY[k] = cy + ny * hw;
        rib.rightX[k] = cx - nx * hw;
        rib.rightY[k] = cy - ny * hw;
      }

      if (!anyVisibleWidth) return;

      // 2. Build single closed quadratic silhouette path (zero segment seams)
      ctx.beginPath();
      ctx.moveTo(rib.leftX[0], rib.leftY[0]);

      for (let k = 1; k < lastIdx; k++) {
        const midX = (rib.leftX[k] + rib.leftX[k + 1]) * 0.5;
        const midY = (rib.leftY[k] + rib.leftY[k + 1]) * 0.5;
        ctx.quadraticCurveTo(rib.leftX[k], rib.leftY[k], midX, midY);
      }

      ctx.lineTo(rib.centerX[lastIdx], rib.centerY[lastIdx]);

      for (let k = lastIdx - 1; k >= 1; k--) {
        const midX = (rib.rightX[k] + rib.rightX[k - 1]) * 0.5;
        const midY = (rib.rightY[k] + rib.rightY[k - 1]) * 0.5;
        ctx.quadraticCurveTo(rib.rightX[k], rib.rightY[k], midX, midY);
      }

      ctx.lineTo(rib.rightX[0], rib.rightY[0]);
      ctx.quadraticCurveTo(
        rib.centerX[0],
        rib.centerY[0],
        rib.leftX[0],
        rib.leftY[0]
      );
      ctx.closePath();

      const headAlpha = clamp(cfg.intensity * 0.55 * alphaScale, 0, 0.85);
      const [r, g, b] = rib.rgb;

      if (totalSpan >= 1.5) {
        const grad = ctx.createLinearGradient(
          rib.centerX[0],
          rib.centerY[0],
          rib.centerX[lastIdx],
          rib.centerY[lastIdx]
        );
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${headAlpha.toFixed(3)})`);
        grad.addColorStop(
          0.55,
          `rgba(${r}, ${g}, ${b}, ${(headAlpha * 0.42).toFixed(3)})`
        );
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(headAlpha * 0.35).toFixed(3)})`;
      }

      ctx.fill();
    };

    const tick = (now: number) => {
      rafId = null;
      if (document.hidden || !hasMoved) return;

      const dt = Math.min(0.033, Math.max(0.001, (now - lastFrameTime) * 0.001));
      lastFrameTime = now;
      elapsedTime += dt;
      const frameScale = dt * 60;

      const idleMs = now - lastMoveTime;
      if (idleMs > 140) {
        activityAlpha = Math.max(0, activityAlpha - dt * 1.45);
      }

      const cfg = configRef.current;
      let maxEnergy = 0;

      for (let r = 0; r < ribbons.length; r++) {
        const rib = ribbons[r];
        rib.rgb = cfg.palette[r % cfg.palette.length];

        const baseSpring = cfg.spring * (0.86 + r * 0.14);
        const baseFriction = clamp(cfg.friction - r * 0.015, 0.65, 0.97);
        const damp = Math.pow(baseFriction, frameScale);
        const pull = baseSpring * frameScale;

        const goalX = targetX + rib.offsetX;
        const goalY = targetY + rib.offsetY;

        rib.vx = (rib.vx + (goalX - rib.x[0]) * pull) * damp;
        rib.vy = (rib.vy + (goalY - rib.y[0]) * pull) * damp;
        rib.x[0] += rib.vx * frameScale;
        rib.y[0] += rib.vy * frameScale;

        maxEnergy = Math.max(maxEnergy, Math.abs(rib.vx) + Math.abs(rib.vy));

        const follow = clamp(0.32 * frameScale, 0.08, 0.72);
        for (let i = 1; i < points; i++) {
          const dx = rib.x[i - 1] - rib.x[i];
          const dy = rib.y[i - 1] - rib.y[i];
          rib.x[i] += dx * follow;
          rib.y[i] += dy * follow;
          maxEnergy = Math.max(maxEnergy, Math.abs(dx) + Math.abs(dy));
        }
      }

      ctx!.clearRect(0, 0, viewportWidth, viewportHeight);

      // Sleep rAF automatically once cursor is idle and ribbons have settled/faded
      if (activityAlpha <= 0.004 || (maxEnergy < 0.12 && idleMs > 650)) {
        activityAlpha = 0;
        return;
      }

      for (let r = 0; r < ribbons.length; r++) {
        drawRibbon(ribbons[r], activityAlpha);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const ensureRunning = () => {
      if (rafId === null && !document.hidden) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      targetX = event.clientX;
      targetY = event.clientY;
      lastMoveTime = performance.now();

      if (!hasMoved || activityAlpha <= 0.004) {
        hasMoved = true;
        resetRibbonPositions(targetX, targetY);
      }

      activityAlpha = 1;
      ensureRunning();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
        ctx?.clearRect(0, 0, viewportWidth, viewportHeight);
      }
    };

    const onPointerLeave = () => {
      lastMoveTime = performance.now() - 200;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", syncCanvasSize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.documentElement.addEventListener("mouseleave", onPointerLeave);

    return () => {
      stopLoop();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", syncCanvasSize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.documentElement.removeEventListener("mouseleave", onPointerLeave);
      ctx?.clearRect(0, 0, viewportWidth, viewportHeight);
    };
  }, [prefersReducedMotion, isCoarsePointer, count, points]);

  if (prefersReducedMotion || isCoarsePointer) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-30 h-full w-full",
        className
      )}
    />
  );
};

export default RibbonsCursor;
