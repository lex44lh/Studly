"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { demoMode } from "@/lib/data-mode";
import { LiveAccess } from "@/features/live/shared";
import { SupportDesk } from "@/features/live-support/SupportDesk";
import { supportHref, type SupportIntent } from "@/lib/api/support";
import { supportTopics } from "./topics";
import styles from "../information.module.css";

function subscribeToHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function HelpChat({ email, intent }: { email?: string; intent: SupportIntent }) {
  const { state } = useAuth();
  const [selected, setSelected] = useState<number | null>(null);
  const [operator, setOperator] = useState<boolean | null>(null);
  const fromOperatorLink = useSyncExternalStore(subscribeToHash, () => location.hash === "#help-operator", () => false);
  const operatorOpen = operator ?? (fromOperatorLink || intent.category !== "general");
  const fallback = email ? <p className={styles.helpBubble}>
    Опишите, что произошло, и укажите номер заказа, если он есть. <a href={`mailto:${email}`}>Написать оператору</a>
  </p> : <p className={styles.helpBubble}>Чат с оператором пока недоступен. <Link href="/rules#operator">Посмотреть контакты STUDLY</Link></p>;
  return <section className={`page-panel ${styles.document}`} aria-label="Помощник STUDLY">
    <p className={styles.helpBubble}>Что не работает? Выберите проблему, чтобы найти решение.</p>
    <div className={styles.helpTopics}>
      {supportTopics.map(({ question }, index) => <button key={question} type="button" className="page-button-secondary" aria-pressed={selected === index} onClick={() => { setSelected(index); setOperator(false); }}>{question}</button>)}
    </div>
    {selected !== null && <p className={styles.helpBubble} role="status">{supportTopics[selected].answer}</p>}
    <div className="page-actions">
      <Link className="page-button-secondary" href="/guide#faq">Как пользоваться STUDLY</Link>
      <button className="page-button" type="button" aria-expanded={operatorOpen} aria-controls="help-operator" onClick={() => setOperator(!operatorOpen)}>Связаться с поддержкой</button>
    </div>
    <div id="help-operator" hidden={!operatorOpen}>
      {operatorOpen && intent.category === "general" && intent.order_id !== null &&
        <p><Link className="page-button-secondary" href={supportHref("refund_request", intent.order_id)}>Срок прошёл, запросить возврат</Link></p>}
      {operatorOpen && (!demoMode && state.status === "authenticated" ?
        <LiveAccess><SupportDesk role="user" intent={intent} fallback={fallback} /></LiveAccess> : fallback)}
    </div>
  </section>;
}
