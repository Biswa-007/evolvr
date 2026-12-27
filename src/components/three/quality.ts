"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

export type QualityTier = "HIGH" | "MEDIUM" | "LOW";

export interface QualityConfig {
  tier: QualityTier;
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  emberCount: number;
  moteCount: number;
  antialias: boolean;
  enableParallax: boolean;
}

export const QUALITY_CONFIGS: Record<QualityTier, QualityConfig> = {
  HIGH: {
    tier: "HIGH",
    dpr: [1, 2],
    shadows: true,
    shadowMapSize: 1024,
    emberCount: 24,
    moteCount: 18,
    antialias: true,
    enableParallax: true,
  },
  MEDIUM: {
    tier: "MEDIUM",
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 512,
    emberCount: 14,
    moteCount: 10,
    antialias: true,
    enableParallax: true,
  },
  LOW: {
    tier: "LOW",
    dpr: [1, 1],
    shadows: false,
    shadowMapSize: 256,
    emberCount: 6,
    moteCount: 5,
    antialias: false,
    enableParallax: false,
  },
};

/** Checks whether the browser can create a WebGL context cleanly. */
export function isWebGLAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("experimental-webgl")) as WebGLRenderingContext | WebGL2RenderingContext | null;
    if (!gl) return false;
    const ext = gl.getExtension("WEBGL_lose_context");
    if (ext) ext.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Detects a sensible adaptive quality tier without invasive probing. */
export function detectQualityTier(): QualityTier {
  if (typeof window === "undefined") return "MEDIUM";

  const isCoarsePointer =
    window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const isSmallScreen = window.innerWidth < 768;
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;

  if (isSmallScreen || isCoarsePointer || cores <= 2 || (memory !== undefined && memory <= 2)) {
    return "LOW";
  }

  // Detect software WebGL renderers (e.g. SwiftShader/llvmpipe) to keep UI responsive.
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "");
        if (/swiftshader|llvmpipe|software/i.test(renderer)) {
          const ext = gl.getExtension("WEBGL_lose_context");
          if (ext) ext.loseContext();
          return "LOW";
        }
      }
      const ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    }
  } catch {
    // Ignore probe errors; fall through to hardware heuristic.
  }

  if (cores >= 8 && (memory === undefined || memory >= 8) && window.innerWidth >= 1100) {
    return "HIGH";
  }

  return "MEDIUM";
}

/** Tracks prefers-reduced-motion reactively on the client. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return reduced;
}

/** Tracks whether an element is currently visible in the viewport. */
export function useInView(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref]);

  return inView;
}

/** Tracks document tab visibility so background tabs pause animation frames. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  return visible;
}

const NOOP_SUBSCRIBE = () => () => {};

const SERVER_CAPABILITY = {
  checked: false,
  webglSupported: false,
  quality: QUALITY_CONFIGS.MEDIUM,
};

let cachedClientCapability: {
  checked: boolean;
  webglSupported: boolean;
  quality: QualityConfig;
} | null = null;

function getClientCapability() {
  if (!cachedClientCapability) {
    const supported = isWebGLAvailable();
    const tier = supported ? detectQualityTier() : "LOW";
    cachedClientCapability = {
      checked: true,
      webglSupported: supported,
      quality: QUALITY_CONFIGS[tier],
    };
  }
  return cachedClientCapability;
}

/** Determines whether WebGL is supported and picks the quality config once on the client (SSR-safe). */
export function useThreeCapability(): {
  checked: boolean;
  webglSupported: boolean;
  quality: QualityConfig;
} {
  return useSyncExternalStore(
    NOOP_SUBSCRIBE,
    getClientCapability,
    () => SERVER_CAPABILITY
  );
}

