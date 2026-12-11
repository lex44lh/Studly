import { catalogSubjects } from "@/lib/catalog/taxonomy";
import { validatePriceRange, type SearchFilters } from "@/lib/catalog/search";

// Django applies the complete filter set before pagination.
export function liveSearchQuery(filters: SearchFilters) {
  const parameters = new URLSearchParams();
  if (filters.query.trim()) parameters.set("search", filters.query.trim());
  if (filters.category.trim()) parameters.set("category", filters.category.trim());
  const price = validatePriceRange(filters.minPrice, filters.maxPrice);
  if (!price.error && price.minParam) parameters.set("min_price", price.minParam);
  if (!price.error && price.maxParam) parameters.set("max_price", price.maxParam);
  if (filters.duration !== "any") parameters.set("max_duration", filters.duration);
  if (filters.rating47) parameters.set("min_rating", "4.7");
  const ordering = { relevance: "id", priceAsc: "price_asc", priceDesc: "price_desc", duration: "duration_asc", rating: "rating_desc" };
  parameters.set("ordering", ordering[filters.sort]);
  return parameters.toString();
}

function subjectKey(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("ru-RU").replaceAll("ё", "е");
}

export function exactCatalogSubject(query: string) {
  const key = subjectKey(query);
  return catalogSubjects.find(subject => subjectKey(subject) === key);
}

function editDistance(left: string, right: string) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row++) {
    const current = [row];
    for (let column = 1; column <= right.length; column++) {
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1,
        previous[column - 1] + Number(left[row - 1] !== right[column - 1]));
    }
    previous = current;
  }
  return previous[right.length];
}

export function suggestCatalogSubjects(query: string) {
  const key = subjectKey(query);
  if (key.length < 3 || key.length > 40 || exactCatalogSubject(query)) return [];
  return catalogSubjects.map(subject => {
    const name = subjectKey(subject);
    const distance = name.startsWith(key) ? 0 : editDistance(key, name);
    return { subject, distance };
  }).filter(({ distance }) => distance <= (key.length >= 8 ? 2 : 1))
    .sort((a, b) => a.distance - b.distance).slice(0, 3).map(({ subject }) => subject);
}
