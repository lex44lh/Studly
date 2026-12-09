import { ApiError, apiMutation, apiRequest, pagePath } from "./client";
import { readServicePage, type Page } from "./services";

export const supportCategories = ["general", "chat_report", "refund_request", "order_dispute"] as const;
export type SupportCategory = (typeof supportCategories)[number];
export type SupportIntent = { category: SupportCategory; order_id: number | null; conversation_id?: string | null };
export type Ticket = SupportIntent & {
  id: number;
  owner_id: number;
  status: "open" | "answered" | "closed";
  subject: string;
  updated_at: string;
};
type TicketMessage = { id: number; sender: "user" | "operator"; text: string; created_at: string };
export type TicketThread = Ticket & { messages: TicketMessage[]; can_reply: boolean };
type TicketPage = Page<Ticket> & { available_categories?: SupportCategory[] };
const resources = { user: "support/tickets/", operator: "staff/support-tickets/" } as const;

const positive = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
const date = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const needsOrder = (category: SupportCategory) => category === "refund_request" || category === "order_dispute";

export function parseSupportIntent(topic: unknown, order: unknown, chat?: unknown): SupportIntent {
  const orderId = typeof order === "string" && /^[1-9]\d*$/.test(order) && positive(Number(order)) ? Number(order) : null;
  if (topic === "general") return { category: "general", order_id: orderId };
  if (topic === "chat_report") return { category: topic, order_id: orderId, conversation_id: typeof chat === "string" && uuid.test(chat) ? chat : null };
  if ((topic === "refund_request" || topic === "order_dispute") && orderId) return { category: topic, order_id: orderId };
  return { category: "general", order_id: null };
}

export function supportHref(category: SupportCategory, orderId?: number, chatId?: string) {
  const query = new URLSearchParams({ topic: category });
  if (orderId !== undefined) query.set("order", String(orderId));
  if (chatId && uuid.test(chatId)) query.set("chat", chatId);
  return `/help?${query}#help-operator`;
}

export function readTicket(value: Ticket) {
  if (!value || !positive(value.id) || !positive(value.owner_id) || !supportCategories.includes(value.category) ||
    (value.order_id !== null && !positive(value.order_id)) || (needsOrder(value.category) && value.order_id === null) ||
    (value.conversation_id != null && (typeof value.conversation_id !== "string" || !uuid.test(value.conversation_id))) ||
    typeof value.subject !== "string" || !["open", "answered", "closed"].includes(value.status) || !date(value.updated_at)) {
    throw new ApiError(502, null);
  }
  return value;
}

function readThread(value: TicketThread) {
  readTicket(value);
  if (!Array.isArray(value.messages) || typeof value.can_reply !== "boolean" ||
    value.messages.some(message => !message || !positive(message.id) || !["user", "operator"].includes(message.sender) ||
      typeof message.text !== "string" || !date(message.created_at))) throw new ApiError(502, null);
  return value;
}

type PublishedTicket = Omit<Ticket, "category" | "owner_id" | "order_id" | "updated_at"> & {
  kind: "general" | "chat_report" | "refund";
  owner_id?: number; order_id?: number | null; updated_at?: string; created_at?: string;
};
type PublishedThread = {
  ticket: PublishedTicket;
  messages: { results: { id: number; is_staff_reply: boolean; text: string; created_at?: string }[]; next: string | null };
};

function readPublishedTicket(value: PublishedTicket, viewer: number) {
  if (!value || !["general", "chat_report", "refund"].includes(value.kind) ||
    !positive(value.id) || typeof value.subject !== "string" ||
    !["open", "answered", "closed"].includes(value.status) ||
    (value.owner_id != null && !positive(value.owner_id)) ||
    (value.order_id != null && !positive(value.order_id)) || (value.kind === "refund" && !positive(value.order_id)) ||
    (value.conversation_id != null && (typeof value.conversation_id !== "string" || !uuid.test(value.conversation_id)))) {
    throw new ApiError(502, null);
  }
  return {
    ...value, owner_id: value.owner_id ?? viewer, order_id: value.order_id ?? null,
    category: value.kind === "refund" ? "refund_request" : value.kind,
    updated_at: value.updated_at ?? value.created_at ?? "",
  } satisfies Ticket;
}

function ticketPath(role: keyof typeof resources, id: number) {
  if (!positive(id)) throw new ApiError(404, null);
  return `${resources[role]}${id}/`;
}

export const supportClient = {
  async list(role: keyof typeof resources, viewer: number, cursor: string | null, signal: AbortSignal) {
    const resource = resources[role];
    const response = await apiRequest<TicketPage | Page<PublishedTicket>>(cursor ? pagePath(cursor, resource) : resource, { signal });
    const published = !!response && !("available_categories" in response) &&
      Array.isArray(response.results) && response.results.every(ticket => ticket && "kind" in ticket);
    let page: Page<Ticket>;
    if (published) {
      const current = readServicePage(response as Page<PublishedTicket>, resource, 1, ticket => readPublishedTicket(ticket, viewer));
      page = { ...current, results: current.results.map(ticket => readPublishedTicket(ticket, viewer)) };
    } else page = readServicePage(response as TicketPage, resource, 1, readTicket);
    if (role === "user" && page.results.some(ticket => ticket.owner_id !== viewer)) throw new ApiError(502, null);
    const categories: SupportCategory[] = published ? ["general", "chat_report", "refund_request"] :
      (response as TicketPage).available_categories ?? [];
    if (!Array.isArray(categories) || categories.some(category => !supportCategories.includes(category))) throw new ApiError(502, null);
    return { ...page, published, available_categories: categories };
  },
  async detail(role: keyof typeof resources, viewer: number, id: number, signal: AbortSignal) {
    const resource = ticketPath(role, id);
    const data = await apiRequest<TicketThread | PublishedThread>(resource, { signal });
    if (data && "ticket" in data) {
      const ticket = readPublishedTicket(data.ticket, viewer);
      if (ticket.id !== id || (role === "user" && ticket.owner_id !== viewer)) throw new ApiError(502, null);
      const messages: TicketMessage[] = [];
      const cursors = new Set<string>();
      let page = data.messages;
      for (;;) {
        if (!page || !Array.isArray(page.results) || (page.next !== null && typeof page.next !== "string")) throw new ApiError(502, null);
        for (const message of page.results) {
          if (!message || !positive(message.id) || typeof message.text !== "string" ||
            typeof message.is_staff_reply !== "boolean" || (message.created_at != null && !date(message.created_at))) throw new ApiError(502, null);
          messages.push({ ...message, created_at: message.created_at ?? "", sender: message.is_staff_reply ? "operator" : "user" });
        }
        if (!page.next) break;
        const next = pagePath(page.next, resource);
        if (cursors.has(next)) throw new ApiError(502, null);
        cursors.add(next);
        const following = await apiRequest<PublishedThread>(next, { signal });
        if (following?.ticket?.id !== id) throw new ApiError(502, null);
        page = following.messages;
      }
      return { ...ticket, messages, can_reply: ticket.status !== "closed" };
    }
    const ticket = readThread(data);
    if (ticket.id !== id || (role === "user" && ticket.owner_id !== viewer)) throw new ApiError(502, null);
    return ticket;
  },
  async create(viewer: number, intent: SupportIntent, subject: string, text: string, key: string, signal: AbortSignal, published: boolean) {
    const body = published ? {
      kind: intent.category === "refund_request" ? "refund" : intent.category,
      subject, text, request_key: key,
      ...(intent.order_id ? { order_id: intent.order_id } : {}),
      ...(intent.conversation_id ? { conversation_id: intent.conversation_id } : {}),
    } : { ...intent, subject, text, request_key: key };
    const response = await apiMutation<Ticket | PublishedThread>(resources.user, "POST", body, signal);
    const ticket = published && response && "ticket" in response ? readPublishedTicket(response.ticket, viewer) : readTicket(response as Ticket);
    if (ticket.owner_id !== viewer || ticket.category !== intent.category || ticket.order_id !== intent.order_id || (ticket.conversation_id ?? null) !== (intent.conversation_id ?? null)) throw new ApiError(502, null);
    return ticket;
  },
  async reply(role: keyof typeof resources, viewer: number, id: number, text: string, key: string, signal: AbortSignal) {
    const response = await apiMutation<Ticket | PublishedThread>(`${ticketPath(role, id)}messages/`, "POST", { text, request_key: key }, signal);
    if (response && "ticket" in response) {
      const ticket = readPublishedTicket(response.ticket, viewer);
      if (ticket.id !== id || (role === "user" && ticket.owner_id !== viewer)) throw new ApiError(502, null);
      return ticket;
    }
    if (response && "category" in response) {
      const ticket = readTicket(response);
      if (ticket.id !== id || (role === "user" && ticket.owner_id !== viewer)) throw new ApiError(502, null);
      return ticket;
    }
    return supportClient.detail(role, viewer, id, signal);
  },
};
