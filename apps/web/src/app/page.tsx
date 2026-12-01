"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { startingSubjects } from "@/lib/catalog/taxonomy";
import { Icon } from "@/components/studly/Icon";

export default function HomePage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const handleSearch = () => {
    const query = searchQuery.trim();
    if (!query) {
      router.push("/search");
      return;
    }
    router.push(`/search?q=${encodeURIComponent(query)}`);
  };
  return <div className="campus-page">
    <section className="page-panel home-hero">
      <div><header className="page-heading"><div><p className="page-eyebrow">СВОИ ЛЮДИ. НУЖНЫЕ НАВЫКИ.</p><h1>Твоя задача.<br /><span>Чья-то сильная сторона.</span></h1><p className="page-intro">От учёбы до творчества — найди нужную помощь в своём кампусе.</p></div></header>
        <form className="home-search" role="search" onSubmit={event => { event.preventDefault(); handleSearch(); }}>
          <Icon name="search" /><label className="sr-only" htmlFor="home-search">Поиск услуг</label>
          <input id="home-search" type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="С чем нужна помощь?" />
          <button type="submit" className="page-button" aria-label="Найти"><span>Найти</span><Icon name="arrow" /></button>
        </form>
      </div><div className="home-ribbon" aria-hidden="true"><BrandMark size={120} /></div>
    </section>
    <section className="page-section" aria-labelledby="home-subjects">
      <div className="page-section-title"><h2 id="home-subjects">Предметы</h2><Link href="/search">Весь каталог <Icon name="arrow" /></Link></div>
      <div className="home-categories home-subjects">{startingSubjects.map(({ subject, icon }) => (
        <Link key={subject} href={`/examples?subject=${encodeURIComponent(subject)}`} className="home-category">
          <Icon name={icon} /><span>{subject}</span><Icon name="arrow" />
        </Link>
      ))}</div>
    </section>
    <div className="page-actions page-section">
      <Link href="/examples" className="page-button-secondary">Примеры услуг</Link>
      <Link href="/rules" className="page-button-secondary">Документы STUDLY</Link>
    </div>
  </div>;
}
