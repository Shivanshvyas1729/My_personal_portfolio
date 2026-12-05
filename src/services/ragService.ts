import { logger } from "@/utils/logger";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/**
 * Decoupled smooth token streamer: feeds incoming SSE text into a target buffer and flushes
 * word-by-word across animation ticks so React 18 never batches multi-delta TCP bursts
 * (or buffered upstream proxies) into a single abrupt render.
 */
function createSmoothStreamer(onToken?: (accumulated: string) => void) {
  let target = "";
  let emittedLen = 0;
  let streamEnded = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let resolveDone: (() => void) | null = null;
  const donePromise = new Promise<void>((res) => {
    resolveDone = res;
  });

  const step = () => {
    timer = null;
    if (!onToken) {
      if (streamEnded) resolveDone?.();
      return;
    }

    if (emittedLen < target.length) {
      const remaining = target.length - emittedLen;
      // Adaptive step size: advance ~1-2 words (fast when buffer is large, natural when small)
      let nextIdx = emittedLen + (remaining > 180 ? 18 : remaining > 60 ? 10 : 5);
      while (nextIdx < target.length && !/\s/.test(target[nextIdx])) {
        nextIdx++;
      }
      emittedLen = Math.min(target.length, nextIdx + 1);
      onToken(target.slice(0, emittedLen));
    }

    if (emittedLen < target.length) {
      timer = setTimeout(step, 16);
    } else if (streamEnded) {
      resolveDone?.();
    }
  };

  return {
    push(chunk: string) {
      target += chunk;
      if (!onToken) return;
      if (emittedLen === 0 && !timer) {
        // Flush first word immediately without initial wait
        step();
      } else if (!timer) {
        timer = setTimeout(step, 16);
      }
    },
    async finish() {
      streamEnded = true;
      if (!onToken || emittedLen >= target.length) {
        if (timer) clearTimeout(timer);
        if (onToken && target) onToken(target);
        resolveDone?.();
        return;
      }
      if (!timer) timer = setTimeout(step, 16);
      await donePromise;
    },
    getText() {
      return target;
    },
  };
}

/**
 * Sends the query and recent conversation turns to `/api/chat` with SSE streaming enabled.
 * Calls `onToken(fullSoFar)` progressively as tokens stream in; returns `null` if server has no API key.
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
    signal: AbortSignal.timeout(20000),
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
    const streamer = createSmoothStreamer(onToken);
    let buffer = "";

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
            streamer.push(evt.delta);
          } else if (evt.done) {
            logger.info(
              "RAGService",
              `RAG streamed in ${evt.latencyMs ?? "?"}ms (retrieval=${evt.retrievalMs ?? "?"}ms, llm=${evt.llmMs ?? "?"}ms, cacheHit=${Boolean(evt.cacheHit)}, sources=${(evt.sources || []).join(", ")})`
            );
          }
        } catch {
          // Ignore partial/malformed SSE event
        }
      }
    }

    await streamer.finish();
    const fullText = streamer.getText();
    if (!fullText.trim()) {
      throw new Error("Empty streamed response from /api/chat");
    }
    return fullText;
  }

  const data = await res.json();
  if (typeof data?.answer !== "string") {
    throw new Error("Invalid response format from /api/chat");
  }

  if (onToken) {
    const streamer = createSmoothStreamer(onToken);
    streamer.push(data.answer);
    await streamer.finish();
  }
  logger.info(
    "RAGService",
    `RAG completed in ${data.latencyMs ?? "?"}ms (retrieval=${data.retrievalMs ?? "?"}ms, llm=${data.llmMs ?? "?"}ms, cacheHit=${Boolean(data.cacheHit)}, sources=${(data.sources || []).join(", ")})`
  );
  return data.answer;
}
