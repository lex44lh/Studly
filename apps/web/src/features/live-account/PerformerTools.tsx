"use client";

import Link from "next/link";
import BackButton from "@/components/BackButton";
import { PageHeading } from "@/components/studly/PageHeading";
import { useAuth } from "@/context/AuthContext";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { accountClient } from "@/lib/api/account";
import { payoutsClient } from "@/lib/api/payouts";
import { OrderActivity } from "./OrderActivity";
import { PerformerPayouts } from "./PerformerPayouts";
import { ApiError } from "@/lib/api/client";
import styles from "@/features/demo-workspace/account.module.css";

type PerformerTool = "statistics" | "payouts";

export function PerformerTools({ tool }: { tool: PerformerTool }) {
  return <div className={styles.page}><BackButton />
    <PageHeading title={tool === "statistics" ? "Статистика" : "Выплаты"} />
    <LiveAccess><PerformerToolContent tool={tool} /></LiveAccess>
  </div>;
}

function PerformerToolContent({ tool }: { tool: PerformerTool }) {
  const { state } = useAuth();
  const actor = state.user!.id;
  const resource = useLiveResource(`performer-tools:${tool}`, async signal => {
    const account = await accountClient.account(signal);
    if (account.id !== actor) throw new ApiError(502, null);
    if (!account.capabilities.performer) return { performer: false };
    if (tool === "payouts") return { performer: true, summary: await payoutsClient.summary(actor, signal) };
    const cabinet = await accountClient.cabinet("performer", signal);
    if (cabinet.account_id !== actor || cabinet.role !== "performer") throw new ApiError(502, null);
    return { performer: true, cabinet };
  }, tool === "statistics" ? 15000 : undefined);
  const data = resource.data;
  if (!data) return <LiveState loading={resource.loading} error={resource.error} retry={resource.reload} />;
  if (!data.performer) return <p className={styles.panel}>Раздел доступен исполнителям.</p>;
  if (tool === "payouts") return <PerformerPayouts summary={data.summary} reload={resource.reload} />;
  const cabinet = data.cabinet;
  if (!cabinet) return null;
  return <div className={styles.sections}><details className={styles.panel} open>
    <summary className={styles.disclosure}>Заказы исполнителя</summary>
    <div className={styles.stats}>
      <div><strong>{cabinet.orders.count}</strong><span>Всего заказов</span></div>
      {cabinet.statistics.completed_orders !== null &&
        <div><strong>{cabinet.statistics.completed_orders}</strong><span>Завершено</span></div>}
      {typeof cabinet.statistics.customer_contacts === "number" &&
        <div><strong>{cabinet.statistics.customer_contacts}</strong><span>Клиенты в чатах</span></div>}
      {cabinet.statistics.review_count != null &&
        <div><strong>{cabinet.statistics.review_count}</strong><span>Отзывы</span></div>}
      {cabinet.statistics.rating !== null &&
        <div><strong>{cabinet.statistics.rating}</strong><span>Средняя оценка</span></div>}
    </div>
    <Link className={styles.textLink} href="/orders?role=performer">Открыть заказы</Link>
  </details><OrderActivity viewer={actor} /></div>;
}
