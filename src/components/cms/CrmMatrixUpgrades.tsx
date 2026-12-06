import React, { useState, useRef } from 'react';
import { PortfolioData } from '@/data/portfolioData';
import { cmsConfig } from '@/config/cms';
import {
  Download,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  HeartPulse,
  Archive,
  X,
  RotateCcw,
  Save,
  RefreshCw,
  Monitor,
  Smartphone,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';

export interface PendingDiffItem {
  key: keyof PortfolioData;
  label: string;
  filePath: string;
  beforeJson: string;
  afterJson: string;
}

const TRACKED_SECTIONS: Array<{ key: keyof PortfolioData; label: string; filePath: string }> = [
  { key: 'hero', label: 'Hero & Headlines', filePath: 'src/data/portfolio.yaml' },
  { key: 'personal', label: 'Personal Info & Socials', filePath: 'src/data/portfolio.yaml' },
  { key: 'about', label: 'About & Certifications', filePath: 'src/data/portfolio.yaml' },
  { key: 'stats', label: 'Hero Stats', filePath: 'src/data/portfolio.yaml' },
  { key: 'skills', label: 'Skills Categories', filePath: 'src/data/portfolio.yaml' },
  { key: 'techStack', label: 'Tech Stack & Synapses', filePath: 'src/data/portfolio.yaml' },
  { key: 'services', label: 'Services / Focus', filePath: 'src/data/portfolio.yaml' },
  { key: 'education', label: 'Education Timeline', filePath: 'src/data/portfolio.yaml' },
  { key: 'experience', label: 'Work Experience', filePath: 'src/data/portfolio.yaml' },
  { key: 'resume', label: 'Resume Links', filePath: 'src/data/portfolio.yaml' },
  { key: 'settings', label: 'Settings & Design Studio', filePath: 'src/data/portfolio.yaml' },
  { key: 'projects', label: 'Projects Catalog', filePath: 'src/data/projects.yaml' },
  { key: 'blog', label: 'Blog Posts', filePath: 'src/data/blog.yaml' },
];

export function computePendingDiffs(liveData: PortfolioData, previewData: PortfolioData): PendingDiffItem[] {
  const diffs: PendingDiffItem[] = [];
  for (const sec of TRACKED_SECTIONS) {
    const beforeVal = liveData?.[sec.key];
    const afterVal = previewData?.[sec.key];
    const beforeStr = JSON.stringify(beforeVal ?? null, null, 2);
    const afterStr = JSON.stringify(afterVal ?? null, null, 2);
    if (beforeStr !== afterStr) {
      diffs.push({
        key: sec.key,
        label: sec.label,
        filePath: sec.filePath,
        beforeJson: beforeStr,
        afterJson: afterStr,
      });
    }
  }
  return diffs;
}

interface PendingChangesDrawerProps {
  open: boolean;
  onClose: () => void;
  diffs: PendingDiffItem[];
  isSaving: boolean;
  onRevertSection: (key: keyof PortfolioData) => void;
  onSaveAll: () => Promise<void>;
}

export const PendingChangesDrawer: React.FC<PendingChangesDrawerProps> = ({
  open,
  onClose,
  diffs,
  isSaving,
  onRevertSection,
  onSaveAll,
}) => {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div
      className="absolute inset-0 z-[95] bg-background/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
      data-no-drag
    >
      <div
        className="w-full max-w-3xl max-h-[85dvh] rounded-xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-3 shrink-0 bg-muted/20">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              Review Pending Changes
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/15 text-amber-500 border border-amber-500/25">
                {diffs.length} modified
              </span>
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Compare uncommitted edits against live data before saving all sections.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pending Changes Drawer"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        <div data-lenis-prevent="true" className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {diffs.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-xs">
              <CheckCircle2 size={28} className="mx-auto mb-2 text-emerald-500 opacity-75" />
              All preview sections match your saved live state.
            </div>
          ) : (
            diffs.map((item) => {
              const isExpanded = expandedKey === String(item.key);
              return (
                <div key={String(item.key)} className="rounded-xl border border-border bg-background/70 overflow-hidden">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-secondary/30">
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : String(item.key))}
                      className="flex items-center gap-2 text-left min-w-0 flex-1"
                    >
                      <ChevronRight
                        size={14}
                        className={`text-muted-foreground transition-transform shrink-0 ${isExpanded ? 'rotate-90' : ''}`}
                      />
                      <span className="text-xs font-semibold text-foreground truncate">{item.label}</span>
                      <span className="text-[10px] font-mono text-muted-foreground hidden sm:inline">
                        {item.filePath}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onRevertSection(item.key)}
                      className="px-2.5 py-1 rounded-md border border-border text-[11px] font-medium text-muted-foreground hover:text-destructive hover:border-destructive/40 inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <RotateCcw size={11} /> Discard
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border border-t border-border">
                      <div className="p-3">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
                          Before (Live)
                        </div>
                        <pre className="text-[10px] font-mono text-muted-foreground bg-muted/40 rounded-lg p-2.5 max-h-48 overflow-auto whitespace-pre-wrap break-words">
                          {item.beforeJson.slice(0, 2400)}
                        </pre>
                      </div>
                      <div className="p-3">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-primary mb-1.5">
                          After (Preview)
                        </div>
                        <pre className="text-[10px] font-mono text-foreground bg-primary/5 border border-primary/15 rounded-lg p-2.5 max-h-48 overflow-auto whitespace-pre-wrap break-words">
                          {item.afterJson.slice(0, 2400)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-border bg-muted/20 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] font-mono text-muted-foreground">
            Tip: Press Ctrl/Cmd + S inside any tab to save quickly.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              disabled={isSaving || diffs.length === 0}
              onClick={onSaveAll}
              className="px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              {isSaving ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
              {isSaving ? 'Saving All...' : `Save All (${diffs.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ViewportToggleBarProps {
  viewport: 'desktop' | 'mobile';
  onChange: (next: 'desktop' | 'mobile') => void;
}

export const ViewportToggleBar: React.FC<ViewportToggleBarProps> = ({ viewport, onChange }) => (
  <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5 text-[10px] font-mono">
    <button
      type="button"
      onClick={() => onChange('desktop')}
      aria-pressed={viewport === 'desktop'}
      className={`px-2 py-0.5 rounded inline-flex items-center gap-1 transition-colors ${
        viewport === 'desktop' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      <Monitor size={10} /> Desktop
    </button>
    <button
      type="button"
      onClick={() => onChange('mobile')}
      aria-pressed={viewport === 'mobile'}
      className={`px-2 py-0.5 rounded inline-flex items-center gap-1 transition-colors ${
        viewport === 'mobile' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      <Smartphone size={10} /> 390px
    </button>
  </div>
);

interface BackupAndStarterProps {
  previewData: PortfolioData;
  onImportBundle: (next: Partial<PortfolioData>) => void;
  onWipeStarterData: () => void;
}

export const PortfolioBackupAndStarterPanel: React.FC<BackupAndStarterProps> = ({
  previewData,
  onImportBundle,
  onWipeStarterData,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      data: previewData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported full portfolio backup (.json)');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!imported || typeof imported !== 'object') {
        throw new Error('Invalid backup JSON structure');
      }
      onImportBundle(imported);
      toast.success('Backup loaded into preview buffer (review & Save Changes to persist)');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to parse backup file');
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleExport}
          className="px-3.5 py-2.5 rounded-lg border border-border bg-background hover:border-primary/40 text-xs font-semibold text-foreground inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Download size={14} className="text-primary" />
          Export Full Backup (.json)
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleImportFile}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-3.5 py-2.5 rounded-lg border border-border bg-background hover:border-primary/40 text-xs font-semibold text-foreground inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Upload size={14} className="text-primary" />
          Import Backup (.json)
        </button>
      </div>

      <div className="p-3.5 rounded-lg border border-destructive/25 bg-destructive/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <Archive size={13} className="text-destructive" />
            Buyer Clean Slate Reset
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Clears sample blogs, projects, experience, education, certifications, and resume links into preview (undoable via CRM Undo until saved).
          </p>
        </div>

        {!confirmWipe ? (
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="px-3 py-1.5 rounded-md border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 size={12} /> Clear Sample Content
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmWipe(false)}
              className="px-2.5 py-1.5 rounded-md border border-border text-xs text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onWipeStarterData();
                setConfirmWipe(false);
                toast.success('Sample content cleared in preview! Open Review Diff / Save All to commit.');
              }}
              className="px-3 py-1.5 rounded-md bg-destructive text-destructive-foreground text-xs font-semibold hover:bg-destructive/90"
            >
              Confirm Wipe
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface PortfolioHealthProps {
  previewData: PortfolioData;
}

export const PortfolioHealthCheckPanel: React.FC<PortfolioHealthProps> = ({ previewData }) => {
  const [serverStatus, setServerStatus] = useState<{
    checked: boolean;
    githubOk?: boolean;
    ragChunks?: number;
    error?: string;
  }>({ checked: false });
  const [checking, setChecking] = useState(false);

  const projects = Array.isArray(previewData?.projects) ? previewData.projects : [];
  const blogs = Array.isArray(previewData?.blog) ? previewData.blog : [];
  const missingProjectLinks = projects.filter(
    (p) => (!p.github || p.github === '#') && (!p.live || p.live === '#')
  ).length;
  const slugCounts = new Map<string, number>();
  for (const b of blogs) {
    if (b?.slug) slugCounts.set(b.slug, (slugCounts.get(b.slug) || 0) + 1);
  }
  const duplicateSlugs = Array.from(slugCounts.values()).filter((c) => c > 1).length;
  const draftCount = blogs.filter((b) => Boolean(b?.draft)).length;
  const profileImg = (previewData?.personal?.profileImage as { secureUrl?: string; url?: string } | undefined);
  const hasAvatar = Boolean(profileImg?.secureUrl || profileImg?.url);

  const checks = [
    {
      label: 'Profile Name & Email',
      ok: Boolean(previewData?.personal?.name && previewData?.personal?.email),
      detail: previewData?.personal?.email ? previewData.personal.email : 'Missing email in Personal Info',
    },
    {
      label: 'Hero Portrait',
      ok: hasAvatar,
      detail: hasAvatar ? 'Configured' : 'Using placeholder image',
    },
    {
      label: 'Projects Link Coverage',
      ok: missingProjectLinks === 0,
      detail:
        missingProjectLinks === 0
          ? `${projects.length} project(s) have links`
          : `${missingProjectLinks} project(s) missing GitHub/Live URL`,
    },
    {
      label: 'Blog Slugs & Drafts',
      ok: duplicateSlugs === 0,
      detail: `${blogs.length} total (${draftCount} drafts)${duplicateSlugs > 0 ? ` · ${duplicateSlugs} duplicate slug` : ''}`,
    },
    {
      label: 'Cloudinary Uploader',
      ok: cmsConfig.cloudinary.hasConfig,
      detail: cmsConfig.cloudinary.hasConfig ? 'Configured' : 'Set VITE_CLOUDINARY_* in .env',
    },
  ];

  const runServerAudit = async () => {
    setChecking(true);
    try {
      const [ghRes, ragRes] = await Promise.all([
        fetch('/api/github-limit').then((r) => r.json()).catch(() => null),
        fetch('/api/resumes').then((r) => r.json()).catch(() => null),
      ]);
      setServerStatus({
        checked: true,
        githubOk: Boolean(ghRes?.success),
        ragChunks: Array.isArray(ragRes?.resumes) ? ragRes.resumes.length : undefined,
      });
    } catch (err) {
      setServerStatus({
        checked: true,
        error: err instanceof Error ? err.message : 'Check failed',
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="divide-y divide-border/60 rounded-lg border border-border bg-background/60 overflow-hidden">
        {checks.map((chk) => (
          <div key={chk.label} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {chk.ok ? (
                <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
              ) : (
                <AlertCircle size={14} className="text-amber-500 shrink-0" />
              )}
              <span className="font-medium text-foreground truncate">{chk.label}</span>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground truncate">{chk.detail}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={checking}
          onClick={runServerAudit}
          className="px-3 py-1.5 rounded-lg border border-border bg-background hover:border-primary/40 text-xs font-semibold text-foreground inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
        >
          <HeartPulse size={13} className={checking ? 'animate-pulse text-primary' : 'text-primary'} />
          {checking ? 'Checking Backend...' : 'Ping Server Readiness'}
        </button>

        {serverStatus.checked && (
          <span className="text-[11px] font-mono text-muted-foreground">
            GitHub API: <strong className="text-foreground">{serverStatus.githubOk ? 'OK' : 'Unavailable'}</strong>
            {typeof serverStatus.ragChunks === 'number' && (
              <> · Uploaded Resumes: <strong className="text-foreground">{serverStatus.ragChunks}</strong></>
            )}
          </span>
        )}
      </div>
    </div>
  );
};
