"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFavorites } from "@/context/FavoritesContext";
import { Icon } from "@/components/studly/Icon";
import "./service-detail.css";

type Detail = {
  id: number;
  title: string;
  description: string;
  price: string;
  duration: string;
  seller: string;
  profileId: number;
  included: string[];
  category?: string;
  rating?: string;
  isDemo: boolean;
};

type ExampleDetail = Pick<Detail, "title" | "description" | "price" | "duration" | "seller" | "category"> & {
  result: string;
};

type DetailProps = {
  service: Detail;
  extras?: ReactNode;
  order: ReactNode;
  chat: ReactNode;
  isDemoMode: boolean;
} | {
  example: ExampleDetail;
};

export function DetailNavigation({ example = false }: { example?: boolean } = {}) {
  const router = useRouter();
  return <nav className="sd-navigation" aria-label="Навигация по услуге">
    {example
      ? <Link className="sd-back" href="/examples"><Icon name="arrow" />Все примеры</Link>
      : <button type="button" className="sd-back" onClick={() => router.back()}><Icon name="arrow" />Назад</button>}
    <Link href="/search">Каталог услуг <Icon name="grid" /></Link>
  </nav>;
}

export function DetailState({ children }: { children: ReactNode }) {
  return <div className="service-detail"><DetailNavigation /><section className="sd-panel sd-state" aria-labelledby="service-title">
    <span className="sd-kicker">STUDLY · УСЛУГА</span><h1 id="service-title" tabIndex={-1}>Детали услуги</h1>{children}
    <Link className="secondary-btn sd-catalog-link" href="/search">Вернуться в каталог <Icon name="arrow" /></Link>
  </section></div>;
}

function DetailFavorite({ serviceId }: { serviceId: number }) {
  const { isFavorite, toggleFavorite, isHydrated } = useFavorites();
  const favorite = isHydrated && isFavorite(serviceId);
  return <button type="button" className="sd-favorite" disabled={!isHydrated} aria-pressed={favorite} aria-label={favorite ? "Убрать из избранного" : "Добавить в избранное"} onClick={() => toggleFavorite(serviceId)}><Icon name="heart" /><span>{favorite ? "Сохранено" : "Сохранить"}</span></button>;
}

export function ServiceDetail(props: DetailProps) {
  const example = "example" in props ? props.example : undefined;
  const listing = "service" in props ? props : undefined;
  const service = "example" in props ? props.example : props.service;
  const initials = service.seller.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("");
  return <article className={example ? "service-detail service-detail-example" : "service-detail"}>
    <DetailNavigation example={Boolean(example)} />
    <div className="sd-layout">
      <div className="sd-main">
        <header className="sd-hero sd-panel">
          <div className="sd-hero-top"><span className="sd-tag">{service.category || "Услуга"}</span>
            {listing && <DetailFavorite serviceId={listing.service.id} />}
          </div>
          <p className="sd-kicker">{example ? "ДЕМОНСТРАЦИОННЫЙ ПРИМЕР" : "СВОИ ЛЮДИ. НУЖНЫЕ НАВЫКИ."}</p>
          <h1 id="service-title" tabIndex={-1}>{service.title}</h1>
          <div className="sd-facts"><div><span>{example ? "Пример цены" : "Стоимость услуги"}</span><strong>{service.price}</strong></div><div><span><Icon name="clock" />{example ? "Продолжительность" : "Срок выполнения"}</span><strong>{service.duration}</strong></div></div>
          <div className="sd-ribbon" aria-hidden="true"><span /><span /><span /></div>
        </header>

        <section className="sd-panel sd-performer" aria-labelledby="performer-title">
          <div className="sd-section-label"><span className="sd-step">01</span><h2 id="performer-title">Исполнитель</h2></div>
          {listing ? <Link href={`/profile/${listing.service.profileId}`} className="sd-profile"><span className="sd-avatar" aria-hidden="true">{initials || <Icon name="user" />}</span><span><strong>{service.seller || "Профиль исполнителя"}</strong>{listing.service.rating && <small>★ {listing.service.rating} · Демо</small>}<span className="sd-profile-link">Открыть профиль <Icon name="arrow" /></span></span></Link>
            : <div className="sd-profile"><span className="sd-avatar" aria-hidden="true">{initials}</span><span><strong>{service.seller}</strong><small>Тестовый профиль</small></span></div>}
          {listing && <div className="sd-chat">{listing.chat}</div>}
        </section>

        <section className="sd-panel sd-description" aria-labelledby="description-title">
          <div className="sd-section-label"><span className="sd-step">02</span><h2 id="description-title">Об услуге</h2></div>
          <p className="sd-prose">{service.description || "Исполнитель пока не добавил описание."}</p>
          {example ? <><h3>Что получит заказчик</h3><p className="sd-prose">{example.result}</p></>
            : listing && <><h3>Что входит в услугу</h3>
              {listing.service.included.length ? <ul className="sd-included">{listing.service.included.map((item, index) => <li key={index}><span aria-hidden="true">✓</span>{item}</li>)}</ul> : <p className="sd-muted">Состав услуги пока не указан.</p>}</>}
        </section>

        {listing && <>
          <section className="sd-panel sd-extras" aria-labelledby="extras-title">
            <div className="sd-section-label"><span className="sd-step">03</span><h2 id="extras-title">Дополнительные услуги</h2></div>
            {listing.extras || <p className="sd-muted">Дополнительные услуги пока недоступны.</p>}
          </section>

          <section className="sd-conditions" aria-labelledby="conditions-title"><Icon name="book" /><div><h2 id="conditions-title">Перед оформлением</h2><p>{listing.isDemoMode ? "Можно обсудить детали в демо-чате. Заказ сохранится только в этом браузере. Настоящих платежей нет." : "Проверьте серверный расчёт и выбранные дополнения перед оформлением. Если условия изменятся, потребуется новый расчёт и ваше согласие. Оплата пока недоступна."}</p></div></section>
        </>}
      </div>

      <aside className="sd-aside">
        {example && <section className="sd-panel sd-order" aria-labelledby="example-title">
          <h2 id="example-title">Пример услуги</h2>
          <p>Профиль вымышленный. Заказ и оплата недоступны.</p>
        </section>}
        {listing && <>
          <section id="service-order" tabIndex={-1} className="sd-panel sd-order" aria-labelledby="order-title">
            <p className="sd-kicker">{listing.isDemoMode ? "ВАШ ДЕМО-ПРИМЕР" : "ПРОЗРАЧНАЯ СТОИМОСТЬ"}</p>
            <h2 id="order-title">{listing.isDemoMode ? "Оформление заказа" : "Расчёт стоимости"}</h2>
            <p className="sd-muted">{listing.isDemoMode ? "Выберите нужные дополнения — сумма и срок обновятся." : "Стоимость и комиссия из расчёта STUDLY."}</p>
            <div className="sd-order-action">{listing.order}</div>
            <p className="sd-order-note">{listing.isDemoMode ? "Только локальный пример. Деньги не списываются." : "Оплата не выполняется. Итог определяется сервером."}</p>
          </section>
          {listing.service.isDemo && <p className="sd-demo-note" role="note"><span>ДЕМО</span>{listing.isDemoMode ? "Демонстрационная услуга. Данные вымышлены." : "Демонстрационная услуга из API. Это не реальное предложение."}</p>}
          <Link href="/search" className="sd-explore">Посмотреть другие услуги <Icon name="arrow" /></Link>
        </>}
      </aside>
    </div>

    {listing && <div className="sd-mobile-dock"><span><small>Стоимость услуги</small><strong>{service.price}</strong></span><a className="primary-btn" href="#service-order">{listing.isDemoMode ? "К оформлению" : "К расчёту"}<Icon name="arrow" /></a></div>}
  </article>;
}
