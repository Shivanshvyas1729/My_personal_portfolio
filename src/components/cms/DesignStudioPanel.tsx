import React, { useId, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Clock, Loader2, Palette, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useCloudinary } from '@/hooks/useCloudinary';
import { useEffectiveTheme } from '@/hooks/useEffectiveTheme';
import {
  DESIGN_STUDIO_DEFAULTS,
  THEME_PRESET_DEFAULTS,
  formatAutoSwapCountdown,
  formatAutoSwapDateTime,
  type AboutLayout,
  type CursorEffect,
  type HeroBackgroundEffect,
  type HeroLayout,
  type ProjectsLayout,
  type ThemePreset,
  type TimelineLayout,
} from '@/data/portfolioData';

export interface DesignStudioPanelProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onUpdate: (updated: Record<string, any>) => void;
  onResetDesignDefaults: () => void;
  children?: React.ReactNode;
}

interface ThemePresetMeta {
  id: ThemePreset;
  badge: string;
  title: string;
  fonts: string;
  contrastNote: string;
  swatches: readonly [string, string, string];
}

interface OptionItem<T extends string> {
  id: T;
  label: string;
  note: string;
}

const THEME_PRESETS: readonly ThemePresetMeta[] = [
  {
    id: 'editorial',
    badge: 'Editorial',
    title: 'Clean Craft',
    fonts: 'Plus Jakarta Sans · Inter',
    contrastNote: 'Balanced neutral ink with Emerald accent.',
    swatches: ['#0B0C0E', '#FBFBF9', '#10B981'],
  },
  {
    id: 'hand-drawn',
    badge: 'Hand-Drawn',
    title: 'Hand-Drawn Sketchbook',
    fonts: 'Kalam · Patrick Hand',
    contrastNote: 'Warm paper #fdfbf7 · Wobbly ink borders (light).',
    swatches: ['#FDFBF7', '#2D2D2D', '#FF4D4D'],
  },
  {
    id: 'print-editorial',
    badge: 'Print Editorial',
    title: 'Warm Print Editorial',
    fonts: 'Anton · Martian Mono',
    contrastNote: 'Bone #e7e2d8 / Espresso #241a12 · Crimson 0px grid.',
    swatches: ['#E7E2D8', '#241A12', '#EF463C'],
  },
  {
    id: 'observatory',
    badge: 'Observatory',
    title: 'Observatory & Sand',
    fonts: 'Archivo · IBM Plex Mono',
    contrastNote: 'Deep Navy #0B2030 / Warm Sand · Coral #C64A32.',
    swatches: ['#0B2030', '#EFDFC5', '#C64A32'],
  },
  {
    id: 'kilnwave',
    badge: 'Kilnwave Void',
    title: 'Kilnwave Generated Light',
    fonts: 'Inter 300 · JetBrains Mono',
    contrastNote: 'Near-black #0A0A0A · Hairlines & Indigo #6366F1 0px.',
    swatches: ['#0A0A0A', '#18181B', '#6366F1'],
  },
  {
    id: 'neobrutal',
    badge: 'Neo-Brutal',
    title: 'Neo-Brutalist Yellow',
    fonts: 'Space Grotesk · Heavy Ink',
    contrastNote: 'Yellow #FFE17C · Sage #B7C6C2 · 2px hard press shadows.',
    swatches: ['#FFE17C', '#171E19', '#B7C6C2'],
  },
  {
    id: 'softly',
    badge: 'Softly',
    title: 'Softly Analog Wellness',
    fonts: 'Outfit · Reenie Beanie',
    contrastNote: 'Alabaster #FDFCF8 · Sage & Coral Peach rounded pills.',
    swatches: ['#FDFCF8', '#E8EFE8', '#FFB7B2'],
  },
  {
    id: 'obsidian-lime',
    badge: 'Obsidian Lime',
    title: 'Obsidian & Lime Glass',
    fonts: 'Space Grotesk · JetBrains Mono',
    contrastNote: 'Obsidian #0C0C0C · 16px glass blur & Neon Lime #CCFF00.',
    swatches: ['#0C0C0C', '#1E1E1E', '#CCFF00'],
  },
  {
    id: 'super-editorial',
    badge: 'Super Editorial',
    title: 'Luxury Geometric Press',
    fonts: 'League Spartan · Dusty Rose',
    contrastNote: 'Ivory #FDF8F3 · Charcoal #262626 & Rose #E4A4BD.',
    swatches: ['#FDF8F3', '#262626', '#E4A4BD'],
  },
];

const HERO_LAYOUT_OPTIONS: readonly OptionItem<HeroLayout>[] = [
  { id: 'editorial', label: 'Editorial', note: 'Type-first asymmetric split' },
  { id: 'blob-reveal', label: 'Blob Reveal', note: 'Cursor-masked portrait reveal' },
  { id: 'poster-parallax', label: 'Poster Parallax', note: 'Framed scroll depth poster' },
];

const HERO_BG_EFFECT_OPTIONS: readonly OptionItem<HeroBackgroundEffect>[] = [
  { id: 'none', label: 'None', note: 'Clean solid canvas' },
  { id: 'liquid-ether', label: 'Liquid Ether', note: 'Fluid WebGL shader' },
  { id: 'lightning', label: 'Lightning', note: 'Plasma electric arc' },
  { id: 'tubes', label: 'Tubes', note: '3D neon splines' },
  { id: 'contour', label: 'Contour', note: '2D wave isolines' },
  { id: 'kilnwave-ribbons', label: 'Shader Ribbons', note: 'Additive sine light bands' },
];

const PROJECTS_LAYOUT_OPTIONS: readonly OptionItem<ProjectsLayout>[] = [
  { id: 'grid', label: 'Grid', note: 'Structured 2-column showcase' },
  { id: 'stacking-cards', label: 'Stacking Cards', note: 'Sticky layered deck' },
  { id: 'horizontal-rail', label: 'Horizontal Rail', note: 'Lateral scroll strip' },
];

const ABOUT_LAYOUT_OPTIONS: readonly OptionItem<AboutLayout>[] = [
  { id: 'editorial', label: 'Editorial', note: 'Split narrative & proof points' },
  { id: 'clip-manifesto', label: 'Clip Manifesto', note: 'Scroll-clipped statement band' },
];

const TIMELINE_LAYOUT_OPTIONS: readonly OptionItem<TimelineLayout>[] = [
  { id: 'rows', label: 'Rows', note: 'Chronological ledger rows' },
  { id: 'dock-magnifier', label: 'Dock Magnifier', note: 'Interactive scaling dock' },
  { id: 'observatory-starfield', label: 'Observatory Starfield', note: 'Orbital milestone field' },
];

const CURSOR_EFFECT_OPTIONS: readonly OptionItem<CursorEffect>[] = [
  { id: 'none', label: 'None', note: 'Native pointer only' },
  { id: 'ribbons', label: 'Ribbons', note: 'Trailing ink ribbon stroke' },
];

function resolveOption<T extends string>(
  raw: unknown,
  options: readonly { id: T }[],
  fallback: T,
): T {
  return typeof raw === 'string' && options.some((opt) => opt.id === raw)
    ? (raw as T)
    : fallback;
}

interface OptionButtonGridProps<T extends string> {
  legend: string;
  options: readonly OptionItem<T>[];
  value: T;
  onChange: (nextValue: T) => void;
  columnsClassName?: string;
}

function OptionButtonGrid<T extends string>({
  legend,
  options,
  value,
  onChange,
  columnsClassName = 'grid-cols-1 sm:grid-cols-3',
}: OptionButtonGridProps<T>) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
        {legend}
      </legend>
      <div className={cn('grid gap-2', columnsClassName)}>
        {options.map((opt) => {
          const isSelected = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChange(opt.id)}
              className={cn(
                'p-2.5 rounded-md border text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-foreground/30',
              )}
            >
              <div className="text-xs font-semibold truncate">{opt.label}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                {opt.note}
              </div>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export const DesignStudioPanel: React.FC<DesignStudioPanelProps> = ({
  settings,
  onUpdate,
  onResetDesignDefaults,
  children,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const panelId = useId();
  const secondaryImgId = useId();
  const secondaryImgHintId = useId();
  const secondaryFileInputRef = useRef<HTMLInputElement | null>(null);
  const { uploadMedia, isUploading, progress } = useCloudinary();
  const bgWarningId = useId();
  const filmGrainId = useId();
  const intensityId = useId();
  const intensityHintId = useId();
  const autoSwapDaysId = useId();

  const autoSwapEnabled = Boolean(settings.themeAutoSwapEnabled);
  const effectiveTheme = useEffectiveTheme(settings, {
    liveCountdown: isOpen && autoSwapEnabled,
  });
  const autoSwapDays = effectiveTheme.intervalDays;
  const activeAutoPresetMeta =
    THEME_PRESETS.find((preset) => preset.id === effectiveTheme.preset) ??
    THEME_PRESETS[0];
  const nextAutoPresetMeta =
    THEME_PRESETS.find((preset) => preset.id === effectiveTheme.nextPreset) ??
    THEME_PRESETS[0];

  const themePreset = resolveOption(
    settings.themePreset,
    THEME_PRESETS,
    DESIGN_STUDIO_DEFAULTS.themePreset,
  );
  const heroLayout = resolveOption(
    settings.heroLayout,
    HERO_LAYOUT_OPTIONS,
    DESIGN_STUDIO_DEFAULTS.heroLayout,
  );
  const heroBackgroundEffect = resolveOption(
    settings.heroBackgroundEffect,
    HERO_BG_EFFECT_OPTIONS,
    DESIGN_STUDIO_DEFAULTS.heroBackgroundEffect,
  );
  const heroSecondaryImage =
    typeof settings.heroSecondaryImage === 'string'
      ? settings.heroSecondaryImage
      : DESIGN_STUDIO_DEFAULTS.heroSecondaryImage;
  const projectsLayout = resolveOption(
    settings.projectsLayout,
    PROJECTS_LAYOUT_OPTIONS,
    DESIGN_STUDIO_DEFAULTS.projectsLayout,
  );
  const aboutLayout = resolveOption(
    settings.aboutLayout,
    ABOUT_LAYOUT_OPTIONS,
    DESIGN_STUDIO_DEFAULTS.aboutLayout,
  );
  const timelineLayout = resolveOption(
    settings.timelineLayout,
    TIMELINE_LAYOUT_OPTIONS,
    DESIGN_STUDIO_DEFAULTS.timelineLayout,
  );
  const cursorEffect = resolveOption(
    settings.cursorEffect,
    CURSOR_EFFECT_OPTIONS,
    DESIGN_STUDIO_DEFAULTS.cursorEffect,
  );
  const filmGrainEnabled =
    typeof settings.filmGrainEnabled === 'boolean'
      ? settings.filmGrainEnabled
      : DESIGN_STUDIO_DEFAULTS.filmGrainEnabled;

  const rawIntensity = Number(settings.effectIntensity);
  const effectIntensity = Number.isFinite(rawIntensity)
    ? Math.min(1.0, Math.max(0.15, Math.round(rawIntensity * 100) / 100))
    : DESIGN_STUDIO_DEFAULTS.effectIntensity;
  const intensityPercent = Math.round(effectIntensity * 100);

  const activePresetMeta =
    THEME_PRESETS.find((preset) => preset.id === themePreset) ?? THEME_PRESETS[0];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const update = (key: string, value: any) => {
    onUpdate({ ...settings, [key]: value });
  };

  const selectThemePreset = (presetId: ThemePreset) => {
    const presetDefaults = THEME_PRESET_DEFAULTS[presetId];
    // Preserve the active swap timer when previewing/selecting themes:
    // if periods already elapsed since anchor, normalize anchor to the current cycle's start
    // so the clicked theme previews cleanly without resetting remaining countdown time.
    const preservedAnchorUpdate =
      autoSwapEnabled && effectiveTheme.elapsedPeriods > 0 && effectiveTheme.lastSwapAtMs !== null
        ? { themeAutoSwapAnchor: new Date(effectiveTheme.lastSwapAtMs).toISOString() }
        : {};
    onUpdate({
      ...settings,
      themePreset: presetId,
      themePrimaryColor: presetDefaults.accentColor,
      themeAccentColor: presetDefaults.accentColor,
      themeFontFamily: presetDefaults.fontFamily,
      ...preservedAnchorUpdate,
    });
  };

  const toggleAutoSwap = () => {
    const nextEnabled = !autoSwapEnabled;
    onUpdate({
      ...settings,
      themeAutoSwapEnabled: nextEnabled,
      themeAutoSwapDays: autoSwapDays,
      ...(nextEnabled ? { themeAutoSwapAnchor: new Date().toISOString() } : {}),
    });
  };

  const updateAutoSwapDays = (rawDays: number) => {
    const safeDays = Number.isFinite(rawDays)
      ? Math.max(1, Math.min(365, Math.round(rawDays)))
      : 7;
    const hasAnchor = Boolean(String(settings.themeAutoSwapAnchor || '').trim());
    onUpdate({
      ...settings,
      themeAutoSwapDays: safeDays,
      ...(autoSwapEnabled && !hasAnchor
        ? { themeAutoSwapAnchor: new Date().toISOString() }
        : {}),
    });
  };

  const handleResetSwapTimer = () => {
    const currentPreset = effectiveTheme.preset;
    const presetDefaults = THEME_PRESET_DEFAULTS[currentPreset];
    onUpdate({
      ...settings,
      themePreset: currentPreset,
      themePrimaryColor: presetDefaults.accentColor,
      themeAccentColor: presetDefaults.accentColor,
      themeFontFamily: presetDefaults.fontFamily,
      themeAutoSwapAnchor: new Date().toISOString(),
    });
  };

  const handleSwapNextThemeNow = () => {
    const targetPreset = effectiveTheme.nextPreset;
    const presetDefaults = THEME_PRESET_DEFAULTS[targetPreset];
    onUpdate({
      ...settings,
      themePreset: targetPreset,
      themePrimaryColor: presetDefaults.accentColor,
      themeAccentColor: presetDefaults.accentColor,
      themeFontFamily: presetDefaults.fontFamily,
      themeAutoSwapAnchor: new Date().toISOString(),
    });
  };

  return (
    <div className="p-4">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="w-full flex items-center justify-between gap-3 text-left group rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Palette size={15} className="text-muted-foreground shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-bold truncate group-hover:text-primary transition-colors duration-150">
            Design Studio
          </h3>
          <span className="px-2 py-0.5 text-[10px] font-mono font-medium rounded bg-primary/10 text-primary border border-primary/20 shrink-0 whitespace-nowrap">
            {autoSwapEnabled ? activeAutoPresetMeta.badge : activePresetMeta.badge}
          </span>
          {autoSwapEnabled && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0 whitespace-nowrap">
              Auto {autoSwapDays}d
            </span>
          )}
        </div>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={cn(
            'text-muted-foreground shrink-0 transition-transform duration-200',
            isOpen && 'rotate-180',
          )}
        />
      </button>

      {isOpen && (
        <div id={panelId} className="space-y-5 mt-4 pt-4 border-t border-border">
          {/* 1. Theme Preset Selector */}
          <fieldset className="space-y-2.5">
            <legend className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              Theme Preset
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const isSelected = themePreset === preset.id;
                const isLiveAuto =
                  autoSwapEnabled && effectiveTheme.isAutoSwapped && effectiveTheme.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => selectThemePreset(preset.id)}
                    className={cn(
                      'p-3 rounded-lg border text-left transition-colors duration-150 space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'border-primary bg-primary/10 text-foreground'
                        : isLiveAuto
                        ? 'border-emerald-500/60 bg-emerald-500/5 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-foreground/30',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-foreground block truncate">
                            {preset.title}
                          </span>
                          {isLiveAuto && (
                            <span className="px-1.5 py-0.2 text-[9px] font-mono uppercase tracking-wider rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 shrink-0">
                              Live
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-primary">
                          {preset.badge}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                        {preset.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="size-3.5 rounded-full border border-border/70"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-foreground/80 truncate">
                      {preset.fonts}
                    </div>
                    <p className="text-[11px] text-pretty text-muted-foreground leading-snug">
                      {preset.contrastNote}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Auto-Swap All Themes Control */}
            <div className="p-3 rounded-lg border border-border bg-secondary/20 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                      <RefreshCw size={13} className="text-primary shrink-0" aria-hidden="true" />
                      Auto-Swap All Themes
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-primary/10 text-primary border border-primary/20 tabular-nums">
                      {autoSwapEnabled ? `Every ${autoSwapDays}d` : 'Default: 7d'}
                    </span>
                  </div>
                  <p className="text-[11px] text-pretty text-muted-foreground mt-0.5">
                    Rotates automatically across all 9 Design Studio themes every {autoSwapDays}{' '}
                    {autoSwapDays === 1 ? 'day' : 'days'} — live for all visitors without rebuilding.
                  </p>
                </div>

                <button
                  type="button"
                  aria-pressed={autoSwapEnabled}
                  onClick={toggleAutoSwap}
                  className={cn(
                    'px-3 py-1.5 rounded-md border text-xs font-mono font-medium transition-colors duration-150 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    autoSwapEnabled
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {autoSwapEnabled ? 'Auto-Swap: On' : 'Auto-Swap: Off'}
                </button>
              </div>

              <div className="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor={autoSwapDaysId}
                    className="text-[11px] font-mono text-muted-foreground"
                  >
                    Swap every
                  </label>
                  <div className="inline-flex items-center gap-1.5">
                    <input
                      id={autoSwapDaysId}
                      type="number"
                      min={1}
                      max={365}
                      value={autoSwapDays}
                      onChange={(e) => updateAutoSwapDays(Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded border border-border bg-background text-xs font-mono font-semibold tabular-nums text-foreground focus:outline-none focus:border-primary"
                    />
                    <span className="text-[11px] font-mono text-muted-foreground">days</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {[1, 3, 7, 14, 30].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => updateAutoSwapDays(d)}
                        className={cn(
                          'px-2 py-0.5 rounded text-[10px] font-mono border transition-colors tabular-nums',
                          autoSwapDays === d
                            ? 'border-primary bg-primary/15 text-primary font-semibold'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {autoSwapEnabled && (
                    <button
                      type="button"
                      onClick={handleResetSwapTimer}
                      title="Restart the full interval countdown from right now without skipping themes"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border bg-background text-[11px] font-mono text-muted-foreground hover:border-primary/60 hover:text-foreground transition-colors shrink-0"
                    >
                      <Clock size={11} aria-hidden="true" />
                      Reset Timer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSwapNextThemeNow}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border bg-background text-[11px] font-mono text-foreground hover:border-primary/60 hover:text-primary transition-colors shrink-0"
                  >
                    <RefreshCw size={11} aria-hidden="true" />
                    Next Theme Now
                  </button>
                </div>
              </div>

              {autoSwapEnabled && (
                <div className="pt-2 border-t border-border/60 space-y-2">
                  <div className="text-[11px] font-mono text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Live Now: <strong className="text-foreground">{activeAutoPresetMeta.badge}</strong>
                      {effectiveTheme.isAutoSwapped && (
                        <span className="text-[10px] text-muted-foreground/80">
                          {' '}
                          (Base: {activePresetMeta.badge})
                        </span>
                      )}{' '}
                      &rarr; Next: <strong className="text-primary">{nextAutoPresetMeta.badge}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-semibold tabular-nums">
                      <Clock size={11} aria-hidden="true" />
                      Remaining: {formatAutoSwapCountdown(effectiveTheme.remainingMs)}
                    </span>
                  </div>

                  {/* Cycle progress bar */}
                  <div
                    className="h-1.5 w-full rounded-full bg-background/80 border border-border/60 overflow-hidden"
                    role="progressbar"
                    aria-label="Theme swap cycle progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={effectiveTheme.cycleProgressPercent}
                  >
                    <div
                      className="h-full bg-primary transition-all duration-300"
                      style={{ width: `${effectiveTheme.cycleProgressPercent}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums">
                    <div className="px-2.5 py-1.5 rounded bg-background/60 border border-border/50 flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Started / Last Swap</span>
                      <span className="text-foreground font-medium truncate">
                        {formatAutoSwapDateTime(effectiveTheme.lastSwapAtMs)}
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-background/60 border border-border/50 flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Next Exact Swap</span>
                      <span className="text-primary font-medium truncate">
                        {formatAutoSwapDateTime(effectiveTheme.nextSwapAtMs)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </fieldset>

          {/* 2. Hero Section Style + Conditional Secondary Portrait */}
          <div className="space-y-3">
            <OptionButtonGrid
              legend="Hero Section Style"
              options={HERO_LAYOUT_OPTIONS}
              value={heroLayout}
              onChange={(val) => update('heroLayout', val)}
              columnsClassName="grid-cols-1 sm:grid-cols-3"
            />

            {heroLayout === 'blob-reveal' && (
              <div className="p-3 rounded-md border border-border bg-secondary/30 space-y-2">
                <label
                  htmlFor={secondaryImgId}
                  className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground block"
                >
                  Alternate Portrait URL (Blob Reveal)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={secondaryImgId}
                    type="text"
                    inputMode="url"
                    value={heroSecondaryImage}
                    onChange={(e) => update('heroSecondaryImage', e.target.value)}
                    aria-describedby={secondaryImgHintId}
                    placeholder="https://... or upload via Cloudinary"
                    className="flex-1 min-w-0 px-3 py-2 rounded-md border border-border bg-background text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <input
                    ref={secondaryFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const result = await uploadMedia(file);
                        update('heroSecondaryImage', result.secureUrl);
                        toast.success('Alternate portrait uploaded to Cloudinary');
                      } catch {
                        // Error toast handled inside useCloudinary
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => secondaryFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors shrink-0 disabled:opacity-50"
                    title="Upload alternate portrait photo directly to Cloudinary"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 size={13} className="animate-spin text-primary" />
                        <span className="tabular-nums">{progress}%</span>
                      </>
                    ) : (
                      <>
                        <Upload size={13} className="text-primary" />
                        Upload
                      </>
                    )}
                  </button>
                </div>
                <p id={secondaryImgHintId} className="text-[11px] text-pretty text-muted-foreground">
                  Optional alternate portrait revealed beneath the cursor mask in Blob Reveal mode. Saved to <code className="bg-muted px-1 rounded">settings.heroSecondaryImage</code> in <code className="bg-muted px-1 rounded">src/data/portfolio.yaml</code>.
                </p>
              </div>
            )}
          </div>

          {/* 3. Hero Background WebGL / Canvas FX + Reduced-Motion Safety Note */}
          <div className="space-y-2.5" aria-describedby={bgWarningId}>
            <OptionButtonGrid
              legend="Hero Background WebGL / Canvas FX"
              options={HERO_BG_EFFECT_OPTIONS}
              value={heroBackgroundEffect}
              onChange={(val) => update('heroBackgroundEffect', val)}
              columnsClassName="grid-cols-2 sm:grid-cols-3 xl:grid-cols-5"
            />

            <div
              id={bgWarningId}
              className="p-3 rounded-md border border-amber-500/30 bg-amber-500/10 flex items-start gap-2.5"
            >
              <AlertTriangle
                size={14}
                className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-[11px] text-pretty text-muted-foreground leading-relaxed">
                <strong className="text-foreground">Performance &amp; Reduced-Motion Safety:</strong>{' '}
                WebGL shaders (Liquid Ether, Lightning, Tubes) increase GPU usage on mobile devices.
                All background FX automatically stop animating or fall back safely when{' '}
                <code className="bg-muted px-1 rounded">prefers-reduced-motion: reduce</code> is active.
              </p>
            </div>
          </div>

          {/* 4. Section Layouts */}
          <div className="space-y-4 pt-1">
            <OptionButtonGrid
              legend="Projects Section Layout"
              options={PROJECTS_LAYOUT_OPTIONS}
              value={projectsLayout}
              onChange={(val) => update('projectsLayout', val)}
              columnsClassName="grid-cols-1 sm:grid-cols-3"
            />

            <OptionButtonGrid
              legend="About Section Layout"
              options={ABOUT_LAYOUT_OPTIONS}
              value={aboutLayout}
              onChange={(val) => update('aboutLayout', val)}
              columnsClassName="grid-cols-1 sm:grid-cols-2"
            />

            <OptionButtonGrid
              legend="Timeline Section Layout"
              options={TIMELINE_LAYOUT_OPTIONS}
              value={timelineLayout}
              onChange={(val) => update('timelineLayout', val)}
              columnsClassName="grid-cols-1 sm:grid-cols-3"
            />
          </div>

          {/* 5. Global Atmosphere & Pointer */}
          <div className="space-y-3 pt-1">
            <OptionButtonGrid
              legend="Global Atmosphere & Pointer — Cursor Effect"
              options={CURSOR_EFFECT_OPTIONS}
              value={cursorEffect}
              onChange={(val) => update('cursorEffect', val)}
              columnsClassName="grid-cols-1 sm:grid-cols-2"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Film Grain Toggle */}
              <div className="p-3 rounded-md border border-border bg-secondary/20 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <label
                    htmlFor={filmGrainId}
                    className="text-xs font-semibold text-foreground block cursor-pointer"
                  >
                    Paper &amp; Film Grain Texture
                  </label>
                  <p className="text-[11px] text-pretty text-muted-foreground mt-0.5">
                    Overlays a subtle tactile speckled finish (like matte paper or 35mm analog film) across the background so flat colors feel printed instead of plain digital.
                  </p>
                </div>
                <button
                  id={filmGrainId}
                  type="button"
                  aria-pressed={filmGrainEnabled}
                  onClick={() => update('filmGrainEnabled', !filmGrainEnabled)}
                  className={cn(
                    'px-3 py-1.5 rounded-md border text-xs font-mono font-medium transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    filmGrainEnabled
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {filmGrainEnabled ? 'On' : 'Off'}
                </button>
              </div>

              {/* Effect Intensity Range Slider */}
              <div className="p-3 rounded-md border border-border bg-secondary/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={intensityId}
                    className="text-xs font-semibold text-foreground"
                  >
                    Effect Intensity
                  </label>
                  <span className="text-xs font-mono font-semibold text-primary tabular-nums">
                    {intensityPercent}%
                  </span>
                </div>
                <input
                  id={intensityId}
                  type="range"
                  min={0.15}
                  max={1.0}
                  step={0.05}
                  value={effectIntensity}
                  aria-valuetext={`${intensityPercent}%`}
                  aria-describedby={intensityHintId}
                  onChange={(e) => {
                    const nextVal = Math.round(Number(e.target.value) * 100) / 100;
                    update('effectIntensity', nextVal);
                  }}
                  className="w-full h-1.5 rounded-full appearance-none bg-muted accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div
                  id={intensityHintId}
                  className="flex items-center justify-between text-[10px] font-mono text-muted-foreground tabular-nums"
                >
                  <span>15% Subtle</span>
                  <span>55% Default</span>
                  <span>100% Vivid</span>
                </div>
              </div>
            </div>
          </div>

          {/* 6. Footer Action Bar */}
          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border">
            <button
              type="button"
              onClick={onResetDesignDefaults}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-mono text-muted-foreground hover:text-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RotateCcw size={12} aria-hidden="true" />
              Reset to Editorial Defaults
            </button>

            {children && (
              <div className="flex flex-wrap items-center gap-3">{children}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
