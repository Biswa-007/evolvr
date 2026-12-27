"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useEvolvrStore } from "@/lib/store";

export type AvatarId = "wanderer" | "wayfarer" | "knight" | "angel";

export interface AvatarMeta {
  id: AvatarId;
  name: string;
  tagline: string;
  accent: string;
  fallbackSvg: string;
}

export const AVATAR_CATALOG: readonly AvatarMeta[] = [
  {
    id: "wanderer",
    name: "Wanderer",
    tagline: "The beginning",
    accent: "#df8a52",
    fallbackSvg: "/characters/adventurer-male.svg",
  },
  {
    id: "wayfarer",
    name: "Wayfarer",
    tagline: "The journey",
    accent: "#59bfa0",
    fallbackSvg: "/characters/adventurer-female.svg",
  },
  {
    id: "knight",
    name: "Knight",
    tagline: "Strength & discipline",
    accent: "#b9c4d0",
    fallbackSvg: "/characters/adventurer-male.svg",
  },
  {
    id: "angel",
    name: "Angel",
    tagline: "Grace & transcendence",
    accent: "#f0c869",
    fallbackSvg: "/characters/adventurer-female.svg",
  },
] as const;

export function normalizeAvatarId(raw: string | null | undefined): AvatarId {
  if (!raw) return "wanderer";
  const value = raw.trim().toLowerCase();
  if (value === "wanderer" || value === "male") return "wanderer";
  if (value === "wayfarer" || value === "female") return "wayfarer";
  if (value === "knight") return "knight";
  if (value === "angel") return "angel";
  return "wanderer";
}

export function getAvatarMeta(id: AvatarId): AvatarMeta {
  return AVATAR_CATALOG.find((a) => a.id === id) ?? AVATAR_CATALOG[0];
}

interface AvatarContextValue {
  avatar: AvatarId;
  setAvatar: (avatar: AvatarId) => void;
}

const AvatarContext = createContext<AvatarContextValue | null>(null);

const listeners = new Set<() => void>();
const sessionFallback = new Map<string, AvatarId>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("evolvr-avatar:")) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function readAvatar(userId: string | null): AvatarId {
  const fallbackKey = userId ?? "__guest__";
  if (!userId) {
    return sessionFallback.get(fallbackKey) ?? "wanderer";
  }
  try {
    const saved = window.localStorage.getItem(`evolvr-avatar:${userId}`);
    if (saved) {
      return normalizeAvatarId(saved);
    }
  } catch {
    // Storage unavailable (e.g. restricted browsing); fall back to session map.
  }
  return sessionFallback.get(fallbackKey) ?? "wanderer";
}

function getServerAvatar(): AvatarId {
  return "wanderer";
}

export function AvatarProvider({ children }: { children: React.ReactNode }) {
  const userId = useEvolvrStore((state) => state.userId);
  const getSnapshot = useCallback(() => readAvatar(userId), [userId]);
  const avatar = useSyncExternalStore(subscribe, getSnapshot, getServerAvatar);

  const setAvatar = useCallback(
    (next: AvatarId) => {
      const normalized = normalizeAvatarId(next);
      const fallbackKey = userId ?? "__guest__";
      sessionFallback.set(fallbackKey, normalized);
      if (userId) {
        try {
          window.localStorage.setItem(`evolvr-avatar:${userId}`, normalized);
        } catch {
          // Avatar remains selected in session memory when storage writes fail.
        }
      }
      listeners.forEach((listener) => listener());
    },
    [userId],
  );

  const value = useMemo(() => ({ avatar, setAvatar }), [avatar, setAvatar]);

  return <AvatarContext.Provider value={value}>{children}</AvatarContext.Provider>;
}

export function useCharacterAvatar() {
  const value = useContext(AvatarContext);
  if (!value) {
    throw new Error("useCharacterAvatar must be used inside AvatarProvider");
  }
  return value;
}
