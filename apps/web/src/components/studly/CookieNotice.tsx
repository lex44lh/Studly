"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";

const noticeKey = "studly-cookie-notice-v1";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function acknowledged() {
  try { return window.localStorage.getItem(noticeKey) === "seen"; }
  catch { return false; }
}

export function CookieNotice() {
  const [dismissed, setDismissed] = useState(false);
  const previous = useSyncExternalStore(subscribe, acknowledged, () => true);
  if (dismissed || previous) return null;
  return <aside className="cookie-notice" aria-label="Использование cookies">
    <p>Cookies помогают сохранять вход и защищать действия в аккаунте. <Link href="/rules/cookies">Подробнее о cookies</Link></p>
    <button className="page-button-secondary" type="button" onClick={() => {
      setDismissed(true);
      try { window.localStorage.setItem(noticeKey, "seen"); } catch { /* Current tab still dismisses the notice. */ }
    }}>Понятно</button>
  </aside>;
}
