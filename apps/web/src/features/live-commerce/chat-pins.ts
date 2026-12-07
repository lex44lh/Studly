"use client";

import { useMemo, useSyncExternalStore } from "react";

const prefix = "studly:chat-pins:";
const changeEvent = "studly:chat-pins-changed";
const conversationId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(prefix)) notify();
  };
  window.addEventListener(changeEvent, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot(key: string) {
  try { return window.localStorage.getItem(key) ?? ""; }
  catch { return ""; }
}

function parse(raw: string): string[] {
  return [...new Set(raw.split(",").filter(value => conversationId.test(value)))];
}

export function useChatPins(viewer: number) {
  const key = prefix + viewer;
  const raw = useSyncExternalStore(subscribe, () => snapshot(key), () => "");
  const pinned = useMemo(() => parse(raw), [raw]);

  function toggle(id: string) {
    if (!conversationId.test(id)) return false;
    const current = parse(snapshot(key));
    const next = current.includes(id) ? current.filter(value => value !== id) : [id, ...current];
    try {
      if (next.length) window.localStorage.setItem(key, next.join(","));
      else window.localStorage.removeItem(key);
      window.dispatchEvent(new Event(changeEvent));
      return true;
    } catch { return false; }
  }

  return { pinned, toggle };
}
