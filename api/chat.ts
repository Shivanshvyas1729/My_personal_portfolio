import type { VercelRequest, VercelResponse } from "@vercel/node";
import fs from "fs";
import path from "path";
import yaml from "yaml";
import { getOwner, getRepo, getBranch, getIsLocalMode, getLlmConfig } from "./_lib/config.js";

interface KnowledgeChunk {
  id: string;
  title: string;
  source: string;
  text: string;
}

interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could", "should",
  "can", "may", "might", "must", "shall", "to", "of", "in", "for", "on", "with",
  "at", "by", "from", "as", "into", "about", "like", "through", "after", "over",
  "between", "out", "against", "during", "without", "before", "under", "around",
  "among", "and", "but", "or", "yet", "so", "if", "because", "while", "where",
  "when", "what", "which", "who", "whom", "whose", "why", "how", "this", "that",
  "these", "those", "i", "me", "my", "you", "your", "he", "she", "it", "we", "they",
  "tell", "show", "give", "please", "any", "all", "some", "more"
]);

const CACHE_TTL_MS = 300_000; // 5 minutes (invalidated immediately on CMS saves/resumes updates)
const RESPONSE_CACHE_TTL_MS = 300_000;

interface StructuredKnowledge {
  portfolio: Record<string, any>;
  projects: any[];
  blogs: any[];
}

let cachedChunks: KnowledgeChunk[] | null = null;
let cachedStructured: StructuredKnowledge | null = null;
let cacheTimestamp = 0;
let refreshInFlight: Promise<KnowledgeChunk[]> | null = null;

interface CachedAnswer {
  answer: string;
  sources: string[];
  ts: number;
}
const responseCache = new Map<string, CachedAnswer>();

export function invalidateRagCache() {
  cachedChunks = null;
  cachedStructured = null;
  cacheTimestamp = 0;
  responseCache.clear();
}

function readLocalFileSafe(relPath: string): string | null {
  try {
    const abs = path.resolve(process.cwd(), relPath);
    if (fs.existsSync(abs)) {
      return fs.readFileSync(abs, "utf-8");
    }
  } catch {
    // Ignore local read failure
  }
  return null;
}

async function fetchYamlSource(relPath: string): Promise<string | null> {
  const isLocal = getIsLocalMode();
  if (isLocal) {
    return readLocalFileSafe(relPath);
  }

  // In Vercel production, prefer live GitHub Raw so CMS edits update RAG immediately
  try {
    const owner = getOwner();
    const repo = getRepo();
    const branch = getBranch();
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${relPath}`;
    const res = await fetch(rawUrl, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      return await res.text();
    }
  } catch {
    // Fallback to bundled local file
  }

  return readLocalFileSafe(relPath);
}

function compileKnowledgeChunks(
  portfolioRaw: string | null,
  projectsRaw: string | null,
  blogRaw: string | null,
  resumesRaw: string | null
): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = [];

  if (portfolioRaw) {
    try {
      const p = yaml.parse(portfolioRaw) || {};
      const personal = p.personal || {};
      const about = p.about || {};
      const hero = p.hero || {};

      chunks.push({
        id: "profile-overview",
        title: `${personal.name || "Shivansh Vyas"} — Profile & Contact`,
        source: "portfolio.yaml:personal",
        text: [
          `Owner: ${personal.name || "Shivansh Vyas"} (${personal.title || "AI Engineer"})`,
          personal.location ? `Location: ${personal.location}` : "",
          personal.email ? `Email: ${personal.email}` : "",
          personal.linkedin ? `LinkedIn: ${personal.linkedin}` : "",
          personal.github ? `GitHub: ${personal.github}` : "",
          hero.description ? `Summary: ${hero.description}` : "",
          about.description ? `About: ${about.description}` : "",
          Array.isArray(about.certifications) && about.certifications.length
            ? `Certifications: ${about.certifications.join("; ")}`
            : "",
          p.resume?.url ? `Resume URL: ${p.resume.url}` : "",
          Array.isArray(p.resume?.categories) && p.resume.categories.length
            ? `Resume Links: ${p.resume.categories
                .filter((c: any) => c?.visible !== false && c?.url)
                .map((c: any) => `${c.name}: ${c.url}`)
                .join(" | ")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
      });

      const skillCats = Array.isArray(p.skills?.categories) ? p.skills.categories : [];
      const allTools = Array.isArray(p.techStack?.all) ? p.techStack.all : [];
      const featuredTools = Array.isArray(p.techStack?.featured) ? p.techStack.featured : [];
      if (skillCats.length || allTools.length) {
        chunks.push({
          id: "skills-stack",
          title: "Technical Skills & Stack",
          source: "portfolio.yaml:skills",
          text: [
            "Technical Skills by Domain:",
            ...skillCats.map((c: any) => `- ${c.title}: ${(c.items || []).join(", ")}`),
            featuredTools.length ? `Primary Stack: ${featuredTools.join(", ")}` : "",
            allTools.length ? `All Tools & Frameworks: ${allTools.join(", ")}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        });
      }

      if (Array.isArray(p.experience) && p.experience.length) {
        p.experience.forEach((exp: any, idx: number) => {
          chunks.push({
            id: `experience-${idx}`,
            title: `Experience: ${exp.title} at ${exp.company}`,
            source: "portfolio.yaml:experience",
            text: `Role: ${exp.title}\nCompany: ${exp.company}\nDuration: ${exp.duration}\nDetails: ${exp.description || ""}`,
          });
        });
      }

      if (Array.isArray(p.education) && p.education.length) {
        chunks.push({
          id: "education",
          title: "Education",
          source: "portfolio.yaml:education",
          text: p.education
            .map((e: any) => `- ${e.degree} at ${e.institution} (${e.year}): ${e.description || ""}`)
            .join("\n"),
        });
      }

      if (Array.isArray(p.services) && p.services.length) {
        chunks.push({
          id: "services",
          title: "Engineering Capabilities & Services",
          source: "portfolio.yaml:services",
          text: p.services
            .map((s: any) => `- ${s.title}: ${s.description}`)
            .join("\n"),
        });
      }
    } catch {
      // Skip malformed portfolio YAML
    }
  }

  if (projectsRaw) {
    try {
      const parsed = yaml.parse(projectsRaw) || {};
      const projects = Array.isArray(parsed.projects) ? parsed.projects : [];
      if (projects.length > 0) {
        chunks.push({
          id: "projects-catalog",
          title: `All Projects Overview (${projects.length} projects built by Shivansh Vyas)`,
          source: "projects.yaml:catalog",
          text: projects
            .map((proj: any) => {
              const stack = Array.isArray(proj.tech) ? proj.tech.slice(0, 6).join(", ") : "";
              const links = [
                proj.github && proj.github !== "#" ? `GitHub: ${proj.github}` : "",
                proj.live && proj.live !== "#" ? `Live: ${proj.live}` : "",
              ]
                .filter(Boolean)
                .join(" | ");
              return `- **${proj.title}** (${proj.domain || "AI/ML"}): ${proj.description || ""}${stack ? ` [Stack: ${stack}]` : ""}${links ? ` (${links})` : ""}`;
            })
            .join("\n"),
        });
      }
      for (const proj of projects) {
        const metricsText =
          proj.metrics && typeof proj.metrics === "object"
            ? Object.entries(proj.metrics)
                .map(([k, v]) => `${k}: ${v}`)
                .join(" | ")
            : "";

        chunks.push({
          id: `project-${proj.id ?? proj.title}`,
          title: proj.title || "Project",
          source: `projects.yaml:#${proj.id ?? ""}`,
          text: [
            `Project: ${proj.title}`,
            proj.domain ? `Domain: ${proj.domain}` : "",
            Array.isArray(proj.category) ? `Categories: ${proj.category.join(", ")}` : "",
            proj.description ? `Description: ${proj.description}` : "",
            Array.isArray(proj.tech) ? `Tech Stack: ${proj.tech.join(", ")}` : "",
            metricsText ? `Metrics & Benchmarks: ${metricsText}` : "",
            proj.problem_statement ? `Problem: ${proj.problem_statement}` : "",
            proj.architecture ? `Architecture: ${proj.architecture}` : "",
            proj.howItWorks ? `How It Works:\n${String(proj.howItWorks).slice(0, 400)}` : "",
            proj.deployment ? `Deployment: ${proj.deployment}` : "",
            proj.impact ? `Impact: ${proj.impact}` : "",
            proj.github ? `GitHub: ${proj.github}` : "",
            proj.live ? `Live Demo: ${proj.live}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        });
      }
    } catch {
      // Skip malformed projects YAML
    }
  }

  if (blogRaw) {
    try {
      const parsed = yaml.parse(blogRaw) || {};
      const posts = Array.isArray(parsed.blog) ? parsed.blog : [];
      for (const post of posts) {
        if (post.draft) continue;
        chunks.push({
          id: `blog-${post.id ?? post.slug ?? post.title}`,
          title: `Blog: ${post.title}`,
          source: `blog.yaml:#${post.id ?? ""}`,
          text: [
            `Blog Post: ${post.title}`,
            post.category ? `Category: ${post.category}` : "",
            post.date ? `Date: ${post.date}` : "",
            post.excerpt ? `Summary: ${post.excerpt}` : "",
            post.content ? `Content: ${String(post.content).slice(0, 450)}` : "",
            post.link ? `Link: ${post.link}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        });
      }
    } catch {
      // Skip malformed blog YAML
    }
  }

  // Include automated uploaded resumes from src/data/knowledge/resumes_index.json
  if (resumesRaw) {
    try {
      const resumes = JSON.parse(resumesRaw);
      if (Array.isArray(resumes)) {
        for (const resume of resumes) {
          const label = resume?.label || resume?.filename || "Resume";
          const filename = resume?.filename || "resume";
          const resumeChunks = Array.isArray(resume?.chunks) ? resume.chunks : [];
          for (const ch of resumeChunks) {
            if (ch?.text) {
              chunks.push({
                id: ch.id || `resume-${filename}`,
                title: `Resume: ${label}`,
                source: `resume:${filename}`,
                text: String(ch.text),
              });
            }
          }
        }
      }
    } catch {
      // Ignore malformed resumes_index.json
    }
  }

  return chunks;
}

function parseStructuredSources(
  portfolioRaw: string | null,
  projectsRaw: string | null,
  blogRaw: string | null
): StructuredKnowledge {
  let portfolio: Record<string, any> = {};
  let projects: any[] = [];
  let blogs: any[] = [];
  try {
    if (portfolioRaw) portfolio = yaml.parse(portfolioRaw) || {};
  } catch { /* ignore */ }
  try {
    if (projectsRaw) {
      const parsed = yaml.parse(projectsRaw) || {};
      projects = Array.isArray(parsed.projects) ? parsed.projects : [];
    }
  } catch { /* ignore */ }
  try {
    if (blogRaw) {
      const parsed = yaml.parse(blogRaw) || {};
      blogs = Array.isArray(parsed.blog) ? parsed.blog.filter((p: any) => !p?.draft) : [];
    }
  } catch { /* ignore */ }
  return { portfolio, projects, blogs };
}

function formatProjectMarkdownLine(proj: any): string {
  const title = proj?.title || "Untitled Project";
  const desc = String(proj?.description || "").trim();
  const shortDesc = desc.length > 165 ? `${desc.slice(0, 162).trimEnd()}...` : desc;
  const links = [
    proj?.github && proj.github !== "#" ? `[GitHub](${proj.github})` : "",
    proj?.live && proj.live !== "#" ? `[Live Demo](${proj.live})` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return `- **${title}** — ${shortDesc}${links ? ` ${links}` : ""}`;
}

export function tryBuildFastPortfolioAnswer(
  query: string,
  historyCount: number,
  structured: StructuredKnowledge | null
): { answer: string; sources: string[] } | null {
  if (!structured || historyCount > 2) return null;
  const q = query.toLowerCase().trim();
  if (!q) return null;

  // Defer analytical, comparison, resume-deep-dive, or multi-hop questions to LLM RAG
  if (
    /\b(compare|difference|versus|vs|why|explain|how did|how does|architecture detail|resume|cv content|pdf|mention|elaborate)\b/i.test(
      q
    ) &&
    !/^(compare|show|what|where|share|give).*\b(resume|cv)\b/i.test(q)
  ) {
    return null;
  }

  const { portfolio, projects, blogs } = structured;
  const personal = portfolio.personal || {};
  const about = portfolio.about || {};
  const skills = portfolio.skills?.categories || [];
  const featuredStack = Array.isArray(portfolio.techStack?.featured)
    ? portfolio.techStack.featured
    : [];
  const allTools = Array.isArray(portfolio.techStack?.all) ? portfolio.techStack.all : [];
  const experience = Array.isArray(portfolio.experience) ? portfolio.experience : [];
  const education = Array.isArray(portfolio.education) ? portfolio.education : [];
  const certifications = Array.isArray(about.certifications) ? about.certifications : [];

  // 1. Direct named project query (fast detail + metrics + links)
  if (projects.length > 0 && !/\b(all projects|your projects|featured projects|list.*projects|what projects|show.*projects)\b/i.test(q)) {
    const matchedProj = projects.find((proj: any) => {
      const t = String(proj?.title || "").toLowerCase();
      if (!t) return false;
      if (q.includes(t)) return true;
      const keywords = t.split(/[\s/&—-]+/).filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
      return keywords.some((kw) => q.includes(kw));
    });

    if (matchedProj && !/\b(compare|difference|versus|vs)\b/i.test(q)) {
      const metrics =
        matchedProj.metrics && typeof matchedProj.metrics === "object"
          ? Object.entries(matchedProj.metrics)
              .slice(0, 4)
              .map(([k, v]) => `- **${k}**: ${v}`)
              .join("\n")
          : "";
      const tech = Array.isArray(matchedProj.tech) ? matchedProj.tech.slice(0, 8).join(", ") : "";
      const links = [
        matchedProj.github && matchedProj.github !== "#" ? `[GitHub](${matchedProj.github})` : "",
        matchedProj.live && matchedProj.live !== "#" ? `[Live Demo](${matchedProj.live})` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      const parts = [
        `**${matchedProj.title}** (${matchedProj.domain || "AI Engineering"})`,
        String(matchedProj.description || ""),
        metrics ? `Key Metrics:\n${metrics}` : "",
        tech ? `**Tech Stack:** ${tech}` : "",
        links ? `Links: ${links}` : "",
      ].filter(Boolean);

      return {
        answer: parts.join("\n\n"),
        sources: [`projects.yaml:#${matchedProj.id ?? matchedProj.title}`],
      };
    }
  }

  // 2. Projects catalog
  if (
    projects.length > 0 &&
    /^(show|list|what|tell|share|give|see|which).*\b(project|portfolio work|built|apps)\b|\b(all projects|featured projects|your projects)\b/i.test(
      q
    )
  ) {
    const bullets = projects.map(formatProjectMarkdownLine).join("\n");
    return {
      answer: `**Shivansh Vyas's Featured Projects (${projects.length} shipped):**\n\n${bullets}`,
      sources: ["projects.yaml:catalog"],
    };
  }

  // 3. Skills & Tech Stack
  if (
    /\b(skill|tech stack|stack|technologies|tools|frameworks|languages)\b/i.test(q) &&
    !/\b(project|experience)\b/i.test(q)
  ) {
    const domainLines = skills.map(
      (c: any) => `- **${c.title}**: ${(c.items || []).join(", ")}`
    );
    const parts = [
      "**Technical Capabilities & Stack:**",
      domainLines.join("\n"),
      featuredStack.length ? `**Primary Daily Stack:** ${featuredStack.join(", ")}` : "",
      allTools.length ? `**Tools & Tooling:** ${allTools.map((t: string) => t.trim()).join(", ")}` : "",
    ].filter(Boolean);
    return { answer: parts.join("\n\n"), sources: ["portfolio.yaml:skills"] };
  }

  // 4. Experience & Services (fall back to About / Certifications / Shipped Work when experience[] is empty)
  if (/\b(experience|work history|job|role|internship|career|background)\b/i.test(q)) {
    if (experience.length > 0) {
      const lines = experience.map(
        (e: any) =>
          `- **${e.title}** at **${e.company}** (${e.duration})${e.description ? ` — ${e.description}` : ""}`
      );
      return {
        answer: `**Engineering Experience:**\n\n${lines.join("\n")}`,
        sources: ["portfolio.yaml:experience"],
      };
    }

    const fallbackParts: string[] = [];
    if (about.description) {
      fallbackParts.push(`**Background & Focus:** ${about.description}`);
    }
    if (certifications.length > 0) {
      fallbackParts.push(
        `**Programs, Certifications & Recognition:**\n${certifications
          .slice(0, 5)
          .map((c: string) => `- ${c}`)
          .join("\n")}`
      );
    }
    if (projects.length > 0) {
      fallbackParts.push(
        `**Key Applied Systems Shipped (${projects.length} total):**\n${projects
          .slice(0, 3)
          .map(formatProjectMarkdownLine)
          .join("\n")}`
      );
    }
    if (fallbackParts.length > 0) {
      return {
        answer: fallbackParts.join("\n\n"),
        sources: ["portfolio.yaml:about", "projects.yaml:catalog"],
      };
    }
  }

  // 5. Education & Certifications
  if (/\b(education|degree|college|university|school|certification|certificate|cgpa|study)\b/i.test(q)) {
    const eduLines = education.map(
      (e: any) =>
        `- **${e.degree}** — ${e.institution} (${e.year})${e.description ? `: ${e.description}` : ""}`
    );
    const certLines = certifications.map((c: string) => `- ${c}`);
    const parts = [
      eduLines.length ? `**Education:**\n${eduLines.join("\n")}` : "",
      certLines.length ? `**Certifications & Programs:**\n${certLines.join("\n")}` : "",
    ].filter(Boolean);
    if (parts.length > 0) {
      return { answer: parts.join("\n\n"), sources: ["portfolio.yaml:education"] };
    }
  }

  // 6. Resume / CV Links
  if (/^(share|give|show|where|what|get|download|link).*\b(resume|cv)\b|\b(resume|cv)\s*(link|url)?\??$/i.test(q)) {
    const cats = Array.isArray(portfolio.resume?.categories)
      ? portfolio.resume.categories.filter((c: any) => c?.visible !== false && c?.url)
      : [];
    const lines =
      cats.length > 0
        ? cats.map((c: any) => `- **${c.name}**: [View Resume](${c.url})`)
        : portfolio.resume?.url
        ? [`- [View Resume](${portfolio.resume.url})`]
        : [];
    if (lines.length > 0) {
      return {
        answer: `**Shivansh Vyas's Resume:**\n\n${lines.join("\n")}`,
        sources: ["portfolio.yaml:personal"],
      };
    }
  }

  // 7. Contact / Email / Socials
  if (/\b(contact|email|mail|linkedin|github|reach|hire|connect|phone)\b/i.test(q)) {
    const lines = [
      personal.email ? `- **Email:** [${personal.email}](mailto:${personal.email})` : "",
      personal.linkedin ? `- **LinkedIn:** [linkedin.com/in/shivanshvyas](${personal.linkedin})` : "",
      personal.github ? `- **GitHub:** [github.com/Shivanshvyas1729](${personal.github})` : "",
      personal.location ? `- **Location:** ${personal.location}` : "",
    ].filter(Boolean);
    if (lines.length > 0) {
      return {
        answer: `**Contact & Profiles for ${personal.name || "Shivansh Vyas"}:**\n\n${lines.join("\n")}`,
        sources: ["portfolio.yaml:personal"],
      };
    }
  }

  // 8. Blog Posts
  if (blogs.length > 0 && /\b(blog|article|notes|writing|posts)\b/i.test(q)) {
    const lines = blogs
      .slice(0, 6)
      .map(
        (b: any) =>
          `- **${b.title}**${b.excerpt ? ` — ${b.excerpt}` : ""}${
            b.link && b.link !== "no" ? ` [Read](${b.link})` : ""
          }`
      );
    return {
      answer: `**Technical Articles & Study Notes:**\n\n${lines.join("\n")}`,
      sources: ["blog.yaml"],
    };
  }

  return null;
}

async function refreshKnowledgeCache(): Promise<KnowledgeChunk[]> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const [portfolioRaw, projectsRaw, blogRaw, resumesRaw] = await Promise.all([
      fetchYamlSource("src/data/portfolio.yaml"),
      fetchYamlSource("src/data/projects.yaml"),
      fetchYamlSource("src/data/blog.yaml"),
      fetchYamlSource("src/data/knowledge/resumes_index.json"),
    ]);

    const compiled = compileKnowledgeChunks(portfolioRaw, projectsRaw, blogRaw, resumesRaw);
    cachedStructured = parseStructuredSources(portfolioRaw, projectsRaw, blogRaw);
    cachedChunks = compiled;
    cacheTimestamp = Date.now();
    return compiled;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

function loadLocalKnowledgeSync(): {
  chunks: KnowledgeChunk[];
  structured: StructuredKnowledge;
} | null {
  const portfolioRaw = readLocalFileSafe("src/data/portfolio.yaml");
  const projectsRaw = readLocalFileSafe("src/data/projects.yaml");
  const blogRaw = readLocalFileSafe("src/data/blog.yaml");
  const resumesRaw = readLocalFileSafe("src/data/knowledge/resumes_index.json");
  if (!portfolioRaw && !projectsRaw && !blogRaw && !resumesRaw) return null;
  return {
    chunks: compileKnowledgeChunks(portfolioRaw, projectsRaw, blogRaw, resumesRaw),
    structured: parseStructuredSources(portfolioRaw, projectsRaw, blogRaw),
  };
}

async function getKnowledgeChunks(): Promise<KnowledgeChunk[]> {
  const now = Date.now();
  if (cachedChunks) {
    // Stale-while-revalidate: serve immediately from RAM and refresh silently in background
    if (now - cacheTimestamp >= CACHE_TTL_MS && !getIsLocalMode()) {
      refreshKnowledgeCache().catch(() => {});
    }
    return cachedChunks;
  }

  // Fast cold-start path (< 5ms): read local bundled files immediately, then sync GitHub in background
  const localSeed = loadLocalKnowledgeSync();
  if (localSeed && localSeed.chunks.length > 0) {
    cachedChunks = localSeed.chunks;
    cachedStructured = localSeed.structured;
    cacheTimestamp = getIsLocalMode() ? now : 0;
    if (!getIsLocalMode()) {
      refreshKnowledgeCache().catch(() => {});
    }
    return cachedChunks;
  }

  return refreshKnowledgeCache();
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

export { compileKnowledgeChunks };

export interface RetrievalResult {
  chunks: KnowledgeChunk[];
  topScore: number;
  matchedCount: number;
}

const QUERY_SYNONYMS: Record<string, string[]> = {
  built: ["projects", "architecture", "portfolio"],
  work: ["projects", "experience"],
  apps: ["projects", "live"],
  portfolio: ["projects", "overview", "skills"],
  cv: ["resume"],
  pdf: ["resume"],
  hire: ["contact", "email", "linkedin", "experience"],
  reach: ["contact", "email", "linkedin"],
  contact: ["email", "linkedin", "github"],
  stack: ["skills", "tech", "tools"],
  technologies: ["skills", "tech", "tools"],
  tech: ["skills", "tools"],
  background: ["experience", "education", "about"],
  college: ["education", "mlvit"],
  degree: ["education", "b.tech"],
};

function expandQueryTerms(terms: string[]): string[] {
  const out = new Set(terms);
  for (const t of terms) {
    const synonyms = QUERY_SYNONYMS[t];
    if (synonyms) {
      for (const s of synonyms) out.add(s);
    }
    if (t.endsWith("s") && t.length > 3) {
      out.add(t.slice(0, -1));
    }
  }
  return Array.from(out);
}

interface Bm25Index {
  docFreq: Map<string, number>;
  avgLen: number;
  docs: Array<{
    chunk: KnowledgeChunk;
    titleLower: string;
    textLower: string;
    len: number;
    tfMap: Map<string, number>;
  }>;
}

const bm25IndexCache = new WeakMap<KnowledgeChunk[], Bm25Index>();

function getBm25Index(chunks: KnowledgeChunk[]): Bm25Index {
  const cached = bm25IndexCache.get(chunks);
  if (cached) return cached;

  const docFreq = new Map<string, number>();
  let totalLen = 0;

  const docs = chunks.map((chunk) => {
    const tokens = tokenize(`${chunk.title} ${chunk.text}`);
    totalLen += tokens.length;
    const tfMap = new Map<string, number>();
    for (const t of tokens) {
      tfMap.set(t, (tfMap.get(t) || 0) + 1);
    }
    for (const uniqueTerm of tfMap.keys()) {
      docFreq.set(uniqueTerm, (docFreq.get(uniqueTerm) || 0) + 1);
    }
    return {
      chunk,
      titleLower: chunk.title.toLowerCase(),
      textLower: chunk.text.toLowerCase(),
      len: tokens.length,
      tfMap,
    };
  });

  const built: Bm25Index = {
    docFreq,
    avgLen: totalLen / Math.max(1, docs.length),
    docs,
  };
  bm25IndexCache.set(chunks, built);
  return built;
}

export function retrieveWithConfidence(
  query: string,
  chunks: KnowledgeChunk[],
  topK = 4
): RetrievalResult {
  if (!chunks.length) return { chunks: [], topScore: 0, matchedCount: 0 };

  const baseTerms = tokenize(query);
  const queryTerms = expandQueryTerms(baseTerms);
  const queryLower = query.toLowerCase().trim();

  if (queryTerms.length === 0) {
    return { chunks: chunks.slice(0, topK), topScore: 0, matchedCount: 0 };
  }

  const { docFreq, avgLen, docs } = getBm25Index(chunks);
  const N = docs.length;
  const k1 = 1.4;
  const b = 0.75;

  const scored = docs.map((doc) => {
    let score = 0;

    for (const term of queryTerms) {
      const tf = doc.tfMap.get(term) || 0;
      if (tf > 0) {
        const df = docFreq.get(term) || 1;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        const norm = tf * (k1 + 1) / (tf + k1 * (1 - b + (b * doc.len) / avgLen));
        const weight = baseTerms.includes(term) ? 1.0 : 0.65;
        score += idf * norm * weight;
      }
      if (doc.titleLower.includes(term)) {
        score += 1.5;
      }
    }

    if (queryLower.length > 3 && doc.textLower.includes(queryLower)) {
      score += 3.0;
    }

    return { chunk: doc.chunk, score };
  });

  scored.sort((a, bScore) => bScore.score - a.score);
  const positiveMatches = scored.filter((s) => s.score > 0);
  const topScore = scored[0]?.score || 0;
  const selected = scored.slice(0, topK).map((s) => s.chunk);

  // Attach owner profile after measuring confidence so contact info is available without inflating score
  const profile = chunks.find((c) => c.id === "profile-overview");
  if (profile && !selected.some((c) => c.id === "profile-overview")) {
    selected.pop();
    selected.push(profile);
  }

  return {
    chunks: selected,
    topScore,
    matchedCount: positiveMatches.length,
  };
}

async function analyzeAndRewriteQuery(
  cleanBaseUrl: string,
  apiKey: string,
  model: string,
  message: string,
  history: ChatHistoryItem[]
): Promise<{ scope: "IN_SCOPE" | "OUT_OF_SCOPE"; searchTerms: string }> {
  try {
    const recent = history.slice(-4).map((h) => `${h.role}: ${h.content.slice(0, 160)}`).join("\n");
    const res = await fetch(`${cleanBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 75,
        messages: [
          {
            role: "system",
            content:
              'Classify visitor messages for Shivansh Vyas\'s portfolio chatbot. Return strict JSON only: {"scope":"IN_SCOPE"|"OUT_OF_SCOPE","searchTerms":"space separated portfolio keywords"}. Choose OUT_OF_SCOPE for general trivia, coding tutorials/homework unrelated to Shivansh, creative writing, politics, or advice about improving a portfolio. Choose IN_SCOPE for anything about Shivansh\'s projects, AI/voice/RAG systems, tech stack, experience, education, resumes, blog posts, or contact info.',
          },
          {
            role: "user",
            content: `${recent ? `Recent chat:\n${recent}\n\n` : ""}Message: ${message}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(2200),
    });
    if (!res.ok) return { scope: "IN_SCOPE", searchTerms: message };
    const data = await res.json();
    const raw = String(data.choices?.[0]?.message?.content || "").trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { scope: "IN_SCOPE", searchTerms: message };
    const parsed = JSON.parse(jsonMatch[0]);
    const scope = parsed.scope === "OUT_OF_SCOPE" ? "OUT_OF_SCOPE" : "IN_SCOPE";
    const searchTerms = typeof parsed.searchTerms === "string" ? parsed.searchTerms.trim() : message;
    return { scope, searchTerms: searchTerms || message };
  } catch {
    return { scope: "IN_SCOPE", searchTerms: message };
  }
}

function initSseHeaders(req: VercelRequest, res: VercelResponse) {
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  (req as any).socket?.setNoDelay?.(true);
  (res as any).flushHeaders?.();
}

function sendSingleSseResponse(
  req: VercelRequest,
  res: VercelResponse,
  answer: string,
  meta: Record<string, any>
) {
  initSseHeaders(req, res);
  res.write(`data: ${JSON.stringify({ delta: answer, buffered: true })}\n\n`);
  res.write(`data: ${JSON.stringify({ done: true, ...meta })}\n\n`);
  return res.end();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS,POST");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const startMs = Date.now();

  try {
    const llmCfg = getLlmConfig();
    const { message, history, maxTokens, model, customBaseUrl, stream } = req.body || {};
    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Missing message" });
    }

    const rawBaseUrl = customBaseUrl ? String(customBaseUrl).trim() : "";
    const isGroqSelected =
      rawBaseUrl.includes("groq.com") ||
      llmCfg.llmProvider === "groq" ||
      (llmCfg.openaiBaseUrl || "").includes("groq.com") ||
      (Boolean(llmCfg.groqApiKey) && llmCfg.llmProvider !== "openai" && (!rawBaseUrl || rawBaseUrl.includes("aicredits.in"))) ||
      Boolean(llmCfg.openaiApiKey?.startsWith("gsk_"));

    const apiKey = isGroqSelected
      ? llmCfg.groqApiKey || llmCfg.openaiApiKey
      : llmCfg.openaiApiKey || llmCfg.groqApiKey;

    if (!apiKey) {
      return res.status(503).json({
        error: "AI chat key not configured on server.",
        code: "NO_API_KEY",
      });
    }

    const trimmedMsg = message.trim();
    const wantsStream = Boolean(stream);

    // Fast-path trivial greetings (< 5ms, skips unnecessary LLM round-trip)
    if (/^(hi|hello|hey|namaste|hola|good\s*(morning|afternoon|evening))[!.,\s]*$/i.test(trimmedMsg)) {
      const greeting =
        "Hi! Welcome to Shivansh Vyas's portfolio. Ask me about his **Voice AI & RAG systems**, **projects**, **technical skills**, **resumes**, or **contact details**.";
      const meta = { sources: ["fast-path"], retrievalMs: 0, llmMs: 0, cacheHit: false, latencyMs: Date.now() - startMs };
      if (wantsStream) {
        return sendSingleSseResponse(req, res, greeting, meta);
      }
      return res.status(200).json({ answer: greeting, ...meta });
    }

    const baseUrl = isGroqSelected
      ? (rawBaseUrl.includes("groq.com") ? rawBaseUrl : "") ||
        (llmCfg.openaiBaseUrl?.includes("groq.com") ? llmCfg.openaiBaseUrl : "") ||
        "https://api.groq.com/openai/v1"
      : (rawBaseUrl && rawBaseUrl !== "https://api.openai.com/v1" ? rawBaseUrl : "") ||
        llmCfg.openaiBaseUrl ||
        "https://api.openai.com/v1";

    const cleanBaseUrl = baseUrl.replace(/\/$/, "");
    const rawModel = model ? String(model).trim() : "";
    let activeModel =
      (rawModel && rawModel !== "gpt-4o-mini" ? rawModel : "") ||
      (isGroqSelected ? llmCfg.groqModel : "") ||
      llmCfg.openaiModel ||
      (isGroqSelected ? "llama-3.1-8b-instant" : "gpt-4.1-nano");

    // Prevent legacy OpenAI model names from 404-failing on Groq endpoints
    if (
      cleanBaseUrl.includes("groq.com") &&
      /^(gpt-|o1|o3)/i.test(activeModel)
    ) {
      activeModel = llmCfg.groqModel || "llama-3.1-8b-instant";
    }

    const safeHistory: ChatHistoryItem[] = Array.isArray(history)
      ? history
          .filter(
            (h: any) =>
              h &&
              (h.role === "user" || h.role === "assistant") &&
              typeof h.content === "string" &&
              h.content.trim().length > 0
          )
          .slice(-4)
          .map((h: any) => ({
            role: h.role,
            content: String(h.content).slice(0, 240),
          }))
      : [];

    // First-turn response cache hit (< 2ms for repeat/quick-button queries)
    const cacheKey = safeHistory.length === 0 ? `${activeModel}:${trimmedMsg.toLowerCase()}` : "";
    if (cacheKey) {
      const cachedHit = responseCache.get(cacheKey);
      if (cachedHit && Date.now() - cachedHit.ts < RESPONSE_CACHE_TTL_MS) {
        const latencyMs = Date.now() - startMs;
        if (wantsStream) {
          return sendSingleSseResponse(req, res, cachedHit.answer, {
            sources: cachedHit.sources,
            retrievalMs: 0,
            llmMs: 0,
            cacheHit: true,
            latencyMs,
          });
        }
        return res.status(200).json({
          answer: cachedHit.answer,
          sources: cachedHit.sources,
          retrievalMs: 0,
          llmMs: 0,
          cacheHit: true,
          latencyMs,
        });
      }
    }

    const retrievalStart = Date.now();
    const chunks = await getKnowledgeChunks();

    // Instant deterministic structured fast-path (< 5ms) for standard portfolio lookups
    const fastHit = tryBuildFastPortfolioAnswer(
      trimmedMsg,
      safeHistory.length,
      cachedStructured
    );
    if (fastHit) {
      const retrievalMs = Date.now() - retrievalStart;
      if (cacheKey) {
        responseCache.set(cacheKey, {
          answer: fastHit.answer,
          sources: fastHit.sources,
          ts: Date.now(),
        });
      }
      const meta = {
        sources: fastHit.sources,
        retrievalMs,
        llmMs: 0,
        cacheHit: false,
        fastPath: true,
        latencyMs: Date.now() - startMs,
      };
      if (wantsStream) {
        return sendSingleSseResponse(req, res, fastHit.answer, meta);
      }
      return res.status(200).json({ answer: fastHit.answer, ...meta });
    }

    let retrieval = retrieveWithConfidence(trimmedMsg, chunks, 3);

    // Stage 2 Adaptive Recall: only when even synonym-expanded BM25 fails to find any solid match (< 0.8)
    if (retrieval.topScore < 0.8) {
      const recall = await analyzeAndRewriteQuery(
        cleanBaseUrl,
        apiKey,
        activeModel,
        trimmedMsg,
        safeHistory
      );

      if (recall.scope === "OUT_OF_SCOPE") {
        const refusal =
          "I'm **Shivansh Vyas's portfolio assistant**, so I only answer questions about his **projects, technical skills, experience, resumes, education, and contact details**.";
        if (wantsStream) {
          return sendSingleSseResponse(req, res, refusal, {
            sources: ["scope-guard"],
            retrievalMs: Date.now() - retrievalStart,
            llmMs: Date.now() - retrievalStart,
            latencyMs: Date.now() - startMs,
          });
        }
        return res.status(200).json({
          answer: refusal,
          sources: ["scope-guard"],
          retrievalMs: Date.now() - retrievalStart,
          latencyMs: Date.now() - startMs,
        });
      }

      if (recall.searchTerms && recall.searchTerms !== trimmedMsg) {
        const expanded = retrieveWithConfidence(recall.searchTerms, chunks, 5);
        if (expanded.topScore > retrieval.topScore) {
          retrieval = expanded;
        }
      }
    }

    const retrievalMs = Date.now() - retrievalStart;

    const topChunks = retrieval.chunks;
    const contextText = topChunks
      .map((c) => `### ${c.title} (${c.source})\n${c.text.slice(0, 950)}`)
      .join("\n\n---\n\n")
      .slice(0, 2800);

    const lowerModel = activeModel.toLowerCase();
    const isReasoningModel =
      lowerModel.startsWith("o1") ||
      lowerModel.startsWith("o3") ||
      lowerModel.includes("reasoner");

    const systemPrompt = [
      "You are the public-facing AI assistant representing Shivansh Vyas to visitors, recruiters, and clients.",
      "Speak ABOUT Shivansh Vyas in the third person (or represent his portfolio accurately to the visitor).",
      "Strict Rules:",
      "- NEVER give portfolio-improvement advice, coaching, or tell the visitor what 'to add to your portfolio'.",
      "- Answer ONLY questions about Shivansh Vyas: his projects, AI/ML engineering work, skills, experience, education, blogs, resumes, and contact info.",
      "- If a question is unrelated to Shivansh's portfolio or work, politely say you only answer questions about Shivansh Vyas's portfolio.",
      "- Cite only facts, metrics, stacks, and URLs present in Retrieved Portfolio Context. Never invent details.",
      "- If specific info is missing from context, state clearly what is not listed and share Shivansh's email/LinkedIn/GitHub from context.",
      "- Be clear and concise. For multi-item lists (such as all projects), give every item cleanly using short bullets with bold title, spaced separator ` — description`, and `[Code](url) · [Live](url)` links so text never runs together.",
    ].join("\n");

    const messages = [
      { role: "system", content: systemPrompt },
      ...safeHistory,
      {
        role: "user",
        content: `Retrieved Portfolio Context:\n${contextText}\n\nUser Question: ${trimmedMsg}`,
      },
    ];

    const requestedMaxTokens =
      typeof maxTokens === "number" && maxTokens > 0
        ? Math.min(Math.max(Math.round(maxTokens), 200), 2000)
        : 800;
    const effectiveMaxTokens = isReasoningModel
      ? Math.max(requestedMaxTokens, 1200)
      : requestedMaxTokens;

    const payload: Record<string, any> = {
      model: activeModel,
      messages,
      stream: wantsStream,
    };

    if (!isReasoningModel) {
      payload.temperature = 0.2;
      payload.max_tokens = effectiveMaxTokens;
    } else {
      payload.max_completion_tokens = effectiveMaxTokens;
    }

    const llmStart = Date.now();
    const llmRes = await fetch(`${cleanBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(wantsStream ? { Accept: "text/event-stream" } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(9500),
    });

    if (!llmRes.ok) {
      const errText = await llmRes.text().catch(() => "");
      return res.status(llmRes.status).json({
        error: `Model provider returned HTTP ${llmRes.status}`,
        details: errText.slice(0, 300),
      });
    }

    const sources = topChunks.map((c) => c.source);
    const contentType = llmRes.headers.get("content-type") || "";

    if (wantsStream && contentType.includes("text/event-stream") && llmRes.body) {
      initSseHeaders(req, res);

      const reader = llmRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullStreamed = "";
      let hitLengthLimit = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payloadStr);
            if (parsed.choices?.[0]?.finish_reason === "length") {
              hitLengthLimit = true;
            }
            const delta =
              parsed.choices?.[0]?.delta?.content ??
              parsed.choices?.[0]?.text ??
              "";
            if (typeof delta === "string" && delta.length > 0) {
              fullStreamed += delta;
              res.write(`data: ${JSON.stringify({ delta })}\n\n`);
            }
          } catch {
            // Skip malformed partial SSE frames
          }
        }
      }

      if (cacheKey && fullStreamed.trim() && !hitLengthLimit) {
        responseCache.set(cacheKey, { answer: fullStreamed, sources, ts: Date.now() });
      }
      const llmMs = Date.now() - llmStart;
      res.write(`data: ${JSON.stringify({ done: true, sources, retrievalMs, llmMs, cacheHit: false, latencyMs: Date.now() - startMs })}\n\n`);
      return res.end();
    }

    const data = await llmRes.json();
    const answer =
      data.choices?.[0]?.message?.content ||
      data.choices?.[0]?.text ||
      data.response ||
      data.output ||
      (typeof data.result === "string" ? data.result : null);

    if (typeof answer !== "string" || !answer.trim()) {
      return res.status(502).json({ error: "Empty response from model provider" });
    }

    if (cacheKey) {
      responseCache.set(cacheKey, { answer, sources, ts: Date.now() });
    }
    const llmMs = Date.now() - llmStart;

    if (wantsStream) {
      return sendSingleSseResponse(req, res, answer, {
        sources,
        retrievalMs,
        llmMs,
        cacheHit: false,
        latencyMs: Date.now() - startMs,
      });
    }

    return res.status(200).json({
      answer,
      sources,
      retrievalMs,
      llmMs,
      cacheHit: false,
      latencyMs: Date.now() - startMs,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: "RAG endpoint failed",
      details: err?.message || String(err),
    });
  }
}
