import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  clamp,
  parseColorToRgb,
  usePrefersReducedMotion,
  useViewportVisibility,
} from "./effectUtils";

export interface KilnwaveRibbonsBackgroundProps {
  accentColor?: string;
  intensity?: number;
  className?: string;
}

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec3 uPrimary;
  uniform float uIntensity;
  uniform float uIsDark;

  float ribbonBand(vec2 uv, float baseY, float f1, float f2, float phase, float width) {
    float y = baseY
      + 0.095 * sin(uv.x * f1 + iTime * 0.45 + phase)
      + 0.055 * cos(uv.x * f2 - iTime * 0.32 + phase * 1.4);
    float d = abs(uv.y - y);
    return smoothstep(width, 0.0, d);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / max(iResolution.xy, vec2(1.0));
    float t = iTime;

    float b1 = ribbonBand(uv, 0.52, 3.1, 5.4, 0.0, 0.14);
    float b2 = ribbonBand(uv, 0.46, 2.4, 4.9, 2.1, 0.12);
    float b3 = ribbonBand(uv, 0.56, 3.8, 6.2, 4.3, 0.10);

    vec3 cIndigo = uPrimary;
    vec3 cViolet = vec3(0.55, 0.36, 0.96);
    vec3 cCyan   = vec3(0.14, 0.83, 0.93);

    vec3 col = cIndigo * b1 + cViolet * b2 + cCyan * b3;
    float centerGlow = exp(-length(uv - vec2(0.58, 0.5)) * 2.2) * 0.18;
    col += uPrimary * centerGlow;

    if (uIsDark < 0.5) {
      col *= 0.85;
    }

    float rawAlpha = clamp((b1 + b2 + b3) * 0.45 + centerGlow, 0.0, 0.92) * uIntensity;
    float edgeFade = smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.82, uv.y);

    gl_FragColor = vec4(col * edgeFade * rawAlpha, rawAlpha * edgeFade);
  }
`;

/**
 * Kilnwave three-ribbon WebGL shader (additive indigo, violet, cyan sine waves)
 * with an HTML5 Canvas-2D fallback and IntersectionObserver visibility gating.
 */
const KilnwaveRibbonsBackground = ({
  accentColor = "#6366f1",
  intensity = 0.65,
  className,
}: KilnwaveRibbonsBackgroundProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const { isActive } = useViewportVisibility(containerRef);
  const [useCanvas2dFallback, setUseCanvas2dFallback] = useState(false);

  const clampedIntensity = clamp(intensity, 0.15, 1.0);
  const [pr, pg, pb] = parseColorToRgb(accentColor, [99, 102, 241]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === "undefined") return;

    const gl = (canvas.getContext("webgl", { alpha: true, antialias: false }) ||
      canvas.getContext("experimental-webgl", { alpha: true })) as WebGLRenderingContext | null;

    if (!gl) {
      setUseCanvas2dFallback(true);
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const prog = vs && fs ? gl.createProgram() : null;
    if (!vs || !fs || !prog) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      setUseCanvas2dFallback(true);
      return;
    }

    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setUseCanvas2dFallback(true);
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(prog, "aPosition");
    const resLoc = gl.getUniformLocation(prog, "iResolution");
    const timeLoc = gl.getUniformLocation(prog, "iTime");
    const primLoc = gl.getUniformLocation(prog, "uPrimary");
    const intLoc = gl.getUniformLocation(prog, "uIntensity");
    const darkLoc = gl.getUniformLocation(prog, "uIsDark");

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round((rect.width || 800) * dpr));
      canvas.height = Math.max(1, Math.round((rect.height || 480) * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    syncSize();

    let rafId: number | null = null;
    let timeSec = 1.2;
    let lastTs = performance.now();

    const draw = (t: number) => {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (aPos >= 0) {
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      }
      if (resLoc) gl.uniform2f(resLoc, canvas.width, canvas.height);
      if (timeLoc) gl.uniform1f(timeLoc, t);
      if (primLoc) gl.uniform3f(primLoc, pr / 255, pg / 255, pb / 255);
      if (intLoc) gl.uniform1f(intLoc, clampedIntensity);
      if (darkLoc) {
        const isDark =
          typeof document === "undefined" ||
          document.documentElement.classList.contains("dark");
        gl.uniform1f(darkLoc, isDark ? 1.0 : 0.0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const tick = (now: number) => {
      rafId = null;
      if (prefersReducedMotion || !isActive) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
      lastTs = now;
      timeSec += dt;
      draw(timeSec);
      rafId = window.requestAnimationFrame(tick);
    };

    if (prefersReducedMotion) {
      draw(1.2);
    } else if (isActive) {
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    const ro = new ResizeObserver(() => {
      syncSize();
      if (prefersReducedMotion || !isActive) draw(timeSec);
    });
    ro.observe(container);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      gl.deleteBuffer(buf);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(prog);
    };
  }, [pr, pg, pb, clampedIntensity, prefersReducedMotion, isActive]);

  // Canvas-2D fallback when WebGL is unavailable
  useEffect(() => {
    if (!useCanvas2dFallback) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 480;
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);

    const strokes = [
      { y: 0.52, f1: 3.1, color: `rgba(${pr}, ${pg}, ${pb}, 0.55)` },
      { y: 0.46, f1: 2.4, color: "rgba(139, 92, 246, 0.45)" },
      { y: 0.56, f1: 3.8, color: "rgba(34, 211, 238, 0.45)" },
    ];
    strokes.forEach((s, idx) => {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y =
          h * s.y +
          Math.sin((x / w) * Math.PI * s.f1 + idx * 1.4) * (h * 0.08);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 28;
      ctx.lineCap = "round";
      ctx.stroke();
    });
  }, [useCanvas2dFallback, pr, pg, pb]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};

export default KilnwaveRibbonsBackground;
