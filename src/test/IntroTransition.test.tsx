import { render, screen, fireEvent, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import IntroTransition from "@/components/portfolio/IntroTransition";

describe("IntroTransition (Namaste curtain)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders Namaste greeting, hairline, subtitle, and Skip button into document.body", () => {
    const onComplete = vi.fn();
    render(<IntroTransition onComplete={onComplete} duration={1700} />);

    expect(screen.getByText("नमस्ते")).toBeInTheDocument();
    expect(screen.getByText("Namaste")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /skip/i })).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("still displays Namaste briefly when prefers-reduced-motion is reduce instead of vanishing immediately", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));

    const onComplete = vi.fn();
    render(<IntroTransition onComplete={onComplete} />);

    expect(screen.getByText("नमस्ते")).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("completes immediately when Skip is clicked", () => {
    const onComplete = vi.fn();
    render(<IntroTransition onComplete={onComplete} />);

    fireEvent.click(screen.getByRole("button", { name: /skip/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
