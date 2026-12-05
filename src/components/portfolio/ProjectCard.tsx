import { useState, useEffect, useRef } from "react";
import { ExternalLink, Github, Star, GitFork, ArrowUpRight } from "lucide-react";
import type { Project } from "@/data/portfolioData";
import { useNavigate } from "react-router-dom";
import { useGithubStats } from "@/hooks/useGithubStats";
import { ResourcesModal } from "./ResourcesModal";
import { convertToRawGitHubUrl, getMediaUrl } from "@/components/cms/FormHelpers";
import ProjectCover from "./ProjectCover";

interface Props {
  project: Project;
  index: number;
  disableInViewAnimation?: boolean;
  onClick?: () => void;
}

const ProjectCard = ({ project, onClick }: Props) => {
  const navigate = useNavigate();
  const [isInView, setIsInView] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!project.github) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "100px" }
    );

    if (cardRef.current) {
      observer.observe(cardRef.current);
    }

    return () => observer.disconnect();
  }, [project.github]);

  const { stats, loading } = useGithubStats(project.github, isInView);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const mediaUrl = getMediaUrl(project.media?.[0]);
  const showImage = Boolean(mediaUrl) && !imageError;

  const handleCardClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a") || (e.target as HTMLElement).closest("button")) {
      return;
    }
    if (onClick) {
      onClick();
    } else {
      navigate(`/project/${project.id}`);
    }
  };

  return (
    <article
      ref={cardRef}
      onClick={handleCardClick}
      className="editorial-surface-hover flex flex-col h-full overflow-hidden cursor-pointer group"
    >
      {/* 1. Clean Thumbnail or Deterministic Architecture Schematic */}
      <div className="relative aspect-[2/1] sm:aspect-video w-full bg-secondary/40 border-b border-border overflow-hidden">
        {showImage ? (
          <>
            {!imageLoaded && <div className="absolute inset-0 bg-muted animate-pulse" />}
            <img
              src={convertToRawGitHubUrl(mediaUrl)}
              alt={project.title}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
              className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
                imageLoaded ? "opacity-100" : "opacity-0"
              }`}
            />
          </>
        ) : (
          <ProjectCover project={project} />
        )}
      </div>

      <div className="p-4 sm:p-6 flex flex-col flex-1">
        {/* 2. Domain Label + Title + Summary */}
        <div className="mb-2.5 sm:mb-3">
          {project.domain && (
            <span className="block text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
              {project.domain}
            </span>
          )}
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-heading font-semibold text-foreground text-lg leading-snug group-hover:text-primary transition-colors">
              {project.title}
            </h3>
            <ArrowUpRight
              size={16}
              className="text-muted-foreground group-hover:text-primary shrink-0 mt-1 transition-colors"
              aria-hidden="true"
            />
          </div>
        </div>

        <p className="text-muted-foreground text-sm leading-relaxed mb-3 sm:mb-5 line-clamp-2 sm:line-clamp-3">
          {project.description}
        </p>

        {/* 3. High-Contrast Metrics Strip */}
        {project.metrics && Object.keys(project.metrics).length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-md bg-secondary/60 border border-border mb-3 sm:mb-5">
            {Object.entries(project.metrics)
              .slice(0, 3)
              .map(([key, val]) => (
                <div key={key} className="flex flex-col min-w-0">
                  <span
                    className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground truncate mb-0.5"
                    title={key}
                  >
                    {key}
                  </span>
                  <span className="text-xs font-mono font-semibold tabular-nums text-foreground truncate">
                    {val}
                  </span>
                </div>
              ))}
          </div>
        )}

        {/* 4. Muted Monochrome Tech Tags */}
        <div className="flex flex-wrap gap-1.5 mb-3 sm:mb-5 mt-auto">
          {project.tech.slice(0, 5).map((t, idx) => (
            <span
              key={t}
              className={`text-[11px] font-mono px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border ${
                idx >= 3 ? "hidden sm:inline-flex" : ""
              }`}
            >
              {t}
            </span>
          ))}
          {project.tech.length > 3 && (
            <span className="text-[11px] font-mono px-1.5 py-0.5 text-muted-foreground sm:hidden">
              +{project.tech.length - 3}
            </span>
          )}
          {project.tech.length > 5 && (
            <span className="hidden sm:inline-block text-[11px] font-mono px-1.5 py-0.5 text-muted-foreground">
              +{project.tech.length - 5}
            </span>
          )}
        </div>

        {/* Footer Links & Live Stats */}
        <div className="flex items-center justify-between gap-4 pt-3 sm:pt-4 border-t border-border text-xs">
          <div className="flex items-center gap-4">
            {project.github && (
              <a
                href={project.github}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
                onClick={(e) => e.stopPropagation()}
              >
                <Github size={13} /> Code
              </a>
            )}
            {project.live && (
              <a
                href={project.live}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
                onClick={(e) => e.stopPropagation()}
              >
                <ExternalLink size={13} /> Live
              </a>
            )}
            {(project.resources?.length ?? 0) > 0 && <ResourcesModal project={project} />}
          </div>

          {project.github && (
            <div className="flex items-center gap-3 text-muted-foreground font-mono tabular-nums">
              {loading ? (
                <div className="w-12 h-3 bg-muted animate-pulse rounded" />
              ) : stats ? (
                <>
                  <span className="inline-flex items-center gap-1" title="Stars">
                    <Star size={12} /> {stats.stars}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Forks">
                    <GitFork size={12} /> {stats.forks}
                  </span>
                </>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

export default ProjectCard;
