import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Suspense, lazy, useState, useEffect, useCallback } from "react";
import { ThemeProvider, useTheme } from "@/hooks/useTheme";
import { hexToHslString } from "@/lib/themeSetup";
import { AuthProvider } from "./hooks/useAuth";
import { CMSProvider, useCMSData } from "./context/CMSContext";
import { resolveEffectiveThemeSettings, THEME_PRESET_DEFAULTS, type ThemePreset } from "./data/portfolioData";
import IntroTransition from "./components/portfolio/IntroTransition";
import ChatAssistant from "./components/portfolio/ChatAssistant";
import { AdminAuth } from "./components/blog/AdminAuth";
import { AnimatePresence } from "framer-motion";
import Lenis from "lenis";

// Lazy — only load route bundles on demand
const Index = lazy(() => import("./pages/Index.tsx"));
const AllProjects = lazy(() => import("./pages/AllProjects.tsx"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail.tsx"));
const Blog = lazy(() => import("./pages/Blog.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

const queryClient = new QueryClient();

const PRESET_FONT_URLS: Partial<Record<ThemePreset, string>> = {
  "hand-drawn":
    "https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&family=Patrick+Hand&display=swap",
  "print-editorial":
    "https://fonts.googleapis.com/css2?family=Anton&family=Martian+Mono:wght@400;500;600;700&display=swap",
  observatory:
    "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap",
  kilnwave:
    "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500&family=JetBrains+Mono:wght@300;400&display=swap",
  neobrutal:
    "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700;800&display=swap",
  softly:
    "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Reenie+Beanie&display=swap",
  "obsidian-lime":
    "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;700&family=JetBrains+Mono:wght@400;600&display=swap",
  "super-editorial":
    "https://fonts.googleapis.com/css2?family=League+Spartan:wght@500;700;800;900&display=swap",
};

const PageLoader = () => (
  <div className="fixed inset-0 flex items-center justify-center bg-background">
    <div className="w-6 h-6 rounded-full border-2 border-border border-t-primary animate-spin" />
  </div>
);

function AppShell() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.location.pathname === "/";
  });
  const settings = useCMSData(d => d.settings);
  const personal = useCMSData(d => d.personal);
  const { theme } = useTheme();
  const location = useLocation();
  const isHomePage = location.pathname === "/";
  const isAdminRoute = location.pathname === "/admin";

  const [swapTick, setSwapTick] = useState(0);
  const effectiveTheme = resolveEffectiveThemeSettings(settings);
  const activePreset: ThemePreset = effectiveTheme.preset;
  const presetDefaults = THEME_PRESET_DEFAULTS[activePreset];

  // Re-evaluate auto-swap schedule on interval boundary or when tab wakes up
  useEffect(() => {
    void swapTick;
    if (!effectiveTheme.nextSwapAtMs) return;
    const delayMs = Math.max(
      1000,
      Math.min(effectiveTheme.nextSwapAtMs - Date.now() + 500, 2_147_483_000),
    );
    const timer = window.setTimeout(() => setSwapTick((n) => n + 1), delayMs);
    const onVisibility = () => {
      if (!document.hidden) setSwapTick((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [effectiveTheme.nextSwapAtMs, swapTick]);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
  }, []);

  const smoothScrollEnabled = settings?.smoothScrollEnabled !== false;

  useEffect(() => {
    if (!smoothScrollEnabled) return;

    const lenis = new Lenis({
      duration: 1.0,
      smoothWheel: true,
    });

    let rafId = 0;
    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [smoothScrollEnabled]);

  // Apply Appearance & Typography overrides (or auto-swapped preset signature defaults)
  const themeShellStyle = (() => {
    const vars: Record<string, string> = {};
    const effectivePrimary = effectiveTheme.accentColor;

    if (
      activePreset === "editorial" ||
      effectivePrimary.toLowerCase() !== presetDefaults.accentColor.toLowerCase()
    ) {
      const hsl = hexToHslString(effectivePrimary);
      if (hsl) {
        vars["--primary"] = hsl;
        vars["--ring"] = hsl;
        vars["--accent"] = hsl;
        const clean = effectivePrimary.replace("#", "");
        if (clean.length >= 6) {
          const r = parseInt(clean.slice(0, 2), 16);
          const g = parseInt(clean.slice(2, 4), 16);
          const b = parseInt(clean.slice(4, 6), 16);
          const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          vars["--primary-foreground"] = luma > 0.58 ? "220 11% 5%" : "0 0% 100%";
        }
      }
    }

    const rawFont = effectiveTheme.fontFamily;
    if (
      rawFont &&
      rawFont !== "Poppins" &&
      (activePreset === "editorial" || rawFont !== presetDefaults.fontFamily)
    ) {
      vars["--font-heading"] = `"${rawFont}", "Plus Jakarta Sans", sans-serif`;
    }

    return vars as React.CSSProperties;
  })();

  useEffect(() => {
    const root = document.documentElement.style;
    const varsToClear = [
      "--background", "--foreground", "--card", "--card-foreground",
      "--popover", "--popover-foreground", "--primary", "--primary-foreground",
      "--ring", "--accent", "--secondary", "--muted", "--muted-foreground",
      "--border", "--sidebar-background", "--sidebar-primary", "--sidebar-accent",
      "--gradient-primary", "--gradient-text", "--font-heading",
    ];
    for (const v of varsToClear) {
      root.removeProperty(v);
    }

    // Load preset-specific Google Fonts ONLY for non-editorial presets
    const presetLinkId = "preset-theme-fonts";
    const presetFontUrl = PRESET_FONT_URLS[activePreset];
    let presetLink = document.getElementById(presetLinkId) as HTMLLinkElement | null;
    if (presetFontUrl) {
      if (!presetLink) {
        presetLink = document.createElement("link");
        presetLink.id = presetLinkId;
        presetLink.rel = "stylesheet";
        document.head.appendChild(presetLink);
      }
      if (presetLink.href !== presetFontUrl) {
        presetLink.href = presetFontUrl;
      }
    } else if (presetLink) {
      presetLink.remove();
    }

    // Sync active Appearance overrides to :root for modals/portals/admin controls too
    const styleRecord = themeShellStyle as Record<string, string>;
    for (const [k, val] of Object.entries(styleRecord)) {
      if (val) root.setProperty(k, val);
    }

    const dynamicFontLinkId = "dynamic-theme-font";
    const fontName = effectiveTheme.fontFamily;
    if (fontName && fontName !== "Poppins" && Boolean(styleRecord["--font-heading"])) {
      let linkElement = document.getElementById(dynamicFontLinkId) as HTMLLinkElement | null;
      if (!linkElement) {
        linkElement = document.createElement("link");
        linkElement.id = dynamicFontLinkId;
        linkElement.rel = "stylesheet";
        document.head.appendChild(linkElement);
      }
      const targetHref = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontName)}:wght@400;500;600;700&display=swap`;
      if (linkElement.href !== targetHref) {
        linkElement.href = targetHref;
      }
    } else {
      document.getElementById(dynamicFontLinkId)?.remove();
    }
  }, [settings, theme, activePreset, themeShellStyle, effectiveTheme.fontFamily]);

  return (
    <>
      <AnimatePresence>
        {showIntro && isHomePage && settings?.introEnabled !== false && (
          <IntroTransition
            key="main-intro"
            onComplete={handleIntroComplete}
            style={settings?.introStyle || "namaste"}
            primaryText={settings?.introPrimaryText || "नमस्ते"}
            subtitle={settings?.introSubtitle || "Namaste"}
            tagline={
              settings?.introTagline ||
              (personal?.name
                ? `${personal.name} · ${personal.title?.split("|")[0]?.trim() || "Portfolio"}`
                : "Portfolio · AI Engineering")
            }
            colors={settings?.introColors}
            duration={Number(settings?.introDuration) || 1700}
          />
        )}
      </AnimatePresence>

      <div className="w-full min-h-dvh overflow-x-clip flex flex-col relative bg-background text-foreground">
        {/* Admin auth opens via /admin route or Ctrl+L shortcut (no public padlock badge) */}
        <AdminAuth isAdmin={isAdmin} setIsAdmin={setIsAdmin} forceOpen={isAdminRoute} />

        <div
          className="portfolio-theme-shell min-h-dvh flex flex-col bg-background text-foreground"
          data-preset={activePreset}
          style={themeShellStyle}
        >
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/admin" element={<Index />} />
              <Route path="/projects" element={<AllProjects />} />
              <Route path="/project/:id" element={<ProjectDetail />} />
              <Route path="/blog" element={<Blog />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>

          {isHomePage && !isAdmin && <ChatAssistant />}
        </div>
      </div>
    </>
  );
}

const App = () => (
  <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
    <AuthProvider>
      <CMSProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AppShell />
            </BrowserRouter>
          </TooltipProvider>
        </QueryClientProvider>
      </CMSProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
