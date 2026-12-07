import { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Text, OrbitControls, Billboard } from "@react-three/drei";
import { useNavigate } from "react-router-dom";
import {
  portfolioData as initialData,
} from "@/data/portfolioData";
import { useEffectiveTheme } from "@/hooks/useEffectiveTheme";
import { useCMSData } from "@/context/CMSContext";
import * as THREE from "three";
import { useTheme } from "@/hooks/useTheme";
import { ArrowUpRight, X } from "lucide-react";

type DomainOrbitId = "core" | "agentic" | "infra";

interface ToolNode {
  name: string;
  orbit: DomainOrbitId;
  orbitRadius: number;
  position: [number, number, number];
}

interface SynapseArc {
  source: ToolNode;
  target: ToolNode;
  curve: THREE.QuadraticBezierCurve3;
  linePoints: THREE.Vector3[];
  phase: number;
}

/**
 * Classifies each tool into Inner (Core AI/ML), Mid (Agentic & RAG), or Outer (Infra & Cloud) orbit.
 */
function classifyToolOrbit(tool: string): DomainOrbitId {
  const t = tool.trim().toLowerCase();
  if (
    /rag|agent|langchain|langgraph|mcp|llm|openai|gemini|groq|deepgram|elevenlabs|pipecat|chroma|pinecone|voice|generative|nlp/.test(
      t
    )
  ) {
    return "agentic";
  }
  if (
    /docker|fastapi|flask|aws|ec2|s3|iam|vpc|git|github|mongo|mysql|sql|mlflow|streamlit|cloud|ci|vercel|react|vite/.test(
      t
    )
  ) {
    return "infra";
  }
  return "core";
}

/**
 * Simplified macro-continent bounding polygon approximation in lat/lon (degrees)
 * so the 3D Fibonacci Earth renders recognizable continental clusters without external textures.
 */
function isPointOnLand(latDeg: number, lonDeg: number): boolean {
  // North America
  if (latDeg >= 15 && latDeg <= 72 && lonDeg >= -168 && lonDeg <= -52) {
    if (latDeg > 55 && lonDeg > -75) return true;
    if (latDeg < 30 && lonDeg < -118) return false;
    return Math.sin(latDeg * 0.23 + lonDeg * 0.11) > -0.35;
  }
  // South America
  if (latDeg >= -56 && latDeg <= 12 && lonDeg >= -82 && lonDeg <= -34) {
    if (latDeg < -18 && lonDeg < -72) return false;
    return Math.cos(latDeg * 0.15 + lonDeg * 0.17) > -0.45;
  }
  // Europe
  if (latDeg >= 36 && latDeg <= 71 && lonDeg >= -10 && lonDeg <= 45) {
    return Math.sin(latDeg * 0.3 + lonDeg * 0.2) > -0.35;
  }
  // Africa
  if (latDeg >= -35 && latDeg <= 36 && lonDeg >= -18 && lonDeg <= 51) {
    if (latDeg < 5 && lonDeg < 8) return false;
    return Math.cos(latDeg * 0.14 - lonDeg * 0.14) > -0.42;
  }
  // Asia / India / SE Asia
  if (latDeg >= 5 && latDeg <= 75 && lonDeg >= 45 && lonDeg <= 145) {
    if (latDeg < 18 && lonDeg < 68) return false;
    return Math.sin(latDeg * 0.18 + lonDeg * 0.12) > -0.45;
  }
  // Australia
  if (latDeg >= -40 && latDeg <= -11 && lonDeg >= 112 && lonDeg <= 154) {
    return Math.cos(latDeg * 0.2 + lonDeg * 0.2) > -0.35;
  }
  return false;
}

const useThreeThemeColors = () => {
  const { theme } = useTheme();
  const settings = useCMSData((d) => d.settings);
  const techStack = useCMSData((d) => d.techStack);
  const effective = useEffectiveTheme(settings);

  const [colors, setColors] = useState({
    primary: effective.accentColor || "#10b981",
    accent: effective.accentColor || "#10b981",
    isDarkSurface: theme === "dark",
  });

  useEffect(() => {
    const readSurfaceColors = () => {
      const shell =
        document.querySelector<HTMLElement>(".portfolio-theme-shell") ||
        document.documentElement;
      const computed = getComputedStyle(shell);
      const rawPrimary = computed.getPropertyValue("--primary").trim();
      const rawAccent = computed.getPropertyValue("--accent").trim();
      const colorScheme = computed.colorScheme;

      const formatHsl = (raw: string, fallback: string) =>
        raw ? `hsl(${raw.replace(/\s+/g, ", ")})` : fallback;

      const primary =
        effective.accentColor || formatHsl(rawPrimary, "#10b981");
      const accent =
        rawAccent ? formatHsl(rawAccent, primary) : primary;
      const isDarkSurface =
        colorScheme === "dark" ||
        (colorScheme !== "light" &&
          document.documentElement.classList.contains("dark"));

      setColors({ primary, accent, isDarkSurface });
    };

    const timer = setTimeout(readSurfaceColors, 40);
    return () => clearTimeout(timer);
  }, [theme, techStack, effective.accentColor, effective.preset]);

  return colors;
};

/**
 * Lat/Long Fibonacci Particle Dot-Map Continent Earth
 */
const FibonacciContinentEarth = ({
  primary,
  accent,
  isDarkSurface,
}: {
  primary: string;
  accent: string;
  isDarkSurface: boolean;
}) => {
  const ref = useRef<THREE.Group>(null);

  const { landPositions, oceanPositions } = useMemo(() => {
    const samples = 1100;
    const radius = 1.24;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const land: number[] = [];
    const ocean: number[] = [];

    for (let i = 0; i < samples; i++) {
      const yNorm = 1 - (i / (samples - 1)) * 2;
      const rSlice = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = goldenAngle * i;
      const xNorm = Math.cos(theta) * rSlice;
      const zNorm = Math.sin(theta) * rSlice;

      const latDeg = Math.asin(yNorm) * (180 / Math.PI);
      const lonDeg = Math.atan2(zNorm, xNorm) * (180 / Math.PI);

      const x = xNorm * radius;
      const y = yNorm * radius;
      const z = zNorm * radius;

      if (isPointOnLand(latDeg, lonDeg)) {
        land.push(x, y, z);
      } else if (i % 3 === 0) {
        ocean.push(x, y, z);
      }
    }

    return {
      landPositions: new Float32Array(land),
      oceanPositions: new Float32Array(ocean),
    };
  }, []);

  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.getElapsedTime() * 0.09;
    }
  });

  return (
    <group ref={ref}>
      {/* Faint translucent ocean core */}
      <mesh>
        <sphereGeometry args={[1.19, 28, 28]} />
        <meshBasicMaterial
          color={primary}
          transparent
          opacity={isDarkSurface ? 0.07 : 0.05}
        />
      </mesh>
      {/* Equator & meridian guides */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.25, 0.004, 8, 96]} />
        <meshBasicMaterial color={primary} transparent opacity={0.22} />
      </mesh>
      {/* Continent Fibonacci particle cloud */}
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={landPositions.length / 3}
            array={landPositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          color={primary}
          size={0.044}
          sizeAttenuation={true}
          transparent
          opacity={isDarkSurface ? 0.9 : 0.95}
          depthWrite={false}
        />
      </points>
      {/* Sparse ocean latitude dots */}
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={oceanPositions.length / 3}
            array={oceanPositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          color={accent}
          size={0.018}
          sizeAttenuation={true}
          transparent
          opacity={isDarkSurface ? 0.2 : 0.25}
          depthWrite={false}
        />
      </points>
    </group>
  );
};

interface ArcPacketProps {
  arc: SynapseArc;
  highlighted: boolean;
  dimmed: boolean;
  primary: string;
}

const SynapseArcEdge = ({ arc, highlighted, dimmed, primary }: ArcPacketProps) => {
  const packetRef = useRef<THREE.Mesh>(null);

  const opacity = highlighted ? 0.95 : dimmed ? 0.1 : 0.34;

  const lineObj = useMemo(() => {
    const geom = new THREE.BufferGeometry().setFromPoints(arc.linePoints);
    const mat = new THREE.LineBasicMaterial({
      color: primary,
      transparent: true,
      opacity,
    });
    return new THREE.Line(geom, mat);
  }, [arc.linePoints]);

  useEffect(() => {
    const mat = lineObj.material as THREE.LineBasicMaterial;
    mat.color.set(primary);
    mat.opacity = opacity;
    mat.needsUpdate = true;
  }, [lineObj, primary, opacity]);

  useEffect(() => {
    return () => {
      lineObj.geometry.dispose();
      (lineObj.material as THREE.LineBasicMaterial).dispose();
    };
  }, [lineObj]);

  useFrame(({ clock }) => {
    if (packetRef.current) {
      const t = (clock.getElapsedTime() * (highlighted ? 0.55 : 0.32) + arc.phase) % 1;
      const pt = arc.curve.getPoint(t);
      packetRef.current.position.copy(pt);
    }
  });

  return (
    <group>
      <primitive object={lineObj} />
      {!dimmed && (
        <mesh ref={packetRef}>
          <sphereGeometry args={[highlighted ? 0.052 : 0.032, 10, 10]} />
          <meshBasicMaterial color={primary} transparent opacity={highlighted ? 1 : 0.78} />
        </mesh>
      )}
    </group>
  );
};

interface TechLabelNodeProps {
  node: ToolNode;
  isSelected: boolean;
  isConnected: boolean;
  hasSelection: boolean;
  primary: string;
  outlineColor: string;
  onSelect: (name: string) => void;
}

const TechLabelNode = ({
  node,
  isSelected,
  isConnected,
  hasSelection,
  primary,
  outlineColor,
  onSelect,
}: TechLabelNodeProps) => {
  const [hovered, setHovered] = useState(false);

  const active = isSelected || isConnected || !hasSelection;
  const opacity = isSelected || isConnected ? 1 : hasSelection ? 0.32 : 0.95;

  return (
    <Billboard position={node.position} follow={true}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect(node.name);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        {(isSelected || hovered) && (
          <mesh position={[0, 0, -0.02]}>
            <ringGeometry args={[0.16, 0.21, 24]} />
            <meshBasicMaterial color={primary} transparent opacity={0.55} />
          </mesh>
        )}
        <Text
          fontSize={isSelected || hovered ? 0.24 : active ? 0.19 : 0.155}
          color={primary}
          fillOpacity={opacity}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.015}
          outlineColor={outlineColor}
        >
          {node.name}
        </Text>
      </group>
    </Billboard>
  );
};

const ORBIT_TILTS: Record<DomainOrbitId, [number, number, number]> = {
  core: [0.18, 0, 0.12],
  agentic: [0.55, 0.3, -0.25],
  infra: [-0.48, -0.25, 0.22],
};

interface SceneProps {
  selectedTool: string | null;
  onSelectTool: (name: string) => void;
  nodes: ToolNode[];
  arcs: SynapseArc[];
  connectedSet: Set<string>;
}

const Scene = ({ selectedTool, onSelectTool, nodes, arcs, connectedSet }: SceneProps) => {
  const { primary, accent, isDarkSurface } = useThreeThemeColors();
  const labelOutlineColor = isDarkSurface ? "#0B0C0E" : "#FBFBF9";

  const coreOrbitRef = useRef<THREE.Group>(null);
  const agenticOrbitRef = useRef<THREE.Group>(null);
  const infraOrbitRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (coreOrbitRef.current) coreOrbitRef.current.rotation.y = t * 0.08;
    if (agenticOrbitRef.current) agenticOrbitRef.current.rotation.y = -t * 0.055;
    if (infraOrbitRef.current) infraOrbitRef.current.rotation.y = t * 0.04;
  });

  const nodesByOrbit = useMemo(() => {
    const grouped: Record<DomainOrbitId, ToolNode[]> = {
      core: [],
      agentic: [],
      infra: [],
    };
    nodes.forEach((n) => grouped[n.orbit].push(n));
    return grouped;
  }, [nodes]);

  const selectedLower = selectedTool?.trim().toLowerCase() ?? null;

  return (
    <group>
      <ambientLight intensity={0.75} />

      <FibonacciContinentEarth
        primary={primary}
        accent={accent}
        isDarkSurface={isDarkSurface}
      />

      {/* Inner Orbit Ring: Core AI/ML */}
      <group rotation={ORBIT_TILTS.core} ref={coreOrbitRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.95, 0.005, 8, 96]} />
          <meshBasicMaterial color={primary} transparent opacity={0.22} />
        </mesh>
        {nodesByOrbit.core.map((node) => {
          const lower = node.name.trim().toLowerCase();
          return (
            <TechLabelNode
              key={node.name}
              node={node}
              isSelected={selectedLower === lower}
              isConnected={connectedSet.has(lower)}
              hasSelection={Boolean(selectedLower)}
              primary={primary}
              outlineColor={labelOutlineColor}
              onSelect={onSelectTool}
            />
          );
        })}
      </group>

      {/* Mid Orbit Ring: Agentic & RAG */}
      <group rotation={ORBIT_TILTS.agentic} ref={agenticOrbitRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.45, 0.005, 8, 96]} />
          <meshBasicMaterial color={primary} transparent opacity={0.18} />
        </mesh>
        {nodesByOrbit.agentic.map((node) => {
          const lower = node.name.trim().toLowerCase();
          return (
            <TechLabelNode
              key={node.name}
              node={node}
              isSelected={selectedLower === lower}
              isConnected={connectedSet.has(lower)}
              hasSelection={Boolean(selectedLower)}
              primary={primary}
              outlineColor={labelOutlineColor}
              onSelect={onSelectTool}
            />
          );
        })}
      </group>

      {/* Outer Orbit Ring: Infra & Cloud Deploy */}
      <group rotation={ORBIT_TILTS.infra} ref={infraOrbitRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.88, 0.005, 8, 96]} />
          <meshBasicMaterial color={primary} transparent opacity={0.14} />
        </mesh>
        {nodesByOrbit.infra.map((node) => {
          const lower = node.name.trim().toLowerCase();
          return (
            <TechLabelNode
              key={node.name}
              node={node}
              isSelected={selectedLower === lower}
              isConnected={connectedSet.has(lower)}
              hasSelection={Boolean(selectedLower)}
              primary={primary}
              outlineColor={labelOutlineColor}
              onSelect={onSelectTool}
            />
          );
        })}
      </group>

      {/* QuadraticBezierCurve3 Glowing Synapse Arcs + Packet Pulses */}
      {arcs.map((arc, idx) => {
        const sLower = arc.source.name.trim().toLowerCase();
        const tLower = arc.target.name.trim().toLowerCase();
        const isHighlighted =
          Boolean(selectedLower) &&
          (sLower === selectedLower || tLower === selectedLower);
        const isDimmed = Boolean(selectedLower) && !isHighlighted;
        return (
          <SynapseArcEdge
            key={`${arc.source.name}-${arc.target.name}-${idx}`}
            arc={arc}
            highlighted={isHighlighted}
            dimmed={isDimmed}
            primary={primary}
          />
        );
      })}
    </group>
  );
};

const TechSphere = ({ compact = false }: { compact?: boolean }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);
  const [selectedTool, setSelectedTool] = useState<string | null>(null);
  const navigate = useNavigate();

  const techStack = useCMSData((d) => d.techStack) || initialData.techStack;
  const projects = useCMSData((d) => d.projects) || initialData.projects;

  const tools = useMemo(() => {
    const base = [
      ...(techStack?.featured || initialData.techStack.featured || []),
      ...(techStack?.all || []),
    ]
      .map((t) => String(t).trim())
      .filter(Boolean);
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const t of base) {
      const k = t.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(t);
      }
    }
    return unique.slice(0, 18);
  }, [techStack]);

  // Build Orbit Nodes arranged cleanly across Inner (Core), Mid (Agentic/RAG), Outer (Infra)
  const nodes: ToolNode[] = useMemo(() => {
    const byOrbit: Record<DomainOrbitId, string[]> = { core: [], agentic: [], infra: [] };
    tools.forEach((t) => byOrbit[classifyToolOrbit(t)].push(t));

    const radii: Record<DomainOrbitId, number> = { core: 1.95, agentic: 2.45, infra: 2.88 };
    const result: ToolNode[] = [];

    (["core", "agentic", "infra"] as DomainOrbitId[]).forEach((orbit) => {
      const list = byOrbit[orbit];
      const r = radii[orbit];
      list.forEach((name, idx) => {
        const angle = (idx / Math.max(1, list.length)) * Math.PI * 2;
        result.push({
          name,
          orbit,
          orbitRadius: r,
          position: [
            Math.cos(angle) * r,
            Math.sin(angle * 2) * 0.14,
            Math.sin(angle) * r,
          ],
        });
      });
    });

    return result;
  }, [tools]);

  // Rotate local orbit node coords into world space for static QuadraticBezier arc geometry
  const arcs: SynapseArc[] = useMemo(() => {
    const nodeByName = new Map<string, ToolNode>();
    const worldPos = (n: ToolNode) => {
      const euler = new THREE.Euler(...ORBIT_TILTS[n.orbit]);
      return new THREE.Vector3(...n.position).applyEuler(euler);
    };
    nodes.forEach((n) => nodeByName.set(n.name.trim().toLowerCase(), n));

    const configured = techStack?.connections || initialData.techStack.connections || [];
    const defaultPairs: [string, string][] = [
      ["Python", "FastAPI"],
      ["FastAPI", "Docker"],
      ["Docker", "AWS"],
      ["Python", "RAG"],
      ["RAG", "LangChain"],
    ];

    const pairs = configured.length > 0 ? configured : defaultPairs;
    const out: SynapseArc[] = [];

    pairs.forEach(([rawA, rawB], i) => {
      const source = nodeByName.get(String(rawA).trim().toLowerCase());
      const target = nodeByName.get(String(rawB).trim().toLowerCase());
      if (!source || !target || source === target) return;

      const p0 = worldPos(source);
      const p2 = worldPos(target);
      const mid = p0.clone().add(p2).multiplyScalar(0.5);
      const archHeight = Math.max(1.8, mid.length() + 0.85);
      mid.normalize().multiplyScalar(archHeight);

      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
      out.push({
        source,
        target,
        curve,
        linePoints: curve.getPoints(28),
        phase: (i * 0.27) % 1,
      });
    });

    return out;
  }, [nodes, techStack?.connections]);

  const connectedPeers = useMemo(() => {
    if (!selectedTool) return new Set<string>();
    const sel = selectedTool.trim().toLowerCase();
    const peers = new Set<string>();
    arcs.forEach((a) => {
      const s = a.source.name.trim().toLowerCase();
      const t = a.target.name.trim().toLowerCase();
      if (s === sel) peers.add(t);
      if (t === sel) peers.add(s);
    });
    return peers;
  }, [selectedTool, arcs]);

  const matchingProjects = useMemo(() => {
    if (!selectedTool) return [];
    const needle = selectedTool.trim().toLowerCase();
    return (projects || []).filter((p) => {
      const techHit = Array.isArray(p.tech)
        ? p.tech.some((t) => String(t).toLowerCase().includes(needle))
        : false;
      const textHit =
        String(p.description || "").toLowerCase().includes(needle) ||
        String(p.architecture || "").toLowerCase().includes(needle);
      return techHit || textHit;
    });
  }, [selectedTool, projects]);

  const handleToggleTool = (name: string) => {
    setSelectedTool((prev) =>
      prev && prev.trim().toLowerCase() === name.trim().toLowerCase() ? null : name
    );
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { rootMargin: "200px" }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className={
        compact
          ? "grid lg:grid-cols-[1fr,300px] min-h-[430px]"
          : "section-padding relative overflow-hidden bg-background"
      }
    >
      {/* Left: 3D Dotted Continent Earth + Category Orbits + Quadratic Arcs */}
      <div
        className="relative w-full h-[380px] sm:h-[430px]"
        ref={containerRef}
      >
        <div className="relative z-10 w-full h-full cursor-grab active:cursor-grabbing">
          <Canvas
            camera={{ position: [0, 0.4, 8.2], fov: 44 }}
            dpr={[1, 1.5]}
            gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
            frameloop={isInView ? "always" : "never"}
            onPointerMissed={() => setSelectedTool(null)}
          >
            <Suspense fallback={null}>
              <Scene
                selectedTool={selectedTool}
                onSelectTool={handleToggleTool}
                nodes={nodes}
                arcs={arcs}
                connectedSet={connectedPeers}
              />
              <OrbitControls
                enableZoom={false}
                enablePan={false}
                rotateSpeed={0.5}
                autoRotate={false}
                dampingFactor={0.05}
                enableDamping={true}
              />
            </Suspense>
          </Canvas>
        </div>

        {/* Top-left Orbit Legend */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 text-[10px] font-mono text-muted-foreground pointer-events-none">
          <span className="px-2 py-0.5 rounded bg-background/85 border border-border">
            Inner: Core AI/ML
          </span>
          <span className="px-2 py-0.5 rounded bg-background/85 border border-border">
            Mid: Agentic/RAG
          </span>
          <span className="px-2 py-0.5 rounded bg-background/85 border border-border">
            Outer: Infra
          </span>
        </div>

        <div className="absolute bottom-3 right-3 text-[11px] font-mono text-muted-foreground pointer-events-none">
          Click node to inspect · Drag to orbit
        </div>
      </div>

      {/* Right: Interactive Click-to-Inspect Side Strip */}
      <aside className="border-t lg:border-t-0 lg:border-l border-border bg-secondary/20 p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            {selectedTool ? "Inspected Node" : "Synapse Inspector"}
          </span>
          {selectedTool && (
            <button
              type="button"
              onClick={() => setSelectedTool(null)}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground hover:text-foreground"
            >
              <X size={12} /> Clear
            </button>
          )}
        </div>

        {/* Quick-tap pills (helpful on touch or fast jump) */}
        <div className="flex flex-wrap gap-1.5">
          {nodes.slice(0, 10).map((n) => {
            const active =
              selectedTool?.trim().toLowerCase() === n.name.trim().toLowerCase();
            return (
              <button
                key={n.name}
                type="button"
                onClick={() => handleToggleTool(n.name)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {n.name}
              </button>
            );
          })}
        </div>

        {selectedTool ? (
          <div data-lenis-prevent="true" className="space-y-3 pt-1 border-t border-border/60 overflow-y-auto overscroll-contain max-h-[260px]">
            <div>
              <h4 className="font-heading font-semibold text-sm text-foreground">
                {selectedTool}
              </h4>
              {connectedPeers.size > 0 && (
                <p className="text-[11px] font-mono text-primary mt-1">
                  Synapses:{" "}
                  {Array.from(connectedPeers)
                    .map((p) => nodes.find((n) => n.name.toLowerCase() === p)?.name || p)
                    .join(" · ")}
                </p>
              )}
            </div>

            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
                Matching Shipped Projects ({matchingProjects.length})
              </p>
              {matchingProjects.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Core infrastructure / workflow skill used across systems.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {matchingProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => navigate(`/project/${p.id}`)}
                      className="w-full text-left p-2 rounded-md border border-border bg-background hover:border-primary/60 transition-colors flex items-start justify-between gap-2 group"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate group-hover:text-primary">
                          {p.title}
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground truncate">
                          {p.domain || "AI System"}
                        </div>
                      </div>
                      <ArrowUpRight size={13} className="text-muted-foreground shrink-0 mt-0.5 group-hover:text-primary" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground leading-relaxed pt-1 border-t border-border/60">
            Click any orbiting tool node or pill above to highlight its glowing{" "}
            <strong className="text-foreground">Synapse</strong> arc links and view matching shipped projects.
          </p>
        )}
      </aside>
    </div>
  );
};

export default TechSphere;
