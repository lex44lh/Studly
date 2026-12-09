"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Icon } from "@/components/studly/Icon";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { CHAT_FILE_EXTENSIONS, chatAttachmentPath, chatFileProblem, commerceClient, type FulfillmentAction, type Message, type OrderV2 } from "@/lib/api/commerce";
import { useWrite } from "./useWrite";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { currentMessages } from "./reconcile";
import styles from "./commerce.module.css";

const labels: Record<FulfillmentAction, string> = {
  submit: "Передать результат", complete: "Подтвердить выполнение", dispute: "Открыть спор", review: "Опубликовать отзыв",
};

export function FulfillmentActions({ order, viewer, onChanged, initialDispute = false }: {
  order: OrderV2; viewer: number; onChanged: (order: OrderV2) => void; initialDispute?: boolean;
}) {
  const [selected, setSelected] = useState<FulfillmentAction | null>(initialDispute ? "dispute" : null);
  const [text, setText] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [rating, setRating] = useState(0);
  const [attachmentPending, setAttachmentPending] = useState(false);
  const ratingId = useId();
  const write = useWrite(`fulfillment:${order.id}`);
  const fulfillment = order.fulfillment;
  if (!fulfillment) return null;

  const canReview = fulfillment.actions.includes("review");
  const action = selected && fulfillment.actions.includes(selected) ? selected : canReview ? "review" : null;
  const refund = order.buyer.id === viewer && order.status === "awaiting_payment" && order.payment_status === "paid"
    && order.is_overdue === true && !fulfillment.submitted_at;
  const locked = write.busy || write.unknown;
  if (!fulfillment.submitted_at && !fulfillment.dispute && !fulfillment.review && !fulfillment.actions.length && !refund) return null;

  function choose(option: FulfillmentAction | null) {
    setSelected(option);
    setText("");
  }

  async function submit() {
    if (!action || write.busy || (action === "submit" && attachmentPending)) return;
    if (action === "review" ? !rating : action !== "complete" && !text.trim()) return;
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

  const otherActions = fulfillment.actions.filter(option => option !== action);
  return <section id="order-result" className={`${styles.panel} ${styles.fulfillment}`} aria-label="Выполнение заказа">
    {fulfillment.submitted_at && <div>
      <h2>Результат</h2>
      <p className={styles.completedDescription}>{fulfillment.result_text}</p>
    </div>}
    {fulfillment.dispute && <p className={styles.note} role="status">Спор №{fulfillment.dispute.id} · {fulfillment.dispute.status === "closed" ? "закрыт" : "на рассмотрении"}</p>}
    {fulfillment.review && <div><h2>Отзыв</h2><p>{fulfillment.review.rating} из 5</p><p>{fulfillment.review.text}</p></div>}
    {action && <form className={styles.stack} onSubmit={event => { event.preventDefault(); void submit(); }}>
      <h2>{action === "review" ? "Отзыв об услуге" : labels[action]}</h2>
      {action === "review" && <fieldset className={styles.reviewStars} disabled={locked}>
        <legend>Оценка</legend>
        {[1, 2, 3, 4, 5].map(value => <label key={value} data-selected={value <= rating}>
          <input type="radio" name={ratingId} value={value} checked={value === rating} onChange={() => setRating(value)} />
          <span aria-hidden="true">{value <= rating ? "★" : "☆"}</span><span className="sr-only">{value} из 5</span>
        </label>)}
      </fieldset>}
      {action !== "complete" && <label className={styles.field}>
        {action === "review" ? "Комментарий" : action === "submit" ? "Описание результата" : "Причина спора"}
        <textarea className={styles.textarea} rows={4} value={action === "review" ? reviewText : text}
          maxLength={4000} required={action !== "review"} disabled={locked}
          onChange={event => (action === "review" ? setReviewText : setText)(event.target.value)} />
      </label>}
      {action === "submit" && <OrderResultFiles orderId={order.id} viewer={viewer} disabled={locked} onPendingChange={setAttachmentPending} />}
      {action === "complete" && <p>Подтвердите, что получили результат и готовы завершить заказ.</p>}
      <div className={styles.actions}>
        <button type="submit" className="page-button" disabled={write.busy || attachmentPending || (action === "review" && !rating)}>
          {write.unknown ? "Проверить и повторить" : action === "review" ? "Опубликовать" : labels[action]}
        </button>
        {selected && <button type="button" className="page-button-secondary" disabled={locked || attachmentPending}
          onClick={() => choose(null)}>Отмена</button>}
        {otherActions.map(option => <button key={option} type="button" className="page-button-secondary"
          disabled={locked || attachmentPending} onClick={() => choose(option)}>{labels[option]}</button>)}
      </div>
      {write.error ? <p className={styles.error} role="alert">{apiErrorMessage(write.error)}</p> : null}
    </form>}
    {!action && !!otherActions.length && <div className={styles.actions}>{otherActions.map(option =>
      <button key={option} type="button" className="page-button-secondary" onClick={() => choose(option)}>{labels[option]}</button>)}</div>}
    {refund && <Link className="page-button-secondary" href={`/help?refund=${order.id}#help-operator`}>Запросить возврат при просрочке</Link>}
  </section>;
}

function OrderResultFiles({ orderId, viewer, disabled, onPendingChange }: {
  orderId: number;
  viewer: number;
  disabled: boolean;
  onPendingChange: (pending: boolean) => void;
}) {
  const conversation = useLiveResource(`order-result-conversation:${orderId}`, signal => commerceClient.orderConversation(orderId, signal));
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<Message[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const write = useWrite(`order-result-files:${orderId}`);
  const chat = conversation.data;
  if (!chat) return <LiveState error={conversation.error} loading={conversation.loading} retry={conversation.reload} />;
  if (!chat.participant_ids.includes(viewer) || chat.can_send === false) return null;

  async function send() {
    if (!chat || !file) return;
    const result = await write.run(JSON.stringify([file.name, file.size, file.lastModified]), async (key, signal) => {
      const receipt = await commerceClient.send(chat.id, key, "", signal, file);
      const messages = await currentMessages(chat.id, viewer, receipt, signal);
      const message = messages.find(row => row.id === receipt.id && row.sender_id === viewer && row.attachment);
      if (!message) throw new ApiError(502, null);
      return message;
    });
    if (result?.ok) {
      setSent(current => [...current, result.value]);
      setFile(null);
      onPendingChange(false);
    }
  }

  return <div className={styles.resultFiles}>
    {sent.map(message => message.status === "held" ?
      <p key={message.id} className={styles.muted} role="status">Файл ожидает проверки в переписке.</p> :
      <a key={message.id} className={styles.attachmentLink} download href={chatAttachmentPath(chat.id, message.attachment!.id)}>
        <Icon name="paperclip" /><span>{message.attachment!.filename}</span>
      </a>)}
    <input ref={input} type="file" hidden accept={CHAT_FILE_EXTENSIONS.join(",")} onChange={event => {
      const selected = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (!selected) return;
      const failure = chatFileProblem(selected);
      setError(failure);
      if (!failure) {
        setFile(selected);
        onPendingChange(true);
      }
    }} />
    <div className={styles.actions}>
      <button className="page-button-secondary" type="button" disabled={disabled || write.busy || write.unknown}
        onClick={() => input.current?.click()}><Icon name="paperclip" />Прикрепить файл</button>
    </div>
    {file && <div className={styles.attachmentDraft}>
      <span>{file.name}</span>
      <div className={styles.actions}>
        <button className="page-button-secondary" type="button" disabled={disabled || write.busy}
          onClick={() => { void send(); }}>{write.unknown ? "Повторить отправку" : "Отправить файл в чат заказа"}</button>
        <button className="page-button-secondary" type="button" disabled={disabled || write.busy || write.unknown}
          onClick={() => { setFile(null); onPendingChange(false); }}>Убрать файл</button>
      </div>
    </div>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {write.error ? <p className={styles.error} role="alert">{apiErrorMessage(write.error)}</p> : null}
  </div>;
}
