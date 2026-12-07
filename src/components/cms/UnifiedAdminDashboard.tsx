import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useCMSState, useCMSActions } from '@/context/CMSContext';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { SECTION_SCHEMAS, validateData } from '@/lib/schema';
import { convertToRawGitHubUrl } from './FormHelpers';
import { getLocalImage, clearLocalImages } from '@/lib/localImageStore';
import { DynamicForm } from './DynamicForm';
import { ProjectsAdmin } from './ProjectsAdmin';
import { BlogsAdmin } from './BlogsAdmin';
import { DashboardPanel } from './DashboardPanel';
import { KnowledgeMatrixAdmin } from './KnowledgeMatrixAdmin';
import { ResumesRagAdmin } from './ResumesRagAdmin';
import { PortfolioData, Project, DESIGN_STUDIO_DEFAULTS, THEME_PRESET_DEFAULTS, resolveEffectiveThemeSettings, type ThemePreset } from '@/data/portfolioData';
import { DesignStudioPanel } from './DesignStudioPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { ChevronDown, RefreshCw, AlertTriangle, ListRestart, ScrollText, Layout, User, Award, GraduationCap, RotateCcw, Save, Undo2, Github, BookOpen, SlidersHorizontal, Bot, Sparkles, Type, Search, Eye, X, HeartPulse, Archive, Layers, Copy, Check } from 'lucide-react';
import {
  computePendingDiffs,
  PendingChangesDrawer,
  ViewportToggleBar,
  PortfolioBackupAndStarterPanel,
  PortfolioHealthCheckPanel,
} from './CrmMatrixUpgrades';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import IntroTransition from '@/components/portfolio/IntroTransition';

// ─── Collapsible Section Groups (Accordion UI) ──────────────────────────────
const SECTION_GROUPS = [
  {
    id: 'presentation',
    title: 'Presentation',
    iconName: 'Layout',
    sections: ['home', 'hero']
  },
  {
    id: 'profile',
    title: 'Profile & About',
    iconName: 'User',
    sections: ['personal', 'about', 'stats']
  },
  {
    id: 'capabilities',
    title: 'Capabilities',
    iconName: 'Award',
    sections: ['skills', 'techStack', 'services', 'projects-shortcut']
  },
  {
    id: 'timeline',
    title: 'Timeline & CV',
    iconName: 'GraduationCap',
    sections: ['education', 'experience', 'resume']
  }
];

const renderGroupIcon = (name: string) => {
  switch (name) {
    case 'Layout': return <Layout size={12} className="text-primary/70" />;
    case 'User': return <User size={12} className="text-primary/70" />;
    case 'Award': return <Award size={12} className="text-primary/70" />;
    case 'GraduationCap': return <GraduationCap size={12} className="text-primary/70" />;
    default: return null;
  }
};

interface CommitLog {
  sha: string;
  message: string;
  date: string;
  author: string;
}

interface ModuleNavigationProps {
  activeTab: 'portfolio' | 'projects' | 'blog' | 'knowledge' | 'resumes' | 'settings' | 'history' | 'logs';
  setActiveTab: (tab: 'portfolio' | 'projects' | 'blog' | 'knowledge' | 'resumes' | 'settings' | 'history' | 'logs') => void;
  isMobile: boolean;
  auditLogs: { status: string }[];
}

const ModuleNavigation = React.memo<ModuleNavigationProps>(({
  activeTab,
  setActiveTab,
  isMobile,
  auditLogs
}) => {
  const tabs = ['portfolio', 'projects', 'blog', 'knowledge', 'resumes', 'history', 'settings', 'logs'] as const;

  return (
    <>
      {!isMobile && (
        <div className="text-[10px] font-bold text-muted-foreground uppercase opacity-70 tracking-wider mb-1 mt-2 px-2 select-none">
          Modules
        </div>
      )}
      {tabs.map(tab => {
        const isActive = activeTab === tab;
        const hasError = tab === 'logs' && auditLogs.some(l => l.status === 'error');

        return (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`text-sm font-semibold transition-colors duration-150 capitalize shrink-0 select-none ${isMobile
                ? 'px-4 py-1.5 rounded-full text-xs'
                : 'px-3 py-2 rounded-lg text-left w-full'
              } ${isActive
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'hover:bg-muted/50 text-muted-foreground'
              }`}
          >
            {tab === 'logs' ? (
              <span className="flex items-center gap-2">
                {tab}
                {hasError && (
                  <span className={`w-1.5 h-1.5 rounded-full bg-destructive animate-pulse ${isActive ? 'bg-white' : ''}`} />
                )}
              </span>
            ) : tab}
          </button>
        );
      })}
    </>
  );
}, (prev, next) => {
  return prev.activeTab === next.activeTab &&
    prev.isMobile === next.isMobile &&
    prev.auditLogs.length === next.auditLogs.length;
});

interface SectionGroupAccordionProps {
  isEditorOnly: boolean;
  localActiveSection: string;
  setLocalActiveSection: (sec: string) => void;
  setActiveTab: (tab: 'portfolio' | 'projects' | 'blog' | 'knowledge' | 'resumes' | 'settings' | 'history' | 'logs') => void;
  openGroups: Record<string, boolean>;
  toggleGroup: (groupId: string) => void;
}

const SectionGroupAccordion = React.memo<SectionGroupAccordionProps>(({
  isEditorOnly,
  localActiveSection,
  setLocalActiveSection,
  setActiveTab,
  openGroups,
  toggleGroup
}) => {
  return (
    <div className="flex flex-col gap-1.5 mt-3 w-full px-1">
      <div className="text-[10px] font-bold text-muted-foreground uppercase opacity-50 tracking-wider px-2 mb-1 select-none">
        Sections
      </div>
      {SECTION_GROUPS.map(group => {
        const visibleSecs = group.sections.filter(sec => {
          if (sec === 'projects-shortcut') return true;
          return !isEditorOnly || !["emailjs", "personal", "resume"].includes(sec);
        });

        if (visibleSecs.length === 0) return null;
        const isOpen = !!openGroups[group.id];

        return (
          <div key={group.id} className="flex flex-col border-b border-border/5 pb-1 last:border-0">
            <button
              onClick={() => toggleGroup(group.id)}
              className="flex items-center justify-between w-full text-[10px] font-bold text-muted-foreground hover:text-foreground uppercase tracking-wide opacity-90 transition-colors duration-150 px-2 py-1.5 hover:bg-muted/40 rounded-lg text-left select-none"
            >
              <span className="flex items-center gap-2">
                {renderGroupIcon(group.iconName)}
                {group.title}
              </span>
              <ChevronDown
                size={10}
                className={`transition-transform duration-200 text-muted-foreground/60 ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isOpen && (
              <div
                className="flex flex-col gap-0.5 mt-1 pl-3 transition-opacity duration-150 animate-in fade-in"
              >
                {visibleSecs.map(sec => {
                  const isActive = localActiveSection === sec;
                  return (
                    <button
                      key={sec}
                      onClick={() => {
                        if (sec === 'projects-shortcut') setActiveTab('projects');
                        else setLocalActiveSection(sec);
                      }}
                      className={`font-semibold text-[11px] px-2.5 py-1.5 rounded-lg text-left w-full border select-none transition-colors duration-100 ${sec === 'projects-shortcut'
                          ? 'text-primary/95 hover:bg-primary/5 italic border-transparent'
                          : isActive
                            ? 'bg-muted border-border/40 text-foreground shadow-sm'
                            : 'hover:bg-muted/30 text-muted-foreground border-transparent'
                        }`}
                    >
                      {sec === 'projects-shortcut' ? "→ Projects" : sec.replace(/([A-Z])/g, ' $1').trim()}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}, (prev, next) => {
  return prev.isEditorOnly === next.isEditorOnly &&
    prev.localActiveSection === next.localActiveSection &&
    prev.openGroups === next.openGroups;
});

interface MobileSectionSelectorProps {
  isEditorOnly: boolean;
  localActiveSection: string;
  setLocalActiveSection: (sec: string) => void;
  setActiveTab: (tab: 'portfolio' | 'projects' | 'blog' | 'knowledge' | 'resumes' | 'settings' | 'history' | 'logs') => void;
}

const MobileSectionSelector = React.memo<MobileSectionSelectorProps>(({
  isEditorOnly,
  localActiveSection,
  setLocalActiveSection,
  setActiveTab
}) => {
  const secs = ['home', 'hero', 'personal', 'about', 'projects-shortcut', 'stats', 'skills', 'techStack', 'services', 'education', 'experience', 'resume'] as const;

  return (
    <>
      <div className="w-px h-6 bg-border mx-2 self-center shrink-0" />
      {secs
        .filter(sec => !isEditorOnly || !["emailjs", "personal", "resume"].includes(sec))
        .map(sec => {
          const isActive = localActiveSection === sec;
          return (
            <button
              key={sec}
              onClick={() => {
                if (sec === 'projects-shortcut') setActiveTab('projects');
                else setLocalActiveSection(sec);
              }}
              className={`font-semibold transition-colors duration-150 capitalize shrink-0 px-4 py-1.5 rounded-full text-xs ${sec === 'projects-shortcut'
                  ? 'text-primary/80 hover:bg-primary/5 italic border border-transparent'
                  : isActive
                    ? 'bg-primary/10 text-primary border border-primary/20'
                    : 'hover:bg-muted/30 text-muted-foreground border border-transparent'
                }`}
            >
              {sec === 'projects-shortcut' ? "→ Projects" : sec.replace(/([A-Z])/g, ' $1').trim()}
            </button>
          );
        })}
    </>
  );
}, (prev, next) => {
  return prev.isEditorOnly === next.isEditorOnly &&
    prev.localActiveSection === next.localActiveSection;
});

interface FieldChange {
  path: string;
  from: string;
  to: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getChangesSummary = (live: any, preview: any): FieldChange[] => {
  const changes: FieldChange[] = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const compare = (l: any, p: any, path: string) => {
    if (l === p) return;

    if (typeof l !== typeof p) {
      if (l !== undefined || p !== undefined) {
        changes.push({ path, from: String(l ?? 'none'), to: String(p ?? 'none') });
      }
      return;
    }

    if (Array.isArray(l) && Array.isArray(p)) {
      if (l.length !== p.length) {
        changes.push({ path, from: `${l.length} items`, to: `${p.length} items` });
      } else {
        l.forEach((item, idx) => compare(item, p[idx], `${path}[${idx + 1}]`));
      }
      return;
    }

    if (typeof l === 'object' && l !== null && p !== null) {
      const allKeys = Array.from(new Set([...Object.keys(l), ...Object.keys(p)]));
      allKeys.forEach(key => {
        if (key === 'id' || key === 'updatedAt' || key === 'createdAt') return;
        compare(l[key], p[key], path ? `${path} ➔ ${key}` : key);
      });
      return;
    }

    if (l !== p) {
      changes.push({
        path,
        from: l === undefined ? "none" : String(l),
        to: p === undefined ? "none" : String(p)
      });
    }
  };

  compare(live, preview, "");
  return changes;
};

// ─── Intro Preview Card (right-side live preview) ────────────────────────────
interface IntroPreviewCardProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: Record<string, any>;
  isDark: boolean;
}

const IntroPreviewCard: React.FC<IntroPreviewCardProps> = ({ settings, isDark }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const enabled = settings.introEnabled !== false;
  const primaryText = settings.introPrimaryText || 'नमस्ते';
  const subtitle = settings.introSubtitle || 'Namaste';
  const tagline = settings.introTagline || 'Shivansh Vyas · AI Engineering';
  const duration = Math.max(1200, Math.min(Number(settings.introDuration) || 1700, 2400));
  const accentHex = settings.themePrimaryColor && settings.themePrimaryColor.toLowerCase() !== '#6366f1'
    ? settings.themePrimaryColor
    : '#10b981';

  const handlePlay = () => setIsPlaying(true);
  const handleComplete = useCallback(() => setIsPlaying(false), []);

  const surfaceBg = isDark ? '#0B0C0E' : '#FBFBF9';
  const inkColor = isDark ? '#F4F4F5' : '#09090B';
  const mutedInk = isDark ? '#A1A1AA' : '#52525B';
  const gridColor = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(9,9,11,0.05)';

  return (
    <>
      <AnimatePresence>
        {isPlaying && (
          <IntroTransition
            key="intro-preview-overlay"
            primaryText={primaryText}
            subtitle={subtitle}
            tagline={tagline}
            duration={duration}
            onComplete={handleComplete}
          />
        )}
      </AnimatePresence>

      <div className="bg-card border border-border rounded-xl overflow-hidden shrink-0">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border">
          <div>
            <p className="text-xs font-semibold text-foreground">Editorial Curtain Intro</p>
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mt-0.5">
              {enabled ? 'Active · Plays on Load' : 'Disabled'}
            </p>
          </div>
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: enabled ? accentHex : mutedInk, opacity: enabled ? 1 : 0.35 }}
          />
        </div>

        {/* Scaled preview viewport */}
        <div
          className="relative overflow-hidden flex flex-col items-center justify-center px-4 text-center"
          style={{
            height: 118,
            backgroundColor: surfaceBg,
            backgroundImage: `linear-gradient(to right, ${gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridColor} 1px, transparent 1px)`,
            backgroundSize: '28px 28px',
          }}
        >
          <div
            className="font-normal leading-none"
            style={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: primaryText.length > 10 ? '1.35rem' : '1.85rem',
              color: inkColor,
            }}
          >
            {primaryText}
          </div>

          <div className="w-12 h-px my-2" style={{ backgroundColor: accentHex }} />

          {subtitle && (
            <div
              className="text-[11px] italic tracking-[0.16em]"
              style={{ fontFamily: '"Cormorant Garamond", Georgia, serif', color: inkColor, opacity: 0.85 }}
            >
              {subtitle}
            </div>
          )}

          {tagline && (
            <div
              className="text-[9px] font-mono uppercase tracking-[0.18em] mt-1"
              style={{ color: mutedInk }}
            >
              {tagline}
            </div>
          )}

          {!enabled && (
            <div className="absolute inset-0 bg-background/80 backdrop-blur-xs flex items-center justify-center z-10">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Intro Disabled</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 py-2 flex items-center justify-between border-t border-border bg-secondary/30">
          <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
            {(duration / 1000).toFixed(1)}s · Upward Curtain
          </span>
          <button
            type="button"
            onClick={handlePlay}
            disabled={!enabled}
            className="px-2.5 py-1 rounded text-[11px] font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            Play Preview
          </button>
        </div>
      </div>
    </>
  );
};

// ─── Site Appearance Live Preview Card ───────────────────────────────────────
interface PreviewThemeTokens {
  presetLabel: string;
  modeLabel: string;
  surfaceBg: string;
  surfacePattern?: string;
  surfacePatternSize?: string;
  cardBg: string;
  ink: string;
  muted: string;
  borderClr: string;
  accentHex: string;
  accentText: string;
  fontName: string;
  bodyFontName: string;
  monoFontName: string;
  fontHref: string;
  borderRadius: string;
  borderWidth: string;
  cardShadow: string;
}

const getContrastTextForHex = (hex: string): string => {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (full.length < 6) return '#0B0C0E';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return '#0B0C0E';
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma > 0.58 ? '#0B0C0E' : '#FFFFFF';
};

const formatStudioTokenLabel = (raw: string): string =>
  raw
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getAppearancePreviewTheme = (settings: Record<string, any>, isDark: boolean): PreviewThemeTokens => {
  const effective = resolveEffectiveThemeSettings(settings);
  const preset = effective.preset;
  const customAccent = effective.accentColor;
  const effectiveFont = effective.fontFamily;
  const dynamicFontHref = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(effectiveFont)}:wght@500;700&display=swap`;

  if (preset === 'hand-drawn') {
    return {
      presetLabel: 'Hand-Drawn',
      modeLabel: 'Light · Sketchbook',
      surfaceBg: '#FDFBF7',
      surfacePattern: 'radial-gradient(#e5e0d8 1px, transparent 1px)',
      surfacePatternSize: '12px 12px',
      cardBg: '#FFFFFF',
      ink: '#2D2D2D',
      muted: '#595959',
      borderClr: '#2D2D2D',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'Patrick Hand',
      monoFontName: 'JetBrains Mono',
      fontHref: `${dynamicFontHref}&family=Kalam:wght@500;700&family=Patrick+Hand`,
      borderRadius: '255px 15px 225px 15px / 15px 225px 15px 255px',
      borderWidth: '2px',
      cardShadow: '3px 3px 0px 0px #2d2d2d',
    };
  }

  if (preset === 'print-editorial') {
    return {
      presetLabel: 'Print Editorial',
      modeLabel: isDark ? 'Dark · Press' : 'Light · Bone',
      surfaceBg: isDark ? '#241A12' : '#E7E2D8',
      cardBg: isDark ? '#2E2218' : '#EFEBE3',
      ink: isDark ? '#E7E2D8' : '#241A12',
      muted: isDark ? '#BAAC9E' : '#5C4D40',
      borderClr: isDark ? '#665848' : '#423326',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'Plus Jakarta Sans',
      monoFontName: 'Martian Mono',
      fontHref: `${dynamicFontHref}&family=Martian+Mono:wght@400;600`,
      borderRadius: '0px',
      borderWidth: '1.5px',
      cardShadow: 'none',
    };
  }

  if (preset === 'observatory') {
    return {
      presetLabel: 'Observatory',
      modeLabel: isDark ? 'Dark · Navy' : 'Light · Sand',
      surfaceBg: isDark ? '#0B2030' : '#EFDFC5',
      cardBg: isDark ? '#102B3F' : '#F7EFE2',
      ink: isDark ? '#EFDFC5' : '#0B2030',
      muted: isDark ? '#CCC0AC' : '#344E66',
      borderClr: isDark ? '#244257' : '#A4B8C9',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'Plus Jakarta Sans',
      monoFontName: 'IBM Plex Mono',
      fontHref: `${dynamicFontHref}&family=IBM+Plex+Mono:wght@400;600`,
      borderRadius: '4px',
      borderWidth: '1px',
      cardShadow: 'none',
    };
  }

  if (preset === 'kilnwave') {
    return {
      presetLabel: 'Kilnwave Void',
      modeLabel: 'Dark · Hairline',
      surfaceBg: '#0A0A0A',
      cardBg: '#0F0F11',
      ink: '#FFFFFF',
      muted: '#71717A',
      borderClr: 'rgba(255,255,255,0.12)',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'Inter',
      monoFontName: 'JetBrains Mono',
      fontHref: `${dynamicFontHref}&family=Inter:wght@300;400`,
      borderRadius: '0px',
      borderWidth: '1px',
      cardShadow: 'none',
    };
  }

  if (preset === 'neobrutal') {
    return {
      presetLabel: 'Neo-Brutal',
      modeLabel: 'Light · Yellow',
      surfaceBg: '#FFE17C',
      surfacePattern: 'radial-gradient(rgba(0,0,0,0.12) 1px, transparent 1px)',
      surfacePatternSize: '14px 14px',
      cardBg: '#FFFFFF',
      ink: '#000000',
      muted: '#27272A',
      borderClr: '#000000',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'Space Grotesk',
      monoFontName: 'JetBrains Mono',
      fontHref: `${dynamicFontHref}&family=Space+Grotesk:wght@500;700`,
      borderRadius: '10px',
      borderWidth: '2px',
      cardShadow: '4px 4px 0px 0px #000000',
    };
  }

  if (preset === 'softly') {
    return {
      presetLabel: 'Softly',
      modeLabel: 'Light · Warm Stone',
      surfaceBg: '#FDFCF8',
      cardBg: '#E8EFE8',
      ink: '#292524',
      muted: '#78716C',
      borderClr: '#E7E5E4',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'Outfit',
      monoFontName: 'Reenie Beanie',
      fontHref: `${dynamicFontHref}&family=Outfit:wght@400;600&family=Reenie+Beanie`,
      borderRadius: '16px',
      borderWidth: '1px',
      cardShadow: '0 4px 18px -2px rgba(0,0,0,0.06)',
    };
  }

  if (preset === 'obsidian-lime') {
    return {
      presetLabel: 'Obsidian Lime',
      modeLabel: 'Dark · Glass',
      surfaceBg: '#0C0C0C',
      surfacePattern: 'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
      surfacePatternSize: '20px 20px',
      cardBg: 'rgba(255,255,255,0.04)',
      ink: '#EBEBEB',
      muted: '#9CA3AF',
      borderClr: 'rgba(255,255,255,0.14)',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'Space Grotesk',
      monoFontName: 'JetBrains Mono',
      fontHref: `${dynamicFontHref}&family=Space+Grotesk:wght@400;700`,
      borderRadius: '16px',
      borderWidth: '1px',
      cardShadow: 'none',
    };
  }

  if (preset === 'super-editorial') {
    return {
      presetLabel: 'Super Editorial',
      modeLabel: 'Light · Ivory',
      surfaceBg: '#FDF8F3',
      cardBg: '#F5F0EB',
      ink: '#262626',
      muted: '#57534E',
      borderClr: 'rgba(38,38,38,0.15)',
      accentHex: customAccent,
      accentText: getContrastTextForHex(customAccent),
      fontName: effectiveFont,
      bodyFontName: 'League Spartan',
      monoFontName: 'JetBrains Mono',
      fontHref: `${dynamicFontHref}&family=League+Spartan:wght@500;700;900`,
      borderRadius: '12px',
      borderWidth: '1px',
      cardShadow: 'none',
    };
  }

  return {
    presetLabel: 'Editorial',
    modeLabel: isDark ? 'Dark' : 'Light',
    surfaceBg: isDark ? '#0B0C0E' : '#FBFBF9',
    cardBg: isDark ? '#121417' : '#FFFFFF',
    ink: isDark ? '#F4F4F5' : '#09090B',
    muted: isDark ? '#A1A1AA' : '#52525B',
    borderClr: isDark ? '#23262D' : '#E4E4E7',
    accentHex: customAccent,
    accentText: getContrastTextForHex(customAccent),
    fontName: effectiveFont,
    bodyFontName: 'Plus Jakarta Sans',
    monoFontName: 'JetBrains Mono',
    fontHref: dynamicFontHref,
    borderRadius: '0.375rem',
    borderWidth: '1px',
    cardShadow: 'none',
  };
};

interface SiteAppearancePreviewCardProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: Record<string, any>;
  isDark: boolean;
}

const SiteAppearancePreviewCard: React.FC<SiteAppearancePreviewCardProps> = ({ settings, isDark }) => {
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const theme = getAppearancePreviewTheme(settings, isDark);

  const heroLayout = settings?.heroLayout || DESIGN_STUDIO_DEFAULTS.heroLayout;
  const heroBgFx = settings?.heroBackgroundEffect || DESIGN_STUDIO_DEFAULTS.heroBackgroundEffect;
  const projectsLayout = settings?.projectsLayout || DESIGN_STUDIO_DEFAULTS.projectsLayout;
  const timelineLayout = settings?.timelineLayout || DESIGN_STUDIO_DEFAULTS.timelineLayout;
  const cursorEffect = settings?.cursorEffect || DESIGN_STUDIO_DEFAULTS.cursorEffect;

  const activeChips = [
    { label: 'Hero', value: heroLayout, active: heroLayout !== 'editorial' },
    { label: 'FX', value: heroBgFx, active: heroBgFx !== 'none' },
    { label: 'Projects', value: projectsLayout, active: projectsLayout !== 'grid' },
    { label: 'Timeline', value: timelineLayout, active: timelineLayout !== 'rows' },
    { label: 'Cursor', value: cursorEffect, active: cursorEffect !== 'none' },
  ];

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden shrink-0">
      <link rel="stylesheet" href={theme.fontHref} />
      <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-foreground truncate">Site Appearance</span>
          <span className="px-1.5 py-0.5 text-[9px] font-mono rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
            {theme.presetLabel}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ViewportToggleBar viewport={previewViewport} onChange={setPreviewViewport} />
          <span className="text-[10px] font-mono text-muted-foreground hidden xl:inline">{theme.modeLabel}</span>
        </div>
      </div>

      <div
        className={`p-3.5 space-y-2.5 mx-auto transition-all duration-200 ${
          previewViewport === 'mobile' ? 'max-w-[235px] my-2 rounded-xl border border-border/80 shadow-md' : 'w-full'
        }`}
        style={{
          backgroundColor: theme.surfaceBg,
          backgroundImage: theme.surfacePattern,
          backgroundSize: theme.surfacePatternSize,
          fontFamily: `"${theme.bodyFontName}", sans-serif`,
        }}
      >
        <div className="flex items-center justify-between pb-2" style={{ borderBottom: `1px solid ${theme.borderClr}` }}>
          <span
            className="text-xs font-bold"
            style={{ color: theme.ink, fontFamily: `"${theme.fontName}", sans-serif` }}
          >
            Portfolio<span style={{ color: theme.accentHex }}>.</span>
          </span>
          <span
            className="text-[9px]"
            style={{ color: theme.muted, fontFamily: `"${theme.monoFontName}", monospace` }}
          >
            Projects · Skills · Blog
          </span>
        </div>

        <div
          className={heroLayout === 'poster-parallax' ? 'p-2.5 space-y-2' : ''}
          style={
            heroLayout === 'poster-parallax'
              ? {
                  backgroundColor: theme.cardBg,
                  borderColor: theme.borderClr,
                  borderStyle: 'solid',
                  borderWidth: '1.5px',
                  borderRadius: theme.borderRadius,
                  boxShadow: theme.cardShadow,
                }
              : undefined
          }
        >
          {heroLayout === 'poster-parallax' && (
            <div
              className="flex items-center justify-between text-[8px] uppercase pb-1"
              style={{
                borderBottom: `1px solid ${theme.borderClr}`,
                color: theme.muted,
                fontFamily: `"${theme.monoFontName}", monospace`,
              }}
            >
              <span>● Poster Edition</span>
              <span>Depth 3D</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div
                className="text-sm font-bold leading-snug"
                style={{ color: theme.ink, fontFamily: `"${theme.fontName}", sans-serif` }}
              >
                Building End-to-End AI &amp; Voice Systems
              </div>
              <p className="text-[10px] mt-1 leading-relaxed" style={{ color: theme.muted }}>
                Low-latency agents and retrieval pipelines.
              </p>
            </div>
            <div
              className="shrink-0 w-10 h-12 relative overflow-hidden flex items-center justify-center"
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.borderClr,
                borderStyle: 'solid',
                borderWidth: '1px',
                borderRadius: heroLayout === 'blob-reveal' ? '44% 56% 62% 38% / 48% 42% 58% 52%' : theme.borderRadius,
              }}
            >
              {heroLayout === 'blob-reveal' && (
                <div
                  className="absolute w-5 h-5 rounded-full opacity-75"
                  style={{
                    backgroundColor: theme.accentHex,
                    top: '4px',
                    right: '3px',
                  }}
                />
              )}
              <span
                className="relative text-[8px] font-bold"
                style={{ color: theme.ink, fontFamily: `"${theme.monoFontName}", monospace` }}
              >
                {heroLayout === 'blob-reveal' ? 'Blob' : heroLayout === 'poster-parallax' ? '01' : 'Split'}
              </span>
            </div>
          </div>
        </div>

        <div
          className="p-2.5 flex items-center justify-between"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.borderClr,
            borderStyle: 'solid',
            borderWidth: theme.borderWidth,
            borderRadius: theme.borderRadius,
            boxShadow: theme.cardShadow,
          }}
        >
          <span
            className="text-[9px] uppercase"
            style={{ color: theme.muted, fontFamily: `"${theme.monoFontName}", monospace` }}
          >
            E2E Latency
          </span>
          <span
            className="text-[11px] font-semibold tabular-nums"
            style={{ color: theme.accentHex, fontFamily: `"${theme.monoFontName}", monospace` }}
          >
            &lt; 800ms
          </span>
        </div>

        <div className="flex gap-2 pt-1">
          <div
            className="px-3 py-1.5 text-[10px] font-semibold"
            style={{
              backgroundColor: theme.accentHex,
              color: theme.accentText,
              borderRadius: theme.borderRadius,
              border: theme.presetLabel === 'Hand-Drawn' ? `1.5px solid ${theme.borderClr}` : 'none',
              boxShadow: theme.presetLabel === 'Hand-Drawn' ? '2px 2px 0px 0px #2d2d2d' : 'none',
            }}
          >
            View Projects →
          </div>
          <div
            className="px-3 py-1.5 text-[10px] font-medium"
            style={{
              borderColor: theme.borderClr,
              borderStyle: 'solid',
              borderWidth: theme.borderWidth,
              borderRadius: theme.borderRadius,
              color: theme.ink,
              backgroundColor: theme.cardBg,
              boxShadow: theme.presetLabel === 'Hand-Drawn' ? '2px 2px 0px 0px #2d2d2d' : 'none',
            }}
          >
            Contact
          </div>
        </div>

        {/* Active Design Studio Layout & FX Chips */}
        <div
          className="pt-2.5 flex flex-wrap gap-1.5"
          style={{ borderTop: `1px solid ${theme.borderClr}` }}
        >
          {activeChips.map((chip) => (
            <span
              key={chip.label}
              className="px-1.5 py-0.5 text-[9px] leading-tight"
              style={{
                fontFamily: `"${theme.monoFontName}", monospace`,
                backgroundColor: theme.cardBg,
                color: chip.active ? theme.ink : theme.muted,
                borderStyle: 'solid',
                borderWidth: '1px',
                borderColor: chip.active ? theme.accentHex : theme.borderClr,
                borderRadius: theme.presetLabel === 'Print Editorial' ? '0px' : '4px',
              }}
            >
              {chip.label}: {formatStudioTokenLabel(String(chip.value))}
            </span>
          ))}
        </div>
      </div>

      <div className="px-4 py-2 border-t border-border bg-secondary/30 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span className="truncate">{theme.fontName}</span>
        <span>{theme.accentHex}</span>
      </div>
    </div>
  );
};

// ─── Intro & Transitions Settings Panel ─────────────────────────────────────
interface IntroSettingsPanelProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onUpdate: (updated: Record<string, any>) => void;
  children?: React.ReactNode;
}

const IntroSettingsPanel: React.FC<IntroSettingsPanelProps> = ({ settings, onUpdate, children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const enabled = settings.introEnabled !== false;
  const duration = Math.max(1200, Math.min(Number(settings.introDuration) || 1700, 2400));
  const handleComplete = useCallback(() => setIsPlaying(false), []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const update = (key: string, value: any) => onUpdate({ ...settings, [key]: value });

  return (
    <div className="p-4">
      <AnimatePresence>
        {isPlaying && (
          <IntroTransition
            key="intro-settings-overlay"
            primaryText={settings.introPrimaryText || 'नमस्ते'}
            subtitle={settings.introSubtitle || 'Namaste'}
            tagline={settings.introTagline || 'Shivansh Vyas · AI Engineering'}
            duration={duration}
            onComplete={handleComplete}
          />
        )}
      </AnimatePresence>

      {/* Section header */}
      <div className="w-full flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen(v => !v)}
          aria-expanded={isOpen}
          className="flex-1 flex items-center gap-2.5 min-w-0 text-left group rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Sparkles size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-bold truncate group-hover:text-primary transition-colors">
            Intro &amp; Curtain Greeting
          </h3>
          {enabled && (
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded bg-primary/10 text-primary border border-primary/20 shrink-0 whitespace-nowrap">
              Active
            </span>
          )}
        </button>
        <div className="flex items-center gap-2 shrink-0">
          {enabled && (
            <button
              type="button"
              onClick={() => setIsPlaying(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors whitespace-nowrap shrink-0"
            >
              Play Preview
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(v => !v)}
            aria-label={isOpen ? 'Collapse Intro settings' : 'Expand Intro settings'}
            className="p-1 text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronDown size={15} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="space-y-4 mt-4 pt-4 border-t border-border">
          {/* Enable / Disable toggle */}
          <div className="p-3.5 rounded-lg border border-border bg-secondary/30 flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-sm">Show Editorial Curtain on First Visit</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {enabled
                  ? 'Plays once per browser session before lifting to reveal the Hero.'
                  : 'Disabled — visitors land directly on the Hero.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => update('introEnabled', !enabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 transition-colors ${enabled ? 'bg-primary border-primary' : 'bg-muted border-border'}`}
              role="switch"
              aria-checked={enabled}
            >
              <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          </div>

          {enabled && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground block">
                    Primary Greeting
                  </label>
                  <input
                    type="text"
                    value={settings.introPrimaryText ?? 'नमस्ते'}
                    onChange={e => update('introPrimaryText', e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:border-primary"
                    placeholder="e.g. नमस्ते"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground block">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    value={settings.introSubtitle ?? 'Namaste'}
                    onChange={e => update('introSubtitle', e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:border-primary"
                    placeholder="e.g. Namaste"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground block">
                  Mono Signature Tagline
                </label>
                <input
                  type="text"
                  value={settings.introTagline ?? 'Shivansh Vyas · AI Engineering'}
                  onChange={e => update('introTagline', e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm font-mono focus:outline-none focus:border-primary"
                  placeholder="Shivansh Vyas · AI Engineering"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    Curtain Duration
                  </label>
                  <span className="text-xs font-mono font-semibold text-primary">
                    {(duration / 1000).toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={1200}
                  max={2400}
                  step={100}
                  value={duration}
                  onChange={e => update('introDuration', Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none bg-muted accent-primary cursor-pointer"
                />
                <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                  <span>1.2s (brisk)</span>
                  <button
                    type="button"
                    onClick={() => setIsPlaying(true)}
                    className="text-primary hover:underline"
                  >
                    Play preview now
                  </button>
                  <span>2.4s (measured)</span>
                </div>
              </div>
            </>
          )}
          {children}
        </div>
      )}
    </div>
  );
};

export const UnifiedAdminDashboard = () => {
  const {
    previewData,
    liveData,
    previewMode,
    safeMode,
    cmsMode,
    forceLocalMode,
    isLocalEnvironment,
    auditLogs,
    canUndo,
    canRedo
  } = useCMSState();

  const { theme } = useTheme();
  const resolvedTheme = theme === 'system'
    ? (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme;
  const isDark = resolvedTheme === 'dark';

  const {
    setPreviewMode,
    setSafeMode,
    setForceLocalMode,
    updatePreviewSection,
    updateLiveSection,
    refreshData,
    clearLogs,
    undo,
    redo,
    restoreStateFromCommit
  } = useCMSActions();

  const { roles, isSuperAdmin } = useAuth();
  const isEditorOnly = roles.includes("editor") && !roles.includes("admin");
  const userRole = roles.includes("admin") ? "admin" : "editor";
  const adminLabel = roles.includes("admin")
    ? (isSuperAdmin ? "⚡ Super Admin" : "Admin")
    : null;

  const [activeTab, setActiveTab] = useState<'portfolio' | 'projects' | 'blog' | 'knowledge' | 'resumes' | 'settings' | 'history' | 'logs'>('portfolio');
  const [localActiveSection, setLocalActiveSection] = useState<string>('hero');
  const [isMinimized, setIsMinimized] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem('cms-minimized');
      return saved ? saved === 'true' : true; // Default to true (minimized/collapsed) so it starts tidy!
    }
    return true;
  });

  useEffect(() => {
    localStorage.setItem('cms-minimized', String(isMinimized));
  }, [isMinimized]);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [historyLogs, setHistoryLogs] = useState<CommitLog[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyFile, setHistoryFile] = useState<string>('src/data/portfolio.yaml');

  // Accordion collapsed state for Desktop Sections
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    presentation: false,
    profile: false,
    capabilities: false,
    timeline: false,
    settings_sync: false,
    settings_effects: false,
    settings_chatbot: false,
    settings_aesthetics: false,
    settings_backup: false,
    settings_health: false,
  });

  const [isMobile, setIsMobile] = useState(false);
  const [showQuickJump, setShowQuickJump] = useState(false);
  const [quickJumpQuery, setQuickJumpQuery] = useState('');
  const [quickJumpIndex, setQuickJumpIndex] = useState(0);
  const [showMobilePreviewSheet, setShowMobilePreviewSheet] = useState(false);
  const [showDiffDrawer, setShowDiffDrawer] = useState(false);
  const [quickProjectEditId, setQuickProjectEditId] = useState<number | null>(null);
  const [quickBlogEditId, setQuickBlogEditId] = useState<number | null>(null);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);

  const handleCopyAuditText = useCallback(async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLogId(id);
      toast.success(id === 'all' ? 'Copied all audit logs!' : 'Copied log entry!');
      setTimeout(() => setCopiedLogId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast.error('Clipboard copy failed');
    }
  }, []);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isMinimized) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickJump((prev) => !prev);
      } else if (e.key === 'Escape' && showQuickJump) {
        setShowQuickJump(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMinimized, showQuickJump]);

  const quickJumpTargets = useMemo(() => {
    const baseItems: Array<{
      id: string;
      label: string;
      group: string;
      keywords: string;
      action: () => void;
    }> = [
      { id: 'tab-portfolio', label: 'Portfolio Editor', group: 'Modules', keywords: 'portfolio hero bio', action: () => setActiveTab('portfolio') },
      { id: 'tab-projects', label: 'Projects Manager', group: 'Modules', keywords: 'projects cards showcase', action: () => setActiveTab('projects') },
      { id: 'tab-blog', label: 'Blog Posts', group: 'Modules', keywords: 'blog articles notes markdown', action: () => setActiveTab('blog') },
      { id: 'tab-knowledge', label: 'Knowledge Matrix (RAG)', group: 'Modules', keywords: 'rag knowledge chatbot embeddings', action: () => setActiveTab('knowledge') },
      { id: 'tab-resumes', label: 'Resumes Index', group: 'Modules', keywords: 'resume cv pdf rag', action: () => setActiveTab('resumes') },
      { id: 'tab-settings', label: 'Settings & Design Studio', group: 'Modules', keywords: 'settings theme fonts colors', action: () => setActiveTab('settings') },
      { id: 'tab-history', label: 'Git History', group: 'Modules', keywords: 'history commits revert', action: () => setActiveTab('history') },
      { id: 'tab-logs', label: 'Audit Logs', group: 'Modules', keywords: 'logs errors validation', action: () => setActiveTab('logs') },
      { id: 'sec-hero', label: 'Hero & Headlines', group: 'Portfolio Section', keywords: 'headline cta stats portrait', action: () => { setActiveTab('portfolio'); setLocalActiveSection('hero'); } },
      { id: 'sec-personal', label: 'Personal Info & Socials', group: 'Portfolio Section', keywords: 'email phone github linkedin avatar', action: () => { setActiveTab('portfolio'); setLocalActiveSection('personal'); } },
      { id: 'sec-about', label: 'About & Certifications', group: 'Portfolio Section', keywords: 'about bio certifications manifesto', action: () => { setActiveTab('portfolio'); setLocalActiveSection('about'); } },
      { id: 'sec-skills', label: 'Skills & Tech Stack', group: 'Portfolio Section', keywords: 'skills stack frameworks tools', action: () => { setActiveTab('portfolio'); setLocalActiveSection('skills'); } },
      { id: 'sec-services', label: 'Services / Engineering Focus', group: 'Portfolio Section', keywords: 'services focus capabilities', action: () => { setActiveTab('portfolio'); setLocalActiveSection('services'); } },
      { id: 'sec-experience', label: 'Work Experience', group: 'Portfolio Section', keywords: 'experience jobs timeline', action: () => { setActiveTab('portfolio'); setLocalActiveSection('experience'); } },
      { id: 'sec-education', label: 'Education', group: 'Portfolio Section', keywords: 'education degree college', action: () => { setActiveTab('portfolio'); setLocalActiveSection('education'); } },
      { id: 'set-sync', label: 'Sync Settings (Local / GitHub)', group: 'Settings Panel', keywords: 'sync force local mode github', action: () => { setActiveTab('settings'); setOpenGroups((p) => ({ ...p, settings_sync: true })); } },
      { id: 'set-behavior', label: 'Behavior & Smooth Scrolling', group: 'Settings Panel', keywords: 'lenis smooth scroll performance', action: () => { setActiveTab('settings'); setOpenGroups((p) => ({ ...p, settings_effects: true })); } },
      { id: 'set-chatbot', label: 'Chatbot & RAG Token Settings', group: 'Settings Panel', keywords: 'chatbot model max tokens url mode', action: () => { setActiveTab('settings'); setOpenGroups((p) => ({ ...p, settings_chatbot: true })); } },
      { id: 'set-aesthetics', label: 'Appearance & Typography', group: 'Settings Panel', keywords: 'accent color font family typography reset', action: () => { setActiveTab('settings'); setOpenGroups((p) => ({ ...p, settings_aesthetics: true })); } },
      { id: 'set-backup', label: 'Backup & Buyer Starter Reset', group: 'Settings Panel', keywords: 'backup export import wipe reset starter', action: () => { setActiveTab('settings'); setOpenGroups((p) => ({ ...p, settings_backup: true })); } },
      { id: 'set-health', label: 'Portfolio Health & Server Audit', group: 'Settings Panel', keywords: 'health audit status cloudinary github rag', action: () => { setActiveTab('settings'); setOpenGroups((p) => ({ ...p, settings_health: true })); } },
      { id: 'act-diff', label: 'Review Pending Changes & Save All', group: 'Actions', keywords: 'diff save all changes uncommitted', action: () => setShowDiffDrawer(true) },
    ];

    const projectItems = (previewData.projects || []).map((proj) => ({
      id: `proj-${proj.id}`,
      label: proj.title || `Project #${proj.id}`,
      group: 'Project',
      keywords: `project ${(proj.tech || []).join(' ')} ${proj.domain || ''}`.toLowerCase(),
      action: () => {
        setActiveTab('projects');
        setQuickProjectEditId(proj.id);
      },
    }));

    const blogItems = (previewData.blog || []).map((post: { id: number; title?: string; category?: string; slug?: string }) => ({
      id: `blog-${post.id}`,
      label: post.title || `Blog #${post.id}`,
      group: 'Blog Post',
      keywords: `blog ${post.category || ''} ${post.slug || ''}`.toLowerCase(),
      action: () => {
        setActiveTab('blog');
        setQuickBlogEditId(post.id);
      },
    }));

    const allItems = [...baseItems, ...projectItems, ...blogItems];
    const q = quickJumpQuery.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.includes(q),
    );
  }, [quickJumpQuery, previewData.projects, previewData.blog]);

  useEffect(() => {
    setQuickJumpIndex(0);
  }, [quickJumpQuery, showQuickJump]);

  const toggleGroup = useCallback((groupId: string) => {
    setOpenGroups(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  }, []);

  // Performance optimized Callback Handlers
  const handleProjectsChange = useCallback((proj: Project[]) => {
    updatePreviewSection('projects', proj);
  }, [updatePreviewSection]);

  const handleBlogChange = useCallback((blogPosts: unknown[]) => {
    updatePreviewSection('blog', blogPosts);
  }, [updatePreviewSection]);

  const handleResetEditorialDefaults = useCallback(() => {
    const updated = {
      ...previewData.settings,
      ...DESIGN_STUDIO_DEFAULTS,
      themePrimaryColor: THEME_PRESET_DEFAULTS.editorial.accentColor,
      themeAccentColor: THEME_PRESET_DEFAULTS.editorial.accentColor,
      themeBackgroundColor: '#0B0C0E',
      themeFontFamily: THEME_PRESET_DEFAULTS.editorial.fontFamily,
    };
    updatePreviewSection('settings', updated);
    toast.success('Reset to Clean Editorial defaults');
  }, [previewData.settings, updatePreviewSection]);

  const activeThemePreset: ThemePreset = resolveEffectiveThemeSettings(
    previewData.settings,
  ).preset;

  const activePresetDefaults = THEME_PRESET_DEFAULTS[activeThemePreset];

  const handleResetAppearanceToPresetDefault = useCallback(() => {
    const updated = {
      ...previewData.settings,
      themePrimaryColor: activePresetDefaults.accentColor,
      themeAccentColor: activePresetDefaults.accentColor,
      themeFontFamily: activePresetDefaults.fontFamily,
    };
    updatePreviewSection('settings', updated);
    toast.success(`Restored ${activePresetDefaults.accentLabel} & ${activePresetDefaults.fontFamily} default`);
  }, [previewData.settings, activePresetDefaults, updatePreviewSection]);

  const handleSaveSettingsLocal = () => saveContent('settings', previewData.settings || {});

  const handleCommitSettingsToGitHub = async () => {
    const prevForce = forceLocalMode;
    setForceLocalMode(false);
    await saveContent('settings', previewData.settings || {});
    setForceLocalMode(prevForce);
  };

  const renderSettingsSaveActions = () => (
    <div className="flex gap-3">
      {isLocalEnvironment && (
        <button
          type="button"
          disabled={isLoading}
          onClick={handleSaveSettingsLocal}
          className="px-4 py-2 bg-secondary text-foreground border border-border rounded-md font-medium text-xs flex items-center gap-2 hover:bg-secondary/80 disabled:opacity-50 transition-colors"
        >
          {isLoading ? <RefreshCw size={13} className="animate-spin" aria-hidden="true" /> : <Save size={13} aria-hidden="true" />}
          Save Local
        </button>
      )}
      <button
        type="button"
        disabled={isLoading}
        onClick={handleCommitSettingsToGitHub}
        className="px-4 py-2 bg-primary text-primary-foreground rounded-md font-medium text-xs flex items-center gap-2 hover:bg-primary/90 disabled:opacity-50 transition-colors"
      >
        {isLoading ? <RefreshCw size={13} className="animate-spin" aria-hidden="true" /> : <Github size={13} aria-hidden="true" />}
        Commit to GitHub
      </button>
    </div>
  );

  const handleFormChange = useCallback((data: unknown) => {
    updatePreviewSection(localActiveSection, data);
  }, [localActiveSection, updatePreviewSection]);

  // Active section data selector
  const activeSectionData = useMemo(() => {
    return (previewData[localActiveSection as keyof PortfolioData] || {}) as Record<string, unknown>;
  }, [previewData, localActiveSection]);

  const sessionChanges = useMemo(() => {
    return getChangesSummary(liveData, previewData);
  }, [liveData, previewData]);

  const hasSettingsChanges = useMemo(() => {
    return JSON.stringify(liveData.settings || {}) !== JSON.stringify(previewData.settings || {});
  }, [liveData.settings, previewData.settings]);

  const pendingDiffs = useMemo(() => {
    return computePendingDiffs(liveData, previewData);
  }, [liveData, previewData]);

  // Warn before closing tab when uncommitted edits exist in CRM buffer
  useEffect(() => {
    if (pendingDiffs.length === 0 || safeMode) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [pendingDiffs.length, safeMode]);

  // Sync statuses helper
  const syncStatus = useMemo(() => {
    if (forceLocalMode) {
      return { icon: "💻", label: "Forced Local Disk", color: "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" };
    }
    if (isLocalEnvironment && cmsMode === 'github') {
      return { icon: "💻", label: "Local Dev (GitHub Target)", color: "bg-blue-500/10 text-blue-500 border border-blue-500/20" };
    }
    if (cmsMode === 'local') {
      return { icon: "💻", label: "Local Filesystem", color: "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" };
    }
    if (cmsMode === 'github') {
      return { icon: "☁️", label: "GitHub Cloud", color: "bg-blue-500/10 text-blue-500 border border-blue-500/20" };
    }
    return { icon: "❓", label: "Sync Unknown", color: "bg-muted text-muted-foreground" };
  }, [cmsMode, forceLocalMode, isLocalEnvironment]);

  // Conflict handling
  const [conflictData, setConflictData] = useState<{
    section: string;
    pendingData: unknown;
    latestSha: string;
  } | null>(null);

  const handleConflictResolve = (strategy: 'overwrite' | 'cancel') => {
    if (strategy === 'cancel') {
      setConflictData(null);
      refreshData();
      return;
    }
    if (conflictData) {
      saveContent(conflictData.section, conflictData.pendingData, conflictData.latestSha);
    }
  };

  const fetchHistory = async (file: string) => {
    if (!file) return;
    setHistoryFile(file);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/cms-history?filePath=${encodeURIComponent(file)}`);
      if (!res.ok) {
        const text = await res.text();
        try {
          const json = JSON.parse(text);
          setErrorMsg(json.error || `Server Error (${res.status})`);
        } catch {
          setErrorMsg(`Network Error: ${res.statusText || res.status}`);
        }
        setLoadingHistory(false);
        return;
      }
      const result = await res.json();
      if (result.success) {
        setHistoryLogs(result.data.commits || []);
      } else {
        setErrorMsg(result.error || "Failed to load history");
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      setErrorMsg("Connection failure: " + errMsg);
    }
    setLoadingHistory(false);
  };

  // Clear error message when switching contexts
  useEffect(() => {
    setErrorMsg("");
  }, [activeTab, localActiveSection]);

  // Synchronize historyFile and fetch commits based on activeTab
  useEffect(() => {
    let file = 'src/data/portfolio.yaml';
    if (activeTab === 'projects') {
      file = 'src/data/projects.yaml';
    } else if (activeTab === 'blog') {
      file = 'src/data/blog.yaml';
    } else if (activeTab === 'history') {
      file = historyFile;
    }
    fetchHistory(file);
  }, [activeTab, historyFile]);

  const saveContent = async (
    section: string,
    data: unknown,
    forceSha?: string,
    options?: { skipRefresh?: boolean }
  ): Promise<{ success: boolean; error?: string } | undefined> => {
    setIsLoading(true);
    setErrorMsg("");
    setConflictData(null);

    try {
      const isProject = section === 'projects';
      const isBlog = section === 'blog';
      const filePath = isBlog ? 'src/data/blog.yaml' : (isProject ? 'src/data/projects.yaml' : 'src/data/portfolio.yaml');
      const sectionKey = isBlog ? 'blog' : (isProject ? 'projects' : section);

      const processedData = data;

      // Perform Frontend Schema Validation
      const currentSchema = SECTION_SCHEMAS[section];
      if (currentSchema) {
        const validation = validateData(currentSchema, processedData);

        // Strict explicit validation state check to guarantee type narrowing under all compilers
        if (validation.success === false) {
          // Build a human-readable breakdown: "projects[2].architectureImage: Must be a valid URL"
          const detail = validation.errors.slice(0, 3).join(' | ');
          const overflow = validation.errors.length > 3 ? ` (+${validation.errors.length - 3} more)` : '';
          setErrorMsg(`Validation Error — ${validation.errors.length} issue(s) found:\n${validation.errors.map(e => `• ${e}`).join('\n')}`);
          setIsLoading(false);
          // Log to Audit Logs with full structured detail
          logger.addLog({
            action: "VALIDATION_ERROR",
            status: "error",
            message: `Schema validation failed for "${sectionKey}" — ${validation.errors.length} issue(s) found. Data was NOT saved.`,
            metadata: {
              type: "validation_error",
              section: sectionKey,
              file: filePath,
              errorCount: validation.errors.length,
              errors: validation.errors.map(e => {
                // Parse "field.path: message" into { field, message }
                const colonIdx = e.indexOf(': ');
                return colonIdx > -1
                  ? { field: e.substring(0, colonIdx), message: e.substring(colonIdx + 2) }
                  : { field: '(root)', message: e };
              }),
              tip: 'Fix the listed fields in the form and try syncing again.',
            }
          });
          toast.error(`Validation Failed: ${detail}${overflow}`, { duration: 6000 });
          return { success: false, error: `Validation Failed: ${detail}` };
        }
      }

      logger.addLog({ action: "SAVE_DATA", status: "pending", message: `Saving ${sectionKey}...` });

      const token = sessionStorage.getItem("adminAuthToken") || "";
      const res = await fetch("/api/cms-save", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          token,
          role: userRole,
          filePath,
          sectionKey,
          newData: processedData,
          isSafeMode: safeMode,
          providedSha: forceSha
        })
      });

      const result = await res.json();
      
      // Cleanup local images on successful save
      if (res.ok) {
        clearLocalImages();
      }

      if (res.status === 409) {
        logger.addLog({ action: "SAVE_DATA", status: "error", message: "Conflict: Git SHA mismatch detected." });
        setConflictData({
          section,
          pendingData: data,
          latestSha: result.data.latestSha
        });
        toast.warning("Conflict Detected! Choose resolve option.");
        setIsLoading(false);
        return { success: false, error: "Conflict Detected" };
      }

      if (result.success) {
        logger.addLog({ action: "SAVE_DATA", status: "success", message: `Successfully persisted changes to ${sectionKey}` });
        toast.success(safeMode ? "Safe Mode simulation complete!" : "Changes saved successfully!");

        // Synchronize context data
        if (!safeMode && !options?.skipRefresh) {
          await refreshData();
          sessionStorage.removeItem("cms-preview-data");
        }
        return { success: true };
      } else {
        throw new Error(result.error || "Save Failed");
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      setErrorMsg(errMsg || "Network Save Failure");
      logger.addLog({ action: "SAVE_DATA", status: "error", message: errMsg || "Network Save Failure" });
      toast.error("Save Failed!");
      return { success: false, error: errMsg };
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveAllModified = useCallback(async () => {
    if (pendingDiffs.length === 0) return;
    const queue = pendingDiffs.map((item) => ({
      key: String(item.key),
      payload: previewData[item.key],
    }));

    let successCount = 0;
    for (let i = 0; i < queue.length; i++) {
      const { key, payload } = queue[i];
      const res = await saveContent(key, payload, undefined, { skipRefresh: true });
      if (!res?.success) {
        toast.error(`Stopped Save All at "${key}": ${res?.error || 'Failed'}`);
        return;
      }
      successCount += 1;
    }

    if (!safeMode) {
      sessionStorage.removeItem('cms-preview-data');
      await refreshData();
    }
    toast.success(`Saved all ${successCount} modified section(s)!`);
    setShowDiffDrawer(false);
  }, [pendingDiffs, previewData, safeMode, refreshData]);

  // Ctrl/Cmd + S shortcut inside open CRM Matrix workspace
  useEffect(() => {
    const onSaveShortcut = (e: KeyboardEvent) => {
      if (isMinimized) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (isLoading) return;
        if (activeTab === 'portfolio') {
          void saveContent(localActiveSection, activeSectionData);
        } else if (activeTab === 'projects') {
          void saveContent('projects', previewData.projects || []);
        } else if (activeTab === 'blog') {
          void saveContent('blog', previewData.blog || []);
        } else if (activeTab === 'settings') {
          void saveContent('settings', previewData.settings || {});
        }
      }
    };
    window.addEventListener('keydown', onSaveShortcut);
    return () => window.removeEventListener('keydown', onSaveShortcut);
  }, [isMinimized, isLoading, activeTab, localActiveSection, activeSectionData, previewData.projects, previewData.blog, previewData.settings]);

  return (
    <DashboardPanel
      isMinimized={isMinimized}
      setIsMinimized={setIsMinimized}
      activeTab={activeTab}
      canUndo={canUndo}
      canRedo={canRedo}
      undo={undo}
      redo={redo}
      safeMode={safeMode}
      setSafeMode={setSafeMode}
      previewMode={previewMode}
      setPreviewMode={setPreviewMode}
      syncStatus={syncStatus}
      adminLabel={adminLabel}
      isSuperAdmin={isSuperAdmin}
      auditLogs={auditLogs}
    >
      {conflictData && !isMinimized && (
        <div className="absolute inset-0 z-50 bg-background/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
          <AlertTriangle size={48} className="text-destructive mb-4" />
          <h2 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-red-500 to-orange-500">Conflict Detected</h2>
          <p className="text-sm text-foreground/80 my-3 max-w-sm">Another editor recently pushed changes. Your local version is out of sync.</p>
          <div className="flex gap-3 mt-4">
            <button onClick={() => handleConflictResolve('cancel')} className="px-5 py-2 rounded-lg bg-muted hover:bg-muted/80 font-medium">Cancel</button>
            <button onClick={() => handleConflictResolve('overwrite')} className="px-5 py-2 rounded-lg bg-destructive text-destructive-foreground font-medium flex items-center gap-2">
              Over-write <RefreshCw size={14} />
            </button>
          </div>
        </div>
      )}

      {showQuickJump && !isMinimized && (
        <div
          className="absolute inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-start justify-center pt-14 px-4"
          onClick={() => setShowQuickJump(false)}
          data-no-drag
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border">
              <Search size={14} className="text-muted-foreground shrink-0" />
              <input
                type="text"
                autoFocus
                value={quickJumpQuery}
                onChange={(e) => setQuickJumpQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (quickJumpTargets.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setQuickJumpIndex((prev) => (prev + 1) % quickJumpTargets.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setQuickJumpIndex((prev) => (prev - 1 + quickJumpTargets.length) % quickJumpTargets.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const picked = quickJumpTargets[quickJumpIndex] || quickJumpTargets[0];
                    if (picked) {
                      picked.action();
                      setShowQuickJump(false);
                      setQuickJumpQuery('');
                    }
                  }
                }}
                placeholder="Jump to module, project, blog post, or setting..."
                className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowQuickJump(false)}
                aria-label="Close Quick Jump"
                className="p-1 text-muted-foreground hover:text-foreground rounded"
              >
                <X size={13} />
              </button>
            </div>
            <div data-lenis-prevent="true" className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {quickJumpTargets.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No matching CRM destinations.</p>
              ) : (
                quickJumpTargets.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setQuickJumpIndex(idx)}
                    onClick={() => {
                      item.action();
                      setShowQuickJump(false);
                      setQuickJumpQuery('');
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                      idx === quickJumpIndex ? 'bg-primary/15 text-foreground' : 'hover:bg-secondary/70'
                    }`}
                  >
                    <span className="text-xs font-medium text-foreground truncate">{item.label}</span>
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0">{item.group}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <PendingChangesDrawer
        open={showDiffDrawer && !isMinimized}
        onClose={() => setShowDiffDrawer(false)}
        diffs={pendingDiffs}
        isSaving={isLoading}
        onRevertSection={(sectionKey) => {
          updatePreviewSection(String(sectionKey), liveData[sectionKey]);
          toast.info(`Reverted uncommitted changes in ${String(sectionKey)}`);
        }}
        onSaveAll={handleSaveAllModified}
      />

      {!isMinimized && (
        <div className={`flex flex-1 overflow-hidden relative ${isMobile ? 'flex-col' : 'flex-row'} w-full h-full`}>
          {/* SIDEBAR / MOBILE TAB BAR */}
          <div className={`${isMobile ? 'w-full h-auto flex-row overflow-x-auto whitespace-nowrap scrollbar-hide py-1.5 border-b' : 'w-[180px] flex-col overflow-y-auto border-r'} bg-muted/20 border-border/40 flex p-2 gap-1 shrink-0`}>
            <button
              type="button"
              onClick={() => setShowQuickJump(true)}
              className={`${isMobile ? 'px-2.5 py-1.5 shrink-0' : 'w-full px-2.5 py-1.5 mb-1'} flex items-center justify-between gap-1.5 rounded-lg border border-border/60 bg-background/70 hover:bg-background text-[11px] font-mono text-muted-foreground hover:text-foreground transition-colors`}
              title="Quick Jump (Ctrl/Cmd + K)"
            >
              <span className="inline-flex items-center gap-1.5">
                <Search size={12} />
                {!isMobile && 'Quick Jump'}
              </span>
              {!isMobile && <kbd className="text-[9px] px-1 py-0.2 rounded bg-muted">⌘K</kbd>}
            </button>
            {pendingDiffs.length > 0 && (
              <button
                type="button"
                onClick={() => setShowDiffDrawer(true)}
                className={`${isMobile ? 'px-2.5 py-1.5 shrink-0' : 'w-full px-2.5 py-1.5 mb-1'} flex items-center justify-between gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-semibold text-amber-600 dark:text-amber-400 transition-colors`}
                title="Review uncommitted diffs and save all sections"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Layers size={12} className="shrink-0" />
                  {!isMobile ? 'Pending Diff' : 'Diff'}
                </span>
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-[10px] font-mono">
                  {pendingDiffs.length}
                </span>
              </button>
            )}
            <ModuleNavigation
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              isMobile={isMobile}
              auditLogs={auditLogs}
            />

            {activeTab === 'portfolio' && (
              <>
                {isMobile ? (
                  <MobileSectionSelector
                    isEditorOnly={isEditorOnly}
                    localActiveSection={localActiveSection}
                    setLocalActiveSection={setLocalActiveSection}
                    setActiveTab={setActiveTab}
                  />
                ) : (
                  <SectionGroupAccordion
                    isEditorOnly={isEditorOnly}
                    localActiveSection={localActiveSection}
                    setLocalActiveSection={setLocalActiveSection}
                    setActiveTab={setActiveTab}
                    openGroups={openGroups}
                    toggleGroup={toggleGroup}
                  />
                )}
              </>
            )}
          </div>

          {/* MAIN EDITING WORKSPACE */}
          <div className="flex-1 flex flex-col bg-background/40 relative h-full overflow-hidden">
            <ErrorBoundary fallbackTitle="CMS Workspace encountered a rendering crash">
              {activeTab === 'portfolio' && (
              <>
                {/* Left Side: Form Editor & Controls */}
                <div className="flex-1 flex flex-col overflow-hidden h-full bg-background/25">
                  <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                    {errorMsg && <div className="mb-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-lg p-3 text-sm">{errorMsg}</div>}
                    {SECTION_SCHEMAS[localActiveSection] ? (
                      <DynamicForm
                        schema={SECTION_SCHEMAS[localActiveSection]}
                        data={activeSectionData}
                        onChange={handleFormChange}
                      />
                    ) : (
                      <div className="text-muted-foreground text-sm">Select a section.</div>
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div className="p-4 border-t border-border/40 bg-muted/10 shrink-0 flex items-center justify-between gap-3 flex-wrap">
                    {/* Left Side: Reversal and Rollback Controls */}
                    <div className="flex items-center gap-2">
                      <button
                        disabled={!canUndo}
                        onClick={() => {
                          undo();
                          toast.success("CRM session edit reverted!");
                        }}
                        className="px-4 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 disabled:opacity-35 disabled:hover:bg-amber-500/10 border border-amber-500/20 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 shadow-sm"
                        title="Undo last CRM session change instantly"
                      >
                        <Undo2 size={14} /> CRM Undo
                      </button>

                      {historyLogs.length > 1 && (
                        <button
                          disabled={isLoading}
                          onClick={async () => {
                            const targetSha = historyLogs[1]?.sha;
                            if (targetSha) {
                              const ok = await restoreStateFromCommit(targetSha, historyFile);
                              if (ok) {
                                toast.success("Reverted to previous Git commit!");
                              }
                            }
                          }}
                          className="px-4 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 shadow-sm"
                          title={`Undo commit and rollback to: ${historyLogs[1]?.message || ''}`}
                        >
                          <RotateCcw size={14} /> Git Revert Commit
                        </button>
                      )}
                    </div>

                    {/* Right Side: Primary Actions */}
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setPreviewMode(!previewMode)}
                        className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors border ${previewMode ? 'bg-primary/20 text-primary border-primary/30' : 'bg-muted hover:bg-muted/80 text-muted-foreground border-border/50'}`}
                      >
                        {previewMode ? "Exit Preview" : "Preview Changes"}
                      </button>
                      <button
                        disabled={isLoading}
                        onClick={() => saveContent(localActiveSection, activeSectionData)}
                        className="px-5 py-2 bg-primary text-primary-foreground rounded-xl font-medium text-sm flex items-center gap-2 hover:bg-primary/90 disabled:opacity-50 transition-colors shadow-lg"
                      >
                        {isLoading ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                        {isLoading ? "Saving..." : (cmsMode === 'local' || forceLocalMode ? `Save Local` : `Commit GitHub`)}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'projects' && (
              <div className="relative flex-1 overflow-hidden flex flex-col h-full w-full">
                <ProjectsAdmin
                  projects={previewData.projects || []}
                  onChange={handleProjectsChange}
                  isLoading={isLoading}
                  mode={(forceLocalMode || cmsMode === 'local') ? 'local' : 'github'}
                  onSave={(data) => saveContent('projects', data || previewData.projects || [])}
                  quickEditId={quickProjectEditId}
                  onClearQuickEdit={() => setQuickProjectEditId(null)}
                />
              </div>
            )}

            {activeTab === 'blog' && (
              <div className="relative flex-1 overflow-hidden flex flex-col h-full w-full">
                <BlogsAdmin
                  blogs={previewData.blog || []}
                  onChange={handleBlogChange}
                  isLoading={isLoading}
                  mode={(forceLocalMode || cmsMode === 'local') ? 'local' : 'github'}
                  onSave={(data) => saveContent('blog', data || previewData.blog || [])}
                  quickEditId={quickBlogEditId}
                  onClearQuickEdit={() => setQuickBlogEditId(null)}
                />
              </div>
            )}

            {activeTab === 'knowledge' && (
              <div className="relative flex-1 overflow-hidden flex flex-col h-full w-full bg-background/50">
                <KnowledgeMatrixAdmin />
              </div>
            )}

            {activeTab === 'resumes' && (
              <div className="relative flex-1 overflow-hidden flex flex-col h-full w-full bg-background/50">
                <ResumesRagAdmin
                  mode={(forceLocalMode || cmsMode === 'local') ? 'local' : 'github'}
                  resumeLinks={previewMode ? previewData.resume : liveData.resume}
                  onSaveResume={async (nextResume) => {
                    updatePreviewSection('resume', nextResume);
                    const res = await saveContent('resume', nextResume);
                    if (res?.success && !safeMode) {
                      updateLiveSection('resume', nextResume);
                    }
                    return res;
                  }}
                />
              </div>
            )}

            {activeTab === 'history' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-sm">History</h3>
                  <div className="flex gap-2 text-xs">
                    <button
                      onClick={() => fetchHistory('src/data/portfolio.yaml')}
                      className={`p-1 px-2.5 rounded transition-all ${historyFile === 'src/data/portfolio.yaml' ? 'bg-primary text-primary-foreground font-semibold shadow-sm' : 'bg-muted hover:bg-muted/80 text-muted-foreground'}`}
                    >
                      Portfolio
                    </button>
                    <button
                      onClick={() => fetchHistory('src/data/projects.yaml')}
                      className={`p-1 px-2.5 rounded transition-all ${historyFile === 'src/data/projects.yaml' ? 'bg-primary text-primary-foreground font-semibold shadow-sm' : 'bg-muted hover:bg-muted/80 text-muted-foreground'}`}
                    >
                      Projects
                    </button>
                    <button
                      onClick={() => fetchHistory('src/data/blog.yaml')}
                      className={`p-1 px-2.5 rounded transition-all ${historyFile === 'src/data/blog.yaml' ? 'bg-primary text-primary-foreground font-semibold shadow-sm' : 'bg-muted hover:bg-muted/80 text-muted-foreground'}`}
                    >
                      Blog
                    </button>
                  </div>
                </div>
                {loadingHistory ? (
                  <div className="flex flex-col items-center justify-center py-12 text-muted-foreground/60 gap-2">
                    <RefreshCw size={20} className="animate-spin text-primary" />
                    <span className="text-xs">Fetching history logs...</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {historyLogs.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground/50 border border-dashed border-border/40 rounded-xl bg-muted/5 gap-2">
                        <ScrollText size={32} className="opacity-40 text-primary" />
                        <p className="text-xs font-semibold">No commits found</p>
                        <p className="text-[10px] text-muted-foreground/80 max-w-[250px] text-center">
                          History requires Git commits on this branch to display.
                        </p>
                      </div>
                    ) : (
                      historyLogs.map(log => (
                        <div key={log.sha} className="p-3 rounded-lg border border-border/50 bg-muted/5 text-xs flex flex-col gap-2 transition-all hover:border-primary/30 animate-in fade-in duration-200">
                          <div>
                            <p className="font-bold text-foreground/90">{log.message}</p>
                            <p className="opacity-70 mt-0.5 font-mono text-[10px]">{new Date(log.date).toLocaleString()} • {log.author}</p>
                          </div>
                          <button
                            onClick={async () => {
                              const ok = await restoreStateFromCommit(log.sha, historyFile);
                              if (ok) {
                                if (historyFile.includes("projects.yaml")) setActiveTab("projects");
                                else if (historyFile.includes("blog.yaml")) setActiveTab("blog");
                                else setActiveTab("portfolio");
                              }
                            }}
                            className="mt-1 px-2.5 py-1 text-[10px] font-bold bg-primary/20 text-primary hover:bg-primary/30 border border-primary/20 rounded transition-all flex items-center gap-1.5 self-start shadow-sm"
                          >
                            <RotateCcw size={10} /> Restore Preview State
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="flex-1 flex overflow-hidden h-full">
                {/* Left Side: Accordion List + Sticky Footer Save Bar */}
                <div className="flex-1 flex flex-col overflow-hidden h-full">
                  <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">

                  {/* ── Sync Settings ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleGroup('settings_sync')}
                      aria-expanded={openGroups.settings_sync}
                      className="w-full flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors text-left"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2.5">
                        <RefreshCw size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
                        Sync Settings
                      </h3>
                      <ChevronDown size={15} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${openGroups.settings_sync ? 'rotate-180' : ''}`} />
                    </button>
                    {openGroups.settings_sync && (
                      <div className="px-4 pb-4 border-t border-border pt-4 space-y-3 animate-in fade-in duration-200">
                        <div className="p-3.5 rounded-lg border border-border bg-secondary/30 flex items-center justify-between gap-4">
                          <div>
                            <p className="font-semibold text-sm">Force Local Mode</p>
                            <p className="text-xs text-muted-foreground mt-0.5">Force-save to local filesystem instead of GitHub.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setForceLocalMode(!forceLocalMode)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                              forceLocalMode ? 'bg-primary border-primary shadow-[0_0_10px_hsl(var(--primary)/0.4)]' : 'bg-muted border-border/60'
                            }`}
                            role="switch" aria-checked={forceLocalMode} title="Toggle Force Local Mode"
                          >
                            <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-md transition-transform duration-200 ${forceLocalMode ? 'translate-x-5' : 'translate-x-0.5'}`} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── Behavior & Performance ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleGroup('settings_effects')}
                      aria-expanded={openGroups.settings_effects}
                      className="w-full flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors text-left"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2.5">
                        <SlidersHorizontal size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
                        Behavior &amp; Scrolling
                      </h3>
                      <ChevronDown size={15} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${openGroups.settings_effects ? 'rotate-180' : ''}`} />
                    </button>
                    {openGroups.settings_effects && (
                      <div className="px-4 pb-4 border-t border-border pt-4 space-y-3">
                        {/* Smooth Scrolling Toggle */}
                        <div className="p-3.5 rounded-lg border border-border bg-secondary/30 flex items-center justify-between gap-4">
                          <div>
                            <p className="font-semibold text-sm">Smooth Inertial Scrolling</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {previewData.settings?.smoothScrollEnabled !== false
                                ? 'Lenis smooth wheel scrolling is active'
                                : 'Native browser scrolling is active'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const next = previewData.settings?.smoothScrollEnabled === false ? true : false;
                              const updated = { ...previewData.settings, smoothScrollEnabled: next };
                              updateLiveSection('settings', updated);
                              updatePreviewSection('settings', updated);
                            }}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors ${
                              previewData.settings?.smoothScrollEnabled !== false ? 'bg-primary border-primary' : 'bg-muted border-border'
                            }`}
                            role="switch"
                            aria-checked={previewData.settings?.smoothScrollEnabled !== false}
                            title="Toggle smooth scrolling on/off"
                          >
                            <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                              previewData.settings?.smoothScrollEnabled !== false ? 'translate-x-5' : 'translate-x-0.5'
                            }`} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── Chatbot Settings ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleGroup('settings_chatbot')}
                      aria-expanded={openGroups.settings_chatbot}
                      className="w-full flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors text-left"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2.5">
                        <Bot size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
                        Chatbot Settings
                      </h3>
                      <ChevronDown size={15} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${openGroups.settings_chatbot ? 'rotate-180' : ''}`} />
                    </button>
                    {openGroups.settings_chatbot && (
                      <div className="px-4 pb-4 border-t border-border pt-4 space-y-4 animate-in fade-in duration-200">
                        {/* Work Mode Toggle */}
                        <div className="space-y-2">
                          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Chatbot Work Mode</label>
                          <div className="flex bg-muted/20 border border-border/50 p-1 rounded-xl gap-1">
                            {(['offline', 'online', 'auto'] as const).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => {
                                  const updated = { ...previewData.settings, chatbotWorkMode: mode };
                                  updateLiveSection('settings', updated);
                                  updatePreviewSection('settings', updated);
                                }}
                                className={`flex-1 py-2 px-3 rounded-lg font-semibold text-xs transition-all duration-200 capitalize ${
                                  (previewData.settings?.chatbotWorkMode || 'auto') === mode
                                    ? 'bg-primary text-primary-foreground shadow-md'
                                    : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                                }`}
                              >
                                {mode}
                              </button>
                            ))}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            {(previewData.settings?.chatbotWorkMode || 'auto') === 'offline' && 'Offline: Chatbot runs purely offline (local model fallback only).'}
                            {(previewData.settings?.chatbotWorkMode || 'auto') === 'online' && 'Online: Chatbot strictly uses RAG embeddings. No local fallback if it fails.'}
                            {(previewData.settings?.chatbotWorkMode || 'auto') === 'auto' && 'Auto (Recommended): Chatbot queries RAG embeddings first, falling back to local model if API is offline.'}
                          </p>
                        </div>

                        {/* Max Completion Tokens Input */}
                        <div className="space-y-2">
                          <div className="flex justify-between items-center">
                            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Max Completion Tokens</label>
                            <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md tabular-nums">
                              {previewData.settings?.chatbotMaxTokens || 800} tokens
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min="50"
                              max="4000"
                              step="50"
                              value={previewData.settings?.chatbotMaxTokens || 800}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                const updated = { ...previewData.settings, chatbotMaxTokens: val };
                                updateLiveSection('settings', updated);
                                updatePreviewSection('settings', updated);
                              }}
                              className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                            />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Controls the max_completion_tokens (max_tokens) parameter sent during RAG answer generation. Higher values support longer answers but consume more API credits.
                          </p>
                        </div>

                        {/* Quick Provider Presets */}
                        <div className="space-y-2 pt-2 border-t border-border/20">
                          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                            Quick Provider Switcher
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              { label: 'Server .env', note: 'Use env default', model: '', baseUrl: '' },
                              { label: 'Groq 8B', note: '~150ms ultra-fast', model: 'llama-3.1-8b-instant', baseUrl: 'https://api.groq.com/openai/v1' },
                              { label: 'Groq 70B', note: 'Smart + fast', model: 'llama-3.3-70b-versatile', baseUrl: 'https://api.groq.com/openai/v1' },
                              { label: 'OpenAI', note: 'GPT-4.1 Nano', model: 'gpt-4.1-nano', baseUrl: 'https://api.openai.com/v1' },
                            ].map((prov) => {
                              const curModel = previewData.settings?.chatbotModel || '';
                              const curUrl = previewData.settings?.chatbotBaseUrl || '';
                              const active = curModel === prov.model && curUrl === prov.baseUrl;
                              return (
                                <button
                                  key={prov.label}
                                  type="button"
                                  onClick={() => {
                                    const updated = {
                                      ...previewData.settings,
                                      chatbotModel: prov.model,
                                      chatbotBaseUrl: prov.baseUrl,
                                    };
                                    updateLiveSection('settings', updated);
                                    updatePreviewSection('settings', updated);
                                  }}
                                  className={`p-2 rounded-lg border text-left transition-colors ${
                                    active
                                      ? 'border-primary bg-primary/10 text-foreground'
                                      : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-foreground/30'
                                  }`}
                                >
                                  <div className="text-xs font-semibold truncate">{prov.label}</div>
                                  <div className="text-[10px] opacity-80 truncate">{prov.note}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Custom Model Settings */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/20">
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Chatbot Model</label>
                            <input
                              type="text"
                              value={previewData.settings?.chatbotModel || ''}
                              onChange={(e) => {
                                const updated = { ...previewData.settings, chatbotModel: e.target.value };
                                updateLiveSection('settings', updated);
                                updatePreviewSection('settings', updated);
                              }}
                              placeholder="Leave blank to use .env (e.g., llama-3.1-8b-instant)"
                              className="w-full bg-muted/20 border border-border/50 rounded-xl px-3 py-2.5 text-xs font-semibold focus:outline-none focus:border-primary/50 text-foreground placeholder:text-muted-foreground/50 transition-colors"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Base URL Override</label>
                            <input
                              type="text"
                              value={previewData.settings?.chatbotBaseUrl || ''}
                              onChange={(e) => {
                                const updated = { ...previewData.settings, chatbotBaseUrl: e.target.value };
                                updateLiveSection('settings', updated);
                                updatePreviewSection('settings', updated);
                              }}
                              placeholder="Leave blank to use .env (e.g., https://api.groq.com/openai/v1)"
                              className="w-full bg-muted/20 border border-border/50 rounded-xl px-3 py-2.5 text-xs font-semibold focus:outline-none focus:border-primary/50 text-foreground placeholder:text-muted-foreground/50 transition-colors"
                            />
                          </div>
                        </div>

                        <div className="p-3.5 bg-secondary/40 border border-border rounded-lg flex items-start gap-2.5">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary shrink-0 mt-0.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                          <p className="text-[11px] text-muted-foreground leading-normal">
                            <strong className="text-foreground">Universal Server-Side RAG (/api/chat):</strong> Set <code className="bg-muted px-1 rounded">AI_API_KEY</code> and <code className="bg-muted px-1 rounded">AI_MODEL</code> (plus optional <code className="bg-muted px-1 rounded">AI_BASE_URL</code> — auto-detected for Groq <code className="bg-muted px-1 rounded">gsk_</code>, OpenRouter <code className="bg-muted px-1 rounded">sk-or-</code>, Gemini <code className="bg-muted px-1 rounded">AIza</code>, or OpenAI <code className="bg-muted px-1 rounded">sk-</code>) in <code className="bg-muted px-1 rounded">.env</code> / Vercel Environment Variables. Leaving Model &amp; Base URL blank here uses your server config automatically.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── Intro & Transitions ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <IntroSettingsPanel
                      settings={previewData.settings || {}}
                      onUpdate={(updated) => updatePreviewSection('settings', updated)}
                    />
                  </div>

                  {/* ── Design Studio ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <DesignStudioPanel
                      settings={previewData.settings || {}}
                      onUpdate={(updated) => updatePreviewSection('settings', updated)}
                      onResetDesignDefaults={handleResetEditorialDefaults}
                    />
                  </div>

                  {/* ── Appearance & Typography ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleGroup('settings_aesthetics')}
                      aria-expanded={openGroups.settings_aesthetics}
                      className="w-full flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors text-left"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2.5">
                        <Type size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
                        Appearance &amp; Typography
                      </h3>
                      <ChevronDown size={15} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${openGroups.settings_aesthetics ? 'rotate-180' : ''}`} />
                    </button>
                    {openGroups.settings_aesthetics && (
                      <div className="px-4 pb-4 border-t border-border pt-4 space-y-5">
                        {errorMsg && <div className="bg-destructive/10 text-destructive border border-destructive/20 rounded-lg p-3 text-sm">{errorMsg}</div>}

                        {/* Accent Color Presets + Custom Picker */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                              Primary Accent Color
                            </label>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-foreground">
                                {previewData.settings?.themePrimaryColor || activePresetDefaults.accentColor}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {([
                              {
                                label: `${activePresetDefaults.accentLabel} (Default)`,
                                hex: activePresetDefaults.accentColor,
                              },
                              { label: 'Emerald', hex: '#10b981' },
                              { label: 'Cobalt', hex: '#2563eb' },
                              { label: 'Amber', hex: '#d97706' },
                              { label: 'Crimson', hex: '#e11d48' },
                              { label: 'Teal', hex: '#0d9488' },
                            ].filter(
                              (item, index, arr) =>
                                arr.findIndex(
                                  (candidate) =>
                                    candidate.hex.toLowerCase() === item.hex.toLowerCase()
                                ) === index
                            )).map((preset) => {
                              const currentHex = (
                                previewData.settings?.themePrimaryColor ||
                                activePresetDefaults.accentColor
                              ).toLowerCase();
                              const isSelected = currentHex === preset.hex.toLowerCase();
                              return (
                                <button
                                  key={preset.hex}
                                  type="button"
                                  onClick={() => {
                                    const updated = {
                                      ...previewData.settings,
                                      themePrimaryColor: preset.hex,
                                      themeAccentColor: preset.hex,
                                    };
                                    updatePreviewSection('settings', updated);
                                  }}
                                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                                    isSelected
                                      ? 'border-primary bg-primary/10 text-foreground'
                                      : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-foreground/30'
                                  }`}
                                >
                                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: preset.hex }} />
                                  {preset.label}
                                </button>
                              );
                            })}
                            <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-border bg-background text-xs font-mono text-muted-foreground cursor-pointer hover:border-foreground/30">
                              <input
                                type="color"
                                value={previewData.settings?.themePrimaryColor || activePresetDefaults.accentColor}
                                onChange={(e) => {
                                  const updated = {
                                    ...previewData.settings,
                                    themePrimaryColor: e.target.value,
                                    themeAccentColor: e.target.value,
                                  };
                                  updatePreviewSection('settings', updated);
                                }}
                                className="w-4 h-4 rounded border-0 bg-transparent p-0 cursor-pointer"
                              />
                              Custom
                            </label>
                          </div>
                        </div>

                        {/* Heading Font Picker */}
                        <div className="space-y-2">
                          <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground block">
                            Heading Display Font
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {([
                              { name: activePresetDefaults.fontFamily, note: 'Preset Default' },
                              { name: 'Plus Jakarta Sans', note: 'Craft Sans' },
                              { name: 'Instrument Serif', note: 'Editorial Serif' },
                              { name: 'Inter', note: 'Neutral Swiss' },
                              { name: 'Space Grotesk', note: 'Technical Geometric' },
                              { name: 'Cormorant Garamond', note: 'Classic Press' },
                            ].filter(
                              (font, index, arr) =>
                                arr.findIndex((c) => c.name === font.name) === index
                            )).map((font) => {
                              const activeFont =
                                previewData.settings?.themeFontFamily ||
                                activePresetDefaults.fontFamily;
                              const isSelected = activeFont === font.name;
                              return (
                                <button
                                  key={font.name}
                                  type="button"
                                  onClick={() => {
                                    const updated = { ...previewData.settings, themeFontFamily: font.name };
                                    updatePreviewSection('settings', updated);
                                  }}
                                  className={`p-2.5 rounded-md border text-left transition-colors ${
                                    isSelected
                                      ? 'border-primary bg-primary/10 text-foreground'
                                      : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-foreground/30'
                                  }`}
                                >
                                  <div className="text-xs font-semibold truncate">{font.name}</div>
                                  <div className="text-[10px] text-muted-foreground mt-0.5">{font.note}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
                          <span className="text-[11px] text-muted-foreground">
                            Applies cleanly on top of the active theme preset.
                          </span>
                          <button
                            type="button"
                            onClick={handleResetAppearanceToPresetDefault}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-secondary/60 hover:bg-secondary text-xs font-medium text-foreground transition-colors shrink-0"
                          >
                            <RotateCcw size={12} aria-hidden="true" />
                            Reset to Default
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── Portfolio Health & Server Readiness ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleGroup('settings_health')}
                      aria-expanded={openGroups.settings_health}
                      className="w-full flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors text-left"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2.5">
                        <HeartPulse size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
                        Portfolio Health &amp; Readiness
                      </h3>
                      <ChevronDown size={15} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${openGroups.settings_health ? 'rotate-180' : ''}`} />
                    </button>
                    {openGroups.settings_health && (
                      <div className="px-4 pb-4 border-t border-border pt-4">
                        <PortfolioHealthCheckPanel previewData={previewData} />
                      </div>
                    )}
                  </div>

                  {/* ── Backup & Buyer Clean-Slate Toolkit ── */}
                  <div className="border border-border bg-card rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleGroup('settings_backup')}
                      aria-expanded={openGroups.settings_backup}
                      className="w-full flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors text-left"
                    >
                      <h3 className="text-sm font-bold flex items-center gap-2.5">
                        <Archive size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
                        Backup &amp; Starter Reset
                      </h3>
                      <ChevronDown size={15} className={`text-muted-foreground shrink-0 transition-transform duration-200 ${openGroups.settings_backup ? 'rotate-180' : ''}`} />
                    </button>
                    {openGroups.settings_backup && (
                      <div className="px-4 pb-4 border-t border-border pt-4">
                        <PortfolioBackupAndStarterPanel
                          previewData={previewData}
                          onImportBundle={(imported) => {
                            const keys: Array<keyof PortfolioData> = [
                              'hero',
                              'personal',
                              'about',
                              'stats',
                              'skills',
                              'techStack',
                              'services',
                              'education',
                              'experience',
                              'resume',
                              'settings',
                              'projects',
                              'blog',
                            ];
                            for (const k of keys) {
                              if (imported[k] !== undefined) {
                                updatePreviewSection(String(k), imported[k]);
                              }
                            }
                          }}
                          onWipeStarterData={() => {
                            updatePreviewSection('blog', []);
                            updatePreviewSection('projects', []);
                            updatePreviewSection('education', []);
                            updatePreviewSection('experience', []);
                            updatePreviewSection('about', {
                              ...(previewData.about || {}),
                              certifications: [],
                            });
                            updatePreviewSection('resume', { url: '', categories: [] });
                            updatePreviewSection('stats', { projectsCount: 0, experienceCount: 0 });
                          }}
                        />
                      </div>
                    )}
                  </div>

                  </div>

                  {/* Unified Sticky Settings Save Bar */}
                  <div className="px-4 sm:px-5 py-3 border-t border-border bg-card/90 backdrop-blur shrink-0 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-mono text-muted-foreground">
                        <span
                          className={`size-2 rounded-full ${hasSettingsChanges ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`}
                          aria-hidden="true"
                        />
                        {hasSettingsChanges ? 'Unsaved settings' : 'Settings synced'}
                      </span>
                      <button
                        type="button"
                        onClick={handleResetEditorialDefaults}
                        className="text-xs font-mono text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors"
                      >
                        Reset defaults
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMobilePreviewSheet(true)}
                        className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border bg-background text-xs font-medium text-foreground hover:bg-secondary/60 transition-colors"
                      >
                        <Eye size={12} aria-hidden="true" />
                        Preview
                      </button>
                    </div>
                    {renderSettingsSaveActions()}
                  </div>
                </div>

                {showMobilePreviewSheet && (
                  <div
                    className="lg:hidden fixed inset-0 z-[95] bg-background/85 backdrop-blur-sm p-4 flex items-center justify-center"
                    onClick={() => setShowMobilePreviewSheet(false)}
                  >
                    <div
                      className="w-full max-w-sm max-h-[85dvh] overflow-y-auto rounded-xl border border-border bg-card p-4 space-y-3.5 shadow-2xl"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Live Preview</h4>
                        <button
                          type="button"
                          onClick={() => setShowMobilePreviewSheet(false)}
                          aria-label="Close mobile preview"
                          className="p-1 text-muted-foreground hover:text-foreground rounded"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <IntroPreviewCard settings={previewData.settings || {}} isDark={isDark} />
                      <SiteAppearancePreviewCard settings={previewData.settings || {}} isDark={isDark} />
                    </div>
                  </div>
                )}

                {/* Right Side: Live Preview Simulator */}
                <div className="hidden lg:flex w-[320px] shrink-0 border-l border-border bg-secondary/20 p-4 pb-6 flex-col overflow-y-auto space-y-3.5">
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Live Preview</h4>
                    <p className="text-[11px] text-muted-foreground">Editorial curtain, accent color, and typography reflected in real time.</p>
                  </div>

                  {/* Intro Preview Card */}
                  <IntroPreviewCard settings={previewData.settings || {}} isDark={isDark} />

                  {/* Site Appearance Preview */}
                  <SiteAppearancePreviewCard settings={previewData.settings || {}} isDark={isDark} />
                </div>
              </div>
            )}

            {activeTab === 'logs' && (
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="flex items-center justify-between p-4 sm:p-6 border-b border-border/40 shrink-0 gap-2">
                  <div className="flex items-center gap-2">
                    <ScrollText size={18} className="text-primary" />
                    <h3 className="text-lg font-bold">Audit Logs</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {auditLogs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const dump = auditLogs
                            .map((l) =>
                              `[${l.timestamp}] [${l.status.toUpperCase()}] ${l.action}: ${l.message}${
                                l.metadata ? `\n${JSON.stringify(l.metadata, null, 2)}` : ''
                              }`
                            )
                            .join('\n\n');
                          void handleCopyAuditText(dump, 'all');
                        }}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1 rounded-md border border-border/50 bg-background/70 hover:bg-secondary/60"
                      >
                        {copiedLogId === 'all' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                        {copiedLogId === 'all' ? 'Copied' : 'Copy All'}
                      </button>
                    )}
                    <button
                      onClick={clearLogs}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors px-2 py-1 rounded-md hover:bg-destructive/5"
                    >
                      <ListRestart size={14} />
                      Clear History
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2 bg-muted/5">
                  {auditLogs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-40 text-muted-foreground/40">
                      <ScrollText size={32} className="mb-2 opacity-20" />
                      <p className="text-sm">No activity logs recorded yet.</p>
                    </div>
                  ) : (
                    auditLogs.map(log => (
                      <div key={log.id} className="group p-3 rounded-lg border border-border/30 bg-background/50 flex gap-4 text-[11px] font-mono leading-relaxed transition-all hover:border-primary/20 hover:bg-background shadow-sm">
                        <div className="text-muted-foreground/60 w-16 shrink-0 pt-0.5">{log.timestamp}</div>
                        <div className="flex-1 flex flex-col gap-1">
                          <div className="flex items-center justify-between">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${log.status === 'success' ? 'bg-green-500/10 text-green-600' :
                                log.status === 'error' ? 'bg-red-500/10 text-red-600' :
                                  'bg-blue-500/10 text-blue-600'
                              }`}>
                              {log.action}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-muted-foreground/40 group-hover:opacity-100 opacity-0 transition-opacity">ID: {log.id}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const entryText = `[${log.timestamp}] [${log.status.toUpperCase()}] ${log.action}: ${log.message}${
                                    log.metadata ? `\n${JSON.stringify(log.metadata, null, 2)}` : ''
                                  }`;
                                  void handleCopyAuditText(entryText, log.id);
                                }}
                                aria-label="Copy log entry"
                                title="Copy log"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border/50 bg-background text-[10px] text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
                              >
                                {copiedLogId === log.id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                                {copiedLogId === log.id ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </div>
                          <div className="text-foreground/80">{log.message}</div>
                          {log.metadata && (
                            <details className="mt-1.5" open={log.metadata?.type === 'validation_error' || log.metadata?.type === 'syntax_error'}>
                              <summary className="text-[9px] cursor-pointer text-primary/60 hover:text-primary select-none">
                                {log.metadata?.type === 'validation_error'
                                  ? `▼ ${log.metadata.errorCount || log.metadata.errors?.length || 0} validation issue(s) — click to collapse`
                                  : log.metadata?.type === 'syntax_error'
                                  ? `▼ JSON Syntax Error — click to collapse`
                                  : '▶ View Metadata'}
                              </summary>

                              {/* Rich renderer for validation errors */}
                              {log.metadata?.type === 'validation_error' ? (
                                <div className="mt-2 rounded-lg border border-red-500/20 bg-red-500/5 overflow-hidden">
                                  {/* Header row */}
                                  <div className="flex items-center gap-2 px-3 py-2 border-b border-red-500/20 bg-red-500/10">
                                    <span className="text-[9px] font-black text-red-500 uppercase tracking-wider">Section:</span>
                                    <span className="text-[9px] text-foreground font-mono font-bold">{log.metadata.section || 'N/A'}</span>
                                    {log.metadata.source && (
                                      <span className="text-[9px] text-muted-foreground/60 font-mono">({log.metadata.source})</span>
                                    )}
                                    <span className="ml-auto text-[9px] text-red-400/70 font-mono">{log.metadata.file || ''}</span>
                                  </div>
                                  {/* Error rows */}
                                  <div className="divide-y divide-red-500/10">
                                    {log.metadata.errors?.map((err: { field: string; message: string }, i: number) => (
                                      <div key={i} className="flex items-start gap-2 px-3 py-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 mt-1.5" />
                                        <div className="flex-1 min-w-0 text-[10px]">
                                          <span className="text-[10px] font-bold text-red-400 font-mono break-all">{err.field}</span>
                                          <span className="text-[10px] text-muted-foreground ml-1.5">— {err.message}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                  {/* Tip footer */}
                                  {log.metadata.tip && (
                                    <div className="px-3 py-1.5 border-t border-red-500/10 bg-muted/10">
                                      <p className="text-[9px] text-muted-foreground/70">💡 {log.metadata.tip}</p>
                                    </div>
                                  )}
                                </div>
                              ) : log.metadata?.type === 'syntax_error' ? (
                                <div className="mt-2 rounded-lg border border-red-500/20 bg-red-500/5 overflow-hidden">
                                  {/* Header row */}
                                  <div className="flex items-center gap-2 px-3 py-2 border-b border-red-500/20 bg-red-500/10">
                                    <span className="text-[9px] font-black text-red-500 uppercase tracking-wider">JSON Syntax Error:</span>
                                    <span className="text-[9px] text-foreground font-mono font-bold">{log.metadata.source ? `Source: ${log.metadata.source}` : 'Syntax Error'}</span>
                                  </div>
                                  {/* Error details */}
                                  <div className="p-3 space-y-2">
                                    <p className="text-[10px] text-red-400 font-mono leading-relaxed font-semibold">{log.metadata.error}</p>
                                    {log.metadata.textSnippet && (
                                      <div className="mt-2">
                                        <span className="text-[9px] text-muted-foreground/60 font-semibold block mb-1">Pasted/Edited JSON snippet:</span>
                                        <pre className="text-[9px] p-2 bg-black/40 border border-border/20 rounded-md overflow-x-auto text-muted-foreground/90 select-text whitespace-pre-wrap leading-relaxed max-h-36 font-mono scrollbar-thin">
                                          {log.metadata.textSnippet}
                                        </pre>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ) : log.metadata?.errorStack || log.metadata?.componentStack ? (
                                <div className="mt-2 rounded-lg border border-destructive/20 bg-destructive/5 overflow-hidden text-left font-mono text-[9px] text-muted-foreground leading-normal">
                                  <div className="flex items-center gap-2 px-3 py-2 border-b border-destructive/20 bg-destructive/10">
                                    <span className="text-[9px] font-black text-destructive uppercase tracking-wider">Crash Trace:</span>
                                    <span className="text-[9px] text-foreground font-bold">{log.metadata.errorName || 'Error'}</span>
                                  </div>
                                  <div className="p-3 whitespace-pre-wrap overflow-x-auto max-h-56 select-text space-y-2.5">
                                    {log.metadata.errorMessage && (
                                      <div className="text-foreground font-semibold text-[10px]">{log.metadata.errorMessage}</div>
                                    )}
                                    {log.metadata.errorStack && (
                                      <div>
                                        <span className="text-foreground/80 font-bold block mb-1">Stack Trace:</span>
                                        {log.metadata.errorStack}
                                      </div>
                                    )}
                                    {log.metadata.componentStack && (
                                      <div>
                                        <span className="text-foreground/80 font-bold block mb-1">Component Stack:</span>
                                        {log.metadata.componentStack}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                /* Fallback: raw JSON for other metadata types */
                                <pre className="mt-2 p-2 rounded bg-muted/50 border border-border/20 overflow-x-auto text-[9px]">
                                  {JSON.stringify(log.metadata, null, 2)}
                                </pre>
                              )}
                            </details>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
            </ErrorBoundary>
          </div>
        </div>
      )}
    </DashboardPanel>
  );
};
