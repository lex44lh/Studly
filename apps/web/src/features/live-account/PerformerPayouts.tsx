"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { payoutsClient, payoutDetailsClient, type PayoutRequest, type PayoutSummary } from "@/lib/api/payouts";
import { useWrite } from "@/features/live-commerce/useWrite";
import { LiveState, useLiveResource } from "@/features/live/shared";
import styles from "@/features/demo-workspace/account.module.css";

const statusLabels: Record<PayoutRequest["status"], string> = {
  requested: "Заявка создана",
  processing: "В обработке",
  paid: "Выполнена",
  failed: "Отклонена",
  cancelled: "Отменена",
};
const rubles = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" });
const calendar = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });

export function PerformerPayouts({ summary, reload }: { summary?: PayoutSummary; reload: () => void }) {
  if (summary && summary.mode !== "unavailable") return <PayoutsWorkspace summary={summary} reload={reload} />;
  return <section className={styles.panel}>
    <h2>Выплаты пока недоступны</h2>
  </section>;
}

function PayoutsWorkspace({ summary, reload }: {
  summary: Exclude<PayoutSummary, { mode: "unavailable" }>;
  reload: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [page, setPage] = useState<string | null>(null);
  const history = useLiveResource(page ?? "payout-history", signal => payoutsClient.history(page, signal), 12000);
  const write = useWrite("performer-payout");
  const details = useLiveResource(summary.details_enabled ? "performer-payout-details" : null, payoutDetailsClient.get);
  const items = history.data;
  const value = amount.trim().replace(",", ".");
  const valid = /^\d{1,12}(?:\.\d{1,2})?$/.test(value) && Number(value) > 0;
  const { balance } = summary;
  const sandbox = summary.mode === "sandbox";
  const requestable = sandbox || summary.requests_enabled;

  return <section className={styles.panel}>
    {sandbox && <p className={styles.hint}>Тестовые выплаты</p>}
    {summary.details_enabled && details.data?.details === null && <Link href="/profile?role=performer#payout-details" className={styles.textLink}>Добавить реквизиты</Link>}
    {balance && <dl className={styles.payoutHistory}>
      <div><dt>Начислено</dt><dd>{rubles.format(Number(balance.accrued))}</dd></div>
      <div><dt>В ожидании</dt><dd>{rubles.format(Number(balance.held))}</dd></div>
      <div><dt>Доступно</dt><dd>{rubles.format(Number(balance.available))}</dd></div>
      <div><dt>Зарезервировано</dt><dd>{rubles.format(Number(balance.reserved))}</dd></div>
    </dl>}
    {requestable && <form className={styles.profileForm} onSubmit={async event => {
      event.preventDefault();
      if (!valid) return;
      const result = await write.run(value, (key, signal) => payoutsClient.request(value, key, signal));
      if (result?.ok) {
        setAmount("");
        setPage(null);
        history.reload();
        reload();
      }
    }}>
      <label className={styles.field}>Сумма в рублях <input value={amount} inputMode="decimal" disabled={write.busy || write.unknown}
        onChange={event => setAmount(event.target.value)} /></label>
      <button type="submit" className="page-button" disabled={write.busy || !valid}>
        {write.unknown ? "Проверить и повторить" : sandbox ? "Создать тестовую заявку" : "Подать заявку"}
      </button>
      {!!write.error && <p role="alert">
        {write.error instanceof ApiError && write.error.status === 409 ? "Проверьте доступную сумму и повторите." : apiErrorMessage(write.error)}
      </p>}
    </form>}
    <LiveState error={history.error} loading={history.loading} retry={history.reload} />
    {items && (items.results.length ? <ul className={styles.payoutHistory} aria-label="История заявок на выплаты">{items.results.map(item => <li key={item.id}>
      №{item.id} · {rubles.format(Number(item.amount))} · {statusLabels[item.status]} · {calendar.format(new Date(item.created_at))}
    </li>)}</ul> : <p>Истории заявок пока нет.</p>)}
    {items && (items.previous || items.next) && <nav className={styles.payoutActions} aria-label="Страницы истории выплат">
      {items.previous && <button className={styles.secondary} type="button" onClick={() => setPage(items.previous)}>Назад</button>}
      {items.next && <button className={styles.secondary} type="button" onClick={() => setPage(items.next)}>Далее</button>}
    </nav>}
  </section>;
}
