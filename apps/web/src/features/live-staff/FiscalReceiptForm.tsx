"use client";

import { useState } from "react";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { staffClient } from "@/lib/api/staff";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { useWrite } from "@/features/live-commerce/useWrite";
import styles from "@/features/demo-workspace/admin.module.css";

export function FiscalReceiptForm({ id, total }: { id: number; total: string }) {
  const status = useLiveResource(`fiscal-receipt:${id}`, signal => staffClient.fiscalReceipt(id, signal));
  const [fields, setFields] = useState({ fiscal_drive: "", fiscal_document: "", fiscal_sign: "", issued_at: "" });
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState(false);
  const write = useWrite(`publish-fiscal-receipt:${id}`);
  const disabled = write.busy || write.unknown;
  const error = write.error instanceof ApiError && write.error.status === 400
    ? "Проверьте фискальные номера, дату и сумму. Чек должен относиться к этой оплате."
    : apiErrorMessage(write.error);
  return <div className={styles.liveReceiptForm}>
    <h3>Фискальный чек</h3>
    <LiveState error={status.error} loading={status.loading} retry={status.reload} />
    {(status.data?.receipt || result) ? <p role="status">Чек опубликован и доступен заказчику.</p>
      : status.data?.can_publish ? <form className={styles.filters} onSubmit={async event => {
        event.preventDefault();
        const receipt = { ...fields, issued_at: `${fields.issued_at}:00+03:00`, amount: total };
        const saved = await write.run(JSON.stringify(receipt), (_, signal) => staffClient.publishFiscalReceipt(id, receipt, signal));
        if (saved?.ok) { setResult(true); status.reload(); }
      }}>
        <p>Введите реквизиты чека, выпущенного кассой по этому платежу на {total} ₽.</p>
        {([["fiscal_drive", "Номер ФН", 16], ["fiscal_document", "Номер ФД", 10], ["fiscal_sign", "Фискальный признак", 10]] as const).map(([key, label, length]) =>
          <label key={key}>{label}<input type="text" inputMode="numeric" pattern={key === "fiscal_drive" ? "[0-9]{16}" : "[0-9]{1,10}"} maxLength={length}
            value={fields[key]} disabled={disabled} onChange={event => setFields({ ...fields, [key]: event.target.value })} required /></label>)}
        <label>Дата и время из чека (МСК)<input type="datetime-local" value={fields.issued_at} disabled={disabled}
          onChange={event => setFields({ ...fields, issued_at: event.target.value })} required /></label>
        <label className={styles.receiptConfirm}><input type="checkbox" checked={confirmed} disabled={disabled}
          onChange={event => setConfirmed(event.target.checked)} required />Сверил реквизиты с кассой</label>
        <button type="submit" className={styles.outlineButton} disabled={!confirmed || write.busy}>{write.unknown ? "Повторить публикацию" : "Опубликовать чек"}</button>
        {!!write.error && <p role="alert">{error}</p>}
      </form> : status.data && <p>Чек можно опубликовать после подтверждения платежа банком.</p>}
  </div>;
}
