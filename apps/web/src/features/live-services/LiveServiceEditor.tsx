"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { catalogSubjects } from "@/lib/catalog/taxonomy";
import { deliveryLabels, isDeliveryMethod } from "@/lib/catalog/delivery";
import { CampusServiceCard } from "@/components/studly/CampusServiceCard";
import BackButton from "@/components/BackButton";
import { PageHeading } from "@/components/studly/PageHeading";
import { accountClient, type PortfolioExample } from "@/lib/api/account";
import { servicesClient, type CatalogTerm, type OwnService, type ServiceDraftInput } from "@/lib/api/services";
import { ApiError, apiErrorMessage, apiRequest, requestKey } from "@/lib/api/client";
import { captureIdentity, createIdentityController } from "@/lib/api/session";
import { telegramRegistrationEnabled } from "@/lib/data-mode";
import { LiveAccess, LiveState, useLiveResource } from "@/features/live/shared";
import { ServiceCoverEditor } from "./ServiceCoverEditor";
import { ServiceRemoval } from "./ServiceRemoval";
import { draftFields, serviceForm, serviceStatus, type ServiceForm } from "./model";
import styles from "@/features/demo-workspace/commerce.module.css";

async function allExamples(signal: AbortSignal) {
  const examples: PortfolioExample[] = [], seen = new Set<string>();
  let next: string | undefined;
  do {
    const key = next ?? "first";
    if (seen.has(key)) throw new ApiError(502, null);
    seen.add(key);
    const page = await accountClient.portfolio(signal, next);
    examples.push(...page.results);
    next = page.next ?? undefined;
  } while (next);
  return examples;
}

type Intent = { phase: "save" | "submit"; publish: boolean; id?: number; input: ServiceDraftInput };

export function EditorForm({ initial, examples, reload, ownerId, seller = "", subjects = [], helpTypes = [] }: {
  initial?: OwnService; examples: PortfolioExample[]; reload: () => void; ownerId: number; seller?: string;
  subjects?: CatalogTerm[]; helpTypes?: CatalogTerm[];
}) {
  const router = useRouter();
  const [identity] = useState(() => captureIdentity(ownerId));
  const [service, setService] = useState(initial);
  const [form, setForm] = useState<ServiceForm>(() => serviceForm(initial));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [uncertain, setUncertain] = useState(false);
  const [notice, setNotice] = useState("");
  const [validation, setValidation] = useState("");
  const preview = useRef<HTMLDialogElement>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const choices = [...new Set([...subjects.map(term => term.name), ...catalogSubjects])];
  const legacySubject = form.category && !choices.includes(form.category);
  const saving = useRef(false);
  const lifetime = useRef<AbortController | null>(null);
  const intention = useRef<Intent | null>(null);
  useEffect(() => {
    const controller = createIdentityController(identity); lifetime.current = controller;
    return () => { controller.abort(); lifetime.current = null; };
  }, [identity]);
  const patch = (value: Partial<ServiceForm>) => {
    setForm(previous => ({ ...previous, ...value })); setDirty(true); setValidation(""); setNotice("");
  };
  const conflict = error instanceof ApiError && error.status === 409;
  const canSubmit = !service || ["draft", "rejected", "changes"].includes(service.status);
  async function mutate(publish: boolean) {
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted || saving.current || conflict ||
        (uncertain && intention.current?.publish !== publish) || (!uncertain && publish && !canSubmit)) return;
    saving.current = true;
    setBusy(true);
    setError(undefined);
    setValidation("");
    setNotice("");
    const creating = !service;
    try {
      if (!uncertain) {
        const saveFirst = !publish || !service || dirty;
        if (saveFirst) {
          const fields = { ...draftFields(form),
            subject_id: subjects.find(term => term.name === form.category)?.id ?? null,
          };
          if (publish && (!fields.title || !fields.category || !fields.description ||
              !Number(fields.price_amount) || !fields.included?.length || !fields.portfolio_example_ids?.length)) {
            throw new Error("Заполните данные услуги, укажите цену, состав и выберите пример работы.");
          }
          intention.current = { phase: "save", publish, id: service?.id,
            input: { ...fields, revision: service?.revision ?? 0, request_key: requestKey() } };
        } else {
          intention.current = { phase: "submit", publish, id: service.id,
            input: { revision: service.revision, request_key: requestKey() } };
        }
      }
      let pending = intention.current;
      if (!pending) return;
      let saved: OwnService | undefined;
      if (pending.phase === "save") {
        saved = pending.id === undefined
          ? await servicesClient.create(pending.input, controller.signal)
          : await servicesClient.patch(pending.id, pending.input, controller.signal);
        if (controller.signal.aborted) return;
        setService(saved);
        if (pending.input.delivery_method === "in_person" && saved.delivery_method !== "in_person") {
          throw new Error("Сервер пока не сохранил способ передачи «При личной встрече».");
        }
        setForm(serviceForm(saved));
        setDirty(false);
        if (pending.publish) {
          pending = { phase: "submit", publish: true, id: saved.id,
            input: { revision: saved.revision, request_key: requestKey() } };
          intention.current = pending;
        }
      }
      if (pending.phase === "submit" && pending.id !== undefined) {
        saved = await servicesClient.submit(pending.id, pending.input, controller.signal);
        if (controller.signal.aborted) return;
        setService(saved);
        setForm(serviceForm(saved));
        setDirty(false);
      }
      intention.current = null;
      setUncertain(false);
      setNotice(publish ? "Услуга отправлена на модерацию." : "Черновик сохранён.");
      if (creating && saved) router.replace(`/create-service?id=${saved.id}`);
    } catch (cause) {
      if (!controller.signal.aborted) {
        if (cause instanceof ApiError) {
          setError(cause);
          const unknown = cause.status === 0 || cause.status >= 500;
          setUncertain(unknown);
          if (!unknown) intention.current = null;
        } else setValidation(cause instanceof Error ? cause.message : "Проверьте поля услуги.");
      }
    } finally {
      saving.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <div className={styles.editorStandalone}><section className={`${styles.panel} ${styles.editorPanel}`} aria-labelledby="live-composer-title">
    <h2 id="live-composer-title">{service ? "Данные услуги" : "Новая услуга"}</h2>
    {service && <p className={styles.badge}>{serviceStatus[service.status]}</p>}
    {service?.reason && <p className={styles.note}>Причина решения: {service.reason}</p>}
    {service?.status === "published" && <p className={styles.note}>После сохранения изменений опубликованная услуга повторно проходит модерацию.</p>}
    <fieldset className={styles.stack} disabled={busy || conflict || uncertain} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <label className={styles.field}>Название услуги<input className={styles.input} value={form.title} maxLength={200} onChange={event => patch({ title: event.target.value })} /></label>
      <div className={styles.field}><label htmlFor="live-service-subject">Предмет</label><select id="live-service-subject" className={styles.select} value={form.category} onChange={event => patch({ category: event.target.value })}>
        <option value="">Выберите предмет</option>
        {legacySubject && <option value={form.category}>{form.category} · прежняя категория</option>}
        {choices.map(subject => <option key={subject} value={subject}>{subject}</option>)}
      </select></div>
      <label className={styles.field}>Вид помощи
        <select className={styles.select} value={form.helpType} onChange={event => patch({ helpType: event.target.value })}>
          <option value="">Не указан</option>
          {helpTypes.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}
        </select>
      </label>
      <label className={styles.field}>Способ передачи
        <select className={styles.select} value={form.deliveryMethod} onChange={event => {
          const value = event.target.value;
          if (isDeliveryMethod(value)) patch({ deliveryMethod: value });
        }}>
          {Object.entries(deliveryLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
      <label className={styles.field}>Описание<textarea className={styles.textarea} value={form.description} maxLength={10000} onChange={event => patch({ description: event.target.value })} /></label>
      <label className={styles.field}>Что входит в услугу<textarea className={styles.textarea} value={form.included} placeholder="Каждый пункт с новой строки" onChange={event => patch({ included: event.target.value })} /></label>
      <div className={styles.two}><label className={styles.field}>Цена, ₽<input className={styles.input} inputMode="decimal" value={form.price} onChange={event => patch({ price: event.target.value })} /></label>
        <label className={styles.field}>Срок, дней<input className={styles.input} type="number" min="1" max="32767" step="1" value={form.days} onChange={event => patch({ days: event.target.value })} /></label></div>
      <fieldset className={styles.exampleList}><legend>Примеры из Вашего портфолио</legend>{examples.length ? examples.map(example =>
        <label key={example.id} className={styles.check}><input type="checkbox" checked={form.exampleIds.includes(example.id)} onChange={event => patch({ exampleIds: event.target.checked ? [...form.exampleIds, example.id] : form.exampleIds.filter(id => id !== example.id) })} /><span>{example.title}</span></label>) :
        <p className={styles.muted}>Добавьте примеры работ в <Link href="/profile">кабинете</Link> перед подачей услуги.</p>}</fieldset>
      <h3 className={styles.editorSectionTitle}>Дополнительные услуги</h3>{form.extras.map((extra, index) => {
        const change = (value: Partial<typeof extra>) => patch({ extras: form.extras.map(item => item.id === extra.id ? { ...item, ...value } : item) });
        return <div className={styles.extra} key={extra.id}><label className={styles.field}>Название дополнения {index + 1}<input className={styles.input} value={extra.title} maxLength={200} onChange={event => change({ title: event.target.value })} /></label>
          <div className={styles.two}><label className={styles.field}>Цена дополнения, ₽<input className={styles.input} inputMode="decimal" value={extra.price} onChange={event => change({ price: event.target.value })} /></label>
            <label className={styles.field}>Дополнительные дни<input className={styles.input} type="number" min="0" max="32766" step="1" value={extra.days} onChange={event => change({ days: event.target.value })} /></label></div>
          <button type="button" className={styles.secondary} onClick={() => patch({ extras: form.extras.filter(item => item.id !== extra.id) })}>Удалить дополнение {index + 1}</button></div>;
      })}
      <button type="button" className={styles.secondary} disabled={form.extras.length >= 50} onClick={() => patch({ extras: [...form.extras, { id: requestKey(), title: "", price: "0.00", days: "0" }] })}>Добавить дополнение</button>
    </fieldset>
    {validation && <p className={styles.error} role="alert">{validation}</p>}
    {error !== undefined && <div role="alert" className={styles.error}><p>{apiErrorMessage(error)}</p>{error instanceof ApiError && error.status === 400 && <p>Проверьте обязательные поля, примеры работ и одобрение профиля. Правила подачи проверяет сервер.</p>}
      {uncertain && <><p>Результат операции неизвестен. Новые правки приостановлены. Повтор отправит исходные данные с прежним ключом; автоматического повтора нет.</p>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => void mutate(intention.current?.publish ?? false)}>Повторить исходную операцию с тем же ключом</button><Link href="/my-services">Проверить мои объявления</Link></>}
      {conflict && <p>Серверная версия изменилась. Сохраните нужный текст отдельно и загрузите актуальную версию перед повторным действием.</p>}</div>}
    {notice && <p className={styles.note} role="status">{notice}</p>}
    <ServiceCoverEditor cover={previewPhoto} onChange={setPreviewPhoto} />
    <div className={styles.actions}>
      {canSubmit && <button type="button" className={styles.primary} disabled={busy || conflict || uncertain}
        onClick={() => void mutate(true)}>Отправить на модерацию</button>}
      <button type="button" className={styles.secondary} disabled={busy || conflict || uncertain}
        onClick={() => void mutate(false)}>{busy ? "Сохраняем…" : "Сохранить черновик"}</button>
      <button type="button" className={styles.secondary} onClick={() => { preview.current?.showModal(); preview.current?.focus(); }}
        aria-haspopup="dialog" aria-controls="live-composer-preview">Предпросмотр</button>
      {conflict && <button type="button" className={styles.secondary} disabled={busy || uncertain} onClick={reload}>Загрузить актуальный черновик</button>}</div>
    {dirty && <p className={`${styles.small} ${styles.unsavedEditor}`}>Есть несохранённые изменения.</p>}
    {service && ["draft", "published", "archived"].includes(service.status) && <ServiceRemoval service={service} disabled={busy || uncertain || conflict} unsaved={dirty}
      onRemoved={() => router.replace(service.status === "draft" ? "/my-services?view=drafts" : "/my-services")}
      onConflict={() => setError(new ApiError(409, null))} />}

  </section>
    <dialog ref={preview} id="live-composer-preview" className={styles.previewDialog} tabIndex={-1} aria-labelledby="live-preview-title">
      <div className={styles.previewHeading}><h2 id="live-preview-title">Предпросмотр услуги</h2><button className="page-button-secondary" type="button" onClick={() => preview.current?.close()}>Закрыть</button></div>
      <CampusServiceCard preview previewImage={previewPhoto ?? undefined} category={form.category} title={form.title.trim() || "Название услуги"}
        seller={seller} description={form.description.trim()} price={form.price.trim() ? `${form.price.trim()} ₽` : "Цена не указана"}
        duration={form.days.trim() ? `${form.days.trim()} дн.` : undefined} />
    </dialog>
  </div>;
}

function EditorSource({ id }: { id: string | null }) {
  const resource = useLiveResource(`service-editor:${id ?? "new"}`, async signal => {
    const [account, service, examples, subjects, helpTypes] = await Promise.all([
      accountClient.account(signal), id ? servicesClient.myDetail(id, signal) : Promise.resolve(undefined), allExamples(signal),
      apiRequest<{ results: CatalogTerm[] }>("catalog/subjects/", { version: 2, signal }),
      apiRequest<{ results: CatalogTerm[] }>("catalog/help-types/", { version: 2, signal }),
    ]);
    return { account, service, examples, subjects: subjects.results, helpTypes: helpTypes.results };
  });
  if (!resource.data) return <LiveState loading={resource.loading} error={resource.error} retry={resource.reload} />;
  if (!resource.data.account.capabilities.create_service) {
    const registered = resource.data.account.registration.status.is_complete;
    return <section className={styles.panel}><h2>Чтобы предлагать услуги, нужна роль исполнителя</h2>
      {registered ? <><p>В данных профиля отметьте «Исполнитель» и сохраните изменения.</p><Link className={styles.primary} href="/profile?role=performer#live-account-data-title">Настроить роль в профиле</Link></> :
        telegramRegistrationEnabled ? <a className={styles.primary} href="/register/roles">Выбрать роль</a> :
          <Link className={styles.primary} href="/register/roles">Открыть регистрацию</Link>}
    </section>;
  }
  return <EditorForm ownerId={resource.data.account.id} seller={resource.data.account.registration.profile.display_name}
    subjects={resource.data.subjects} helpTypes={resource.data.helpTypes} initial={resource.data.service} examples={resource.data.examples} reload={resource.reload} />;
}
function EditorQuery() {
  const parameters = useSearchParams();
  const id = parameters.get("id") ?? parameters.get("edit");
  return <LiveAccess><EditorSource key={id ?? "new"} id={id} /></LiveAccess>;
}
export default function LiveServiceEditor() {
  return <div className={styles.page}><BackButton /><PageHeading title="Объявление" />
    <nav className={styles.editorNav} aria-label="Мои объявления"><Link className="page-button-secondary" href="/my-services">Мои услуги</Link><Link className="page-button-secondary" href="/my-services?view=drafts">Черновики</Link></nav>
    <Suspense fallback={<LiveState loading />}><EditorQuery /></Suspense>
  </div>;
}
