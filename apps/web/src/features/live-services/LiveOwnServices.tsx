"use client";

import { useState } from "react";
import Link from "next/link";
import { servicesClient, type OwnService } from "@/lib/api/services";
import { money } from "@/lib/api/catalog";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { useWrite } from "@/features/live-commerce/useWrite";
import { serviceStatus } from "./model";
import styles from "./own-services.module.css";

const pageSize = 12;

function ServiceActions({ service, reload }: { service: OwnService; reload: () => void }) {
  const write = useWrite(`own-service:${service.id}`);
  const [revision, setRevision] = useState<number>();
  const action = service.status === "draft" && service.available_actions?.includes("delete")
    ? "remove" : service.status === "published" && service.available_actions?.includes("archive") ? "archive" : null;
  if (!action) return null;
  const label = action === "remove" ? "Удалить черновик" : "Снять с публикации";

  async function change() {
    if (!action) return;
    if (!write.unknown && !window.confirm(action === "remove" ? "Удалить этот черновик?" : "Снять услугу с публикации? История заказов сохранится.")) return;
    const currentRevision = write.unknown ? revision : service.revision;
    if (currentRevision === undefined) return;
    setRevision(currentRevision);
    const result = await write.run(`${action}:${currentRevision}`, (key, signal) =>
      servicesClient[action](service.id, { revision: currentRevision, request_key: key }, signal));
    if (result && (result.ok || (result.error instanceof ApiError && result.error.status === 409))) reload();
  }

  return <div className={styles.rowActions}>
    <button className="page-button-secondary" type="button" disabled={write.busy} onClick={() => void change()}>
      {write.unknown ? "Проверить и повторить" : label}
    </button>
    {!!write.error && <p role="alert">{apiErrorMessage(write.error)}</p>}
  </div>;
}

function OwnServicesContent({ drafts }: { drafts: boolean }) {
  const [page, setPage] = useState(0);
  const resource = useLiveResource("own-services", servicesClient.myAll, 30000);
  const rows = resource.data?.filter(service => (service.status === "draft") === drafts);
  const maxPage = Math.max(0, Math.ceil((rows?.length ?? 0) / pageSize) - 1);
  const currentPage = Math.min(page, maxPage);
  const visible = rows?.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  return <>
    <header className={styles.header}>
      <h1 className="page-heading">{drafts ? "Черновики" : "Мои услуги"}</h1>
      <Link className="page-button" href="/create-service">Создать черновик</Link>
    </header>
    <nav className={styles.tabs} aria-label="Кабинет исполнителя">
      <Link href="/orders?role=performer">Мои заказы</Link>
      <Link href="/my-services" aria-current={drafts ? undefined : "page"}>Мои услуги</Link>
      <Link href="/my-services?view=drafts" aria-current={drafts ? "page" : undefined}>Черновики</Link>
    </nav>
    <section className={`page-panel ${styles.section}`} aria-label={drafts ? "Список черновиков" : "Список моих услуг"}>
      {!visible ? <LiveState error={resource.error} loading={resource.loading} retry={resource.reload} /> :
        visible.length ? <ul className={styles.services}>{visible.map(service => <li key={service.id}>
          <div className={styles.serviceTitle}>
            <Link href={`/create-service?id=${service.id}`}>{service.title || "Черновик без названия"}</Link>
            <span className={styles.status}>{serviceStatus[service.status]}</span>
          </div>
          <p className="page-muted">{money(service.price_amount, service.currency)} · {service.duration_days} дн.</p>
          {service.statistics && !drafts && <p className="page-muted">
            Просмотры: {service.statistics.unique_signed_in_views} · В избранном: {service.statistics.likes} · Клиенты в чате: {service.statistics.chat_customers}
          </p>}
          {service.reason && <p className="page-muted">{service.reason}</p>}
          {service.status === "published" && <Link className={styles.catalogLink} href={`/service/${service.id}`}>Посмотреть в каталоге</Link>}
          <ServiceActions service={service} reload={resource.reload} />
        </li>)}</ul> : <p>{drafts ? "Черновиков пока нет." : "У вас пока нет услуг вне черновиков."}</p>}
      {maxPage > 0 && <nav className={styles.rowActions} aria-label="Страницы списка">
        <button className="page-button-secondary" type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Назад</button>
        <span>{currentPage + 1} из {maxPage + 1}</span>
        <button className="page-button-secondary" type="button" disabled={currentPage === maxPage} onClick={() => setPage(currentPage + 1)}>Далее</button>
      </nav>}
    </section>
  </>;
}

export default function LiveOwnServices({ drafts = false }: { drafts?: boolean }) {
  return <LiveAccess><OwnServicesContent key={String(drafts)} drafts={drafts} /></LiveAccess>;
}
