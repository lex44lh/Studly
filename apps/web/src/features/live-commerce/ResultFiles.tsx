"use client";

import { useId, useRef, useState } from "react";
import { Icon } from "@/components/studly/Icon";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { fileSize, resultDownloadPath, resultFilesClient, resultSelectionProblem, type ResultFiles as ResultList } from "@/lib/api/result-files";
import { useWrite } from "./useWrite";
import styles from "./commerce.module.css";

function message(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 413) return "Файл превышает лимит загрузки.";
    if (error.status === 507) return "Хранилище заполнено. Попробуйте позже или обратитесь в поддержку.";
    if (error.payload && typeof error.payload === "object") {
      const { file, detail } = error.payload as { file?: string[]; detail?: string };
      if (Array.isArray(file) && typeof file[0] === "string") return file[0];
      if (typeof detail === "string" && error.status === 409) return detail;
    }
  }
  return apiErrorMessage(error);
}

export function OrderResultFiles({ orderId, buyer, published, inPerson, data, canEdit, disabled, refresh, setPending }: {
  orderId: number; buyer: boolean; published: boolean; inPerson: boolean; data: ResultList | undefined; canEdit: boolean; disabled: boolean;
  refresh: () => void; setPending: (pending: boolean) => void;
}) {
  const [pending, setQueue] = useState<File[]>([]);
  const [progress, setProgress] = useState<{ index: number; total: number } | null>(null);
  const [selectionError, setSelectionError] = useState("");
  const run = useRef(false);
  const control = useRef<HTMLInputElement>(null);
  const hint = useId();
  const write = useWrite(`result-files:${orderId}`);
  const edit = data?.can_upload && (inPerson || (canEdit && !buyer && !published));
  const blocked = disabled || Boolean(progress) || write.busy;
  const refreshAfter = () => { refresh(); setSelectionError(""); };

  function choose(files: FileList | null) {
    if (!data || !files?.length) return;
    const next = Array.from(files);
    const problem = resultSelectionProblem(next, data);
    setSelectionError(problem);
    setQueue(problem ? [] : next);
    setPending(!problem);
  }

  async function send() {
    if (run.current || !edit || blocked || !pending.length) return;
    run.current = true;
    setSelectionError("");
    const queue = pending.slice();
    try {
      for (const [index, file] of queue.entries()) {
        setProgress({ index: index + 1, total: queue.length });
        const outcome = await write.run(JSON.stringify([file.name, file.size, file.lastModified]),
          (key, signal) => resultFilesClient.upload(orderId, file, key, signal));
        if (!outcome?.ok) break;
        setQueue(remaining => remaining.slice(1));
        if (index + 1 === queue.length) setPending(false);
      }
    } finally { run.current = false; setProgress(null); refresh(); }
  }

  async function remove(id: string) {
    setSelectionError("");
    const result = await write.run(`remove:${id}`, (_, signal) => resultFilesClient.remove(orderId, id, signal));
    if (result?.ok || result?.ok === false && result.error instanceof ApiError && result.error.status === 404) refreshAfter();
  }

  return <div className={styles.resultFiles}>
    {data?.files.length ? <ul className={styles.resultFileList}>{data.files.map(file => <li key={file.id}>
      <Icon name="paperclip" size={18} />
      <div className={styles.resultFileInfo}><strong>{file.filename}</strong><small>
        {inPerson && file.uploader_role && (file.uploader_role === "buyer" ? "Получение · " : "Передача · ")}
        {fileSize(file.size)}</small></div>
      <a href={resultDownloadPath(orderId, file.id)} download={file.filename} className={styles.secondary} aria-label={`Скачать ${file.filename}`}>Скачать</a>
      {(file.can_delete ?? (!inPerson && edit)) && <button className={styles.resultRemove} type="button" disabled={blocked || pending.length > 0}
        aria-label={`Удалить ${file.filename}`} onClick={() => { void remove(file.id); }}><Icon name="close" size={18} /></button>}
    </li>)}</ul> : data && <p className={styles.muted}>{inPerson ? "Фото пока нет." : published ? "Исполнитель передал результат без приложенных файлов." :
      buyer ? "Здесь появятся файлы после сдачи работы." : "Работа пока без файлов."}</p>}
    {edit && <div className={styles.resultUpload}>
      <input ref={control} type="file" multiple hidden aria-label={inPerson ? "Фото личной передачи" : "Файлы результата"}
        accept={data.allowed_content_types?.join(",")} onChange={event => {
        choose(event.currentTarget.files);
        event.currentTarget.value = "";
      }} />
      <button className="page-button-secondary" type="button" disabled={blocked || write.unknown}
        aria-describedby={hint} onClick={() => control.current?.click()}><Icon name="paperclip" size={18} />{inPerson ? "Добавить фото" : "Добавить файлы"}</button>
      <p className={styles.muted} id={hint}>{data.allowed_content_types ? "JPEG, PNG или WebP." : "Любые форматы."} До {fileSize(data.max_file_size)} на файл, {fileSize(data.max_total_size)} на заказ и {data.max_files} файлов.</p>
    </div>}
    {!!pending.length && edit && <div className={styles.resultQueue}>
      <ul>{pending.map((file, i) => <li key={`${i}:${file.name}:${file.size}`}>{file.name} · {fileSize(file.size)}</li>)}</ul>
      <div className={styles.actions}>
        <button type="button" className="page-button-secondary" disabled={blocked}
          onClick={() => { void send(); }}>{write.unknown ? "Повторить загрузку" : inPerson ? "Загрузить фото" : "Загрузить файлы"}</button>
        <button type="button" className="page-button-secondary" disabled={blocked || write.unknown}
          onClick={() => { setQueue([]); setPending(false); }}>Убрать выбранные</button>
      </div>
    </div>}
    {progress && <p className={styles.resultProgress} role="status"><progress aria-label="Загрузка файла" /> Загружаем файл {progress.index} из {progress.total}. Не закрывайте страницу.</p>}
    {selectionError && <p className={styles.error} role="alert">{selectionError}</p>}
    {!!write.error && <p className={styles.error} role="alert">{message(write.error)}</p>}
  </div>;
}
