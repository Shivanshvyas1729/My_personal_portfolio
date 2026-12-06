import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  clamp,
  useCoarsePointer,
  usePrefersReducedMotion,
} from "@/components/effects/effectUtils";

export interface BlobPortraitHeroProps {
  primaryUrl: string;
  secondaryUrl?: string;
  name: string;
  objectPosition?: string;
  className?: string;
}

interface TrailNode {
  x: number;
  y: number;
  r: number;
}

const DROPLET_SCALES = [0.38, 0.25, 0.16] as const;
const BASE_BLOB_RADIUS = 0.22;
const IDLE_BLOB_RADIUS = 0.145;
const WAVE_OFFSET_PX = 14;

/**
 * Builds a closed smooth cubic-Bezier path around (cx, cy) in objectBoundingBox
 * coordinates, compensating vertical scale for the 4:5 portrait frame.
 */
function buildOrganicBlobPath(
  cx: number,
  cy: number,
  radius: number,
  vx: number,
  vy: number,
  phase: number
): string {
  if (radius <= 0.002) {
    return "M 0 0";
  }

  const pointCount = 10;
  const rx = radius;
  const ry = radius * 0.8;
  const speed = Math.hypot(vx, vy);
  const moveAngle = Math.atan2(vy, vx);
  const stretchStrength = Math.min(0.32, speed * 10);

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < pointCount; i++) {
    const theta = (i / pointCount) * Math.PI * 2;
    const harmonic =
      1 +
      0.065 * Math.sin(3 * theta + phase * 2.1) +
      0.04 * Math.cos(2 * theta - phase * 1.4);
    const align = Math.cos(theta - moveAngle);
    const stretch =
      1 + stretchStrength * (align > 0 ? align * 0.85 : -align * 0.3);

    pts.push({
      x: cx + Math.cos(theta) * rx * harmonic * stretch,
      y: cy + Math.sin(theta) * ry * harmonic * stretch,
    });
  }

  let d = `M ${pts[0].x.toFixed(4)} ${pts[0].y.toFixed(4)}`;
  for (let i = 0; i < pointCount; i++) {
    const p0 = pts[(i - 1 + pointCount) % pointCount];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pointCount];
    const p3 = pts[(i + 2) % pointCount];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(4)} ${cp1y.toFixed(4)}, ${cp2x.toFixed(4)} ${cp2y.toFixed(4)}, ${p2.x.toFixed(4)} ${p2.y.toFixed(4)}`;
  }

  return `${d} Z`;
}

const BlobPortraitHero = ({
  primaryUrl,
  secondaryUrl,
  name,
  objectPosition = "50% 25%",
  className,
}: BlobPortraitHeroProps) => {
  const rawId = useId();
  const clipId = `blob-portrait-clip-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const prefersReducedMotion = usePrefersReducedMotion();
  const isCoarsePointer = useCoarsePointer();
  const interactive = !prefersReducedMotion && !isCoarsePointer;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const wavesRef = useRef<SVGSVGElement | null>(null);
  const blobPathRef = useRef<SVGPathElement | null>(null);
  const outlinePathRef = useRef<SVGPathElement | null>(null);
  const dropletRefs = useRef<Array<SVGEllipseElement | null>>([]);
  const rectRef = useRef<DOMRect | null>(null);

  const rafIdRef = useRef<number | null>(null);
  const pointerInsideRef = useRef<boolean>(false);
  const targetRef = useRef({ x: 0.72, y: 0.36, radius: IDLE_BLOB_RADIUS, waveX: 0, waveY: 0 });
  const currentRef = useRef({
    x: 0.72,
    y: 0.36,
    vx: 0,
    vy: 0,
    radius: IDLE_BLOB_RADIUS,
    waveX: 0,
    waveY: 0,
    phase: 0.9,
  });
  const trailRef = useRef<TrailNode[]>([
    { x: 0.72, y: 0.36, r: 0 },
    { x: 0.72, y: 0.36, r: 0 },
    { x: 0.72, y: 0.36, r: 0 },
  ]);

  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;

  const stopLoop = () => {
    if (rafIdRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };

  const applyBlobPath = (d: string) => {
    if (blobPathRef.current) {
      blobPathRef.current.setAttribute("d", d);
    }
    if (outlinePathRef.current) {
      outlinePathRef.current.setAttribute("d", d);
    }
  };

  const resetVisuals = () => {
    if (wavesRef.current) {
      wavesRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
    if (interactive) {
      applyBlobPath(buildOrganicBlobPath(0.72, 0.36, IDLE_BLOB_RADIUS, 0.014, -0.01, 0.9));
    } else {
      applyBlobPath("M 0 0");
    }
    dropletRefs.current.forEach((node) => {
      if (node) {
        node.setAttribute("rx", "0");
        node.setAttribute("ry", "0");
      }
    });
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!interactive || !container || typeof window === "undefined") {
      stopLoop();
      pointerInsideRef.current = false;
      resetVisuals();
      return;
    }

    resetVisuals();

    const updateRect = () => {
      if (containerRef.current) {
        rectRef.current = containerRef.current.getBoundingClientRect();
      }
    };
    updateRect();

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateRect)
        : null;
    resizeObserver?.observe(container);

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      stopLoop();
      resizeObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [interactive]);

  const startLoop = () => {
    if (
      !interactiveRef.current ||
      rafIdRef.current !== null ||
      typeof window === "undefined" ||
      document.hidden
    ) {
      return;
    }

    let lastTime = performance.now();

    const step = (now: number) => {
      rafIdRef.current = null;
      if (!interactiveRef.current || document.hidden) {
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      const posAlpha = 1 - Math.exp(-15 * dt);
      const radAlpha = 1 - Math.exp(-12 * dt);
      const waveAlpha = 1 - Math.exp(-10 * dt);

      const target = targetRef.current;
      const curr = currentRef.current;

      const prevX = curr.x;
      const prevY = curr.y;

      curr.x += (target.x - curr.x) * posAlpha;
      curr.y += (target.y - curr.y) * posAlpha;
      curr.radius += (target.radius - curr.radius) * radAlpha;
      curr.waveX += (target.waveX - curr.waveX) * waveAlpha;
      curr.waveY += (target.waveY - curr.waveY) * waveAlpha;
      curr.phase += dt * 2.4;

      const dx = curr.x - prevX;
      const dy = curr.y - prevY;
      curr.vx = curr.vx * 0.76 + dx * 0.24;
      curr.vy = curr.vy * 0.76 + dy * 0.24;

      const speed = Math.hypot(curr.vx, curr.vy);
      const trail = trailRef.current;
      let maxDropletR = 0;

      for (let i = 0; i < trail.length; i++) {
        const leader = i === 0 ? curr : trail[i - 1];
        const followAlpha = 1 - Math.exp(-(11 - i * 2) * dt);
        trail[i].x += (leader.x - trail[i].x) * followAlpha;
        trail[i].y += (leader.y - trail[i].y) * followAlpha;

        const targetDropletR =
          curr.radius * DROPLET_SCALES[i] * clamp(speed * 22, 0, 1);
        trail[i].r += (targetDropletR - trail[i].r) * (1 - Math.exp(-10 * dt));
        if (trail[i].r > maxDropletR) maxDropletR = trail[i].r;

        const node = dropletRefs.current[i];
        if (node) {
          node.setAttribute("cx", trail[i].x.toFixed(4));
          node.setAttribute("cy", trail[i].y.toFixed(4));
          node.setAttribute("rx", trail[i].r.toFixed(4));
          node.setAttribute("ry", (trail[i].r * 0.8).toFixed(4));
        }
      }

      if (wavesRef.current) {
        wavesRef.current.style.transform = `translate3d(${curr.waveX.toFixed(2)}px, ${curr.waveY.toFixed(2)}px, 0)`;
      }

      applyBlobPath(
        buildOrganicBlobPath(
          curr.x,
          curr.y,
          curr.radius,
          curr.vx,
          curr.vy,
          curr.phase
        )
      );

      const posSettled =
        Math.hypot(target.x - curr.x, target.y - curr.y) < 0.0005;
      const radSettled = Math.abs(target.radius - curr.radius) < 0.0008;
      const waveSettled =
        Math.abs(target.waveX - curr.waveX) < 0.04 &&
        Math.abs(target.waveY - curr.waveY) < 0.04;
      const dropletsSettled = maxDropletR < 0.001;
      const velSettled = speed < 0.0002;

      if (
        posSettled &&
        radSettled &&
        waveSettled &&
        dropletsSettled &&
        velSettled
      ) {
        if (!pointerInsideRef.current) {
          curr.x = 0.72;
          curr.y = 0.36;
          curr.radius = IDLE_BLOB_RADIUS;
          curr.waveX = 0;
          curr.waveY = 0;
          resetVisuals();
        }
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(step);
    };

    rafIdRef.current = window.requestAnimationFrame(step);
  };

  const updatePointerTarget = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    rectRef.current = rect;
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = clamp((clientX - rect.left) / rect.width, 0, 1);
    const ny = clamp((clientY - rect.top) / rect.height, 0, 1);

    targetRef.current = {
      x: nx,
      y: ny,
      radius: BASE_BLOB_RADIUS,
      waveX: (0.5 - nx) * WAVE_OFFSET_PX,
      waveY: (0.5 - ny) * WAVE_OFFSET_PX,
    };
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveRef.current) return;
    pointerInsideRef.current = true;
    updatePointerTarget(e.clientX, e.clientY);
    if (currentRef.current.radius < 0.01) {
      currentRef.current.x = targetRef.current.x;
      currentRef.current.y = targetRef.current.y;
      trailRef.current.forEach((node) => {
        node.x = targetRef.current.x;
        node.y = targetRef.current.y;
      });
    }
    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveRef.current) return;
    pointerInsideRef.current = true;
    updatePointerTarget(e.clientX, e.clientY);
    startLoop();
  };

  const handlePointerLeave = () => {
    if (!interactiveRef.current) return;
    pointerInsideRef.current = false;
    targetRef.current = {
      x: 0.72,
      y: 0.36,
      radius: IDLE_BLOB_RADIUS,
      waveX: 0,
      waveY: 0,
    };
    startLoop();
  };

  const revealSrc = secondaryUrl || primaryUrl;

  return (
    <div
      ref={containerRef}
      data-blob-interactive={interactive ? "true" : "false"}
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      onPointerEnter={interactive ? handlePointerEnter : undefined}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerLeave={interactive ? handlePointerLeave : undefined}
      className={cn(
        "relative aspect-[4/5] rounded-lg overflow-hidden border border-border bg-card p-2 select-none",
        interactive && "cursor-crosshair",
        className
      )}
    >
      {/* Subtle mouse-reactive background SVG contour wave lines */}
      <svg
        ref={wavesRef}
        aria-hidden="true"
        viewBox="0 0 320 400"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -inset-4 h-[calc(100%+2rem)] w-[calc(100%+2rem)] text-primary/25"
      >
        <path
          d="M-10 45 Q 80 15, 165 48 T 330 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <path
          d="M-10 115 Q 90 85, 175 118 T 330 110"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path
          d="M-10 195 Q 85 165, 170 200 T 330 190"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <path
          d="M-10 278 Q 95 248, 180 282 T 330 272"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path
          d="M-10 355 Q 80 330, 165 360 T 330 350"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        />
      </svg>

      {interactive && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute h-0 w-0 overflow-hidden"
          width="0"
          height="0"
        >
          <defs>
            <clipPath id={clipId} clipPathUnits="objectBoundingBox">
              <path ref={blobPathRef} d="M 0 0" />
              {[0, 1, 2].map((idx) => (
                <ellipse
                  key={idx}
                  ref={(el) => {
                    dropletRefs.current[idx] = el;
                  }}
                  cx="0.72"
                  cy="0.36"
                  rx="0"
                  ry="0"
                />
              ))}
            </clipPath>
          </defs>
        </svg>
      )}

      <div
        className={cn(
          "relative h-full w-full overflow-hidden bg-secondary/40",
          interactive ? "rounded-[calc(var(--radius)-2px)]" : "rounded-[42%_58%_54%_46%/38%_44%_56%_62%]"
        )}
      >
        <img
          src={primaryUrl}
          alt={name}
          width={320}
          height={400}
          style={{ objectPosition }}
          className="h-full w-full object-cover"
        />

        {interactive && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              clipPath: `url(#${clipId})`,
              WebkitClipPath: `url(#${clipId})`,
            }}
          >
            <img
              src={revealSrc}
              alt=""
              width={320}
              height={400}
              style={{ objectPosition }}
              className={cn(
                "h-full w-full object-cover transition-transform duration-200",
                !secondaryUrl && "invert contrast-125 grayscale"
              )}
            />
          </div>
        )}

        {interactive && (
          <svg
            aria-hidden="true"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full text-primary/75"
          >
            <path
              ref={outlinePathRef}
              d="M 0 0"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.008"
            />
          </svg>
        )}

        {interactive && (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded bg-background/85 backdrop-blur-sm border border-border text-[9px] font-mono uppercase tracking-wider text-foreground">
            Move Cursor · Blob Reveal
          </span>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10 bg-gradient-to-t from-background/35 via-transparent to-transparent"
        />
      </div>
    </div>
  );
};

export default BlobPortraitHero;
