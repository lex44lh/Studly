"use client";

import { useSyncExternalStore } from "react";

const storageKey = "studly:saved-examples:v1";
const listeners = new Set<() => void>();
let fallback = "";

function subscribe(listener: () => void) {
  listeners.add(listener);
  function storageChanged(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) listener();
  }
  window.addEventListener("storage", storageChanged);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", storageChanged);
  };
}

function getSnapshot() {
  try {
    return window.localStorage.getItem(storageKey) ?? "";
  } catch {
    return fallback;
  }
}

function toggle(id: string) {
  const saved = new Set(getSnapshot().split(",").filter(Boolean));
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  fallback = Array.from(saved).join(",");
  try { window.localStorage.setItem(storageKey, fallback); } catch { /* Remains available in this tab. */ }
  listeners.forEach(listener => listener());
}

export function useExampleFavorites() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => null);
  return { ids: snapshot ? snapshot.split(",") : [], isHydrated: snapshot !== null, toggle };
}
