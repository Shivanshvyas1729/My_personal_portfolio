import { portfolioData as initialData, hasContent } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import DockTimeline from "./DockTimeline";
import PhyllotaxisStarCanvas from "./PhyllotaxisStarCanvas";

const Experience = () => {
  const experience = useCMSData((d) => d.experience) || initialData.experience;
  const settings = useCMSData((d) => d.settings);

  if (!hasContent(experience)) return null;

  const timelineLayout = settings?.timelineLayout || "rows";
  const items = experience || [];

  return (
    <section
      id="experience"
      data-timeline-layout={timelineLayout}
      className="section-padding border-b border-border"
    >
      <div className="container mx-auto max-w-6xl">
        <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground mb-6 md:mb-10">
          Experience
        </h2>

        {timelineLayout === "dock-magnifier" ? (
          <DockTimeline
            sectionLabel="Experience"
            items={items.map((exp, i) => ({
              id: `exp-${exp.company}-${i}`,
              period: exp.duration,
              title: exp.title,
              subtitle: exp.company,
              description: exp.description,
            }))}
          />
        ) : timelineLayout === "observatory-starfield" ? (
          <div
            data-testid="experience-observatory-starfield"
            className="grid lg:grid-cols-[1.2fr,0.8fr] gap-8 lg:gap-12 items-start"
          >
            <div className="relative pl-6 border-l border-border space-y-6">
              {items.map((exp, i) => (
                <article
                  key={`${exp.company}-${i}`}
                  className="editorial-surface p-5 relative"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-[29px] top-6 size-2.5 rounded-full bg-primary ring-4 ring-background"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-mono tabular-nums text-primary font-semibold">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-muted-foreground">
                      {exp.duration}
                    </span>
                  </div>
                  <h3 className="font-heading font-semibold text-base text-foreground">
                    {exp.title}
                  </h3>
                  <p className="text-sm text-primary font-medium mt-0.5">
                    {exp.company}
                  </p>
                  {exp.description && (
                    <p className="text-sm text-muted-foreground mt-2.5 leading-relaxed max-w-[62ch]">
                      {exp.description}
                    </p>
                  )}
                </article>
              ))}
            </div>

            <div className="editorial-surface overflow-hidden">
              <div className="aspect-square w-full max-h-[380px] relative">
                <PhyllotaxisStarCanvas
                  accentColor={settings?.themePrimaryColor || "#C64A32"}
                  intensity={settings?.effectIntensity}
                />
              </div>
              <div
                aria-hidden="true"
                className="border-t border-border px-4 py-2.5 flex items-center justify-between text-[11px] font-mono text-muted-foreground"
              >
                <span>Zenith Phyllotaxis</span>
                <span className="tabular-nums">220 Nodes · 2.400 rad</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="border-t border-border">
            {items.map((exp, i) => (
              <div
                key={`${exp.company}-${i}`}
                className="py-4 md:py-6 border-b border-border grid md:grid-cols-[220px,1fr] gap-2 md:gap-8 items-start"
              >
                <span className="text-xs font-mono text-muted-foreground pt-1 tabular-nums">
                  {exp.duration}
                </span>
                <div>
                  <h3 className="font-heading font-semibold text-base text-foreground">
                    {exp.title}
                  </h3>
                  <p className="text-sm text-primary font-medium mt-0.5">
                    {exp.company}
                  </p>
                  {exp.description && (
                    <p className="text-sm text-muted-foreground mt-2 leading-relaxed max-w-[62ch] line-clamp-3 md:line-clamp-none">
                      {exp.description}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default Experience;
