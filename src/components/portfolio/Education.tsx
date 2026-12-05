import { portfolioData as initialData, hasContent } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import DockTimeline from "./DockTimeline";

const Education = () => {
  const education = useCMSData((d) => d.education) || initialData.education;
  const settings = useCMSData((d) => d.settings);

  if (!hasContent(education)) return null;

  const timelineLayout = settings?.timelineLayout || "rows";
  const items = education || [];

  return (
    <section
      id="education"
      data-timeline-layout={timelineLayout}
      className="section-padding border-b border-border"
    >
      <div className="container mx-auto max-w-6xl">
        <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground mb-6 md:mb-10">
          Education
        </h2>

        {timelineLayout === "dock-magnifier" ? (
          <DockTimeline
            sectionLabel="Education"
            items={items.map((edu, i) => ({
              id: `edu-${edu.institution}-${i}`,
              period: edu.year,
              title: edu.degree,
              subtitle: edu.institution,
              description: edu.description,
            }))}
          />
        ) : timelineLayout === "observatory-starfield" ? (
          <div
            data-testid="education-observatory-cards"
            className="grid md:grid-cols-2 gap-6"
          >
            {items.map((edu, i) => (
              <article
                key={`${edu.institution}-${i}`}
                className="editorial-surface p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded bg-secondary border border-border font-mono text-xs tabular-nums text-primary font-semibold">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-muted-foreground">
                      {edu.year}
                    </span>
                  </div>
                  <h3 className="font-heading font-semibold text-base text-foreground">
                    {edu.degree}
                  </h3>
                  <p className="text-sm text-primary font-medium mt-1">
                    {edu.institution}
                  </p>
                </div>

                {edu.description && (
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-[60ch]">
                    {edu.description}
                  </p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="border-t border-border">
            {items.map((edu, i) => (
              <div
                key={`${edu.institution}-${i}`}
                className="py-4 md:py-6 border-b border-border grid md:grid-cols-[220px,1fr] gap-2 md:gap-8 items-start"
              >
                <span className="text-xs font-mono text-muted-foreground pt-1 tabular-nums">
                  {edu.year}
                </span>
                <div>
                  <h3 className="font-heading font-semibold text-base text-foreground">
                    {edu.degree}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {edu.institution}
                  </p>
                  {edu.description && (
                    <p className="text-sm text-muted-foreground/80 mt-2 leading-relaxed max-w-[60ch] line-clamp-3 md:line-clamp-none">
                      {edu.description}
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

export default Education;
