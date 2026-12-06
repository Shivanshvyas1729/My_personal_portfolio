// @vitest-environment node
import { describe, it, expect } from "vitest";
import { compileKnowledgeChunks, retrieveWithConfidence, tryBuildFastPortfolioAnswer } from "../../api/chat";

const samplePortfolio = `
personal:
  name: Shivansh Vyas
  title: AI Engineer
  email: shivansh@example.com
  github: https://github.com/Shivanshvyas1729
skills:
  categories:
    - title: AI & LLMs
      items: [PyTorch, LangChain, RAG]
`;

const sampleProjects = `
projects:
  - id: 1
    title: Voice AI Agent
    domain: Media & Entertainment
    description: Low-latency real-time telephony voice bot.
    tech: [LiveKit, FastAPI, Groq]
    github: https://github.com/Shivanshvyas1729/voice-ai
  - id: 2
    title: Weather Radar Forecaster
    domain: Meteorology
    description: Deep learning thunderstorm nowcasting model.
    tech: [TensorFlow, Python]
`;

describe("RAG Retrieval & Adaptive Scope Confidence", () => {
  const chunks = compileKnowledgeChunks(samplePortfolio, sampleProjects, null, null);

  it("compiles a compact projects-catalog overview chunk for broad queries", () => {
    const catalog = chunks.find((c) => c.id === "projects-catalog");
    expect(catalog).toBeDefined();
    expect(catalog?.text).toContain("Voice AI Agent");
    expect(catalog?.text).toContain("Weather Radar Forecaster");
  });

  it("retrieves with high confidence when matching portfolio projects", () => {
    const result = retrieveWithConfidence("Show me your Voice AI projects", chunks, 4);
    expect(result.topScore).toBeGreaterThanOrEqual(1.8);
    expect(result.chunks.some((c) => c.id === "project-1" || c.id === "projects-catalog")).toBe(true);
    expect(result.chunks.some((c) => c.id === "profile-overview")).toBe(true);
  });

  it("expands conversational synonyms locally without an extra LLM round-trip", () => {
    const start = performance.now();
    const result = retrieveWithConfidence("What apps has he built?", chunks, 4);
    const elapsedMs = performance.now() - start;
    expect(result.topScore).toBeGreaterThanOrEqual(0.8);
    expect(result.chunks.some((c) => c.id === "projects-catalog" || c.id.startsWith("project-"))).toBe(true);
    expect(elapsedMs).toBeLessThan(25);
  });

  it("signals low confidence on unrelated queries so adaptive recall & scope guard trigger", () => {
    const result = retrieveWithConfidence("chocolate cake baking recipe temperature", chunks, 4);
    expect(result.topScore).toBeLessThan(1.8);
    expect(result.matchedCount).toBe(0);
  });

  it("answers structured portfolio queries in <5ms with complete markdown links and defers analytical comparisons", () => {
    const structured = {
      portfolio: {
        personal: { name: "Shivansh Vyas", email: "shivansh@example.com", github: "https://github.com/Shivanshvyas1729" },
      },
      projects: [
        {
          id: 1,
          title: "Voice AI Agent",
          domain: "Media",
          description: "Low-latency telephony voice bot.",
          github: "https://github.com/Shivanshvyas1729/voice-ai",
          live: "https://voice.example.com",
        },
        {
          id: 2,
          title: "Automated CI Reviewer",
          domain: "DevTools",
          description: "Automated pull request triage and review pipeline.",
          github: "https://github.com/Shivanshvyas1729/ci-reviewer",
        },
      ],
      blogs: [],
    };

    const t0 = performance.now();
    const fast = tryBuildFastPortfolioAnswer("Show me your projects", 0, structured);
    const elapsedMs = performance.now() - t0;

    expect(fast).not.toBeNull();
    expect(elapsedMs).toBeLessThan(5);
    expect(fast?.answer).toContain("[GitHub](https://github.com/Shivanshvyas1729/voice-ai)");
    expect(fast?.answer).toContain("[Live Demo](https://voice.example.com)");
    expect(fast?.answer).toContain("Automated CI Reviewer");

    // Comparison / architectural questions defer to full LLM RAG
    expect(tryBuildFastPortfolioAnswer("Compare Voice AI vs Automated CI Reviewer architecture", 0, structured)).toBeNull();
  });
});
