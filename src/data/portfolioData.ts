/// <reference path="../vite-env.d.ts" />
import rawData from "./portfolio.yaml?raw";
import rawProjects from "./projects.yaml?raw";
import rawBlog from "./blog.yaml?raw";
import YAML from "yaml";
import { githubConfig } from "../config/index.js";

export interface CloudinaryMedia {
  secureUrl: string;
  publicId: string;
  resourceType: "image" | "video" | "raw";
}

export type ProfileImage = CloudinaryMedia | {
  type: "local" | "url";
  value: string;
  position: "left" | "right" | "center";
  objectPosition?: string;
} | string;

export interface CTA {
  label: string;
  link: string;
}

export interface Education {
  degree: string;
  institution: string;
  year: string;
  description?: string;
}

export interface Experience {
  title: string;
  company: string;
  duration: string;
  description: string;
}

export interface SkillCategory {
  title: string;
  items: string[];
}

export interface Service {
  title: string;
  description: string;
  icon?: string;
}

export interface ProjectMedia {
  secureUrl?: string;
  publicId?: string;
  resourceType?: "image" | "video" | "raw";
  type?: "image" | "video";
  url?: string;
  caption?: string;
}

export interface Project {
  id: number;
  title: string;
  category: string[];
  description: string;
  tech: string[];
  github: string;
  live: string;
  featured: boolean;
  impact: string;
  domain?: string;
  architectureImage?: string;
  media?: ProjectMedia[];
  howItWorks?: string;
  resources?: { label: string; url: string }[];
  problem_statement?: string;
  business_problem?: string;
  learning_outcomes?: string[];
  architecture?: string;
  objectives?: string[];
  success_criteria?: string[];
  data_sources?: string[];
  data_volume?: string;
  class_distribution?: string | string[] | Record<string, string | number>;
  target_variable?: string;
  features?: string[];
  model_inputs?: string[];
  model_outputs?: string[];
  preprocessing?: string[];
  feature_engineering?: string[];
  modeling?: string[];
  hyperparameters?: string[];
  evaluation_metrics?: string[];
  validation_strategy?: string;
  explainability?: string;
  training_environment?: string | string[];
  deployment?: string;
  inference_pipeline?: string | string[];
  monitoring?: string | string[];
  versioning?: string | string[];
  risks?: string[];
  ethics?: string[];
  privacy?: string[];
  known_limitations?: string[];
  future_improvements?: string[];
  open_resources?: { label: string; url: string }[];
  metrics?: Record<string, string | number>;
  knowledge_overrides?: Array<{
    id: string;
    [key: string]: any;
  }>;
}

export type ThemePreset =
  | 'editorial'
  | 'hand-drawn'
  | 'print-editorial'
  | 'observatory'
  | 'kilnwave'
  | 'neobrutal'
  | 'softly'
  | 'obsidian-lime'
  | 'super-editorial';
export type HeroLayout = 'editorial' | 'blob-reveal' | 'poster-parallax';
export type HeroBackgroundEffect =
  | 'none'
  | 'liquid-ether'
  | 'lightning'
  | 'tubes'
  | 'contour'
  | 'kilnwave-ribbons';
export type ProjectsLayout = 'grid' | 'stacking-cards' | 'horizontal-rail';
export type TimelineLayout = 'rows' | 'dock-magnifier' | 'observatory-starfield';
export type AboutLayout = 'editorial' | 'clip-manifesto';
export type CursorEffect = 'none' | 'ribbons';

export interface Settings {
  [key: string]: unknown;
  ropeLightColors?: string[];
  ropeLightSpeed?: number;
  ropeLightThickness?: number;
  ropeLightGlowIntensity?: number;
  sharpLightSpeed?: number;

  // Independent dark and light mode wash settings
  ropeLightColorsLight?: string[];
  ropeLightColorsDark?: string[];
  ropeLightSpeedLight?: number;
  ropeLightSpeedDark?: number;
  ropeLightThicknessLight?: number;
  ropeLightThicknessDark?: number;
  ropeLightGlowIntensityLight?: number;
  ropeLightGlowIntensityDark?: number;

  ropeLightColorLight?: string;
  ropeLightColorDark?: string;
  ropeLightAccentLight?: string;
  ropeLightAccentDark?: string;

  // Sharp line edge light controls for dark and light mode
  sharpLightColorsLight?: string[];
  sharpLightColorsDark?: string[];
  sharpLightThicknessLight?: number;
  sharpLightThicknessDark?: number;
  sharpLightThickness?: number;
  sharpLightColors?: string[];
  sharpLightSpeedLight?: number;
  sharpLightSpeedDark?: number;

  textHoverColors?: string[];
  textTransitionSpeed?: string;
  textLeaveSpeed?: string;
  textAnimationSpeed?: string;
  textBaseOpacity?: number;
  textGlowIntensity?: number;
  themePrimaryColor?: string;
  themeBackgroundColor?: string;
  themeAccentColor?: string;
  themeFontFamily?: string;
  customCursorEnabled?: boolean;
  edgeLightsEnabled?: boolean;
  smoothScrollEnabled?: boolean;
  chatbotWorkMode?: 'offline' | 'online' | 'auto';
  chatbotMaxTokens?: number;
  chatbotModel?: string;
  chatbotBaseUrl?: string;

  // Intro / Transition Settings
  introEnabled?: boolean;
  introStyle?: 'namaste' | 'pulse' | 'academic' | 'terminal' | 'minimal' | 'creative';
  introPrimaryText?: string;
  introSubtitle?: string;
  introTagline?: string;
  introColors?: string[];
  introDuration?: number;

  // Design Studio & Visual Preset Settings
  themePreset?: ThemePreset;
  themeAutoSwapEnabled?: boolean;
  themeAutoSwapDays?: number;
  themeAutoSwapAnchor?: string;
  heroLayout?: HeroLayout;
  heroBackgroundEffect?: HeroBackgroundEffect;
  heroSecondaryImage?: string;
  projectsLayout?: ProjectsLayout;
  timelineLayout?: TimelineLayout;
  aboutLayout?: AboutLayout;
  cursorEffect?: CursorEffect;
  filmGrainEnabled?: boolean;
  effectIntensity?: number;
}

export interface PortfolioData {
  home?: {
    featuredProjectsCount?: number;
    featuredProjectIds?: number[];
  };
  settings?: Settings;
  personal: {
    name: string;
    title: string;
    email: string;
    phone: string;
    linkedin: string;
    github: string;
    location: string;
    profileImage: ProfileImage;
  };
  hero: {
    headline: string[];
    description: string;
    ctas: CTA[];
  };
  stats: {
    projectsCount: number;
    experienceCount: number;
  };
  about: {
    description: string;
    certifications: string[];
  };
  education: Education[];
  experience: Experience[];
  skills: {
    categories: SkillCategory[];
  };
  techStack: {
    featured: string[];
    all: string[];
    connections?: string[][];
  };
  services: Service[];
  projects: Project[];
  blog: any[];
  resume?: {
    url?: string;
    categories?: {
      name: string;
      url: string;
      visible: boolean;
    }[];
  };
}

let parsedData: Partial<PortfolioData> = {};
let parsedProjects: { projects: Project[] } = { projects: [] };
let parsedBlog: { blog: any[] } = { blog: [] };

try {
  parsedData = YAML.parse(rawData);
} catch (error) {
  console.error("Failed to parse portfolio.yaml. Ensure the YAML syntax is correct. Using safe fallback.", error);
  parsedData = { skills: { categories: [] }, techStack: { featured: [], all: [] } } as any;
}

try {
  parsedProjects = YAML.parse(rawProjects);
} catch (error) {
  console.error("Failed to parse projects.yaml. Ensure the YAML syntax is correct. Using safe fallback.", error);
  parsedProjects = { projects: [] };
}
try {
  parsedBlog = YAML.parse(rawBlog);
} catch (error) {
  console.error("Failed to parse blog.yaml. Ensure the YAML syntax is correct. Using safe fallback.", error);
  parsedBlog = { blog: [] };
}

// Fixed logic for sorting projects
const projects = (parsedProjects?.projects || []).slice();
projects.sort((a, b) => (b.id || 0) - (a.id || 0));

export const LIGHT_DEFAULTS = {
  ropeLightColors: ["#eab30866", "#67e8f966", "#6366f166", "#a855f766"],
  ropeLightSpeed: 12.0,
  ropeLightThickness: 1.5,
  ropeLightGlowIntensity: 3.0,
  ropeLightColorsLight: ["#fde68a44", "#93c5fd44", "#67e8f944"],
  ropeLightColorsDark: ["#eab30866", "#67e8f966", "#6366f166", "#a855f766"],
  ropeLightSpeedLight: 12.0,
  ropeLightSpeedDark: 12.0,
  ropeLightThicknessLight: 1.5,
  ropeLightThicknessDark: 1.5,
  ropeLightGlowIntensityLight: 3.0,
  ropeLightGlowIntensityDark: 3.0,
  ropeLightColorLight: "#fde68a44",
  ropeLightColorDark: "#a1620744",
  sharpLightColorsDark: ["#facc1544", "#93c5fd44", "#67e8f944"],
  sharpLightThicknessDark: 1.5,
  sharpLightColorsLight: ["#facc1533", "#93c5fd33"],
  sharpLightThicknessLight: 1.5,
  sharpLightSpeed: 12.0,
  sharpLightSpeedDark: 12.0,
  sharpLightSpeedLight: 12.0,
};

export const THEME_PRESET_DEFAULTS: Record<
  ThemePreset,
  { accentColor: string; accentLabel: string; fontFamily: string }
> = {
  editorial: {
    accentColor: '#10b981',
    accentLabel: 'Emerald',
    fontFamily: 'Plus Jakarta Sans',
  },
  'hand-drawn': {
    accentColor: '#FF4D4D',
    accentLabel: 'Marker Red',
    fontFamily: 'Kalam',
  },
  'print-editorial': {
    accentColor: '#EF463C',
    accentLabel: 'Crimson',
    fontFamily: 'Anton',
  },
  observatory: {
    accentColor: '#C64A32',
    accentLabel: 'Coral',
    fontFamily: 'Archivo',
  },
  kilnwave: {
    accentColor: '#6366F1',
    accentLabel: 'Indigo',
    fontFamily: 'Inter',
  },
  neobrutal: {
    accentColor: '#171E19',
    accentLabel: 'Ink',
    fontFamily: 'Space Grotesk',
  },
  softly: {
    accentColor: '#E57A73',
    accentLabel: 'Peach Coral',
    fontFamily: 'Outfit',
  },
  'obsidian-lime': {
    accentColor: '#CCFF00',
    accentLabel: 'Neon Lime',
    fontFamily: 'Space Grotesk',
  },
  'super-editorial': {
    accentColor: '#E4A4BD',
    accentLabel: 'Dusty Rose',
    fontFamily: 'League Spartan',
  },
};

export const THEME_PRESET_ORDER: readonly ThemePreset[] = [
  'editorial',
  'hand-drawn',
  'print-editorial',
  'observatory',
  'kilnwave',
  'neobrutal',
  'softly',
  'obsidian-lime',
  'super-editorial',
];

const MS_PER_DAY = 86_400_000;

export function normalizeThemePreset(raw?: string | null): ThemePreset {
  if (
    raw === 'hand-drawn' ||
    raw === 'print-editorial' ||
    raw === 'observatory' ||
    raw === 'kilnwave' ||
    raw === 'neobrutal' ||
    raw === 'softly' ||
    raw === 'obsidian-lime' ||
    raw === 'super-editorial'
  ) {
    return raw;
  }
  return 'editorial';
}

export function formatAutoSwapCountdown(remainingMs: number | null): string {
  if (remainingMs === null || !Number.isFinite(remainingMs)) return '--';
  if (remainingMs <= 0) return 'Swapping now...';

  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  if (hours > 0) {
    return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${minutes}m ${pad(seconds)}s`;
}

export function formatAutoSwapDateTime(timestampMs: number | null): string {
  if (timestampMs === null || !Number.isFinite(timestampMs)) return '--';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    return new Date(timestampMs).toLocaleString();
  }
}

export function resolveEffectiveThemeSettings(
  settings?: Partial<Settings> | null,
  nowMs: number = Date.now(),
): {
  preset: ThemePreset;
  basePreset: ThemePreset;
  nextPreset: ThemePreset;
  isAutoSwapped: boolean;
  intervalDays: number;
  lastSwapAtMs: number | null;
  nextSwapAtMs: number | null;
  remainingMs: number | null;
  elapsedPeriods: number;
  cycleProgressPercent: number;
  accentColor: string;
  fontFamily: string;
} {
  const basePreset = normalizeThemePreset(settings?.themePreset);
  const autoSwapEnabled = Boolean(settings?.themeAutoSwapEnabled);
  const parsedDays = Number(settings?.themeAutoSwapDays);
  const intervalDays = Number.isFinite(parsedDays)
    ? Math.max(1, Math.min(365, Math.round(parsedDays)))
    : 7;

  let activePreset: ThemePreset = basePreset;
  let nextPreset: ThemePreset =
    THEME_PRESET_ORDER[
      (Math.max(0, THEME_PRESET_ORDER.indexOf(basePreset)) + 1) %
        THEME_PRESET_ORDER.length
    ];
  let lastSwapAtMs: number | null = null;
  let nextSwapAtMs: number | null = null;
  let remainingMs: number | null = null;
  let elapsedPeriods = 0;
  let cycleProgressPercent = 0;

  if (autoSwapEnabled) {
    const periodMs = intervalDays * MS_PER_DAY;
    const rawAnchor = settings?.themeAutoSwapAnchor?.trim();
    const parsedAnchor = rawAnchor ? Date.parse(rawAnchor) : Number.NaN;
    const hasAnchor = Number.isFinite(parsedAnchor) && parsedAnchor > 0;
    const anchorOrigin = hasAnchor ? parsedAnchor : 0;
    elapsedPeriods = hasAnchor
      ? Math.max(0, Math.floor((nowMs - parsedAnchor) / periodMs))
      : Math.max(0, Math.floor(nowMs / periodMs));

    const baseIdx = Math.max(0, THEME_PRESET_ORDER.indexOf(basePreset));
    const activeIdx = (baseIdx + elapsedPeriods) % THEME_PRESET_ORDER.length;
    const nextIdx = (activeIdx + 1) % THEME_PRESET_ORDER.length;

    activePreset = THEME_PRESET_ORDER[activeIdx];
    nextPreset = THEME_PRESET_ORDER[nextIdx];
    lastSwapAtMs = anchorOrigin + elapsedPeriods * periodMs;
    nextSwapAtMs = anchorOrigin + (elapsedPeriods + 1) * periodMs;
    remainingMs = Math.max(0, nextSwapAtMs - nowMs);
    const elapsedInCycle = Math.max(0, Math.min(periodMs, nowMs - lastSwapAtMs));
    cycleProgressPercent = Math.round((elapsedInCycle / periodMs) * 100);
  }

  const isAutoSwapped = activePreset !== basePreset;
  const activeDefaults = THEME_PRESET_DEFAULTS[activePreset];

  const rawPrimary = settings?.themePrimaryColor?.trim();
  const accentColor =
    isAutoSwapped || !rawPrimary || rawPrimary.toLowerCase() === '#6366f1'
      ? activeDefaults.accentColor
      : rawPrimary;

  const rawFont = settings?.themeFontFamily?.trim();
  const fontFamily =
    isAutoSwapped || !rawFont || rawFont === 'Poppins'
      ? activeDefaults.fontFamily
      : rawFont;

  return {
    preset: activePreset,
    basePreset,
    nextPreset,
    isAutoSwapped,
    intervalDays,
    lastSwapAtMs,
    nextSwapAtMs,
    remainingMs,
    elapsedPeriods,
    cycleProgressPercent,
    accentColor,
    fontFamily,
  };
}

export const DESIGN_STUDIO_DEFAULTS: Required<Pick<
  Settings,
  | 'themePreset'
  | 'themeAutoSwapEnabled'
  | 'themeAutoSwapDays'
  | 'themeAutoSwapAnchor'
  | 'heroLayout'
  | 'heroBackgroundEffect'
  | 'heroSecondaryImage'
  | 'projectsLayout'
  | 'timelineLayout'
  | 'aboutLayout'
  | 'cursorEffect'
  | 'filmGrainEnabled'
  | 'effectIntensity'
>> = {
  themePreset: 'editorial',
  themeAutoSwapEnabled: false,
  themeAutoSwapDays: 7,
  themeAutoSwapAnchor: '',
  heroLayout: 'editorial',
  heroBackgroundEffect: 'none',
  heroSecondaryImage: '',
  projectsLayout: 'grid',
  timelineLayout: 'rows',
  aboutLayout: 'editorial',
  cursorEffect: 'none',
  filmGrainEnabled: false,
  effectIntensity: 0.55,
};

export const portfolioData: PortfolioData = {
  ...parsedData,
  settings: {
    ...LIGHT_DEFAULTS,
    ...DESIGN_STUDIO_DEFAULTS,
    ...(parsedData?.settings || {})
  },
  projects,
  blog: (parsedBlog?.blog || []).sort((a, b) => (b.id || 0) - (a.id || 0))
} as PortfolioData;

/**
 * PRODUCTION LIVE SYNC: 
 * Fetches the absolute latest YAML from GitHub Raw at runtime.
 * This allows "Instant" updates on the live site without waiting for a 3-minute Vercel build.
 */
export async function getLivePortfolioData(): Promise<PortfolioData> {
  if (typeof window === 'undefined') return portfolioData; // SSR fallback

  try {
    const RAW_BASE = githubConfig.getRawBaseUrl();
    const [pRes, sRes, bRes] = await Promise.all([
      fetch(`${RAW_BASE}/portfolio.yaml?t=${Date.now()}`),
      fetch(`${RAW_BASE}/projects.yaml?t=${Date.now()}`),
      fetch(`${RAW_BASE}/blog.yaml?t=${Date.now()}`)
    ]);

    if (!pRes.ok || !sRes.ok || !bRes.ok) throw new Error("GitHub fetch failed");

    const pYaml = await pRes.text();
    const sYaml = await sRes.text();
    const bYaml = await bRes.text();

    const pData = YAML.parse(pYaml);
    const sData = YAML.parse(sYaml);
    const bData = YAML.parse(bYaml);

    return {
      ...pData,
      settings: {
        ...LIGHT_DEFAULTS,
        ...DESIGN_STUDIO_DEFAULTS,
        ...(pData?.settings || {})
      },
      projects: (sData?.projects || []).sort((a: any, b: any) => (b.id || 0) - (a.id || 0)),
      blog: (bData?.blog || []).sort((a: any, b: any) => (b.id || 0) - (a.id || 0))
    } as PortfolioData;
  } catch (e) {
    console.warn("CMS: Live refresh failed, using build-time bundle.", e);
    return portfolioData;
  }
}

export const getFeaturedProjects = (data: PortfolioData): Project[] => {
  const config = data.home;
  const allProjects = data.projects || [];

  if (config?.featuredProjectIds && config.featuredProjectIds.length > 0) {
    return Array.from(new Set(config.featuredProjectIds))
      .map((id) => allProjects.find((p) => p.id === id))
      .filter((p): p is Project => p !== undefined);
  }

  const limit = (config?.featuredProjectsCount !== undefined && config.featuredProjectsCount >= 0)
    ? config.featuredProjectsCount
    : 3;

  return allProjects.filter((p) => p.featured).slice(0, limit);
};

export const getCategories = (projects: Project[]) => {
  const allCats = projects.flatMap((p) => (p.category || []).map(c => c.trim()).filter(Boolean));
  return ["All", ...Array.from(new Set(allCats))];
};

export const hasContent = (section: unknown[] | string | undefined | null) => {
  if (Array.isArray(section)) return section.length > 0;
  if (typeof section === "string") return section.trim().length > 0;
  return !!section;
};
