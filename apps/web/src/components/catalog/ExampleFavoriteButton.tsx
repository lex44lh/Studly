"use client";

import { Icon } from "@/components/studly/Icon";
import { useExampleFavorites } from "@/features/live-services/example-favorites";

export function ExampleFavoriteButton({ id, title, detail = false }: { id: string; title: string; detail?: boolean }) {
  const { ids, isHydrated, toggle } = useExampleFavorites();
  const favorite = ids.includes(id);
  return <button type="button" className={detail ? "sd-favorite" : "favorite-btn"} disabled={!isHydrated}
    aria-label={`${favorite ? "Убрать из избранного" : "Добавить в избранное"}: ${title}`}
    aria-pressed={favorite} onClick={() => toggle(id)}>
    <Icon name="heart" />{detail && <span>{favorite ? "Сохранено" : "Сохранить"}</span>}
  </button>;
}
