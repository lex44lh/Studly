"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { demoMode } from "@/lib/data-mode";
import { SupportTickets } from "./SupportTickets";
import { supportTopics } from "./topics";
import styles from "../information.module.css";

function subscribeToHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function HelpChat({ email }: { email?: string }) {
  const [selectedTopic, setSelected] = useState<number | null>(null);
  const fromTopicLink = useSyncExternalStore(subscribeToHash, () => location.hash === "#payout-details", () => false);
  const selected = selectedTopic ?? (fromTopicLink ? supportTopics.findIndex(topic => "id" in topic && topic.id === "payout-details") : null);
  const [operator, setOperator] = useState<boolean | null>(null);
  const fromOperatorLink = useSyncExternalStore(subscribeToHash, () => location.hash === "#help-operator", () => false);
  const operatorOpen = operator ?? fromOperatorLink;
  return <section className={`page-panel ${styles.document}`} aria-label="Помощник STUDLY">
    <p className={styles.helpBubble}>Что не работает? Выберите проблему, чтобы найти решение.</p>
    <div className={styles.helpTopics} id="payout-details">
      {supportTopics.map(({ question }, index) => <button key={question} type="button" className="page-button-secondary" aria-pressed={selected === index} onClick={() => { setSelected(index); setOperator(false); }}>{question}</button>)}
    </div>
    {selected !== null && <p className={styles.helpBubble} role="status">{supportTopics[selected].answer}</p>}
    <div className="page-actions">
      <Link className="page-button-secondary" href="/guide#faq">Как пользоваться STUDLY</Link>
      <button className="page-button" type="button" aria-expanded={operatorOpen} aria-controls="help-operator" onClick={() => setOperator(!operatorOpen)}>Связаться с поддержкой</button>
    </div>
    <div id="help-operator" hidden={!operatorOpen}>
      {operatorOpen && !demoMode ? <SupportTickets /> : email ? <p className={styles.helpBubble}>Опишите, что произошло, и укажите номер заказа, если он есть. <a href={`mailto:${email}`}>Написать оператору</a></p>
        : <p className={styles.helpBubble}>Чат с оператором пока недоступен. <Link href="/rules/user-agreement">Сведения об операторе STUDLY</Link></p>}
    </div>
  </section>;
}
