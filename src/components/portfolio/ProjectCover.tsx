import type { Project } from "@/data/portfolioData";

interface ProjectCoverProps {
  project: Project;
}

/**
 * Deterministic technical schematic cover rendered when a project has no thumbnail media.
 * Extracts real pipeline nodes from `project.architecture` or falls back to `project.tech`.
 */
const ProjectCover = ({ project }: ProjectCoverProps) => {
  const pipelineNodes = project.architecture
    ? project.architecture
        .split(/->|→/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
    : (project.tech || []).slice(0, 4);

  return (
    <div
      className="relative w-full h-full bg-secondary/40 flex flex-col justify-between p-5 select-none overflow-hidden"
      style={{
        backgroundImage:
          "linear-gradient(to right, hsl(var(--border) / 0.45) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border) / 0.45) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground bg-background/90 border border-border px-2 py-0.5 rounded">
          {project.domain || "System Architecture"}
        </span>
        <span className="text-[10px] font-mono text-primary">
          ARCH // #{String(project.id).padStart(2, "0")}
        </span>
      </div>

      <div className="my-auto py-3">
        <div className="grid grid-cols-2 gap-2">
          {pipelineNodes.map((node, idx) => (
            <div
              key={`${node}-${idx}`}
              className="bg-background/95 border border-border rounded px-2.5 py-2 flex items-center gap-2 min-w-0"
            >
              <span className="text-[10px] font-mono text-primary shrink-0">
                0{idx + 1}
              </span>
              <span className="text-[11px] font-mono text-foreground truncate" title={node}>
                {node}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span>{project.category?.[0] || "Engineering"}</span>
        <span>{project.tech?.slice(0, 2).join(" · ")}</span>
      </div>
    </div>
  );
};

export default ProjectCover;
