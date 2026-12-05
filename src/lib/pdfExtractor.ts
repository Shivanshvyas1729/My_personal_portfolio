import * as pdfjsLib from "pdfjs-dist";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

export interface PdfLinkRect {
  url: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  matched: boolean;
}

/**
 * Normalizes a PDF Link annotation rectangle (`[x1, y1, x2, y2]`) into ordered bounds.
 */
export function normalizeLinkAnnotations(annotations: any[]): PdfLinkRect[] {
  const results: PdfLinkRect[] = [];
  for (const annot of annotations || []) {
    if (annot?.subtype !== "Link") continue;
    const rawUrl = String(annot?.url || annot?.unsafeUrl || "").trim();
    if (!rawUrl || !/^(https?:\/\/|mailto:)/i.test(rawUrl)) continue;
    const rect = Array.isArray(annot?.rect) ? annot.rect : null;
    if (!rect || rect.length < 4) {
      results.push({ url: rawUrl, minX: 0, minY: 0, maxX: 0, maxY: 0, matched: false });
      continue;
    }
    const [x1, y1, x2, y2] = rect.map(Number);
    results.push({
      url: rawUrl,
      minX: Math.min(x1, x2),
      minY: Math.min(y1, y2),
      maxX: Math.max(x1, x2),
      maxY: Math.max(y1, y2),
      matched: false,
    });
  }
  return results;
}

function itemOverlapsRect(item: any, link: PdfLinkRect): boolean {
  if (!Array.isArray(item?.transform) || item.transform.length < 6) return false;
  if (link.maxX === 0 && link.maxY === 0 && link.minX === 0 && link.minY === 0) return false;

  const tx = Number(item.transform[4]) || 0;
  const ty = Number(item.transform[5]) || 0;
  const width = Math.max(Number(item.width) || 0, 1);
  const height = Math.max(Number(item.height) || Math.abs(Number(item.transform[3])) || 10, 6);

  const tol = 3;
  const itemMinX = tx;
  const itemMaxX = tx + width;
  const itemMinY = ty - height * 0.25;
  const itemMaxY = ty + height;

  return (
    itemMaxX >= link.minX - tol &&
    itemMinX <= link.maxX + tol &&
    itemMaxY >= link.minY - tol &&
    itemMinY <= link.maxY + tol
  );
}

/**
 * Pairs PDF text runs with overlapping clickable link annotations so anchors like
 * "GitHub" or "Live Demo" preserve their underlying URL inline in extracted text.
 */
export function formatPageWithLinks(items: any[], annotations: any[]): string {
  const links = normalizeLinkAnnotations(annotations);
  const parts: string[] = [];

  let activeLink: PdfLinkRect | null = null;
  let linkBuffer: string[] = [];

  const flushLinkBuffer = () => {
    if (!activeLink) return;
    const label = linkBuffer.join(" ").replace(/\s+/g, " ").trim();
    if (label) {
      const normalizedUrl = activeLink.url.replace(/^mailto:/i, "");
      if (label.includes(normalizedUrl) || label.includes(activeLink.url)) {
        parts.push(label);
      } else {
        parts.push(`[${label}](${activeLink.url})`);
      }
      activeLink.matched = true;
    }
    activeLink = null;
    linkBuffer = [];
  };

  for (const item of items || []) {
    const str = typeof item?.str === "string" ? item.str : "";
    if (!str.trim()) {
      if (item?.hasEOL) flushLinkBuffer();
      continue;
    }

    const matchingLink = links.find((l) => itemOverlapsRect(item, l)) || null;
    if (matchingLink) {
      if (activeLink && activeLink !== matchingLink) {
        flushLinkBuffer();
      }
      activeLink = matchingLink;
      linkBuffer.push(str);
    } else {
      flushLinkBuffer();
      parts.push(str);
    }

    if (item?.hasEOL) {
      flushLinkBuffer();
    }
  }
  flushLinkBuffer();

  const text = parts.join(" ").replace(/\s+/g, " ").trim();
  const unmatchedUrls = Array.from(
    new Set(links.filter((l) => !l.matched).map((l) => l.url))
  );

  if (unmatchedUrls.length === 0) {
    return text;
  }

  const linkLine = `Embedded Links: ${unmatchedUrls.join(" | ")}`;
  return text ? `${text}\n${linkLine}` : linkLine;
}

/**
 * Extracts readable plain text + embedded hyperlink URLs from a `.pdf`, `.txt`, or `.md` File.
 */
export async function extractResumeText(file: File): Promise<string> {
  const nameLower = file.name.toLowerCase();

  if (nameLower.endsWith(".txt") || nameLower.endsWith(".md")) {
    return (await file.text()).trim();
  }

  if (!nameLower.endsWith(".pdf")) {
    throw new Error(`Unsupported file type "${file.name}". Upload PDF, TXT, or MD files.`);
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const pages: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const [content, annotations] = await Promise.all([
      page.getTextContent(),
      page.getAnnotations({ intent: "display" }).catch(() => []),
    ]);

    const pageText = formatPageWithLinks(content.items || [], annotations || []);
    if (pageText) {
      pages.push(pageText);
    }
  }

  const combined = pages.join("\n\n").trim();
  if (!combined) {
    throw new Error(
      `No selectable text found in "${file.name}". Scanned image-only PDFs require OCR first.`
    );
  }

  return combined;
}
