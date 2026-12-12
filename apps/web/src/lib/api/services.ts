import { ApiError, apiMutation, apiRequest, pagePath } from "./client";
import { readService, type Rating, type Service, type ServicePage } from "./catalog";
import { safePortfolioUrl } from "./account";
import { isDeliveryMethod, type DeliveryMethod } from "../catalog/delivery";

export type ServiceExtra = { id: string; title: string; price_amount: string; extra_days: number };
export type CatalogTerm = { id: string; name: string };
export type PublicPortfolioExample = { id: string; title: string; kind: "file" | "link"; url: string };
export type ServiceV2 = Service & { revision: number; category: string; extras: ServiceExtra[];
  subject?: CatalogTerm | null; help_type?: CatalogTerm | null;
  delivery_method?: DeliveryMethod; portfolio_examples?: PublicPortfolioExample[] };
export type PublicReview = {
  id: number; rating: number; text: string; created_at: string;
  service_id: number; service_title: string; service_available: boolean;
};
export type ReviewPage = Page<PublicReview> & { rating: Rating };
export type OwnService = ServiceV2 & {
  status: "draft" | "pending" | "published" | "rejected" | "changes" | "archived";
  available_actions?: string[];
  reason: string;
  portfolio_example_ids: string[];
  statistics?: { unique_signed_in_views: number; likes: number; chat_customers: number };
};
export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export type VersionedServiceAction = { revision: number; request_key: string };
export type ServiceDraftInput = VersionedServiceAction & Partial<Pick<ServiceV2,
  "title" | "description" | "category" | "price_amount" | "duration_days" | "included" | "extras" | "delivery_method"
>> & { portfolio_example_ids?: string[]; subject_id?: string | null; help_type_id?: string | null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const amount = /^\d{1,8}\.\d{2}$/;
const invalid = () => { throw new ApiError(502, null); };
function idPath(id: string | number) {
  if (!/^[1-9]\d*$/.test(String(id))) throw new ApiError(404, null);
  return String(id);
}
export function readServiceV2(value: ServiceV2): ServiceV2 {
  readService(value);
  if (!Number.isSafeInteger(value.revision) || value.revision < 1 || !amount.test(value.price_amount) || value.duration_days > 32767 || typeof value.category !== "string" ||
    (value.delivery_method !== undefined && !isDeliveryMethod(value.delivery_method)) ||
    !Array.isArray(value.extras) || value.extras.length > 50) invalid();
  const ids = new Set<string>();
  for (const item of value.extras) {
    if (!item || typeof item.id !== "string" || !uuid.test(item.id) || ids.has(item.id) || typeof item.title !== "string" ||
      typeof item.price_amount !== "string" || !amount.test(item.price_amount) || !Number.isInteger(item.extra_days) || item.extra_days < 0 || item.extra_days > 32766) invalid();
    ids.add(item.id);
  }
  if (value.portfolio_examples !== undefined) {
    if (!Array.isArray(value.portfolio_examples)) invalid();
    for (const example of value.portfolio_examples) {
      if (!example || typeof example.id !== "string" || !uuid.test(example.id) || typeof example.title !== "string" ||
          typeof example.url !== "string" || !["file", "link"].includes(example.kind)) invalid();
      if (example.kind === "link") safePortfolioUrl(example.url);
      else if (example.url !== `/api/v2/services/${value.id}/examples/${example.id}/content/`) invalid();
    }
  }
  return value;
}
export function readOwnService(value: OwnService): OwnService {
  readServiceV2(value);
  if (!["draft", "pending", "published", "rejected", "changes", "archived"].includes(value.status) ||
    (value.available_actions !== undefined && (!Array.isArray(value.available_actions) || value.available_actions.some(action => typeof action !== "string"))) || typeof value.reason !== "string" ||
    !Array.isArray(value.portfolio_example_ids) || value.portfolio_example_ids.some(id => typeof id !== "string" || !uuid.test(id))) invalid();
  return value;
}
export function readServicePage<T>(value: Page<T>, resource: string, version: 1 | 2, read: (item: T) => T): Page<T> {
  if (!value || !Number.isSafeInteger(value.count) || value.count < 0 || !Array.isArray(value.results) ||
    (value.next !== null && typeof value.next !== "string") || (value.previous !== null && typeof value.previous !== "string")) invalid();
  if (value.next) pagePath(value.next, resource, version);
  if (value.previous) pagePath(value.previous, resource, version);
  value.results.forEach(read);
  return value;
}
export const servicesClient = {
  async reviews(scope: "services" | "performers", id: number, page: string | null, signal: AbortSignal) {
    const resource = `${scope}/${idPath(id)}/reviews/`;
    const result = await apiRequest<ReviewPage>(page ? pagePath(page, resource, 2) : resource, { version: 2, signal });
    readServicePage(result, resource, 2, row => {
      if (!row || !Number.isSafeInteger(row.id) || row.id < 1 || !Number.isInteger(row.rating) || row.rating < 1 || row.rating > 5 ||
        typeof row.text !== "string" || !Number.isFinite(Date.parse(row.created_at)) || !Number.isSafeInteger(row.service_id) ||
        row.service_id < 1 || typeof row.service_title !== "string" || typeof row.service_available !== "boolean" ||
        (scope === "services" && row.service_id !== id)) invalid();
      return row;
    });
    const stats = result.rating;
    if (!stats || stats.count !== result.count || (stats.count === 0 ? stats.average !== null :
      typeof stats.average !== "number" || stats.average < 1 || stats.average > 5)) invalid();
    return result;
  },
  async list(query = "", signal?: AbortSignal) {
    return readServicePage(await apiRequest<Page<ServiceV2>>(`services/${query ? `?${query}` : ""}`, { signal, version: 2 }), "services/", 2, readServiceV2);
  },
  async detail(id: string | number, signal?: AbortSignal) {
    return readServiceV2(await apiRequest<ServiceV2>(`services/${idPath(id)}/`, { signal, version: 2 }));
  },
  async myList(query = "", signal?: AbortSignal) {
    return readServicePage(await apiRequest<Page<OwnService>>(`my/services/${query ? `?${query}` : ""}`, { signal, version: 2 }), "my/services/", 2, readOwnService);
  },
  async myAll(signal: AbortSignal) {
    const pages = new Set<string>();
    const rows = new Map<number, OwnService>();
    let query = "";
    do {
      if (pages.has(query)) invalid();
      pages.add(query);
      const page = await servicesClient.myList(query, signal);
      for (const service of page.results) rows.set(service.id, service);
      if (!page.next) return Array.from(rows.values());
      query = pagePath(page.next, "my/services/", 2).split("?")[1] ?? "";
    } while (!signal.aborted);
    throw new DOMException("Aborted", "AbortError");
  },
  async myDetail(id: string | number, signal?: AbortSignal) {
    return readOwnService(await apiRequest<OwnService>(`my/services/${idPath(id)}/`, { signal, version: 2 }));
  },
  async create(input: ServiceDraftInput, signal?: AbortSignal) {
    return readOwnService(await apiMutation<OwnService>("my/services/", "POST", input, signal, 2));
  },
  async patch(id: string | number, input: ServiceDraftInput, signal?: AbortSignal) {
    return readOwnService(await apiMutation<OwnService>(`my/services/${idPath(id)}/`, "PATCH", input, signal, 2));
  },
  remove(id: number, input: VersionedServiceAction, signal: AbortSignal) {
    return apiMutation<void>(`my/services/${idPath(id)}/`, "DELETE", input, signal, 2);
  },
  archive(id: number, input: VersionedServiceAction, signal: AbortSignal) {
    return apiMutation<void>(`my/services/${idPath(id)}/archive/`, "POST", input, signal, 2);
  },
  async submit(id: string | number, input: VersionedServiceAction, signal?: AbortSignal) {
    return readOwnService(await apiMutation<OwnService>(`my/services/${idPath(id)}/submit/`, "POST", input, signal, 2));
  },
};

// Favorites use the v1 serializer. Read all pages before deriving membership;
// public catalog pagination is never filtered using a partial local ID list.
export const favoritesClient = {
  async list(query = "", signal?: AbortSignal): Promise<ServicePage> {
    return readServicePage(await apiRequest<ServicePage>(`favorites/${query ? `?${query}` : ""}`, { signal }), "favorites/", 1, readService);
  },
  async all(signal?: AbortSignal): Promise<Service[]> {
    const seen = new Set<string>();
    const results: Service[] = [];
    let query = "";
    do {
      if (seen.has(query)) invalid();
      seen.add(query);
      const page = await favoritesClient.list(query, signal);
      results.push(...page.results);
      if (!page.next) return results;
      query = pagePath(page.next, "favorites/").split("?")[1] ?? "";
    } while (!signal?.aborted);
    throw new DOMException("Aborted", "AbortError");
  },
  add: (id: number, signal?: AbortSignal) => apiMutation<void>(`favorites/${idPath(id)}/`, "PUT", {}, signal),
  remove: (id: number, signal?: AbortSignal) => apiMutation<void>(`favorites/${idPath(id)}/`, "DELETE", {}, signal),
};
