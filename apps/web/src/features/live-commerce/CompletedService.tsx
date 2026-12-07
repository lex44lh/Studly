"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import styles from "./commerce.module.css";

const formatDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" });

type Review = { rating: number; text: string };
type Props = {
  title: string;
  description: string;
  number: string;
  openedAt: string;
  completedAt?: string;
  total: string;
  chat: ReactNode;
  reviewAllowed: boolean;
  reviewUnavailableReason?: string;
  initiallyOpen?: boolean;
  review?: Review;
  onPublish?: (review: Review) => void;
  busy?: boolean;
  demo?: boolean;
};

export function CompletedService({
  title, description, number, openedAt, completedAt, total, chat,
  reviewAllowed, reviewUnavailableReason, initiallyOpen = false, review, onPublish, busy, demo,
}: Props) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const inputId = useId();
  const [disputeOpen, setDisputeOpen] = useState(initiallyOpen);
  const dispute = <button type="button" className={styles.secondary} aria-expanded={disputeOpen}
    aria-controls={`${inputId}-dispute`} onClick={() => setDisputeOpen(value => !value)}>Открыть спор</button>;
  return <article className={styles.completedService}>
    <header className={styles.stack}>
      <div className={styles.completedHeader}><span className={styles.badge}>Выполнено</span><span>Заказ №{number}</span></div>
      <h1>{title}</h1>
      {description && <p className={styles.completedDescription}>{description}</p>}
      <div>{chat}</div>
    </header>
    <dl className={styles.completedFacts}>
      <div><dt>Оформлен</dt><dd><time dateTime={openedAt}>{formatDate.format(new Date(openedAt))}</time></dd></div>
      {completedAt && <div><dt>Завершён</dt><dd><time dateTime={completedAt}>{formatDate.format(new Date(completedAt))}</time></dd></div>}
      <div><dt>Итого</dt><dd className={styles.completedTotal}>{total}</dd></div>
    </dl>
    <section className={styles.completedReview} id="order-review" aria-label="Отзыв и спор">
      {review ? <>
        <h2>Отзыв опубликован</h2>
        <p><strong>{review.rating} из 5</strong></p>
        {review.text && <p className={styles.completedDescription}>{review.text}</p>}
      </> : reviewAllowed ? <form onSubmit={event => {
        event.preventDefault();
        if (rating >= 1 && rating <= 5 && !busy) onPublish?.({ rating, text: text.trim() });
      }}>
        <h2>Отзыв об услуге</h2>
        <fieldset className={styles.reviewStars} disabled={!onPublish || busy}>
          <legend>Оценка</legend>
          {[1, 2, 3, 4, 5].map(value => <label key={value} data-selected={value <= rating}>
            <input type="radio" name={inputId} value={value} checked={value === rating} onChange={() => setRating(value)} />
            <span aria-hidden="true">{value <= rating ? "★" : "☆"}</span><span className="sr-only">{value} из 5</span>
          </label>)}
        </fieldset>
        <label className={styles.field}>Комментарий
          <textarea className={styles.textarea} rows={4} maxLength={2000} value={text} disabled={!onPublish || busy}
            onChange={event => setText(event.target.value)} />
        </label>
        {!onPublish && <p className={styles.muted}>Публикация отзывов пока недоступна.</p>}
        <div className={styles.actions}>
          <button type="submit" className={styles.primary} disabled={!onPublish || !rating || busy}>Опубликовать</button>
          {dispute}
        </div>
      </form> : null}
      {reviewUnavailableReason && <p className={styles.muted}>{reviewUnavailableReason}</p>}
      {(review || !reviewAllowed) && <div className={styles.actions}>{dispute}</div>}
      <div id={`${inputId}-dispute`} hidden={!disputeOpen}>
        <p className={styles.muted}>{demo ? "Споры в демоверсии не создаются." : "Открытие спора пока недоступно. Укажите номер заказа при обращении в поддержку."}</p>
        {!demo && <Link className={styles.secondary} href="/help#help-operator">Связаться с поддержкой</Link>}
      </div>
    </section>
  </article>;
}
