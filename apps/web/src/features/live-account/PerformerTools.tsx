"use client";

import Link from "next/link";
import BackButton from "@/components/BackButton";
import { PageHeading } from "@/components/studly/PageHeading";
import { useAuth } from "@/context/AuthContext";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { accountClient } from "@/lib/api/account";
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
    if (!account.capabilities.performer || tool === "payouts") return { performer: account.capabilities.performer };
    const cabinet = await accountClient.cabinet("performer", signal);
    if (cabinet.account_id !== actor || cabinet.role !== "performer") throw new ApiError(502, null);
    return { performer: true, cabinet };
  }, tool === "statistics" ? 15000 : undefined);
  const data = resource.data;
  if (!data) return <LiveState loading={resource.loading} error={resource.error} retry={resource.reload} />;
  if (!data.performer) return <p className={styles.panel}>Раздел доступен исполнителям.</p>;
  if (tool === "payouts") return <section className={styles.panel}>
    <h2>Выплаты пока недоступны</h2>
  </section>;
  const cabinet = data.cabinet;
  if (!cabinet) return null;
  return <details className={styles.panel} open>
    <summary className={styles.disclosure}>Заказы исполнителя</summary>
    <div className={styles.stats}>
      <div><strong>{cabinet.orders.count}</strong><span>Всего заказов</span></div>
      {cabinet.statistics.completed_orders !== null &&
        <div><strong>{cabinet.statistics.completed_orders}</strong><span>Завершено</span></div>}
      {cabinet.statistics.rating !== null &&
        <div><strong>{cabinet.statistics.rating}</strong><span>Средняя оценка</span></div>}
    </div>
    <Link className={styles.textLink} href="/orders?role=performer">Открыть заказы</Link>
  </details>;
}
