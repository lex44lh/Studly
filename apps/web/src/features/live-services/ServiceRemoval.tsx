"use client";

import { useRef, useState } from "react";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { servicesClient, type OwnService } from "@/lib/api/services";
import { useWrite } from "@/features/live-commerce/useWrite";
import styles from "./own-services.module.css";

export function ServiceRemoval({ service, onRemoved, onConflict, disabled, unsaved }: {
  service: OwnService;
  onRemoved: () => void;
  onConflict: () => void;
  disabled?: boolean;
  unsaved?: boolean;
}) {
  const write = useWrite(`own-service:${service.id}`);
  const [attemptedAction, setAttemptedAction] = useState<"remove" | "archive" | null>(null);
  const attemptedRevision = useRef<number>(service.revision);
  const draft = service.status === "draft";
  const actions = service.available_actions ?? [];
  const canArchive = service.status === "published" && actions.includes("archive");
  const canDelete = (draft || service.status === "published" || service.status === "archived") && actions.includes("delete");

  async function remove(action: "remove" | "archive") {
    if (disabled || write.busy) return;
    if (!write.unknown) {
      const confirmation = action === "archive" ? "Снять услугу с публикации?" : draft
        ? "Удалить этот черновик?"
        : "Удалить услугу? Она исчезнет из каталога и списка ваших услуг. История заказов и переписки сохранится.";
      if (!window.confirm(unsaved ? `${confirmation} Несохранённые изменения будут потеряны.` : confirmation)) return;
      attemptedRevision.current = service.revision;
      setAttemptedAction(action);
    }
    const revision = attemptedRevision.current;
    const result = await write.run(`${action}:${revision}`, (key, signal) =>
      servicesClient[action](service.id, { revision, request_key: key }, signal));
    if (result?.ok) onRemoved();
    else if (result?.error instanceof ApiError && result.error.status === 409) onConflict();
  }

  if (!draft && !canArchive && !canDelete) return null;
  const disabledAction = Boolean(disabled || write.busy);
  return <div className={styles.removal}>
    {write.unknown && attemptedAction ? <button className="page-button-secondary" type="button" disabled={disabledAction}
      onClick={() => void remove(attemptedAction)}>Проверить и повторить</button> : <div className={styles.removalButtons}>
      {canArchive && <button className="page-button-secondary" type="button" disabled={disabledAction}
        onClick={() => void remove("archive")}>Снять с публикации</button>}
      {(draft || canDelete) && <button className="page-button-secondary" type="button" disabled={disabledAction || !canDelete}
        onClick={() => void remove("remove")}>{draft ? "Удалить черновик" : "Удалить услугу"}</button>}
    </div>}
    {draft && !canDelete && <p className="page-muted">Удаление сейчас недоступно.</p>}
    {!!write.error && <p role="alert">{apiErrorMessage(write.error)}</p>}
  </div>;
}
