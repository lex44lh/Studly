"use client";
import { useState } from "react";
import Link from "next/link";
import { servicesClient } from "@/lib/api/services";
import { money } from "@/lib/api/catalog";
import { pagePath } from "@/lib/api/client";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { serviceStatus } from "./model";
import styles from "./own-services.module.css";

function OwnServicesContent() {
  const [query, setQuery] = useState("");
  const resource = useLiveResource(`own-services:${query}`, signal => servicesClient.myList(query, signal), 15000);
  const page = resource.data;
  const create = <Link className="page-button" href="/create-service">Создать черновик</Link>;
  function navigate(url: string) { setQuery(pagePath(url, "my/services/", 2).split("?")[1] ?? ""); }

  return <section className={`page-panel ${styles.section}`} aria-labelledby="live-own-services-title">
    <h2 id="live-own-services-title">Объявления</h2>
    {!page ? <LiveState error={resource.error} loading={resource.loading} retry={resource.reload} /> : page.count === 0 ?
      <div className={styles.empty}><p>У вас пока нет услуг.</p>{create}</div> :
      <>
        <ul className={styles.services}>{page.results.map(service => <li key={service.id}>
          <div className={styles.serviceTitle}>
            <Link href={`/create-service?id=${service.id}`}>{service.title || "Черновик без названия"}</Link>
            <span className={styles.status}>{serviceStatus[service.status]}</span>
          </div>
          <p className="page-muted">{money(service.price_amount, service.currency)} · {service.duration_days} дн.</p>
          {service.reason && <p className="page-muted">{service.reason}</p>}
          {service.status === "published" && <Link href={`/service/${service.id}`}>Посмотреть в каталоге</Link>}
        </li>)}</ul>
        {(page.previous || page.next) && <nav className="page-pagination" aria-label="Страницы моих услуг">
          {page.previous && <button type="button" onClick={() => navigate(page.previous!)}>Назад</button>}
          {page.next && <button type="button" onClick={() => navigate(page.next!)}>Далее</button>}
        </nav>}
        {create}
      </>}
  </section>;
}
export default function LiveOwnServices() { return <LiveAccess><OwnServicesContent /></LiveAccess>; }
