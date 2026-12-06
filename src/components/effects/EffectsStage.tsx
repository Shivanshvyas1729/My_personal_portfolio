import {
  Component,
  Suspense,
  lazy,
  useMemo,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { deriveAccentPalette } from "./effectUtils";

export type BackgroundEffectType =
  | "none"
  | "liquid-ether"
  | "lightning"
  | "tubes"
  | "contour"
  | "kilnwave-ribbons";

export type CursorEffectType = "none" | "ribbons";

export interface EffectsStageProps {
  backgroundEffect?: BackgroundEffectType;
  cursorEffect?: CursorEffectType;
  filmGrainEnabled?: boolean;
  accentColor?: string;
  intensity?: number;
  className?: string;
}

const LiquidEtherBackground = lazy(() => import("./LiquidEtherBackground"));
const LightningBackground = lazy(() => import("./LightningBackground"));
const TubesBackground = lazy(() => import("./TubesBackground"));
const ContourWaveCanvas = lazy(() => import("./ContourWaveCanvas"));
const KilnwaveRibbonsBackground = lazy(() => import("./KilnwaveRibbonsBackground"));
const RibbonsCursor = lazy(() => import("./RibbonsCursor"));

interface EffectsErrorBoundaryProps {
  children: ReactNode;
}

interface EffectsErrorBoundaryState {
  hasError: boolean;
}

class EffectsErrorBoundary extends Component<
  EffectsErrorBoundaryProps,
  EffectsErrorBoundaryState
> {
  public state: EffectsErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): EffectsErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Degrade silently so background/cursor FX failures never impact foreground UI
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const STATIC_GRAIN_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3CfeComponentTransfer%3E%3CfeFuncR type='linear' slope='2.6' intercept='-0.8'/%3E%3CfeFuncG type='linear' slope='2.6' intercept='-0.8'/%3E%3CfeFuncB type='linear' slope='2.6' intercept='-0.8'/%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E";

function EffectsStage({
  backgroundEffect = "none",
  cursorEffect = "none",
  filmGrainEnabled = false,
  accentColor,
  intensity = 0.55,
  className,
}: EffectsStageProps) {
  const palette = useMemo(
    () => (accentColor ? deriveAccentPalette(accentColor) : undefined),
    [accentColor]
  );

  const hasBackgroundLayer = backgroundEffect !== "none";
  const hasGrainLayer = Boolean(filmGrainEnabled);
  const hasCursorLayer = cursorEffect === "ribbons";

  if (!hasBackgroundLayer && !hasGrainLayer && !hasCursorLayer) {
    return null;
  }

  const renderBackgroundEffect = (): ReactNode => {
    switch (backgroundEffect) {
      case "liquid-ether":
        return (
          <LiquidEtherBackground colors={palette} intensity={intensity} />
        );
      case "lightning":
        return (
          <LightningBackground
            accentColor={accentColor}
            intensity={intensity}
          />
        );
      case "tubes":
        return (
          <TubesBackground
            colors={palette}
            lightColors={palette ? [...palette, palette[0]] : undefined}
            intensity={intensity}
          />
        );
      case "contour":
        return (
          <ContourWaveCanvas accentColor={accentColor} intensity={intensity} />
        );
      case "kilnwave-ribbons":
        return (
          <KilnwaveRibbonsBackground
            accentColor={accentColor}
            intensity={intensity}
          />
        );
      case "none":
      default:
        return null;
    }
  };

  return (
    <>
      {hasBackgroundLayer ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 overflow-hidden",
            className
          )}
        >
          {backgroundEffect !== "none" ? (
            <EffectsErrorBoundary key={backgroundEffect}>
              <Suspense fallback={null}>{renderBackgroundEffect()}</Suspense>
            </EffectsErrorBoundary>
          ) : null}
        </div>
      ) : null}

      {hasGrainLayer ? (
        <div
          aria-hidden="true"
          data-testid="effects-film-grain"
          className="pointer-events-none fixed inset-0 z-20 opacity-[0.04]"
          style={{
            backgroundImage: `url("${STATIC_GRAIN_DATA_URI}")`,
            backgroundRepeat: "repeat",
            backgroundSize: "160px 160px",
          }}
        />
      ) : null}

      {hasCursorLayer ? (
        <EffectsErrorBoundary key="ribbons-cursor">
          <Suspense fallback={null}>
            <RibbonsCursor accentColor={accentColor} intensity={intensity} />
          </Suspense>
        </EffectsErrorBoundary>
      ) : null}
    </>
  );
}

export { EffectsStage };
export default EffectsStage;
