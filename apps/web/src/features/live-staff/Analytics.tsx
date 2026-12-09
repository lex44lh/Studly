"use client";

import { useState, type ReactNode } from "react";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { activityMetrics, staffClient, type AnalyticsDays } from "@/lib/api/staff";
import styles from "@/features/demo-workspace/admin.module.css";

const formatter = new Intl.NumberFormat("ru-RU");
const dateLabel = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeZone: "UTC" });
const labels = { users: "Регистрации", orders: "Новые заказы", messages: "Сообщения", tickets: "Обращения" };
const periods: AnalyticsDays[] = [7, 30, 90];

export function Analytics({ detailed, open, sections }: { detailed: boolean; open: (section: string) => void; sections: string[] }) {
  const [days, setDays] = useState<AnalyticsDays>(30);
  const analytics = useLiveResource(`staff-analytics:${days}`, signal => staffClient.analytics(days, signal));
  const data = analytics.data;
  function queue(section: string, label: ReactNode) {
    return sections.includes(section) ? <button type="button" onClick={() => open(section)}>{label}</button> : <p>{label}</p>;
  }
  return <section className={styles.panel} aria-labelledby="activity-title">
    <div className={styles.topbar}>
      <h2 id="activity-title">{detailed ? "Активность платформы" : "Сводка за 30 дней"}</h2>
      {detailed && <div className={styles.filters}>
        <label>Период<select value={days} onChange={event => {
          const selected = periods.find(period => period === Number(event.target.value));
          if (selected) setDays(selected);
        }}>{periods.map(period => <option key={period} value={period}>{period} дней</option>)}</select></label>
        <button type="button" className={styles.outlineButton} onClick={analytics.reload}>Обновить</button>
      </div>}
    </div>
    <LiveState error={analytics.error} loading={analytics.loading} retry={analytics.reload} />
    {data && <>
      <dl className={styles.liveMetrics}>
        {activityMetrics.map(key => <div key={key}><dt>{labels[key]}</dt><dd>{formatter.format(data.totals[key])}</dd></div>)}
        <div><dt>Из новых заказов оплачено</dt><dd>{formatter.format(data.totals.captured_orders)}</dd></div>
      </dl>
      {detailed && <>
        <p className={styles.note}>Дни по Москве. Учитываются подтверждённые оплаты, включая заказы с последующим возвратом.</p>
        <div className={styles.liveTable} tabIndex={0} role="region" aria-label="Активность по дням">
          <table><thead><tr><th scope="col">Дата</th>{activityMetrics.map(key => <th key={key} scope="col">{labels[key]}</th>)}</tr></thead>
            <tbody>{[...data.series].reverse().map(row => <tr key={row.date}><th scope="row">{dateLabel.format(new Date(row.date))}</th>
              {activityMetrics.map(key => <td key={key}>{formatter.format(row[key])}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </>}
      <h3>Требуют внимания сейчас</h3>
      <div className={styles.quickActions}>
        {queue("profiles", <>Профили на проверке · {data.queues.performers}</>)}
        {queue("services", <>Услуги на проверке · {data.queues.services}</>)}
        {queue("disputes", <>Открытые обращения · {data.queues.support}</>)}
        {!detailed && <button type="button" onClick={() => open("analytics")}>Динамика по дням</button>}
      </div>
    </>}
  </section>;
}
