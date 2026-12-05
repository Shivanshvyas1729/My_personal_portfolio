import { portfolioData } from "@/data/portfolioData";
import { logger } from "@/utils/logger";
import { logger as auditLogger } from "@/lib/logger";
import { getRAGResponse, type ChatTurn } from "./ragService";

export type { ChatTurn };

// ============================================================
// MOCK / OFFLINE ASSISTANT (instant fallback when API key/network is unavailable)
// ============================================================
const mockAI = async (message: string): Promise<string> => {
  await new Promise((r) => setTimeout(r, 180));

  const d = portfolioData;
  const msg = message.toLowerCase();

  if (msg.match(/your name|who are you|\bname\b/)) {
    return `My name is **${d.personal?.name}** — ${d.personal?.title}.`;
  }

  if (msg.match(/where.*live|location|from/)) {
    return `I am based in **${d.personal?.location}**.`;
  }

  const project = (d.projects || []).find((p) =>
    msg.includes(p.title.toLowerCase())
  );

  if (project) {
    return `**${project.title}**\n\n${project.description}\n\nTech: ${project.tech?.join(", ")}${
      project.live && project.live !== "#" ? `\n\n[Live Demo](${project.live})` : ""
    }`;
  }

  if (msg.match(/project|portfolio|work|built|app/)) {
    const list = (d.projects || [])
      .slice(0, 3)
      .map((p) => `• **${p.title}** — ${p.description}`)
      .join("\n");
    return `Here are some featured projects:\n\n${list}`;
  }

  if (msg.match(/skill|tech|stack|language|framework|python|react|typescript|node/)) {
    const all = (d.skills?.categories || []).flatMap((c) => c.items);
    const top = all.slice(0, 8).join(", ");
    return `Key capabilities include: **${top}**, along with PyTorch, FastAPI, LangChain, and Docker.`;
  }

  if (msg.match(/experience|job|role|work history|career/)) {
    const latest = d.experience?.[0];
    if (latest) {
      return `Most recent role: **${latest.title}** at **${latest.company}** (${latest.duration}).\n\n${latest.description}`;
    }
  }

  if (msg.match(/degree|university|college|education|study|graduat/)) {
    const edu = d.education?.[0];
    if (edu) {
      return `Education: **${edu.degree}** at **${edu.institution}** (${edu.year}).`;
    }
  }

  if (msg.match(/contact|email|reach|hire|touch|message/)) {
    return `You can reach me at **${d.personal?.email}** or connect via [LinkedIn](${d.personal?.linkedin}) or [GitHub](${d.personal?.github}).`;
  }

  if (msg.match(/^(hi|hello|hey|greetings|namaste|hola)/)) {
    return `Hello! Ask me about my projects, architecture, skills, experience, or how to get in touch.`;
  }

  return `I'm the portfolio assistant for **${d.personal?.name}**. You can ask about:\n\n• **Projects** — e.g. "Tell me about the Voice AI Agent"\n• **Skills** — e.g. "What tech stack do you use?"\n• **Experience** — e.g. "Where have you worked?"\n• **Contact** — e.g. "How can I email you?"`;
};

// ============================================================
// MAIN ENTRY POINT
// ============================================================
export const getChatResponse = async (
  message: string,
  chatbotWorkMode?: "offline" | "online" | "auto",
  chatbotMaxTokens?: number,
  chatbotModel?: string,
  chatbotBaseUrl?: string,
  history: ChatTurn[] = [],
  onToken?: (accumulatedText: string) => void
): Promise<string> => {
  const mode = chatbotWorkMode || "auto";

  if (mode === "offline") {
    logger.info("ChatService", "Offline mode active. Using local assistant.");
    const mockResponse = await mockAI(message);
    auditLogger.addLog({
      action: "CHATBOT_OFFLINE",
      status: "success",
      message: "Offline rule assistant query successful",
      metadata: { response: mockResponse },
    });
    return mockResponse;
  }

  try {
    const ragResponse = await getRAGResponse(
      message,
      chatbotMaxTokens,
      chatbotModel,
      chatbotBaseUrl,
      history,
      onToken
    );
    if (ragResponse !== null) {
      auditLogger.addLog({
        action: "CHATBOT_RAG",
        status: "success",
        message: `RAG response successful (${chatbotModel || "default"})`,
        metadata: { query: message, response: ragResponse },
      });
      return ragResponse;
    }

    if (mode === "online") {
      return "Online-only mode is enabled, but the server AI key is not configured (`OPENAI_API_KEY`).";
    }
  } catch (err: any) {
    auditLogger.addLog({
      action: "CHATBOT_ERROR",
      status: "error",
      message: `RAG pipeline error: ${err?.message || err}`,
      metadata: { query: message },
    });

    if (mode === "online") {
      return `Online-only RAG service error: ${err?.message || err}`;
    }
  }

  const mockResponse = await mockAI(message);
  auditLogger.addLog({
    action: "CHATBOT_FALLBACK",
    status: "success",
    message: "Fallback to local assistant successful",
    metadata: { response: mockResponse },
  });
  return mockResponse;
};
