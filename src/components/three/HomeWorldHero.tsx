"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useRef, useState } from "react";
import { ThreeErrorBoundary } from "./ThreeErrorBoundary";
import {
  useInView,
  usePageVisible,
  usePrefersReducedMotion,
  useThreeCapability,
} from "./quality";
import { getAvatarMeta } from "@/components/progress/AvatarProvider";
import type { AvatarVariant } from "./textures";

const CampsiteScene = dynamic(() => import("./CampsiteScene"), {
  ssr: false,
  loading: () => null,
});

function StaticCampsiteFallback({ variant }: { variant: AvatarVariant }) {
  const meta = getAvatarMeta(variant);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <Image
        src="/scenes/journey-dusk.webp"
        alt=""
        fill
        priority
        unoptimized
        sizes="100vw"
        className="object-cover object-center opacity-50"
      />
      <Image
        src={meta.fallbackSvg}
        alt=""
        width={96}
        height={128}
        priority
        unoptimized
        className="pixel-crisp absolute right-6 bottom-0 hidden h-[88%] w-auto object-contain opacity-90 sm:block"
      />
    </div>
  );
}

/**
 * Lazy-loaded, SSR-safe 3D campsite backdrop for Home's Player Header.
 * Automatically falls back to Evolvr's existing pixel-art dusk backdrop when
 * WebGL is unavailable, context is lost, or an error boundary trips.
 */
export function HomeWorldHeroBackdrop({ variant }: { variant: AvatarVariant }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { checked, webglSupported, quality } = useThreeCapability();
  const reducedMotion = usePrefersReducedMotion();
  const inView = useInView(containerRef);
  const pageVisible = usePageVisible();
  const [contextLost, setContextLost] = useState(false);

  const canRender3D = checked && webglSupported && !contextLost;
  const active = inView && pageVisible;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0c1220]"
    >
      {/* Always keep static backdrop beneath while loading or when falling back */}
      <StaticCampsiteFallback variant={variant} />

      {canRender3D && (
        <ThreeErrorBoundary fallback={<StaticCampsiteFallback variant={variant} />}>
          <div className="absolute inset-0">
            <CampsiteScene
              variant={variant}
              quality={quality}
              reducedMotion={reducedMotion}
              active={active}
              onContextLost={() => setContextLost(true)}
              onContextRestored={() => setContextLost(false)}
            />
          </div>
        </ThreeErrorBoundary>
      )}
    </div>
  );
}

