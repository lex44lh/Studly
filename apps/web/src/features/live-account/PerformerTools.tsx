"use client";

import Link from "next/link";
import BackButton from "@/components/BackButton";
import { PageHeading } from "@/components/studly/PageHeading";
import { useAuth } from "@/context/AuthContext";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { accountClient } from "@/lib/api/account";
import { payoutsClient } from "@/lib/api/payouts";
import { servicesClient } from "@/lib/api/services";
import { money } from "@/lib/api/catalog";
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
    const [cabinet, pay, services] = await Promise.all([
      accountClient.cabinet("performer", signal),
      payoutsClient.summary(actor, signal).catch(() => undefined),
      servicesClient.myAll(signal).catch(() => undefined),
    ]);
    const active = services?.filter(service => service.status !== "draft");
    const views = active?.every(service => service.statistics) ?
      active.reduce((sum, service) => sum + service.statistics!.unique_signed_in_views, 0) : undefined;
    const earned = pay?.mode === "manual" && pay.balance ? money(pay.balance.accrued, pay.currency) : undefined;
    if (cabinet.account_id !== actor || cabinet.role !== "performer") throw new ApiError(502, null);
    return { performer: true, cabinet, earned, views };
  }, tool === "statistics" ? 15000 : undefined);
  const data = resource.data;
  if (!data) return <LiveState loading={resource.loading} error={resource.error} retry={resource.reload} />;
  if (!data.performer) return <p className={styles.panel}>Раздел доступен исполнителям.</p>;
  if (tool === "payouts") return <PerformerPayouts summary={data.summary} reload={resource.reload} />;
  const cabinet = data.cabinet;
  if (!cabinet) return null;
  return <section className={styles.panel} aria-labelledby="performer-stats-title">
    <h2 id="performer-stats-title">Показатели исполнителя</h2>
    <div className={styles.stats}>
      <div><strong>{data.earned ?? "—"}</strong><span>Начисленный доход</span></div>
      <div><strong>{cabinet.orders.count}</strong><span>Всего заказов</span></div>
      <div><strong>{cabinet.statistics.completed_orders ?? "—"}</strong><span>Завершено</span></div>
      <div><strong>{data.views ?? "—"}</strong><span>Просмотры услуг</span></div>
    </div>
    <Link className={styles.textLink} href="/orders?role=performer">Открыть заказы</Link>
  </section>;
}
