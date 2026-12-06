import { portfolioData } from "@/data/portfolioData";
import { logger } from "@/utils/logger";
import { logger as auditLogger } from "@/lib/logger";
import { getRAGResponse, streamBufferedText, type ChatTurn } from "./ragService";

export type { ChatTurn };

function formatProjectBullet(p: any): string {
  const desc = String(p?.description || "").trim();
  const shortDesc = desc.length > 165 ? `${desc.slice(0, 162).trimEnd()}...` : desc;
  const links = [
    p?.github && p.github !== "#" ? `[GitHub](${p.github})` : "",
    p?.live && p.live !== "#" ? `[Live Demo](${p.live})` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return `- **${p?.title || "Project"}** — ${shortDesc}${links ? ` ${links}` : ""}`;
}

// ============================================================
// FAST LOCAL / OFFLINE PORTFOLIO ASSISTANT (< 10ms, proper Markdown)
// ============================================================
const mockAI = async (
  message: string,
  onToken?: (accumulated: string) => void
): Promise<string> => {
  const d = portfolioData;
  const msg = message.toLowerCase().trim();

  let answer = "";

  if (msg.match(/your name|who are you|\bname\b/)) {
    answer = `My name is **${d.personal?.name}** — ${d.personal?.title}.`;
  } else if (msg.match(/where.*live|location|from/)) {
    answer = `I am based in **${d.personal?.location}**.`;
  } else {
    const project = (d.projects || []).find((p) => {
      const t = p.title.toLowerCase();
      if (msg.includes(t)) return true;
      const keywords = t.split(/[\s/&—-]+/).filter((w) => w.length >= 4);
      return keywords.some((kw) => msg.includes(kw));
    });

    if (project && !msg.match(/\b(all projects|your projects|show.*projects|list.*projects|featured)\b/)) {
      const links = [
        project.github && project.github !== "#" ? `[GitHub](${project.github})` : "",
        project.live && project.live !== "#" ? `[Live Demo](${project.live})` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      answer = `**${project.title}**\n\n${project.description}\n\n**Tech Stack:** ${(project.tech || []).join(", ")}${
        links ? `\n\nLinks: ${links}` : ""
      }`;
    } else if (msg.match(/project|portfolio|work|built|app/)) {
      const list = (d.projects || []).map(formatProjectBullet).join("\n");
      const ownerName = d.personal?.name || "Portfolio";
      answer = `**${ownerName}'s Featured Projects (${(d.projects || []).length} shipped):**\n\n${list}`;
    } else if (msg.match(/skill|tech|stack|language|framework|python|react|typescript|node|tool/)) {
      const cats = (d.skills?.categories || [])
        .map((c) => `- **${c.title}**: ${(c.items || []).join(", ")}`)
        .join("\n");
      const featured = (d.techStack?.featured || []).join(", ");
      answer = `**Technical Capabilities & Stack:**\n\n${cats}${featured ? `\n\n**Primary Daily Stack:** ${featured}` : ""}`;
    } else if (msg.match(/experience|job|role|work history|career|background/)) {
      const items = (d.experience || [])
        .map((e) => `- **${e.title}** at **${e.company}** (${e.duration}) — ${e.description}`)
        .join("\n");
      if (items) {
        answer = `**Engineering Experience:**\n\n${items}`;
      } else {
        const certs = (d.about?.certifications || [])
          .slice(0, 4)
          .map((c) => `- ${c}`)
          .join("\n");
        const topProjects = (d.projects || []).slice(0, 3).map(formatProjectBullet).join("\n");
        answer = [
          d.about?.description ? `**Background & Focus:** ${d.about.description}` : "",
          certs ? `**Certifications & Programs:**\n${certs}` : "",
          topProjects ? `**Recent Applied Systems:**\n${topProjects}` : "",
        ]
          .filter(Boolean)
          .join("\n\n");
      }
    } else if (msg.match(/degree|university|college|education|study|graduat|certif/)) {
      const edus = (d.education || [])
        .map((e) => `- **${e.degree}** — ${e.institution} (${e.year})`)
        .join("\n");
      const certs = (d.about?.certifications || []).map((c) => `- ${c}`).join("\n");
      answer = `**Education:**\n${edus}${certs ? `\n\n**Certifications:**\n${certs}` : ""}`;
    } else if (msg.match(/resume|cv/)) {
      const cats = (d.resume?.categories || []).filter((c) => c.visible !== false && c.url);
      const links =
        cats.length > 0
          ? cats.map((c) => `- **${c.name}**: [View Resume](${c.url})`).join("\n")
          : d.resume?.url
          ? `- [View Resume](${d.resume.url})`
          : "";
      answer = links ? `**Resume:**\n\n${links}` : "See the Resume link in the navigation bar.";
    } else if (msg.match(/contact|email|reach|hire|touch|message|linkedin|github/)) {
      answer = [
        `**Contact ${d.personal?.name}:**`,
        "",
        d.personal?.email ? `- **Email:** [${d.personal.email}](mailto:${d.personal.email})` : "",
        d.personal?.linkedin ? `- **LinkedIn:** [LinkedIn Profile](${d.personal.linkedin})` : "",
        d.personal?.github ? `- **GitHub:** [GitHub Profile](${d.personal.github})` : "",
      ]
        .filter((line) => line !== undefined)
        .join("\n");
    } else if (msg.match(/^(hi|hello|hey|greetings|namaste|hola)/)) {
      const ownerName = d.personal?.name || "the portfolio owner";
      answer = `Hello! Ask me about **${ownerName}'s projects**, **skills & tech stack**, **experience**, **resumes**, or **contact details**.`;
    } else {
      answer = `I'm the portfolio assistant for **${d.personal?.name}**. You can ask about:\n\n- **Projects** — e.g. "Show me your projects"\n- **Skills** — e.g. "What tech stack do you use?"\n- **Experience** — e.g. "Where have you worked?"\n- **Contact** — e.g. "How can I reach you?"`;
    }
  }

  await streamBufferedText(answer, onToken);
  return answer;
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
    const mockResponse = await mockAI(message, onToken);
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

  const mockResponse = await mockAI(message, onToken);
  auditLogger.addLog({
    action: "CHATBOT_FALLBACK",
    status: "success",
    message: "Fallback to local assistant successful",
    metadata: { response: mockResponse },
  });
  return mockResponse;
};
