import { logger } from "@/utils/logger";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/**
 * Rapid word-burst reveal for single-packet responses (cached hits / fast-path answers)
 * so instant server replies still glide cleanly without adding multi-second artificial delay.
 */
export async function streamBufferedText(
  fullText: string,
  onToken?: (accumulated: string) => void
): Promise<void> {
  if (!onToken || !fullText) return;

  let cursor = 0;
  const total = fullText.length;
  const chunkChars = Math.max(18, Math.ceil(total / 12));

  while (cursor < total) {
    let next = Math.min(total, cursor + chunkChars);
    while (next < total && !/\s/.test(fullText[next])) {
      next++;
    }
    cursor = Math.min(total, next + 1);
    onToken(fullText.slice(0, cursor));
    if (cursor < total) {
      await new Promise((r) => setTimeout(r, 8));
    }
  }
}

/**
 * Sends the query and recent conversation turns to `/api/chat` with SSE streaming enabled.
 * Calls `onToken(fullSoFar)` immediately as tokens arrive; falls back cleanly to fast local
 * word-burst only when a non-chunked or single-event response is returned.
 */
export async function getRAGResponse(
  message: string,
  maxTokens?: number,
  chatbotModel?: string,
  chatbotBaseUrl?: string,
  history: ChatTurn[] = [],
  onToken?: (accumulatedText: string) => void
): Promise<string | null> {
  logger.info("RAGService", `Requesting server-side RAG for query: "${message}"`);

  const res = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message,
      history: history.slice(-4),
      maxTokens,
      model: chatbotModel,
      customBaseUrl: chatbotBaseUrl,
      stream: Boolean(onToken),
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (res.status === 503) {
    const body = await res.json().catch(() => ({}));
    if (body?.code === "NO_API_KEY") {
      logger.warn("RAGService", "Server has no OpenAI API key configured. Falling back to local assistant.");
      return null;
    }
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`RAG API returned HTTP ${res.status}: ${errBody}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream") && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let accumulated = "";
    let deltaEvents = 0;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const evt = JSON.parse(jsonStr);
          if (typeof evt.delta === "string" && evt.delta.length > 0) {
            accumulated += evt.delta;
            deltaEvents++;
            // Stream real incremental SSE chunks immediately with zero timer lag;
            // buffered single-blob replies drip cleanly right after stream EOF.
            if (!evt.buffered) {
              onToken?.(accumulated);
            }
          } else if (evt.done) {
            logger.info(
              "RAGService",
              `RAG streamed in ${evt.latencyMs ?? "?"}ms (retrieval=${evt.retrievalMs ?? "?"}ms, llm=${evt.llmMs ?? "?"}ms, cacheHit=${Boolean(evt.cacheHit)}, fastPath=${Boolean(evt.fastPath)}, sources=${(evt.sources || []).join(", ")})`
            );
          }
        } catch {
          // Ignore partial/malformed SSE event
        }
      }
    }

    if (!accumulated.trim()) {
      throw new Error("Empty streamed response from /api/chat");
    }

    // Single monolithic fast-path/cached SSE payload: release cleanly with ~90ms word-burst
    if (onToken && deltaEvents === 1) {
      await streamBufferedText(accumulated, onToken);
    }

    return accumulated;
  }

  const data = await res.json();
  if (typeof data?.answer !== "string") {
    throw new Error("Invalid response format from /api/chat");
  }

  await streamBufferedText(data.answer, onToken);
  logger.info(
    "RAGService",
    `RAG completed in ${data.latencyMs ?? "?"}ms (retrieval=${data.retrievalMs ?? "?"}ms, llm=${data.llmMs ?? "?"}ms, cacheHit=${Boolean(data.cacheHit)}, sources=${(data.sources || []).join(", ")})`
  );
  return data.answer;
}
