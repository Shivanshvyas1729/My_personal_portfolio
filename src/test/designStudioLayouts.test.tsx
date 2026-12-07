import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  portfolioData as basePortfolioData,
  resolveEffectiveThemeSettings,
  formatAutoSwapCountdown,
  formatAutoSwapDateTime,
  THEME_PRESET_DEFAULTS,
  type PortfolioData,
  type Settings,
} from "@/data/portfolioData";

let mockCMSState: PortfolioData = structuredClone(basePortfolioData);

function setMockCMS(
  settingsOverrides: Partial<Settings>,
  dataOverrides: Partial<PortfolioData> = {}
) {
  mockCMSState = {
    ...structuredClone(basePortfolioData),
    ...dataOverrides,
    settings: {
      ...(basePortfolioData.settings || {}),
      ...settingsOverrides,
    },
  };
}

vi.mock("@/context/CMSContext", () => ({
  useCMSData: <T,>(selector: (data: PortfolioData) => T): T => selector(mockCMSState),
}));

vi.mock("@/hooks/useGithubStats", () => ({
  useGithubStats: () => ({ stats: null, loading: false }),
}));

vi.mock("@/hooks/useTheme", () => ({
  useTheme: () => ({ theme: "dark", setTheme: vi.fn() }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    roles: ["public"],
    isSuperAdmin: false,
    login: vi.fn(),
    logout: vi.fn(),
    hasAccess: () => false,
  }),
}));

import DockTimeline, { type DockTimelineItem } from "@/components/portfolio/DockTimeline";
import BlobPortraitHero from "@/components/portfolio/BlobPortraitHero";
import PhyllotaxisStarCanvas from "@/components/portfolio/PhyllotaxisStarCanvas";
import Hero from "@/components/portfolio/Hero";
import Projects from "@/components/portfolio/Projects";
import About from "@/components/portfolio/About";
import Experience from "@/components/portfolio/Experience";
import Education from "@/components/portfolio/Education";
import Index from "@/pages/Index";
import { DesignStudioPanel } from "@/components/cms/DesignStudioPanel";

type IOEntryCallback = (
  entries: IntersectionObserverEntry[],
  observer: IntersectionObserver
) => void;

const ioInstances: Array<{
  callback: IOEntryCallback;
  observe: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}> = [];

const roInstances: Array<{
  callback: ResizeObserverCallback;
  observe: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}> = [];

class MockIntersectionObserver implements IntersectionObserver {
  public readonly root: Element | Document | null = null;
  public readonly rootMargin = "";
  public readonly thresholds: ReadonlyArray<number> = [0];
  public readonly observe = vi.fn();
  public readonly unobserve = vi.fn();
  public readonly disconnect = vi.fn();
  public readonly takeRecords = vi.fn(() => []);

  public constructor(callback: IOEntryCallback) {
    ioInstances.push({
      callback,
      observe: this.observe,
      disconnect: this.disconnect,
    });
  }
}

class MockResizeObserver implements ResizeObserver {
  public readonly observe = vi.fn();
  public readonly unobserve = vi.fn();
  public readonly disconnect = vi.fn();

  public constructor(callback: ResizeObserverCallback) {
    roInstances.push({
      callback,
      observe: this.observe,
      disconnect: this.disconnect,
    });
  }
}

function mockMatchMedia(opts: {
  reducedMotion?: boolean;
  coarsePointer?: boolean;
  mobileViewport?: boolean;
}) {
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
    matches:
      (query.includes("prefers-reduced-motion") && Boolean(opts.reducedMotion)) ||
      (query.includes("pointer: coarse") && Boolean(opts.coarsePointer)) ||
      (query.includes("max-width: 767px") && Boolean(opts.mobileViewport)) ||
      (query.includes("min-width: 680px") && !opts.mobileViewport),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));
}

function createMock2DContext() {
  return {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    setTransform: vi.fn(),
    createLinearGradient: vi.fn(() => ({
      addColorStop: vi.fn(),
    })),
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
  } as unknown as CanvasRenderingContext2D;
}

const SAMPLE_TIMELINE_ITEMS: DockTimelineItem[] = [
  {
    id: "step-1",
    period: "2025 – Present",
    title: "Lead AI Engineer",
    subtitle: "TILS Edu",
    description: "Built low-latency voice RAG systems.",
  },
  {
    id: "step-2",
    period: "2024 – 2025",
    title: "ML Systems Intern",
    subtitle: "Open Lab",
    description: "Designed inference pipelines.",
  },
  {
    id: "step-3",
    period: "2023 – 2024",
    title: "Research Assistant",
    subtitle: "MLVIT",
    description: "Developed edge telemetry models.",
  },
];

const SAMPLE_EXPERIENCE = [
  {
    title: "AI Systems Engineer",
    company: "TILS Edu",
    duration: "2025 – Present",
    description: "Built low-latency Pipecat + RAG voice systems.",
  },
  {
    title: "Applied ML Intern",
    company: "Research Lab",
    duration: "2024 – 2025",
    description: "Trained structured multi-modal telemetry pipelines.",
  },
];

describe("Design Studio Portfolio Layouts & Components", () => {
  beforeEach(() => {
    ioInstances.length = 0;
    roInstances.length = 0;
    mockCMSState = structuredClone(basePortfolioData);
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    vi.stubGlobal("ResizeObserver", MockResizeObserver);
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1024,
    });
    mockMatchMedia({ reducedMotion: false, coarsePointer: false, mobileViewport: false });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
  });

  describe("DockTimeline", () => {
    it("supports keyboard ArrowUp/ArrowDown/ArrowLeft/ArrowRight and Enter selection with progress bar scaleX", () => {
      const { container } = render(
        <DockTimeline items={SAMPLE_TIMELINE_ITEMS} sectionLabel="Experience" />
      );

      const buttons = screen.getAllByRole("button");
      expect(buttons).toHaveLength(3);
      expect(buttons[0]).toHaveAttribute("aria-current", "step");
      expect(screen.getByText("01 / 03")).toBeInTheDocument();
      expect(screen.getByText("Lead AI Engineer")).toBeInTheDocument();
      expect(screen.getByText("TE")).toBeInTheDocument();

      // Move down with ArrowDown -> focuses step 2 and updates card & scaleX progress bar
      act(() => {
        buttons[0].focus();
        fireEvent.keyDown(buttons[0], { key: "ArrowDown" });
      });

      expect(document.activeElement).toBe(buttons[1]);
      expect(buttons[1]).toHaveAttribute("aria-current", "step");
      expect(screen.getByText("02 / 03")).toBeInTheDocument();
      expect(screen.getByText("ML Systems Intern")).toBeInTheDocument();

      const progressEl = container.querySelector('article [style*="scaleX("]') as HTMLElement;
      expect(progressEl).toBeTruthy();
      expect(progressEl.style.transform).toContain("scaleX(0.6667)");

      // Move right with ArrowRight -> step 3
      act(() => {
        fireEvent.keyDown(buttons[1], { key: "ArrowRight" });
      });
      expect(document.activeElement).toBe(buttons[2]);
      expect(screen.getByText("03 / 03")).toBeInTheDocument();
      expect(screen.getByText("Research Assistant")).toBeInTheDocument();

      // Move up with ArrowUp -> step 2, and ArrowLeft -> step 1
      act(() => {
        fireEvent.keyDown(buttons[2], { key: "ArrowUp" });
      });
      expect(document.activeElement).toBe(buttons[1]);
      act(() => {
        fireEvent.keyDown(buttons[1], { key: "ArrowLeft" });
      });
      expect(document.activeElement).toBe(buttons[0]);

      // Enter activates focused step
      act(() => {
        fireEvent.keyDown(buttons[2], { key: "Enter" });
      });
      expect(screen.getByText("03 / 03")).toBeInTheDocument();
    });

    it("falls back cleanly under prefers-reduced-motion without Gaussian rAF loop", () => {
      mockMatchMedia({ reducedMotion: true });
      const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);

      const { container } = render(
        <DockTimeline items={SAMPLE_TIMELINE_ITEMS} sectionLabel="Education" />
      );

      expect(container.firstChild).toHaveAttribute("data-reduced-motion", "true");
      expect(rafSpy).not.toHaveBeenCalled();

      const buttons = screen.getAllByRole("button");
      act(() => {
        fireEvent.click(buttons[1]);
      });

      expect(screen.getByText("02 / 03")).toBeInTheDocument();
      expect(screen.getByText("ML Systems Intern")).toBeInTheDocument();
      expect(rafSpy).not.toHaveBeenCalled();
    });
  });

  describe("BlobPortraitHero", () => {
    it("renders aspect-[4/5] frame, organic clipPath, and invert duotone fallback when secondaryUrl is omitted", () => {
      const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 7);

      const { container, rerender } = render(
        <BlobPortraitHero primaryUrl="/primary.jpg" name="Shivansh Vyas" />
      );

      expect(container.firstChild).toHaveClass("aspect-[4/5]");
      const clipPathEl = container.querySelector("clipPath");
      expect(clipPathEl).toBeInTheDocument();
      expect(container.querySelectorAll("ellipse")).toHaveLength(3);

      const imgs = container.querySelectorAll("img");
      expect(imgs).toHaveLength(2);
      expect(imgs[1].className).toContain("invert");
      expect(imgs[1].className).toContain("contrast-125");
      expect(imgs[1].className).toContain("grayscale");

      // Idle before pointer interaction -> no rAF loop running
      expect(rafSpy).not.toHaveBeenCalled();

      // Pointer enters -> starts rAF
      act(() => {
        fireEvent.pointerEnter(container.firstChild as Element, {
          clientX: 120,
          clientY: 160,
        });
      });
      expect(rafSpy).toHaveBeenCalled();

      // Custom secondaryUrl omits invert/grayscale classes
      rerender(
        <BlobPortraitHero
          primaryUrl="/primary.jpg"
          secondaryUrl="/secondary.jpg"
          name="Shivansh Vyas"
        />
      );
      const updatedImgs = container.querySelectorAll("img");
      expect(updatedImgs[1]).toHaveAttribute("src", "/secondary.jpg");
      expect(updatedImgs[1].className).not.toContain("invert");
    });

    it("renders static portrait without rAF or clipPath overlay under reduced motion or coarse pointer", () => {
      const rafSpy = vi.spyOn(window, "requestAnimationFrame");
      mockMatchMedia({ reducedMotion: true });

      const reduced = render(
        <BlobPortraitHero primaryUrl="/primary.jpg" name="Shivansh Vyas" />
      );
      expect(reduced.container.firstChild).toHaveAttribute(
        "data-blob-interactive",
        "false"
      );
      expect(reduced.container.querySelector("clipPath")).not.toBeInTheDocument();
      expect(rafSpy).not.toHaveBeenCalled();
      reduced.unmount();

      mockMatchMedia({ reducedMotion: false, coarsePointer: true });
      const coarse = render(
        <BlobPortraitHero primaryUrl="/primary.jpg" name="Shivansh Vyas" />
      );
      expect(coarse.container.firstChild).toHaveAttribute(
        "data-blob-interactive",
        "false"
      );
      expect(coarse.container.querySelector("clipPath")).not.toBeInTheDocument();
      expect(rafSpy).not.toHaveBeenCalled();
    });
  });

  describe("PhyllotaxisStarCanvas", () => {
    it("draws 220 golden-angle stars + 4 concentric rings and pauses offscreen/hidden/reduced-motion", () => {
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);
      const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 15);
      const cancelSpy = vi.spyOn(window, "cancelAnimationFrame");

      // Reduced motion: draws 1 static frame (4 rings + 220 stars + 10 highlight halos = 234 arc calls) and never calls rAF
      mockMatchMedia({ reducedMotion: true });
      const reduced = render(<PhyllotaxisStarCanvas accentColor="#C64A32" />);
      expect(reduced.container.firstChild).toHaveAttribute("data-reduced-motion", "true");
      expect(rafSpy).not.toHaveBeenCalled();
      expect(ctx2d.arc).toHaveBeenCalledTimes(234);

      reduced.unmount();

      // Standard motion: starts rAF, pauses on offscreen IntersectionObserver, resumes, pauses on document.hidden
      mockMatchMedia({ reducedMotion: false });
      ioInstances.length = 0;
      render(<PhyllotaxisStarCanvas />);
      expect(rafSpy).toHaveBeenCalledTimes(1);

      act(() => {
        ioInstances[0].callback(
          [{ isIntersecting: false } as IntersectionObserverEntry],
          {} as IntersectionObserver
        );
      });
      expect(cancelSpy).toHaveBeenCalledWith(15);

      act(() => {
        ioInstances[0].callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver
        );
      });
      expect(rafSpy).toHaveBeenCalledTimes(2);

      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => true,
      });
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(cancelSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe("Projects Layout Modes", () => {
    it("renders stacking-cards with md:sticky, bg-card, and top calc offsets on desktop, and falls back on reduced motion or <768px", () => {
      setMockCMS({ projectsLayout: "stacking-cards" });

      const desktopView = render(
        <MemoryRouter>
          <Projects />
        </MemoryRouter>
      );

      const deck = screen.getByTestId("projects-stacking-cards");
      expect(deck).toBeInTheDocument();
      const cards = deck.querySelectorAll('[data-stacking-card="true"]');
      expect(cards.length).toBeGreaterThan(0);
      expect(cards[0].className).toContain("md:sticky");
      expect(cards[0].className).toContain("bg-card");
      expect((cards[0] as HTMLElement).style.top).toMatch(/5\.5rem/);
      if (cards.length > 1) {
        expect((cards[1] as HTMLElement).style.top).not.toBe(
          (cards[0] as HTMLElement).style.top
        );
      }
      desktopView.unmount();

      // Reduced motion fallback -> standard grid
      mockMatchMedia({ reducedMotion: true });
      const reducedView = render(
        <MemoryRouter>
          <Projects />
        </MemoryRouter>
      );
      expect(screen.getByTestId("projects-grid")).toBeInTheDocument();
      expect(screen.queryByTestId("projects-stacking-cards")).not.toBeInTheDocument();
      reducedView.unmount();

      // Mobile < 768px fallback -> standard grid
      mockMatchMedia({ reducedMotion: false, mobileViewport: true });
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 375,
      });
      render(
        <MemoryRouter>
          <Projects />
        </MemoryRouter>
      );
      expect(screen.getByTestId("projects-grid")).toBeInTheDocument();
      expect(screen.queryByTestId("projects-stacking-cards")).not.toBeInTheDocument();
    });

    it("renders horizontal-rail with sticky viewport track + scaleX progress bar and falls back under reduced motion or <768px", () => {
      setMockCMS({ projectsLayout: "horizontal-rail" });

      const desktopView = render(
        <MemoryRouter>
          <Projects />
        </MemoryRouter>
      );

      const rail = screen.getByTestId("projects-horizontal-rail");
      expect(rail).toBeInTheDocument();
      const progressBar = screen.getByTestId("projects-rail-progress");
      expect(progressBar).toBeInTheDocument();
      expect(progressBar.style.transform).toMatch(/scaleX\(0(\.0+)?\)/);

      // Simulate ResizeObserver measuring overflowWidth > 0 and scroll translating track
      const stageEl = rail.firstElementChild as HTMLElement;
      const trackEl = stageEl.firstElementChild as HTMLElement;
      Object.defineProperty(stageEl, "clientWidth", { configurable: true, value: 800 });
      Object.defineProperty(stageEl, "offsetHeight", { configurable: true, value: 420 });
      Object.defineProperty(trackEl, "scrollWidth", { configurable: true, value: 1600 });

      act(() => {
        roInstances.forEach((ro) => ro.callback([], {} as ResizeObserver));
      });
      expect(rail.style.minHeight).toBe("1220px");

      vi.spyOn(rail, "getBoundingClientRect").mockReturnValue({
        top: -320,
        bottom: 900,
        left: 0,
        right: 800,
        width: 800,
        height: 1220,
        x: 0,
        y: -320,
        toJSON: () => ({}),
      });
      vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
        cb(performance.now());
        return 1;
      });
      act(() => {
        fireEvent.scroll(window);
      });
      expect(trackEl.style.transform).toBe("translate3d(-400.0px, 0, 0)");
      expect(progressBar.style.transform).toBe("scaleX(0.5000)");
      desktopView.unmount();

      // Reduced motion fallback -> standard grid
      mockMatchMedia({ reducedMotion: true });
      const reducedView = render(
        <MemoryRouter>
          <Projects />
        </MemoryRouter>
      );
      expect(screen.getByTestId("projects-grid")).toBeInTheDocument();
      expect(screen.queryByTestId("projects-horizontal-rail")).not.toBeInTheDocument();
      reducedView.unmount();

      // Mobile < 768px fallback -> standard grid
      mockMatchMedia({ reducedMotion: false, mobileViewport: true });
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 375,
      });
      render(
        <MemoryRouter>
          <Projects />
        </MemoryRouter>
      );
      expect(screen.getByTestId("projects-grid")).toBeInTheDocument();
      expect(screen.queryByTestId("projects-horizontal-rail")).not.toBeInTheDocument();
    });
  });

  describe("Hero Layout Modes & Effects", () => {
    it("renders blob-reveal with BlobPortraitHero and hand-drawn SVG pointer", () => {
      setMockCMS({
        heroLayout: "blob-reveal",
        themePreset: "hand-drawn",
        heroBackgroundEffect: "contour",
      });
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);

      const { container } = render(<Hero />);
      const section = container.querySelector("section#home");
      expect(section).toHaveAttribute("data-hero-layout", "blob-reveal");
      expect(container.querySelector("clipPath")).toBeInTheDocument();
      expect(container.querySelector('[data-hand-drawn-pointer="true"]')).toBeInTheDocument();
      expect(container.querySelector(".bg-background\\/35")).toBeInTheDocument();
    });

    it("renders poster-parallax with bounded clamp fontSize, crop frame, and respects prefers-reduced-motion", () => {
      setMockCMS({ heroLayout: "poster-parallax" });

      const normalView = render(<Hero />);
      const section = normalView.container.querySelector("section#home");
      expect(section).toHaveAttribute("data-hero-layout", "poster-parallax");
      expect(section).toHaveTextContent("Poster Edition · Depth Stage");

      const h1 = screen.getByRole("heading", { level: 1 });
      expect(h1.getAttribute("data-poster-font-size")).toMatch(/^clamp\(/);
      normalView.unmount();

      mockMatchMedia({ reducedMotion: true });
      render(<Hero />);
      const reducedH1 = screen.getByRole("heading", { level: 1 });
      const copyContainer = reducedH1.parentElement as HTMLElement;
      expect(copyContainer.style.transform).toBe("");
    });
  });

  describe("About Layout Modes", () => {
    it("renders clip-manifesto with 34% opacity base + clip-path inset overlay and static 100% fallback under reduced motion", () => {
      setMockCMS({ aboutLayout: "clip-manifesto", themePreset: "hand-drawn" });

      const normalView = render(<About />);
      expect(normalView.container.querySelector("section#about")).toHaveAttribute(
        "data-about-layout",
        "clip-manifesto"
      );

      const manifesto = screen.getByTestId("about-clip-manifesto");
      const baseText = manifesto.querySelector(".opacity-\\[0\\.34\\]");
      const overlay = screen.getByTestId("about-clip-overlay");
      expect(baseText).toBeInTheDocument();
      expect(overlay).toHaveAttribute("aria-hidden", "true");
      expect(overlay.style.clipPath).toContain("inset(");

      // Hand-drawn post-it certifications surface
      const postit = screen.getByTestId("about-certifications-postit");
      expect(postit.className).toContain("bg-[#fff9c4]");
      expect(postit.className).toContain("text-[#2d2d2d]");
      expect(postit.className).toContain("md:-rotate-1");
      normalView.unmount();

      // Reduced motion fallback -> static 100% revealed
      mockMatchMedia({ reducedMotion: true });
      render(<About />);
      expect(screen.getByTestId("about-clip-overlay").style.clipPath).toBe(
        "inset(0% 0 0 0)"
      );
    });
  });

  describe("Experience, Education & Index Integration", () => {
    it("renders dock-magnifier and observatory-starfield timeline modes across Experience and Education", () => {
      setMockCMS(
        { timelineLayout: "dock-magnifier" },
        { experience: SAMPLE_EXPERIENCE }
      );
      const expDock = render(<Experience />);
      expect(expDock.container.querySelector("section#experience")).toHaveAttribute(
        "data-timeline-layout",
        "dock-magnifier"
      );
      expect(expDock.getAllByRole("button").length).toBe(2);
      expDock.unmount();

      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);
      setMockCMS(
        { timelineLayout: "observatory-starfield" },
        { experience: SAMPLE_EXPERIENCE }
      );

      const expObs = render(<Experience />);
      expect(expObs.getByTestId("experience-observatory-starfield")).toBeInTheDocument();
      expect(expObs.container.querySelector("canvas")).toBeInTheDocument();
      expObs.unmount();

      const eduObs = render(<Education />);
      expect(eduObs.getByTestId("education-observatory-cards")).toBeInTheDocument();
      expect(eduObs.getByText("01")).toBeInTheDocument();
      eduObs.unmount();
    });

    it("mounts page-wide EffectsStage inside Index with settings cursorEffect & filmGrainEnabled", async () => {
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);
      setMockCMS({
        cursorEffect: "ribbons",
        filmGrainEnabled: true,
        themePrimaryColor: "#10b981",
        effectIntensity: 0.65,
      });

      const { container } = render(
        <MemoryRouter>
          <Index />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(container.querySelector('[data-testid="effects-film-grain"]')).toBeInTheDocument();
        expect(container.querySelector("canvas")).toBeInTheDocument();
      });
    });
  });

  describe("Theme Auto-Swap & Preset Defaults", () => {
    it("rotates cleanly across all 4 presets every 7 days by default and supports custom day intervals", () => {
      const anchorIso = "2026-01-01T00:00:00.000Z";
      const anchorMs = Date.parse(anchorIso);
      const dayMs = 86_400_000;

      const baseSettings: Partial<Settings> = {
        themePreset: "editorial",
        themeAutoSwapEnabled: true,
        themeAutoSwapAnchor: anchorIso,
        themePrimaryColor: "#2563eb",
        themeFontFamily: "Inter",
      };

      // Day 0 keeps base preset + custom appearance
      const day0 = resolveEffectiveThemeSettings(baseSettings, anchorMs);
      expect(day0.preset).toBe("editorial");
      expect(day0.intervalDays).toBe(7);
      expect(day0.accentColor).toBe("#2563eb");
      expect(day0.fontFamily).toBe("Inter");

      // Day 7 swaps to hand-drawn with its signature default colors & font
      const day7 = resolveEffectiveThemeSettings(baseSettings, anchorMs + 7 * dayMs);
      expect(day7.preset).toBe("hand-drawn");
      expect(day7.accentColor).toBe(THEME_PRESET_DEFAULTS["hand-drawn"].accentColor);
      expect(day7.fontFamily).toBe(THEME_PRESET_DEFAULTS["hand-drawn"].fontFamily);

      // Day 14 swaps to print-editorial
      const day14 = resolveEffectiveThemeSettings(baseSettings, anchorMs + 14 * dayMs);
      expect(day14.preset).toBe("print-editorial");
      expect(day14.accentColor).toBe(THEME_PRESET_DEFAULTS["print-editorial"].accentColor);
      expect(day14.fontFamily).toBe(THEME_PRESET_DEFAULTS["print-editorial"].fontFamily);

      // Day 21 swaps to observatory
      const day21 = resolveEffectiveThemeSettings(baseSettings, anchorMs + 21 * dayMs);
      expect(day21.preset).toBe("observatory");
      expect(day21.accentColor).toBe(THEME_PRESET_DEFAULTS.observatory.accentColor);
      expect(day21.fontFamily).toBe(THEME_PRESET_DEFAULTS.observatory.fontFamily);

      // Day 28 advances to kilnwave and day 63 wraps across all 9 presets back to editorial
      const day28 = resolveEffectiveThemeSettings(baseSettings, anchorMs + 28 * dayMs);
      expect(day28.preset).toBe("kilnwave");

      const day63 = resolveEffectiveThemeSettings(baseSettings, anchorMs + 63 * dayMs);
      expect(day63.preset).toBe("editorial");

      // Custom 3-day interval rotates on day 3 and exposes exact timing fields
      const custom3d = resolveEffectiveThemeSettings(
        { ...baseSettings, themeAutoSwapDays: 3 },
        anchorMs + 3 * dayMs + 3_600_000
      );
      expect(custom3d.preset).toBe("hand-drawn");
      expect(custom3d.intervalDays).toBe(3);
      expect(custom3d.elapsedPeriods).toBe(1);
      expect(custom3d.lastSwapAtMs).toBe(anchorMs + 3 * dayMs);
      expect(custom3d.nextSwapAtMs).toBe(anchorMs + 6 * dayMs);
      expect(custom3d.remainingMs).toBe(3 * dayMs - 3_600_000);
      expect(formatAutoSwapCountdown(custom3d.remainingMs)).toBe("2d 23h 00m 00s");
      expect(formatAutoSwapCountdown(45 * 60_000 + 9_000)).toBe("45m 09s");
      expect(formatAutoSwapDateTime(custom3d.nextSwapAtMs)).not.toBe("--");
    });

    it("renders exact swap timestamps, remaining countdown, and Reset Timer inside DesignStudioPanel", () => {
      const twoHoursMs = 2 * 3_600_000;
      const anchorIso = new Date(Date.now() - twoHoursMs).toISOString();
      const onUpdate = vi.fn();

      render(
        <DesignStudioPanel
          settings={{
            themePreset: "hand-drawn",
            themeAutoSwapEnabled: true,
            themeAutoSwapDays: 1,
            themeAutoSwapAnchor: anchorIso,
          }}
          onUpdate={onUpdate}
          onResetDesignDefaults={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Design Studio/i }));

      expect(screen.getByText(/Started \/ Last Swap/i)).toBeInTheDocument();
      expect(screen.getByText(/Next Exact Swap/i)).toBeInTheDocument();
      expect(screen.getByText(/Remaining:\s*(21h|22h)/i)).toBeInTheDocument();
      expect(screen.getByRole("progressbar", { name: /Theme swap cycle progress/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Reset Timer/i }));
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          themePreset: "hand-drawn",
          themeAutoSwapAnchor: expect.any(String),
        })
      );
    });

    it("preserves existing auto-swap anchor timer when clicking a theme card to preview", () => {
      const fiveHoursAgoIso = new Date(Date.now() - 5 * 3_600_000).toISOString();
      const onUpdate = vi.fn();

      render(
        <DesignStudioPanel
          settings={{
            themePreset: "hand-drawn",
            themeAutoSwapEnabled: true,
            themeAutoSwapDays: 1,
            themeAutoSwapAnchor: fiveHoursAgoIso,
          }}
          onUpdate={onUpdate}
          onResetDesignDefaults={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Design Studio/i }));
      fireEvent.click(screen.getByRole("button", { name: /Softly Analog Wellness/i }));

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          themePreset: "softly",
          themeAutoSwapAnchor: fiveHoursAgoIso,
        })
      );
    });

    it("renders Auto-Swap toggle, 7-day default interval editor, and preset default sync inside DesignStudioPanel", () => {
      const onUpdate = vi.fn();
      render(
        <DesignStudioPanel
          settings={{ themePreset: "editorial", themeAutoSwapEnabled: false }}
          onUpdate={onUpdate}
          onResetDesignDefaults={vi.fn()}
        />
      );

      // Expand accordion
      fireEvent.click(screen.getByRole("button", { name: /Design Studio/i }));

      // Toggle Auto-Swap On
      const autoSwapBtn = screen.getByRole("button", { name: /Auto-Swap: Off/i });
      fireEvent.click(autoSwapBtn);
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          themeAutoSwapEnabled: true,
          themeAutoSwapDays: 7,
        })
      );

      // Update interval days input (defaults to 7)
      const daysInput = screen.getByLabelText(/Swap every/i) as HTMLInputElement;
      expect(daysInput.value).toBe("7");
      fireEvent.change(daysInput, { target: { value: "14" } });
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ themeAutoSwapDays: 14 })
      );

      // Selecting Print Editorial automatically sets its Crimson + Anton defaults
      fireEvent.click(screen.getByRole("button", { name: /Warm Print Editorial/i }));
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          themePreset: "print-editorial",
          themePrimaryColor: THEME_PRESET_DEFAULTS["print-editorial"].accentColor,
          themeFontFamily: THEME_PRESET_DEFAULTS["print-editorial"].fontFamily,
        })
      );
    });
  });
});
