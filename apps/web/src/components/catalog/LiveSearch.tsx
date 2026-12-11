"use client";

import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useDemoCatalog } from "@/features/demo-workspace/catalog";
import { demoMode, money, ratingLabel } from "@/lib/api/catalog";
import { servicesClient } from "@/lib/api/services";
import { exactCatalogSubject, liveSearchQuery, suggestCatalogSubjects } from "@/features/live-services/search";
import LiveFavoriteFeedback from "@/features/live-services/LiveFavoriteFeedback";
import { ApiError, apiErrorMessage, apiRequest, pagePath } from "@/lib/api/client";
import BrandMark from "@/components/BrandMark";
import { useApiResource } from "@/components/catalog/ApiState";
import { SearchFilters } from "@/components/catalog/SearchFilters";
import { catalogSubjects } from "@/lib/catalog/taxonomy";
import { CampusServiceCard } from "@/components/studly/CampusServiceCard";
import { Icon } from "@/components/studly/Icon";
import { Button, StatusPanel } from "@/components/studly/primitives";
import {
  filterSearchServices, searchRequestQuery, validatePriceRange,
  type SearchFilters as FilterValues, type SortOption,
} from "@/lib/catalog/search";

type CatalogFilters = Omit<FilterValues, "query"> & { helpType: string };
type TaxonomyTerm = { id: string; name: string };
const getTaxonomy = (resource: string, signal: AbortSignal) => demoMode ?
  Promise.resolve({ results: [] as TaxonomyTerm[] }) :
  apiRequest<{ results: TaxonomyTerm[] }>(`catalog/${resource}/`, { version: 2, signal });

const getSubjects = (signal: AbortSignal) => getTaxonomy("subjects", signal);
const getHelpTypes = (signal: AbortSignal) => getTaxonomy("help-types", signal);

const defaultFilters: CatalogFilters = {
  category: "", helpType: "", minPrice: "", maxPrice: "", duration: "any", rating47: false, sort: "relevance",
};

function filtersAreActive({ category, helpType, minPrice, maxPrice, duration, rating47, sort }: CatalogFilters) {
  return Boolean(category || helpType || minPrice || maxPrice || duration !== "any" || rating47 || sort !== "relevance");
}

function filterFields(values: FilterValues, update: (changes: Partial<CatalogFilters>) => void) {
  return {
    values,
    onMinPrice: (minPrice: string) => update({ minPrice }),
    onMaxPrice: (maxPrice: string) => update({ maxPrice }),
    onDuration: (duration: CatalogFilters["duration"]) => update({ duration }),
    onRating: (rating47: boolean) => update({ rating47 }),
  };
}

function SearchSkeleton() {
  return (
    <StatusPanel kind="loading" title="Загружаем услуги…">
      <div className="skeleton-grid" aria-hidden="true">
        {[0, 1, 2].map(index => <div className="skeleton-card" key={index} />)}
      </div>
    </StatusPanel>
  );
}

function SearchContent({ initialQuery, initialCategory = "", initialHelpType = "", compact = false }: { initialQuery: string; initialCategory?: string; initialHelpType?: string; compact?: boolean }) {
  const services = useDemoCatalog();
  const categories = [...new Set(services.map(service => service.category))];
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<CatalogFilters>(() => ({ ...defaultFilters, category: initialCategory, helpType: initialHelpType }));
  const [draftFilters, setDraftFilters] = useState<CatalogFilters | null>(null);
  const { category, minPrice, maxPrice, duration, rating47, sort } = filters;
  const filterDialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState({ search: "", query: "" });
  const values = useMemo(() => ({ ...filters, query }), [filters, query]);
  const { data: serverSubjects } = useApiResource("subjects", getSubjects);
  const { data: helpTypes } = useApiResource("help-types", getHelpTypes);
  const serverTerm = (name: string) => serverSubjects?.results.find(term => term.name === name || term.id === name);
  const queryFor = (current: CatalogFilters) => {
    const exact = exactCatalogSubject(query);
    const category = current.category || exact || "";
    const subject = serverTerm(category);
    const matchesSubject = exact && (exact === category || exact === subject?.name);
    const params = new URLSearchParams(liveSearchQuery({ ...current, category: subject ? "" : category,
      query: matchesSubject ? "" : query }));
    if (subject) params.set("subject", subject.id);
    if (current.helpType) params.set("help_type", current.helpType);
    return params.toString();
  };
  const serverQuery = queryFor(filters);
  const requestQuery = demoMode ? searchRequestQuery(query, page) : page.search === serverQuery && page.query ? page.query : serverQuery;
  const price = validatePriceRange(minPrice, maxPrice);
  const priceError = price.error;
  const load = useCallback((signal: AbortSignal) => demoMode || priceError ? Promise.resolve(null) : servicesClient.list(requestQuery, signal), [requestQuery, priceError]);
  const { data, error, retry } = useApiResource(requestQuery, load);

  const sourceServices = useMemo(() => demoMode ? services : (data?.results ?? []).map(service => ({
    id: service.id, title: service.title, description: service.description, price: money(service.price_amount, service.currency),
    priceNumber: Number(service.price_amount), seller: service.performer.name, rating: ratingLabel(service.seller_rating) ?? "", category: service.category, profileId: service.performer.id,
    duration: `${service.duration_days} дн.`, durationDays: service.duration_days, included: service.included, isDemo: service.is_demo,
    serviceRating: ratingLabel(service.rating),
  })), [data, services]);

  const subjectChoices = [...new Set([...(serverSubjects?.results.map(term => term.name) ?? []), ...catalogSubjects])];
  const helpTypeChoices = helpTypes?.results ?? [];
  const suggestions = !demoMode && !category ? suggestCatalogSubjects(query) : [];
  const dialogFilters = draftFilters ?? filters;
  const dialogPriceError = validatePriceRange(dialogFilters.minPrice, dialogFilters.maxPrice).error;
  const filteredServices = useMemo(() => demoMode ? filterSearchServices(sourceServices, values, true) : sourceServices, [sourceServices, values]);

  const updateQuery = (value: string) => {
    setQuery(value);
    setPage({ search: "", query: "" });
  };
  const applyFilters = (next: CatalogFilters) => {
    if (queryFor(next) !== serverQuery) setPage({ search: "", query: "" });
    setFilters(next);
  };
  const updateFilters = (changes: Partial<CatalogFilters>) => applyFilters({ ...filters, ...changes });
  const resetFilters = () => applyFilters(defaultFilters);
  const updateDraftFilters = (changes: Partial<CatalogFilters>) => {
    setDraftFilters(current => current && { ...current, ...changes });
  };
  const selectSuggestedSubject = (subject: string) => {
    updateQuery("");
    updateFilters({ category: subject });
  };
  const openFilters = () => {
    filterDialog.current?.showModal();
    setDraftFilters(filters);
  };

  return (
    <>
      {!compact && <section className="intro" aria-labelledby="search-title">
        <h1 className="intro-title" id="search-title">Найди своего<br /><span>исполнителя.</span></h1>
        <p className="intro-copy">От учёбы до творчества — нужная помощь рядом.</p>
        <div className="intro-art" aria-hidden="true"><BrandMark size={120} /></div>
      </section>}

      <form className="search-form" role="search" onSubmit={event => {
        event.preventDefault();
        if (!filteredServices.length && suggestions.length === 1) selectSuggestedSubject(suggestions[0]);
        if (window.matchMedia("(pointer: coarse)").matches) searchInput.current?.blur();
      }}>
        <Icon name="search" />
        <label className="sr-only" htmlFor="service-search">{demoMode ? "Поиск услуг и исполнителей" : "Поиск по названию и описанию услуг"}</label>
        <input ref={searchInput} className="search-input" id="service-search" type="search" value={query}
          onChange={event => updateQuery(event.target.value)} placeholder="Что тебе нужно?" autoComplete="off" enterKeyHint="search" />
        {query && <button className="icon-btn clear-search" type="button" aria-label="Очистить поиск" onClick={() => { updateQuery(""); searchInput.current?.focus(); }}><Icon name="close" /></button>}
        <Button type="submit" className="search-submit" aria-label="Найти услуги"><span className="button-label">Найти</span><Icon name="arrow" /></Button>
      </form>
      {suggestions.length > 0 && <div className="search-subject-suggestions" aria-label="Подсказки по предметам">
        {suggestions.map(subject => <button key={subject} type="button" className="category-chip"
          onClick={() => selectSuggestedSubject(subject)}>{subject}</button>)}
      </div>}

      {demoMode ? <nav className="category-list" aria-label="Категории услуг">
        <button className="category-chip" type="button" aria-pressed={!category} onClick={() => updateFilters({ category: "" })}><Icon name="grid" />Все услуги</button>
        {categories.map(item => (
          <button key={item} className="category-chip" type="button" aria-pressed={category === item} onClick={() => updateFilters({ category: item })}>{item}</button>
        ))}
      </nav> : <div className="live-subject-picker"><label htmlFor="live-category">Предмет</label>
        <select id="live-category" value={category} onChange={event => updateFilters({ category: event.target.value })}>
          <option value="">Все предметы</option>
          {category && !subjectChoices.some(subject => subject === category) && <option value={category}>{category}</option>}
          {subjectChoices.map(subject => <option key={subject} value={subject}>{subject}</option>)}
        </select>
      </div>}

      <div className="catalog-layout catalog-layout--collapsed">
        <section className="results" aria-labelledby="results-title" aria-busy={!demoMode && !data && !error}>
          <div className="results-toolbar">
            <div>
              <h2 className="sr-only" id="results-title">Услуги</h2>
              <span className="results-count" aria-live="polite">
                {demoMode ? `Всего: ${filteredServices.length}` : data ? `Всего: ${data.count}` : error ? "Не удалось загрузить услуги" : "Загрузка…"}
              </span>
            </div>
            <div className="toolbar-actions">
              <button type="button" className="filter-toggle" onClick={openFilters} aria-label="Открыть фильтры" aria-haspopup="dialog" aria-expanded={draftFilters !== null} aria-controls="search-filter-dialog"><Icon name="filter" /><span>Фильтры</span></button>
              <label className="sr-only" htmlFor="search-sort">Сортировка услуг</label>
              <select className="sort-select" id="search-sort" value={sort} onChange={event => updateFilters({ sort: event.target.value as SortOption })}>
                <option value="relevance">{demoMode ? "По релевантности" : "По порядку"}</option><option value="priceAsc">Сначала дешевле</option>
                <option value="priceDesc">Сначала дороже</option><option value="rating">По рейтингу</option>
                <option value="duration">Сначала быстрее</option>
              </select>
            </div>
          </div>

          {!demoMode && <LiveFavoriteFeedback />}
          <div className="active-filters">
            {filters.helpType && <button type="button" onClick={() => updateFilters({ helpType: "" })} aria-label="Сбросить вид помощи">
              {helpTypeChoices.find(item => item.id === filters.helpType)?.name ?? "Вид помощи"}<Icon name="close" />
            </button>}
            {category && <button type="button" onClick={() => updateFilters({ category: "" })} aria-label={`Убрать категорию ${category}`}>{category}<Icon name="close" /></button>}
            {!priceError && (minPrice || maxPrice) && <button type="button" onClick={() => updateFilters({ minPrice: "", maxPrice: "" })}>Цена: {minPrice || "0"}–{maxPrice || "∞"} ₽<span className="sr-only"> — убрать фильтр</span><Icon name="close" /></button>}
            {duration !== "any" && <button type="button" onClick={() => updateFilters({ duration: "any" })}>До {duration} {duration === "1" ? "дня" : "дней"}<span className="sr-only"> — убрать фильтр</span><Icon name="close" /></button>}
            {rating47 && <button type="button" onClick={() => updateFilters({ rating47: false })}>Рейтинг 4,7+<span className="sr-only"> — убрать фильтр</span><Icon name="close" /></button>}
          </div>

          {priceError ? <StatusPanel kind="empty" title="Проверьте диапазон цены"><p>{priceError}</p></StatusPanel> : !demoMode && !data ? error ? (
            <StatusPanel kind="error" title="Не удалось загрузить услуги"
              action={!(error instanceof ApiError && error.status === 404) ? <Button onClick={retry}>Повторить загрузку</Button> : undefined}>
              <p>{apiErrorMessage(error)}</p>
            </StatusPanel>
          ) : <SearchSkeleton /> : filteredServices.length ? (
            <div className="service-grid">
              {filteredServices.map(service => <CampusServiceCard key={service.id} id={service.id} title={service.title}
                description={service.description} category={service.category} price={service.price} seller={service.seller}
                profileId={service.profileId} duration={service.duration} rating={service.rating || undefined}
                serviceRating={"serviceRating" in service && typeof service.serviceRating === "string" ? service.serviceRating : undefined}
                isDemo={demoMode || ("isDemo" in service && Boolean(service.isDemo))} />)}
            </div>
          ) : (
            <StatusPanel kind="empty" title="Пока ничего не нашлось" action={
              <Button onClick={() => { updateQuery(""); resetFilters(); }}>Сбросить поиск и фильтры</Button>
            }><p>Попробуй другой запрос или убери часть фильтров.</p></StatusPanel>
          )}

          {!demoMode && data && (data.previous || data.next) && (
            <nav className="catalog-pagination" aria-label="Страницы каталога">
              {data.previous && <Button variant="secondary" onClick={() => setPage({ search: serverQuery, query: pagePath(data.previous!, "services/", 2).split("?")[1] ?? "" })}>Назад</Button>}
              {data.next && <Button variant="secondary" onClick={() => setPage({ search: serverQuery, query: pagePath(data.next!, "services/", 2).split("?")[1] ?? "" })}>Далее</Button>}
            </nav>
          )}
        </section>
      </div>

      <dialog className="filter-dialog" id="search-filter-dialog" ref={filterDialog} aria-labelledby="search-filter-title"
        onClose={event => { if (!event.currentTarget.open) setDraftFilters(null); }}>
        <form className="filter-form" onSubmit={event => {
          event.preventDefault();
          if (!draftFilters || dialogPriceError) return;
          applyFilters(draftFilters);
          filterDialog.current?.close();
        }}>
          <div className="filter-dialog-head"><h2 id="search-filter-title">Фильтры</h2><button type="button" className="icon-btn" aria-label="Закрыть фильтры" onClick={() => filterDialog.current?.close()}><Icon name="close" /></button></div>
          <SearchFilters {...filterFields({ ...dialogFilters, query }, updateDraftFilters)} />
          {!!helpTypes?.results.length && <label>Вид помощи
            <select value={dialogFilters.helpType} onChange={event => updateDraftFilters({ helpType: event.target.value })}>
              <option value="">Все виды</option>
              {helpTypes.results.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}
            </select>
          </label>}
          <div className="dialog-actions">
            <Button type="button" variant="secondary" onClick={() => setDraftFilters(defaultFilters)} disabled={!filtersAreActive(dialogFilters)}>Сбросить</Button>
            <Button type="submit" className="filter-apply" disabled={Boolean(dialogPriceError)}>Показать услуги</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function SearchWithQuery({ initialCategory, compact }: { initialCategory?: string; compact?: boolean }) {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const category = initialCategory ?? searchParams.get("subject") ?? "";
  const helpType = searchParams.get("help_type") ?? "";
  return <SearchContent key={`${query}:${category}:${helpType}`} initialQuery={query} initialCategory={category} initialHelpType={helpType} compact={compact} />;
}

export default function SearchPage({ initialCategory, compact }: { initialCategory?: string; compact?: boolean }) {
  return <Suspense fallback={<SearchSkeleton />}><SearchWithQuery initialCategory={initialCategory} compact={compact} /></Suspense>;
}
