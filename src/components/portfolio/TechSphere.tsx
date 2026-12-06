import { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Text, Float, OrbitControls, Billboard } from "@react-three/drei";
import {
  portfolioData as initialData,
  resolveEffectiveThemeSettings,
} from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import * as THREE from "three";
import { useTheme } from "@/hooks/useTheme";

const useThreeThemeColors = () => {
  const { theme } = useTheme();
  const settings = useCMSData((d) => d.settings);
  const techStack = useCMSData((d) => d.techStack);
  const effective = resolveEffectiveThemeSettings(settings);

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

interface TechLabelProps {
  text: string;
  position: [number, number, number];
  color: string;
  outlineColor: string;
}

const TechLabel = ({ text, position, color, outlineColor }: TechLabelProps) => (
  <Billboard position={position} follow={true}>
    <Text
      fontSize={0.21}
      color={color}
      anchorX="center"
      anchorY="middle"
      outlineWidth={0.014}
      outlineColor={outlineColor}
    >
      {text}
    </Text>
  </Billboard>
);

interface SynapseLinesProps {
  positions: [number, number, number][];
  tools: string[];
  connections?: string[][];
  color: string;
}

const SynapseLines = ({ positions, tools, connections, color }: SynapseLinesProps) => {
  const ref = useRef<THREE.LineSegments>(null);

  const lineGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const points: number[] = [];

    const toolToIndexMap = new Map<string, number>();
    tools.forEach((t, i) => toolToIndexMap.set(t.trim().toLowerCase(), i));

    if (connections && connections.length > 0) {
      connections.forEach(([t1, t2]) => {
        const idx1 = toolToIndexMap.get(t1.trim().toLowerCase());
        const idx2 = toolToIndexMap.get(t2.trim().toLowerCase());
        if (idx1 !== undefined && idx2 !== undefined) {
          points.push(...positions[idx1], ...positions[idx2]);
        }
      });
    }

    if (points.length === 0) {
      for (let i = 0; i < positions.length; i++) {
        const p1 = new THREE.Vector3(...positions[i]);
        const distances = positions
          .map((p, idx) => ({ idx, dist: p1.distanceTo(new THREE.Vector3(...p)) }))
          .filter((d) => d.idx !== i)
          .sort((a, b) => a.dist - b.dist)
          .slice(0, 2);

        distances.forEach((d) => {
          points.push(...positions[i], ...positions[d.idx]);
        });
      }
    }

    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return geometry;
  }, [positions, tools, connections]);

  useFrame(({ clock }) => {
    if (ref.current) {
      const material = ref.current.material as THREE.LineBasicMaterial;
      material.opacity = 0.22 + Math.sin(clock.getElapsedTime() * 1.4) * 0.08;
    }
  });

  return (
    <lineSegments ref={ref} geometry={lineGeometry}>
      <lineBasicMaterial color={color} transparent opacity={0.26} />
    </lineSegments>
  );
};

const DataField = ({ color }: { color: string }) => {
  const ref = useRef<THREE.Points>(null);

  const [positions] = useState(() => {
    const pos = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const r = 3.85;
      const theta = 2 * Math.PI * Math.random();
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
    }
    return pos;
  });

  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y -= delta / 26;
    }
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={positions.length / 3}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={0.024}
        sizeAttenuation={true}
        transparent
        opacity={0.38}
        depthWrite={false}
      />
    </points>
  );
};

const SphereShell = ({ color, isDarkSurface }: { color: string; isDarkSurface: boolean }) => {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.getElapsedTime() * 0.035;
    }
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[3.15, 22, 22]} />
      <meshBasicMaterial
        color={color}
        wireframe
        opacity={isDarkSurface ? 0.08 : 0.14}
        transparent
      />
    </mesh>
  );
};

/**
 * Orbital Holo-Globe Core: Replaces the flat metallic cube (which rendered black
 * without an environment map) with a translucent Earth-inspired wireframe sphere,
 * orbital latitude rings, and glowing accent nucleus.
 */
const HoloEarthCore = ({
  primary,
  accent,
  isDarkSurface,
}: {
  primary: string;
  accent: string;
  isDarkSurface: boolean;
}) => {
  const coreRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.25;
    }
    if (ringARef.current) {
      ringARef.current.rotation.z = t * 0.65;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z = -t * 0.45;
    }
  });

  return (
    <group ref={coreRef}>
      {/* Translucent glass inner core (never renders pure black) */}
      <mesh>
        <icosahedronGeometry args={[0.62, 1]} />
        <meshBasicMaterial
          color={primary}
          transparent
          opacity={isDarkSurface ? 0.18 : 0.12}
        />
      </mesh>
      {/* Clean geodesic Earth wireframe */}
      <mesh>
        <icosahedronGeometry args={[0.64, 1]} />
        <meshBasicMaterial
          color={primary}
          wireframe
          transparent
          opacity={isDarkSurface ? 0.65 : 0.78}
        />
      </mesh>
      {/* Orbital rings */}
      <mesh ref={ringARef} rotation={[Math.PI / 2.6, 0.2, 0]}>
        <torusGeometry args={[1.05, 0.012, 12, 96]} />
        <meshBasicMaterial color={accent} transparent opacity={0.45} />
      </mesh>
      <mesh ref={ringBRef} rotation={[-Math.PI / 3.2, -0.35, 0]}>
        <torusGeometry args={[1.28, 0.009, 12, 96]} />
        <meshBasicMaterial color={primary} transparent opacity={0.28} />
      </mesh>
      {/* North pole satellite node */}
      <mesh position={[0, 0.72, 0]}>
        <sphereGeometry args={[0.055, 16, 16]} />
        <meshBasicMaterial color={accent} />
      </mesh>
    </group>
  );
};

const Scene = () => {
  const { primary, accent, isDarkSurface } = useThreeThemeColors();
  const techStack = useCMSData((d) => d.techStack) || initialData.techStack;
  const tools = techStack?.featured || initialData.techStack.featured;
  const groupRef = useRef<THREE.Group>(null);
  const labelsGroupRef = useRef<THREE.Group>(null);

  const labelOutlineColor = isDarkSurface ? "#0B0C0E" : "#FBFBF9";

  const positions = useMemo(() => {
    const count = tools.length;
    return tools.map((_, i) => {
      const phi = Math.acos(-1 + (2 * i) / count);
      const theta = Math.sqrt(count * Math.PI) * phi;
      const r = 2.42;
      return [
        r * Math.cos(theta) * Math.sin(phi),
        r * Math.sin(theta) * Math.sin(phi),
        r * Math.cos(phi),
      ] as [number, number, number];
    });
  }, [tools]);

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y = time * 0.08;
    }
    if (labelsGroupRef.current) {
      labelsGroupRef.current.position.y = Math.sin(time * 0.45) * 0.1;
      labelsGroupRef.current.position.x = Math.cos(time * 0.35) * 0.07;
    }
  });

  return (
    <group ref={groupRef}>
      <ambientLight intensity={0.7} />
      <DataField color={accent} />
      <SphereShell color={primary} isDarkSurface={isDarkSurface} />
      <SynapseLines
        positions={positions}
        tools={tools}
        connections={techStack?.connections}
        color={primary}
      />
      <Float speed={1.6} rotationIntensity={0.18} floatIntensity={0.45}>
        <HoloEarthCore
          primary={primary}
          accent={accent}
          isDarkSurface={isDarkSurface}
        />
      </Float>
      <group ref={labelsGroupRef}>
        {tools.map((tech, i) => (
          <TechLabel
            key={tech}
            text={tech}
            position={positions[i]}
            color={primary}
            outlineColor={labelOutlineColor}
          />
        ))}
      </group>
    </group>
  );
};

const TechSphere = ({ compact = false }: { compact?: boolean }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);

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
          ? "relative w-full h-[420px]"
          : "section-padding relative overflow-hidden bg-background"
      }
    >
      <div className="relative w-full h-full min-h-[380px]" ref={containerRef}>
        <div className="relative z-10 w-full h-full cursor-grab active:cursor-grabbing">
          <Canvas
            camera={{ position: [0, 0, 8.2], fov: 45 }}
            dpr={[1, 1.5]}
            gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
            frameloop={isInView ? "always" : "never"}
          >
            <Suspense fallback={null}>
              <Scene />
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
        <div className="absolute bottom-3 right-3 text-[11px] font-mono text-muted-foreground pointer-events-none">
          Drag to orbit
        </div>
      </div>
    </div>
  );
};

export default TechSphere;
