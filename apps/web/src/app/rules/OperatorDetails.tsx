"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "@/components/studly/Icon";
import styles from "../information.module.css";

export function OperatorDetails({ children }: { children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const syncHash = () => {
      if (location.hash === "#operator" && details.current) details.current.open = true;
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);
  return <details ref={details} id="operator" className={styles.operator}>
    <summary className={styles.linkCard}>
      <span className={styles.cardIcon}><Icon name="book" /></span>
      <strong>Контакты оператора STUDLY</strong><Icon name="arrow" />
    </summary>
    {children}
  </details>;
}
