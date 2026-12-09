"use client";

import { useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { useWrite } from "@/features/live-commerce/useWrite";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { ApiError } from "@/lib/api/client";
import { supportClient, type SupportIntent, type Ticket } from "@/lib/api/support";
import styles from "./support.module.css";

const categories = {
  general: "Обращение",
  chat_report: "Жалоба на переписку",
  refund_request: "Запрос возврата",
  order_dispute: "Спор по результату",
};
const hints = {
  general: "Опишите, с чем нужна помощь.",
  chat_report: "Опишите, что произошло. Переписка сама не прикладывается.",
  refund_request: "Укажите, когда исполнитель перестал отвечать и был ли нарушен срок. Поддержка проверит заказ.",
  order_dispute: "Укажите, что в полученном результате расходится с условиями заказа.",
};
const defaultIntent: SupportIntent = { category: "general", order_id: null };
const time = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" });

export function SupportDesk({ role, intent = defaultIntent, fallback }: {
  role: "user" | "operator"; intent?: SupportIntent; fallback?: ReactNode;
}) {
  const { state } = useAuth();
  const viewer = state.user!.id;
  return <Desk key={`${role}:${viewer}:${intent.category}:${intent.order_id ?? ""}:${intent.conversation_id ?? ""}`}
    role={role} viewer={viewer} intent={intent} fallback={fallback} />;
}

function Desk({ role, viewer, intent, fallback }: {
  role: "user" | "operator"; viewer: number; intent: SupportIntent; fallback?: ReactNode;
}) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [subject, setSubject] = useState(intent.category === "general" ? "" :
    `${categories[intent.category]}${intent.order_id ? ` по заказу №${intent.order_id}` : ""}`);
  const [text, setText] = useState("");
  const list = useLiveResource(`support:${role}:${cursor ?? ""}`, signal => supportClient.list(role, viewer, cursor, signal), 12000);
  const write = useWrite(`support:new:${viewer}:${intent.category}:${intent.order_id ?? ""}:${intent.conversation_id ?? ""}`);
  const page = list.data;
  if (!page) {
    const unavailable = list.error instanceof ApiError && [401, 403, 404, 405, 501].includes(list.error.status);
    return unavailable ? fallback ?? <p>Очередь обращений пока недоступна.</p> :
      <LiveState error={list.error} loading={list.loading} retry={list.reload} />;
  }
  const enabled = role === "user" && page.available_categories.includes(intent.category);
  const existing = (intent.order_id !== null || intent.conversation_id) && page.results.find(ticket =>
    ticket.order_id === intent.order_id && (ticket.conversation_id ?? null) === (intent.conversation_id ?? null) &&
    ticket.category === intent.category && ticket.status !== "closed");

  async function send() {
    if (!page || !enabled || existing || !subject.trim() || !text.trim()) return;
    const result = await write.run(JSON.stringify([subject, text]), (key, signal) =>
      supportClient.create(viewer, intent, subject.trim(), text.trim(), key, signal, page.published));
    if (result?.ok) {
      setSelected(result.value);
      setText("");
      if (intent.category === "general") setSubject("");
      list.reload();
    } else if (result?.error instanceof ApiError && result.error.status === 409) list.reload();
  }
  return <div className={styles.desk}>
    {selected ? <Thread key={selected.id} id={selected.id} viewer={viewer} role={role} close={() => setSelected(null)} /> :
      <>
        {enabled && !existing && <form className={styles.form} onSubmit={event => { event.preventDefault(); void send(); }}>
          <h2>Новое обращение</h2>
          {intent.category !== "general" && <p>{hints[intent.category]}</p>}
          <label>Тема<input value={subject} onChange={event => setSubject(event.target.value)} maxLength={200}
            disabled={write.busy || write.unknown} required /></label>
          <label>Описание проблемы<textarea value={text} onChange={event => setText(event.target.value)} rows={4} maxLength={4000}
            disabled={write.busy || write.unknown} required /></label>
          <button type="submit" className="page-button" disabled={write.busy || !subject.trim() || !text.trim()}>
            {write.unknown ? "Повторить отправку" : intent.category === "order_dispute" ? "Открыть спор" : "Отправить обращение"}
          </button>
          <SendError error={write.error} unknown={write.unknown} />
        </form>}
        {role === "user" && !enabled && fallback}
        {existing && <button className="page-button" type="button" onClick={() => setSelected(existing)}>
          Открыть обращение №{existing.id}
        </button>}
        <section className={styles.inbox} aria-label="Обращения">
          <h2>{role === "operator" ? "Очередь обращений" : "Мои обращения"}</h2>
          {page.results.length ? <ul>{page.results.map(ticket => <li key={ticket.id}>
            <button type="button" className={styles.ticket} onClick={() => setSelected(ticket)}>
              <strong>№{ticket.id} · {ticket.subject || categories[ticket.category]}</strong>
              <span>{ticket.status === "answered" ? "Оператор ответил" : ticket.status === "open" ? "Открыто" : "Закрыто"}{ticket.order_id !== null && ` · Заказ №${ticket.order_id}`}</span>
            </button>
          </li>)}</ul> : <p>Обращений пока нет.</p>}
          {(page.next || page.previous) && <nav className="page-actions" aria-label="Страницы обращений">
            {page.previous && <button type="button" className="page-button-secondary" onClick={() => setCursor(page.previous)}>Назад</button>}
            {page.next && <button type="button" className="page-button-secondary" onClick={() => setCursor(page.next)}>Далее</button>}
          </nav>}
        </section>
      </>}
  </div>;
}

function Thread({ id, viewer, role, close }: {
  id: number; viewer: number; role: "user" | "operator"; close: () => void;
}) {
  const thread = useLiveResource(`support-thread:${role}:${id}`, signal => supportClient.detail(role, viewer, id, signal), 8000);
  const ticket = thread.data;
  const [text, setText] = useState("");
  const write = useWrite(`support:reply:${role}:${id}`);
  async function reply() {
    if (!ticket?.can_reply || ticket.status !== "open" || !text.trim()) return;
    const result = await write.run(text, (key, signal) => supportClient.reply(role, viewer, id, text.trim(), key, signal));
    if (result?.ok) { setText(""); thread.reload(); }
  }
  return <section className={styles.thread} aria-label={`Обращение №${id}`}>
    <button type="button" className="page-button-secondary" onClick={close}>К обращениям</button>
    {!ticket ? <LiveState error={thread.error} loading={thread.loading} retry={thread.reload} /> : <>
      <h2>{ticket.subject || categories[ticket.category]} · №{id}</h2>
      <p>{ticket.status === "answered" ? "Оператор ответил" : ticket.status === "open" ? "Открыто" : "Закрыто"}{ticket.order_id !== null && ` · Заказ №${ticket.order_id}`}</p>
      <ol className={styles.messages} aria-live="polite">{ticket.messages.map(message => <li key={message.id}>
        <strong>{message.sender === "operator" ? "Поддержка STUDLY" : "Пользователь"}</strong>
        <p>{message.text}</p>{message.created_at && <time dateTime={message.created_at}>{time.format(new Date(message.created_at))}</time>}
      </li>)}</ol>
      {ticket.status !== "closed" && ticket.can_reply && <form className={styles.form} onSubmit={event => { event.preventDefault(); void reply(); }}>
        <label>{role === "operator" ? "Ответ пользователю" : "Сообщение"}<textarea value={text} onChange={event => setText(event.target.value)}
          disabled={write.busy || write.unknown} maxLength={4000} rows={3} required /></label>
        <button type="submit" className="page-button" disabled={write.busy || !text.trim()}>
          {write.unknown ? "Повторить отправку" : role === "operator" ? "Отправить ответ" : "Отправить"}
        </button>
      </form>}
      <SendError error={write.error} unknown={write.unknown} />
    </>}
  </section>;
}

function SendError({ error, unknown }: { error: unknown; unknown: boolean }) {
  return unknown ? <p role="alert">Ответ сервера не получен. Проверьте переписку или повторите ту же отправку.</p> :
    <LiveState error={error} />;
}
