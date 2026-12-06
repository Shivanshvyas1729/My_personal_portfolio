import { useEffect, useRef } from "react";
import { portfolioData as initialData, resolveEffectiveThemeSettings } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import { ArrowRight, MapPin } from "lucide-react";
import defaultProfileImg from "@/assets/profile-placeholder.jpg";
import { getPreviewUrl } from "@/components/cms/FormHelpers";
import EffectsStage from "@/components/effects/EffectsStage";
import BlobPortraitHero from "./BlobPortraitHero";
import { clamp, usePrefersReducedMotion } from "@/components/effects/effectUtils";

const Hero = () => {
  const hero = useCMSData((d) => d.hero) || initialData.hero;
  const personal = useCMSData((d) => d.personal) || initialData.personal;
  const stats = useCMSData((d) => d.stats) || initialData.stats;
  const settings = useCMSData((d) => d.settings);
  const prefersReducedMotion = usePrefersReducedMotion();

  const heroLayout = settings?.heroLayout || "editorial";
  const heroBackgroundEffect = settings?.heroBackgroundEffect || "none";
  const effectiveTheme = resolveEffectiveThemeSettings(settings);
  const isHandDrawn = effectiveTheme.preset === "hand-drawn";

  const sectionRef = useRef<HTMLElement | null>(null);
  const copyParallaxRef = useRef<HTMLDivElement | null>(null);
  const portraitParallaxRef = useRef<HTMLDivElement | null>(null);

  const rawHeadline = hero?.headline || initialData.hero.headline;
  const headlineText = Array.isArray(rawHeadline)
    ? rawHeadline.join(" ")
    : String(rawHeadline);
  // Clean any legacy trailing ellipsis from CMS overrides
  const cleanHeadline = headlineText.replace(/\.{3,}$/, "").trim();

  const rawDesc = hero?.description || initialData.hero.description;
  const cleanDescription = rawDesc.endsWith("...")
    ? "I design and deploy low-latency voice agents, retrieval-augmented generation pipelines, and scalable FastAPI services."
    : rawDesc;

  const profileUrl = (() => {
    const url = getPreviewUrl(personal?.profileImage);
    if (!url || url.includes("profile-placeholder")) return defaultProfileImg;
    return url;
  })();

  const secondaryPortraitUrl = getPreviewUrl(settings?.heroSecondaryImage);
  const portraitObjectPosition =
    (personal?.profileImage as { objectPosition?: string } | undefined)
      ?.objectPosition || "50% 25%";
  const displayName = personal?.name || initialData.personal.name;

  // Bounded poster-parallax headline size responsive to character count
  const charCount = clamp(cleanHeadline.length, 18, 72);
  const ratio = (charCount - 18) / 54;
  const posterFontSize = `clamp(${(2.75 - ratio * 0.75).toFixed(2)}rem, ${(
    6.2 -
    ratio * 1.9
  ).toFixed(2)}vw, ${(4.75 - ratio * 1.15).toFixed(2)}rem)`;

  // Compositor scroll parallax for poster-parallax mode, gated by visibility & reduced motion
  useEffect(() => {
    const section = sectionRef.current;
    const copyEl = copyParallaxRef.current;
    const portraitEl = portraitParallaxRef.current;

    const resetTransforms = () => {
      if (copyEl) copyEl.style.transform = "";
      if (portraitEl) portraitEl.style.transform = "";
    };

    if (
      heroLayout !== "poster-parallax" ||
      prefersReducedMotion ||
      !section ||
      typeof window === "undefined"
    ) {
      resetTransforms();
      return;
    }

    let rafId: number | null = null;
    let isIntersecting = true;
    let isListening = false;

    const applyParallax = () => {
      rafId = null;
      if (window.innerWidth < 768) {
        resetTransforms();
        return;
      }

      const rect = section.getBoundingClientRect();
      const scrollProgress = clamp(-rect.top, -160, 460);
      const depthRatio = clamp((scrollProgress + 160) / 620, 0, 1);
      const copyY = clamp(scrollProgress * -0.14, -44, 24);
      const portraitY = clamp(scrollProgress * 0.18, -28, 56);
      const portraitScale = 1 + depthRatio * 0.035;

      if (copyEl) {
        copyEl.style.transform = `translate3d(0, ${copyY.toFixed(1)}px, 0)`;
      }
      if (portraitEl) {
        portraitEl.style.transform = `translate3d(0, ${portraitY.toFixed(1)}px, 0) scale(${portraitScale.toFixed(4)})`;
      }
    };

    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(applyParallax);
      }
    };

    const startScrollListener = () => {
      if (!isListening) {
        window.addEventListener("scroll", scheduleUpdate, { passive: true });
        window.addEventListener("resize", scheduleUpdate, { passive: true });
        isListening = true;
      }
    };

    const stopScrollListener = () => {
      if (isListening) {
        window.removeEventListener("scroll", scheduleUpdate);
        window.removeEventListener("resize", scheduleUpdate);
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
              isIntersecting = Boolean(entry?.isIntersecting);
              if (isIntersecting) {
                startScrollListener();
                scheduleUpdate();
              } else {
                stopScrollListener();
              }
            },
            { threshold: 0 }
          )
        : null;

    if (observer) {
      observer.observe(section);
    }
    startScrollListener();
    applyParallax();

    return () => {
      stopScrollListener();
      observer?.disconnect();
      resetTransforms();
    };
  }, [heroLayout, prefersReducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="home"
      data-hero-layout={heroLayout}
      className="relative overflow-hidden pt-24 pb-10 md:pt-36 md:pb-24 px-4 md:px-8 border-b border-border"
    >
      <EffectsStage
        backgroundEffect={heroBackgroundEffect}
        cursorEffect="none"
        filmGrainEnabled={false}
        accentColor={effectiveTheme.accentColor}
        intensity={settings?.effectIntensity}
        className="absolute inset-0 z-0"
      />
      {(heroBackgroundEffect === "contour" || heroBackgroundEffect === "liquid-ether") && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-background/35"
        />
      )}

      <div
        className={`container mx-auto max-w-6xl relative z-10 ${
          heroLayout === "poster-parallax"
            ? "rounded-xl border-2 border-border bg-card/75 backdrop-blur-sm p-5 sm:p-7 md:p-10 shadow-xl"
            : ""
        }`}
      >
        {heroLayout === "poster-parallax" && (
          <div className="mb-5 pb-3 border-b border-border/80 flex items-center justify-between gap-3 text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
              Poster Edition · Depth Stage
            </span>
            <span className="tabular-nums hidden sm:inline">Scroll Parallax Active</span>
          </div>
        )}
        <div className="grid md:grid-cols-[1fr,280px] lg:grid-cols-[1fr,320px] gap-6 md:gap-14 items-center">
          <div ref={copyParallaxRef} className="max-w-2xl">
            <div className="flex items-center gap-3 mb-4 md:mb-5">
              <div className="size-12 rounded-full overflow-hidden border border-border bg-card shrink-0 md:hidden">
                <img
                  src={profileUrl}
                  alt=""
                  width={48}
                  height={48}
                  style={{ objectPosition: portraitObjectPosition }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-muted-foreground font-mono">
                <span className="text-foreground font-medium">{displayName}</span>
                <span aria-hidden="true" className="text-border">
                  /
                </span>
                <span>{personal?.title || initialData.personal.title}</span>
                {(personal?.location || initialData.personal.location) && (
                  <>
                    <span aria-hidden="true" className="text-border hidden sm:inline">
                      /
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-primary" />
                      {
                        (personal?.location || initialData.personal.location).split(
                          ","
                        )[0]
                      }
                    </span>
                  </>
                )}
              </div>
            </div>

            <h1
              data-poster-font-size={
                heroLayout === "poster-parallax" ? posterFontSize : undefined
              }
              style={
                heroLayout === "poster-parallax"
                  ? {
                      fontSize: posterFontSize,
                      overflowWrap: "break-word",
                    }
                  : undefined
              }
              className={
                heroLayout === "poster-parallax"
                  ? "font-heading font-bold tracking-[-0.035em] text-foreground leading-[1.02] mb-3 md:mb-6"
                  : "text-3xl sm:text-5xl lg:text-[3.5rem] font-heading font-bold tracking-[-0.03em] text-foreground leading-[1.06] mb-3 md:mb-6"
              }
            >
              {cleanHeadline}
            </h1>

            <p className="text-muted-foreground text-sm sm:text-base md:text-lg max-w-[60ch] mb-5 md:mb-8 leading-relaxed">
              {cleanDescription}
            </p>

            <div className="flex flex-wrap items-center gap-3 mb-6 md:mb-10">
              {(hero?.ctas || initialData.hero.ctas).map((cta, i) => (
                <a
                  key={cta.label}
                  href={cta.link}
                  className={
                    i === 0
                      ? "inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors"
                      : "inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-border bg-card text-foreground font-medium text-sm hover:border-foreground/30 hover:bg-secondary transition-colors"
                  }
                >
                  {cta.label}
                  {i === 0 && <ArrowRight size={15} />}
                </a>
              ))}

              {isHandDrawn && (
                <svg
                  aria-hidden="true"
                  data-hand-drawn-pointer="true"
                  viewBox="0 0 88 40"
                  fill="none"
                  className="hidden md:block pointer-events-none h-9 w-20 text-foreground/75 shrink-0"
                >
                  <path
                    d="M82 8 C 60 2, 40 34, 10 22"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray="5 4"
                  />
                  <path
                    d="M17 16 L 8 22 L 16 29"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </div>

            <div className="pt-4 md:pt-6 border-t border-border grid grid-cols-3 sm:flex sm:flex-wrap gap-x-6 sm:gap-x-10 gap-y-3">
              <div>
                <span className="text-2xl font-heading font-bold tabular-nums text-foreground">
                  {stats?.projectsCount || initialData.stats.projectsCount}+
                </span>
                <p className="text-muted-foreground text-xs font-mono uppercase tracking-wider mt-0.5">
                  Shipped Systems
                </p>
              </div>
              <div>
                <span className="text-2xl font-heading font-bold tabular-nums text-foreground">
                  &lt; 800ms
                </span>
                <p className="text-muted-foreground text-xs font-mono uppercase tracking-wider mt-0.5">
                  Voice RAG SLA
                </p>
              </div>
              <div>
                <span className="text-2xl font-heading font-bold tabular-nums text-foreground">
                  {stats?.experienceCount || initialData.stats.experienceCount}+ yr
                </span>
                <p className="text-muted-foreground text-xs font-mono uppercase tracking-wider mt-0.5">
                  Applied ML &amp; Engineering
                </p>
              </div>
            </div>
          </div>

          {/* Portrait Column (inline avatar shown above on < md) */}
          <div
            ref={portraitParallaxRef}
            className={`hidden md:block md:order-last md:w-full will-change-transform ${
              heroLayout === "poster-parallax"
                ? "p-2 rounded-xl border border-border/80 bg-background/80 shadow-lg"
                : ""
            }`}
          >
            {heroLayout === "blob-reveal" ? (
              <BlobPortraitHero
                primaryUrl={profileUrl}
                secondaryUrl={secondaryPortraitUrl || undefined}
                name={displayName}
                objectPosition={portraitObjectPosition}
              />
            ) : (
              <div className="relative aspect-[4/5] rounded-lg overflow-hidden border border-border bg-card">
                <img
                  src={profileUrl}
                  alt={displayName}
                  width={320}
                  height={400}
                  style={{ objectPosition: portraitObjectPosition }}
                  className="w-full h-full object-cover grayscale-[35%] contrast-[1.04] hover:grayscale-0 transition-all duration-300"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10 bg-gradient-to-t from-background/45 via-transparent to-transparent"
                />
              </div>
            )}
            <p className="mt-2.5 text-[11px] font-mono text-muted-foreground tracking-wide hidden md:block">
              {displayName} · AI Engineering
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
