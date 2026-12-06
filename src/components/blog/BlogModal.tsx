import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BlogPost } from "@/pages/Blog";
import {
  Calendar,
  Clock,
  Link as LinkIcon,
  BookOpen,
  Star,
  Lock,
  X,
  Maximize2,
  Minimize2,
  Check,
  Copy,
  Minus,
  Plus,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { getLocalImage } from "@/lib/localImageStore";
import { convertToRawGitHubUrl } from "@/components/cms/FormHelpers";

interface BlogModalProps {
  post: BlogPost | null;
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
}

const FONT_SCALE_CLASSES = [
  "text-[15px] leading-[1.72]",
  "text-[16.5px] sm:text-[17.5px] leading-[1.8]",
  "text-[18.5px] sm:text-[19.5px] leading-[1.85]",
] as const;

const springTransition = {
  type: "spring",
  stiffness: 110,
  damping: 18,
  mass: 0.75,
};

const modalVariants = {
  hidden: {
    opacity: 0,
    scale: 0.95,
    y: 20,
    filter: "blur(10px)",
    transformPerspective: 1200,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    filter: "blur(0px)",
    transition: springTransition,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 10,
    filter: "blur(8px)",
    transition: { duration: 0.22 },
  },
};

const CodePreBlock: React.FC<React.HTMLAttributes<HTMLPreElement>> = ({ children, ...props }) => {
  const [copied, setCopied] = useState(false);
  const preRef = useRef<HTMLPreElement | null>(null);

  const handleCopy = async () => {
    const text = preRef.current?.innerText || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures cleanly
    }
  };

  return (
    <div className="relative group/code my-6 rounded-xl border border-border bg-secondary/70 overflow-hidden shadow-sm">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy code snippet"
        className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background/90 text-[11px] font-mono text-muted-foreground hover:text-foreground transition-colors"
      >
        {copied ? <Check size={12} className="text-primary" /> : <Copy size={12} />}
        {copied ? "Copied" : "Copy"}
      </button>
      <pre
        ref={preRef}
        {...props}
        className="overflow-x-auto p-4 sm:p-5 text-[13.5px] leading-relaxed font-mono text-foreground m-0"
      >
        {children}
      </pre>
    </div>
  );
};

export function BlogModal({ post, isOpen, onClose, isAdmin }: BlogModalProps) {
  const [activePost, setActivePost] = useState<BlogPost | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [fontScaleIdx, setFontScaleIdx] = useState<0 | 1 | 2>(1);
  const [scrollProgress, setScrollProgress] = useState(0);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (post) {
      setActivePost(post);
      setScrollProgress(0);
    }
  }, [post]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      setIsFullScreen(false);
      setScrollProgress(0);
      if (scrollBodyRef.current) {
        scrollBodyRef.current.scrollTop = 0;
      }
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const handleScroll = () => {
    const el = scrollBodyRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setScrollProgress(0);
      return;
    }
    setScrollProgress(Math.min(100, Math.max(0, (el.scrollTop / maxScroll) * 100)));
  };

  return (
    <AnimatePresence mode="wait">
      {isOpen && activePost && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-4 md:p-8 overflow-hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-background/75 backdrop-blur-md cursor-pointer"
          />

          <motion.div
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={modalVariants}
            style={{
              willChange: "transform, opacity, filter",
              transform: "translate3d(0,0,0)",
            }}
            className={`relative flex flex-col p-0 gap-0 bg-background border border-border shadow-2xl z-10 transition-all duration-300 ${
              isFullScreen
                ? "w-screen h-screen max-w-none rounded-none inset-0 absolute"
                : "w-full h-[92vh] overflow-hidden rounded-2xl max-w-5xl"
            }`}
          >
            {/* Top Reading Progress Bar */}
            <div className="h-1 w-full bg-border/40 shrink-0 overflow-hidden">
              <div
                className="h-full bg-primary transition-[width] duration-100 ease-out"
                style={{ width: `${scrollProgress}%` }}
              />
            </div>

            {/* Compact Sticky Reader Toolbar */}
            <div className="flex items-center justify-between gap-3 px-5 sm:px-8 py-3 border-b border-border/60 bg-card/60 backdrop-blur-sm shrink-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-md bg-primary/10 text-primary border border-primary/20">
                  {activePost.category}
                </span>
                {activePost.featured && (
                  <span className="text-[11px] font-medium px-2 py-1 rounded-md bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border border-yellow-500/20 inline-flex items-center gap-1">
                    <Star size={11} className="fill-current" /> Featured
                  </span>
                )}
                {activePost.draft && isAdmin && (
                  <span className="text-[11px] font-medium px-2 py-1 rounded-md bg-destructive/10 text-destructive border border-destructive/20 inline-flex items-center gap-1">
                    <Lock size={11} /> Draft
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  className="hidden sm:flex items-center border border-border rounded-full bg-background/80 p-0.5 mr-1"
                  aria-label="Adjust reading text size"
                >
                  <button
                    type="button"
                    onClick={() => setFontScaleIdx((v) => (v > 0 ? ((v - 1) as 0 | 1 | 2) : 0))}
                    disabled={fontScaleIdx === 0}
                    className="p-1.5 rounded-full text-muted-foreground hover:text-foreground disabled:opacity-35 transition-colors"
                    title="Smaller text"
                  >
                    <Minus size={12} />
                  </button>
                  <span className="px-1.5 text-[11px] font-mono text-muted-foreground select-none">Aa</span>
                  <button
                    type="button"
                    onClick={() => setFontScaleIdx((v) => (v < 2 ? ((v + 1) as 0 | 1 | 2) : 2))}
                    disabled={fontScaleIdx === 2}
                    className="p-1.5 rounded-full text-muted-foreground hover:text-foreground disabled:opacity-35 transition-colors"
                    title="Larger text"
                  >
                    <Plus size={12} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsFullScreen(!isFullScreen)}
                  className="p-2 rounded-full bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors border border-border/50"
                  title={isFullScreen ? "Exit Full Screen" : "Full Screen"}
                >
                  {isFullScreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-full bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors border border-border/50"
                  title="Close Reader"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Single Comfortable Centered Reading Column (~70ch measure) */}
            <div
              ref={scrollBodyRef}
              onScroll={handleScroll}
              data-lenis-prevent="true"
              className="flex-1 overflow-y-auto px-5 sm:px-10 py-8 sm:py-12 scrollbar-thin"
            >
              <article className="max-w-[70ch] mx-auto">
                <header className="mb-8 pb-7 border-b border-border/60">
                  <h2 className="text-2xl sm:text-4xl font-heading font-bold text-foreground leading-[1.18] tracking-tight text-left">
                    {activePost.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-muted-foreground mt-5 font-mono">
                    <div className="inline-flex items-center gap-2">
                      <Calendar size={14} className="text-primary" />
                      {new Date(activePost.date).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </div>
                    {activePost.readingTime && (
                      <div className="inline-flex items-center gap-2">
                        <Clock size={14} className="text-primary" />
                        {activePost.readingTime} min read
                      </div>
                    )}
                    {activePost.link && (
                      <a
                        href={activePost.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-primary hover:underline font-semibold"
                      >
                        <LinkIcon size={13} />
                        {activePost.linkText || "Source Link"}
                      </a>
                    )}
                  </div>
                </header>

                <div
                  className={`${FONT_SCALE_CLASSES[fontScaleIdx]} text-foreground/85 space-y-5`}
                >
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    rehypePlugins={[rehypeRaw]}
                    components={{
                      h1: ({ node, ...props }) => (
                        <h1 {...props} className="text-2xl sm:text-3xl font-heading font-bold text-foreground mt-10 mb-4 leading-snug" />
                      ),
                      h2: ({ node, ...props }) => (
                        <h2 {...props} className="text-xl sm:text-2xl font-heading font-bold text-foreground mt-9 mb-3.5 pb-2 border-b border-border/50 leading-snug" />
                      ),
                      h3: ({ node, ...props }) => (
                        <h3 {...props} className="text-lg sm:text-xl font-heading font-semibold text-foreground mt-7 mb-2.5 leading-snug" />
                      ),
                      p: ({ node, ...props }) => (
                        <p {...props} className="whitespace-pre-wrap text-foreground/85 mb-4" />
                      ),
                      strong: ({ node, ...props }) => (
                        <strong {...props} className="font-semibold text-foreground" />
                      ),
                      ul: ({ node, ...props }) => (
                        <ul {...props} className="list-disc pl-6 space-y-2.5 my-4 text-foreground/85" />
                      ),
                      ol: ({ node, ...props }) => (
                        <ol {...props} className="list-decimal pl-6 space-y-2.5 my-4 text-foreground/85" />
                      ),
                      li: ({ node, ...props }) => (
                        <li {...props} className="leading-[1.75] pl-1" />
                      ),
                      code: ({ node, className, children, ...props }) => {
                        const isBlock = Boolean(className?.includes("language-"));
                        if (isBlock) {
                          return (
                            <code {...props} className={className}>
                              {children}
                            </code>
                          );
                        }
                        return (
                          <code
                            {...props}
                            className="font-mono text-[0.88em] text-primary bg-primary/10 px-1.5 py-0.5 rounded"
                          >
                            {children}
                          </code>
                        );
                      },
                      pre: ({ node, ...props }) => <CodePreBlock {...props} />,
                      img: ({ node, ...props }) => {
                        let src = props.src;
                        if (src?.startsWith("https://local.image/")) {
                          const b64 = getLocalImage(src);
                          if (b64) src = `data:image/webp;base64,${b64}`;
                        } else if (src) {
                          src = convertToRawGitHubUrl(src);
                        }
                        return (
                          <figure className="my-7 flex flex-col items-center gap-2">
                            <img
                              {...props}
                              src={src}
                              className="rounded-xl border border-border max-h-[460px] w-auto max-w-full object-contain shadow-md"
                              loading="lazy"
                            />
                            {props.alt && props.alt !== "image" && (
                              <figcaption className="text-xs text-muted-foreground font-mono text-center">
                                {props.alt}
                              </figcaption>
                            )}
                          </figure>
                        );
                      },
                      table: ({ node, ...props }) => (
                        <div className="overflow-x-auto my-6 border border-border rounded-xl bg-card/40">
                          <table {...props} className="min-w-full divide-y divide-border text-sm" />
                        </div>
                      ),
                      th: ({ node, ...props }) => (
                        <th {...props} className="px-4 py-3 bg-muted/60 font-semibold text-foreground text-left" />
                      ),
                      td: ({ node, ...props }) => (
                        <td {...props} className="px-4 py-3 border-t border-border/50 text-foreground/80" />
                      ),
                      a: ({ node, ...props }) => (
                        <a
                          {...props}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary font-medium underline underline-offset-4 decoration-primary/40 hover:decoration-primary transition-colors"
                        />
                      ),
                      blockquote: ({ node, ...props }) => (
                        <blockquote
                          {...props}
                          className="border-l-4 border-primary bg-primary/5 py-3 px-5 rounded-r-xl my-6 not-italic text-foreground/90"
                        />
                      ),
                    }}
                  >
                    {activePost.content}
                  </ReactMarkdown>
                </div>

                {activePost.resources && activePost.resources.length > 0 && (
                  <div className="mt-14 border-t border-border pt-8">
                    <h3 className="text-lg font-heading font-semibold flex items-center gap-2 mb-5 text-foreground">
                      <BookOpen size={18} className="text-primary" /> Attached Resources
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {activePost.resources.map((res: { label?: string; url: string }, idx: number) => (
                        <a
                          key={idx}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-4 rounded-xl border border-border bg-card hover:border-primary/40 transition-colors flex items-center justify-between gap-3 group"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors truncate">
                              {res.label || "Resource"}
                            </p>
                            <p className="text-xs text-muted-foreground font-mono truncate mt-0.5">
                              {res.url}
                            </p>
                          </div>
                          <LinkIcon size={15} className="text-muted-foreground group-hover:text-primary shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
