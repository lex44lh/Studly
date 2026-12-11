"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { captureIdentity, createIdentityController } from "@/lib/api/session";
import { notificationsClient, type NotificationItem as LiveNotification } from "@/lib/api/notifications";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { demoMode } from "@/lib/data-mode";

import { Icon } from "@/components/studly/Icon";
import "@/components/studly/activity.css";

type NotificationItem = {
  id: number;
  title: string;
  text: string;
  time: string;
  unread: boolean;
};

const notifications: NotificationItem[] = [
  {
    id: 1,
    title: "Заказ принят",
    text: "Исполнитель принял Ваш заказ и приступил к работе.",
    time: "Сегодня, 14:32",
    unread: true,
  },
  {
    id: 2,
    title: "Работа выполнена",
    text: "Исполнитель отправил результат по Вашему заказу.",
    time: "Вчера, 18:20",
    unread: false,
  },
  {
    id: 3,
    title: "Дополнительная услуга",
    text: "В заказ добавлена дополнительная услуга.",
    time: "Вчера, 16:05",
    unread: false,
  },
];

export default function NotificationsPage() {
  const visibleNotifications = notifications;
  return (
    <div className="activity-page activity-page--narrow">
      <header className="activity-header"><h1>Уведомления</h1></header>
      {demoMode ? (
        <div className="activity-list">
          {visibleNotifications.map((notification) => (
            <article key={notification.id} className={`activity-card activity-notification${notification.unread ? " is-unread" : ""}`}>
              <span className="activity-notification-icon"><Icon name={notification.id === 3 ? "book" : "bell"} /></span>
              <div className="activity-card-main">
                <div className="activity-row"><h2>{notification.title}{notification.unread && <><span className="activity-unread-dot" aria-hidden="true" /><span className="sr-only">, непрочитано</span></>}</h2><time className="activity-timestamp">{notification.time}</time></div>
                <p>{notification.text}</p>
              </div>
            </article>
          ))}
        </div>
      ) : <LiveAccess><LiveNotifications /></LiveAccess>}
    </div>
  );
}


const notificationTime = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });

function LiveNotifications() {
  const { state } = useAuth();
  const [page, setPage] = useState<string | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [markError, setMarkError] = useState<unknown>();
  const [markingAll, setMarkingAll] = useState(false);
  const [read, setRead] = useState<Set<number>>(() => new Set());
  const writing = useRef(new Set<number>());
  const bulkWrite = useRef(false);
  const lifetime = useRef<AbortController | null>(null);
  const actor = state.user!.id;
  useEffect(() => {
    const controller = createIdentityController(captureIdentity(actor));
    lifetime.current = controller;
    return () => { controller.abort(); lifetime.current = null; };
  }, [actor]);
  const { data, error, loading, reload } = useLiveResource(page ?? "notifications", signal => notificationsClient.list(page, signal), 30000);
  async function markRead(item: LiveNotification) {
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted || bulkWrite.current || read.has(item.id) || writing.current.has(item.id) || !item.unread) return;
    writing.current.add(item.id);
    setMarkError(undefined);
    try {
      await notificationsClient.read(item.id, controller.signal);
      if (!controller.signal.aborted) {
        setRead(previous => new Set(previous).add(item.id));
      }
    } catch (cause) {
      if (!controller.signal.aborted) setMarkError(cause);
    } finally { writing.current.delete(item.id); }
  }
  async function markAllRead() {
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted || bulkWrite.current || writing.current.size) return;
    bulkWrite.current = true;
    setMarkingAll(true);
    setMarkError(undefined);
    try {
      await notificationsClient.readUnread(controller.signal, id => {
        setRead(previous => new Set(previous).add(id));
      });
    } catch (cause) {
      if (!controller.signal.aborted) setMarkError(cause);
    } finally {
      bulkWrite.current = false;
      if (!controller.signal.aborted) setMarkingAll(false);
    }
  }
  function navigate(cursor: string) {
    setOpened(null);
    setMarkError(undefined);
    setPage(cursor);
  }
  return <>
    <LiveState error={!data ? error : undefined} loading={!data && loading} retry={reload} />
    {data && (data.next || data.previous || data.results.some(item => item.unread && !read.has(item.id))) &&
      <div className="activity-notification-toolbar"><button className="page-button-secondary" type="button" disabled={markingAll}
        onClick={() => void markAllRead()}>{markingAll ? "Отмечаем прочитанными…" : "Отметить все прочитанными"}</button></div>}
    {data?.telegram_available && <p className="activity-telegram">
      <a className="page-button-secondary" href="/api/v1/telegram/notifications/">Уведомления в Telegram</a>
    </p>}
    {data && (data.results.length === 0 ? <p className="activity-empty">Уведомлений пока нет.</p> :
      <div className="activity-list">{data.results.map(item => {
        const expanded = opened === item.id;
        const unread = item.unread && !read.has(item.id);
        return <article key={item.id} className={`activity-card activity-notification${unread ? " is-unread" : ""}`}>
          <span className="activity-notification-icon" aria-hidden="true"><Icon name="bell" /></span>
          <div className="activity-card-main">
            <div className="activity-row">
              <h2><button className="activity-notification-trigger" type="button" aria-expanded={expanded}
                aria-controls={`notification-${item.id}`} onClick={() => {
                  setOpened(expanded ? null : item.id);
                  if (!expanded) void markRead(item);
                }}>{item.title}{unread && <span className="sr-only">, непрочитано</span>}</button></h2>
              <time className="activity-timestamp" dateTime={item.created_at}>{notificationTime.format(new Date(item.created_at))}</time>
            </div>
            <div id={`notification-${item.id}`} className="activity-notification-body" hidden={!expanded}>
              {item.body && <p>{item.body}</p>}
              <Link className="activity-notification-link" href={item.href}>
                {item.href.startsWith("/orders/") ? "Открыть заказ" : item.href.startsWith("/chats/") ? "Перейти в чат" :
                  item.href === "/profile" ? "Открыть профиль" : item.href === "/payouts" ? "Открыть выплаты" : item.href.startsWith("/help?") ? "Открыть обращение" : "Открыть услугу"}
              </Link>
            </div>
          </div>
        </article>;
      })}</div>)}
    <LiveState error={markError} />
    {data && (data.previous || data.next) && <nav className="page-actions" aria-label="Страницы уведомлений">
      {data.previous && <button className="page-button-secondary" type="button" onClick={() => navigate(data.previous!)}>Новее</button>}
      {data.next && <button className="page-button-secondary" type="button" onClick={() => navigate(data.next!)}>Ранее</button>}
    </nav>}
  </>;
}
