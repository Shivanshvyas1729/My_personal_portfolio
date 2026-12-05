import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";

export type IntroStyle = "namaste" | "pulse" | "academic" | "terminal" | "minimal" | "creative";

export interface IntroConfig {
  style?: IntroStyle;
  primaryText?: string;
  subtitle?: string;
  tagline?: string;
  colors?: string[];
  duration?: number;
}

interface IntroTransitionProps extends IntroConfig {
  onComplete: () => void;
}

type Phase = "enter" | "hold" | "exit";

export default function IntroTransition({
  onComplete,
  primaryText = "नमस्ते",
  subtitle = "Namaste",
  tagline = "Shivansh Vyas · AI Engineering",
  duration = 1700,
}: IntroTransitionProps) {
  const [phase, setPhase] = useState<Phase>("enter");
  const [reducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  useEffect(() => {
    const total = reducedMotion
      ? 1000
      : Math.max(1200, Math.min(Number(duration) || 1700, 2400));
    const holdAt = Math.round(total * 0.38);
    const exitAt = Math.round(total * 0.72);

    const t1 = setTimeout(() => setPhase("hold"), holdAt);
    const t2 = setTimeout(() => setPhase("exit"), exitAt);
    const t3 = setTimeout(onComplete, total);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [duration, onComplete, reducedMotion]);

  const content = (
    <motion.div
      initial={reducedMotion ? { opacity: 1 } : { y: "0%" }}
      animate={
        reducedMotion
          ? { opacity: phase === "exit" ? 0 : 1 }
          : { y: phase === "exit" ? "-100%" : "0%" }
      }
      transition={{
        duration: reducedMotion ? 0.25 : 0.62,
        ease: [0.76, 0, 0.24, 1],
      }}
      className="fixed inset-0 z-[10000] flex flex-col items-center justify-center bg-background text-foreground select-none overflow-hidden border-b border-border"
      style={{
        backgroundImage:
          "linear-gradient(to right, hsl(var(--border) / 0.22) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border) / 0.22) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
      }}
    >
      {/* Subtle radial archival vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, transparent 15%, hsl(var(--background)) 78%)",
        }}
      />

      {/* Centered Editorial Lockup */}
      <div className="relative z-10 flex flex-col items-center text-center px-6">
        {/* Devanagari / Primary Greeting with masked upward reveal */}
        <div className="overflow-hidden py-2">
          <motion.h1
            initial={reducedMotion ? { y: "0%", opacity: 1 } : { y: "105%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.58, ease: [0.22, 1, 0.36, 1] }}
            className="font-normal tracking-tight text-foreground leading-none"
            style={{
              fontFamily: '"Cormorant Garamond", "Plus Jakarta Sans", Georgia, serif',
              fontSize: "clamp(3.25rem, 8.5vw, 6.25rem)",
            }}
          >
            {primaryText}
          </motion.h1>
        </div>

        {/* Fine 1px Emerald Hairline Rule */}
        <motion.div
          initial={reducedMotion ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: reducedMotion ? 0 : 0.55, delay: reducedMotion ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="origin-center h-px w-28 sm:w-36 bg-primary my-5"
        />

        {/* Classic Subtitle + Mono Craft Signature */}
        <div className="overflow-hidden">
          <motion.div
            initial={reducedMotion ? { y: "0%", opacity: 1 } : { y: "100%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.45, delay: reducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-1.5"
          >
            {subtitle && (
              <span
                className="text-xs sm:text-sm italic tracking-[0.18em] text-foreground/80"
                style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
              >
                {subtitle}
              </span>
            )}
            {tagline && (
              <span className="text-[11px] font-mono uppercase tracking-[0.22em] text-muted-foreground">
                {tagline}
              </span>
            )}
          </motion.div>
        </div>
      </div>

      {/* Discreet Skip Action */}
      <motion.button
        type="button"
        onClick={onComplete}
        initial={{ opacity: reducedMotion ? 0.7 : 0 }}
        animate={{ opacity: phase === "exit" ? 0 : 0.7 }}
        whileHover={{ opacity: 1 }}
        transition={{ delay: reducedMotion ? 0 : 0.35, duration: 0.25 }}
        className="absolute bottom-8 right-6 sm:right-8 z-20 px-3 py-1 rounded border border-border bg-card/80 text-[11px] font-mono uppercase tracking-wider text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
      >
        Skip
      </motion.button>
    </motion.div>
  );

  if (typeof document !== "undefined") {
    return createPortal(content, document.body);
  }
  return content;
}
