"use client";

import { useState } from "react";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { staffClient, type StaffRefund } from "@/lib/api/staff";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { useWrite } from "@/features/live-commerce/useWrite";
import styles from "@/features/demo-workspace/admin.module.css";

const displayAmount = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB" });

function refundStatus(refund: StaffRefund) {
  if (refund.status === "approved") return refund.dispatched ? "Ожидает сверки с Альфой" : "Одобрен";
  return refund.status === "confirmed" ? "Подтверждён Альфой" : "Отменён";
}

function refundError(error: unknown) {
  if (error instanceof ApiError && error.status === 400 && error.payload && typeof error.payload === "object" &&
      "detail" in error.payload && typeof error.payload.detail === "string") return error.payload.detail;
  return apiErrorMessage(error);
}

export function OrderRefunds({ orderId }: { orderId: number }) {
  const refunds = useLiveResource(`staff-order-refunds:${orderId}`, signal => staffClient.orderRefunds(orderId, signal));
  const [ticket, setTicket] = useState("");
  const [amount, setAmount] = useState("");
  const write = useWrite(`approve-order-refund:${orderId}`);
  return <section className={styles.liveReceiptForm} aria-label="Возвраты по заказу">
    <h3>Возвраты по заказу</h3>
    <LiveState error={refunds.error} loading={refunds.loading} retry={refunds.reload} />
    {refunds.data && <>
      {refunds.data.results.map(refund => <RefundStatus key={refund.id} orderId={orderId} latest={refund} changed={refunds.reload} />)}
      {!refunds.data.results.length && <p>У заказа пока нет возвратов.</p>}
      {refunds.data.can_approve && <form className={styles.filters} onSubmit={async event => {
        event.preventDefault();
        const normalized = amount.trim().replace(",", ".");
        if (!/^[1-9][0-9]*$/.test(ticket) || !Number.isSafeInteger(Number(ticket)) ||
            !/^\d+(?:\.\d{1,2})?$/.test(normalized) || Number(normalized) <= 0) return;
        const outcome = await write.run(JSON.stringify([ticket, normalized]),
          (_, signal) => staffClient.approveRefund(orderId, Number(ticket), normalized, signal));
        if (outcome?.ok) { setTicket(""); setAmount(""); refunds.reload(); }
      }}>
        <label>Номер обращения<input inputMode="numeric" pattern="[1-9][0-9]*" value={ticket} required
          disabled={write.busy || write.unknown} onChange={event => setTicket(event.target.value)} /></label>
        <label>Сумма возврата, ₽<input inputMode="decimal" value={amount} required pattern="[0-9]+([.,][0-9]{1,2})?"
          disabled={write.busy || write.unknown} onChange={event => setAmount(event.target.value)} /></label>
        <button className={styles.outlineButton} type="submit" disabled={write.busy}>
          {write.unknown ? "Повторить одобрение" : "Одобрить возврат"}
        </button>
      </form>}
      {!!write.error && <p role="alert">{refundError(write.error)}</p>}
    </>}
  </section>;
}

function RefundStatus({ orderId, latest, changed }: { orderId: number; latest: StaffRefund; changed: () => void }) {
  const write = useWrite(`execute-order-refund:${latest.id}`);
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<StaffRefund>();
  const refund = latest.status === "approved" ? result ?? latest : latest;
  const reconcile = refund.dispatched;
  const amount = displayAmount.format(Number(refund.amount));
  return <div className={styles.staffChatReview}>
    <p><strong>{amount}</strong> · Обращение №{refund.ticket_id} · {refundStatus(refund)}</p>
    {refund.status === "approved" && <form className={styles.filters} onSubmit={async event => {
      event.preventDefault();
      if (!reconcile && !confirmed) return;
      const outcome = await write.run(String(refund.id), (_, signal) => staffClient.executeRefund(orderId, refund.id, signal));
      if (outcome?.ok) { setResult(outcome.value); setConfirmed(false); changed(); }
    }}>
      {!reconcile && <label className={styles.receiptConfirm}>
        <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={write.busy || write.unknown} />
        Подтверждаю возврат {amount} по исходной оплате
      </label>}
      <button type="submit" className={styles.outlineButton} disabled={write.busy || (!reconcile && !confirmed)}>
        {reconcile ? "Сверить с Альфой" : write.unknown ? "Повторить запрос возврата" : "Вернуть деньги через Альфу"}
      </button>
    </form>}
    {!!write.error && <p role="alert">{refundError(write.error)}</p>}
  </div>;
}
