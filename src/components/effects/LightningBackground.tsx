import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  clamp,
  colorToHue,
  parseColorToRgb,
  usePrefersReducedMotion,
  useViewportVisibility,
} from "./effectUtils";

export interface LightningBackgroundProps {
  hue?: number;
  accentColor?: string;
  speed?: number;
  intensity?: number;
  size?: number;
  className?: string;
}

const VERTEX_SHADER_SOURCE = `
  attribute vec2 aPosition;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SOURCE = `
  precision highp float;

  uniform vec2 iResolution;
  uniform float iTime;
  uniform float uHue;
  uniform float uSpeed;
  uniform float uIntensity;
  uniform float uSize;
  uniform float uIsDark;

  #define OCTAVE_COUNT 8

  vec3 hsv2rgb(vec3 c) {
    vec3 rgb = clamp(
      abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0,
      0.0,
      1.0
    );
    return c.z * mix(vec3(1.0), rgb, c.y);
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < OCTAVE_COUNT; i++) {
      value += amplitude * (noise(p) * 2.0 - 1.0);
      p = rot * p * 2.02;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / max(iResolution.xy, vec2(1.0));
    vec2 centered = 2.0 * uv - 1.0;
    centered.x *= iResolution.x / max(iResolution.y, 1.0);

    float t = iTime * uSpeed;

    // Primary + secondary branched atmospheric lightning filaments
    vec2 p1 = centered;
    p1.y -= 0.08 * centered.x;
    p1.x += 0.38 * fbm(p1 * (2.1 * uSize) + vec2(0.0, -t * 0.65));
    float dist1 = abs(p1.x - 0.16 * sin(p1.y * 1.8 + t * 0.42));

    vec2 p2 = centered;
    p2.x += 0.34 * fbm(p2 * (2.6 * uSize) + vec2(4.2, t * 0.48));
    float dist2 = abs(p2.x + 0.32 * cos(p2.y * 1.5 - t * 0.31) - 0.22);

    // Sharp electrical filaments + compact plasma aura (WCAG safe, < 0.5 Hz pulse)
    float pulse = 0.88 + 0.12 * sin(t * 1.4);
    float bolt1 = pow(clamp(0.022 / max(dist1, 0.006), 0.0, 1.8), 1.55);
    float glow1 = pow(clamp(0.065 / max(dist1, 0.02), 0.0, 1.0), 1.9);
    float bolt2 = pow(clamp(0.014 / max(dist2, 0.007), 0.0, 1.5), 1.65);

    float energy = (bolt1 * 0.85 + bolt2 * 0.55 + glow1 * 0.32) * pulse * uIntensity;

    vec3 baseColor = hsv2rgb(vec3(mod(uHue, 360.0) / 360.0, 0.82, 0.92));
    // Dark mode: crisp white-cyan glowing filament; Light mode: rich high-contrast ink-accent filament
    vec3 darkCore = mix(baseColor, vec3(0.95, 0.98, 1.0), clamp(bolt1 * 0.55, 0.0, 0.82));
    vec3 lightCore = mix(baseColor * 0.72, baseColor * 0.28, clamp(bolt1 * 0.65, 0.0, 0.85));
    vec3 coreColor = mix(lightCore, darkCore, step(0.5, uIsDark));

    vec3 finalRgb = coreColor * energy;
    finalRgb = finalRgb / (vec3(1.0) + finalRgb * 0.45);

    // Edge vignette falloff
    float vignette = smoothstep(1.5, 0.22, length(centered * vec2(0.7, 0.9)));
    float rawAlpha = uIsDark > 0.5
      ? clamp(max(finalRgb.r, max(finalRgb.g, finalRgb.b)) * 1.2, 0.0, 1.0)
      : clamp(energy * 0.78, 0.0, 0.88);
    float alpha = rawAlpha * vignette;

    gl_FragColor = vec4(coreColor * vignette * alpha, alpha);
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const LightningBackground = ({
  hue,
  accentColor,
  speed = 1,
  intensity = 0.7,
  size = 1,
  className,
}: LightningBackgroundProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const { isActive } = useViewportVisibility(containerRef);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const resolvedHue = useMemo(() => {
    if (typeof hue === "number" && Number.isFinite(hue)) {
      return ((hue % 360) + 360) % 360;
    }
    return colorToHue(accentColor, 160);
  }, [hue, accentColor]);

  const fallbackTint = useMemo(() => {
    const [r, g, b] = parseColorToRgb(accentColor);
    return `rgba(${r}, ${g}, ${b}, 0.16)`;
  }, [accentColor]);

  const uniformsRef = useRef({
    hue: resolvedHue,
    speed: clamp(speed, 0.05, 4),
    intensity: clamp(intensity, 0.1, 2),
    size: clamp(size, 0.25, 3),
    isActive,
    prefersReducedMotion,
  });
  uniformsRef.current = {
    hue: resolvedHue,
    speed: clamp(speed, 0.05, 4),
    intensity: clamp(intensity, 0.1, 2),
    size: clamp(size, 0.25, 3),
    isActive,
    prefersReducedMotion,
  };

  const controllerRef = useRef<{
    drawFrame: (timeSec: number) => void;
    startLoop: () => void;
    stopLoop: () => void;
  } | null>(null);
  const mountedRef = useRef<boolean>(false);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === "undefined") return;

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = (canvas.getContext("webgl", {
        alpha: true,
        antialias: false,
        powerPreference: "high-performance",
        depth: false,
        stencil: false,
      }) ||
        canvas.getContext("experimental-webgl", {
          alpha: true,
          antialias: false,
        })) as WebGLRenderingContext | null;
    } catch {
      gl = null;
    }

    if (!gl) {
      setWebglUnavailable(true);
      return;
    }

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fragmentShader = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      FRAGMENT_SHADER_SOURCE
    );

    if (!vertexShader || !fragmentShader) {
      if (vertexShader) gl.deleteShader(vertexShader);
      if (fragmentShader) gl.deleteShader(fragmentShader);
      setWebglUnavailable(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      setWebglUnavailable(true);
      return;
    }

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);

    const vertices = new Float32Array([
      -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1,
    ]);
    const vertexBuffer = gl.createBuffer();
    if (!vertexBuffer) {
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      setWebglUnavailable(true);
      return;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const aPositionLoc = gl.getAttribLocation(program, "aPosition");
    const iResolutionLoc = gl.getUniformLocation(program, "iResolution");
    const iTimeLoc = gl.getUniformLocation(program, "iTime");
    const uHueLoc = gl.getUniformLocation(program, "uHue");
    const uSpeedLoc = gl.getUniformLocation(program, "uSpeed");
    const uIntensityLoc = gl.getUniformLocation(program, "uIntensity");
    const uSizeLoc = gl.getUniformLocation(program, "uSize");
    const uIsDarkLoc = gl.getUniformLocation(program, "uIsDark");

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round((rect.width || container.clientWidth || 640) * dpr));
      const h = Math.max(1, Math.round((rect.height || container.clientHeight || 480) * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl?.viewport(0, 0, canvas.width, canvas.height);
    };

    syncCanvasSize();

    let contextLost = false;
    let rafId: number | null = null;
    let accumulatedTime = 1.6;
    let lastTimestamp = performance.now();

    const drawFrame = (timeSec: number) => {
      if (!gl || contextLost) return;
      const u = uniformsRef.current;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
      if (aPositionLoc >= 0) {
        gl.enableVertexAttribArray(aPositionLoc);
        gl.vertexAttribPointer(aPositionLoc, 2, gl.FLOAT, false, 0, 0);
      }

      if (iResolutionLoc) gl.uniform2f(iResolutionLoc, canvas.width, canvas.height);
      if (iTimeLoc) gl.uniform1f(iTimeLoc, timeSec);
      if (uHueLoc) gl.uniform1f(uHueLoc, u.hue);
      if (uSpeedLoc) gl.uniform1f(uSpeedLoc, u.speed);
      if (uIntensityLoc) gl.uniform1f(uIntensityLoc, u.intensity);
      if (uSizeLoc) gl.uniform1f(uSizeLoc, u.size);
      if (uIsDarkLoc) {
        const darkActive =
          typeof document === "undefined"
            ? true
            : document.documentElement.classList.contains("dark");
        gl.uniform1f(uIsDarkLoc, darkActive ? 1.0 : 0.0);
      }

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      rafId = null;
      const u = uniformsRef.current;
      if (contextLost || u.prefersReducedMotion || !u.isActive) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) * 0.001));
      lastTimestamp = now;
      accumulatedTime += dt;
      drawFrame(accumulatedTime);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      const u = uniformsRef.current;
      if (u.prefersReducedMotion) {
        stopLoop();
        drawFrame(accumulatedTime);
        return;
      }
      if (rafId === null && !contextLost && u.isActive) {
        lastTimestamp = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasSize();
      if (uniformsRef.current.prefersReducedMotion || !uniformsRef.current.isActive) {
        drawFrame(accumulatedTime);
      }
    });
    resizeObserver.observe(container);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
    };

    const onContextRestored = () => {
      contextLost = false;
      startLoop();
    };

    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    controllerRef.current = {
      drawFrame,
      startLoop,
      stopLoop,
    };

    if (uniformsRef.current.prefersReducedMotion) {
      drawFrame(accumulatedTime);
    } else if (uniformsRef.current.isActive) {
      startLoop();
    }

    return () => {
      controllerRef.current = null;
      mountedRef.current = false;
      stopLoop();
      resizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);

      if (gl) {
        gl.useProgram(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.deleteBuffer(vertexBuffer);
        gl.deleteShader(vertexShader);
        gl.deleteShader(fragmentShader);
        gl.deleteProgram(program);
      }
    };
  }, []);

  // React to visibility, reduced-motion, or uniform changes cleanly
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (prefersReducedMotion) {
      controller.stopLoop();
      controller.drawFrame(1.6);
    } else if (isActive) {
      controller.startLoop();
    } else {
      controller.stopLoop();
    }
  }, [isActive, prefersReducedMotion, resolvedHue, speed, intensity, size]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
    >
      {webglUnavailable ? (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 65% 60% at 50% 45%, ${fallbackTint}, transparent 75%)`,
          }}
        />
      ) : (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="block h-full w-full"
          style={{
            opacity: clamp(0.42 + clamp(intensity, 0, 1.5) * 0.45, 0.3, 0.92),
            maskImage:
              "radial-gradient(ellipse 90% 85% at 55% 45%, rgba(0, 0, 0, 1) 35%, rgba(0, 0, 0, 0) 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 90% 85% at 55% 45%, rgba(0, 0, 0, 1) 35%, rgba(0, 0, 0, 0) 100%)",
          }}
        />
      )}

      {/* Subtle radial scrim so foreground typography retains contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, hsl(var(--background) / 0.08) 0%, hsl(var(--background) / 0.26) 72%, hsl(var(--background) / 0.65) 100%)",
        }}
      />
    </div>
  );
};

export default LightningBackground;
