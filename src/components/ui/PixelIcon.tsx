import Image from "next/image";
import type { StatType } from "@/lib/types";

export type PixelIconName =
  | "strength"
  | "endurance"
  | "dexterity"
  | "intellect"
  | "discipline"
  | "quest-scroll"
  | "football"
  | "cycling"
  | "focus"
  | "xp-star"
  | "treasure-chest"
  | "trophy"
  | "heart"
  | "shield";

export const STAT_PIXEL_ICON: Record<StatType, PixelIconName> = {
  strength: "strength",
  endurance: "endurance",
  discipline: "discipline",
  physique: "shield",
  recovery: "heart",
};

/**
 * Renders a crisp pixel-art SVG icon from /public/icons.
 */
export function PixelIcon({
  name,
  size = 20,
  className = "",
}: {
  name: PixelIconName;
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src={`/icons/${name}.svg`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      unoptimized
      className={`pixel-crisp shrink-0 ${className}`}
    />
  );
}
