import { describe, it, expect, vi } from "vitest";

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: vi.fn(),
}));

import { formatPageWithLinks } from "@/lib/pdfExtractor";

describe("pdfExtractor link annotation extraction", () => {
  it("pairs clickable PDF Link annotations inline with their overlapping anchor text", () => {
    const items = [
      { str: "Voice AI Agent —", transform: [1, 0, 0, 1, 20, 700], width: 90, height: 12 },
      { str: "GitHub", transform: [1, 0, 0, 1, 120, 700], width: 40, height: 12 },
      { str: "| Built with FastAPI", transform: [1, 0, 0, 1, 170, 700], width: 100, height: 12 },
    ];
    const annotations = [
      {
        subtype: "Link",
        url: "https://github.com/Shivanshvyas1729/voice-ai",
        rect: [118, 698, 165, 714],
      },
    ];

    const out = formatPageWithLinks(items, annotations);
    expect(out).toContain("[GitHub](https://github.com/Shivanshvyas1729/voice-ai)");
    expect(out).toContain("Voice AI Agent —");
    expect(out).not.toContain("Embedded Links:");
  });

  it("appends unmatched icon-only PDF links as Embedded Links", () => {
    const items = [
      { str: "Shivansh Vyas", transform: [1, 0, 0, 1, 20, 750], width: 80, height: 14 },
    ];
    const annotations = [
      {
        subtype: "Link",
        url: "https://linkedin.com/in/shivansh",
        rect: [300, 748, 316, 764],
      },
      {
        subtype: "Link",
        url: "mailto:shivansh@example.com",
        rect: [330, 748, 346, 764],
      },
    ];

    const out = formatPageWithLinks(items, annotations);
    expect(out).toContain("Embedded Links:");
    expect(out).toContain("https://linkedin.com/in/shivansh");
    expect(out).toContain("mailto:shivansh@example.com");
  });
});
