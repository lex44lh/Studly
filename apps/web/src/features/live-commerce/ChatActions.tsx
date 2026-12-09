"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { commerceClient, type Conversation } from "@/lib/api/commerce";
import { apiErrorMessage } from "@/lib/api/client";
import { useRef, useState } from "react";
import { useChatPins } from "./chat-pins";
import styles from "./commerce.module.css";

export function ChatActions({ id, viewer, profileHref, disputeHref, conversation, onChanged }: {
  id: string;
  viewer: number;
  profileHref: string | null;
  disputeHref?: string;
  conversation?: Conversation;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const title = `chat-actions-${id}`;
  const { pinned, toggle } = useChatPins(viewer);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const synced = Boolean(conversation?.canonical_id);
  const isPinned = synced ? conversation?.pinned : pinned.includes(id);

  async function change(patch: { pinned?: boolean; blocks_peer?: boolean; hide?: boolean }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await commerceClient.conversationPreferences(id, patch);
      if (patch.hide) router.push("/chats");
      else onChanged?.();
      close();
    } catch (error) {
      setError(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const close = () => dialog.current?.close();

  return <>
    <button className={styles.chatMore} type="button" aria-label="Действия с чатом" aria-haspopup="dialog"
      aria-controls={`${title}-dialog`} onClick={() => { setError(""); dialog.current?.showModal(); heading.current?.focus(); }}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
      </svg>
    </button>
    <dialog ref={dialog} id={`${title}-dialog`} className={styles.chatActionsDialog} aria-labelledby={title}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.chatActionsBody}>
        <div className={styles.chatActionsHeading}><h2 id={title} ref={heading} tabIndex={-1}>Действия с чатом</h2>
          <button type="button" className={styles.chatMore} aria-label="Закрыть" onClick={close}>×</button>
        </div>
        <Link href={synced ? `/help?chat=${id}#help-operator` : "/help#help-operator"} onClick={close}>Пожаловаться</Link>
        {profileHref ? <Link href={profileHref} onClick={close}>Открыть профиль</Link>
          : <button type="button" disabled>Открыть профиль</button>}
        <button type="button" disabled={busy} onClick={() => {
          if (synced) void change({ pinned: !isPinned });
          else if (toggle(id)) close();
          else setError("Браузер не сохранил закрепление.");
        }}>{isPinned ? "Открепить чат" : "Закрепить чат"}</button>
        {disputeHref && <Link href={disputeHref} onClick={close}>Открыть спор</Link>}
        {synced && <>
          <button type="button" disabled={busy} onClick={() => {
            if (conversation?.blocks_peer || window.confirm("Новые сообщения между вами будут заблокированы. История останется доступной.")) {
              void change({ blocks_peer: !conversation?.blocks_peer });
            }
          }}>{conversation?.blocks_peer ? "Разблокировать" : "Заблокировать"}</button>
          <button type="button" disabled={busy} onClick={() => {
            if (window.confirm("Переписка скроется у вас до нового сообщения. Собеседник сохранит свою историю.")) {
              void change({ hide: true });
            }
          }}>Удалить у себя</button>
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  </>;
}
