"use client";

import { useCallback, useEffectEvent, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import BackButton from "@/components/BackButton";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiErrorMessage, requestKey } from "@/lib/api/client";
import { CampusServiceCover } from "@/components/studly/CampusServiceCover";
import { Icon } from "@/components/studly/Icon";
import { servicesClient } from "@/lib/api/services";
import { money } from "@/lib/api/catalog";
import { deliveryLabels } from "@/lib/catalog/delivery";
import { CHAT_FILE_EXTENSIONS, chatAttachmentPath, chatFileProblem, commerceClient, mergeMessages, type ChatAttachment, type Conversation, type Message, type MoneySnapshot, type OrderAction, type OrderV2, type QuoteExtra, type QuoteV2 } from "@/lib/api/commerce";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { allowedOrderActions, clearPurchaseIntent, discoverPurchaseIntent, outcomeUnknown, pendingPurchaseStorageKey, savePurchaseIntent, type OrderRole } from "./protocol";
import { currentMessages, currentOrder, findPurchaseOrder, visibleMessages } from "./reconcile";
import { useWrite } from "./useWrite";
import { useReadConversation } from "./useReadConversation";
import { ChatActions } from "./ChatActions";
import { useChatPins } from "./chat-pins";
import { CompletedService } from "./CompletedService";
import { FulfillmentActions } from "./FulfillmentActions";
import "@/components/catalog/service-detail.css";
import styles from "./commerce.module.css";

const statuses = { pending_acceptance: "Ожидает согласия исполнителя", awaiting_payment: "Ожидает оплаты", cancelled: "Отменён заказчиком", declined: "Исполнитель отказался", result_review: "Результат на проверке", completed: "Выполнен" };
const paymentLabels = { unpaid: "Не оплачен", registering: "Проверяем платёж", pending: "Ожидает подтверждения банка", declined: "Оплата отклонена", paid: "Оплачен", part_refund: "Деньги возвращены частично", refunded: "Деньги возвращены", reversed: "Списание отменено банком" };
function orderLabel(order: OrderV2) {
  if (order.fulfillment?.buyer_confirmed_at && !order.fulfillment.completed_at) return "Ожидает подтверждения исполнителя";
  return order.status === "awaiting_payment" && order.payment_status !== "unpaid"
    ? paymentLabels[order.payment_status] : statuses[order.status];
}
const actions: Record<OrderAction, string> = { accept: "Принять заказ", cancel: "Отменить заказ", decline: "Отказаться от заказа" };
const displayMoney = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const shortTime = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });
const outsideNotice = "Оставайтесь в STUDLY. За пределами площадки мы не сможем проверить переписку или помочь с оплатой.";
const asksToLeave = (text: string) => /(?:https?:\/\/)?(?:t\.me|wa\.me|api\.whatsapp\.com)\/\S+/iu.test(text)
  || /(?:перейд[её]м|напиши(?:те)?|пиши(?:те)?|давай(?:те)?)[^.!?\n]{0,40}(?:телеграм|telegram|whatsapp|ватсап|другой чат)/iu.test(text)
  || /(?:переведите|переведи|оплати(?:те)?)[^.!?\n]{0,32}(?:на карту|по номеру|по ссылке)/iu.test(text);
const storageWarning = "Браузер не сохранил ключ повторного запроса. До уточнения результата не перезагружайте страницу; проверьте список заказов. На этой странице повтор сохранит прежний ключ.";
function useViewer() { const { state } = useAuth(); return state.status === "authenticated" ? state.user!.id : null; }
function Frame({ title, children, back = false }: { title: string; children: ReactNode; back?: boolean }) {
  return <div className={styles.page}>{back && <BackButton />}<header className={styles.intro}><h1>{title}</h1></header>{children}</div>;
}
function WriteError({ error, unknown }: { error: unknown; unknown: boolean }) {
  if (!error) return null;
  return <div className={styles.error} role="alert">{apiErrorMessage(error)}{unknown && <p>Результат запроса неизвестен. Проверьте серверное состояние или повторите это же действие с сохранённым ключом. Новый запрос автоматически не отправляется.</p>}</div>;
}
function Snapshot({ value }: { value: MoneySnapshot }) {
  return <><dl className={styles.money}>
    <div><dt>Основная услуга</dt><dd>{displayMoney.format(Number(value.base_price_amount))}</dd></div>
    {value.selected_extras.map(extra => <div key={extra.id}><dt>{extra.title} · +{extra.extra_days} дн.</dt><dd>{displayMoney.format(Number(extra.price_amount))}</dd></div>)}
    <div><dt>Комиссия платформы · {Number(value.buyer_fee_percent)}%</dt><dd>{displayMoney.format(Number(value.buyer_fee_amount))}</dd></div>
    <div className={styles.total}><dt>Итого</dt><dd>{displayMoney.format(Number(value.total_amount))}</dd></div>
  </dl><p className={styles.muted}>Срок: {value.duration_days} дн.</p>
    {value.delivery_method && <p className={styles.muted}>Способ передачи · {deliveryLabels[value.delivery_method]}</p>}
  </>;
}

type QuoteProps = { serviceId: string; extras: QuoteExtra[]; serviceRevision?: number; performerId?: number; onRestoreExtras?: (ids: string[]) => void; onLockChange?: (locked: boolean) => void };
export function LiveQuote(props: QuoteProps) {
  return <LiveAccess><QuoteContent key={props.serviceId} {...props} /></LiveAccess>;
}
function QuoteContent({ serviceId, extras, serviceRevision, performerId, onRestoreExtras, onLockChange }: QuoteProps) {
  const viewer = useViewer()!;
  const selectedIds = extras.map(extra => extra.id).sort();
  const signature = `${serviceId}:${selectedIds.join(",")}`;
  const storageKey = pendingPurchaseStorageKey(viewer, serviceId);
  const restorationScope = `${storageKey}:${serviceRevision ?? ""}:${performerId ?? ""}`;
  const initialSelection = useRef(selectedIds);
  const quoteWrite = useWrite(`quote:${viewer}:${signature}`);
  const orderWrite = useWrite(`purchase:${viewer}:${serviceId}`);
  const [quote, setQuote] = useState<{ signature: string; value: QuoteV2; requestKey?: string } | null>(null);
  const [consent, setConsent] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderV2 | null>(null);
  const [notice, setNotice] = useState("");
  const [restoring, setRestoring] = useState(true);
  const [restoredScope, setRestoredScope] = useState("");
  const [storageBlocked, setStorageBlocked] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [restoredAttempted, setRestoredAttempted] = useState(false);
  const quoteCurrent = quote && (restoredAttempted || (quote.signature === signature
    && (serviceRevision === undefined || quote.value.service_revision === serviceRevision))) ? quote : null;
  const unresolved = restoring || restoredScope !== restorationScope || storageBlocked || orderWrite.busy || orderWrite.unknown || restoredAttempted;
  // Opaque purchase IDs survive reload. GET restores the actual server snapshot;
  // consent is always fresh and no POST is replayed during restoration.
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setRestoring(true); setConsent(null);
      const discovery = discoverPurchaseIntent(viewer, serviceId, initialSelection.current);
      setStorageBlocked(discovery.blocked);
      if (discovery.blocked) { setNotice(discovery.error); return; }
      const saved = discovery.intent;
      if (!saved) return;
      setRestoredAttempted(saved.attempted);
      if (saved.attempted) {
        const existing = await findPurchaseOrder(viewer, serviceId, saved, controller.signal);
        if (controller.signal.aborted) return;
        if (existing) { onRestoreExtras?.(existing.selected_extras.map(item => item.id)); setOrder(existing); clearPurchaseIntent(viewer, serviceId, saved); setRestoredAttempted(false); return; }
      }
      const value = await commerceClient.quoteDetail(saved.quoteId, controller.signal);
      if (controller.signal.aborted) return;
      if (value.quote_id !== saved.quoteId || value.service_id !== Number(serviceId) || value.performer_id === viewer || (performerId !== undefined && value.performer_id !== performerId)) {
        setStorageBlocked(true); throw new ApiError(502, null);
      }
      if (!saved.attempted && serviceRevision !== undefined && value.service_revision !== serviceRevision) {
        clearPurchaseIntent(viewer, serviceId, saved); setQuote(null); setNotice("Редакция услуги изменилась. Получите новый расчёт и просмотрите его условия."); return;
      }
      const restoredIds = value.selected_extras.map(item => item.id).sort();
      setQuote({ signature: `${serviceId}:${restoredIds.join(",")}`, value, requestKey: saved.requestKey });
      onRestoreExtras?.(restoredIds);
      setNotice(saved.attempted ? "Восстановлено прежнее намерение покупки с исходными дополнениями. Новое оформление заблокировано до выяснения результата. Просмотрите сохранённый расчёт и подтвердите повтор с прежним ключом." : "");
    }).catch(error => { if (!controller.signal.aborted) { setStorageBlocked(true); setNotice(`${apiErrorMessage(error)} Новое оформление заблокировано до проверки предыдущего намерения.`); } })
      .finally(() => { if (!controller.signal.aborted) { setRestoredScope(restorationScope); setRestoring(false); } });
    return () => controller.abort();
  }, [storageKey, restorationScope, serviceId, viewer, serviceRevision, performerId, onRestoreExtras, restoreAttempt]);
  useEffect(() => { onLockChange?.(unresolved); return () => onLockChange?.(false); }, [onLockChange, unresolved]);

  async function calculate() {
    if (unresolved || quoteWrite.busy) return;
    setConsent(null); setNotice("");
    const result = await quoteWrite.run(signature, (_key, signal) => commerceClient.quote(serviceId, selectedIds, signal));
    if (result?.ok) {
      const key = requestKey();
      setQuote({ signature, value: result.value, requestKey: key });
      if (!savePurchaseIntent(storageKey, { quoteId: result.value.quote_id, requestKey: key, attempted: false })) { setStorageBlocked(true); setNotice(storageWarning); }
    }
  }
  const autoCalculate = useEffectEvent(() => { void calculate(); });
  const readyForQuote = !unresolved && !quoteCurrent && !order;
  useEffect(() => {
    if (!readyForQuote) return;
    const timer = setTimeout(() => autoCalculate(), 250);
    return () => clearTimeout(timer);
  }, [readyForQuote, signature, restorationScope]);

  async function purchase() {
    if (!quoteCurrent || quoteCurrent.value.service_id !== Number(serviceId) || consent !== quoteCurrent.value.quote_id || orderWrite.busy || order || storageBlocked || restoring || restoredScope !== restorationScope) return;
    const value = quoteCurrent.value;
    const wasAttempted = restoredAttempted || orderWrite.unknown;
    const result = await orderWrite.run(value.quote_id, async (key, signal) => {
      if (!savePurchaseIntent(storageKey, { quoteId: value.quote_id, requestKey: key, attempted: true })) { setStorageBlocked(true); setNotice(storageWarning); throw new ApiError(400, null); }
      setRestoredAttempted(true);
      try {
        const receipt = await commerceClient.purchase(value.quote_id, key, signal);
        // The receipt may predate a later accept/cancel. Never publish it as current.
        try {
          const current = await currentOrder(receipt.id, viewer, signal);
          if (current.buyer.id !== viewer || current.quote_id !== value.quote_id || current.request_key !== key || current.service_id !== Number(serviceId)) throw new ApiError(502, null);
          return current;
        }
        catch { throw new Error("Не удалось перечитать текущее состояние подтверждённого заказа."); }
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          try {
            const existing = await findPurchaseOrder(viewer, serviceId, { quoteId: value.quote_id, requestKey: key, attempted: true }, signal);
            if (existing) return existing;
          } catch { throw new Error("Не удалось проверить результат предыдущей покупки."); }
        }
        throw error;
      }
    }, quoteCurrent.requestKey);
    if (result?.ok) { setOrder(result.value); setConsent(null); setRestoredAttempted(false); clearPurchaseIntent(viewer, serviceId, { quoteId: value.quote_id, requestKey: result.value.request_key, attempted: true }); }
    else if (result && result.error instanceof ApiError && result.error.status === 409) {
      if (wasAttempted) {
        setConsent(null); setRestoredAttempted(true);
        setNotice("Сервер сообщил о конфликте, но результат предыдущего оформления пока не подтверждён. Новое оформление заблокировано. Проверьте свои заказы и повторите чтение прежнего намерения; при сохранении конфликта потребуется проверка Backend.");
        return;
      }
      setQuote(null); setConsent(null); setRestoredAttempted(false); if (quoteCurrent.requestKey) clearPurchaseIntent(viewer, serviceId, { quoteId: value.quote_id, requestKey: quoteCurrent.requestKey, attempted: true });
      setNotice("Условия изменились или по этому расчёту уже создан заказ. Проверьте список заказов. Для нового заказа запросите новый расчёт, просмотрите его и подтвердите новое согласие.");
    }
    else if (result && !wasAttempted && !outcomeUnknown(result.error)) {
      setRestoredAttempted(false);
      if (quoteCurrent.requestKey) savePurchaseIntent(storageKey, { quoteId: value.quote_id, requestKey: quoteCurrent.requestKey, attempted: false });
    }
  }
  if (order) return <div role="status"><p>Заказ №{order.id} создан. {orderLabel(order)}.</p><Link className={styles.primary} href={`/orders/${order.id}`}>Открыть заказ</Link></div>;
  return <div className={styles.checkout}>

    {!quoteCurrent && !quoteWrite.error && !storageBlocked && <p role="status">{quoteWrite.busy ? "Получаем расчёт…" : "Рассчитываем стоимость…"}</p>}
    {!!quoteWrite.error && !quoteCurrent && !unresolved && <button className={styles.secondary} type="button" disabled={quoteWrite.busy} onClick={() => { void calculate(); }}>Повторить расчёт</button>}
    {(storageBlocked || restoredAttempted) && <button className={styles.secondary} type="button" disabled={orderWrite.busy || restoring} onClick={() => setRestoreAttempt(value => value + 1)}>Повторить чтение сохранённого расчёта</button>}
    {notice && <p className={styles.note} role="status">{notice}</p>}
    <WriteError error={quoteWrite.error} unknown={quoteWrite.unknown} />
    {quoteCurrent && <div className={styles.stack}><Snapshot value={quoteCurrent.value} />
      {serviceRevision !== undefined && quoteCurrent.value.service_revision !== serviceRevision && <p className={styles.note}>Редакция услуги изменилась. Показаны исходные условия сохранённого намерения; доступна только проверка или повтор с прежним ключом.</p>}
      <p className={styles.note}>После первой отметки о выполнении у второй стороны есть 24 часа на ответ. Если участники согласны, заказ завершится сразу после второй отметки. Без ответа и открытого спора заказ завершится автоматически. Заработок исполнителя останется на удержании 72 часа.</p>
      <label className={styles.check}><input type="checkbox" checked={consent === quoteCurrent.value.quote_id} disabled={orderWrite.busy || storageBlocked} onChange={event => setConsent(event.target.checked ? quoteCurrent.value.quote_id : null)} /><span>Я ознакомлен и подтверждаю условия заказа.</span></label>
      <button type="button" className={styles.primary} disabled={consent !== quoteCurrent.value.quote_id || orderWrite.busy || storageBlocked || restoring} onClick={() => { void purchase(); }}>{orderWrite.busy ? "Создаём заказ…" : orderWrite.unknown || restoredAttempted ? "Повторить создание с прежним ключом" : "Создать заказ"}</button>
    </div>}
    <WriteError error={orderWrite.error} unknown={orderWrite.unknown} />
    {(orderWrite.unknown || restoredAttempted) && <Link className={styles.secondary} href="/orders">Проверить мои заказы</Link>}
  </div>;
}

export function LiveDiscussion({ serviceId }: { serviceId: string }) {
  return <LiveAccess><DiscussionContent key={serviceId} serviceId={serviceId} /></LiveAccess>;
}
function DiscussionContent({ serviceId }: { serviceId: string }) {
  const router = useRouter();
  const write = useWrite(`discussion:${serviceId}`);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  return <div>{conversation ? <Link className={styles.primary} href={`/chats/${conversation.id}`}>Перейти в чат</Link> : <button className={styles.secondary} type="button" disabled={write.busy} onClick={() => { void write.run(serviceId, (key, signal) => commerceClient.discussion(serviceId, key, signal)).then(result => { if (result?.ok) { setConversation(result.value); router.push(`/chats/${result.value.id}`); } }); }}>{write.busy ? "Открываем…" : "Начать чат"}</button>}<WriteError error={write.error} unknown={write.unknown} /></div>;
}

export function LiveOrders({ initialRole = "all" }: { initialRole?: OrderRole }) { return <LiveAccess><OrdersContent initialRole={initialRole} /></LiveAccess>; }
function OrdersContent({ initialRole }: { initialRole: OrderRole }) {
  const viewer = useViewer()!;
  const [role, setRole] = useState<OrderRole>(initialRole);
  const [cursor, setCursor] = useState<{ role: string; url: string } | null>(null);
  const next = cursor?.role === role ? cursor.url : undefined;
  const load = useCallback((signal: AbortSignal) => commerceClient.orders(role, next, signal), [role, next]);
  const { data, error, loading, reload } = useLiveResource(`orders:${viewer}:${role}:${next ?? ""}`, load, 10000);
  const rows = data?.results.filter(order => order.buyer.id === viewer || order.performer.id === viewer);
  return <Frame title="Мои заказы" back>
    {role === "performer" && <nav className={`${styles.actions} ${styles.orderNav}`} aria-label="Кабинет исполнителя">
      <Link href="/orders?role=performer" className={styles.primary} aria-current="page">Мои заказы</Link>
      <Link href="/my-services" className={styles.secondary}>Мои услуги</Link>
      <Link href="/my-services?view=drafts" className={styles.secondary}>Черновики</Link>
    </nav>}
    <div className={styles.orderFilters}><label className={styles.field}>Показать заказы<select className={styles.select} value={role} onChange={event => setRole(event.target.value as typeof role)}><option value="all">Все мои заказы</option><option value="customer">Как заказчик</option><option value="performer">Как исполнитель</option></select></label></div>

    {!data ? <LiveState error={error} loading={loading} retry={reload} /> : <><ul className={styles.list}>{rows?.map(order => <li key={order.id}><Link className={styles.card} href={order.status === "completed" ? `/service/${order.service_id}?order=${order.id}` : `/orders/${order.id}`}><div className={styles.row}><h2>{order.title}</h2><span className={styles.badge}>{orderLabel(order)}</span></div><p>№{order.id} · {order.buyer.id === viewer ? `Исполнитель: ${order.performer.name}` : `Заказчик: ${order.buyer.name}`}</p><strong>{money(order.total_amount, order.currency)}</strong></Link></li>)}</ul>{!rows?.length && <p className={styles.empty}>Заказов пока нет.</p>}<Pagination next={data.next} previous={data.previous} select={url => setCursor({ role, url })} /></>}
  </Frame>;
}
function Pagination({ next, previous, select }: { next: string | null; previous: string | null; select: (url: string) => void }) {
  return <nav className={styles.actions} aria-label="Страницы результатов">{previous && <button className={styles.secondary} type="button" onClick={() => select(previous)}>Предыдущая страница</button>}{next && <button className={styles.secondary} type="button" onClick={() => select(next)}>Следующая страница</button>}</nav>;
}
type OrderView = { id: string; serviceId?: string; disputeOpen?: boolean };

export function LiveOrderDetail(props: OrderView) {
  return <LiveAccess><OrderContent key={props.id} {...props} /></LiveAccess>;
}
function OrderContent({ id, serviceId, disputeOpen }: OrderView) {
  const viewer = useViewer()!;
  const load = useCallback((signal: AbortSignal) => {
    if (!/^[1-9]\d*$/.test(id)) throw new ApiError(404, null);
    return currentOrder(Number(id), viewer, signal);
  }, [id, viewer]);
  const { data, error, loading, reload } = useLiveResource(`order:${id}`, load, 6000);
  const [updated, setUpdated] = useState<OrderV2 | null>(null);
  const [intent, setIntent] = useState<{ action: OrderAction; revision: number } | null>(null);
  const write = useWrite(`order:${id}`);
  const order = data && updated && updated.revision > data.revision ? updated : data;
  if (!order) return <Frame title="Заказ"><LiveState error={error} loading={loading} retry={reload} /></Frame>;
  if (order.buyer.id !== viewer && order.performer.id !== viewer) return <Frame title="Заказ"><p role="alert">Нет доступа к заказу.</p></Frame>;
  if (serviceId !== undefined && (String(order.service_id) !== serviceId || order.status !== "completed")) {
    return <Frame title="Услуга"><p role="alert">Выполненный заказ по этой услуге не найден.</p>
      <Link href={`/service/${encodeURIComponent(serviceId)}`}>Открыть объявление</Link>
    </Frame>;
  }
  if (order.status === "completed" && order.closed_at) return <div className={styles.page}><Link href="/orders" className={styles.orderBack}>← К заказам</Link>
    <CompletedService title={order.title} description={order.included.join("\n")} number={String(order.id)}
      openedAt={order.created_at} completedAt={order.closed_at} total={displayMoney.format(Number(order.total_amount))}
      chat={<OrderChat id={order.id} />} reviewAllowed={false} />
    {order.refunded_amount && <p>{paymentLabels[order.payment_status]} · {money(order.refunded_amount, order.currency)}</p>}
    {order.buyer.id === viewer && <OrderReceipt order={order} />}
    {order.performer.id === viewer && order.seller_fee_percent != null && <p className={styles.note}>
      Комиссия исполнителя — {Number(order.seller_fee_percent)}%. Удержание заработка длится 72 часа с завершения заказа. <Link href="/payouts">Перейти к выплатам</Link>
    </p>}
    {order.fulfillment && <FulfillmentActions order={order} viewer={viewer} onChanged={setUpdated} onRefresh={reload} initialDispute={disputeOpen} />}
  </div>;
  const allowed = (allowedOrderActions(order, viewer) as OrderAction[])
    .filter(action => action !== "cancel" || ["unpaid", "declined"].includes(order.payment_status));
  async function change(action: OrderAction, revision: number) {
    if (write.busy || (!write.unknown && !allowed.includes(action))) return;
    setIntent({ action, revision });
    const result = await write.run(`${action}:${revision}`, async (key, signal) => {
      await commerceClient.orderAction(Number(id), action, revision, key, signal);
      try { return await currentOrder(Number(id), viewer, signal); }
      catch { throw new Error("Проверяем, был ли заказ обновлён."); }
    });
    if (result?.ok) {
      setUpdated(result.value);
      setIntent(null);
    } else if (result && result.error instanceof ApiError && result.error.status === 409) {
      setIntent(null);
      setUpdated(null);
      reload();
    }
  }
  const buyer = order.buyer.id === viewer;
  const checkout = buyer && order.status === "awaiting_payment" && ["unpaid", "declined", "registering", "pending"].includes(order.payment_status);
  return <div className={styles.page}>
    <Link href="/orders" className={styles.orderBack}>← К заказам</Link>
    <header className={styles.intro}><h1>Заказ №{order.id}</h1></header>
    <article className={styles.orderSheet}>
      <section className={styles.orderSummary}>
        <span className={styles.badge}>{orderLabel(order)}</span>
        <h2>{order.title}</h2>
        {!!order.included.length && <div>
          <h3>Что входит</h3>
          <ul className="sd-included">{order.included.map((item, index) => <li key={index}><span aria-hidden="true">✓</span>{item}</li>)}</ul>
        </div>}
        <OrderChat id={order.id} />
      </section>
      <section><h2>Стоимость заказа</h2><Snapshot value={order} />
        {!buyer && allowed.includes("accept") && <p className={styles.note}>
          Комиссия при принятии заказа зависит от числа успешных заказов. До 20 — 10%, от 20 до 49 — 7%, от 50 — 5%. Вывод доступен через 72 часа после завершения.
        </p>}
        {!buyer && order.seller_fee_percent != null && <p className={styles.note}>
          Ваша ставка комиссии по заказу — {Number(order.seller_fee_percent)}%. Заработок начисляется при завершении и удерживается 72 часа.
        </p>}
        {(order.refunded_amount || (paymentLabels[order.payment_status] !== orderLabel(order) && (buyer || order.payment_status !== "unpaid"))) &&
          <p className={styles.note}>{paymentLabels[order.payment_status]}{order.refunded_amount && ` · ${money(order.refunded_amount, order.currency)}`}</p>}
        {checkout && order.payment_checkout_url && <a className="page-button" href={order.payment_checkout_url}>
          {order.payment_status === "unpaid" ? "Оплатить" : "Статус оплаты"}
        </a>}
        {checkout && !order.payment_checkout_url && order.payment_status === "unpaid" && <p className={styles.muted}>Оплата недоступна</p>}
        {buyer && <OrderReceipt order={order} />}
        {!!allowed.length && <div className={styles.actions}>{allowed.map(action => <button type="button" className={action === "accept" ? "page-button" : "page-button-secondary"} disabled={write.busy || write.unknown} key={action} onClick={() => { void change(action, order.revision); }}>{actions[action]}</button>)}</div>}
        {write.unknown && intent && <button type="button" className="page-button-secondary" disabled={write.busy} onClick={() => { void change(intent.action, intent.revision); }}>Повторить: {actions[intent.action].toLowerCase()}</button>}
        <WriteError error={write.error instanceof ApiError && write.error.status === 409 ? null : write.error} unknown={write.unknown} />
        {write.error instanceof ApiError && write.error.status === 409 && <p className={styles.note} role="status">Заказ изменился. Проверьте текущий статус.</p>}
      </section>
    </article>
    {order.fulfillment && <FulfillmentActions order={order} viewer={viewer} onChanged={setUpdated} onRefresh={reload} initialDispute={disputeOpen} />}
  </div>;
}
function OrderReceipt({ order }: { order: OrderV2 }) {
  const receipt = order.fiscal_receipt;
  if (receipt === undefined) return null;
  return <section id="order-receipt" className={styles.receipt} aria-label="Фискальный чек">
    <h3>Фискальный чек</h3>
    {receipt ? <dl>
      <dt>Сумма</dt><dd>{money(receipt.amount, order.currency)}</dd>
      <dt>Выпущен</dt><dd>{new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Moscow" }).format(new Date(receipt.issued_at))} МСК</dd>
      <dt>Фискальный накопитель</dt><dd>{receipt.fiscal_drive}</dd>
      <dt>Фискальный документ</dt><dd>{receipt.fiscal_document}</dd>
      <dt>Фискальный признак</dt><dd>{receipt.fiscal_sign}</dd>
    </dl> : <p className={styles.muted}>Появится здесь после публикации данных кассы.</p>}
  </section>;
}
function OrderChat({ id }: { id: number }) {
  const load = useCallback((signal: AbortSignal) => commerceClient.orderConversation(id, signal), [id]);
  const { data, error, loading, reload } = useLiveResource(`order-conversation:${id}`, load);
  return data ? <Link className="page-button-secondary" href={`/chats/${data.id}`}>Перейти в чат</Link> : <LiveState error={error} loading={loading} retry={reload} />;
}
export function LiveConversations() { return <LiveAccess><ConversationsContent /></LiveAccess>; }
function ConversationsContent() {
  const viewer = useViewer()!;
  const [cursor, setCursor] = useState<string | undefined>();
  const { pinned } = useChatPins(viewer);
  const load = useCallback(async (signal: AbortSignal) => {
    const page = await commerceClient.conversations(cursor, signal);
    const visible = page.results.filter(row => row.participant_ids.includes(viewer));
    const serverPins = visible.some(row => row.canonical_id !== undefined);
    const pageRows = new Map(visible.map(row => [row.id, row]));
    const localPins = serverPins ? [] : pinned;
    const pinnedRows = await Promise.all(localPins.map(async id => {
      const row = pageRows.get(id) ?? (!cursor ? await commerceClient.conversation(id, signal).catch(() => undefined) : undefined);
      return row?.participant_ids.includes(viewer) ? row : undefined;
    }));
    const rows = [...pinnedRows.filter((row): row is Conversation => row !== undefined),
      ...visible.filter(row => !localPins.includes(row.id))];
    const isPinned = (row: Conversation) => serverPins ? row.pinned === true : localPins.includes(row.id);
    const activityTime = (row: Conversation) => Date.parse(row.last_message?.created_at ?? "") || Date.parse(row.created_at);
    rows.sort((a, b) => Number(isPinned(b)) - Number(isPinned(a)) || activityTime(b) - activityTime(a));
    const serviceIds = [...new Set(rows.map(row => row.service_id))];
    const [services, orders] = await Promise.all([
      serviceIds.length ? servicesClient.list(new URLSearchParams({ ids: serviceIds.join(",") }).toString(), signal).catch(() => undefined) : undefined,
      rows.some(row => row.kind === "order") ? commerceClient.orders("all", undefined, signal).catch(() => undefined) : undefined,
    ]);
    return { page, rows, services: services?.results ?? [], orders: orders?.results ?? [] };
  }, [cursor, viewer, pinned]);
  const { data, error, loading, reload } = useLiveResource(`conversations:${cursor ?? ""}:${pinned.join(",")}`, load, 4000);
  return <Frame title="Сообщения">{!data ? <LiveState error={error} loading={loading} retry={reload} /> : <>
    {!data.rows.length && <p className={styles.empty}>Переписок пока нет.</p>}
    <ul className={styles.list}>{data.rows.map(row => {
      const service = data.services.find(item => item.id === row.service_id);
      const order = data.orders.find(item => item.id === row.order_id && item.service_id === row.service_id
        && row.participant_ids.includes(item.buyer.id) && row.participant_ids.includes(item.performer.id));
      const price = order?.total_amount ?? (row.kind === "discussion" ? service?.price_amount : undefined);
      return <li key={row.id}><Link className={styles.chatRow} href={`/chats/${row.id}`}>
        <span className={styles.chatThumbnail} aria-hidden="true">
          <CampusServiceCover category={service?.category} className={styles.chatCover} />
        </span>
        <span className={styles.chatRowTitle}><strong>{row.peer?.display_name || row.title}</strong><small>{row.last_message?.text ?? (row.kind === "order" ? `Заказ №${row.order_id}` : "Обсуждение услуги")}</small>{(row.pinned ?? pinned.includes(row.id)) && <span className={styles.chatPinned}>Закреплён</span>}</span>
        <span className={styles.chatRowMeta}>
          {price && <strong className={styles.chatPrice}>{displayMoney.format(Number(price))}</strong>}
          {!!row.unread_count && <span className={styles.chatUnread} aria-label={`Непрочитанных сообщений: ${row.unread_count}`}>
            {row.unread_count > 99 ? "99+" : row.unread_count}
          </span>}
        </span>
      </Link></li>;
    })}</ul>
    <Pagination next={data.page.next} previous={data.page.previous} select={setCursor} />
  </>}</Frame>;
}
export function LiveConversation({ id }: { id: string }) { return <LiveAccess><ConversationContent key={id} id={id} /></LiveAccess>; }
function ConversationContent({ id }: { id: string }) {
  const viewer = useViewer()!;
  const load = useCallback((signal: AbortSignal) => commerceClient.conversation(id, signal), [id]);
  const { data, error, loading, reload } = useLiveResource(`conversation:${id}`, load, 6000);
  if (!data) return <Frame title="Переписка"><LiveState error={error} loading={loading} retry={reload} /></Frame>;
  if (!data.participant_ids.includes(viewer)) return <Frame title="Переписка"><p role="alert">Нет доступа к переписке.</p></Frame>;
  return <MessageStream conversation={data} viewer={viewer} reloadConversation={reload} />;
}
function MessageStream({ conversation, viewer, reloadConversation }: { conversation: Conversation; viewer: number; reloadConversation: () => void }) {
  const id = conversation.id;
  const orderId = conversation.order_id;
  const other = conversation.participant_ids.find(id => id !== viewer);
  const orderResource = useLiveResource(orderId ? `chat-order:${orderId}` : null, signal => currentOrder(orderId!, viewer, signal), 6000);
  const serviceResource = useLiveResource(`chat-service:${conversation.service_id}`, signal => servicesClient.detail(conversation.service_id, signal));
  const candidate = orderResource.data;
  const order = candidate?.service_id === conversation.service_id
    && conversation.participant_ids.includes(candidate.buyer.id)
    && conversation.participant_ids.includes(candidate.performer.id) ? candidate : undefined;
  const service = serviceResource.data;
  const performerId = order?.performer.id ?? service?.performer.id;
  const participantProfile = other && other === performerId && service ? `/profile/${other}` : null;
  const knownParticipant = order?.performer.id === other ? order?.performer : order?.buyer.id === other ? order?.buyer : service?.performer.id === other ? service?.performer : undefined;
  const participant = conversation.peer ? { id: conversation.peer.id, name: conversation.peer.display_name } : knownParticipant;
  const price = orderId ? order?.total_amount : service?.price_amount;
  const completedHref = order?.status === "completed" ? `/service/${order.service_id}?order=${order.id}` : undefined;
  const advertisedHref = `/service/${conversation.service_id}`;
  const serviceHref = service ? advertisedHref : order ? completedHref ?? `/orders/${order.id}` : undefined;
  const history = useRef<{ rows: Message[]; anchor?: string }>({ rows: [] });
  const load = useCallback(async (signal: AbortSignal) => {
    const result = await visibleMessages(id, viewer, history.current.anchor, signal);
    if (signal.aborted) return [];
    history.current = { anchor: result.anchor, rows: mergeMessages(history.current.rows, result.rows, id, viewer) };
    return history.current.rows;
  }, [id, viewer]);
  const { data, error, loading, reload } = useLiveResource(`messages:${id}`, load, 4000);
  const [sent, setSent] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<File>();
  const [attachmentError, setAttachmentError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const composerInput = useRef<HTMLTextAreaElement>(null);
  const write = useWrite(`message:${id}`);
  const following = useRef(true);
  const chat = useRef<HTMLElement>(null);
  const stream = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = chat.current;
    if (!element) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      element.style.setProperty("--chat-viewport-top", `${viewport.offsetTop}px`);
      element.style.setProperty("--chat-viewport-height", `${viewport.height}px`);
      if (following.current && stream.current) stream.current.scrollTop = stream.current.scrollHeight;
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, []);
  const rows = data ? mergeMessages(data, sent, id, viewer) : [];
  const orderNotices = order && !conversation.canonical_id ? [
    { time: order.created_at, label: "Заказ создан" },
    ...(order.accepted_at ? [{ time: order.accepted_at, label: "Исполнитель принял заказ" }] : []),
    ...(order.closed_at && (order.status === "cancelled" || order.status === "declined")
      ? [{ time: order.closed_at, label: statuses[order.status] }] : []),
  ].sort((a, b) => Date.parse(a.time) - Date.parse(b.time)) : [];
  const timeline = rows.flatMap(message => {
    const earlier: { time: string; label: string }[] = [];
    while (orderNotices[0] && Date.parse(orderNotices[0].time) <= Date.parse(message.created_at)) {
      earlier.push(orderNotices.shift()!);
    }
    return [...earlier, { message }];
  });
  const messages = [...timeline, ...orderNotices];
  const lastSequence = rows.at(-1)?.sequence;
  let incomingSequence: number | undefined;
  for (const row of rows) {
    if (row.sender_id === other && row.status === "stored" && row.kind !== "system") incomingSequence = row.sequence;
  }
  useReadConversation(id, viewer, conversation.last_read_sequence, incomingSequence, stream);
  useLayoutEffect(() => {
    const viewport = stream.current;
    if (following.current && viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [lastSequence, order?.revision]);
  async function send() {
    if (conversation.can_send === false || !data || (!text.trim() && !attachment) || text.length > 4000 || write.busy) return;
    composerInput.current?.focus({ preventScroll: true });
    const signature = JSON.stringify([id, text, attachment?.name, attachment?.size, attachment?.lastModified]);
    const result = await write.run(signature, async (key, signal) => {
      const receipt = await commerceClient.send(id, key, text, signal, attachment);
      try { return await currentMessages(id, viewer, receipt, signal); }
      catch { throw new Error("Проверяем, было ли сообщение отправлено."); }
    });
    if (result?.ok) {
      following.current = true;
      setSent(previous => mergeMessages(previous, result.value, id, viewer));
      setText("");
      setAttachment(undefined);
      setAttachmentError("");
    }
  }
  return <section ref={chat} className={styles.chatScreen} aria-label="Переписка">
    <header className={styles.chatHeader}>
      <Link href="/chats" className={styles.chatBack} aria-label="К списку чатов"><Icon name="arrow" /></Link>
      <span className={styles.chatAvatar} aria-hidden="true">{participant?.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("") || <Icon name="user" />}</span>
      <div className={styles.chatHeaderText}><h1>{participantProfile && participant ? <Link href={participantProfile}>{participant.name}</Link> : participant?.name || "Переписка"}</h1>
        {serviceHref ? <Link href={serviceHref}>{conversation.title}{price && ` · ${displayMoney.format(Number(price))}`}</Link>
          : <p>{conversation.title}{price && ` · ${displayMoney.format(Number(price))}`}</p>}
      </div>
      <ChatActions id={id} viewer={viewer} conversation={conversation} onChanged={reloadConversation}
        disputeHref={order?.fulfillment?.actions.includes("dispute")
          ? `${completedHref ? `${completedHref}&` : `/orders/${order.id}?`}dispute=1#order-result` : undefined} />
    </header>
    <div className={styles.chatScroll} ref={stream} onScroll={event => {
      const target = event.currentTarget;
      following.current = target.scrollHeight - target.clientHeight - target.scrollTop < 80;
    }}>
      {!data ? <LiveState error={error} loading={loading} retry={reload} /> : <>
        <ol className={styles.chatMessages} aria-label="Сообщения" aria-live="polite">
          {messages.map(item => {
            if (!("message" in item)) return order && <li key={`order:${order.id}:${item.label}`} className={styles.chatNotice}>
              <Link href={`/orders/${order.id}`}>Заказ №{order.id} · {item.label}</Link>
              <p>{order.title} · {displayMoney.format(Number(order.total_amount))} · {order.duration_days} дн.</p>
              <time dateTime={item.time}>{shortTime.format(new Date(item.time))}</time>
            </li>;
            const { message } = item;
            if (message.kind === "system") return <li key={message.id} className={styles.chatNotice}>
              {message.order_id && <Link href={`/orders/${message.order_id}`}>Открыть заказ №{message.order_id}</Link>}
              <p style={{ whiteSpace: "pre-line" }}>{message.text}</p>
              <time dateTime={message.created_at}>{shortTime.format(new Date(message.created_at))}</time>
            </li>;
            const mine = message.sender_id === viewer;
            const held = message.status === "held";
            const isRead = message.sequence <= (conversation.peer_last_read_sequence ?? 0);
            return <li key={message.id} className={mine ? styles.chatMine : styles.chatOther} data-incoming-sequence={!mine && !held ? message.sequence : undefined}>
              <div className={styles.chatBubble}>
                {message.text && <p>{message.text}</p>}
                {message.attachment && !held && <MessageAttachment conversationId={id} file={message.attachment} />}
                <div className={styles.chatMessageMeta}><time dateTime={message.created_at}>{shortTime.format(new Date(message.created_at))}</time>
                  {mine && !held && <span className={styles.chatReceipt} role="img"
                    aria-label={isRead ? "Прочитано" : "Отправлено"} title={isRead ? "Прочитано" : "Отправлено"}>
                    <Icon name="check" />{isRead && <Icon name="check" />}
                  </span>}
                </div>
              </div>
              {(!mine && asksToLeave(message.text)) && <p className={styles.chatNotice}>{outsideNotice}</p>}
              {held && mine && <div className={styles.chatNotice}><p>Сообщение не доставлено. {message.warning || outsideNotice}</p><HeldAppeal message={message} /></div>}
            </li>;
          })}
        </ol>
        {!rows.length && !order && <p className={styles.empty}>Напишите первое сообщение</p>}
        {!!error && <p className={styles.muted} role="status">Связь прервалась. Пробуем подключиться.</p>}
      </>}
    </div>
    <form className={styles.chatComposer} onSubmit={event => { event.preventDefault(); void send(); }}>
      {asksToLeave(text) && <p className={styles.chatNotice} role="status">{outsideNotice}</p>}
      {conversation.can_send === false && <p role="status">Новые сообщения в этом диалоге заблокированы.</p>}
      {attachment && <div className={styles.chatAttachmentDraft}><span title={attachment.name}>{attachment.name}</span>
        <button type="button" className="page-button-secondary" disabled={write.busy || write.unknown} onClick={() => setAttachment(undefined)}>Убрать</button>
      </div>}
      {attachmentError && <p role="alert">{attachmentError}</p>}
      <div className={styles.composerRow}>
        <input ref={fileInput} type="file" hidden aria-label="Файл сообщения" accept={CHAT_FILE_EXTENSIONS.join(",")}
          disabled={conversation.can_send === false || write.busy || write.unknown} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            const problem = chatFileProblem(file);
            setAttachmentError(problem);
            if (!problem) setAttachment(file);
          }} />
        <button type="button" className="page-button-secondary" aria-label="Прикрепить файл" title="Документы, фото, аудио и видео до 32 МиБ"
          disabled={conversation.can_send === false || write.busy || write.unknown} onClick={() => fileInput.current?.click()}><Icon name="paperclip" /></button>
        <textarea ref={composerInput} className={styles.chatInput} rows={1} aria-label="Сообщение" placeholder="Сообщение…" maxLength={4000} value={text} disabled={conversation.can_send === false} readOnly={write.busy || write.unknown} onChange={event => setText(event.target.value)} onKeyDown={event => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.preventDefault();
          if (!event.repeat) event.currentTarget.form?.requestSubmit();
        }} />
        <button className="page-button" type="submit" disabled={conversation.can_send === false || !data || (!text.trim() && !attachment) || write.busy} aria-label={write.unknown ? "Повторить отправку" : "Отправить"} onMouseDown={event => event.preventDefault()}><Icon name="arrow" /></button>
      </div>
      <WriteError error={write.error} unknown={write.unknown} />
    </form>
  </section>;
}
function MessageAttachment({ conversationId, file }: { conversationId: string; file: ChatAttachment }) {
  const href = chatAttachmentPath(conversationId, file.id);
  const [unavailable, setUnavailable] = useState(false);
  const image = ["image/jpeg", "image/png", "image/webp"].includes(file.content_type);
  return <a className={image && !unavailable ? styles.imageAttachment : styles.attachmentLink} href={href} download>
    {image && !unavailable ? <Image src={href} width={240} height={180} unoptimized alt="" onError={() => setUnavailable(true)} />
      : <Icon name="paperclip" />}
    <span>{file.filename}</span>
  </a>;
}

function HeldAppeal({ message }: { message: Message }) {
  const [opened, setOpened] = useState(false);
  return opened ? <AppealForm message={message} /> : <button className={styles.secondary} type="button" onClick={() => setOpened(true)}>Посмотреть случай и обжаловать</button>;
}
function AppealForm({ message }: { message: Message }) {
  const id = message.security_case_id!;
  const load = useCallback((signal: AbortSignal) => commerceClient.securityCase(id, signal), [id]);
  const { data, error, loading, reload } = useLiveResource(`security-appeal:${id}`, load, 15000);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<typeof data>(undefined);
  const write = useWrite(`security-appeal:${id}`);
  const value = result ?? data;
  if (!value) return <LiveState error={error} loading={loading} retry={reload} />;
  if (value.message_id !== message.id || value.conversation_id !== (message.original_conversation_id ?? message.conversation_id)) return <p role="alert">Случай не соответствует сообщению.</p>;
  if (value.appealed || value.decision) return <p className={styles.note}>{value.appealed ? "Обжалование сохранено." : "Рассмотрение завершено."}{value.decision && ` Решение: ${value.decision === "release" ? "разрешить выдачу сообщения" : "оставить удержанным"}. ${value.decision_reason}`}</p>;
  return <form onSubmit={event => { event.preventDefault(); if (!reason.trim()) return; void write.run(`${value.revision}:${reason}`, async (key, signal) => {
    await commerceClient.appeal(id, value.revision, key, reason, signal);
    try { return await commerceClient.securityCase(id, signal); }
    catch { throw new Error("Обжалование сохранено, но его текущее состояние ещё не проверено."); }
  }).then(response => { if (response?.ok) setResult(response.value); }); }}><label className={styles.field}>Причина обжалования<textarea className={styles.textarea} value={reason} maxLength={2000} disabled={write.busy || write.unknown} onChange={event => setReason(event.target.value)} /></label><button className={styles.secondary} type="submit" disabled={!reason.trim() || write.busy}>{write.unknown ? "Повторить обжалование с прежним ключом" : "Отправить обжалование"}</button><WriteError error={write.error} unknown={write.unknown} /></form>;
}
