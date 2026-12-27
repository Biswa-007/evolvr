"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { VoxelAdventurer } from "./VoxelAdventurer";
import {
  createStoneTexture,
  createTurfTexture,
  createWoodTexture,
  type AvatarVariant,
} from "./textures";
import type { QualityConfig } from "./quality";

/** Seeded pseudo-random helper so campsite geometry stays deterministic across mounts. */
function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Dusk gradient sky dome shader (deep navy → twilight slate → muted amber horizon). */
function TwilightSkyDome() {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color("#090f1e") },
        uMid: { value: new THREE.Color("#18253d") },
        uHorizon: { value: new THREE.Color("#3b2832") },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t1 = smoothstep(-0.08, 0.22, h);
          float t2 = smoothstep(0.18, 0.72, h);
          vec3 col = mix(uHorizon, uMid, t1);
          col = mix(col, uTop, t2);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    return () => material.dispose();
  }, [material]);

  return (
    <mesh material={material} renderOrder={-1}>
      <sphereGeometry args={[36, 24, 16]} />
    </mesh>
  );
}

/** Multi-tiered dark voxel pine tree. */
function VoxelPine({
  position,
  scale = 1,
  shade = 0,
  trunkMat,
  foliageMats,
  castShadow,
}: {
  position: [number, number, number];
  scale?: number;
  shade?: number;
  trunkMat: THREE.Material;
  foliageMats: THREE.Material[];
  castShadow: boolean;
}) {
  const m1 = foliageMats[shade % foliageMats.length];
  const m2 = foliageMats[(shade + 1) % foliageMats.length];
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.45, 0]} material={trunkMat} castShadow={castShadow}>
        <boxGeometry args={[0.26, 0.9, 0.26]} />
      </mesh>
      <mesh position={[0, 1.15, 0]} material={m1} castShadow={castShadow}>
        <boxGeometry args={[1.38, 0.62, 1.38]} />
      </mesh>
      <mesh position={[0, 1.72, 0]} material={m2} castShadow={castShadow}>
        <boxGeometry args={[1.08, 0.58, 1.08]} />
      </mesh>
      <mesh position={[0, 2.26, 0]} material={m1} castShadow={castShadow}>
        <boxGeometry args={[0.76, 0.56, 0.76]} />
      </mesh>
      <mesh position={[0, 2.72, 0]} material={m2} castShadow={castShadow}>
        <boxGeometry args={[0.42, 0.48, 0.42]} />
      </mesh>
    </group>
  );
}

/** Single-draw-call rising embers above the campfire. */
function FloatingEmbers({
  count,
  position,
  reducedMotion,
}: {
  count: number;
  position: [number, number, number];
  reducedMotion: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() => {
    const rng = seeded(42);
    return Array.from({ length: count }, () => ({
      offset: rng() * Math.PI * 2,
      speed: 0.45 + rng() * 0.65,
      radius: 0.08 + rng() * 0.36,
      drift: (rng() - 0.5) * 0.4,
      maxH: 1.6 + rng() * 1.9,
      size: 0.032 + rng() * 0.038,
    }));
  }, [count]);

  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffbe5c",
        transparent: true,
        opacity: 0.9,
      }),
    []
  );

  useEffect(() => {
    return () => {
      geom.dispose();
      mat.dispose();
    };
  }, [geom, mat]);

  useFrame((state) => {
    const inst = meshRef.current;
    if (!inst) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      if (reducedMotion) {
        const phase = i / Math.max(1, seeds.length);
        dummy.position.set(
          Math.cos(s.offset) * s.radius,
          0.35 + phase * (s.maxH * 0.65),
          Math.sin(s.offset) * s.radius
        );
        dummy.scale.setScalar(s.size);
      } else {
        const p = (t * s.speed * 0.38 + s.offset * 0.17) % 1;
        const y = 0.22 + p * s.maxH;
        const swirl = t * 1.2 + s.offset;
        const x = Math.cos(swirl) * (s.radius * (0.6 + p * 0.9)) + p * s.drift;
        const z = Math.sin(swirl) * (s.radius * (0.6 + p * 0.9));
        const fade = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
        dummy.position.set(x, y, z);
        dummy.scale.setScalar(s.size * Math.max(0.15, fade));
      }
      dummy.rotation.set(t * 0.8 + i, t * 0.5, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      position={position}
      args={[geom, mat, count]}
      frustumCulled={false}
    />
  );
}

/** Animated campfire with stone ring, crossed logs, layered flame voxels, and flickering light. */
function Campfire({
  position,
  reducedMotion,
  stoneMat,
  woodMat,
}: {
  position: [number, number, number];
  reducedMotion: boolean;
  stoneMat: THREE.Material;
  woodMat: THREE.Material;
}) {
  const lightRef = useRef<THREE.PointLight>(null);
  const flameOuterRef = useRef<THREE.Mesh>(null);
  const flameMidRef = useRef<THREE.Mesh>(null);
  const flameCoreRef = useRef<THREE.Mesh>(null);

  const flameMats = useMemo(() => {
    return {
      outer: new THREE.MeshBasicMaterial({ color: "#b94a38" }),
      mid: new THREE.MeshBasicMaterial({ color: "#f08a24" }),
      core: new THREE.MeshBasicMaterial({ color: "#ffe0a0" }),
    };
  }, []);

  useEffect(() => {
    return () => {
      flameMats.outer.dispose();
      flameMats.mid.dispose();
      flameMats.core.dispose();
    };
  }, [flameMats]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const flick = reducedMotion
      ? 0
      : Math.sin(t * 7.3) * 0.12 + Math.sin(t * 13.1) * 0.06;

    if (lightRef.current) {
      lightRef.current.intensity = 10.5 + flick * 5.2;
    }
    if (flameOuterRef.current) {
      flameOuterRef.current.scale.set(1 - flick * 0.12, 1 + flick * 0.55, 1 - flick * 0.12);
      flameOuterRef.current.rotation.y = reducedMotion ? 0.3 : t * 0.9;
    }
    if (flameMidRef.current) {
      flameMidRef.current.scale.set(1 + flick * 0.14, 1 + flick * 0.72, 1 + flick * 0.14);
      flameMidRef.current.rotation.y = reducedMotion ? -0.4 : -t * 1.4;
    }
    if (flameCoreRef.current) {
      flameCoreRef.current.scale.setScalar(1 + flick * 0.3);
    }
  });

  const ringAngles = [0, 0.9, 1.8, 2.7, 3.6, 4.5, 5.4];

  return (
    <group position={position}>
      {/* Warm firelight */}
      <pointLight
        ref={lightRef}
        position={[0, 0.7, 0]}
        color="#ffa94d"
        intensity={10.5}
        distance={11}
        decay={2}
      />

      {/* Charred base pit */}
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[0.42, 0.48, 0.06, 8]} />
        <meshStandardMaterial color="#18171c" roughness={1} />
      </mesh>

      {/* Stone ring */}
      {ringAngles.map((a, i) => (
        <mesh
          key={i}
          position={[Math.cos(a) * 0.48, 0.08, Math.sin(a) * 0.48]}
          rotation={[0, a, 0]}
          material={stoneMat}
          receiveShadow
        >
          <boxGeometry args={[0.24, 0.16, 0.2]} />
        </mesh>
      ))}

      {/* Crossed firewood logs */}
      <mesh position={[0, 0.13, 0]} rotation={[0.1, 0.5, Math.PI / 2]} material={woodMat}>
        <boxGeometry args={[0.11, 0.72, 0.11]} />
      </mesh>
      <mesh position={[0, 0.15, 0]} rotation={[-0.1, -0.7, Math.PI / 2]} material={woodMat}>
        <boxGeometry args={[0.11, 0.68, 0.11]} />
      </mesh>

      {/* Layered voxel flames */}
      <mesh ref={flameOuterRef} position={[0, 0.34, 0]} material={flameMats.outer}>
        <boxGeometry args={[0.38, 0.44, 0.38]} />
      </mesh>
      <mesh ref={flameMidRef} position={[0, 0.4, 0]} material={flameMats.mid}>
        <boxGeometry args={[0.26, 0.4, 0.26]} />
      </mesh>
      <mesh ref={flameCoreRef} position={[0, 0.33, 0]} material={flameMats.core}>
        <boxGeometry args={[0.15, 0.28, 0.15]} />
      </mesh>
    </group>
  );
}

/** Biome hook ready for future archetype-specific worlds. */
export type EnvironmentBiome = "campsite" | "outpost" | "courtyard" | "temple";

/** Gentle desktop camera rig with pointer parallax (disabled on mobile/reduced motion). */
function CampsiteCameraRig({
  enableParallax,
  reducedMotion,
}: {
  enableParallax: boolean;
  reducedMotion: boolean;
}) {
  const { camera } = useThree();
  const basePos = useMemo(() => new THREE.Vector3(-0.15, 2.15, 6.75), []);
  const lookTarget = useMemo(() => new THREE.Vector3(0.65, 1.08, -0.25), []);
  const desired = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerp = 1 - Math.exp(-3.5 * dt);

    if (enableParallax && !reducedMotion) {
      desired.set(
        basePos.x + state.pointer.x * 0.42,
        basePos.y + state.pointer.y * 0.2,
        basePos.z
      );
    } else {
      desired.copy(basePos);
    }

    camera.position.lerp(desired, lerp);
    camera.lookAt(lookTarget);
  });

  return null;
}

function CampsiteWorld({
  variant,
  quality,
  reducedMotion,
}: {
  variant: AvatarVariant;
  quality: QualityConfig;
  reducedMotion: boolean;
}) {
  const env = useMemo(() => {
    const turfTex = createTurfTexture();
    turfTex.wrapS = turfTex.wrapT = THREE.RepeatWrapping;
    turfTex.repeat.set(6, 4);

    const stoneTex = createStoneTexture();
    stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
    stoneTex.repeat.set(1.5, 1.5);

    const woodTex = createWoodTexture();

    const turfMat = new THREE.MeshStandardMaterial({
      map: turfTex,
      roughness: 0.96,
      metalness: 0.02,
    });
    const earthMat = new THREE.MeshStandardMaterial({
      color: "#221d20",
      roughness: 1,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      roughness: 0.92,
      metalness: 0.04,
    });
    const ruinStoneMat = new THREE.MeshStandardMaterial({
      color: "#33394a",
      roughness: 0.92,
      metalness: 0.05,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.9,
    });
    const foliageMats = [
      new THREE.MeshStandardMaterial({ color: "#1c3229", roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: "#254035", roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: "#172721", roughness: 0.92 }),
    ];
    const mountainMat = new THREE.MeshStandardMaterial({
      color: "#151d2e",
      roughness: 0.98,
    });
    const crystalMat = new THREE.MeshBasicMaterial({ color: "#f0b84d" });

    return {
      turfTex,
      stoneTex,
      woodTex,
      turfMat,
      earthMat,
      stoneMat,
      ruinStoneMat,
      woodMat,
      foliageMats,
      mountainMat,
      crystalMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      env.turfTex.dispose();
      env.stoneTex.dispose();
      env.woodTex.dispose();
      env.turfMat.dispose();
      env.earthMat.dispose();
      env.stoneMat.dispose();
      env.ruinStoneMat.dispose();
      env.woodMat.dispose();
      env.foliageMats.forEach((m) => m.dispose());
      env.mountainMat.dispose();
      env.crystalMat.dispose();
    };
  }, [env]);

  const steppingStones: [number, number, number, number][] = [
    [0.5, 0.03, 1.35, 0.6],
    [1.1, 0.03, 1.05, 0.52],
    [1.75, 0.03, 0.65, 0.65],
    [2.35, 0.03, 0.15, 0.56],
    [2.85, 0.03, -0.55, 0.6],
    [3.15, 0.03, -1.35, 0.54],
  ];

  const pinePlacements: { pos: [number, number, number]; scale: number; shade: number }[] = [
    { pos: [-4.6, 0, -2.5], scale: 1.25, shade: 0 },
    { pos: [-2.8, 0, -3.4], scale: 1.1, shade: 1 },
    { pos: [-1.1, 0, -3.9], scale: 0.92, shade: 2 },
    { pos: [4.6, 0, -1.9], scale: 1.3, shade: 1 },
    { pos: [3.6, 0, -3.4], scale: 1.05, shade: 0 },
    { pos: [5.4, 0, -3.5], scale: 1.15, shade: 2 },
    { pos: [5.8, 0, 0.2], scale: 0.95, shade: 0 },
  ];

  const mountains: { pos: [number, number, number]; r: number; h: number }[] = [
    { pos: [-9.5, -0.6, -13], r: 5.5, h: 7.5 },
    { pos: [-2.0, -0.6, -15.5], r: 6.5, h: 9.2 },
    { pos: [5.8, -0.6, -14.2], r: 5.8, h: 8.4 },
    { pos: [12.5, -0.6, -12.0], r: 5.2, h: 6.8 },
  ];

  return (
    <>
      <TwilightSkyDome />
      <fogExp2 attach="fog" args={["#121928", 0.055]} />

      {/* Brighter twilight + warm campfire rim lighting so every archetype pops clearly */}
      <hemisphereLight args={["#89a8de", "#2b2530", 1.1]} />
      <directionalLight
        position={[-5, 9, 5]}
        intensity={1.3}
        color="#c2d6ff"
        castShadow={quality.shadows}
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <directionalLight position={[5.5, 4.5, -3]} intensity={0.85} color="#ffd08a" />
      <pointLight position={[2.2, 2.0, 2.2]} intensity={3.2} distance={8} color="#ffe0a8" />

      <CampsiteCameraRig
        enableParallax={quality.enableParallax}
        reducedMotion={reducedMotion}
      />

      {/* Distant dark mountain silhouettes */}
      {mountains.map((m, i) => (
        <mesh
          key={i}
          position={[m.pos[0], m.pos[1] + m.h / 2, m.pos[2]]}
          material={env.mountainMat}
        >
          <coneGeometry args={[m.r, m.h, 5]} />
        </mesh>
      ))}

      {/* Campsite diorama ground island */}
      <mesh position={[0.4, -0.15, -0.8]} material={env.turfMat} receiveShadow>
        <boxGeometry args={[14, 0.3, 9.5]} />
      </mesh>
      <mesh position={[0.4, -0.8, -0.8]} material={env.earthMat}>
        <boxGeometry args={[13.6, 1.0, 9.1]} />
      </mesh>

      {/* Stepping stone path */}
      {steppingStones.map(([x, y, z, s], i) => (
        <mesh
          key={i}
          position={[x, y, z]}
          rotation={[0, (i * 0.45) % Math.PI, 0]}
          material={env.stoneMat}
          receiveShadow
        >
          <boxGeometry args={[s, 0.06, s * 0.78]} />
        </mesh>
      ))}

      {/* Weathered fantasy ruin archway & warm lantern crystal */}
      <group position={[3.15, 0, -2.05]} rotation={[0, -0.35, 0]}>
        <mesh position={[-0.75, 1.05, 0]} material={env.ruinStoneMat} castShadow={quality.shadows} receiveShadow>
          <boxGeometry args={[0.48, 2.1, 0.48]} />
        </mesh>
        <mesh position={[0.75, 0.82, 0]} material={env.ruinStoneMat} castShadow={quality.shadows} receiveShadow>
          <boxGeometry args={[0.48, 1.64, 0.48]} />
        </mesh>
        {/* Broken top lintel */}
        <mesh position={[-0.22, 2.18, 0]} rotation={[0, 0, -0.04]} material={env.ruinStoneMat} castShadow={quality.shadows}>
          <boxGeometry args={[1.55, 0.32, 0.56]} />
        </mesh>
        {/* Tiny lantern crystal nestled beside arch */}
        <mesh position={[-0.75, 0.62, 0.32]} material={env.crystalMat}>
          <boxGeometry args={[0.14, 0.22, 0.14]} />
        </mesh>
      </group>

      {/* Rustic wooden camp log seat */}
      <mesh
        position={[2.55, 0.22, 1.45]}
        rotation={[0, -0.65, 0]}
        material={env.woodMat}
        castShadow={quality.shadows}
        receiveShadow
      >
        <boxGeometry args={[1.25, 0.34, 0.36]} />
      </mesh>

      {/* Dark voxel pine forest framing */}
      {pinePlacements.map((p, i) => (
        <VoxelPine
          key={i}
          position={p.pos}
          scale={p.scale}
          shade={p.shade}
          trunkMat={env.woodMat}
          foliageMats={env.foliageMats}
          castShadow={quality.shadows}
        />
      ))}

      {/* Campfire + rising embers */}
      <Campfire
        position={[1.05, 0, 0.25]}
        reducedMotion={reducedMotion}
        stoneMat={env.stoneMat}
        woodMat={env.woodMat}
      />
      <FloatingEmbers
        count={quality.emberCount}
        position={[1.05, 0.22, 0.25]}
        reducedMotion={reducedMotion}
      />

      {/* Soft contact shadow beneath adventurer when real shadow maps are off */}
      {!quality.shadows && (
        <mesh position={[2.22, 0.01, -0.25]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.62, 16]} />
          <meshBasicMaterial color="#090c13" transparent opacity={0.45} />
        </mesh>
      )}

      {/* Player's voxel adventurer standing prominently beside the campfire */}
      <VoxelAdventurer
        variant={variant}
        animation="idle"
        reducedMotion={reducedMotion}
        castShadow={quality.shadows}
        receiveShadow={quality.shadows}
        position={[2.08, 0, -0.05]}
        rotation={[0, -0.52, 0]}
        scale={1.12}
      />
    </>
  );
}

export default function CampsiteScene({
  variant,
  biome: _biome = "campsite",
  quality,
  reducedMotion,
  active,
  onContextLost,
  onContextRestored,
}: {
  variant: AvatarVariant;
  biome?: EnvironmentBiome;
  quality: QualityConfig;
  reducedMotion: boolean;
  active: boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}) {
  void _biome;
  return (
    <Canvas
      className="h-full w-full"
      dpr={quality.dpr}
      shadows={quality.shadows}
      frameloop={active ? "always" : "never"}
      camera={{ position: [-0.15, 2.15, 6.75], fov: 35, near: 0.1, far: 60 }}
      gl={{
        antialias: quality.antialias,
        powerPreference: quality.tier === "LOW" ? "low-power" : "default",
        alpha: false,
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
      <CampsiteWorld variant={variant} quality={quality} reducedMotion={reducedMotion} />
    </Canvas>
  );
}

