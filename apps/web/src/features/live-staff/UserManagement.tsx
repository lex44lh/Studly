"use client";

import { useState } from "react";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { useWrite } from "@/features/live-commerce/useWrite";
import { apiErrorMessage } from "@/lib/api/client";
import { staffClient, type StaffChatReview, type StaffUserChat, type StaffUserManagement } from "@/lib/api/staff";
import styles from "@/features/demo-workspace/admin.module.css";

const messageDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Moscow" });

export function UserManagement({ id, changed }: { id: number; changed: () => void }) {
  const resource = useLiveResource(`staff-user-management:${id}`, signal => staffClient.userManagement(id, signal));
  const [openChats, setOpenChats] = useState(false);
  return <div className={styles.liveReceiptForm}>
    <h3>Управление пользователем</h3>
    <LiveState error={resource.error} loading={resource.loading} retry={resource.reload} />
    {resource.data && <>
      <UserStatus id={id} initial={resource.data} changed={() => { resource.reload(); changed(); }} />
      {resource.data.telegram_username && <p><a href={`https://t.me/${resource.data.telegram_username}`} target="_blank" rel="noreferrer">
        Открыть Telegram @{resource.data.telegram_username}
      </a></p>}
      <p><button type="button" className={styles.outlineButton} aria-expanded={openChats}
        onClick={() => setOpenChats(open => !open)}>{openChats ? "Закрыть переписки" : "Переписки пользователя"}</button></p>
      {openChats && <UserChats id={id} />}
    </>}
  </div>;
}

function UserStatus({ id, initial, changed }: { id: number; initial: StaffUserManagement; changed: () => void }) {
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<boolean | null>(null);
  const write = useWrite(`staff-user-status:${id}`);
  const active = status ?? initial.is_active;
  return <>
    <p>Статус доступа · {active ? "Активен" : "Заблокирован"}</p>
    {initial.can_change_status && <form className={styles.filters} onSubmit={async event => {
      event.preventDefault();
      const result = await write.run(JSON.stringify([active, reason.trim()]), (_, signal) =>
        staffClient.setUserStatus(id, !active, reason.trim(), signal));
      if (result?.ok) { setStatus(result.value.is_active); setReason(""); changed(); }
    }}>
      <label>Причина изменения статуса<input value={reason} required maxLength={500}
        disabled={write.busy || write.unknown} onChange={event => setReason(event.target.value)} /></label>
      <button type="submit" className={styles.outlineButton} disabled={!reason.trim() || write.busy}>
        {write.unknown ? "Повторить то же действие" : active ? "Заблокировать доступ" : "Восстановить доступ"}
      </button>
      {!!write.error && <p role="alert">{apiErrorMessage(write.error)}</p>}
    </form>}
  </>;
}

function UserChats({ id }: { id: number }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<StaffUserChat>();
  const chats = useLiveResource(`staff-user-chats:${id}:${page}`, signal => staffClient.userChats(id, page, signal));
  return <section aria-label="Переписки пользователя">
    <LiveState error={chats.error} loading={chats.loading} retry={chats.reload} />
    {chats.data && <>
      <div className={styles.quickActions}>{chats.data.results.map(chat =>
        <button type="button" key={chat.id} onClick={() => setSelected(chat)}>
          {chat.peer_name} · {chat.title}
        </button>)}</div>
      {!chats.data.results.length && <p>Переписок пока нет.</p>}
      {chats.data.count > chats.data.results.length && <div className={styles.paging}>
        <button type="button" disabled={!chats.data.previous} onClick={() => { setSelected(undefined); setPage(page - 1); }}>Назад</button>
        <button type="button" disabled={!chats.data.next} onClick={() => { setSelected(undefined); setPage(page + 1); }}>Далее</button>
      </div>}
    </>}
    {selected && <ChatReview key={selected.id} id={id} chat={selected} />}
  </section>;
}

function ChatReview({ id, chat }: { id: number; chat: StaffUserChat }) {
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<StaffChatReview>();
  const write = useWrite(`staff-chat-review:${id}:${chat.id}`);
  async function load(before: number | null) {
    const trimmed = reason.trim();
    if (!trimmed || write.busy) return;
    const response = await write.run(JSON.stringify([trimmed, before]), (_, signal) =>
      staffClient.reviewChat(id, chat.id, trimmed, before, signal));
    if (response?.ok) {
      setResult(previous => ({ ...response.value, results: [...(before !== null ? previous?.results ?? [] : []), ...response.value.results] }));
    }
  }
  return <section className={styles.staffChatReview}>
    <h4>Переписка с {chat.peer_name}</h4>
    <form className={styles.filters} onSubmit={event => { event.preventDefault(); void load(null); }}>
      <label>Причина просмотра<input required maxLength={500} value={reason} disabled={write.busy || write.unknown}
        onChange={event => { setReason(event.target.value); setResult(undefined); }} /></label>
      {!result && <button type="submit" className={styles.outlineButton} disabled={!reason.trim() || write.busy}>Открыть переписку</button>}
    </form>
    {!!write.error && <p role="alert">{apiErrorMessage(write.error)}</p>}
    {result && <>
      {result.results.length ? <ol className={styles.staffChatMessages}>{result.results.map(message => <li key={message.id}>
        <strong>{message.sender_name}</strong> <time dateTime={message.created_at}>{messageDate.format(new Date(message.created_at))}</time>
        {message.text && <p>{message.text}</p>}
        {message.has_attachment && <small>В сообщении есть вложение</small>}
      </li>)}</ol> : <p>В этой переписке нет доступных сообщений.</p>}
      {result.next_before !== null && <button type="button" className={styles.outlineButton} disabled={write.busy}
        onClick={() => { void load(result.next_before); }}>Показать более ранние сообщения</button>}
    </>}
  </section>;
}
