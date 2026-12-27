"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  ADVENTURER_PALETTES,
  createFaceTexture,
  createTunicFrontTexture,
  type AvatarVariant,
} from "./textures";

export type AdventurerAnimation = "idle" | "victory" | "inspect";

export interface AdventurerEquipmentSlots {
  headgear?: ReactNode;
  outfit?: ReactNode;
  shoulderLeft?: ReactNode;
  shoulderRight?: ReactNode;
  back?: ReactNode;
  handRight?: ReactNode;
  handLeft?: ReactNode;
  fx?: ReactNode;
}

export interface VoxelAdventurerProps {
  variant: AvatarVariant;
  animation?: AdventurerAnimation;
  actionTrigger?: number;
  reducedMotion?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  slots?: AdventurerEquipmentSlots;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * Full-body articulated voxel RPG character supporting four distinct archetypes:
 * - Wanderer: hooded traveler with satchel & warm earthy layers
 * - Wayfarer: layered deep-teal coat, sweeping scarf & explorer insignia
 * - Knight: dark steel & gold plate armor, crested helm, cape, sword & shield
 * - Angel: ivory-gold robes, sculpted multi-feathered wings & glowing halo
 *
 * Hierarchy drives coordinated FULL-BODY animation (Victory jump lifts the
 * entire character root so BOTH feet cleanly leave the platform!).
 * Soles rest precisely at local y = 0 when idle.
 */
export function VoxelAdventurer({
  variant,
  animation = "idle",
  actionTrigger = 0,
  reducedMotion = false,
  castShadow = true,
  receiveShadow = true,
  slots,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: VoxelAdventurerProps) {
  // Articulated rig refs — zero React state updates inside useFrame!
  const rootRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const lUpperArmRef = useRef<THREE.Group>(null);
  const lForearmRef = useRef<THREE.Group>(null);
  const rUpperArmRef = useRef<THREE.Group>(null);
  const rForearmRef = useRef<THREE.Group>(null);

  const lUpperLegRef = useRef<THREE.Group>(null);
  const lLowerLegRef = useRef<THREE.Group>(null);
  const lFootRef = useRef<THREE.Group>(null);

  const rUpperLegRef = useRef<THREE.Group>(null);
  const rLowerLegRef = useRef<THREE.Group>(null);
  const rFootRef = useRef<THREE.Group>(null);

  const backRef = useRef<THREE.Group>(null);
  const lWingRef = useRef<THREE.Group>(null);
  const rWingRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Group>(null);

  // One-shot Victory jump timer (in seconds since start).
  const victoryTimeRef = useRef<number | null>(null);
  const prevTriggerRef = useRef<number>(actionTrigger);

  // Common idle variation state machine (cooldown-gated, zero React state updates).
  const idleCooldownRef = useRef<number>(5.5);
  const idleVarTimeRef = useRef<number | null>(null);
  const idleVarDuration = 2.4;

  const palette = ADVENTURER_PALETTES[variant];

  const mats = useMemo(() => {
    const faceTex = createFaceTexture(variant);
    const tunicTex = createTunicFrontTexture(variant);

    const skin = new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.78, metalness: 0.02 });
    const hair = new THREE.MeshStandardMaterial({ color: palette.hair, roughness: 0.85, metalness: 0.02 });
    const hairLight = new THREE.MeshStandardMaterial({ color: palette.hairLight, roughness: 0.82, metalness: 0.02 });
    const face = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.76, metalness: 0.03 });
    const primary = new THREE.MeshStandardMaterial({ color: palette.primary, roughness: 0.78, metalness: variant === "knight" ? 0.55 : 0.06 });
    const primaryLight = new THREE.MeshStandardMaterial({ color: palette.primaryLight, roughness: 0.7, metalness: variant === "knight" ? 0.62 : 0.08 });
    const primaryDark = new THREE.MeshStandardMaterial({ color: palette.primaryDark, roughness: 0.84, metalness: variant === "knight" ? 0.5 : 0.04 });
    const tunicFront = new THREE.MeshStandardMaterial({ map: tunicTex, roughness: variant === "knight" ? 0.42 : 0.78, metalness: variant === "knight" ? 0.58 : 0.08 });
    const accent = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.82, metalness: 0.05 });
    const accentLight = new THREE.MeshStandardMaterial({ color: palette.accentLight, roughness: 0.78, metalness: 0.08 });
    const metal = new THREE.MeshStandardMaterial({ color: palette.metal, roughness: 0.36, metalness: 0.75 });
    const metalLight = new THREE.MeshStandardMaterial({ color: palette.metalLight, roughness: 0.28, metalness: 0.82 });
    const gold = new THREE.MeshStandardMaterial({ color: palette.gold, roughness: 0.32, metalness: 0.72 });
    const goldGlow = new THREE.MeshStandardMaterial({
      color: palette.goldLight,
      emissive: palette.gold,
      emissiveIntensity: variant === "angel" ? 0.85 : 0.2,
      roughness: 0.25,
      metalness: 0.5,
    });
    const leather = new THREE.MeshStandardMaterial({ color: palette.leather, roughness: 0.86, metalness: 0.06 });
    const leatherDark = new THREE.MeshStandardMaterial({ color: palette.leatherDark, roughness: 0.9, metalness: 0.05 });
    const pants = new THREE.MeshStandardMaterial({ color: palette.pants, roughness: variant === "knight" ? 0.48 : 0.86, metalness: variant === "knight" ? 0.52 : 0.04 });
    const boot = new THREE.MeshStandardMaterial({ color: palette.bootDark, roughness: variant === "knight" ? 0.4 : 0.8, metalness: variant === "knight" ? 0.6 : 0.08 });
    const wingLight = new THREE.MeshStandardMaterial({
      color: palette.wingLight ?? "#fbf7ee",
      roughness: 0.7,
      metalness: 0.05,
      emissive: "#fff0c8",
      emissiveIntensity: variant === "angel" ? 0.14 : 0,
    });
    const wingShade = new THREE.MeshStandardMaterial({
      color: palette.wingShade ?? "#cfc6b4",
      roughness: 0.78,
      metalness: 0.04,
    });

    const headFaces =
      variant === "knight"
        ? [primary, primary, primaryDark, primaryDark, face, primaryDark]
        : [skin, skin, hair, skin, face, hair];
    const torsoFaces = [primary, primary, accent, primaryDark, tunicFront, primary];

    return {
      faceTex,
      tunicTex,
      skin,
      hair,
      hairLight,
      face,
      primary,
      primaryLight,
      primaryDark,
      tunicFront,
      accent,
      accentLight,
      metal,
      metalLight,
      gold,
      goldGlow,
      leather,
      leatherDark,
      pants,
      boot,
      wingLight,
      wingShade,
      headFaces,
      torsoFaces,
    };
  }, [variant, palette]);

  useEffect(() => {
    return () => {
      mats.faceTex.dispose();
      mats.tunicTex.dispose();
      mats.skin.dispose();
      mats.hair.dispose();
      mats.hairLight.dispose();
      mats.face.dispose();
      mats.primary.dispose();
      mats.primaryLight.dispose();
      mats.primaryDark.dispose();
      mats.tunicFront.dispose();
      mats.accent.dispose();
      mats.accentLight.dispose();
      mats.metal.dispose();
      mats.metalLight.dispose();
      mats.gold.dispose();
      mats.goldGlow.dispose();
      mats.leather.dispose();
      mats.leatherDark.dispose();
      mats.pants.dispose();
      mats.boot.dispose();
      mats.wingLight.dispose();
      mats.wingShade.dispose();
    };
  }, [mats]);

  // Trigger a clean fresh Victory jump when entering Victory or pressing Victory again.
  // Also cancel any active idle variation immediately when leaving Idle.
  useEffect(() => {
    if (animation === "victory") {
      victoryTimeRef.current = 0;
      idleVarTimeRef.current = null;
      prevTriggerRef.current = actionTrigger;
    } else if (animation === "inspect") {
      victoryTimeRef.current = null;
      idleVarTimeRef.current = null;
      prevTriggerRef.current = actionTrigger;
    } else {
      victoryTimeRef.current = null;
      prevTriggerRef.current = actionTrigger;
    }
  }, [animation, actionTrigger]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const damp = (cur: number, target: number, rate = 10) =>
      THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-rate * dt));

    const root = rootRef.current;
    const pelvis = pelvisRef.current;
    const torso = torsoRef.current;
    const head = headRef.current;
    const lUA = lUpperArmRef.current;
    const lFA = lForearmRef.current;
    const rUA = rUpperArmRef.current;
    const rFA = rForearmRef.current;
    const lUL = lUpperLegRef.current;
    const lLL = lLowerLegRef.current;
    const lFt = lFootRef.current;
    const rUL = rUpperLegRef.current;
    const rLL = rLowerLegRef.current;
    const rFt = rFootRef.current;
    const back = backRef.current;
    const lWing = lWingRef.current;
    const rWing = rWingRef.current;
    const halo = haloRef.current;

    if (!root || !pelvis || !torso || !head || !lUA || !lFA || !rUA || !rFA || !lUL || !lLL || !lFt || !rUL || !rLL || !rFt) {
      return;
    }

    // Subtle floating halo animation for Angel (respects reduced motion)
    if (halo) {
      halo.position.y = reducedMotion ? 0.92 : 0.92 + Math.sin(t * 2.1) * 0.03;
      halo.rotation.y = reducedMotion ? 0 : t * 0.65;
    }

    if (reducedMotion) {
      root.position.set(position[0], position[1], position[2]);
      pelvis.position.y = damp(pelvis.position.y, 0.72);
      torso.rotation.set(damp(torso.rotation.x, 0), damp(torso.rotation.y, 0), damp(torso.rotation.z, 0));
      head.rotation.set(damp(head.rotation.x, 0), damp(head.rotation.y, 0), 0);
      lUL.rotation.x = damp(lUL.rotation.x, 0);
      lLL.rotation.x = damp(lLL.rotation.x, 0);
      lFt.rotation.x = damp(lFt.rotation.x, 0);
      rUL.rotation.x = damp(rUL.rotation.x, 0);
      rLL.rotation.x = damp(rLL.rotation.x, 0);
      rFt.rotation.x = damp(rFt.rotation.x, 0);
      rUA.rotation.set(damp(rUA.rotation.x, animation === "victory" ? -2.2 : 0), 0, damp(rUA.rotation.z, -0.06));
      rFA.rotation.x = damp(rFA.rotation.x, 0);
      lUA.rotation.set(damp(lUA.rotation.x, 0), 0, damp(lUA.rotation.z, 0.06));
      lFA.rotation.x = damp(lFA.rotation.x, 0);
      if (lWing) lWing.rotation.y = damp(lWing.rotation.y, 0.25);
      if (rWing) rWing.rotation.y = damp(rWing.rotation.y, -0.25);
      return;
    }

    // ─── FULL-BODY VICTORY JUMP (1.6s total) ───
    if (animation === "victory" && victoryTimeRef.current !== null && victoryTimeRef.current < 1.6) {
      victoryTimeRef.current += dt;
      const vt = victoryTimeRef.current;

      // Phase timings:
      // 0.00–0.24: Anticipation (crouch, feet planted at y=0)
      // 0.24–0.96: Takeoff -> Apex -> Descent (root.position.y lifts ENTIRE body!)
      // 0.96–1.20: Landing compression (feet reconnect, knees bend)
      // 1.20–1.60: Smooth recovery to Idle
      let rootY = 0;
      let pelvisY = 0.72;
      let hipX = 0;
      let kneeX = 0;
      let ankleX = 0;
      let torsoX = 0;
      let torsoY = 0;
      let rArmX = 0;
      let rArmZ = -0.08;
      let rElbowX = -0.15;
      let lArmX = 0;
      let lArmZ = 0.08;
      let lElbowX = -0.15;
      let wingSpread = 0.25;

      if (vt < 0.24) {
        // Anticipation crouch
        const p = Math.sin((vt / 0.24) * (Math.PI / 2));
        pelvisY = 0.72 - p * 0.14;
        hipX = -0.45 * p;
        kneeX = 0.85 * p;
        ankleX = -0.4 * p;
        torsoX = 0.22 * p;
        rArmX = 0.45 * p;
        lArmX = 0.45 * p;
        rElbowX = -0.6 * p;
        lElbowX = -0.6 * p;
        wingSpread = 0.25 - 0.14 * p;
      } else if (vt < 0.96) {
        // Airborne ballistic jump parabola — BOTH FEET LEAVE THE PLATFORM!
        const u = (vt - 0.24) / 0.72; // 0 → 1
        const arc = 4 * u * (1 - u); // smooth parabola peaking at 1.0
        rootY = arc * 0.72;
        const tuck = Math.sin(u * Math.PI);

        // Extend at takeoff, gentle athletic knee bend at apex
        hipX = -0.32 * tuck + (u < 0.18 ? 0.18 * (1 - u / 0.18) : 0);
        kneeX = 0.62 * tuck;
        ankleX = 0.25 * tuck;
        torsoX = -0.08 * arc;

        // Archetype-specific celebratory poses!
        if (variant === "knight") {
          // Sword raised high!
          rArmX = -2.65 * Math.min(1, u * 2.1);
          rArmZ = -0.18;
          rElbowX = -0.2;
          lArmX = -0.55 * tuck;
          lArmZ = 0.45 * tuck;
          lElbowX = -0.4;
          torsoY = 0.16 * arc;
        } else if (variant === "angel") {
          // Graceful outstretched arms & dramatic wing flourish!
          rArmX = -2.15 * Math.min(1, u * 2.0);
          lArmX = -2.15 * Math.min(1, u * 2.0);
          rArmZ = -0.52 * arc;
          lArmZ = 0.52 * arc;
          wingSpread = 0.25 + 0.58 * arc;
        } else if (variant === "wayfarer") {
          // Confident fist pump & heroic spin tilt
          rArmX = -2.45 * Math.min(1, u * 2.2);
          rArmZ = -0.25;
          lArmX = 0.35 * arc;
          lArmZ = 0.32 * arc;
          torsoY = -0.2 * arc;
        } else {
          // Wanderer double-arm cheerful leap!
          rArmX = -2.5 * Math.min(1, u * 2.1);
          lArmX = -2.35 * Math.min(1, u * 2.1);
          rArmZ = -0.24 * arc;
          lArmZ = 0.24 * arc;
        }
      } else if (vt < 1.2) {
        // Landing impact squash (feet touch pedestal at y = 0!)
        const p = Math.sin(((vt - 0.96) / 0.24) * Math.PI);
        pelvisY = 0.72 - p * 0.15;
        hipX = -0.48 * p;
        kneeX = 0.92 * p;
        ankleX = -0.44 * p;
        torsoX = 0.18 * p;
        rArmX = -1.2 * (1 - (vt - 0.96) / 0.24);
        lArmX = -1.1 * (1 - (vt - 0.96) / 0.24);
        wingSpread = 0.25 + 0.2 * (1 - (vt - 0.96) / 0.24);
      } else {
        // Smooth recovery back to standing pose
        const u = (vt - 1.2) / 0.4;
        const ease = 1 - Math.pow(1 - u, 3);
        pelvisY = 0.72;
        wingSpread = THREE.MathUtils.lerp(0.32, 0.25, ease);
      }

      root.position.y = damp(root.position.y, position[1] + rootY, 24);
      pelvis.position.y = damp(pelvis.position.y, pelvisY, 22);
      torso.rotation.x = damp(torso.rotation.x, torsoX, 18);
      torso.rotation.y = damp(torso.rotation.y, torsoY, 14);
      head.rotation.x = damp(head.rotation.x, -torsoX * 0.55, 16);
      head.rotation.y = damp(head.rotation.y, 0, 14);

      lUL.rotation.x = damp(lUL.rotation.x, hipX, 20);
      rUL.rotation.x = damp(rUL.rotation.x, hipX, 20);
      lLL.rotation.x = damp(lLL.rotation.x, kneeX, 20);
      rLL.rotation.x = damp(rLL.rotation.x, kneeX, 20);
      lFt.rotation.x = damp(lFt.rotation.x, ankleX, 20);
      rFt.rotation.x = damp(rFt.rotation.x, ankleX, 20);

      rUA.rotation.x = damp(rUA.rotation.x, rArmX, 18);
      rUA.rotation.z = damp(rUA.rotation.z, rArmZ, 18);
      rFA.rotation.x = damp(rFA.rotation.x, rElbowX, 18);
      lUA.rotation.x = damp(lUA.rotation.x, lArmX, 18);
      lUA.rotation.z = damp(lUA.rotation.z, lArmZ, 18);
      lFA.rotation.x = damp(lFA.rotation.x, lElbowX, 18);

      if (back) back.rotation.x = damp(back.rotation.x, 0.14 + rootY * 0.65, 14);
      if (lWing) lWing.rotation.y = damp(lWing.rotation.y, wingSpread, 14);
      if (rWing) rWing.rotation.y = damp(rWing.rotation.y, -wingSpread, 14);
      return;
    }

    // Return root smoothly to ground y = position[1]
    root.position.y = damp(root.position.y, position[1], 14);
    pelvis.position.y = damp(pelvis.position.y, 0.72, 12);
    lUL.rotation.x = damp(lUL.rotation.x, 0, 10);
    lLL.rotation.x = damp(lLL.rotation.x, 0, 10);
    lFt.rotation.x = damp(lFt.rotation.x, 0, 10);
    rUL.rotation.x = damp(rUL.rotation.x, 0, 10);
    rLL.rotation.x = damp(rLL.rotation.x, 0, 10);
    rFt.rotation.x = damp(rFt.rotation.x, 0, 10);

    // ─── INSPECT POSE ───
    if (animation === "inspect") {
      const breathe = Math.sin(t * 1.9) * 0.018;
      pelvis.position.y = damp(pelvis.position.y, 0.72 + breathe * 0.4, 10);
      torso.rotation.set(damp(torso.rotation.x, 0.04), damp(torso.rotation.y, 0.24), 0);
      head.rotation.set(damp(head.rotation.x, 0.06), damp(head.rotation.y, -0.22 + Math.sin(t * 1.0) * 0.08), 0);
      rUA.rotation.set(damp(rUA.rotation.x, -0.72 + Math.sin(t * 1.5) * 0.04), 0, damp(rUA.rotation.z, -0.22));
      rFA.rotation.x = damp(rFA.rotation.x, -0.58);
      lUA.rotation.set(damp(lUA.rotation.x, 0.14), 0, damp(lUA.rotation.z, 0.1));
      lFA.rotation.x = damp(lFA.rotation.x, -0.22);
      if (back) back.rotation.x = damp(back.rotation.x, 0.16 + Math.sin(t * 1.4) * 0.03);
      if (lWing) lWing.rotation.y = damp(lWing.rotation.y, 0.36 + Math.sin(t * 1.5) * 0.05);
      if (rWing) rWing.rotation.y = damp(rWing.rotation.y, -0.36 - Math.sin(t * 1.5) * 0.05);
      return;
    }

    // ─── ARCHETYPE-TUNED IDLE STATE MACHINE (base idle + cooldown-gated subtle variations) ───
    if (idleVarTimeRef.current !== null) {
      idleVarTimeRef.current += dt;
      if (idleVarTimeRef.current >= idleVarDuration) {
        idleVarTimeRef.current = null;
        idleCooldownRef.current = 7.5 + ((Math.sin(t * 1.7) * 0.5 + 0.5) * 4.5);
      }
    } else {
      idleCooldownRef.current -= dt;
      if (idleCooldownRef.current <= 0) {
        idleVarTimeRef.current = 0;
      }
    }

    const vActive = idleVarTimeRef.current !== null;
    const vEnv = vActive
      ? Math.sin(((idleVarTimeRef.current ?? 0) / idleVarDuration) * Math.PI)
      : 0;

    const breathSpeed = variant === "knight" ? 1.4 : variant === "angel" ? 1.65 : 1.95;
    const breathe = Math.sin(t * breathSpeed) * 0.018;
    const swayAmp = variant === "knight" ? 0.025 : variant === "wayfarer" ? 0.045 : 0.04;
    const headAmp = variant === "knight" ? 0.06 : variant === "angel" ? 0.09 : 0.12;

    let rootFloatY = 0;
    let pelvisX = 0;
    let torsoPitch = breathe * 0.9;
    let torsoYaw = variant === "wayfarer" ? 0.06 : 0;
    let headPitch = Math.sin(t * 0.95) * 0.03;
    let headYaw = Math.sin(t * 0.6) * headAmp;
    let lArmX = Math.sin(t * 1.5) * swayAmp;
    let lArmZ = 0.08 + breathe * 0.6;
    let lElbowX = variant === "knight" ? -0.35 : -0.14;
    let rArmX = -Math.sin(t * 1.5) * swayAmp;
    let rArmZ = -0.08 - breathe * 0.6;
    let rElbowX = variant === "knight" ? -0.25 : -0.14;
    let backPitch =
      (variant === "wayfarer" ? 0.18 : 0.12) +
      Math.sin(t * 1.8) * (variant === "wayfarer" ? 0.06 : 0.035);
    let wingSpread = 0.28 + Math.sin(t * 1.35) * 0.085;

    if (vEnv > 0) {
      if (variant === "wanderer") {
        // Looks around, adjusts hip satchel with left hand, shifts weight naturally
        const lookWave = Math.sin(((idleVarTimeRef.current ?? 0) / idleVarDuration) * Math.PI * 2);
        pelvisX = 0.05 * vEnv;
        headYaw += lookWave * 0.28 * vEnv;
        torsoYaw += lookWave * 0.08 * vEnv;
        lArmX = THREE.MathUtils.lerp(lArmX, -0.32, vEnv);
        lArmZ = THREE.MathUtils.lerp(lArmZ, 0.24, vEnv);
        lElbowX = THREE.MathUtils.lerp(lElbowX, -0.78, vEnv);
      } else if (variant === "wayfarer") {
        // Adjusts cloak across chest & gazes toward horizon
        torsoYaw += 0.18 * vEnv;
        headYaw += 0.26 * vEnv;
        headPitch -= 0.06 * vEnv;
        rArmX = THREE.MathUtils.lerp(rArmX, -0.55, vEnv);
        rArmZ = THREE.MathUtils.lerp(rArmZ, 0.18, vEnv);
        rElbowX = THREE.MathUtils.lerp(rElbowX, -0.95, vEnv);
        backPitch += 0.12 * vEnv;
      } else if (variant === "knight") {
        // Straightens disciplined posture, checks armor/gauntlet, rests hand near hilt
        torsoPitch -= 0.06 * vEnv;
        headPitch += 0.08 * vEnv;
        rArmX = THREE.MathUtils.lerp(rArmX, -0.38, vEnv);
        rArmZ = THREE.MathUtils.lerp(rArmZ, -0.18, vEnv);
        rElbowX = THREE.MathUtils.lerp(rElbowX, -0.82, vEnv);
        lArmX = THREE.MathUtils.lerp(lArmX, -0.18, vEnv);
        lElbowX = THREE.MathUtils.lerp(lElbowX, -0.62, vEnv);
      } else {
        // Angel gentle floating rise, graceful wing flare, serene head tilt
        rootFloatY = 0.14 * vEnv;
        wingSpread += 0.28 * vEnv;
        headPitch -= 0.05 * vEnv;
        lArmZ += 0.16 * vEnv;
        rArmZ -= 0.16 * vEnv;
      }
    }

    root.position.y = damp(root.position.y, position[1] + rootFloatY, 6);
    pelvis.position.x = damp(pelvis.position.x, pelvisX, 8);
    pelvis.position.y = damp(pelvis.position.y, 0.72 + breathe * 0.6, 10);
    torso.rotation.set(damp(torso.rotation.x, torsoPitch), damp(torso.rotation.y, torsoYaw), 0);
    head.rotation.set(damp(head.rotation.x, headPitch), damp(head.rotation.y, headYaw), 0);

    lUA.rotation.set(damp(lUA.rotation.x, lArmX), 0, damp(lUA.rotation.z, lArmZ));
    lFA.rotation.x = damp(lFA.rotation.x, lElbowX);
    rUA.rotation.set(damp(rUA.rotation.x, rArmX), 0, damp(rUA.rotation.z, rArmZ));
    rFA.rotation.x = damp(rFA.rotation.x, rElbowX);

    if (back) back.rotation.x = damp(back.rotation.x, backPitch);
    if (lWing && rWing) {
      lWing.rotation.y = damp(lWing.rotation.y, wingSpread, 8);
      rWing.rotation.y = damp(rWing.rotation.y, -wingSpread, 8);
    }
  });

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={rotation}
      scale={scale}
      name={`evolvr-archetype-${variant}`}
    >
      {/* Ground FX slot */}
      <group name="slot-fx">{slots?.fx}</group>

      {/* Pelvis pivot (drives coordinated full-body stance & squash) */}
      <group ref={pelvisRef} position={[0, 0.72, 0]}>
        {/* Left Leg (hip → upper leg → knee → lower leg → ankle → foot) */}
        <group ref={lUpperLegRef} position={[-0.17, 0, 0]}>
          <mesh position={[0, -0.18, 0]} material={mats.pants} castShadow={castShadow} receiveShadow={receiveShadow}>
            <boxGeometry args={[0.27, 0.36, 0.28]} />
          </mesh>
          <group ref={lLowerLegRef} position={[0, -0.36, 0]}>
            <mesh position={[0, -0.13, 0]} material={variant === "knight" ? mats.metal : mats.leather} castShadow={castShadow} receiveShadow={receiveShadow}>
              <boxGeometry args={[0.28, 0.26, 0.29]} />
            </mesh>
            {variant === "knight" && (
              <mesh position={[0, -0.02, 0.15]} material={mats.gold} castShadow={castShadow}>
                <boxGeometry args={[0.16, 0.1, 0.05]} />
              </mesh>
            )}
            <group ref={lFootRef} position={[0, -0.26, 0]}>
              <mesh position={[0, -0.05, 0.05]} material={mats.boot} castShadow={castShadow} receiveShadow={receiveShadow}>
                <boxGeometry args={[0.29, 0.1, 0.38]} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Right Leg */}
        <group ref={rUpperLegRef} position={[0.17, 0, 0]}>
          <mesh position={[0, -0.18, 0]} material={mats.pants} castShadow={castShadow} receiveShadow={receiveShadow}>
            <boxGeometry args={[0.27, 0.36, 0.28]} />
          </mesh>
          <group ref={rLowerLegRef} position={[0, -0.36, 0]}>
            <mesh position={[0, -0.13, 0]} material={variant === "knight" ? mats.metal : mats.leather} castShadow={castShadow} receiveShadow={receiveShadow}>
              <boxGeometry args={[0.28, 0.26, 0.29]} />
            </mesh>
            {variant === "knight" && (
              <mesh position={[0, -0.02, 0.15]} material={mats.gold} castShadow={castShadow}>
                <boxGeometry args={[0.16, 0.1, 0.05]} />
              </mesh>
            )}
            <group ref={rFootRef} position={[0, -0.26, 0]}>
              <mesh position={[0, -0.05, 0.05]} material={mats.boot} castShadow={castShadow} receiveShadow={receiveShadow}>
                <boxGeometry args={[0.29, 0.1, 0.38]} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Torso Rig */}
        <group ref={torsoRef} position={[0, 0, 0]}>
          {/* Core torso block */}
          <mesh position={[0, 0.38, 0]} material={mats.torsoFaces} castShadow={castShadow} receiveShadow={receiveShadow}>
            <boxGeometry args={[0.66, 0.76, 0.38]} />
          </mesh>

          {/* Skirt / Robe / Faulds lower layer for richer silhouettes */}
          {variant === "angel" && (
            <mesh position={[0, -0.08, 0]} material={mats.primary} castShadow={castShadow} receiveShadow={receiveShadow}>
              <boxGeometry args={[0.72, 0.34, 0.42]} />
            </mesh>
          )}
          {variant === "angel" && (
            <mesh position={[0, -0.25, 0]} material={mats.gold} castShadow={castShadow}>
              <boxGeometry args={[0.74, 0.04, 0.44]} />
            </mesh>
          )}
          {variant === "wayfarer" && (
            <mesh position={[0, -0.02, -0.02]} material={mats.primaryDark} castShadow={castShadow}>
              <boxGeometry args={[0.72, 0.24, 0.42]} />
            </mesh>
          )}
          {variant === "wanderer" && (
            /* Small leather travel satchel on right hip */
            <mesh position={[-0.36, 0.08, -0.06]} material={mats.leather} castShadow={castShadow}>
              <boxGeometry args={[0.16, 0.26, 0.24]} />
            </mesh>
          )}
          {variant === "knight" && (
            /* Sculpted breastplate relief & belt buckle */
            <>
              <mesh position={[0, 0.46, 0.21]} material={mats.metalLight} castShadow={castShadow}>
                <boxGeometry args={[0.56, 0.34, 0.06]} />
              </mesh>
              <mesh position={[0, 0.46, 0.245]} material={mats.gold} castShadow={castShadow}>
                <boxGeometry args={[0.12, 0.26, 0.03]} />
              </mesh>
            </>
          )}

          {/* Neck collar / scarf */}
          <mesh position={[0, 0.77, 0]} material={variant === "knight" ? mats.primaryDark : mats.accent} castShadow={castShadow}>
            <boxGeometry args={[0.72, 0.12, 0.44]} />
          </mesh>
          {variant === "wayfarer" && (
            <mesh position={[0.14, 0.56, 0.22]} rotation={[0, 0, -0.14]} material={mats.accentLight} castShadow={castShadow}>
              <boxGeometry args={[0.18, 0.42, 0.06]} />
            </mesh>
          )}

          {/* Modular outfit slot */}
          <group position={[0, 0.38, 0]} name="slot-outfit">
            {slots?.outfit}
          </group>

          {/* Back / Cloak / Wings slot */}
          <group ref={backRef} position={[0, 0.74, -0.2]} name="slot-back">
            {slots?.back ?? (
              <>
                {variant === "wanderer" && (
                  <group>
                    <mesh position={[0, -0.34, -0.04]} material={mats.leatherDark} castShadow={castShadow}>
                      <boxGeometry args={[0.58, 0.68, 0.07]} />
                    </mesh>
                    {/* Rolled travel bedroll across upper back */}
                    <mesh position={[0, -0.08, -0.12]} material={mats.accent} castShadow={castShadow}>
                      <boxGeometry args={[0.56, 0.16, 0.14]} />
                    </mesh>
                  </group>
                )}

                {variant === "wayfarer" && (
                  <group>
                    {/* Sweeping layered explorer cloak */}
                    <mesh position={[0, -0.42, -0.04]} material={mats.primary} castShadow={castShadow}>
                      <boxGeometry args={[0.72, 0.88, 0.07]} />
                    </mesh>
                    <mesh position={[0, -0.84, -0.045]} material={mats.gold}>
                      <boxGeometry args={[0.74, 0.05, 0.08]} />
                    </mesh>
                    <mesh position={[-0.14, -0.24, -0.09]} material={mats.accent} castShadow={castShadow}>
                      <boxGeometry args={[0.2, 0.52, 0.05]} />
                    </mesh>
                  </group>
                )}

                {variant === "knight" && (
                  <group>
                    {/* Crimson & gold knight half-cape */}
                    <mesh position={[0, -0.44, -0.05]} material={mats.accent} castShadow={castShadow}>
                      <boxGeometry args={[0.66, 0.92, 0.07]} />
                    </mesh>
                    <mesh position={[0, -0.89, -0.05]} material={mats.gold}>
                      <boxGeometry args={[0.68, 0.05, 0.08]} />
                    </mesh>
                  </group>
                )}

                {variant === "angel" && (
                  <group position={[0, -0.12, -0.04]}>
                    {/* Left articulated multi-feathered voxel wing */}
                    <group ref={lWingRef} position={[-0.18, 0, 0]} rotation={[0, 0.28, 0.12]}>
                      <mesh position={[-0.3, 0.22, -0.02]} material={mats.wingLight} castShadow={castShadow}>
                        <boxGeometry args={[0.62, 0.24, 0.08]} />
                      </mesh>
                      <mesh position={[-0.58, 0.34, -0.02]} material={mats.wingLight} castShadow={castShadow}>
                        <boxGeometry args={[0.42, 0.22, 0.07]} />
                      </mesh>
                      <mesh position={[-0.46, 0.04, -0.03]} material={mats.wingShade} castShadow={castShadow}>
                        <boxGeometry args={[0.56, 0.18, 0.06]} />
                      </mesh>
                      <mesh position={[-0.32, -0.14, -0.04]} material={mats.wingShade} castShadow={castShadow}>
                        <boxGeometry args={[0.42, 0.18, 0.06]} />
                      </mesh>
                      <mesh position={[-0.2, -0.32, -0.05]} material={mats.wingLight} castShadow={castShadow}>
                        <boxGeometry args={[0.26, 0.22, 0.05]} />
                      </mesh>
                    </group>

                    {/* Right articulated multi-feathered voxel wing */}
                    <group ref={rWingRef} position={[0.18, 0, 0]} rotation={[0, -0.28, -0.12]}>
                      <mesh position={[0.3, 0.22, -0.02]} material={mats.wingLight} castShadow={castShadow}>
                        <boxGeometry args={[0.62, 0.24, 0.08]} />
                      </mesh>
                      <mesh position={[0.58, 0.34, -0.02]} material={mats.wingLight} castShadow={castShadow}>
                        <boxGeometry args={[0.42, 0.22, 0.07]} />
                      </mesh>
                      <mesh position={[0.46, 0.04, -0.03]} material={mats.wingShade} castShadow={castShadow}>
                        <boxGeometry args={[0.56, 0.18, 0.06]} />
                      </mesh>
                      <mesh position={[0.32, -0.14, -0.04]} material={mats.wingShade} castShadow={castShadow}>
                        <boxGeometry args={[0.42, 0.18, 0.06]} />
                      </mesh>
                      <mesh position={[0.2, -0.32, -0.05]} material={mats.wingLight} castShadow={castShadow}>
                        <boxGeometry args={[0.26, 0.22, 0.05]} />
                      </mesh>
                    </group>
                  </group>
                )}
              </>
            )}
          </group>

          {/* Left Arm (shoulder → upper arm → elbow → forearm/hand) */}
          <group ref={lUpperArmRef} position={[-0.47, 0.68, 0]}>
            <mesh position={[0, -0.13, 0]} material={mats.primaryLight} castShadow={castShadow} receiveShadow={receiveShadow}>
              <boxGeometry args={[0.25, 0.3, 0.27]} />
            </mesh>
            {/* Archetype shoulder pauldrons */}
            {variant === "knight" && (
              <mesh position={[-0.08, 0.02, 0]} material={mats.metalLight} castShadow={castShadow}>
                <boxGeometry args={[0.32, 0.22, 0.36]} />
              </mesh>
            )}
            {variant === "wayfarer" && (
              <mesh position={[-0.05, 0.03, 0]} material={mats.leather} castShadow={castShadow}>
                <boxGeometry args={[0.28, 0.12, 0.3]} />
              </mesh>
            )}
            {variant === "angel" && (
              <mesh position={[-0.05, 0.04, 0]} material={mats.gold} castShadow={castShadow}>
                <boxGeometry args={[0.28, 0.1, 0.32]} />
              </mesh>
            )}
            <group position={[-0.06, 0.04, 0]} name="slot-shoulder-left">
              {slots?.shoulderLeft}
            </group>

            <group ref={lForearmRef} position={[0, -0.28, 0]}>
              <mesh position={[0, -0.11, 0]} material={variant === "wanderer" ? mats.leather : mats.primary} castShadow={castShadow} receiveShadow={receiveShadow}>
                <boxGeometry args={[0.23, 0.24, 0.24]} />
              </mesh>
              <mesh position={[0, -0.3, 0]} material={variant === "knight" ? mats.metal : mats.skin} castShadow={castShadow}>
                <boxGeometry args={[0.21, 0.15, 0.21]} />
              </mesh>
              {/* Left hand equipment slot + Knight cosmetic kite shield */}
              <group position={[-0.08, -0.28, 0.1]} name="slot-hand-left">
                {slots?.handLeft ?? (variant === "knight" && (
                  <group rotation={[0.1, -0.35, 0]}>
                    <mesh material={mats.metal} castShadow={castShadow}>
                      <boxGeometry args={[0.1, 0.62, 0.44]} />
                    </mesh>
                    <mesh position={[-0.035, 0.02, 0]} material={mats.gold}>
                      <boxGeometry args={[0.05, 0.48, 0.1]} />
                    </mesh>
                    <mesh position={[-0.035, 0.08, 0]} material={mats.gold}>
                      <boxGeometry args={[0.05, 0.1, 0.32]} />
                    </mesh>
                  </group>
                ))}
              </group>
            </group>
          </group>

          {/* Right Arm */}
          <group ref={rUpperArmRef} position={[0.47, 0.68, 0]}>
            <mesh position={[0, -0.13, 0]} material={mats.primaryLight} castShadow={castShadow} receiveShadow={receiveShadow}>
              <boxGeometry args={[0.25, 0.3, 0.27]} />
            </mesh>
            {variant === "knight" && (
              <mesh position={[0.08, 0.02, 0]} material={mats.metalLight} castShadow={castShadow}>
                <boxGeometry args={[0.32, 0.22, 0.36]} />
              </mesh>
            )}
            {variant === "wayfarer" && (
              <mesh position={[0.05, 0.03, 0]} material={mats.leather} castShadow={castShadow}>
                <boxGeometry args={[0.28, 0.12, 0.3]} />
              </mesh>
            )}
            {variant === "angel" && (
              <mesh position={[0.05, 0.04, 0]} material={mats.gold} castShadow={castShadow}>
                <boxGeometry args={[0.28, 0.1, 0.32]} />
              </mesh>
            )}
            <group position={[0.06, 0.04, 0]} name="slot-shoulder-right">
              {slots?.shoulderRight}
            </group>

            <group ref={rForearmRef} position={[0, -0.28, 0]}>
              <mesh position={[0, -0.11, 0]} material={variant === "wanderer" ? mats.leather : mats.primary} castShadow={castShadow} receiveShadow={receiveShadow}>
                <boxGeometry args={[0.23, 0.24, 0.24]} />
              </mesh>
              <mesh position={[0, -0.3, 0]} material={variant === "knight" ? mats.metal : mats.skin} castShadow={castShadow}>
                <boxGeometry args={[0.21, 0.15, 0.21]} />
              </mesh>
              {/* Right hand equipment slot + Knight cosmetic longsword */}
              <group position={[0.02, -0.3, 0.12]} name="slot-hand-right">
                {slots?.handRight ?? (variant === "knight" && (
                  <group rotation={[Math.PI * 0.42, 0, 0]}>
                    {/* Hilt */}
                    <mesh position={[0, -0.1, 0]} material={mats.leatherDark}>
                      <boxGeometry args={[0.07, 0.26, 0.07]} />
                    </mesh>
                    {/* Gold crossguard */}
                    <mesh position={[0, 0.04, 0]} material={mats.gold}>
                      <boxGeometry args={[0.28, 0.07, 0.1]} />
                    </mesh>
                    {/* Steel blade */}
                    <mesh position={[0, 0.56, 0]} material={mats.metalLight} castShadow={castShadow}>
                      <boxGeometry args={[0.1, 0.96, 0.04]} />
                    </mesh>
                    {/* Pommel */}
                    <mesh position={[0, -0.24, 0]} material={mats.gold}>
                      <boxGeometry args={[0.1, 0.08, 0.1]} />
                    </mesh>
                  </group>
                ))}
              </group>
            </group>
          </group>

          {/* Head */}
          <group ref={headRef} position={[0, 0.84, 0]}>
            <mesh position={[0, 0.35, 0]} material={mats.headFaces} castShadow={castShadow} receiveShadow={receiveShadow}>
              <boxGeometry args={[0.7, 0.7, 0.66]} />
            </mesh>

            {/* Archetype-specific headwear & hair silhouettes */}
            {variant === "wanderer" && (
              /* Distinctive traveler hood & earthy cowl */
              <group>
                <mesh position={[0, 0.72, -0.04]} material={mats.leatherDark} castShadow={castShadow}>
                  <boxGeometry args={[0.82, 0.16, 0.78]} />
                </mesh>
                <mesh position={[0, 0.42, -0.34]} material={mats.leatherDark} castShadow={castShadow}>
                  <boxGeometry args={[0.82, 0.68, 0.18]} />
                </mesh>
                <mesh position={[-0.38, 0.44, -0.04]} material={mats.leatherDark} castShadow={castShadow}>
                  <boxGeometry args={[0.1, 0.62, 0.62]} />
                </mesh>
                <mesh position={[0.38, 0.44, -0.04]} material={mats.leatherDark} castShadow={castShadow}>
                  <boxGeometry args={[0.1, 0.62, 0.62]} />
                </mesh>
                <mesh position={[0, 0.64, 0.32]} material={mats.accent}>
                  <boxGeometry args={[0.8, 0.09, 0.12]} />
                </mesh>
              </group>
            )}

            {variant === "wayfarer" && (
              <group>
                <mesh position={[0, 0.72, -0.02]} material={mats.hair} castShadow={castShadow}>
                  <boxGeometry args={[0.78, 0.16, 0.74]} />
                </mesh>
                <mesh position={[0, 0.3, -0.36]} material={mats.hair} castShadow={castShadow}>
                  <boxGeometry args={[0.8, 0.84, 0.16]} />
                </mesh>
                <mesh position={[-0.38, 0.3, -0.02]} material={mats.hair} castShadow={castShadow}>
                  <boxGeometry args={[0.1, 0.76, 0.56]} />
                </mesh>
                <mesh position={[0.38, 0.3, -0.02]} material={mats.hair} castShadow={castShadow}>
                  <boxGeometry args={[0.1, 0.76, 0.56]} />
                </mesh>
                <mesh position={[0, 0.76, -0.16]} material={mats.hairLight}>
                  <boxGeometry args={[0.38, 0.1, 0.32]} />
                </mesh>
              </group>
            )}

            {variant === "knight" && (
              /* Steel great helm with gold crest & crimson plume */
              <group>
                <mesh position={[0, 0.74, -0.02]} material={mats.metalLight} castShadow={castShadow}>
                  <boxGeometry args={[0.76, 0.14, 0.74]} />
                </mesh>
                <mesh position={[0, 0.85, -0.02]} material={mats.gold} castShadow={castShadow}>
                  <boxGeometry args={[0.12, 0.14, 0.62]} />
                </mesh>
                {/* Flowing crimson plume */}
                <mesh position={[0, 0.96, -0.18]} rotation={[-0.2, 0, 0]} material={mats.accentLight} castShadow={castShadow}>
                  <boxGeometry args={[0.14, 0.22, 0.44]} />
                </mesh>
                <mesh position={[0, 0.82, -0.44]} rotation={[-0.45, 0, 0]} material={mats.accent} castShadow={castShadow}>
                  <boxGeometry args={[0.12, 0.26, 0.18]} />
                </mesh>
              </group>
            )}

            {variant === "angel" && (
              /* Flowing golden hair + subtle floating halo */
              <group>
                <mesh position={[0, 0.72, -0.02]} material={mats.hair} castShadow={castShadow}>
                  <boxGeometry args={[0.78, 0.15, 0.74]} />
                </mesh>
                <mesh position={[0, 0.26, -0.36]} material={mats.hairLight} castShadow={castShadow}>
                  <boxGeometry args={[0.8, 0.9, 0.16]} />
                </mesh>
                <mesh position={[-0.38, 0.28, -0.02]} material={mats.hairLight} castShadow={castShadow}>
                  <boxGeometry args={[0.1, 0.78, 0.56]} />
                </mesh>
                <mesh position={[0.38, 0.28, -0.02]} material={mats.hairLight} castShadow={castShadow}>
                  <boxGeometry args={[0.1, 0.78, 0.56]} />
                </mesh>
                <group ref={haloRef} position={[0, 0.92, 0]}>
                  <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.goldGlow}>
                    <torusGeometry args={[0.36, 0.04, 6, 16]} />
                  </mesh>
                </group>
              </group>
            )}

            {/* Modular headgear slot */}
            <group position={[0, 0.82, 0]} name="slot-headgear">
              {slots?.headgear}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
