import type { VercelRequest, VercelResponse } from "@vercel/node";
import { verifyAdminRequest } from "./_lib/security.js";
import { coreGetLatestData, coreUpdateYamlSection } from "./_lib/cms-core.js";
import { invalidateRagCache } from "./chat.js";

export interface ResumeChunk {
  id: string;
  text: string;
  embedding?: number[];
}

export interface IndexedResume {
  id: string;
  filename: string;
  label: string;
  uploadedAt: string;
  sizeBytes: number;
  charCount: number;
  chunkCount: number;
  hasEmbeddings: boolean;
  chunks: ResumeChunk[];
}

const RESUMES_INDEX_PATH = "src/data/knowledge/resumes_index.json";

function chunkText(text: string, chunkSize = 600, overlap = 100): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= chunkSize) return [normalized];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);

    if (end < normalized.length) {
      const windowText = normalized.slice(start, end);
      const lastPara = windowText.lastIndexOf("\n\n");
      const lastLine = windowText.lastIndexOf("\n");
      const lastPeriod = windowText.lastIndexOf(". ");
      const lastSpace = windowText.lastIndexOf(" ");

      const breakOffset =
        lastPara > chunkSize * 0.4
          ? lastPara + 2
          : lastLine > chunkSize * 0.4
          ? lastLine + 1
          : lastPeriod > chunkSize * 0.4
          ? lastPeriod + 2
          : lastSpace > chunkSize * 0.3
          ? lastSpace + 1
          : chunkSize;

      end = start + breakOffset;
    }

    const slice = normalized.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= normalized.length) break;

    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

async function generateBatchEmbeddings(texts: string[]): Promise<number[][] | null> {
  const apiKey = process.env.OPENAI_API_KEY || process.env.VITE_OPENAI_API_KEY;
  if (!apiKey || texts.length === 0) return null;

  const baseUrl = (
    process.env.OPENAI_BASE_URL ||
    process.env.VITE_OPENAI_BASE_URL ||
    "https://api.openai.com/v1"
  ).replace(/\/$/, "");

  try {
    const res = await fetch(`${baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "text-embedding-3-small",
        input: texts,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data?.data) || data.data.length !== texts.length) return null;

    return data.data.map((d: any) => d.embedding);
  } catch {
    return null;
  }
}

async function loadCurrentResumes(): Promise<IndexedResume[]> {
  const res = await coreGetLatestData(RESUMES_INDEX_PATH);
  if (res.success && Array.isArray(res.data)) {
    return res.data as IndexedResume[];
  }
  return [];
}

function summarizeResumes(list: IndexedResume[]) {
  return list.map((r) => ({
    id: r.id,
    filename: r.filename,
    label: r.label,
    uploadedAt: r.uploadedAt,
    sizeBytes: r.sizeBytes,
    charCount: r.charCount,
    chunkCount: r.chunkCount,
    hasEmbeddings: Boolean(r.hasEmbeddings),
  }));
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === "GET") {
      const current = await loadCurrentResumes();
      return res.status(200).json({
        success: true,
        resumes: summarizeResumes(current),
      });
    }

    const body = req.body || {};
    const auth = verifyAdminRequest(req.headers, body);
    if (!auth.ok) {
      return res.status(401).json({ success: false, error: "Unauthorized: invalid or expired session token" });
    }

    const forceMode = body.mode as string | undefined;

    if (req.method === "POST") {
      const incoming = Array.isArray(body.resumes) ? body.resumes : [];
      if (incoming.length === 0) {
        return res.status(400).json({ success: false, error: "No resumes provided" });
      }

      const existing = await loadCurrentResumes();
      const updatedMap = new Map<string, IndexedResume>();
      for (const item of existing) {
        updatedMap.set(item.filename.toLowerCase(), item);
      }

      const addedSummaries: any[] = [];

      for (const raw of incoming) {
        const filename = String(raw?.filename || "").trim();
        const text = String(raw?.text || "").trim();
        if (!filename || !text) continue;

        const label =
          String(raw?.label || "").trim() ||
          filename.replace(/\.(pdf|txt|md)$/i, "").replace(/[_-]+/g, " ");

        const textChunks = chunkText(text, 600, 100);
        if (textChunks.length === 0) continue;

        const embeddings = await generateBatchEmbeddings(textChunks);
        const hasEmbeddings = Boolean(embeddings && embeddings.length === textChunks.length);
        const id = `res_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        const indexed: IndexedResume = {
          id,
          filename,
          label,
          uploadedAt: new Date().toISOString(),
          sizeBytes: Number(raw?.sizeBytes) || Buffer.byteLength(text, "utf-8"),
          charCount: text.length,
          chunkCount: textChunks.length,
          hasEmbeddings,
          chunks: textChunks.map((chunkStr, i) => ({
            id: `${id}_c${i}`,
            text: chunkStr,
            ...(hasEmbeddings && embeddings?.[i] ? { embedding: embeddings[i] } : {}),
          })),
        };

        updatedMap.set(filename.toLowerCase(), indexed);
        addedSummaries.push({
          id: indexed.id,
          filename: indexed.filename,
          label: indexed.label,
          chunkCount: indexed.chunkCount,
          hasEmbeddings: indexed.hasEmbeddings,
        });
      }

      const nextList = Array.from(updatedMap.values());
      const saveRes = await coreUpdateYamlSection(
        "admin",
        RESUMES_INDEX_PATH,
        "resumes",
        nextList,
        undefined,
        false,
        forceMode
      );

      if (!saveRes.success) {
        return res.status(saveRes.code || 500).json(saveRes);
      }

      invalidateRagCache();

      return res.status(200).json({
        success: true,
        mode: saveRes.mode,
        added: addedSummaries,
        resumes: summarizeResumes(nextList),
      });
    }

    if (req.method === "DELETE") {
      const targetId = String(body.id || req.query?.id || "").trim();
      if (!targetId) {
        return res.status(400).json({ success: false, error: "Missing resume id to delete" });
      }

      const existing = await loadCurrentResumes();
      const nextList = existing.filter((r) => r.id !== targetId);

      if (nextList.length === existing.length) {
        return res.status(404).json({ success: false, error: "Resume not found in index" });
      }

      const saveRes = await coreUpdateYamlSection(
        "admin",
        RESUMES_INDEX_PATH,
        "resumes",
        nextList,
        undefined,
        false,
        forceMode
      );

      if (!saveRes.success) {
        return res.status(saveRes.code || 500).json(saveRes);
      }

      invalidateRagCache();

      return res.status(200).json({
        success: true,
        mode: saveRes.mode,
        deletedId: targetId,
        resumes: summarizeResumes(nextList),
      });
    }

    return res.status(405).json({ error: "Method Not Allowed" });
  } catch (err: any) {
    console.error("CRITICAL ERROR in /api/resumes:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to process resume index update",
      details: err?.message || String(err),
    });
  }
}
