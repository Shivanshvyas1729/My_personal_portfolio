import { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Text, Float, OrbitControls, Billboard } from "@react-three/drei";
import { portfolioData as initialData } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";
import * as THREE from "three";
import { useTheme } from "@/hooks/useTheme";

const useThreeThemeColors = () => {
  const { theme } = useTheme();
  const techStack = useCMSData(d => d.techStack); // Trigger on CMS updates
  const [colors, setColors] = useState({ primary: "hsl(160, 84%, 39%)", accent: "hsl(160, 84%, 39%)" });

  useEffect(() => {
    const root = document.documentElement;
    const getHSLString = (variable: string, fallback: string) => {
      const raw = getComputedStyle(root).getPropertyValue(variable).trim();
      if (!raw) return fallback;
      const formatted = raw.replace(/\s+/g, ', ');
      return `hsl(${formatted})`;
    };

    const timer = setTimeout(() => {
      setColors({
        primary: getHSLString('--primary', 'hsl(217, 91%, 60%)'),
        accent: getHSLString('--accent', 'hsl(260, 60%, 55%)')
      });
    }, 50);

    return () => clearTimeout(timer);
  }, [theme, techStack]);

  return colors;
};

interface TechLabelProps {
  text: string;
  position: [number, number, number];
}

const TechLabel = ({ text, position }: TechLabelProps) => {
  const { primary } = useThreeThemeColors();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  return (
    <Billboard position={position} follow={true}>
      <Text
        fontSize={0.22}
        color={primary}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.005}
        outlineColor={isDark ? "hsl(222, 47%, 8%)" : "hsl(0, 0%, 100%)"}
      >
        {text}
      </Text>
    </Billboard>
  );
};

interface SynapseLinesProps {
  positions: [number, number, number][];
  tools: string[];
  connections?: string[][];
}

const SynapseLines = ({ positions, tools, connections }: SynapseLinesProps) => {
  const { primary } = useThreeThemeColors();
  const ref = useRef<THREE.LineSegments>(null);
  
  const lineGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const points: number[] = [];
    
    const toolToIndexMap = new Map<string, number>();
    tools.forEach((t, i) => toolToIndexMap.set(t.toLowerCase(), i));

    if (connections && connections.length > 0) {
      connections.forEach(([t1, t2]) => {
        const idx1 = toolToIndexMap.get(t1.toLowerCase());
        const idx2 = toolToIndexMap.get(t2.toLowerCase());
        
        if (idx1 !== undefined && idx2 !== undefined) {
          points.push(...positions[idx1]);
          points.push(...positions[idx2]);
        }
      });
    }

    if (points.length === 0) {
      for (let i = 0; i < positions.length; i++) {
        const p1 = new THREE.Vector3(...positions[i]);
        const distances = positions
          .map((p, idx) => ({ idx, dist: p1.distanceTo(new THREE.Vector3(...p)) }))
          .filter(d => d.idx !== i)
          .sort((a, b) => a.dist - b.dist)
          .slice(0, 2);
          
        distances.forEach(d => {
          points.push(...positions[i]);
          points.push(...positions[d.idx]);
        });
      }
    }
    
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return geometry;
  }, [positions, tools, connections]);

  useFrame(({ clock }) => {
    if (ref.current) {
      const material = ref.current.material as THREE.LineBasicMaterial;
      material.opacity = 0.08 + Math.sin(clock.getElapsedTime() * 1.5) * 0.04;
    }
  });

  return (
    <lineSegments ref={ref} geometry={lineGeometry}>
      <lineBasicMaterial color={primary} transparent opacity={0.12} />
    </lineSegments>
  );
};

const DataField = () => {
  const { accent } = useThreeThemeColors();
  const ref = useRef<THREE.Points>(null);
  
  const [positions] = useState(() => {
    const pos = new Float32Array(300 * 3);
    for(let i=0; i<300; i++) {
      const r = 4.5;
      const theta = 2 * Math.PI * Math.random();
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i*3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i*3+1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i*3+2] = r * Math.cos(phi);
    }
    return pos;
  });

  useFrame((state, delta) => {
    if (ref.current) {
      ref.current.rotation.y -= delta / 25;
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
        color={accent}
        size={0.015}
        sizeAttenuation={true}
        transparent
        opacity={0.3}
        depthWrite={false}
      />
    </points>
  );
};

const SphereShell = () => {
  const { primary } = useThreeThemeColors();
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.getElapsedTime() * 0.03;
    }
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[3.6, 24, 24]} />
      <meshBasicMaterial color={primary} wireframe opacity={0.03} transparent />
    </mesh>
  );
};

const RobotAvatar = () => {
  const { primary, accent } = useThreeThemeColors();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  
  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(clock.getElapsedTime() * 1.2) * 0.08;
      groupRef.current.rotation.y = clock.getElapsedTime() * 0.4;
    }
    if (haloRef.current) {
      haloRef.current.rotation.z = clock.getElapsedTime() * 1.5;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh ref={haloRef} rotation={[Math.PI / 2.5, 0, 0]} position={[0, 0.1, 0]}>
        <torusGeometry args={[1.2, 0.01, 16, 100]} />
        <meshBasicMaterial color={primary} transparent opacity={0.2} />
      </mesh>
      <mesh>
        <boxGeometry args={[0.9, 0.9, 0.9]} />
        <meshStandardMaterial color={isDark ? "#0f172a" : "#f1f5f9"} metalness={1} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0, 0.46]}>
        <planeGeometry args={[0.7, 0.7]} />
        <meshBasicMaterial color={isDark ? "#1e293b" : "#e2e8f0"} />
      </mesh>
      <mesh position={[-0.2, 0.1, 0.47]}>
        <planeGeometry args={[0.18, 0.04]} />
        <meshBasicMaterial color={accent} />
      </mesh>
      <mesh position={[0.2, 0.1, 0.47]}>
        <planeGeometry args={[0.18, 0.04]} />
        <meshBasicMaterial color={accent} />
      </mesh>
      <pointLight color={primary} intensity={isDark ? 2 : 1} distance={2} />
      <mesh position={[0, 0.7, 0]}>
        <sphereGeometry args={[0.05]} />
        <meshBasicMaterial color={accent} />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.3]} />
        <meshBasicMaterial color={isDark ? "#334155" : "#94a3b8"} />
      </mesh>
    </group>
  );
};

const Scene = () => {
  const { primary } = useThreeThemeColors();
  const techStack = useCMSData(d => d.techStack) || initialData.techStack;
  const tools = techStack?.featured || initialData.techStack.featured;
  const groupRef = useRef<THREE.Group>(null);
  const labelsGroupRef = useRef<THREE.Group>(null);

  const positions = useMemo(() => {
    const count = tools.length;
    return tools.map((_, i) => {
      const phi = Math.acos(-1 + (2 * i) / count);
      const theta = Math.sqrt(count * Math.PI) * phi;
      const r = 2.8;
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
      // Float all labels organically in a single unified compositor operation
      labelsGroupRef.current.position.y = Math.sin(time * 0.4) * 0.15;
      labelsGroupRef.current.position.x = Math.cos(time * 0.3) * 0.1;
    }
  });

  return (
    <group ref={groupRef}>
      <ambientLight intensity={0.5} />
      <pointLight position={[5, 5, 5]} intensity={1.5} color={primary} />
      <DataField />
      <SphereShell />
      <SynapseLines positions={positions} tools={tools} connections={techStack?.connections} />
      <Float speed={2} rotationIntensity={0.2} floatIntensity={1}>
        <RobotAvatar />
      </Float>
      <group ref={labelsGroupRef}>
        {tools.map((tech, i) => (
          <TechLabel key={tech} text={tech} position={positions[i]} />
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
    <div className={compact ? "relative w-full h-[420px]" : "section-padding relative overflow-hidden bg-background"}>
      <div className="relative w-full h-full min-h-[380px]" ref={containerRef}>
        <div className="relative z-10 w-full h-full cursor-grab active:cursor-grabbing">
          <Canvas
            camera={{ position: [0, 0, 8], fov: 45 }}
            dpr={[1, 1.2]}
            gl={{ antialias: true, powerPreference: "high-performance" }}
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
