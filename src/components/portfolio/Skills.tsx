import { Suspense, lazy, useState } from "react";
import { portfolioData as initialData, hasContent } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import { Brain, Box, ChevronDown } from "lucide-react";
import { KnowledgeModal } from "./KnowledgeModal";

const TechSphereCanvas = lazy(() => import("./TechSphere"));

const Skills = () => {
  const skills = useCMSData(d => d.skills) || initialData.skills;
  const techStack = useCMSData(d => d.techStack) || initialData.techStack;
  const categories = skills?.categories || initialData.skills.categories;
  const allTools = techStack?.all || initialData.techStack.all || [];
  const featuredTools = new Set(
    (techStack?.featured || initialData.techStack.featured || []).map((t: string) =>
      String(t).trim().toLowerCase()
    )
  );
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [show3D, setShow3D] = useState(false);
  const [openCategoryIdx, setOpenCategoryIdx] = useState<number | null>(0);
  const [showAllTools, setShowAllTools] = useState(false);

  if (!hasContent(categories) && allTools.length === 0) return null;

  return (
    <section id="skills" className="section-padding border-b border-border">
      <div className="container mx-auto max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 md:mb-12">
          <div>
            <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground">
              Capabilities &amp; Stack
            </h2>
            <p className="text-muted-foreground text-sm md:text-base mt-2 max-w-[55ch]">
              Core machine learning domains, production frameworks, and deployment tooling used across shipped systems.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setKnowledgeOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card text-xs font-medium text-foreground hover:border-foreground/30 hover:bg-secondary transition-colors"
            >
              <Brain size={14} className="text-primary" />
              Knowledge Matrix
            </button>
            <button
              onClick={() => setShow3D((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              aria-expanded={show3D}
            >
              <Box size={14} />
              {show3D ? "Hide 3D Graph" : "3D Graph"}
            </button>
          </div>
        </div>

        {/* Clean Domain Rows (Accordion on mobile, always expanded on md+) */}
        <div className="border-t border-border">
          {(categories || []).map((cat, idx) => {
            const isOpenMobile = openCategoryIdx === idx;
            return (
              <div
                key={cat.title}
                className="py-3.5 md:py-6 border-b border-border grid md:grid-cols-[240px,1fr] gap-2.5 md:gap-8 items-start"
              >
                <button
                  type="button"
                  onClick={() => setOpenCategoryIdx(isOpenMobile ? null : idx)}
                  aria-expanded={isOpenMobile}
                  className="md:hidden w-full flex items-center justify-between text-left py-1"
                >
                  <span className="font-heading font-semibold text-base text-foreground">
                    {cat.title}
                  </span>
                  <span className="inline-flex items-center gap-2 text-xs font-mono text-muted-foreground shrink-0">
                    <span className="tabular-nums">{(cat.items || []).length}</span>
                    <ChevronDown
                      size={15}
                      className={`transition-transform duration-150 ${isOpenMobile ? "rotate-180" : ""}`}
                    />
                  </span>
                </button>
                <h3 className="hidden md:block font-heading font-semibold text-base text-foreground">
                  {cat.title}
                </h3>
                <div className={`${isOpenMobile ? "flex" : "hidden"} md:flex flex-wrap gap-2`}>
                  {(cat.items || []).map((item: string) => (
                    <span
                      key={item}
                      className="px-2.5 py-1 md:px-3 rounded-md bg-secondary text-secondary-foreground border border-border text-xs font-mono"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}

          {allTools.length > 0 && (
            <div className="py-4 md:py-6 border-b border-border grid md:grid-cols-[240px,1fr] gap-3 md:gap-8 items-start">
              <div>
                <h3 className="font-heading font-semibold text-base text-foreground">
                  Frameworks &amp; Tooling
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Highlighted items represent primary daily stack.
                </p>
              </div>
              <div>
                <div className="flex flex-wrap gap-2">
                  {allTools.map((tool: string, idx: number) => {
                    const isFeatured = featuredTools.has(String(tool).trim().toLowerCase());
                    const hideOnMobile = !showAllTools && idx >= 8;
                    return (
                      <span
                        key={tool}
                        className={`px-2.5 py-1 md:px-3 rounded-md text-xs font-mono border ${
                          hideOnMobile ? "hidden md:inline-flex" : ""
                        } ${
                          isFeatured
                            ? "bg-primary/10 text-primary border-primary/30 font-medium"
                            : "bg-card text-muted-foreground border-border"
                        }`}
                      >
                        {tool}
                      </span>
                    );
                  })}
                </div>
                {allTools.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTools((prev) => !prev)}
                    className="md:hidden mt-3 text-xs font-mono text-primary hover:underline"
                  >
                    {showAllTools
                      ? "Show fewer tools"
                      : `Show all ${allTools.length} tools (+${allTools.length - 8})`}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Optional Interactive 3D Graph (only mounted when requested) */}
        {show3D && (
          <div className="mt-8 border border-border rounded-lg overflow-hidden bg-card">
            <Suspense
              fallback={
                <div className="h-[420px] w-full flex items-center justify-center">
                  <div className="w-6 h-6 rounded-full border-2 border-border border-t-primary animate-spin" />
                </div>
              }
            >
              <TechSphereCanvas compact />
            </Suspense>
          </div>
        )}
      </div>

      <KnowledgeModal isOpen={knowledgeOpen} onClose={() => setKnowledgeOpen(false)} />
    </section>
  );
};

export default Skills;
