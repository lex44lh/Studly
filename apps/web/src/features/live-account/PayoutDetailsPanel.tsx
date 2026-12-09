"use client";

import { useEffect, useRef, useState } from "react";
import { LiveState, useLiveResource } from "@/features/live/shared";
import { useWrite } from "@/features/live-commerce/useWrite";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { payoutDetailsClient, type PayoutDetailsInput } from "@/lib/api/payouts";
import styles from "@/features/demo-workspace/account.module.css";

export function PayoutDetailsPanel() {
  const panel = useRef<HTMLDetailsElement>(null);
  const resource = useLiveResource("performer-payout-details", payoutDetailsClient.get);
  const [draft, setDraft] = useState<PayoutDetailsInput | null>(null);
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof payoutDetailsClient.get>> | null>(null);
  const write = useWrite("performer-payout-details");

  useEffect(() => {
    const openFromLink = () => {
      if (panel.current && location.hash === "#payout-details") {
        panel.current.open = true;
        panel.current.scrollIntoView({ block: "nearest" });
      }
    };
    openFromLink();
    window.addEventListener("hashchange", openFromLink);
    return () => window.removeEventListener("hashchange", openFromLink);
  }, [resource.data]);

  if (resource.error instanceof ApiError && [403, 404, 405].includes(resource.error.status)) return null;
  const details = saved?.details ?? resource.data?.details;
  return <details className={styles.panel} id="payout-details" ref={panel}>
    <summary className={styles.disclosure}>Реквизиты для выплат</summary>
    {!resource.data ? <LiveState error={resource.error} loading={resource.loading} retry={resource.reload} /> :
      draft ? <form className={`${styles.profileForm} ${styles.payoutForm}`} autoComplete="off" onSubmit={async event => {
        event.preventDefault();
        const result = await write.run("save", (_key, signal) =>
          payoutDetailsClient.save({ ...draft, recipient_name: draft.recipient_name.trim() }, signal));
        if (result?.ok) {
          setSaved(result.value);
          setDraft(null);
        }
      }}>
        <fieldset className={styles.fieldset} disabled={write.busy || write.unknown}>
          <label className={styles.field}><span>ФИО получателя</span><input value={draft.recipient_name} required maxLength={120}
            onChange={event => setDraft({ ...draft, recipient_name: event.target.value })} /></label>
          <label className={styles.field}><span>Номер банковского счёта</span><input value={draft.account_number} required
            inputMode="numeric" pattern="[0-9]{20}" maxLength={20} title="20 цифр"
            onChange={event => setDraft({ ...draft, account_number: event.target.value })} /></label>
          <label className={styles.field}><span>БИК</span><input value={draft.bik} required inputMode="numeric"
            pattern="[0-9]{9}" maxLength={9} title="9 цифр" onChange={event => setDraft({ ...draft, bik: event.target.value })} /></label>
        </fieldset>
        <a className={styles.textLink} href="/help#payout-details">Где найти номер счёта и БИК</a>
        <div className={styles.payoutActions}>
          <button type="submit" className={styles.primary} disabled={write.busy || !draft.recipient_name.trim()}>
            {write.unknown ? "Повторить сохранение" : "Сохранить реквизиты"}
          </button>
          <button type="button" className={styles.secondary} disabled={write.busy || write.unknown}
            onClick={() => setDraft(null)}>Отмена</button>
        </div>
        {!!write.error && <p className={styles.error} role="alert">{write.error instanceof ApiError && write.error.status === 409
          ? "Дождитесь обработки текущей заявки, чтобы изменить реквизиты." : apiErrorMessage(write.error)}</p>}
      </form> : <div className={styles.payoutDetails}>
        {details && <p>{details.recipient_name} · счёт {details.masked_account} · БИК {details.bik}</p>}
        {saved && <p className={styles.success} role="status">Реквизиты сохранены.</p>}
        <button type="button" className={styles.secondary} onClick={() => {
          setDraft({ recipient_name: details?.recipient_name ?? "", account_number: "", bik: details?.bik ?? "" });
        }}>{details ? "Изменить реквизиты" : "Добавить реквизиты"}</button>
      </div>}
  </details>;
}
