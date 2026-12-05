import { describe, it, expect, vi, afterEach } from "vitest";
import { getRAGResponse } from "@/services/ragService";

describe("RAG Service SSE streaming & fallback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("streams live SSE deltas progressively to onToken", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'data: {"delta":"Shivansh built "}\n\n',
      'data: {"delta":"a Voice AI "}\n\n',
      'data: {"delta":"agent."}\n\n',
      'data: {"done":true,"sources":["projects.yaml:#1"],"retrievalMs":2,"llmMs":150,"latencyMs":155}\n\n',
    ];

    const stream = new ReadableStream({
      start(controller) {
        for (const c of chunks) {
          controller.enqueue(encoder.encode(c));
        }
        controller.close();
      },
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      })
    );

    const updates: string[] = [];
    const final = await getRAGResponse("voice ai", undefined, undefined, undefined, [], (acc) =>
      updates.push(acc)
    );

    expect(final).toBe("Shivansh built a Voice AI agent.");
    expect(updates.length).toBeGreaterThan(1);
    expect(updates[updates.length - 1]).toBe(final);
    for (let i = 1; i < updates.length; i++) {
      expect(final.startsWith(updates[i])).toBe(true);
      expect(updates[i].length).toBeGreaterThan(updates[i - 1].length);
    }
  });

  it("smoothly drips word-paced tokens when backend returns single buffered JSON", async () => {
    const body = JSON.stringify({
      answer: "Shivansh specializes in Voice AI, RAG pipelines, FastAPI, and cloud deployment.",
      sources: ["portfolio.yaml:personal"],
      retrievalMs: 1,
      llmMs: 200,
      latencyMs: 201,
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(body, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const updates: string[] = [];
    const final = await getRAGResponse("skills", undefined, undefined, undefined, [], (acc) =>
      updates.push(acc)
    );

    expect(final).toContain("Voice AI");
    expect(updates.length).toBeGreaterThan(1);
    expect(updates[updates.length - 1]).toBe(final);
  });
});
