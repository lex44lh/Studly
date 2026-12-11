"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { servicesClient } from "@/lib/api/services";
import { ApiState, useApiResource } from "./ApiState";
import styles from "./reviews.module.css";

const reviewDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
const scores = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

export function ReviewStars({ value }: { value: number | null }) {
  const score = typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 5 ? value : null;
  return <span className={styles.stars} role="img" aria-label={score === null ? "Оценок пока нет" : `Оценка ${scores.format(score)} из 5`}>
    <span aria-hidden="true">★★★★★</span>
    <span aria-hidden="true" style={{ width: `${(score ?? 0) * 20}%` }}>★★★★★</span>
  </span>;
}

export function PublicReviews({ scope, id }: { scope: "services" | "performers"; id: number }) {
  const [page, setPage] = useState<string | null>(null);
  const load = useCallback((signal: AbortSignal) => servicesClient.reviews(scope, id, page, signal), [scope, id, page]);
  const { data, error, retry } = useApiResource(`${scope}:${id}:${page ?? ""}`, load);
  const heading = scope === "services" ? "Отзывы об услуге" : "Отзывы об исполнителе";
  useEffect(() => {
    if (data && window.location.hash === "#reviews") document.getElementById("reviews")?.scrollIntoView();
  }, [data]);
  return <section className={styles.panel} aria-label={heading} id="reviews">
    <header className={styles.summary}>
      <h2>{heading}{data && data.count > 0 && <span> · {data.count}</span>}</h2>
      {data?.rating.average != null && <div className={styles.score}>
        <strong>{scores.format(data.rating.average)}</strong>
        <ReviewStars value={data.rating.average} />
      </div>}
    </header>
    {!data ? <ApiState error={error} retry={retry} /> : !data.count ?
      <p className={styles.empty}>Пока нет отзывов. Оценку можно оставить в завершённом оплаченном заказе.</p> :
      <ol className={styles.list}>{data.results.map(review => (
        <li key={review.id}>
          <div className={styles.meta}>
            <ReviewStars value={review.rating} />
            <time dateTime={review.created_at}>{reviewDate.format(new Date(review.created_at))}</time>
          </div>
          {review.text && <p>{review.text}</p>}
          {review.service_available ?
            <Link href={`/service/${review.service_id}`} className={styles.service}>{review.service_title}</Link> :
            <span className={styles.archived}>{review.service_title} · Снято с публикации</span>}
        </li>
      ))}</ol>}
    {data && (data.previous || data.next) && <nav aria-label="Страницы отзывов" className="page-pagination">
      {data.previous && <button type="button" onClick={() => setPage(data.previous)}>Назад</button>}
      {data.next && <button type="button" onClick={() => setPage(data.next)}>Далее</button>}
    </nav>}
  </section>;
}
