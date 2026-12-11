"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { demoMode } from "@/lib/data-mode";
import { CampusServiceCard } from "@/components/studly/CampusServiceCard";
import { useDemoCatalog } from "@/features/demo-workspace/catalog";
import { startingSubjects } from "@/lib/catalog/taxonomy";
import { Icon } from "@/components/studly/Icon";
import { exactCatalogSubject, suggestCatalogSubjects } from "@/features/live-services/search";

export default function HomePage() {
  const router = useRouter();
  const services = useDemoCatalog();
  const [searchQuery, setSearchQuery] = useState("");
  const exact = exactCatalogSubject(searchQuery);
  const suggestions = exact ? [exact] : suggestCatalogSubjects(searchQuery);
  const handleSearch = () => {
    const query = searchQuery.trim();
    if (!query) {
      router.push("/search");
      return;
    }
    router.push(exact ? `/search?subject=${encodeURIComponent(exact)}` : `/search?q=${encodeURIComponent(query)}`);
  };
  return <div className="campus-page">
    <section className="page-panel home-hero">
      <div><header className="page-heading"><div><h1>Твоя задача.<br /><span>Чья-то сильная сторона.</span></h1><p className="page-intro">От учёбы до творчества — найди нужную помощь.</p></div></header>
        <form className="home-search" role="search" onSubmit={event => { event.preventDefault(); handleSearch(); }}>
          <Icon name="search" /><label className="sr-only" htmlFor="home-search">Поиск услуг</label>
          <input id="home-search" type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="С чем нужна помощь?" />
          <button type="submit" className="page-button" aria-label="Найти"><span>Найти</span><Icon name="arrow" /></button>
        </form>
        {suggestions.length > 0 && <nav className="search-subject-suggestions home-search-suggestions" aria-label="Подсказки по предметам">
          {suggestions.map(subject => <Link key={subject} className="category-chip" href={`/search?subject=${encodeURIComponent(subject)}`}>{subject}</Link>)}
        </nav>}
        <div className="page-actions page-section">
          <Link className="page-button-secondary" href="/search">Перейти в каталог</Link>
        </div>
      </div><div className="home-ribbon" aria-hidden="true"><BrandMark size={120} /></div>
    </section>
    <section className="page-section" aria-labelledby="home-subjects">
      <div className="page-section-title"><h2 id="home-subjects">Популярные предметы</h2></div>
      <div className="home-categories home-subjects">{startingSubjects.map(({ subject, icon }) => (
        <Link key={subject} href={`/search?subject=${encodeURIComponent(subject)}`} className="home-category">
          <Icon name={icon} /><span>{subject}</span><Icon name="arrow" />
        </Link>
      ))}</div>
    </section>
    <section className="page-section" aria-labelledby="home-popular">
      <div className="page-section-title"><h2 id="home-popular">Популярные услуги</h2></div>
      {demoMode && services.length ? <div className="page-grid">{services.slice(0, 3).map(service =>
        <CampusServiceCard key={service.id} {...service} isDemo />)}</div>
        : <p className="page-muted">Пока нет популярных услуг.</p>}
    </section>
  </div>;
}
