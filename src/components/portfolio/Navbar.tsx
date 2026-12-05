import { useState, useEffect } from "react";
import { Menu, X, Sun, Moon, ChevronDown, ExternalLink } from "lucide-react";
import { portfolioData as initialData } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import { useNavigate, useLocation } from "react-router-dom";
import { useTheme } from "@/hooks/useTheme";

const navLinks = [
  { label: "Projects", href: "#projects" },
  { label: "Skills", href: "#skills" },
  { label: "About", href: "#about" },
  { label: "Blog", href: "/blog" },
];

const Navbar = () => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const [resumeDropdownOpen, setResumeDropdownOpen] = useState(false);
  const [mobileResumeOpen, setMobileResumeOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, setTheme } = useTheme();

  const personal = useCMSData(d => d.personal) || initialData.personal;
  const resume = useCMSData(d => d.resume) || initialData.resume;

  const resumeUrl = resume?.url || "";
  const visibleCategories = (resume?.categories || []).filter((c: any) => c.visible);
  const isDark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);

      const sectionIds = ["about", "skills", "projects", "contact"];
      const elements = sectionIds
        .map((id) => {
          const el = document.getElementById(id);
          return el ? { id, rect: el.getBoundingClientRect() } : null;
        })
        .filter(Boolean) as { id: string; rect: DOMRect }[];

      const sorted = [...elements].sort((a, b) => b.rect.top - a.rect.top);
      let current = "";
      for (const item of sorted) {
        if (item.rect.top <= 180) {
          current = item.id;
          break;
        }
      }
      setActiveSection(current);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!resumeDropdownOpen) return;
    const handleClose = () => setResumeDropdownOpen(false);
    window.addEventListener("click", handleClose);
    return () => window.removeEventListener("click", handleClose);
  }, [resumeDropdownOpen]);

  const handleClick = (href: string) => {
    setMobileOpen(false);
    if (href.startsWith("/")) {
      navigate(href);
      return;
    }
    const targetId = href.replace("#", "");
    if (location.pathname !== "/") {
      navigate("/");
      setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
      }, 150);
    } else {
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const firstName = (personal?.name || initialData.personal.name).split(" ")[0];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-200 ${
        scrolled
          ? "bg-background/95 backdrop-blur-sm border-b border-border"
          : "bg-background/80 backdrop-blur-sm border-b border-transparent"
      }`}
    >
      <nav aria-label="Primary" className="container mx-auto max-w-6xl flex items-center justify-between h-16 px-4 md:px-8">
        <button
          onClick={() => handleClick("#home")}
          className="font-heading text-base font-bold tracking-tight text-foreground hover:text-primary transition-colors"
        >
          {firstName}
          <span className="text-primary">.</span>
        </button>

        {/* Desktop Nav: 5 links + 1 Contact CTA + Theme Toggle */}
        <div className="hidden md:flex items-center gap-6">
          {navLinks.map((link) => {
            const isActive =
              link.href.startsWith("/")
                ? location.pathname === link.href
                : activeSection === link.href.replace("#", "");

            return (
              <button
                key={link.href}
                onClick={() => handleClick(link.href)}
                className={`text-sm font-medium transition-colors ${
                  isActive
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {link.label}
              </button>
            );
          })}

          {(visibleCategories.length > 0 || Boolean(resumeUrl)) && (
            <div className="relative">
              {visibleCategories.length > 0 ? (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setResumeDropdownOpen(!resumeDropdownOpen);
                    }}
                    className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                    aria-expanded={resumeDropdownOpen}
                  >
                    Resume
                    <ChevronDown
                      size={14}
                      className={`transition-transform duration-150 ${resumeDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  {resumeDropdownOpen && (
                    <div
                      className="absolute right-0 mt-2 w-48 bg-popover border border-border rounded-md shadow-lg p-1.5 z-50 flex flex-col gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {visibleCategories.map((cat: any) => (
                        <a
                          key={cat.name}
                          href={cat.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setResumeDropdownOpen(false)}
                          className="flex items-center justify-between text-xs px-2.5 py-2 rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors font-medium"
                        >
                          <span>{cat.name}</span>
                          <ExternalLink size={12} className="opacity-60" />
                        </a>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <a
                  href={resumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  Resume
                </a>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 pl-2 border-l border-border">
            <button
              onClick={() => handleClick("#contact")}
              className="px-3.5 py-1.5 rounded-md border border-border bg-secondary text-foreground text-sm font-medium hover:border-foreground/30 hover:bg-secondary/80 transition-colors"
            >
              Contact
            </button>

            <button
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="size-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors flex items-center justify-center"
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>

        {/* Mobile Controls */}
        <div className="md:hidden flex items-center gap-2">
          <button
            onClick={() => setTheme(isDark ? "light" : "dark")}
            className="size-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors flex items-center justify-center"
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            className="size-9 rounded-md text-foreground hover:bg-secondary flex items-center justify-center"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-background border-b border-border px-4 py-4">
          <div className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <button
                key={link.href}
                onClick={() => handleClick(link.href)}
                className="w-full text-left py-2.5 px-3 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                {link.label}
              </button>
            ))}

            {(visibleCategories.length > 0 || Boolean(resumeUrl)) && (
              <div className="w-full">
                {visibleCategories.length > 0 ? (
                  <>
                    <button
                      onClick={() => setMobileResumeOpen(!mobileResumeOpen)}
                      className="w-full flex items-center justify-between py-2.5 px-3 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                    >
                      <span>Resume</span>
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-150 ${mobileResumeOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                    {mobileResumeOpen && (
                      <div className="pl-4 flex flex-col gap-1 border-l border-border ml-3 my-1">
                        {visibleCategories.map((cat: any) => (
                          <a
                            key={cat.name}
                            href={cat.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setMobileOpen(false)}
                            className="flex items-center justify-between text-xs py-2 px-3 rounded-md text-muted-foreground hover:text-foreground transition-colors font-medium"
                          >
                            <span>{cat.name}</span>
                            <ExternalLink size={12} className="opacity-60" />
                          </a>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <a
                    href={resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileOpen(false)}
                    className="block py-2.5 px-3 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                  >
                    Resume
                  </a>
                )}
              </div>
            )}

            <button
              onClick={() => handleClick("#contact")}
              className="mt-2 w-full py-2.5 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium text-center"
            >
              Contact
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
