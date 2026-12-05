import { useState } from "react";
import { portfolioData as initialData } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import { ArrowUp, Brain } from "lucide-react";
import { KnowledgeModal } from "./KnowledgeModal";

const Footer = () => {
  const personal = useCMSData(d => d.personal) || initialData.personal;
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="border-t border-border py-10 px-4 md:px-8 bg-background">
      <div className="container mx-auto max-w-6xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          <span className="font-heading text-sm font-bold text-foreground">
            {personal?.name || initialData.personal.name}
            <span className="text-primary">.</span>
          </span>
          <span className="text-xs text-muted-foreground font-mono">
            © {new Date().getFullYear()}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
          <button
            onClick={() => setKnowledgeOpen(true)}
            className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            <Brain size={13} />
            Knowledge Matrix
          </button>
          {personal?.github && (
            <a
              href={personal.github}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              GitHub
            </a>
          )}
          {personal?.linkedin && (
            <a
              href={personal.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              LinkedIn
            </a>
          )}
          <button
            onClick={scrollToTop}
            className="inline-flex items-center gap-1 text-foreground hover:text-primary transition-colors font-medium"
          >
            Top <ArrowUp size={13} />
          </button>
        </div>
      </div>

      <KnowledgeModal isOpen={knowledgeOpen} onClose={() => setKnowledgeOpen(false)} />
    </footer>
  );
};

export default Footer;
