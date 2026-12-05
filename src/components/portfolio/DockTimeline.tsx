import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/components/effects/effectUtils";

export interface DockTimelineItem {
  id: string;
  period: string;
  title: string;
  subtitle: string;
  description?: string;
  meta?: string;
}

export interface DockTimelineProps {
  items: DockTimelineItem[];
  sectionLabel: string;
}

const GAUSSIAN_SIGMA = 1.4;
const MAX_SCALE_BOOST = 1.15;
const ACTIVE_REST_SCALE = 1.42;

function getMonogram(text: string): string {
  const words = text
    .trim()
    .split(/[\s\-–—/]+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w));
  if (words.length === 0) return "•";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function useDesktopDockLayout(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    if (typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(min-width: 680px)");
      if (mq.media === "(min-width: 680px)") {
        // Prefer matchMedia when genuinely supported; fallback to innerWidth if mocked false at default 1024px
        return mq.matches || window.innerWidth >= 680;
      }
    }
    return window.innerWidth >= 680;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(min-width: 680px)");
    const sync = () => setIsDesktop(mq.matches || window.innerWidth >= 680);
    sync();

    window.addEventListener("resize", sync, { passive: true });
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", sync);
      return () => {
        window.removeEventListener("resize", sync);
        mq.removeEventListener("change", sync);
      };
    }
    mq.addListener(sync);
    return () => {
      window.removeEventListener("resize", sync);
      mq.removeListener(sync);
    };
  }, []);

  return isDesktop;
}

const DockTimeline = ({ items, sectionLabel }: DockTimelineProps) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const isDesktop = useDesktopDockLayout();

  const [activeIndex, setActiveIndex] = useState(0);
  const safeActiveIndex =
    items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;

  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tickBarRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const magnifyCenterRef = useRef<number | null>(null);
  const currentScalesRef = useRef<number[]>([]);
  const rafIdRef = useRef<number | null>(null);

  const stateRef = useRef({
    activeIndex: safeActiveIndex,
    itemCount: items.length,
    isDesktop,
    prefersReducedMotion,
  });
  stateRef.current = {
    activeIndex: safeActiveIndex,
    itemCount: items.length,
    isDesktop,
    prefersReducedMotion,
  };

  const applyScaleToBar = (
    bar: HTMLSpanElement | null,
    scale: number,
    verticalRail: boolean
  ) => {
    if (!bar) return;
    bar.style.transform = verticalRail
      ? `scaleX(${scale.toFixed(4)})`
      : `scaleY(${scale.toFixed(4)})`;
  };

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const triggerDockAnimation = useCallback(() => {
    const { prefersReducedMotion: reduced, itemCount } = stateRef.current;
    if (reduced || itemCount === 0 || typeof window === "undefined") {
      return;
    }
    if (rafIdRef.current !== null) return;

    let lastTime = performance.now();

    const step = (now: number) => {
      rafIdRef.current = null;
      const cfg = stateRef.current;
      if (cfg.prefersReducedMotion || cfg.itemCount === 0) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      const alpha = 1 - Math.exp(-16 * dt);

      const focal = magnifyCenterRef.current;
      let anyMoving = false;

      for (let i = 0; i < cfg.itemCount; i++) {
        const current = currentScalesRef.current[i] ?? 1;
        let target = i === cfg.activeIndex ? ACTIVE_REST_SCALE : 1;

        if (focal !== null) {
          const d = i - focal;
          const gaussian = Math.exp(
            -(d * d) / (2 * GAUSSIAN_SIGMA * GAUSSIAN_SIGMA)
          );
          target = 1 + gaussian * MAX_SCALE_BOOST;
        }

        const next = current + (target - current) * alpha;
        if (Math.abs(target - next) > 0.003) {
          anyMoving = true;
          currentScalesRef.current[i] = next;
        } else {
          currentScalesRef.current[i] = target;
        }

        applyScaleToBar(
          tickBarRefs.current[i],
          currentScalesRef.current[i],
          cfg.isDesktop
        );
      }

      if (anyMoving) {
        rafIdRef.current = window.requestAnimationFrame(step);
      }
    };

    rafIdRef.current = window.requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    currentScalesRef.current = Array.from({ length: items.length }, (_, i) =>
      i === stateRef.current.activeIndex && !prefersReducedMotion
        ? ACTIVE_REST_SCALE
        : 1
    );

    if (prefersReducedMotion) {
      stopLoop();
      for (let i = 0; i < items.length; i++) {
        if (tickBarRefs.current[i]) {
          tickBarRefs.current[i]!.style.transform = "";
        }
      }
      return;
    }

    for (let i = 0; i < items.length; i++) {
      applyScaleToBar(
        tickBarRefs.current[i],
        currentScalesRef.current[i],
        isDesktop
      );
    }

    return () => stopLoop();
  }, [items.length, isDesktop, prefersReducedMotion, stopLoop]);

  useEffect(() => {
    if (!prefersReducedMotion) {
      triggerDockAnimation();
    }
  }, [safeActiveIndex, prefersReducedMotion, triggerDockAnimation]);

  useEffect(() => {
    return () => stopLoop();
  }, [stopLoop]);

  if (!items || items.length === 0) return null;

  const activeItem = items[safeActiveIndex];
  const progress = (safeActiveIndex + 1) / items.length;
  const indexLabel = `${String(safeActiveIndex + 1).padStart(2, "0")} / ${String(
    items.length
  ).padStart(2, "0")}`;

  const selectStep = (index: number, focusTarget = false) => {
    const clampedIndex = (index + items.length) % items.length;
    setActiveIndex(clampedIndex);
    magnifyCenterRef.current = prefersReducedMotion ? null : clampedIndex;
    if (focusTarget) {
      buttonRefs.current[clampedIndex]?.focus();
    }
    if (!prefersReducedMotion) {
      triggerDockAnimation();
    }
  };

  const handleRailBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      magnifyCenterRef.current = null;
      if (!prefersReducedMotion) {
        triggerDockAnimation();
      }
    }
  };

  const handleRailLeave = () => {
    magnifyCenterRef.current = null;
    if (!prefersReducedMotion) {
      triggerDockAnimation();
    }
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    switch (e.key) {
      case "ArrowDown":
      case "ArrowRight":
        e.preventDefault();
        selectStep(index + 1, true);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        e.preventDefault();
        selectStep(index - 1, true);
        break;
      case "Home":
        e.preventDefault();
        selectStep(0, true);
        break;
      case "End":
        e.preventDefault();
        selectStep(items.length - 1, true);
        break;
      case "Enter":
        e.preventDefault();
        selectStep(index, false);
        break;
      default:
        break;
    }
  };

  return (
    <div
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      className="flex flex-col min-[680px]:grid min-[680px]:grid-cols-[220px,1fr] gap-6 min-[680px]:gap-10 items-stretch"
    >
      {/* Dock Tick Rail: top on <680px, left on >=680px */}
      <div
        role="group"
        aria-label={`${sectionLabel} timeline steps`}
        onPointerLeave={prefersReducedMotion ? undefined : handleRailLeave}
        onBlur={prefersReducedMotion ? undefined : handleRailBlur}
        className={cn(
          "flex flex-row flex-wrap items-end gap-2 min-[680px]:flex-col min-[680px]:items-stretch min-[680px]:gap-1.5",
          prefersReducedMotion && "min-[680px]:gap-2"
        )}
      >
        {items.map((item, idx) => {
          const isActive = idx === safeActiveIndex;
          const stepLabel = `${item.period} — ${item.title} at ${item.subtitle}`;

          return (
            <button
              key={item.id}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              aria-label={stepLabel}
              aria-current={isActive ? "step" : undefined}
              data-active={isActive ? "true" : "false"}
              onClick={() => selectStep(idx, false)}
              onPointerEnter={
                prefersReducedMotion
                  ? undefined
                  : () => {
                      magnifyCenterRef.current = idx;
                      setActiveIndex(idx);
                      triggerDockAnimation();
                    }
              }
              onFocus={
                prefersReducedMotion
                  ? undefined
                  : () => {
                      magnifyCenterRef.current = idx;
                      setActiveIndex(idx);
                      triggerDockAnimation();
                    }
              }
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={cn(
                "group relative flex items-center justify-center min-[680px]:justify-start gap-3 rounded-md transition-colors",
                "min-w-9 min-h-9 px-2 py-1.5 min-[680px]:w-full min-[680px]:px-2.5 min-[680px]:py-2",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                isActive
                  ? "bg-secondary/80 text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
              )}
            >
              {/* Tick lane: fixed container prevents layout thrash while bar scales */}
              <span
                aria-hidden="true"
                className="flex h-6 w-4 items-end justify-center min-[680px]:h-4 min-[680px]:w-11 min-[680px]:items-center min-[680px]:justify-start shrink-0"
              >
                <span
                  ref={(el) => {
                    tickBarRefs.current[idx] = el;
                  }}
                  className={cn(
                    "block rounded-full origin-bottom min-[680px]:origin-left",
                    "w-[3px] h-3.5 min-[680px]:h-[3px] min-[680px]:w-5",
                    isActive
                      ? "bg-primary"
                      : "bg-muted-foreground/45 group-hover:bg-primary/80"
                  )}
                />
              </span>

              <span className="hidden min-[680px]:block text-xs font-mono tabular-nums truncate text-left">
                {item.period}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Preview Card */}
      <article
        aria-label={`Selected ${sectionLabel} entry`}
        className="editorial-surface p-6 md:p-8 flex flex-col justify-between gap-6 min-h-[250px]"
      >
        <div>
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                aria-hidden="true"
                className="size-11 rounded-full bg-primary/15 border border-primary/30 text-primary font-heading font-bold text-sm flex items-center justify-center shrink-0"
              >
                {getMonogram(activeItem.subtitle || activeItem.title)}
              </div>
              <div className="min-w-0">
                <h3 className="font-heading font-semibold text-lg text-foreground leading-snug">
                  {activeItem.title}
                </h3>
                <p className="text-sm text-primary font-medium mt-0.5 truncate">
                  {activeItem.subtitle}
                </p>
              </div>
            </div>

            <span className="font-mono text-xs tabular-nums px-2.5 py-1 rounded bg-secondary border border-border text-muted-foreground shrink-0">
              {indexLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="inline-flex items-center font-mono text-xs tabular-nums px-2.5 py-0.5 rounded bg-secondary/70 border border-border text-foreground">
              {activeItem.period}
            </span>
            {activeItem.meta && (
              <span className="inline-flex items-center font-mono text-xs px-2.5 py-0.5 rounded bg-secondary/40 border border-border text-muted-foreground">
                {activeItem.meta}
              </span>
            )}
          </div>

          {activeItem.description && (
            <p className="text-sm md:text-base text-muted-foreground leading-relaxed max-w-[62ch]">
              {activeItem.description}
            </p>
          )}
        </div>

        {/* Compositor scaleX progress bar */}
        <div
          aria-hidden="true"
          className="h-1 w-full rounded-full bg-secondary overflow-hidden"
        >
          <div
            className={cn(
              "h-full w-full bg-primary origin-left",
              !prefersReducedMotion && "transition-transform duration-200 ease-out"
            )}
            style={{ transform: `scaleX(${progress.toFixed(4)})` }}
          />
        </div>
      </article>
    </div>
  );
};

export default DockTimeline;
