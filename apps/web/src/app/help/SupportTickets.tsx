"use client";

import { useState } from "react";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { useWrite } from "@/features/live-commerce/useWrite";
import { apiErrorMessage, apiMutation, apiRequest, pagePath } from "@/lib/api/client";
import styles from "../information.module.css";

type Page<T> = { next: string | null; results: T[] };
type Ticket = { id: number; subject: string; status: "open" | "answered" | "closed" };
type Message = { id: number; text: string; is_staff_reply: boolean };
type Thread = { ticket: Ticket; messages: Page<Message>; refunds?: {
  id: number; amount: string; status: "approved" | "confirmed" | "cancelled"; confirmed_at: string | null;
}[] };
const refundStatus = { approved: "Возврат одобрен", confirmed: "Возврат подтверждён", cancelled: "Одобрение отменено" };

const userResource = "support/tickets/";
type StaffSupport = { reply: boolean; close: boolean };
const statusLabel = { open: "Открыто", answered: "Оператор ответил", closed: "Закрыто" };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function positiveId(value: string | null) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function SupportTickets() {
  return <LiveAccess><SupportInbox /></LiveAccess>;
}

export function StaffSupportQueue({ access }: { access: StaffSupport }) {
  return <SupportInbox staff={access} />;
}

function SupportInbox({ staff }: { staff?: StaffSupport }) {
  const resource = staff ? "staff/support-tickets/" : userResource;
  const [context] = useState(() => {
    const query = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
    const rawChat = query.get("chat");
    return {
      requested: staff ? null : positiveId(query.get("ticket")),
      order: positiveId(query.get("refund")) ?? (query.get("topic") === "refund_request" ? positiveId(query.get("order")) : null),
      chat: rawChat && uuid.test(rawChat) ? rawChat : null,
    };
  });
  const [ticketId, setTicketId] = useState(context.requested);
  const [page, setPage] = useState(resource);
  const list = useLiveResource(page, signal => apiRequest<Page<Ticket>>(page, { signal }), 15000);

  return <section aria-label="Обращения в поддержку">
    <h2>{staff ? "Очередь поддержки" : "Мои обращения"}</h2>
    <div className="page-actions">
      {list.data?.results.map(ticket => <button key={ticket.id} type="button" className="page-button-secondary"
        aria-pressed={ticketId === ticket.id} onClick={() => setTicketId(ticket.id)}>
        №{ticket.id} · {ticket.subject} · {statusLabel[ticket.status]}
      </button>)}
      {page !== resource && <button type="button" className="page-button-secondary" onClick={() => setPage(resource)}>К началу списка</button>}
      {list.data?.next && <button type="button" className="page-button-secondary" onClick={() => {
        if (list.data?.next) setPage(pagePath(list.data.next, resource));
      }}>Следующие обращения</button>}
      {ticketId && <button type="button" className="page-button-secondary" onClick={() => setTicketId(null)}>{staff ? "К очереди" : "Новое обращение"}</button>}
    </div>
    {!list.data && <LiveState loading={list.loading} error={list.error} retry={list.reload} />}
    {ticketId ? <TicketThread key={ticketId} id={ticketId} resource={resource} staff={staff} onUpdated={list.reload} /> :
      !staff && <TicketForm order={context.order} chat={context.chat} onCreated={id => { setTicketId(id); setPage(resource); list.reload(); }} />}
  </section>;
}

function TicketForm({ order, chat, onCreated }: { order: number | null; chat: string | null; onCreated: (id: number) => void }) {
  const [subject, setSubject] = useState(order ? `Запрос возврата по заказу №${order}` : chat ? "Жалоба на переписку" : "");
  const [text, setText] = useState("");
  const write = useWrite("support:new");
  const payload = {
    kind: order ? "refund" : chat ? "chat_report" : "general",
    subject: subject.trim(), text: text.trim(),
    ...(order ? { order_id: order } : chat ? { conversation_id: chat } : {}),
  };
  return <form className={styles.ticketForm} onSubmit={async event => {
    event.preventDefault();
    const result = await write.run(JSON.stringify(payload), (key, signal) =>
      apiMutation<{ ticket: Ticket }>(userResource, "POST", { ...payload, request_key: key }, signal));
    if (result?.ok) onCreated(result.value.ticket.id);
  }}>
    {order && <p>Опишите проблему с заказом. Поддержка проверит оплату, сроки и результат. Решение о возврате принимается отдельно.</p>}
    <div><label>Тема<input value={subject} onChange={event => setSubject(event.target.value)}
      maxLength={200} required disabled={write.busy || write.unknown} /></label></div>
    <div><label>Описание проблемы<textarea value={text} onChange={event => setText(event.target.value)}
      maxLength={4000} required disabled={write.busy || write.unknown} /></label></div>
    <button type="submit" className="page-button" disabled={write.busy || !payload.subject || !payload.text}>
      {write.unknown ? "Проверить и повторить" : "Отправить обращение"}
    </button>
    {write.error ? <p role="alert">{apiErrorMessage(write.error)}</p> : null}
  </form>;
}

function TicketThread({ id, resource, staff, onUpdated }: {
  id: number; resource: string; staff?: StaffSupport; onUpdated: () => void;
}) {
  const detail = `${resource}${id}/`;
  const [page, setPage] = useState(detail);
  const [reply, setReply] = useState("");
  const thread = useLiveResource(page, signal => apiRequest<Thread>(page, { signal }), 6000);
  const write = useWrite(`support:reply:${id}`);
  const closing = useWrite(`support:close:${id}`);
  if (!thread.data) return <LiveState loading={thread.loading} error={thread.error} retry={thread.reload} />;
  const { ticket, messages } = thread.data;
  return <section aria-label="Переписка с оператором">
    <h3>№{ticket.id} · {ticket.subject}</h3>
    <p role="status">{statusLabel[ticket.status]}</p>
    {!!thread.data.refunds?.length && <ul aria-label="Возвраты по обращению">
      {thread.data.refunds.map(refund => <li key={refund.id}>
        {refundStatus[refund.status]} · {refund.amount.replace(".", ",")} ₽
        {refund.confirmed_at && ` · ${new Date(refund.confirmed_at).toLocaleDateString("ru-RU")}`}
      </li>)}
    </ul>}
    {messages.results.map(message => <div className={styles.helpBubble} key={message.id}>
      <strong>{message.is_staff_reply ? "Поддержка STUDLY" : staff ? "Пользователь" : "Вы"}</strong>
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.text}</p>
    </div>)}
    <div className="page-actions">
      {page !== detail && <button type="button" className="page-button-secondary" onClick={() => setPage(detail)}>К началу переписки</button>}
      {messages.next && <button type="button" className="page-button-secondary" onClick={() => {
        if (messages.next) setPage(pagePath(messages.next, detail));
      }}>Следующие сообщения</button>}
    </div>
    {ticket.status !== "closed" && (!staff || staff.reply) && <form className={styles.ticketForm} onSubmit={async event => {
      event.preventDefault();
      const text = reply.trim();
      const result = await write.run(text, (key, signal) =>
        apiMutation(`${detail}messages/`, "POST", { text, request_key: key }, signal));
      if (result?.ok) { setReply(""); thread.reload(); onUpdated(); }
    }}>
      <div><label>Ответ <textarea required maxLength={4000} value={reply} disabled={write.busy || write.unknown}
        onChange={event => setReply(event.target.value)} /></label></div>
      <button type="submit" className="page-button" disabled={write.busy || !reply.trim()}>
        {write.unknown ? "Проверить и повторить" : "Отправить ответ"}
      </button>
      {write.error ? <p role="alert">{apiErrorMessage(write.error)}</p> : null}
    </form>}
    {ticket.status !== "closed" && staff?.close && <button type="button" className="page-button-secondary"
      disabled={closing.busy} onClick={async () => {
        if (!window.confirm("Закрыть обращение? История останется доступной.")) return;
        const result = await closing.run(String(id), (_key, signal) => apiMutation(`${detail}close/`, "POST", {}, signal));
        if (result?.ok) { thread.reload(); onUpdated(); }
      }}>Закрыть обращение</button>}
    {closing.error ? <p role="alert">{apiErrorMessage(closing.error)}</p> : null}
  </section>;
}
