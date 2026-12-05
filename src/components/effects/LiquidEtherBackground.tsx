import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { cn } from "@/lib/utils";
import {
  DEFAULT_FLUID_COLORS,
  clamp,
  parseColorToRgb,
  usePrefersReducedMotion,
  useViewportVisibility,
} from "./effectUtils";

export interface LiquidEtherBackgroundProps {
  colors?: string[];
  intensity?: number;
  mouseForce?: number;
  cursorSize?: number;
  resolution?: number;
  autoDemo?: boolean;
  className?: string;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const SPLAT_FRAGMENT = /* glsl */ `
  uniform sampler2D uTarget;
  uniform vec2 uPoint;
  uniform vec3 uValue;
  uniform float uRadius;
  uniform float uAspect;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - uPoint;
    p.x *= uAspect;
    float r2 = max(uRadius * uRadius, 0.0001);
    float splat = exp(-dot(p, p) / r2);
    vec3 base = texture2D(uTarget, vUv).xyz;
    gl_FragColor = vec4(base + splat * uValue, 1.0);
  }
`;

const ADVECT_FRAGMENT = /* glsl */ `
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform vec2 uTexelSize;
  uniform float uDt;
  uniform float uDissipation;
  varying vec2 vUv;

  void main() {
    vec2 vel = texture2D(uVelocity, vUv).xy;
    vec2 coord = clamp(vUv - uDt * vel, uTexelSize * 0.5, 1.0 - uTexelSize * 0.5);
    vec4 result = texture2D(uSource, coord);
    gl_FragColor = result * uDissipation;
  }
`;

const CURL_FRAGMENT = /* glsl */ `
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    float L = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).y;
    float R = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).y;
    float T = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).x;
    float vorticity = R - L - T + B;
    gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
  }
`;

const VORTICITY_FRAGMENT = /* glsl */ `
  uniform sampler2D uVelocity;
  uniform sampler2D uCurl;
  uniform vec2 uTexelSize;
  uniform float uCurlStrength;
  uniform float uDt;
  varying vec2 vUv;

  void main() {
    float L = texture2D(uCurl, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uCurl, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uCurl, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uCurl, vUv - vec2(0.0, uTexelSize.y)).x;
    float C = texture2D(uCurl, vUv).x;

    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= length(force) + 0.0001;
    force *= uCurlStrength * C;
    force.y *= -1.0;

    vec2 vel = texture2D(uVelocity, vUv).xy;
    vel += force * uDt;
    vel = clamp(vel, -8.0, 8.0);
    gl_FragColor = vec4(vel, 0.0, 1.0);
  }
`;

const DIVERGENCE_FRAGMENT = /* glsl */ `
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    float L = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).y;
    float B = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).y;

    vec2 C = texture2D(uVelocity, vUv).xy;
    if (vUv.x - uTexelSize.x < 0.0) L = -C.x;
    if (vUv.x + uTexelSize.x > 1.0) R = -C.x;
    if (vUv.y - uTexelSize.y < 0.0) B = -C.y;
    if (vUv.y + uTexelSize.y > 1.0) T = -C.y;

    float div = 0.5 * (R - L + T - B);
    gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
  }
`;

const CLEAR_FRAGMENT = /* glsl */ `
  uniform sampler2D uTexture;
  uniform float uValue;
  varying vec2 vUv;

  void main() {
    gl_FragColor = uValue * texture2D(uTexture, vUv);
  }
`;

const PRESSURE_FRAGMENT = /* glsl */ `
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
    float div = texture2D(uDivergence, vUv).x;
    float pressure = (L + R + B + T - div) * 0.25;
    gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
  }
`;

const GRADIENT_SUBTRACT_FRAGMENT = /* glsl */ `
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
    float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
    float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
    float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
    vec2 vel = texture2D(uVelocity, vUv).xy;
    vel -= 0.5 * vec2(R - L, T - B);
    gl_FragColor = vec4(vel, 0.0, 1.0);
  }
`;

const DISPLAY_FRAGMENT = /* glsl */ `
  uniform sampler2D uDye;
  varying vec2 vUv;

  void main() {
    vec3 c = max(texture2D(uDye, vUv).rgb, vec3(0.0));
    vec3 mapped = c / (vec3(1.0) + c * 0.65);
    float lum = max(mapped.r, max(mapped.g, mapped.b));
    float alpha = clamp(lum * 1.15, 0.0, 1.0);
    vec2 edge = smoothstep(vec2(0.0), vec2(0.08), vUv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - vUv);
    alpha *= edge.x * edge.y;
    gl_FragColor = vec4(mapped * alpha, alpha);
  }
`;

interface RenderTargetPair {
  read: THREE.WebGLRenderTarget;
  write: THREE.WebGLRenderTarget;
  swap: () => void;
  setSize: (w: number, h: number) => void;
  dispose: () => void;
}

function createRenderTarget(
  width: number,
  height: number,
  type: THREE.TextureDataType
): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(width, height, {
    type,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });
}

function createDoubleFbo(
  width: number,
  height: number,
  type: THREE.TextureDataType
): RenderTargetPair {
  let read = createRenderTarget(width, height, type);
  let write = createRenderTarget(width, height, type);
  return {
    get read() {
      return read;
    },
    get write() {
      return write;
    },
    swap() {
      const tmp = read;
      read = write;
      write = tmp;
    },
    setSize(w: number, h: number) {
      read.setSize(w, h);
      write.setSize(w, h);
    },
    dispose() {
      read.dispose();
      write.dispose();
    },
  };
}

function samplePaletteColor(palette: THREE.Color[], phase: number, out: THREE.Color): THREE.Color {
  if (palette.length === 0) return out.set("#10b981");
  if (palette.length === 1) return out.copy(palette[0]);
  const scaled = (((phase % 1) + 1) % 1) * palette.length;
  const i0 = Math.floor(scaled) % palette.length;
  const i1 = (i0 + 1) % palette.length;
  const frac = scaled - Math.floor(scaled);
  return out.copy(palette[i0]).lerp(palette[i1], frac);
}

const LiquidEtherBackground = ({
  colors,
  intensity = 0.55,
  mouseForce = 20,
  cursorSize = 100,
  resolution = 0.5,
  autoDemo = true,
  className,
}: LiquidEtherBackgroundProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const { isActive } = useViewportVisibility(containerRef);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const containerOpacity = clamp(0.15 + clamp(intensity, 0, 1) * 0.7, 0.15, 0.85);
  const clampedResolution = clamp(resolution, 0.15, 1.0);

  const parsedPalette = useMemo(() => {
    const source = colors && colors.length > 0 ? colors : [...DEFAULT_FLUID_COLORS];
    return source.map((hex) => {
      const [r, g, b] = parseColorToRgb(hex);
      return new THREE.Color(r / 255, g / 255, b / 255);
    });
  }, [colors]);

  const primaryTint = useMemo(() => {
    const first = colors && colors.length > 0 ? colors[0] : DEFAULT_FLUID_COLORS[0];
    const [r, g, b] = parseColorToRgb(first);
    return `rgba(${r}, ${g}, ${b}, 0.14)`;
  }, [colors]);

  const configRef = useRef({
    mouseForce,
    cursorSize,
    autoDemo,
    palette: parsedPalette,
    isActive,
  });
  configRef.current = {
    mouseForce,
    cursorSize,
    autoDemo,
    palette: parsedPalette,
    isActive,
  };

  const simRef = useRef<{
    startLoop: () => void;
    stopLoop: () => void;
    resizeSim: (res: number) => void;
  } | null>(null);

  // Initialize WebGL Navier-Stokes solver cleanly once (skipped under reduced motion)
  useEffect(() => {
    if (prefersReducedMotion) {
      setWebglUnavailable(false);
      return;
    }

    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;

    let renderer: THREE.WebGLRenderer | null = null;
    let canvas: HTMLCanvasElement | null = null;

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: "high-performance",
        depth: false,
        stencil: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      setWebglUnavailable(true);
      return;
    }

    const supportsHalfFloat =
      renderer.capabilities.isWebGL2
        ? Boolean(
            gl.getExtension("EXT_color_buffer_float") ||
              gl.getExtension("EXT_color_buffer_half_float")
          )
        : Boolean(
            gl.getExtension("OES_texture_half_float") &&
              gl.getExtension("OES_texture_half_float_linear")
          );

    if (!supportsHalfFloat) {
      renderer.dispose();
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);

    canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const rect = container.getBoundingClientRect();
    let viewWidth = Math.max(1, Math.round(rect.width || container.clientWidth || 640));
    let viewHeight = Math.max(1, Math.round(rect.height || container.clientHeight || 480));
    let cachedRect = {
      left: rect.left,
      top: rect.top,
      width: viewWidth,
      height: viewHeight,
    };
    renderer.setSize(viewWidth, viewHeight, false);

    const computeSimDims = (w: number, h: number, res: number) => {
      const simW = clamp(Math.round(w * res), 64, 512);
      const simH = clamp(Math.round(h * res), 64, 512);
      const dyeW = clamp(Math.round(w * Math.min(1, res * 1.4)), 128, 768);
      const dyeH = clamp(Math.round(h * Math.min(1, res * 1.4)), 128, 768);
      return { simW, simH, dyeW, dyeH };
    };

    let currentRes = clampedResolution;
    let dims = computeSimDims(viewWidth, viewHeight, currentRes);

    const texType = THREE.HalfFloatType;
    const velocity = createDoubleFbo(dims.simW, dims.simH, texType);
    const dye = createDoubleFbo(dims.dyeW, dims.dyeH, texType);
    const pressure = createDoubleFbo(dims.simW, dims.simH, texType);
    const divergence = createRenderTarget(dims.simW, dims.simH, texType);
    const curl = createRenderTarget(dims.simW, dims.simH, texType);

    // Probe FBO completeness once before running simulation loop
    renderer.setRenderTarget(velocity.write);
    renderer.clear();
    const fbStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    renderer.setRenderTarget(null);

    if (fbStatus !== gl.FRAMEBUFFER_COMPLETE) {
      velocity.dispose();
      dye.dispose();
      pressure.dispose();
      divergence.dispose();
      curl.dispose();
      renderer.dispose();
      canvas.remove();
      setWebglUnavailable(true);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.PlaneGeometry(2, 2);

    const createPassMaterial = (
      fragmentShader: string,
      uniforms: Record<string, THREE.IUniform>
    ) =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
      });

    const splatMat = createPassMaterial(SPLAT_FRAGMENT, {
      uTarget: { value: null },
      uPoint: { value: new THREE.Vector2(0.5, 0.5) },
      uValue: { value: new THREE.Vector3(0, 0, 0) },
      uRadius: { value: 0.08 },
      uAspect: { value: viewWidth / viewHeight },
    });

    const advectMat = createPassMaterial(ADVECT_FRAGMENT, {
      uVelocity: { value: null },
      uSource: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / dims.simW, 1 / dims.simH) },
      uDt: { value: 0.016 },
      uDissipation: { value: 0.985 },
    });

    const curlMat = createPassMaterial(CURL_FRAGMENT, {
      uVelocity: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / dims.simW, 1 / dims.simH) },
    });

    const vorticityMat = createPassMaterial(VORTICITY_FRAGMENT, {
      uVelocity: { value: null },
      uCurl: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / dims.simW, 1 / dims.simH) },
      uCurlStrength: { value: 18.0 },
      uDt: { value: 0.016 },
    });

    const divergenceMat = createPassMaterial(DIVERGENCE_FRAGMENT, {
      uVelocity: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / dims.simW, 1 / dims.simH) },
    });

    const clearMat = createPassMaterial(CLEAR_FRAGMENT, {
      uTexture: { value: null },
      uValue: { value: 0.8 },
    });

    const pressureMat = createPassMaterial(PRESSURE_FRAGMENT, {
      uPressure: { value: null },
      uDivergence: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / dims.simW, 1 / dims.simH) },
    });

    const gradientSubtractMat = createPassMaterial(GRADIENT_SUBTRACT_FRAGMENT, {
      uPressure: { value: null },
      uVelocity: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / dims.simW, 1 / dims.simH) },
    });

    const displayMat = createPassMaterial(DISPLAY_FRAGMENT, {
      uDye: { value: null },
    });

    const quad = new THREE.Mesh(geometry, displayMat);
    scene.add(quad);

    const blit = (
      material: THREE.ShaderMaterial,
      target: THREE.WebGLRenderTarget | null
    ) => {
      quad.material = material;
      renderer!.setRenderTarget(target);
      renderer!.render(scene, camera);
    };

    const tempColor = new THREE.Color();
    const pointer = {
      x: 0.5,
      y: 0.5,
      prevX: 0.5,
      prevY: 0.5,
      moved: false,
      lastUserInputAt: -10,
      hasInitialized: false,
    };

    const splatImpulse = (
      x: number,
      y: number,
      dx: number,
      dy: number,
      colorPhase: number
    ) => {
      const cfg = configRef.current;
      const minDim = Math.max(240, Math.min(viewWidth, viewHeight));
      const normRadius =
        cfg.cursorSize > 2
          ? clamp(cfg.cursorSize / minDim, 0.02, 0.35)
          : clamp(cfg.cursorSize, 0.02, 0.35);

      const aspect = viewWidth / Math.max(1, viewHeight);
      splatMat.uniforms.uAspect.value = aspect;
      splatMat.uniforms.uPoint.value.set(x, y);
      splatMat.uniforms.uRadius.value = normRadius * 0.55;

      // Velocity splat
      const forceScale = clamp(cfg.mouseForce, 1, 60) * 0.65;
      splatMat.uniforms.uTarget.value = velocity.read.texture;
      (splatMat.uniforms.uValue.value as THREE.Vector3).set(
        clamp(dx * forceScale, -6, 6),
        clamp(dy * forceScale, -6, 6),
        0
      );
      blit(splatMat, velocity.write);
      velocity.swap();

      // Dye splat sampled smoothly across configured colors
      const col = samplePaletteColor(cfg.palette, colorPhase, tempColor);
      const energy = clamp(Math.hypot(dx, dy) * 28, 0.08, 0.55);
      splatMat.uniforms.uRadius.value = normRadius * 0.72;
      splatMat.uniforms.uTarget.value = dye.read.texture;
      (splatMat.uniforms.uValue.value as THREE.Vector3).set(
        col.r * energy,
        col.g * energy,
        col.b * energy
      );
      blit(splatMat, dye.write);
      dye.swap();
    };

    // Seed initial gentle bloom so hero is rich from frame 1
    splatImpulse(0.36, 0.54, 0.04, 0.02, 0.1);
    splatImpulse(0.64, 0.44, -0.04, -0.02, 0.55);

    const updateCachedRect = () => {
      const r = container.getBoundingClientRect();
      cachedRect = {
        left: r.left,
        top: r.top,
        width: Math.max(1, r.width),
        height: Math.max(1, r.height),
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!configRef.current.isActive) return;
      const nx = (event.clientX - cachedRect.left) / cachedRect.width;
      const ny = 1 - (event.clientY - cachedRect.top) / cachedRect.height;
      if (nx < -0.1 || nx > 1.1 || ny < -0.1 || ny > 1.1) return;

      const clampedX = clamp(nx, 0, 1);
      const clampedY = clamp(ny, 0, 1);

      if (!pointer.hasInitialized) {
        pointer.prevX = clampedX;
        pointer.prevY = clampedY;
        pointer.hasInitialized = true;
      } else {
        pointer.prevX = pointer.x;
        pointer.prevY = pointer.y;
      }

      pointer.x = clampedX;
      pointer.y = clampedY;
      pointer.moved = true;
      pointer.lastUserInputAt = performance.now() * 0.001;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", updateCachedRect, { passive: true });

    const resizeSimulation = (newRes: number) => {
      currentRes = clamp(newRes, 0.15, 1.0);
      dims = computeSimDims(viewWidth, viewHeight, currentRes);
      velocity.setSize(dims.simW, dims.simH);
      dye.setSize(dims.dyeW, dims.dyeH);
      pressure.setSize(dims.simW, dims.simH);
      divergence.setSize(dims.simW, dims.simH);
      curl.setSize(dims.simW, dims.simH);
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      viewWidth = Math.max(1, Math.round(width));
      viewHeight = Math.max(1, Math.round(height));
      updateCachedRect();
      renderer?.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer?.setSize(viewWidth, viewHeight, false);
      resizeSimulation(currentRes);
    });
    resizeObserver.observe(container);

    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsedDemo = 0;
    let demoPrevX = 0.5;
    let demoPrevY = 0.5;
    let contextLost = false;

    const step = (now: number) => {
      rafId = null;
      if (contextLost || !configRef.current.isActive) return;

      const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      const nowSec = now * 0.001;

      if (pointer.moved) {
        const dx = pointer.x - pointer.prevX;
        const dy = pointer.y - pointer.prevY;
        pointer.moved = false;
        if (Math.abs(dx) > 0.0002 || Math.abs(dy) > 0.0002) {
          splatImpulse(pointer.x, pointer.y, dx, dy, nowSec * 0.14);
        }
      } else if (
        configRef.current.autoDemo &&
        nowSec - pointer.lastUserInputAt > 2.2
      ) {
        elapsedDemo += dt;
        const demoX = 0.5 + 0.28 * Math.sin(elapsedDemo * 0.65);
        const demoY =
          0.5 +
          0.22 * Math.sin(elapsedDemo * 1.15) * Math.cos(elapsedDemo * 0.45);
        const dx = (demoX - demoPrevX) * 0.7;
        const dy = (demoY - demoPrevY) * 0.7;
        demoPrevX = demoX;
        demoPrevY = demoY;
        splatImpulse(demoX, demoY, dx, dy, elapsedDemo * 0.1);
      }

      const simTexelX = 1 / dims.simW;
      const simTexelY = 1 / dims.simH;
      const dyeTexelX = 1 / dims.dyeW;
      const dyeTexelY = 1 / dims.dyeH;

      // 1. Curl & Vorticity confinement
      curlMat.uniforms.uVelocity.value = velocity.read.texture;
      curlMat.uniforms.uTexelSize.value.set(simTexelX, simTexelY);
      blit(curlMat, curl);

      vorticityMat.uniforms.uVelocity.value = velocity.read.texture;
      vorticityMat.uniforms.uCurl.value = curl.texture;
      vorticityMat.uniforms.uTexelSize.value.set(simTexelX, simTexelY);
      vorticityMat.uniforms.uDt.value = dt;
      blit(vorticityMat, velocity.write);
      velocity.swap();

      // 2. Divergence
      divergenceMat.uniforms.uVelocity.value = velocity.read.texture;
      divergenceMat.uniforms.uTexelSize.value.set(simTexelX, simTexelY);
      blit(divergenceMat, divergence);

      // 3. Pressure clear & Jacobi Poisson iterations
      clearMat.uniforms.uTexture.value = pressure.read.texture;
      clearMat.uniforms.uValue.value = 0.8;
      blit(clearMat, pressure.write);
      pressure.swap();

      pressureMat.uniforms.uDivergence.value = divergence.texture;
      pressureMat.uniforms.uTexelSize.value.set(simTexelX, simTexelY);
      for (let i = 0; i < 18; i++) {
        pressureMat.uniforms.uPressure.value = pressure.read.texture;
        blit(pressureMat, pressure.write);
        pressure.swap();
      }

      // 4. Gradient subtract
      gradientSubtractMat.uniforms.uPressure.value = pressure.read.texture;
      gradientSubtractMat.uniforms.uVelocity.value = velocity.read.texture;
      gradientSubtractMat.uniforms.uTexelSize.value.set(simTexelX, simTexelY);
      blit(gradientSubtractMat, velocity.write);
      velocity.swap();

      // 5. Advect velocity
      advectMat.uniforms.uVelocity.value = velocity.read.texture;
      advectMat.uniforms.uSource.value = velocity.read.texture;
      advectMat.uniforms.uTexelSize.value.set(simTexelX, simTexelY);
      advectMat.uniforms.uDt.value = dt;
      advectMat.uniforms.uDissipation.value = Math.pow(0.45, dt);
      blit(advectMat, velocity.write);
      velocity.swap();

      // 6. Advect dye
      advectMat.uniforms.uVelocity.value = velocity.read.texture;
      advectMat.uniforms.uSource.value = dye.read.texture;
      advectMat.uniforms.uTexelSize.value.set(dyeTexelX, dyeTexelY);
      advectMat.uniforms.uDt.value = dt;
      advectMat.uniforms.uDissipation.value = Math.pow(0.48, dt);
      blit(advectMat, dye.write);
      dye.swap();

      // 7. Output composite to screen
      renderer!.setRenderTarget(null);
      renderer!.clear();
      displayMat.uniforms.uDye.value = dye.read.texture;
      blit(displayMat, null);

      rafId = window.requestAnimationFrame(step);
    };

    const startLoop = () => {
      if (rafId === null && !contextLost && configRef.current.isActive) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(step);
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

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

    simRef.current = {
      startLoop,
      stopLoop,
      resizeSim: resizeSimulation,
    };

    if (configRef.current.isActive) {
      startLoop();
    }

    return () => {
      simRef.current = null;
      stopLoop();
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", updateCachedRect);
      canvas?.removeEventListener("webglcontextlost", onContextLost);
      canvas?.removeEventListener("webglcontextrestored", onContextRestored);

      velocity.dispose();
      dye.dispose();
      pressure.dispose();
      divergence.dispose();
      curl.dispose();

      geometry.dispose();
      splatMat.dispose();
      advectMat.dispose();
      curlMat.dispose();
      vorticityMat.dispose();
      divergenceMat.dispose();
      clearMat.dispose();
      pressureMat.dispose();
      gradientSubtractMat.dispose();
      displayMat.dispose();

      renderer?.dispose();
      renderer?.forceContextLoss();
      canvas?.remove();
    };
    // Only recreate solver when reduced motion preference toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefersReducedMotion]);

  // Pause/resume rAF cleanly on IntersectionObserver or document.hidden changes
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    if (isActive && !prefersReducedMotion) {
      sim.startLoop();
    } else {
      sim.stopLoop();
    }
  }, [isActive, prefersReducedMotion]);

  // Live update FBO resolution if prop changes
  useEffect(() => {
    simRef.current?.resizeSim(clampedResolution);
  }, [clampedResolution]);

  if (prefersReducedMotion || webglUnavailable) {
    return (
      <div
        ref={containerRef}
        aria-hidden="true"
        data-reduced-motion={prefersReducedMotion ? "true" : undefined}
        className={cn(
          "pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500",
          className
        )}
        style={{
          opacity: containerOpacity,
          background: `radial-gradient(ellipse 70% 60% at 50% 40%, ${primaryTint}, transparent 75%)`,
        }}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-500",
        className
      )}
      style={{ opacity: containerOpacity }}
    />
  );
};

export default LiquidEtherBackground;
