import * as THREE from "three";
import type { AvatarId } from "@/components/progress/AvatarProvider";

export type AvatarVariant = AvatarId;

export interface AdventurerPalette {
  hair: string;
  hairLight: string;
  skin: string;
  skinLight: string;
  skinShadow: string;
  mouth: string;
  eyeWhite: string;
  eyePupil: string;
  accent: string;
  accentLight: string;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  metal: string;
  metalLight: string;
  gold: string;
  goldLight: string;
  leather: string;
  leatherDark: string;
  bootDark: string;
  pants: string;
  wingLight?: string;
  wingShade?: string;
}

/** Distinct cohesive palettes for EVOLVR's four RPG archetypes. */
export const ADVENTURER_PALETTES: Record<AvatarVariant, AdventurerPalette> = {
  wanderer: {
    hair: "#362724",
    hairLight: "#523c36",
    skin: "#dca27f",
    skinLight: "#efbd9a",
    skinShadow: "#bc8263",
    mouth: "#9e5e56",
    eyeWhite: "#f2ebdd",
    eyePupil: "#1e202c",
    accent: "#b95c38",
    accentLight: "#df8a52",
    primary: "#3f463c",
    primaryLight: "#586153",
    primaryDark: "#2a2f28",
    metal: "#6f7785",
    metalLight: "#98a1b0",
    gold: "#e5a93e",
    goldLight: "#ffd98a",
    leather: "#5c4030",
    leatherDark: "#3b281d",
    bootDark: "#241d1b",
    pants: "#332f33",
  },
  wayfarer: {
    hair: "#7b3f36",
    hairLight: "#ab5d4c",
    skin: "#dca27f",
    skinLight: "#efbd9a",
    skinShadow: "#bc8263",
    mouth: "#9e5e56",
    eyeWhite: "#f2ebdd",
    eyePupil: "#1e202c",
    accent: "#347359",
    accentLight: "#5ca47e",
    primary: "#1e3d42",
    primaryLight: "#336168",
    primaryDark: "#14292e",
    metal: "#7f8c9b",
    metalLight: "#b4c0cc",
    gold: "#e8b44c",
    goldLight: "#ffe09a",
    leather: "#4f372e",
    leatherDark: "#32231e",
    bootDark: "#1f1d24",
    pants: "#2b2a38",
  },
  knight: {
    hair: "#242834",
    hairLight: "#3e465c",
    skin: "#dca27f",
    skinLight: "#efbd9a",
    skinShadow: "#bc8263",
    mouth: "#9e5e56",
    eyeWhite: "#f2ebdd",
    eyePupil: "#24344c",
    accent: "#8e2d30",
    accentLight: "#b94a48",
    primary: "#4a5364",
    primaryLight: "#768298",
    primaryDark: "#2c3340",
    metal: "#667185",
    metalLight: "#a7b3c7",
    gold: "#e0b04f",
    goldLight: "#ffe19e",
    leather: "#3a2e2c",
    leatherDark: "#251d1c",
    bootDark: "#262b36",
    pants: "#2e3442",
  },
  angel: {
    hair: "#d7b980",
    hairLight: "#f4e1b6",
    skin: "#eac0a4",
    skinLight: "#f7d9c2",
    skinShadow: "#c99a7e",
    mouth: "#b3746a",
    eyeWhite: "#fffaf0",
    eyePupil: "#4f6d9e",
    accent: "#d9b25d",
    accentLight: "#fce8a6",
    primary: "#e8e2d5",
    primaryLight: "#faf6ed",
    primaryDark: "#c7bfb0",
    metal: "#d4c8b4",
    metalLight: "#f2ece0",
    gold: "#f0c869",
    goldLight: "#fff0be",
    leather: "#b99c6b",
    leatherDark: "#8c7249",
    bootDark: "#bfb49f",
    pants: "#d8d1c2",
    wingLight: "#fbf7ee",
    wingShade: "#cfc6b4",
  },
};

function makePixelTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** 12×12 crisp pixel face tailored to each archetype. */
export function createFaceTexture(variant: AvatarVariant): THREE.CanvasTexture {
  const p = ADVENTURER_PALETTES[variant];
  return makePixelTexture(12, 12, (ctx) => {
    px(ctx, 0, 0, 12, 12, p.skin);

    if (variant === "knight") {
      // Dark steel helm visor framing resolute eyes
      px(ctx, 0, 0, 12, 4, p.primaryDark);
      px(ctx, 0, 0, 12, 1, p.metalLight);
      px(ctx, 5, 1, 2, 3, p.gold);
      px(ctx, 0, 4, 1, 8, p.primaryDark);
      px(ctx, 11, 4, 1, 8, p.primaryDark);
      px(ctx, 0, 8, 2, 4, p.primary);
      px(ctx, 10, 8, 2, 4, p.primary);
      px(ctx, 1, 9, 10, 3, p.primaryDark);
      // Visor eye slit shadow
      px(ctx, 1, 4, 10, 3, "#141822");
      px(ctx, 3, 5, 2, 1, "#dce8ff");
      px(ctx, 7, 5, 2, 1, "#dce8ff");
      // Metallic breather vents
      px(ctx, 4, 10, 1, 1, "#0d1018");
      px(ctx, 6, 10, 1, 1, "#0d1018");
      px(ctx, 8, 10, 1, 1, "#0d1018");
      return;
    }

    // Hair fringe / hood framing
    px(ctx, 0, 0, 12, 2, p.hair);
    if (variant === "wanderer") {
      px(ctx, 0, 0, 12, 1, p.leatherDark);
      px(ctx, 1, 1, 3, 1, p.hairLight);
      px(ctx, 8, 1, 3, 1, p.hairLight);
      px(ctx, 0, 2, 1, 3, p.hair);
      px(ctx, 11, 2, 1, 3, p.hair);
      px(ctx, 4, 2, 4, 1, p.skinLight);
    } else if (variant === "wayfarer") {
      px(ctx, 2, 1, 3, 1, p.hairLight);
      px(ctx, 7, 1, 3, 1, p.hairLight);
      px(ctx, 0, 2, 2, 10, p.hair);
      px(ctx, 10, 2, 2, 10, p.hair);
      px(ctx, 1, 3, 1, 6, p.hairLight);
      px(ctx, 10, 3, 1, 6, p.hairLight);
      px(ctx, 3, 2, 6, 1, p.skinLight);
    } else {
      // Angel serene golden bangs & diadem accent
      px(ctx, 1, 1, 10, 1, p.hairLight);
      px(ctx, 5, 1, 2, 1, p.goldLight);
      px(ctx, 0, 2, 2, 9, p.hair);
      px(ctx, 10, 2, 2, 9, p.hair);
      px(ctx, 3, 2, 6, 1, p.skinLight);
    }

    // Eyebrows
    px(ctx, 2, 4, 3, 1, p.hair);
    px(ctx, 7, 4, 3, 1, p.hair);

    // Eyes
    px(ctx, 2, 5, 1, 2, p.eyeWhite);
    px(ctx, 3, 5, 2, 2, p.eyePupil);
    px(ctx, 7, 5, 1, 2, p.eyeWhite);
    px(ctx, 8, 5, 2, 2, p.eyePupil);
    px(ctx, 3, 5, 1, 1, p.eyeWhite);
    px(ctx, 8, 5, 1, 1, p.eyeWhite);

    // Nose & cheek shading
    px(ctx, 5, 6, 2, 1, p.skinLight);
    px(ctx, 2, 7, 2, 1, p.skinShadow);
    px(ctx, 8, 7, 2, 1, p.skinShadow);

    // Mouth
    px(ctx, 4, 9, 4, 1, p.mouth);

    // Jaw shadow
    px(ctx, 2, 11, 8, 1, p.skinShadow);
  });
}

/** 12×12 crisp pixel chest/tunic texture unique to each archetype. */
export function createTunicFrontTexture(variant: AvatarVariant): THREE.CanvasTexture {
  const p = ADVENTURER_PALETTES[variant];
  return makePixelTexture(12, 12, (ctx) => {
    px(ctx, 0, 0, 12, 12, p.primary);

    if (variant === "wanderer") {
      // Weathered tunic with crossed leather strap, warm amber clasp & satchel belt
      px(ctx, 0, 0, 12, 2, p.accent);
      px(ctx, 1, 0, 10, 1, p.accentLight);
      px(ctx, 5, 1, 2, 2, p.gold);
      px(ctx, 1, 2, 1, 6, p.primaryLight);
      px(ctx, 10, 2, 1, 6, p.primaryLight);
      // Cross-body strap
      for (let i = 0; i < 7; i++) {
        px(ctx, 2 + i, 2 + i, 2, 1, p.leather);
      }
      // Subtle tunic lacing
      px(ctx, 5, 4, 2, 4, p.primaryDark);
      px(ctx, 5, 5, 2, 1, p.leather);
      // Belt & buckle
      px(ctx, 0, 9, 12, 2, p.leather);
      px(ctx, 0, 10, 12, 1, p.leatherDark);
      px(ctx, 5, 9, 2, 2, p.gold);
      px(ctx, 5, 9, 1, 1, p.goldLight);
      return;
    }

    if (variant === "wayfarer") {
      // Layered teal travel coat with silver compass emblem & sculpted belt
      px(ctx, 0, 0, 12, 2, p.accent);
      px(ctx, 1, 0, 10, 1, p.accentLight);
      px(ctx, 5, 1, 2, 2, p.goldLight);
      px(ctx, 2, 2, 2, 7, p.primaryLight);
      px(ctx, 8, 2, 2, 7, p.primaryLight);
      px(ctx, 5, 2, 2, 7, p.primaryDark);
      // Gold vertical coat trim
      px(ctx, 4, 2, 1, 7, p.gold);
      px(ctx, 7, 2, 1, 7, p.gold);
      // Travel insignia on chest
      px(ctx, 8, 4, 2, 2, p.metalLight);
      // Sash belt
      px(ctx, 0, 8, 12, 2, p.leather);
      px(ctx, 4, 8, 4, 2, p.gold);
      px(ctx, 5, 8, 2, 1, p.goldLight);
      px(ctx, 0, 11, 12, 1, p.primaryDark);
      return;
    }

    if (variant === "knight") {
      // Layered plate cuirass with dark steel bevels & gold chevron trim
      px(ctx, 0, 0, 12, 12, p.metal);
      px(ctx, 1, 1, 10, 5, p.metalLight);
      px(ctx, 2, 2, 8, 3, p.metal);
      // Center ridge & gold crest
      px(ctx, 5, 0, 2, 9, p.gold);
      px(ctx, 3, 2, 6, 1, p.goldLight);
      px(ctx, 4, 3, 4, 1, p.gold);
      px(ctx, 5, 4, 2, 1, p.accentLight);
      // Segmented steel faulds / waist plates
      px(ctx, 0, 7, 12, 1, p.primaryDark);
      px(ctx, 0, 8, 12, 2, p.primary);
      px(ctx, 0, 9, 12, 1, p.leatherDark);
      px(ctx, 4, 8, 4, 2, p.gold);
      px(ctx, 0, 11, 12, 1, p.accent);
      return;
    }

    // Angel ivory & gold embroidered robe chest
    px(ctx, 0, 0, 12, 2, p.gold);
    px(ctx, 2, 0, 8, 1, p.goldLight);
    px(ctx, 1, 2, 2, 9, p.primaryLight);
    px(ctx, 9, 2, 2, 9, p.primaryLight);
    // Gold celestial stole down center
    px(ctx, 4, 2, 1, 10, p.gold);
    px(ctx, 7, 2, 1, 10, p.gold);
    px(ctx, 5, 3, 2, 2, p.goldLight);
    // Delicate waist sash
    px(ctx, 0, 8, 12, 2, p.accent);
    px(ctx, 4, 8, 4, 2, p.goldLight);
    px(ctx, 5, 9, 2, 1, p.gold);
  });
}

/** 16×16 mossy dark forest ground texture for voxel diorama island. */
export function createTurfTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 16, (ctx) => {
    px(ctx, 0, 0, 16, 16, "#22342c");
    const speckles: [number, number, string][] = [
      [1, 2, "#2c4237"], [4, 1, "#1b2922"], [9, 3, "#314a3e"], [13, 2, "#1c2b24"],
      [2, 6, "#2d4539"], [6, 5, "#263b30"], [11, 7, "#1a2821"], [14, 6, "#30483c"],
      [0, 10, "#1c2b24"], [5, 11, "#2f473b"], [8, 9, "#273c31"], [12, 12, "#2b4136"],
      [3, 14, "#192620"], [7, 13, "#314b3e"], [10, 15, "#1b2a23"], [15, 13, "#273b31"],
    ];
    for (const [x, y, col] of speckles) px(ctx, x, y, 2, 2, col);
  });
}

/** 16×16 weathered charcoal cobblestone texture for stone paths & ruins. */
export function createStoneTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 16, (ctx) => {
    px(ctx, 0, 0, 16, 16, "#2d3342");
    px(ctx, 1, 1, 6, 6, "#3d4558");
    px(ctx, 9, 1, 6, 6, "#373f51");
    px(ctx, 1, 9, 7, 6, "#353d4e");
    px(ctx, 10, 9, 5, 6, "#41495e");
    px(ctx, 2, 2, 3, 2, "#4c556c");
    px(ctx, 10, 2, 2, 2, "#475068");
    px(ctx, 2, 10, 3, 2, "#434c63");
    px(ctx, 11, 10, 2, 1, "#505a74");
    px(ctx, 0, 7, 2, 2, "#2c4438");
    px(ctx, 8, 14, 2, 2, "#283e33");
  });
}

/** 8×8 dark timber bark texture for camp logs & tree trunks. */
export function createWoodTexture(): THREE.CanvasTexture {
  return makePixelTexture(8, 8, (ctx) => {
    px(ctx, 0, 0, 8, 8, "#47332b");
    px(ctx, 1, 0, 1, 8, "#594137");
    px(ctx, 4, 0, 1, 8, "#33241e");
    px(ctx, 6, 0, 1, 8, "#523b31");
    px(ctx, 2, 2, 1, 3, "#2f211b");
    px(ctx, 5, 5, 1, 2, "#63493e");
  });
}
