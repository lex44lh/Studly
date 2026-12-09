"use client";

import { useState } from "react";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { commerceClient } from "@/lib/api/commerce";
import { ApiError } from "@/lib/api/client";
import styles from "@/features/demo-workspace/account.module.css";

const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" });
const dayLabel = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "Europe/Moscow" });

async function loadActivity(viewer: number, days: number, signal: AbortSignal) {
  const now = new Date();
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - days + index + 1);
    return { day: dayFormat.format(date), label: dayLabel.format(date), orders: 0 };
  });
  const result = new Map(buckets.map(bucket => [bucket.day, bucket]));
  const cursors = new Set<string>();
  const seen = new Set<number>();
  let cursor: string | undefined;
  do {
    const key = cursor ?? "first";
    if (cursors.has(key)) throw new ApiError(502, null);
    cursors.add(key);
    const page = await commerceClient.orders("performer", cursor, signal);
    for (const order of page.results) {
      if (order.performer.id !== viewer) throw new ApiError(502, null);
      if (seen.has(order.id)) continue;
      seen.add(order.id);
      const bucket = result.get(dayFormat.format(new Date(order.created_at)));
      if (bucket) bucket.orders++;
    }
    cursor = page.next ?? undefined;
  } while (cursor);
  return buckets;
}

export function OrderActivity({ viewer }: { viewer: number }) {
  const [days, setDays] = useState(7);
  const resource = useLiveResource(`performer-orders-trend:${days}`, signal => loadActivity(viewer, days, signal));
  const rows = resource.data;
  const max = Math.max(1, ...(rows?.map(row => row.orders) ?? []));
  return <section className={styles.panel}>
    <header className={styles.activityHeader}>
      <h2>Новые заказы</h2>
      <div className={styles.roleSwitch} aria-label="Период графика">
        {[7, 30].map(period => <button key={period} type="button" aria-pressed={days === period}
          onClick={() => setDays(period)}>{period} дней</button>)}
      </div>
    </header>
    {!rows ? <LiveState loading={resource.loading} error={resource.error} retry={resource.reload} /> :
      rows.some(row => row.orders) ? <>
        <ol className={styles.activityBars} aria-label="Новые заказы по дням">
          {rows.map(row => <li key={row.day} title={`${row.label}: ${row.orders}`}>
            <span className="sr-only">{row.label}: {row.orders}</span>
            <span aria-hidden="true" style={{ blockSize: `${row.orders / max * 100}%` }} />
          </li>)}
        </ol>
        <div className={styles.activityAxis} aria-hidden="true"><span>{rows[0].label}</span><span>{rows.at(-1)?.label}</span></div>
      </> : <p className={styles.hint}>За этот период новых заказов нет.</p>}
  </section>;
}
