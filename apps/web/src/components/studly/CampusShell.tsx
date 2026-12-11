"use client";

import { useOptionalDemoWorkspace } from "@/features/demo-workspace/Provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CAMPUS_THEME_KEY } from "@/lib/campus-theme";
import BrandMark from "@/components/BrandMark";
import { useAuth } from "@/context/AuthContext";
import { conversationReadEvent, notificationsClient, notificationsReadEvent } from "@/lib/api/notifications";
import { CookieNotice } from "./CookieNotice";
import { accountClient } from "@/lib/api/account";
import { useLiveResource } from "@/features/live/shared";
import { demoMode } from "@/lib/data-mode";
import { useCampusPlatform } from "@/lib/telegram/campus-platform";
import { Icon, type IconName } from "./Icon";
import "./tokens.css";
import "./campus.css";
import "./campus-pages.css";

const navigation: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Главная", icon: "home" },
  { href: "/search", label: "Поиск", icon: "search" },
  { href: "/favorites", label: "Избранное", icon: "heart" },
  { href: "/chats", label: "Чаты", icon: "chat" },
  { href: "/profile", label: "Профиль", icon: "user" },
];
const accountLinks = [
  ["/profile", "Профиль"], ["/create-service", "Предложить услугу"], ["/notifications", "Уведомления"],
];
const platformLinks = [
  ["/about", "О платформе"], ["/guide", "Как пользоваться"], ["/help", "Поддержка"],
  ["/safety", "Безопасность"], ["/rules", "Документы STUDLY"],
];

type ManualTheme = "light" | "dark";

const themeListeners = new Set<() => void>();
let sessionTheme: ManualTheme | undefined;

function publishManualTheme(theme: ManualTheme) {
  sessionTheme = theme;
  document.documentElement.dataset.studlyTheme = theme;
  themeListeners.forEach(listener => listener());
}

function handleThemeStorage(event: StorageEvent) {
  if (event.storageArea !== window.localStorage || (event.key !== null && event.key !== CAMPUS_THEME_KEY)) return;
  const theme = event.newValue;
  publishManualTheme(theme === "dark" ? "dark" : "light");
}

function subscribeToManualTheme(listener: () => void) {
  if (!themeListeners.size) window.addEventListener("storage", handleThemeStorage);
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
    if (!themeListeners.size) window.removeEventListener("storage", handleThemeStorage);
  };
}

function getManualTheme(): ManualTheme {
  if (sessionTheme !== undefined) return sessionTheme;
  try {
    const storedTheme = window.localStorage.getItem(CAMPUS_THEME_KEY);
    return storedTheme === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getServerManualTheme() {
  return null;
}

function setManualTheme(theme: ManualTheme) {
  // Keep the selection available to all shells in this tab even if storage is blocked.
  publishManualTheme(theme);
  try {
    window.localStorage.setItem(CAMPUS_THEME_KEY, theme);
  } catch {
    // The current tab can still use the selection.
  }
}

export function CampusShell({ children, skipLabel = "Перейти к каталогу", variant = "reference" }: {
  children: ReactNode;
  /** Legacy prop; the shell owns a stable skip target even when page content fails. */
  contentId?: string;
  skipLabel?: string; isSearchPage?: boolean; variant?: "reference" | "standard" | "onboarding";
}) {
  const pathname = usePathname();
  const workspace = useOptionalDemoWorkspace();
  const administration = pathname === "/admin";
  const onboarding = variant === "onboarding";
  const activeHref = pathname === "/" ? "/" : /^\/(search|service|category)(\/|$)/.test(pathname) ? "/search" : pathname.startsWith("/favorites") ? "/favorites" : pathname.startsWith("/chats") ? "/chats" : /^\/(profile|orders|create-service)(\/|$)/.test(pathname) ? "/profile" : "";
  const currentFor = (href: string) => href === activeHref ? (pathname === href ? "page" as const : "location" as const) : undefined;
  const { sdkReady, state } = useAuth();
  const showActivity = !onboarding && !administration;
  const counts = useUnreadCounts(showActivity && state.status === "authenticated" && !demoMode);
  const unreadChats = counts?.conversations ?? 0;
  const chatLabel = unreadLabel("Чаты", unreadChats, "непрочитанных чатов");
  const [menuOpened, setMenuOpened] = useState(false);
  const { data: menuAccount } = useLiveResource((menuOpened || showActivity) && state.status === "authenticated" && !demoMode ? "menu-account" : null, accountClient.account);
  const canPerform = menuAccount?.id === state.user?.id && menuAccount?.capabilities.performer;
  const platform = useCampusPlatform(sdkReady);
  const manualTheme = useSyncExternalStore(subscribeToManualTheme, getManualTheme, getServerManualTheme);
  const menu = useRef<HTMLDialogElement>(null);
  function toggleTheme() {
    setManualTheme(getManualTheme() === "dark" ? "light" : "dark");
  }
  return <div className={`studly-app campus-shell-${variant}`} data-theme={manualTheme ?? undefined} style={platform.style}>
    <div className="app">
      <a href="#campus-content" className="skip-link">{skipLabel}</a>
      <header className="topbar">
        <Link href="/" className="brand" aria-label="STUDLY — главная"><span className="brand-mark"><BrandMark size={36} /></span><span>STUDLY</span></Link>
        {showActivity && <nav className="desktop-nav" aria-label="Основная навигация">{navigation.slice(0, 4).map(item =>
          <Link key={item.href} href={item.href} className={`nav-item${item.href === activeHref ? " is-active" : ""}`}
            aria-current={currentFor(item.href)} aria-label={item.href === "/chats" ? chatLabel : undefined}>
            {item.label}{item.href === "/chats" && <UnreadBadge count={unreadChats} />}
          </Link>)}</nav>}
        <div className="header-actions">
          {demoMode && <span className="demo-label" title="Демонстрационные данные. Реальных заказов и платежей нет.">ДЕМО</span>}
          {showActivity && <NotificationBell count={counts?.notifications ?? 0} current={pathname === "/notifications"} />}
          <button type="button" className="icon-btn theme-toggle" onClick={toggleTheme} aria-label="Переключить светлую и тёмную тему"><span className="theme-light-icon"><Icon name="moon" /></span><span className="theme-dark-icon"><Icon name="sun" /></span></button>
          <button type="button" className="icon-btn menu-toggle" onClick={() => { menu.current?.showModal(); menu.current?.focus(); setMenuOpened(true); }} aria-label="Открыть меню"><Icon name="menu" /></button>
        </div>
      </header>
      <main className="workspace" id="campus-content" tabIndex={-1}>{children}</main>
      {showActivity && <nav className="bottom-nav" aria-label="Нижняя навигация">{navigation.map(item =>
        <Link key={item.href} href={item.href} className={`bottom-item${item.href === activeHref ? " is-active" : ""}`}
          aria-current={currentFor(item.href)} aria-label={item.href === "/chats" ? chatLabel : undefined}>
          <Icon name={item.icon} /><span>{item.label}</span>{item.href === "/chats" && <UnreadBadge count={unreadChats} />}
        </Link>)}</nav>}
      {!demoMode && !onboarding && !administration && !pathname.startsWith("/chats/") && <CookieNotice />}
      <dialog ref={menu} className="menu-dialog" tabIndex={-1} onClose={() => setMenuOpened(false)} aria-labelledby="campus-menu-title" onClick={event => { if (event.target === event.currentTarget) menu.current?.close(); }}>
        <div className="dialog-inner"><div className="dialog-heading"><h2 id="campus-menu-title">Меню STUDLY</h2><button type="button" className="icon-btn" aria-label="Закрыть меню" onClick={() => menu.current?.close()}><Icon name="close" /></button></div>
          {(onboarding || administration) && <nav className="menu-links" aria-label="Основные страницы">{navigation.slice(0, 4).map(({ href, label }) => <Link key={href} href={href} onClick={() => menu.current?.close()}>{label}</Link>)}</nav>}
          <h3 className="campus-menu-subtitle">Мой аккаунт</h3>
          <nav className="menu-links" aria-label="Мой аккаунт">{[...accountLinks, ...(canPerform ? [["/orders?role=performer", "Заказы и услуги"], ["/statistics", "Статистика"], ["/payouts", "Выплаты"]] : [["/orders", "Мои заказы"]])].map(([href, label]) => <Link key={href} href={href} onClick={() => menu.current?.close()}>{label}</Link>)}</nav>
          <h3 className="campus-menu-subtitle">О платформе</h3>
          <nav className="menu-links" aria-label="О платформе">{platformLinks.map(([href, label]) => <Link key={href} href={href} onClick={() => menu.current?.close()}>{label}</Link>)}</nav>
          {workspace?.state?.account && <p className="page-muted">Демо-аккаунт · {workspace.state.account.name} · {workspace.state.account.activeRole === "customer" ? "Ищу помощь" : "Оказываю услуги"}</p>}
          {workspace?.sandboxEnabled && <Link href="/admin" onClick={() => menu.current?.close()}>Административный Demo-sandbox</Link>}
          {demoMode && <p role="note">Демонстрационный режим. Данные вымышлены; настоящие платежи и регистрация аккаунта недоступны.</p>}
        </div>
      </dialog>
    </div>
  </div>;
}

function useUnreadCounts(enabled: boolean) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const update = () => setRevision(value => value + 1);
    window.addEventListener(notificationsReadEvent, update);
    window.addEventListener(conversationReadEvent, update);
    window.addEventListener("focus", update);
    const onVisibility = () => { if (document.visibilityState === "visible") update(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener(notificationsReadEvent, update);
      window.removeEventListener(conversationReadEvent, update);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);
  return useLiveResource(enabled ? `notification-count:${revision}` : null, notificationsClient.unreadCounts, 15000).data;
}

function unreadLabel(label: string, count: number, description: string) {
  return count ? `${label}, ${count > 99 ? "более 99" : count} ${description}` : label;
}

function UnreadBadge({ count }: { count: number }) {
  return count > 0 ? <span className="unread-badge" aria-hidden="true">{count > 99 ? "99+" : count}</span> : null;
}

function NotificationBell({ count, current }: { count: number; current: boolean }) {
  const label = unreadLabel("Уведомления", count, "непрочитанных");
  return <Link href="/notifications" className="icon-btn notification-bell" aria-label={label} title={label} aria-current={current ? "page" : undefined}>
    <Icon name="bell" /><UnreadBadge count={count} />
  </Link>;
}
