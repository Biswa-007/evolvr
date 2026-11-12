"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useEvolvrStore } from "@/lib/store";

export type AvatarId = "male" | "female";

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
    return sessionFallback.get(fallbackKey) ?? "male";
  }
  try {
    const saved = window.localStorage.getItem(`evolvr-avatar:${userId}`);
    if (saved === "female" || saved === "male") {
      return saved;
    }
  } catch {
    // Storage unavailable (e.g. restricted browsing); fall back to session map.
  }
  return sessionFallback.get(fallbackKey) ?? "male";
}

function getServerAvatar(): AvatarId {
  return "male";
}

export function AvatarProvider({ children }: { children: React.ReactNode }) {
  const userId = useEvolvrStore((state) => state.userId);
  const getSnapshot = useCallback(() => readAvatar(userId), [userId]);
  const avatar = useSyncExternalStore(subscribe, getSnapshot, getServerAvatar);

  const setAvatar = useCallback(
    (next: AvatarId) => {
      const fallbackKey = userId ?? "__guest__";
      sessionFallback.set(fallbackKey, next);
      if (userId) {
        try {
          window.localStorage.setItem(`evolvr-avatar:${userId}`, next);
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
