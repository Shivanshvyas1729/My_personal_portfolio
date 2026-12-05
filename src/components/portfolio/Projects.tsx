import { useEffect, useRef, useState } from "react";
import { getFeaturedProjects, portfolioData as initialData } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import ProjectCard from "./ProjectCard";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { clamp, usePrefersReducedMotion } from "@/components/effects/effectUtils";

function getIsDesktopViewport(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof window.matchMedia === "function") {
    const maxMq = window.matchMedia("(max-width: 767px)");
    if (maxMq.media === "(max-width: 767px)" && maxMq.matches) {
      return false;
    }
  }
  return window.innerWidth >= 768;
}

function useDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => getIsDesktopViewport());

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => setIsDesktop(getIsDesktopViewport());
    sync();

    window.addEventListener("resize", sync, { passive: true });
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 767px)")
        : null;

    if (mq) {
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", sync);
      } else {
        mq.addListener(sync);
      }
    }

    return () => {
      window.removeEventListener("resize", sync);
      if (mq) {
        if (typeof mq.removeEventListener === "function") {
          mq.removeEventListener("change", sync);
        } else {
          mq.removeListener(sync);
        }
      }
    };
  }, []);

  return isDesktop;
}

const Projects = () => {
  const navigate = useNavigate();
  const currentData = useCMSData((d) => d) || initialData;
  const settings = useCMSData((d) => d.settings);
  const featured = getFeaturedProjects(currentData);

  const projectsLayout = settings?.projectsLayout || "grid";
  const prefersReducedMotion = usePrefersReducedMotion();
  const isDesktopViewport = useDesktopViewport();

  const useStackingDeck =
    projectsLayout === "stacking-cards" &&
    !prefersReducedMotion &&
    isDesktopViewport;
  const useHorizontalRail =
    projectsLayout === "horizontal-rail" &&
    !prefersReducedMotion &&
    isDesktopViewport;

  const railWrapperRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const [railMetrics, setRailMetrics] = useState({
    overflowWidth: 0,
    stageHeight: 0,
  });
  const railMetricsRef = useRef(railMetrics);
  railMetricsRef.current = railMetrics;

  // Measure horizontal track overflow ONLY on resize / item count change
  useEffect(() => {
    if (!useHorizontalRail || typeof window === "undefined") {
      setRailMetrics({ overflowWidth: 0, stageHeight: 0 });
      if (trackRef.current) trackRef.current.style.transform = "";
      if (progressBarRef.current) progressBarRef.current.style.transform = "scaleX(0)";
      return;
    }

    const stageEl = stageRef.current;
    const trackEl = trackRef.current;
    if (!stageEl || !trackEl) return;

    const measure = () => {
      const nextOverflow = Math.max(0, trackEl.scrollWidth - stageEl.clientWidth);
      const nextStageHeight = stageEl.offsetHeight;
      setRailMetrics((prev) =>
        prev.overflowWidth === nextOverflow && prev.stageHeight === nextStageHeight
          ? prev
          : { overflowWidth: nextOverflow, stageHeight: nextStageHeight }
      );
    };

    measure();

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(stageEl);
    resizeObserver?.observe(trackEl);

    return () => {
      resizeObserver?.disconnect();
    };
  }, [useHorizontalRail, featured.length]);

  // Translate horizontal rail on scroll while section is visible
  useEffect(() => {
    const wrapperEl = railWrapperRef.current;
    const trackEl = trackRef.current;
    if (!useHorizontalRail || !wrapperEl || !trackEl || typeof window === "undefined") {
      return;
    }

    let rafId: number | null = null;
    let isListening = false;

    const syncRailScroll = () => {
      rafId = null;
      const overflow = railMetricsRef.current.overflowWidth;
      const runway = overflow > 0 ? Math.max(overflow, 560) : 0;
      const rect = wrapperEl.getBoundingClientRect();
      const progress = runway > 0 ? clamp((80 - rect.top) / runway, 0, 1) : 0;

      trackEl.style.transform = `translate3d(${(-progress * overflow).toFixed(1)}px, 0, 0)`;
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
    };

    const scheduleSync = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(syncRailScroll);
      }
    };

    const startListening = () => {
      if (!isListening) {
        window.addEventListener("scroll", scheduleSync, { passive: true });
        isListening = true;
      }
    };

    const stopListening = () => {
      if (isListening) {
        window.removeEventListener("scroll", scheduleSync);
        isListening = false;
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              if (entry?.isIntersecting) {
                startListening();
                scheduleSync();
              } else {
                stopListening();
              }
            },
            { rootMargin: "120px 0px", threshold: 0 }
          )
        : null;

    observer?.observe(wrapperEl);
    startListening();
    syncRailScroll();

    return () => {
      stopListening();
      observer?.disconnect();
    };
  }, [useHorizontalRail, railMetrics.overflowWidth]);

  if (!featured || featured.length === 0) {
    return (
      <section id="projects" className="section-padding border-b border-border">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground mb-4">
            Selected Work
          </h2>
          <div className="editorial-surface p-10 max-w-xl">
            <p className="text-foreground font-medium mb-2">No featured projects selected.</p>
            <p className="text-sm text-muted-foreground mb-5">
              Browse the full project archive to explore all engineering work.
            </p>
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground font-medium text-sm rounded-md hover:bg-primary/90 transition-colors"
            >
              View All Projects <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="projects"
      data-projects-layout={projectsLayout}
      className="section-padding border-b border-border"
    >
      <div className="container mx-auto max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 md:mb-10 gap-3 md:gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground">
              Selected Work
            </h2>
            <p className="text-muted-foreground text-sm md:text-base mt-2 max-w-[55ch]">
              Production AI systems, behavioral agents, and machine learning pipelines with measured benchmarks.
            </p>
          </div>

          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:text-primary transition-colors shrink-0"
          >
            All projects ({currentData.projects?.length || featured.length})
            <ArrowRight size={15} />
          </Link>
        </div>

        {useHorizontalRail ? (
          <div
            ref={railWrapperRef}
            data-testid="projects-horizontal-rail"
            style={{
              minHeight:
                railMetrics.overflowWidth > 0
                  ? `${railMetrics.stageHeight + Math.max(railMetrics.overflowWidth, 560)}px`
                  : undefined,
            }}
          >
            <div ref={stageRef} className="md:sticky md:top-20 overflow-hidden py-2">
              <div ref={trackRef} className="flex gap-5 items-stretch px-0.5">
                {featured.map((p, i) => (
                  <div
                    key={p.id}
                    className="w-[min(78vw,380px)] shrink-0 flex"
                  >
                    <div className="w-full">
                      <ProjectCard
                        project={p}
                        index={i}
                        onClick={() => navigate(`/project/${p.id}`)}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center gap-4">
                <div
                  aria-hidden="true"
                  className="h-1 flex-1 rounded-full bg-secondary overflow-hidden"
                >
                  <div
                    ref={progressBarRef}
                    data-testid="projects-rail-progress"
                    className="h-full w-full bg-primary origin-left"
                    style={{ transform: "scaleX(0)" }}
                  />
                </div>
                {railMetrics.overflowWidth > 0 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Scroll projects left"
                      onClick={() => window.scrollBy({ top: -320, behavior: "smooth" })}
                      className="size-8 rounded-md border border-border bg-card text-foreground hover:bg-secondary flex items-center justify-center transition-colors"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label="Scroll projects right"
                      onClick={() => window.scrollBy({ top: 320, behavior: "smooth" })}
                      className="size-8 rounded-md border border-border bg-card text-foreground hover:bg-secondary flex items-center justify-center transition-colors"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : useStackingDeck ? (
          <div
            data-testid="projects-stacking-cards"
            className="max-w-4xl mx-auto space-y-8 pb-6"
          >
            {featured.map((p, i) => (
              <div
                key={p.id}
                data-stacking-card="true"
                className="md:sticky bg-card rounded-[var(--radius)]"
                style={{
                  top: `calc(5.5rem + ${i} * 1.25rem)`,
                  zIndex: i + 1,
                }}
              >
                <ProjectCard
                  project={p}
                  index={i}
                  onClick={() => navigate(`/project/${p.id}`)}
                />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div
              data-testid="projects-grid"
              className="flex overflow-x-auto snap-x snap-mandatory gap-4 -mx-4 px-4 pb-2 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 md:gap-6"
            >
              {featured.map((p, i) => (
                <div
                  key={p.id}
                  className="w-[84vw] max-w-[340px] shrink-0 snap-center md:w-auto md:max-w-none md:shrink flex"
                >
                  <div className="w-full">
                    <ProjectCard
                      project={p}
                      index={i}
                      onClick={() => navigate(`/project/${p.id}`)}
                    />
                  </div>
                </div>
              ))}
            </div>
            {featured.length > 1 && (
              <p className="mt-2 text-[11px] font-mono text-muted-foreground md:hidden">
                Swipe horizontally to browse &rarr;
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export default Projects;
