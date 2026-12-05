import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clamp,
  colorToHue,
  deriveAccentPalette,
  parseColorToRgb,
} from "./effectUtils";
import ContourWaveCanvas from "./ContourWaveCanvas";
import LightningBackground from "./LightningBackground";
import LiquidEtherBackground from "./LiquidEtherBackground";
import RibbonsCursor from "./RibbonsCursor";
import TubesBackground from "./TubesBackground";
import EffectsStage from "./EffectsStage";

type ObserverCallback = (
  entries: IntersectionObserverEntry[],
  observer: IntersectionObserver
) => void;

const observerInstances: Array<{
  callback: ObserverCallback;
  disconnect: ReturnType<typeof vi.fn>;
  observe: ReturnType<typeof vi.fn>;
}> = [];

class MockIntersectionObserver implements IntersectionObserver {
  public readonly root: Element | Document | null = null;
  public readonly rootMargin: string = "";
  public readonly thresholds: ReadonlyArray<number> = [0];
  public readonly observe = vi.fn();
  public readonly unobserve = vi.fn();
  public readonly disconnect = vi.fn();
  public readonly takeRecords = vi.fn(() => []);

  public constructor(callback: ObserverCallback) {
    observerInstances.push({
      callback,
      disconnect: this.disconnect,
      observe: this.observe,
    });
  }
}

class MockResizeObserver implements ResizeObserver {
  public readonly observe = vi.fn();
  public readonly unobserve = vi.fn();
  public readonly disconnect = vi.fn();
}

function mockMatchMedia(opts: { reducedMotion?: boolean; coarsePointer?: boolean }) {
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
    matches:
      (query.includes("prefers-reduced-motion") && Boolean(opts.reducedMotion)) ||
      (query.includes("pointer: coarse") && Boolean(opts.coarsePointer)),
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

function createMockWebGLContext() {
  const calls = {
    deleteBuffer: vi.fn(),
    deleteShader: vi.fn(),
    deleteProgram: vi.fn(),
    uniform1f: vi.fn(),
    drawArrays: vi.fn(),
  };

  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    COLOR_BUFFER_BIT: 0x4000,
    TRIANGLES: 0x0004,
    createShader: vi.fn(() => ({}) as WebGLShader),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    deleteShader: calls.deleteShader,
    createProgram: vi.fn(() => ({}) as WebGLProgram),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    deleteProgram: calls.deleteProgram,
    createBuffer: vi.fn(() => ({}) as WebGLBuffer),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    deleteBuffer: calls.deleteBuffer,
    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((_p: WebGLProgram, name: string) => ({ name })),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    useProgram: vi.fn(),
    uniform2f: vi.fn(),
    uniform1f: calls.uniform1f,
    drawArrays: calls.drawArrays,
    getExtension: vi.fn(() => ({ loseContext: vi.fn() })),
  } as unknown as WebGLRenderingContext;

  return { gl, calls };
}

describe("WebGL & Canvas FX System", () => {
  beforeEach(() => {
    observerInstances.length = 0;
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    vi.stubGlobal("ResizeObserver", MockResizeObserver);
    mockMatchMedia({ reducedMotion: false, coarsePointer: false });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
  });

  describe("effectUtils", () => {
    it("clamps numbers and handles non-finite inputs safely", () => {
      expect(clamp(1.5, 0.15, 0.85)).toBe(0.85);
      expect(clamp(0.05, 0.15, 0.85)).toBe(0.15);
      expect(clamp(Number.NaN, 0.15, 0.85)).toBe(0.15);
    });

    it("parses hex, rgb, and hsl colors and converts to HSV hue", () => {
      expect(parseColorToRgb("#10b981")).toEqual([16, 185, 129]);
      expect(parseColorToRgb("#fff")).toEqual([255, 255, 255]);
      expect(parseColorToRgb("rgb(12, 34, 56)")).toEqual([12, 34, 56]);
      expect(parseColorToRgb("hsl(160, 84%, 39%)")).toEqual([16, 183, 127]);

      expect(colorToHue("#ff0000")).toBeCloseTo(0, 1);
      expect(colorToHue("#00ff00")).toBeCloseTo(120, 1);
      expect(colorToHue("#0000ff")).toBeCloseTo(240, 1);
      expect(colorToHue("#10b981")).toBeCloseTo(160, 0);
      expect(deriveAccentPalette("#10b981")).toHaveLength(3);
    });
  });

  describe("ContourWaveCanvas", () => {
    it("draws 22 stacked contour lines and stops rAF under prefers-reduced-motion", () => {
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);
      const rafSpy = vi
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation(() => 1);
      mockMatchMedia({ reducedMotion: true });

      const { container, unmount } = render(
        <ContourWaveCanvas accentColor="#10b981" intensity={0.6} />
      );

      expect(container.firstChild).toHaveAttribute("data-reduced-motion", "true");
      expect(ctx2d.stroke).toHaveBeenCalledTimes(22);
      expect(rafSpy).not.toHaveBeenCalled();

      unmount();
      expect(observerInstances[0]?.disconnect).toHaveBeenCalled();
    });

    it("pauses animation when offscreen via IntersectionObserver and resumes when visible", () => {
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);
      const rafSpy = vi
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation(() => 42);
      const cancelSpy = vi.spyOn(window, "cancelAnimationFrame");

      render(<ContourWaveCanvas />);
      expect(rafSpy).toHaveBeenCalledTimes(1);

      act(() => {
        observerInstances[0].callback(
          [{ isIntersecting: false } as IntersectionObserverEntry],
          {} as IntersectionObserver
        );
      });
      expect(cancelSpy).toHaveBeenCalledWith(42);

      act(() => {
        observerInstances[0].callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver
        );
      });
      expect(rafSpy).toHaveBeenCalledTimes(2);

      // Pause cleanly when document.hidden becomes true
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

  describe("LightningBackground", () => {
    it("maps accentColor to HSV hue, renders radial scrim, and deletes WebGL resources on unmount", () => {
      const { gl, calls } = createMockWebGLContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl);
      const rafSpy = vi
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation(() => 11);

      const { container, unmount } = render(
        <LightningBackground accentColor="#38bdf8" intensity={0.8} />
      );

      expect(rafSpy).toHaveBeenCalledTimes(1);
      expect(container.querySelector("canvas")).toBeInTheDocument();
      // Subtle radial scrim overlay exists
      expect(container.querySelectorAll("div").length).toBeGreaterThanOrEqual(2);

      unmount();
      expect(calls.deleteBuffer).toHaveBeenCalledTimes(1);
      expect(calls.deleteShader).toHaveBeenCalledTimes(2);
      expect(calls.deleteProgram).toHaveBeenCalledTimes(1);
    });

    it("disables animation under prefers-reduced-motion and degrades gracefully without WebGL", () => {
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
      const rafSpy = vi.spyOn(window, "requestAnimationFrame");
      mockMatchMedia({ reducedMotion: true });

      const { container } = render(<LightningBackground accentColor="#10b981" />);
      expect(container.firstChild).toHaveAttribute("data-reduced-motion", "true");
      expect(container.querySelector("canvas")).not.toBeInTheDocument();
      expect(rafSpy).not.toHaveBeenCalled();
    });
  });

  describe("LiquidEtherBackground", () => {
    it("respects prefers-reduced-motion with static tint and clamps intensity opacity 0.15-0.85", () => {
      mockMatchMedia({ reducedMotion: true });

      const { container, rerender } = render(
        <LiquidEtherBackground colors={["#10b981"]} intensity={0} />
      );
      const el = container.firstChild as HTMLElement;
      expect(el).toHaveAttribute("data-reduced-motion", "true");
      expect(container.querySelector("canvas")).not.toBeInTheDocument();
      expect(parseFloat(el.style.opacity)).toBeCloseTo(0.15, 2);

      rerender(<LiquidEtherBackground colors={["#10b981"]} intensity={1} />);
      expect(parseFloat(el.style.opacity)).toBeCloseTo(0.85, 2);
    });

    it("maps intensity smoothly to container opacity 0.15-0.85 when WebGL unavailable", () => {
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
      const { container, rerender } = render(
        <LiquidEtherBackground intensity={0} />
      );
      const el = container.firstChild as HTMLElement;
      expect(parseFloat(el.style.opacity)).toBeCloseTo(0.15, 2);

      rerender(<LiquidEtherBackground intensity={0.5} />);
      expect(parseFloat(el.style.opacity)).toBeCloseTo(0.5, 2);

      rerender(<LiquidEtherBackground intensity={1} />);
      expect(parseFloat(el.style.opacity)).toBeCloseTo(0.85, 2);
    });
  });

  describe("TubesBackground", () => {
    it("degrades gracefully to null under prefers-reduced-motion or offline mode", () => {
      mockMatchMedia({ reducedMotion: true });
      const reduced = render(<TubesBackground />);
      expect(reduced.container.firstChild).toBeNull();

      mockMatchMedia({ reducedMotion: false });
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      const offline = render(<TubesBackground />);
      expect(offline.container.firstChild).toBeNull();
    });

    it("degrades gracefully to null when WebGL is unsupported", () => {
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
      const { container } = render(<TubesBackground />);
      expect(container.firstChild).toBeNull();
    });
  });

  describe("RibbonsCursor", () => {
    it("stops completely under prefers-reduced-motion or coarse pointer devices", () => {
      mockMatchMedia({ reducedMotion: true });
      const reduced = render(<RibbonsCursor />);
      expect(reduced.container.firstChild).toBeNull();

      mockMatchMedia({ reducedMotion: false, coarsePointer: true });
      const coarse = render(<RibbonsCursor />);
      expect(coarse.container.firstChild).toBeNull();
    });

    it("renders pointer-events-none fixed canvas, wakes on pointermove, and sleeps rAF when idle", () => {
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);

      let queuedFrame: FrameRequestCallback | null = null;
      let nextId = 1;
      const rafSpy = vi
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation((cb: FrameRequestCallback) => {
          queuedFrame = cb;
          return nextId++;
        });

      const { container } = render(<RibbonsCursor accentColor="#10b981" />);
      const canvas = container.querySelector("canvas") as HTMLCanvasElement;
      expect(canvas).toBeInTheDocument();
      expect(canvas.className).toContain("pointer-events-none");
      expect(canvas.className).toContain("fixed");
      expect(canvas.className).toContain("z-30");
      // Never runs rAF until pointer actually moves
      expect(rafSpy).not.toHaveBeenCalled();

      act(() => {
        fireEvent.pointerMove(window, { clientX: 200, clientY: 180 });
      });
      expect(rafSpy).toHaveBeenCalledTimes(1);

      // Simulate time advancing well past idle fade threshold -> loop sleeps automatically
      let now = performance.now();
      for (let i = 0; i < 60 && queuedFrame !== null; i++) {
        const cb: FrameRequestCallback = queuedFrame;
        queuedFrame = null;
        now += 32;
        act(() => {
          cb(now);
        });
      }

      expect(queuedFrame).toBeNull();
    });
  });

  describe("EffectsStage", () => {
    it("renders nothing when backgroundEffect and cursorEffect are none and filmGrainEnabled is false", () => {
      const { container } = render(
        <EffectsStage
          backgroundEffect="none"
          cursorEffect="none"
          filmGrainEnabled={false}
        />
      );
      expect(container.firstChild).toBeNull();
    });

    it("lazy-loads selected background effect, film grain feTurbulence plate, and cursor overlay", async () => {
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);

      const { container } = render(
        <EffectsStage
          backgroundEffect="contour"
          cursorEffect="ribbons"
          filmGrainEnabled={true}
          accentColor="#10b981"
          intensity={0.6}
        />
      );

      await waitFor(() => {
        expect(container.querySelectorAll("canvas").length).toBe(2);
      });

      const grain = container.querySelector('[data-testid="effects-film-grain"]');
      expect(grain).toBeInTheDocument();
      expect(grain).toHaveClass("opacity-[0.04]");
      expect(grain).toHaveClass("pointer-events-none");
    });

    it("renders at most one background canvas when switching backgroundEffect", async () => {
      const ctx2d = createMock2DContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx2d);

      const { container, rerender } = render(
        <EffectsStage backgroundEffect="contour" cursorEffect="none" />
      );

      await waitFor(() => {
        expect(container.querySelectorAll("canvas").length).toBe(1);
      });

      const { gl } = createMockWebGLContext();
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl);

      rerender(
        <EffectsStage backgroundEffect="lightning" cursorEffect="none" />
      );

      await waitFor(() => {
        expect(container.querySelectorAll("canvas").length).toBe(1);
      });

      rerender(<EffectsStage backgroundEffect="none" cursorEffect="none" />);
      expect(container.firstChild).toBeNull();
    });
  });
});
