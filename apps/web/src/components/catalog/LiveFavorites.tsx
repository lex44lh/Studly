"use client";
import Link from "next/link";
import { PageHeading } from "@/components/studly/PageHeading";
import { Icon } from "@/components/studly/Icon";
import { useFavorites } from "@/context/FavoritesContext";
import BackButton from "@/components/BackButton";
import { CampusServiceCard } from "@/components/studly/CampusServiceCard";
import { money } from "@/lib/api/catalog";
import { LiveAccess, LiveState } from "@/features/live/shared";
import { useExampleFavorites } from "@/features/live-services/example-favorites";
import { ServiceExampleCards } from "./ServiceExamples";
import { serviceExamples } from "./service-examples";

function FavoritesContent({ hasExamples }: { hasExamples: boolean }) {
  const { serverServices, error, refresh } = useFavorites();
  return <>
    {error && <LiveState error={error} retry={refresh} />}
    {!serverServices ? !error && <LiveState loading /> : !serverServices.length ? !hasExamples &&
      <div className="page-panel page-empty"><Icon name="heart" /><h2>Здесь пока пусто</h2><p>Добавьте понравившиеся услуги в избранное.</p><Link className="page-button" href="/search">Найти услугу <Icon name="arrow" /></Link></div> :
      <><p className="page-muted" role="status">Сохранено: {serverServices.length}</p><div className="page-grid">{serverServices.map(service =>
        <CampusServiceCard key={service.id} id={service.id} title={service.title} description={service.description}
          price={money(service.price_amount, service.currency)} seller={service.performer.name} profileId={service.performer.id}
          duration={`${service.duration_days} дн.`} isDemo={service.is_demo} />)}</div></>}
  </>;
}
export default function LiveFavorites() {
  const { ids } = useExampleFavorites();
  const examples = serviceExamples.filter(example => ids.includes(example.id));
  return <div className="campus-page"><BackButton /><PageHeading title="Избранное" />
    {examples.length > 0 && <section className="page-section" aria-labelledby="saved-examples">
      <div className="page-section-title"><h2 id="saved-examples">Примеры услуг</h2></div>
      <ServiceExampleCards examples={examples} />
    </section>}
    <LiveAccess><FavoritesContent hasExamples={examples.length > 0} /></LiveAccess>
  </div>;
}
