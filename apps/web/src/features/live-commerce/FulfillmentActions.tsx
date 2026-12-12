"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { commerceClient, type FulfillmentAction, type OrderV2 } from "@/lib/api/commerce";
import { resultFilesClient } from "@/lib/api/result-files";
import { OrderResultFiles } from "./ResultFiles";
import { useWrite } from "./useWrite";
import { apiErrorMessage } from "@/lib/api/client";
import styles from "./commerce.module.css";

const labels: Record<FulfillmentAction, string> = {
  submit: "Отметить работу выполненной", complete: "Подтвердить выполнение", dispute: "Открыть спор", review: "Опубликовать отзыв",
};
const completionDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });
const inPersonLabels = { ...labels, submit: "Передал работу", complete: "Подтвердить получение" };

function HandoffDeadline({ deadline, disputed }: { deadline: string; disputed: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (disputed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [disputed]);
  const remaining = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
  const clock = [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  return <div>
    <p>Подтвердить получение можно до <time dateTime={deadline}>{completionDate.format(new Date(deadline))}</time>.</p>
    {disputed ? <p>Открыт спор. Автозавершение приостановлено.</p>
      : remaining > 0 ? <p>До автозавершения <strong role="timer" aria-live="off">{clock}</strong></p>
      : <p>Срок истёк. Ожидаем обновления статуса заказа.</p>}
  </div>;
}

export function FulfillmentActions({ order, viewer, onChanged, onRefresh, initialDispute = false }: {
  order: OrderV2; viewer: number; onChanged: (order: OrderV2) => void; onRefresh: () => void; initialDispute?: boolean;
}) {
  const [selected, setSelected] = useState<FulfillmentAction | null>(initialDispute ? "dispute" : null);
  const [text, setText] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [rating, setRating] = useState(0);
  const [attachmentPending, setAttachmentPending] = useState(false);
  const ratingId = useId();
  const write = useWrite(`fulfillment:${order.id}`);
  const fulfillment = order.fulfillment;
  const inPerson = order.delivery_method === "in_person";
  const resultAvailable = order.payment_status === "paid" || Boolean(fulfillment?.submitted_at || fulfillment?.completed_at);
  const files = useLiveResource(resultAvailable ? `result-files:${order.id}:${order.revision}` : null,
    signal => resultFilesClient.list(order.id, signal), 12000);
  if (!fulfillment) return null;

  const reviewEligible = order.buyer.id === viewer && order.status === "completed" &&
    ["paid", "part_refund"].includes(order.payment_status) && !fulfillment.review;
  const actions = fulfillment.actions.filter(action => action !== "review" || reviewEligible);
  const canReview = actions.includes("review");
  const action = selected && actions.includes(selected) ? selected : canReview ? "review" : null;
  const buyer = order.buyer.id === viewer;
  const buyerFirst = !!fulfillment.buyer_confirmed_at && !fulfillment.submitted_at;
  const awaitingPeer = !fulfillment.completed_at && (buyerFirst || !!fulfillment.submitted_at);
  const refund = buyer && order.payment_status === "paid" && (fulfillment.can_request_refund ??
    (order.status === "awaiting_payment" && order.is_overdue === true && !fulfillment.submitted_at));
  const actionLabels = inPerson ? inPersonLabels : labels;
  const openDispute = Boolean(fulfillment.dispute && fulfillment.dispute.status !== "closed");
  const missingHandoffPhoto = inPerson && !buyer && !files.data?.files.some(file => file.uploader_role === "performer");
  const needsText = action === "dispute" || (action === "submit" && !inPerson && !files.data?.files.length);
  const blockedByFiles = (option: FulfillmentAction) =>
    (option === "submit" && missingHandoffPhoto) || ((option === "submit" || option === "complete") && attachmentPending);
  const locked = write.busy || write.unknown;
  if (!resultAvailable && !awaitingPeer && !fulfillment.submitted_at && !fulfillment.dispute && !fulfillment.review && !actions.length && !refund) return null;

  function choose(option: FulfillmentAction | null) {
    setSelected(option);
    setText("");
  }

  async function submit() {
    if (!action || write.busy || blockedByFiles(action)) return;
    if ((action === "review" && !rating) || (needsText && !text.trim())) return;
    const payload: Record<string, string | number> = {};
    if (action !== "complete") payload.text = (action === "review" ? reviewText : text).trim();
    if (action === "review") payload.rating = rating;
    const result = await write.run(JSON.stringify([action, payload]), (key, signal) =>
      commerceClient.fulfill(order.id, action, payload, key, signal));
    if (result?.ok) {
      onChanged(result.value);
      choose(null);
      setReviewText("");
      setRating(0);
    }
  }

  const otherActions = actions.filter(option => option !== action &&
    (buyer || option !== "complete" || !fulfillment.actions.includes("submit")));
  const resultStatus = fulfillment.completed_at ? "Завершено" : fulfillment.submitted_at ? "На проверке" : buyerFirst ? "Ожидает исполнителя" : "В работе";
  const deliveryHint = fulfillment.completed_at ? "Фото передачи и получения по этому заказу."
    : fulfillment.submitted_at ? buyer ? "Загрузите фото полученных материалов и подтвердите получение."
      : "Заказчик может подтвердить получение или открыть спор."
    : buyer ? "Фото можно будет загрузить после того, как исполнитель отметит передачу."
      : "Загрузите фото материалов. Когда вручите их заказчику, нажмите «Передал работу».";
  return <section id="order-result" className={`${styles.panel} ${styles.fulfillment}`} aria-label="Результат работы">
    {resultAvailable && <div className={styles.resultHeading}>
      <div><h2>{inPerson ? "Личная передача" : "Результат работы"}</h2><p>{inPerson
        ? deliveryHint
        : buyer ? "Файлы, которые исполнитель сдал по этому заказу." : "Прикрепите готовые материалы и отметьте работу выполненной."}</p></div>
      <span className={styles.badge}>{resultStatus}</span>
    </div>}
    {resultAvailable && <div className={styles.resultArea}>
      {!files.data && <LiveState error={files.error} loading={files.loading} retry={files.reload} />}
      <OrderResultFiles orderId={order.id} buyer={buyer} inPerson={inPerson} published={Boolean(fulfillment.submitted_at || fulfillment.completed_at)}
          canEdit={fulfillment.actions.includes("submit")} data={files.data} disabled={locked}
          refresh={() => { files.reload(); if (inPerson) onRefresh(); }} setPending={setAttachmentPending} />
    </div>}
    {awaitingPeer && <div className={styles.note} role="status">
      <strong>{buyerFirst ? "Заказчик подтвердил выполнение" : inPerson ? "Исполнитель отметил передачу" : "Исполнитель передал результат"}</strong>
      {fulfillment.auto_complete_at && (inPerson
        ? <HandoffDeadline deadline={fulfillment.auto_complete_at} disputed={openDispute} />
        : !openDispute && <p>Если вторая сторона не ответит, заказ завершится {completionDate.format(new Date(fulfillment.auto_complete_at))}. Открытый спор приостанавливает завершение.</p>)}
    </div>}
    {fulfillment.submitted_at && fulfillment.result_text && <div>
      <h2>Комментарий к результату</h2>
      <p className={styles.completedDescription}>{fulfillment.result_text}</p>
    </div>}
    {fulfillment.dispute && <p className={styles.note} role="status">Спор №{fulfillment.dispute.id} · {fulfillment.dispute.status === "closed" ? "закрыт" : "на рассмотрении"}</p>}
    {fulfillment.review && <div><h2>Отзыв</h2><p>{fulfillment.review.rating} из 5</p><p>{fulfillment.review.text}</p></div>}
    {action && <form className={styles.stack} onSubmit={event => { event.preventDefault(); void submit(); }}>
      <h2>{action === "review" ? "Отзыв об услуге" : actionLabels[action]}</h2>
      {action === "review" && <p className={styles.muted}>Оценка и комментарий появятся в карточке услуги и профиле исполнителя. Не указывайте личные данные.</p>}
      {action === "review" && <fieldset className={styles.reviewStars} disabled={locked}>
        <legend>Оценка</legend>
        {[1, 2, 3, 4, 5].map(value => <label key={value} data-selected={value <= rating}>
          <input type="radio" name={ratingId} value={value} checked={value === rating} onChange={() => setRating(value)} />
          <span aria-hidden="true">{value <= rating ? "★" : "☆"}</span><span className="sr-only">{value} из 5</span>
        </label>)}
      </fieldset>}
      {action !== "complete" && <label className={styles.field}>
        {action === "review" ? "Комментарий" : action === "submit" ? (needsText ? "Описание результата" : "Комментарий к результату (необязательно)") : "Причина спора"}
        <textarea className={styles.textarea} rows={4} value={action === "review" ? reviewText : text}
          maxLength={4000} required={needsText} disabled={locked}
          onChange={event => (action === "review" ? setReviewText : setText)(event.target.value)} />
      </label>}
      {attachmentPending && (action === "submit" || action === "complete") && <p className={styles.note}>Сначала загрузите выбранные файлы или уберите их.</p>}
      {(action === "complete" || action === "submit") && <p>{inPerson && action === "submit"
        ? "После отметки у заказчика будет 24 часа, чтобы подтвердить получение или открыть спор."
        : awaitingPeer
        ? "После подтверждения заказ завершится для обеих сторон."
        : "Вторая сторона сможет подтвердить выполнение или открыть спор. Без ответа заказ завершится автоматически через 24 часа."}</p>}
      <div className={styles.actions}>
        <button type="submit" className="page-button" disabled={write.busy || blockedByFiles(action) || (action === "review" && !rating)}>
          {write.unknown ? "Проверить и повторить" : action === "review" ? "Опубликовать" : actionLabels[action]}
        </button>
        {selected && <button type="button" className="page-button-secondary" disabled={locked || attachmentPending}
          onClick={() => choose(null)}>Отмена</button>}
        {otherActions.map(option => <button key={option} type="button" className="page-button-secondary"
          disabled={locked || blockedByFiles(option)} onClick={() => choose(option)}>{actionLabels[option]}</button>)}
      </div>
      {write.error ? <p className={styles.error} role="alert">{apiErrorMessage(write.error)}</p> : null}
    </form>}
    {!action && !!otherActions.length && <div className={styles.actions}>{otherActions.map(option =>
      <button key={option} type="button" className={option === "submit" || option === "complete" ? "page-button" : "page-button-secondary"}
        disabled={locked || blockedByFiles(option)} onClick={() => choose(option)}>{actionLabels[option]}</button>)}</div>}
    {refund && <Link className="page-button-secondary" href={`/help?refund=${order.id}#help-operator`}>
      {fulfillment.completed_at ? "Запросить возврат через поддержку" : "Запросить возврат при просрочке"}
    </Link>}
  </section>;
}
