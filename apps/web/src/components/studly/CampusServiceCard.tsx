"use client";

import Link from "next/link";
import Image from "next/image";
import { useFavorites } from "@/context/FavoritesContext";
import { ExampleFavoriteButton } from "@/components/catalog/ExampleFavoriteButton";
import { Icon } from "./Icon";
import { coverFor, CoverContent } from "./CampusServiceCover";

type CardContent = { title: string; price: string; seller: string; description?: string; duration?: string; category?: string; serviceRating?: string };
type Props = CardContent & { preview?: boolean; previewImage?: string } & (
  { id: number; rating?: string; profileId?: number; isDemo?: boolean; exampleId?: never; helpType?: never } |
  { id?: never; rating?: never; profileId?: never; isDemo?: never; exampleId: string; helpType: string } |
  { id?: never; rating?: never; profileId?: never; isDemo?: never; exampleId?: never; helpType?: never; preview: true }
);

function FavoriteButton({ id, title }: { id: number; title: string }) {
  const { isFavorite, toggleFavorite, isHydrated } = useFavorites();
  const favorite = isHydrated && isFavorite(id);
  return <button type="button" className="favorite-btn" disabled={!isHydrated} aria-label={`${favorite ? "Убрать из избранного" : "Добавить в избранное"}: ${title}`} aria-pressed={favorite} onClick={() => toggleFavorite(id)}><Icon name="heart" /></button>;
}

export function CampusServiceCard({ id, title, price, seller, rating, serviceRating, description, duration, category, profileId, isDemo, exampleId, helpType, preview, previewImage }: Props) {
  const cover = coverFor(category);
  const initials = seller.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("");
  return <article className="service-card" data-kind={cover.kind} data-service-id={id}>
    {preview && previewImage ? <div className="service-cover service-cover-photo">
      <Image src={previewImage} fill unoptimized alt="Фото для предпросмотра услуги" />
    </div> : <CoverContent cover={cover}>{exampleId ? <ExampleFavoriteButton id={exampleId} title={title} /> : id !== undefined && <FavoriteButton id={id} title={title} />}</CoverContent>}
    <div className="card-body">
      <span className="card-category">{helpType || category || "Услуга"}{exampleId ? " · Пример" : isDemo ? " · Демо" : ""}</span>
      <h3 className="service-title">{title}</h3>
      {id !== undefined && !isDemo && <Link className="card-reviews" href={`/service/${id}#reviews`}>
        {serviceRating ? <><span aria-hidden="true">★</span> {serviceRating} · Отзывы</> : "Пока нет отзывов"}
      </Link>}
      {description && <p className="service-description">{description}</p>}
      {seller && <div className="performer"><span className="avatar" aria-hidden="true">{initials}</span><span className="performer-copy">
        {profileId ? <Link href={`/profile/${profileId}`} className="performer-name">{seller}</Link> : <strong className="performer-name">{seller}</strong>}
        {rating && <span className="performer-specialty" title="Рейтинг исполнителя">★ {rating}</span>}
        {exampleId && <span className="performer-specialty">Тестовый профиль</span>}
      </span></div>}
      <div className="card-bottom"><span className="price-block"><strong className="price">{price}</strong></span>{duration && <span className="delivery"><Icon name="clock" />{duration}</span>}</div>
      {!preview && <Link className="detail-btn" href={exampleId ? `/examples/${exampleId}` : `/service/${id}`} aria-label={exampleId ? `Посмотреть пример: ${title}` : undefined}>
        {exampleId ? "Посмотреть пример" : "Посмотреть услугу"}
      </Link>}
    </div>
  </article>;
}
