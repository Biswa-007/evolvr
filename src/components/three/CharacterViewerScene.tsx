"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { VoxelAdventurer, type AdventurerAnimation } from "./VoxelAdventurer";
import { createStoneTexture, type AvatarVariant } from "./textures";
import type { QualityConfig } from "./quality";

const DEFAULT_CAMERA_POS = new THREE.Vector3(0.9, 2.05, 5.25);
const DEFAULT_TARGET = new THREE.Vector3(0, 1.18, 0);

/** Subtle floating golden motes around the character pedestal (single InstancedMesh). */
function PedestalMotes({ count, reducedMotion }: { count: number; reducedMotion: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#f0b84d",
        transparent: true,
        opacity: 0.55,
      }),
    []
  );

  const motes = useMemo(() => {
    return Array.from({ length: count }, (_, i) => ({
      angle: (i / Math.max(1, count)) * Math.PI * 2,
      radius: 1.25 + (i % 3) * 0.28,
      height: 0.35 + (i % 5) * 0.42,
      speed: 0.16 + (i % 4) * 0.05,
      size: 0.025 + (i % 3) * 0.012,
    }));
  }, [count]);

  useEffect(() => {
    return () => {
      geom.dispose();
      mat.dispose();
    };
  }, [geom, mat]);

  useFrame((state) => {
    const inst = ref.current;
    if (!inst) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const ang = reducedMotion ? m.angle : m.angle + t * m.speed;
      const bob = reducedMotion ? 0 : Math.sin(t * 1.1 + i) * 0.14;
      dummy.position.set(
        Math.cos(ang) * m.radius,
        m.height + bob,
        Math.sin(ang) * m.radius
      );
      dummy.scale.setScalar(m.size);
      dummy.rotation.set(t * 0.5 + i, t * 0.3, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geom, mat, count]} frustumCulled={false} />;
}

/** Handles smooth one-shot camera reset without fighting user OrbitControls drag. */
function CameraResetController({
  resetCounter,
  controlsRef,
}: {
  resetCounter: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const resettingRef = useRef(false);
  const lastCounterRef = useRef(resetCounter);

  useEffect(() => {
    if (resetCounter !== lastCounterRef.current) {
      resettingRef.current = true;
      lastCounterRef.current = resetCounter;
    }
  }, [resetCounter]);

  useFrame((_, delta) => {
    if (!resettingRef.current) return;
    const dt = Math.min(delta, 0.05);
    const lerp = 1 - Math.exp(-9 * dt);
    camera.position.lerp(DEFAULT_CAMERA_POS, lerp);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(DEFAULT_TARGET, lerp);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.03) {
      camera.position.copy(DEFAULT_CAMERA_POS);
      if (controlsRef.current) {
        controlsRef.current.target.copy(DEFAULT_TARGET);
        controlsRef.current.update();
      }
      resettingRef.current = false;
    }
  });

  return null;
}

/** Stone fantasy pedestal with subtle carved gold inlay ring. */
function Pedestal({ receiveShadow }: { receiveShadow: boolean }) {
  const mats = useMemo(() => {
    const tex = createStoneTexture();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return {
      tex,
      stone: new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.9,
        metalness: 0.08,
      }),
      trim: new THREE.MeshStandardMaterial({
        color: "#222734",
        roughness: 0.88,
        metalness: 0.14,
      }),
      gold: new THREE.MeshStandardMaterial({
        color: "#f0b84d",
        roughness: 0.35,
        metalness: 0.7,
        emissive: "#b86f3c",
        emissiveIntensity: 0.25,
      }),
    };
  }, []);

  useEffect(() => {
    return () => {
      mats.tex.dispose();
      mats.stone.dispose();
      mats.trim.dispose();
      mats.gold.dispose();
    };
  }, [mats]);

  return (
    <group position={[0, 0, 0]}>
      {/* Main cylindrical dais (top surface at y = 0 so adventurer soles rest flush) */}
      <mesh position={[0, -0.14, 0]} material={mats.stone} receiveShadow={receiveShadow}>
        <cylinderGeometry args={[1.28, 1.4, 0.28, 8]} />
      </mesh>
      <mesh position={[0, -0.34, 0]} material={mats.trim} receiveShadow={receiveShadow}>
        <cylinderGeometry args={[1.48, 1.62, 0.16, 8]} />
      </mesh>
      {/* Subtle gold inlay ring */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.gold}>
        <ringGeometry args={[0.92, 1.0, 8]} />
      </mesh>
    </group>
  );
}

export default function CharacterViewerScene({
  variant,
  animation,
  actionTrigger,
  resetCounter,
  quality,
  reducedMotion,
  active,
  onContextLost,
  onContextRestored,
}: {
  variant: AvatarVariant;
  animation: AdventurerAnimation;
  actionTrigger: number;
  resetCounter: number;
  quality: QualityConfig;
  reducedMotion: boolean;
  active: boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  return (
    <Canvas
      className="h-full w-full touch-none"
      dpr={quality.dpr}
      shadows={quality.shadows}
      frameloop={active ? "always" : "never"}
      camera={{ position: [DEFAULT_CAMERA_POS.x, DEFAULT_CAMERA_POS.y, DEFAULT_CAMERA_POS.z], fov: 35, near: 0.1, far: 40 }}
      gl={{
        antialias: quality.antialias,
        powerPreference: quality.tier === "LOW" ? "low-power" : "default",
        alpha: true,
      }}
      onCreated={({ gl }) => {
        const canvas = gl.domElement;
        const handleLost = (e: Event) => {
          e.preventDefault();
          onContextLost?.();
        };
        const handleRestored = () => {
          onContextRestored?.();
        };
        canvas.addEventListener("webglcontextlost", handleLost, false);
        canvas.addEventListener("webglcontextrestored", handleRestored, false);
      }}
    >
      {/* Crisp 3-point dusk RPG chamber lighting */}
      <hemisphereLight args={["#9ab6e8", "#25202b", 1.15]} />
      <directionalLight
        position={[3.8, 5.8, 4.2]}
        intensity={1.85}
        color="#ffedd0"
        castShadow={quality.shadows}
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
      />
      <directionalLight position={[-4.2, 3.4, -3.5]} intensity={1.15} color="#9bc0ff" />
      <pointLight position={[0, 1.2, 2.8]} intensity={2.8} distance={8} color="#f0b84d" />

      <Pedestal receiveShadow={quality.shadows} />
      {!quality.shadows && (
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.58, 16]} />
          <meshBasicMaterial color="#090c13" transparent opacity={0.45} />
        </mesh>
      )}

      <VoxelAdventurer
        variant={variant}
        animation={animation}
        actionTrigger={actionTrigger}
        reducedMotion={reducedMotion}
        castShadow={quality.shadows}
        receiveShadow={quality.shadows}
        position={[0, 0, 0]}
        scale={1.04}
      />

      <PedestalMotes count={quality.moteCount} reducedMotion={reducedMotion} />

      <OrbitControls
        ref={controlsRef}
        target={[DEFAULT_TARGET.x, DEFAULT_TARGET.y, DEFAULT_TARGET.z]}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.85}
        minDistance={3.3}
        maxDistance={6.6}
        minPolarAngle={Math.PI * 0.22}
        maxPolarAngle={Math.PI * 0.49}
      />
      <CameraResetController resetCounter={resetCounter} controlsRef={controlsRef} />
    </Canvas>
  );
}

