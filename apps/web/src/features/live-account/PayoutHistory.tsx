"use client";

import Link from "next/link";
import { useState } from "react";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { useWrite } from "@/features/live-commerce/useWrite";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { payoutsClient } from "@/lib/api/payouts";
import styles from "@/features/demo-workspace/account.module.css";

const formatMoney = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" });
const formatDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" });
const labels = {
  requested: "Ожидает обработки", processing: "В обработке", paid: "Выплачено",
  failed: "Требуется уточнение", cancelled: "Отменено",
};

export function PayoutHistory({ summary, reload }: {
  summary: Awaited<ReturnType<typeof payoutsClient.summary>>;
  reload: () => void;
}) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const history = useLiveResource(cursor ?? "payout-history", signal => payoutsClient.history(cursor, signal), 12000);
  const details = useLiveResource(summary.details_enabled ? "performer-payout-details" : null, payoutsClient.details);
  const write = useWrite("performer-payout");
  const sandbox = summary.mode === "sandbox";
  const canRequest = sandbox || (summary.mode === "manual" && summary.requests_enabled === true);
  const value = amount.trim().replace(",", ".");
  const valid = /^\d{1,12}(?:\.\d{1,2})?$/.test(value) && Number(value) > 0;
  const page = history.data;
  return <section className={styles.panel} aria-label="История заявок на выплаты">
    {sandbox && <p className={styles.hint}>Тестовые выплаты</p>}
    {summary.details_enabled && details.data?.details === null && <Link className={styles.textLink}
      href="/profile?role=performer#payout-details">Добавить реквизиты</Link>}
    {summary.balance && <dl className={styles.payoutHistory}>
      <div><dt>Доступно к выплате</dt><dd>{formatMoney.format(Number(summary.balance.available))}</dd></div>
      {Number(summary.balance.held) > 0 && <div><dt>В ожидании</dt><dd>{formatMoney.format(Number(summary.balance.held))}</dd></div>}
      {Number(summary.balance.reserved) > 0 && <div><dt>В обработке</dt><dd>{formatMoney.format(Number(summary.balance.reserved))}</dd></div>}
    </dl>}
    {canRequest && <form className={styles.profileForm} onSubmit={async event => {
      event.preventDefault();
      if (!valid) return;
      const result = await write.run(value, (key, signal) => payoutsClient.request(value, key, signal));
      if (result?.ok) {
        setAmount("");
        setCursor(null);
        history.reload();
        reload();
      }
    }}>
      <label className={styles.field}><span>Сумма в рублях</span><input inputMode="decimal" value={amount}
        disabled={write.busy || write.unknown} onChange={event => setAmount(event.target.value)} /></label>
      <button className={styles.primary} type="submit" disabled={!valid || write.busy}>
        {write.unknown ? "Повторить отправку" : sandbox ? "Создать тестовую заявку" : "Подать заявку"}
      </button>
      {!!write.error && <p className={styles.error} role="alert">{write.error instanceof ApiError && write.error.status === 409
        ? "Проверьте доступную сумму и реквизиты." : apiErrorMessage(write.error)}</p>}
    </form>}
    {!page ? <LiveState error={history.error} loading={history.loading} retry={history.reload} /> :
      page.results.length ? <ul className={styles.payoutHistory}>{page.results.map(payout => <li key={payout.id}>
        <strong>{formatMoney.format(Number(payout.amount))}</strong>
        <span>{labels[payout.status]}</span><time dateTime={payout.updated_at}>{formatDate.format(new Date(payout.updated_at))}</time>
      </li>)}</ul> : <p>Истории заявок пока нет.</p>}
    {(page?.next || page?.previous) && <nav className={styles.payoutActions} aria-label="Страницы выплат">
      {page.previous && <button className={styles.secondary} type="button" onClick={() => setCursor(page.previous)}>Назад</button>}
      {page.next && <button className={styles.secondary} type="button" onClick={() => setCursor(page.next)}>Далее</button>}
    </nav>}
  </section>;
}
