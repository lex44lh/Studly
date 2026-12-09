"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { supportHref } from "@/lib/api/support";
import { useChatPins } from "./chat-pins";
import styles from "./commerce.module.css";

export function ChatActions({ id, viewer, profileHref, disputeHref }: {
  id: string;
  viewer: number;
  profileHref: string | null;
  disputeHref?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = `chat-actions-${id}`;
  const { pinned, toggle } = useChatPins(viewer);
  const [pinFailed, setPinFailed] = useState(false);
  const close = () => dialog.current?.close();

  return <>
    <button className={styles.chatMore} type="button" aria-label="Действия с чатом" aria-haspopup="dialog"
      aria-controls={`${title}-dialog`} onClick={() => { setPinFailed(false); dialog.current?.showModal(); }}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
      </svg>
    </button>
    <dialog ref={dialog} id={`${title}-dialog`} className={styles.chatActionsDialog} aria-labelledby={title}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.chatActionsBody}>
        <div className={styles.chatActionsHeading}><h2 id={title}>Действия с чатом</h2>
          <button type="button" className={styles.chatMore} aria-label="Закрыть" onClick={close}>×</button>
        </div>
        <Link href={supportHref("chat_report", undefined, id)} onClick={close}>Пожаловаться</Link>
        {profileHref ? <Link href={profileHref} onClick={close}>Открыть профиль</Link>
          : <button type="button" disabled>Открыть профиль</button>}
        <button type="button" onClick={() => { if (toggle(id)) close(); else setPinFailed(true); }}>
          {pinned.includes(id) ? "Открепить чат" : "Закрепить чат"}
        </button>
        {pinFailed && <p role="alert">Браузер не сохранил закрепление.</p>}
        {disputeHref && <Link href={disputeHref} onClick={close}>Открыть спор</Link>}
        <div className={styles.chatUnavailable} aria-describedby={`${title}-unavailable`}>
          <button type="button" disabled>Заблокировать</button>
          <button type="button" disabled>Удалить чат</button>
          <p id={`${title}-unavailable`}>Блокировка и удаление пока недоступны.</p>
        </div>
      </div>
    </dialog>
  </>;
}
