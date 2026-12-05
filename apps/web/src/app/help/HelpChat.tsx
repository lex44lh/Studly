"use client";

import { useState } from "react";
import Link from "next/link";
import { supportTopics } from "./topics";
import styles from "../information.module.css";

export function HelpChat({ email }: { email?: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [operator, setOperator] = useState(false);
  return <section className={`page-panel ${styles.document}`} aria-label="Помощник STUDLY">
    <p className={styles.helpBubble}>Что не работает? Выберите проблему, чтобы найти решение.</p>
    <div className={styles.helpTopics}>
      {supportTopics.map(({ question }, index) => <button key={question} type="button" className="page-button-secondary" aria-pressed={selected === index} onClick={() => { setSelected(index); setOperator(false); }}>{question}</button>)}
    </div>
    {selected !== null && <p className={styles.helpBubble} role="status">{supportTopics[selected].answer}</p>}
    <div className="page-actions">
      <Link className="page-button-secondary" href="/guide#faq">Как пользоваться STUDLY</Link>
      <button className="page-button" type="button" aria-expanded={operator} aria-controls="help-operator" onClick={() => setOperator(value => !value)}>Связаться с поддержкой</button>
    </div>
    <div id="help-operator" hidden={!operator}>
      {email ? <p className={styles.helpBubble}>Опишите, что произошло, и укажите номер заказа, если он есть. <a href={`mailto:${email}`}>Написать оператору</a></p>
        : <p className={styles.helpBubble}>Чат с оператором пока недоступен. <Link href="/rules#operator">Посмотреть контакты STUDLY</Link></p>}
    </div>
  </section>;
}
