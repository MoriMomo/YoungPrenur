"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import * as THREE from "three";

export interface HeroScene3DProps {
  className?: string;
}

const FALLBACK_IMAGE = (
  <Image
    src="/assets/3d/logo-3d.webp"
    alt="MDIP 3D Core"
    width={360}
    height={360}
    priority
    className="mx-auto h-auto w-full max-w-[320px] object-contain"
  />
);

const ORBITAL_NODES: Array<{
  id: string;
  color: string;
  position: [number, number, number];
}> = [
  { id: "pass", color: "#16784A", position: [1.55, 0.55, 0.35] },
  { id: "watch", color: "#D97706", position: [-1.45, 0.72, -0.25] },
  { id: "hold", color: "#C0261D", position: [-0.15, -1.52, 0.42] },
];

function isWebGLAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") ||
          canvas.getContext("webgl") ||
          canvas.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function createHexShape(radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createHexHole(radius: number): THREE.Path {
  const hole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  return hole;
}

interface CriticalStrutProps {
  start: [number, number, number];
  end: [number, number, number];
  color?: string;
  radius?: number;
}

function CriticalStrut({
  start,
  end,
  color = "#93B4FA",
  radius = 0.022,
}: CriticalStrutProps) {
  const { midpoint, quaternion, length } = useMemo(() => {
    const s = new THREE.Vector3(...start);
    const e = new THREE.Vector3(...end);
    const dir = new THREE.Vector3().subVectors(e, s);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(s, e).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize(),
    );
    return {
      midpoint: [mid.x, mid.y, mid.z] as [number, number, number],
      quaternion: quat,
      length: len,
    };
  }, [start, end]);

  return (
    <mesh position={midpoint} quaternion={quaternion}>
      <cylinderGeometry args={[radius, radius, length, 10]} />
      <meshStandardMaterial
        color={color}
        metalness={0.45}
        roughness={0.25}
        transparent
        opacity={0.85}
      />
    </mesh>
  );
}

function CriticalPathHexCore() {
  const rootRef = useRef<THREE.Group>(null);
  const orbitRef = useRef<THREE.Group>(null);
  const prismRef = useRef<THREE.Mesh>(null);

  const hexRingGeometry = useMemo(() => {
    const outer = createHexShape(1.12);
    outer.holes.push(createHexHole(0.76));
    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.24,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.06,
    });
    geo.center();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      hexRingGeometry.dispose();
    };
  }, [hexRingGeometry]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetX = -state.pointer.y * 0.24;
    const targetY = state.pointer.x * 0.32;

    if (rootRef.current) {
      rootRef.current.rotation.x = THREE.MathUtils.damp(
        rootRef.current.rotation.x,
        targetX,
        4.5,
        dt,
      );
      rootRef.current.rotation.y = THREE.MathUtils.damp(
        rootRef.current.rotation.y,
        targetY,
        4.5,
        dt,
      );
    }

    if (orbitRef.current) {
      orbitRef.current.rotation.z += dt * 0.16;
    }

    if (prismRef.current) {
      prismRef.current.rotation.z -= dt * 0.22;
    }
  });

  return (
    <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.35}>
      <group ref={rootRef}>
        {/* Chamfered electric-blue hexagonal ring */}
        <mesh geometry={hexRingGeometry}>
          <meshStandardMaterial
            color="#125AF6"
            metalness={0.35}
            roughness={0.18}
          />
        </mesh>

        {/* Inner translucent prism */}
        <mesh ref={prismRef} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.62, 0.62, 0.38, 6]} />
          <meshPhysicalMaterial
            color="#4E7EEA"
            metalness={0.12}
            roughness={0.16}
            transparent
            opacity={0.74}
            clearcoat={0.85}
            clearcoatRoughness={0.12}
            emissive="#125AF6"
            emissiveIntensity={0.18}
          />
        </mesh>

        {/* Orbital critical-path nodes and struts */}
        <group ref={orbitRef}>
          {/* Subtle orbital guide ring */}
          <mesh>
            <torusGeometry args={[1.56, 0.014, 12, 72]} />
            <meshStandardMaterial
              color="#7FA7FA"
              metalness={0.5}
              roughness={0.25}
              transparent
              opacity={0.55}
            />
          </mesh>

          {ORBITAL_NODES.map((node, idx) => {
            const next = ORBITAL_NODES[(idx + 1) % ORBITAL_NODES.length];
            return (
              <React.Fragment key={node.id}>
                {/* Core-to-node radial critical-path strut */}
                <CriticalStrut
                  start={[0, 0, 0]}
                  end={node.position}
                  color="#6B98F8"
                  radius={0.018}
                />
                {/* Node-to-node critical-path link */}
                <CriticalStrut
                  start={node.position}
                  end={next.position}
                  color="#A9C4FC"
                  radius={0.014}
                />
                {/* Schedule verdict node */}
                <group position={node.position}>
                  <mesh>
                    <icosahedronGeometry args={[0.17, 1]} />
                    <meshStandardMaterial
                      color={node.color}
                      metalness={0.3}
                      roughness={0.2}
                      emissive={node.color}
                      emissiveIntensity={0.32}
                    />
                  </mesh>
                  <mesh rotation={[Math.PI / 3, Math.PI / 6, 0]}>
                    <torusGeometry args={[0.24, 0.015, 10, 32]} />
                    <meshStandardMaterial
                      color={node.color}
                      metalness={0.4}
                      roughness={0.2}
                      transparent
                      opacity={0.7}
                    />
                  </mesh>
                </group>
              </React.Fragment>
            );
          })}
        </group>
      </group>
    </Float>
  );
}

export default function HeroScene3D({ className = "" }: HeroScene3DProps) {
  const [canRender3D, setCanRender3D] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const updateCapability = () => {
      setCanRender3D(!mediaQuery.matches && isWebGLAvailable());
    };

    updateCapability();
    mediaQuery.addEventListener("change", updateCapability);
    return () => {
      mediaQuery.removeEventListener("change", updateCapability);
    };
  }, []);

  if (!canRender3D) {
    return (
      <div
        className={`flex items-center justify-center ${className}`.trim()}
        aria-label="MDIP 3D Core"
      >
        {FALLBACK_IMAGE}
      </div>
    );
  }

  return (
    <div
      className={`relative h-[320px] w-full sm:h-[360px] ${className}`.trim()}
      aria-label="MDIP Critical-Path 3D Hex Core"
    >
      <CanvasErrorBoundary fallback={FALLBACK_IMAGE}>
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0.3, 5.2], fov: 36 }}
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: "high-performance",
          }}
        >
          {/* Procedural studio lighting (zero external HDRI/texture URLs) */}
          <ambientLight intensity={0.75} />
          <directionalLight
            position={[4, 5, 5]}
            intensity={2.1}
            color="#FFFFFF"
          />
          <directionalLight
            position={[-4, -3, 3]}
            intensity={0.9}
            color="#93C5FD"
          />
          <pointLight
            position={[0, 2.5, 3]}
            intensity={1.6}
            distance={12}
            color="#4E7EEA"
          />
          <pointLight
            position={[-2.5, -2, 2.5]}
            intensity={1.0}
            distance={10}
            color="#125AF6"
          />
          <CriticalPathHexCore />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
