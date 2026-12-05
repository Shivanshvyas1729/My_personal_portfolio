import React, { useState, useEffect, useCallback, useRef } from "react";
import { Upload, Trash2, FileText, Loader2, CheckCircle2, AlertCircle, RefreshCw, Plus, ExternalLink, Eye, EyeOff, Link2 } from "lucide-react";
import { extractResumeText } from "@/lib/pdfExtractor";
import { toast } from "sonner";
import { logger } from "@/lib/logger";

export interface ResumeLinkItem {
  name: string;
  url: string;
  visible: boolean;
}

export interface ResumeLinksConfig {
  url?: string;
  categories?: Array<{
    name: string;
    url: string;
    visible?: boolean;
  }>;
}

interface IndexedResumeSummary {
  id: string;
  filename: string;
  label: string;
  uploadedAt: string;
  sizeBytes: number;
  charCount: number;
  chunkCount: number;
  hasEmbeddings: boolean;
}

interface ResumesRagAdminProps {
  mode: "local" | "github";
  resumeLinks?: ResumeLinksConfig;
  onSaveResume?: (nextResume: { url: string; categories: ResumeLinkItem[] }) => Promise<any>;
}

export const ResumesRagAdmin: React.FC<ResumesRagAdminProps> = ({
  mode,
  resumeLinks,
  onSaveResume,
}) => {
  const [resumes, setResumes] = useState<IndexedResumeSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Public named resume links state (synced with portfolio.yaml -> resume.categories)
  const [links, setLinks] = useState<ResumeLinkItem[]>([]);
  const [newLinkName, setNewLinkName] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [savingLinks, setSavingLinks] = useState(false);
  const [linkError, setLinkError] = useState("");

  useEffect(() => {
    const rawCats = Array.isArray(resumeLinks?.categories) ? resumeLinks.categories : [];
    setLinks(
      rawCats.map((c) => ({
        name: c.name,
        url: c.url,
        visible: c.visible !== false,
      }))
    );
  }, [resumeLinks]);

  const persistLinks = async (nextLinks: ResumeLinkItem[], successMessage: string) => {
    if (!onSaveResume) return false;
    setSavingLinks(true);
    setLinkError("");
    const primaryUrl = nextLinks.find((l) => l.visible)?.url || nextLinks[0]?.url || "";
    try {
      const res = await onSaveResume({
        url: primaryUrl,
        categories: nextLinks,
      });
      if (res && res.success === false) {
        setLinkError(res.error || "Failed to save resume links.");
        return false;
      }
      setLinks(nextLinks);
      toast.success(successMessage);
      return true;
    } catch (err: any) {
      const msg = err?.message || "Failed to save resume links.";
      setLinkError(msg);
      toast.error(msg);
      return false;
    } finally {
      setSavingLinks(false);
    }
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newLinkName.trim();
    const url = newLinkUrl.trim();
    if (!name) {
      setLinkError("Please enter a resume name (e.g. AI Engineer).");
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Invalid protocol");
      }
    } catch {
      setLinkError("Please enter a valid http(s) URL.");
      return;
    }

    const nextLinks = [...links, { name, url, visible: true }];
    const ok = await persistLinks(nextLinks, `Added "${name}" resume link.`);
    if (ok) {
      setNewLinkName("");
      setNewLinkUrl("");
    }
  };

  const handleToggleLinkVisibility = async (idx: number) => {
    const nextLinks = links.map((item, i) =>
      i === idx ? { ...item, visible: !item.visible } : item
    );
    await persistLinks(
      nextLinks,
      `${nextLinks[idx].visible ? "Shown" : "Hidden"} "${nextLinks[idx].name}" in Navbar.`
    );
  };

  const handleDeleteLink = async (idx: number) => {
    const removed = links[idx];
    const nextLinks = links.filter((_, i) => i !== idx);
    await persistLinks(nextLinks, `Deleted "${removed.name}" resume link.`);
  };

  const fetchResumes = useCallback(async () => {
    setLoadingList(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/resumes");
      const data = await res.json();
      if (res.ok && data.success) {
        setResumes(Array.isArray(data.resumes) ? data.resumes : []);
      } else {
        setErrorMsg(data.error || "Failed to load indexed resumes.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to reach /api/resumes.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetchResumes();
  }, [fetchResumes]);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const token = sessionStorage.getItem("adminAuthToken") || "";
    if (!token) {
      toast.error("Admin session expired. Please log in again.");
      return;
    }

    setUploading(true);
    setErrorMsg("");

    try {
      const prepared: Array<{ filename: string; label: string; text: string; sizeBytes: number }> = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadStatus(`Extracting text (${i + 1}/${files.length}): ${file.name}`);
        const text = await extractResumeText(file);
        prepared.push({
          filename: file.name,
          label: file.name.replace(/\.(pdf|txt|md)$/i, "").replace(/[_-]+/g, " "),
          text,
          sizeBytes: file.size,
        });
      }

      setUploadStatus(`Chunking & indexing ${prepared.length} resume(s) into RAG...`);

      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          token,
          mode,
          resumes: prepared,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to index resumes.");
      }

      setResumes(Array.isArray(data.resumes) ? data.resumes : []);
      const totalChunks = (data.added || []).reduce((sum: number, r: any) => sum + (r.chunkCount || 0), 0);
      toast.success(`Indexed ${prepared.length} resume(s) (${totalChunks} chunks) into RAG.`);
      logger.addLog({
        action: "RAG_RESUME_UPLOAD",
        status: "success",
        message: `Auto-indexed ${prepared.length} resume(s) (${totalChunks} chunks) in ${data.mode} mode.`,
      });
    } catch (err: any) {
      const msg = err?.message || "Resume indexing failed.";
      setErrorMsg(msg);
      toast.error(msg);
      logger.addLog({ action: "RAG_RESUME_UPLOAD", status: "error", message: msg });
    } finally {
      setUploading(false);
      setUploadStatus("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (resume: IndexedResumeSummary) => {
    const token = sessionStorage.getItem("adminAuthToken") || "";
    if (!token) {
      toast.error("Admin session expired. Please log in again.");
      return;
    }

    setDeletingId(resume.id);
    setErrorMsg("");

    try {
      const res = await fetch("/api/resumes", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          token,
          id: resume.id,
          mode,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete resume.");
      }

      setResumes(Array.isArray(data.resumes) ? data.resumes : []);
      toast.success(`Deleted "${resume.filename}" and removed all ${resume.chunkCount} RAG chunks.`);
      logger.addLog({
        action: "RAG_RESUME_DELETE",
        status: "success",
        message: `Removed resume "${resume.filename}" and its ${resume.chunkCount} chunks/embeddings.`,
      });
    } catch (err: any) {
      const msg = err?.message || "Failed to delete resume.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setDeletingId(null);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-8">
      {/* Public Resume Links (Navbar Dropdown) */}
      <section className="border border-border rounded-lg bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Link2 size={15} className="text-primary" />
              Public Resume Links (Navbar)
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Add named resume links shown under the Navbar <code className="bg-muted px-1 rounded">Resume</code> menu.
            </p>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            {links.filter((l) => l.visible).length} active link(s)
          </span>
        </div>

        <form onSubmit={handleAddLink} className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2.5">
          <input
            type="text"
            value={newLinkName}
            onChange={(e) => {
              setNewLinkName(e.target.value);
              if (linkError) setLinkError("");
            }}
            placeholder="Resume name (e.g. AI Engineer)"
            aria-label="Resume name"
            className="h-9 px-3 rounded-md border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <input
            type="url"
            value={newLinkUrl}
            onChange={(e) => {
              setNewLinkUrl(e.target.value);
              if (linkError) setLinkError("");
            }}
            placeholder="https://drive.google.com/..."
            aria-label="Resume URL"
            className="h-9 px-3 rounded-md border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="submit"
            disabled={savingLinks || !onSaveResume}
            className="h-9 px-4 rounded-md bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {savingLinks ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
            Add Link
          </button>
        </form>

        {linkError && (
          <div className="p-2.5 rounded-md bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
            <AlertCircle size={13} className="shrink-0" />
            <span>{linkError}</span>
          </div>
        )}

        {links.length === 0 ? (
          <div className="py-5 px-4 rounded-md border border-dashed border-border text-center text-xs text-muted-foreground">
            No public resume links configured. Add one above with a name and URL.
          </div>
        ) : (
          <div className="divide-y divide-border border-t border-border">
            {links.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground truncate">{item.name}</span>
                    {!item.visible && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                        Hidden
                      </span>
                    )}
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground hover:text-primary truncate max-w-full mt-0.5"
                  >
                    <span className="truncate">{item.url}</span>
                    <ExternalLink size={10} className="shrink-0" />
                  </a>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={savingLinks}
                    onClick={() => handleToggleLinkVisibility(idx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                    title={item.visible ? "Hide from Navbar" : "Show in Navbar"}
                  >
                    {item.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    {item.visible ? "Visible" : "Hidden"}
                  </button>
                  <button
                    type="button"
                    disabled={savingLinks}
                    onClick={() => handleDeleteLink(idx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background text-[11px] font-medium text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors disabled:opacity-50"
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-foreground">Automated Resume RAG Index</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Upload one or multiple resumes (PDF, TXT, MD). Text is extracted, chunked, embedded (when supported), and synced to <code className="bg-muted px-1 rounded">/api/chat</code> automatically. Deleting a resume removes all of its chunks and embeddings immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchResumes}
          disabled={loadingList}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground transition-colors shrink-0"
        >
          <RefreshCw size={13} className={loadingList ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Multi-file Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            processFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => !uploading && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer ${
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border bg-card hover:border-foreground/30"
        } ${uploading ? "pointer-events-none opacity-70" : ""}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.txt,.md"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              processFiles(e.target.files);
            }
          }}
        />

        {uploading ? (
          <div className="flex flex-col items-center gap-2">
            <Loader2 size={24} className="text-primary animate-spin" />
            <p className="text-sm font-medium text-foreground">{uploadStatus || "Processing resumes..."}</p>
            <p className="text-xs text-muted-foreground">Please wait while chunks are indexed</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="size-10 rounded-md bg-secondary border border-border flex items-center justify-center">
              <Upload size={18} className="text-primary" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              Drop resumes here or click to select multiple files
            </p>
            <p className="text-xs text-muted-foreground font-mono">
              Supports .pdf, .txt, .md · Multi-file upload · Replaces matching filenames
            </p>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Indexed Resumes List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Indexed Resumes ({resumes.length})
          </h4>
          <span className="text-[11px] font-mono text-muted-foreground">
            Target: src/data/knowledge/resumes_index.json ({mode})
          </span>
        </div>

        {loadingList ? (
          <div className="p-8 border border-border rounded-lg flex items-center justify-center text-xs text-muted-foreground gap-2">
            <Loader2 size={14} className="animate-spin" /> Loading resume index...
          </div>
        ) : resumes.length === 0 ? (
          <div className="p-8 border border-border rounded-lg text-center text-sm text-muted-foreground">
            No uploaded resumes indexed yet. Drop one or more PDF resumes above to embed them into RAG.
          </div>
        ) : (
          <div className="border-t border-border">
            {resumes.map((r) => (
              <div
                key={r.id}
                className="py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="size-9 rounded-md bg-secondary border border-border flex items-center justify-center shrink-0 mt-0.5">
                    <FileText size={16} className="text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground truncate">
                        {r.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                        <CheckCircle2 size={10} />
                        {r.hasEmbeddings ? "Dense + BM25" : "BM25 Indexed"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-muted-foreground mt-1">
                      <span className="truncate">{r.filename}</span>
                      <span>·</span>
                      <span>{r.chunkCount} chunks</span>
                      <span>·</span>
                      <span>{r.charCount.toLocaleString()} chars</span>
                      <span>·</span>
                      <span>{formatSize(r.sizeBytes)}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(r)}
                  disabled={deletingId === r.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card text-xs font-medium text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-colors shrink-0 self-start sm:self-center disabled:opacity-50"
                >
                  {deletingId === r.id ? (
                    <>
                      <Loader2 size={13} className="animate-spin" /> Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 size={13} /> Delete
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
