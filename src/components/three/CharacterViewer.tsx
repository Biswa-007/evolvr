"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useRef, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { ThreeErrorBoundary } from "./ThreeErrorBoundary";
import {
  useInView,
  usePageVisible,
  usePrefersReducedMotion,
  useThreeCapability,
} from "./quality";
import { getAvatarMeta } from "@/components/progress/AvatarProvider";
import type { AdventurerAnimation } from "./VoxelAdventurer";
import type { AvatarVariant } from "./textures";
import { cn } from "@/lib/utils";

const CharacterViewerScene = dynamic(() => import("./CharacterViewerScene"), {
  ssr: false,
  loading: () => null,
});

function CharacterFallback({
  variant,
  displayName,
}: {
  variant: AvatarVariant;
  displayName: string;
}) {
  const meta = getAvatarMeta(variant);
  return (
    <div className="flex h-full w-full items-end justify-center pb-4">
      <Image
        src={meta.fallbackSvg}
        alt={`${displayName}'s ${meta.name} pixel portrait`}
        width={168}
        height={224}
        priority
        unoptimized
        className="pixel-crisp h-[84%] w-auto object-contain"
      />
    </div>
  );
}

const POSE_OPTIONS: { id: AdventurerAnimation; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "inspect", label: "Inspect" },
  { id: "victory", label: "Victory" },
];

/**
 * Interactive 3D voxel adventurer viewer for /profile with orbit rotation,
 * limited zoom, camera reset, animation states, adaptive quality, and a crisp
 * pixel-art fallback when WebGL is unavailable.
 */
export function CharacterViewer({
  variant,
  displayName,
  characterLevel,
  rankColor,
}: {
  variant: AvatarVariant;
  displayName: string;
  characterLevel: number;
  rankColor: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { checked, webglSupported, quality } = useThreeCapability();
  const reducedMotion = usePrefersReducedMotion();
  const inView = useInView(containerRef);
  const pageVisible = usePageVisible();

  const [animation, setAnimation] = useState<AdventurerAnimation>("idle");
  const [actionTrigger, setActionTrigger] = useState(0);
  const [resetCounter, setResetCounter] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  const canRender3D = checked && webglSupported && !contextLost;
  const active = inView && pageVisible;

  function selectPose(pose: AdventurerAnimation) {
    setAnimation(pose);
    if (pose === "victory") {
      setActionTrigger((c) => c + 1);
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative flex h-[310px] w-full flex-col overflow-hidden rounded-md border bg-[radial-gradient(circle_at_50%_38%,rgba(240,184,77,0.18),rgba(18,24,38,0.92)_62%,rgba(9,12,19,0.98)_100%)] sm:h-[340px]"
      style={{
        borderColor: `color-mix(in srgb, ${rankColor} 45%, var(--rpg-gold))`,
        boxShadow: `inset 0 0 32px color-mix(in srgb, ${rankColor} 12%, transparent)`,
      }}
    >
      {/* Level badge */}
      <span className="font-pixel pointer-events-none absolute top-2.5 left-2.5 z-20 rounded border border-[var(--rpg-gold)]/55 bg-[var(--rpg-bg-deep)]/90 px-2 py-0.5 text-[11px] leading-none text-[var(--rpg-gold)]">
        LV {characterLevel}
      </span>

      {/* Quality indicator (subtle) */}
      {canRender3D && (
        <span className="pointer-events-none absolute top-2.5 right-2.5 z-20 flex items-center gap-1 rounded border border-[var(--rpg-border-muted)] bg-[var(--rpg-bg-deep)]/75 px-1.5 py-0.5 text-[10px] font-medium text-[var(--rpg-dim)]">
          <Sparkles size={10} className="text-[var(--rpg-gold)]" aria-hidden="true" />
          3D
        </span>
      )}

      {/* 3D Canvas or Pixel-art fallback */}
      <div className="relative min-h-0 flex-1">
        {canRender3D ? (
          <ThreeErrorBoundary
            fallback={<CharacterFallback variant={variant} displayName={displayName} />}
          >
            <CharacterViewerScene
              variant={variant}
              animation={animation}
              actionTrigger={actionTrigger}
              resetCounter={resetCounter}
              quality={quality}
              reducedMotion={reducedMotion}
              active={active}
              onContextLost={() => setContextLost(true)}
              onContextRestored={() => setContextLost(false)}
            />
          </ThreeErrorBoundary>
        ) : (
          <CharacterFallback variant={variant} displayName={displayName} />
        )}
      </div>

      {/* Compact viewer controls */}
      {canRender3D && (
        <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rpg-border-muted)]/80 bg-[var(--rpg-bg-deep)]/85 px-2.5 py-2 backdrop-blur-sm">
          <div className="flex items-center gap-1" role="group" aria-label="Character animation">
            {POSE_OPTIONS.map((pose) => {
              const selected = animation === pose.id;
              return (
                <button
                  key={pose.id}
                  type="button"
                  onClick={() => selectPose(pose.id)}
                  aria-pressed={selected}
                  className={cn(
                    "min-h-[30px] rounded border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--rpg-gold)]",
                    selected
                      ? "border-[var(--rpg-gold)]/60 bg-[var(--rpg-gold)]/15 text-[var(--rpg-gold)]"
                      : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] text-[var(--rpg-muted)] hover:border-[var(--rpg-border)] hover:text-[var(--rpg-text)]"
                  )}
                >
                  {pose.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-[10px] text-[var(--rpg-dim)] sm:inline">
              Drag to rotate · Scroll to zoom
            </span>
            <button
              type="button"
              onClick={() => setResetCounter((c) => c + 1)}
              aria-label="Reset camera view"
              title="Reset camera view"
              className="inline-flex min-h-[30px] items-center gap-1 rounded border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-2 py-1 text-[11px] font-medium text-[var(--rpg-muted)] transition-colors hover:border-[var(--rpg-gold)]/45 hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--rpg-gold)]"
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Reset</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

