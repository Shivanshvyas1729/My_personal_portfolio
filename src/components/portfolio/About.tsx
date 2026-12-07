import { useEffect, useRef, useState } from "react";
import { portfolioData as initialData, hasContent } from "@/data/portfolioData";
import { useEffectiveTheme } from "@/hooks/useEffectiveTheme";
import { useCMSData } from "@/context/CMSContext";
import { usePrefersReducedMotion } from "@/components/effects/effectUtils";
import { cn } from "@/lib/utils";

const About = () => {
  const about = useCMSData((d) => d.about) || initialData.about;
  const settings = useCMSData((d) => d.settings);
  const certifications = about?.certifications || initialData.about.certifications;
  const statementText = about?.description || initialData.about.description;

  const aboutLayout = settings?.aboutLayout || "editorial";
  const isHandDrawn = useEffectiveTheme(settings).preset === "hand-drawn";
  const prefersReducedMotion = usePrefersReducedMotion();
  const [manifestoRevealed, setManifestoRevealed] = useState(prefersReducedMotion);
  const [showAllCerts, setShowAllCerts] = useState(false);

  const manifestoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (aboutLayout !== "clip-manifesto") {
      return;
    }

    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      setManifestoRevealed(true);
      return;
    }

    const containerEl = manifestoRef.current;
    if (!containerEl) return;

    setManifestoRevealed(false);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setManifestoRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [aboutLayout, prefersReducedMotion]);

  return (
    <section
      id="about"
      data-about-layout={aboutLayout}
      className="section-padding border-b border-border"
    >
      <div className="container mx-auto max-w-6xl">
        <div className="grid lg:grid-cols-[1fr,1.1fr] gap-6 md:gap-12 lg:gap-16 items-start">
          <div>
            <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground mb-4">
              About
            </h2>

            {aboutLayout === "clip-manifesto" ? (
              <div
                ref={manifestoRef}
                data-testid="about-clip-manifesto"
                data-reduced-motion={prefersReducedMotion ? "true" : undefined}
                className="relative max-w-[44ch]"
              >
                <p className="text-2xl sm:text-3xl font-heading font-semibold leading-[1.25] tracking-tight text-foreground opacity-[0.34]">
                  {statementText}
                </p>
                <p
                  aria-hidden="true"
                  data-testid="about-clip-overlay"
                  className="pointer-events-none select-none absolute inset-0 text-2xl sm:text-3xl font-heading font-semibold leading-[1.25] tracking-tight text-foreground transition-[clip-path] duration-700 ease-out"
                  style={{
                    clipPath:
                      prefersReducedMotion || manifestoRevealed
                        ? "inset(0% 0 0 0)"
                        : "inset(100% 0 0 0)",
                  }}
                >
                  {statementText}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground text-base leading-relaxed max-w-[58ch]">
                {statementText}
              </p>
            )}
          </div>

          {hasContent(certifications) && (
            <div
              data-testid={
                isHandDrawn ? "about-certifications-postit" : "about-certifications"
              }
              className={cn(
                isHandDrawn &&
                  "bg-[#fff9c4] text-[#2d2d2d] border-2 border-[#2d2d2d] rounded-sm p-6 shadow-[4px_4px_0px_0px_#2d2d2d] md:-rotate-1"
              )}
            >
              <h3
                className={cn(
                  "text-sm font-mono uppercase tracking-wider mb-4",
                  isHandDrawn ? "text-[#2d2d2d]/80 font-semibold" : "text-muted-foreground"
                )}
              >
                Certifications &amp; Programs
              </h3>
              <ul
                className={cn(
                  "border-t",
                  isHandDrawn ? "border-[#2d2d2d]/20" : "border-border"
                )}
              >
                {certifications.map((cert, idx) => (
                  <li
                    key={cert}
                    className={cn(
                      "py-3 md:py-3.5 border-b text-sm items-start gap-3",
                      !showAllCerts && idx >= 3 ? "hidden md:flex" : "flex",
                      isHandDrawn
                        ? "border-[#2d2d2d]/20 text-[#2d2d2d]"
                        : "border-border text-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono text-xs mt-0.5 shrink-0",
                        isHandDrawn ? "text-[#2d2d2d] font-bold" : "text-primary"
                      )}
                    >
                      —
                    </span>
                    <span>{cert}</span>
                  </li>
                ))}
              </ul>
              {certifications.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllCerts((prev) => !prev)}
                  className={cn(
                    "md:hidden mt-3 text-xs font-mono hover:underline",
                    isHandDrawn ? "text-[#2d2d2d] font-semibold" : "text-primary"
                  )}
                >
                  {showAllCerts
                    ? "Show fewer certifications"
                    : `Show all ${certifications.length} certifications (+${certifications.length - 3})`}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default About;
