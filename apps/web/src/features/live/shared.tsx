"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { authClient } from "@/lib/api/auth";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { demoMode, emailAuthUiEnabled } from "@/lib/data-mode";

export function LiveState({ error, loading, retry }: { error?: unknown; loading?: boolean; retry?: () => void }) {
  if (!error && !loading) return null;
  return <div className="page-panel" role={error ? "alert" : "status"} aria-busy={!!loading}>
    <p>{error ? apiErrorMessage(error) : loading ? "Загружаем данные…" : "Данных пока нет."}</p>
    {!!error && retry && <button type="button" className="secondary-btn" onClick={retry}>Повторить загрузку</button>}
  </div>;
}

function LiveSignIn() {
  const { state, refresh } = useAuth();
  const { data: options, error, loading, reload } = useLiveResource("sign-in-options", authClient.options);
  const canUseEmail = emailAuthUiEnabled && (options?.email_login || options?.email_registration);
  return <section className="page-panel" aria-labelledby="live-sign-in-title">
    <h2 id="live-sign-in-title">Войдите в STUDLY</h2>
    {loading && <p role="status">Загружаем способы входа…</p>}
    {state.status === "error" ? <p role="alert">{state.message}</p> : options?.telegram_website ?
      <p>Подтвердите вход в Telegram. При первом входе вы сможете выбрать роль заказчика или исполнителя.</p> :
      options?.telegram_mini_app && <p>Для входа откройте STUDLY в Telegram.</p>}
    {!!error && <p role="alert">Не удалось загрузить способы входа.</p>}
    <div className="page-actions page-section">
      {options?.telegram_website && <a className="page-button" href="/api/v1/auth/telegram/start/?next=%2Fprofile" onClick={event => {
        event.currentTarget.href = `/api/v1/auth/telegram/start/?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      }}>Войти через Telegram</a>}
      {canUseEmail && <Link className="page-button" href="/auth/email">Войти по почте</Link>}
      {(state.status === "error" || !!error) && <button type="button" className="page-button-secondary" onClick={() => {
        if (state.status === "error") void refresh();
        else reload();
      }}>Попробовать снова</button>}
      <Link className="page-button-secondary" href="/search">Перейти в каталог</Link>
    </div>
  </section>;
}

/** No private child remains mounted across account changes or a session recheck. */
export function LiveAccess({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (demoMode) return <p role="status">Данные аккаунта доступны в режиме Live.</p>;
  if (state.status === "loading") return <LiveState loading />;
  if (state.status !== "authenticated" || !state.user) return <LiveSignIn />;
  return <Fragment key={`${state.user.id}:${state.identityEpoch ?? 0}`}>{children}</Fragment>;
}

/** Resource identity includes the server account; stale data is hidden during render. */
export function useLiveResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>, refreshMs?: number) {
  const { state: auth } = useAuth();
  const scope = key === null ? null : `${auth.status}:${auth.user?.id ?? "guest"}:${auth.identityEpoch ?? 0}:${key}`;
  const [attempt, setAttempt] = useState(0);
  const requestScope = scope === null ? null : `${scope}:attempt-${attempt}`;
  const [result, setResult] = useState<{ key: string; data?: T; error?: unknown }>({ key: "" });
  const loader = useRef(load);
  useEffect(() => { loader.current = load; }, [load]);
  useEffect(() => {
    if (requestScope === null || demoMode) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    async function read() {
      if (running || controller.signal.aborted) return;
      running = true;
      clearTimeout(timer);
      let canRefresh = true;
      try {
        const data = await loader.current(controller.signal);
        if (!controller.signal.aborted) setResult({ key: requestScope!, data });
      } catch (error) {
        const forbidden = error instanceof ApiError && [401, 403, 404].includes(error.status);
        canRefresh = !forbidden;
        if (!controller.signal.aborted) setResult(previous => ({
          key: requestScope!,
          data: refreshMs && !forbidden && previous.key === requestScope ? previous.data : undefined,
          error,
        }));
      } finally {
        running = false;
        if (refreshMs && canRefresh && !controller.signal.aborted) timer = setTimeout(tick, refreshMs);
      }
    }
    function tick() {
      if (document.visibilityState === "visible") void read();
      else if (refreshMs) timer = setTimeout(tick, refreshMs);
    }
    void read();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [requestScope, refreshMs]);
  const current = result.key === requestScope ? result : undefined;
  return { data: current?.data, error: current?.error, loading: scope !== null && !demoMode && !current?.data && !current?.error,
    reload: () => { setResult({ key: "" }); setAttempt(value => value + 1); } };
}
