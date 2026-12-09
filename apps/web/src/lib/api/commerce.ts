import { ApiError, apiMutation, apiRequest, pagePath } from "./client";

export type QuoteExtra = { id: string; title: string; price_amount: string; extra_days: number };
export type MoneySnapshot = {
  title: string; description: string; included: string[]; duration_days: number; currency: "RUB";
  base_price_amount: string; selected_extras: QuoteExtra[]; price_amount: string;
  buyer_fee_percent: string; buyer_fee_amount: string; total_amount: string; tariff_code: string;
};
export type QuoteV2 = MoneySnapshot & { quote_id: string; service_id: number; service_revision: number; performer_id: number; extras_amount: string };
const paymentStatuses = ["unpaid", "registering", "pending", "declined", "paid", "part_refund", "refunded", "reversed"] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];
export type OrderAction = "accept" | "cancel" | "decline" | "complete";
export type FulfillmentAction = "submit" | "complete" | "dispute" | "review";
const fulfillmentActions: FulfillmentAction[] = ["submit", "complete", "dispute", "review"];
export type OrderReview = { rating: number; text: string };
export type OrderV2 = MoneySnapshot & {
  id: number; service_id: number; service_revision: number; revision: number; request_key: string;
  buyer: { id: number; name: string }; performer: { id: number; name: string };
  quote_id: string | null; available_actions: OrderAction[]; payment_status: PaymentStatus; payment_checkout_url?: string;
  status: "pending_acceptance" | "awaiting_payment" | "in_progress" | "review" | "result_review" | "cancelled" | "declined" | "completed";
  created_at: string; accepted_at: string | null; closed_at: string | null;
  due_at?: string | null; is_overdue?: boolean; result?: string;
  can_review?: boolean; review?: OrderReview | null;
  refunded_amount?: string;
  fulfillment?: {
    actions: FulfillmentAction[]; submitted_at?: string | null; result_text?: string | null;
    review?: OrderReview | null; dispute?: { id: number; status: string } | null;
  } | null;
};
export type OrderEvent = { id: number; actor_id: number; action: string; revision: number; created_at: string };
export type Conversation = { id: string; kind: "order" | "discussion"; order_id: number | null; service_id: number; title: string; participant_ids: number[]; created_at: string;
  updated_at?: string; pinned?: boolean; can_send?: boolean;
  peer?: { display_name: string } | null;
  last_message?: { text?: string; created_at?: string } | null;
};
type MessageAttachment = { id: string; filename: string; size: number; content_type: string };
export type Message = { id: number; sequence: number; conversation_id: string; sender_id: number; client_message_id: string; text: string;
  status: "stored" | "held"; categories: string[]; rules_version: string; warning: string | null; security_case_id: number | null; created_at: string; attachment?: MessageAttachment | null };
export type SecurityCase = { id: number; message_id: number; conversation_id: string; revision: number; categories: string[]; rules_version: string;
  appealed: boolean; appeal_reason: string; decision: "release" | "keep" | null; decision_reason: string };
export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export type CursorPage<T> = { next: string | null; previous: string | null; results: T[] };

const positive = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;
const uuid = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(x => typeof x === "string");
const decimal = (value: unknown) => typeof value === "string" && /^\d+\.\d{2}$/.test(value);
const timestamp = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
function invalid(): never { throw new ApiError(502, null); }
function numberId(id: string | number): string { if (!/^\d+$/.test(String(id)) || !positive(Number(id))) throw new ApiError(404, null); return String(id); }
function uuidId(id: string): string { if (!uuid(id)) throw new ApiError(404, null); return id; }
function readMoney<T extends MoneySnapshot>(value: T): T {
  if (!value || typeof value.title !== "string" || typeof value.description !== "string" || !strings(value.included) || !positive(value.duration_days) || value.currency !== "RUB" ||
    ![value.base_price_amount, value.price_amount, value.buyer_fee_percent, value.buyer_fee_amount, value.total_amount].every(decimal) ||
    typeof value.tariff_code !== "string" || !value.tariff_code || !Array.isArray(value.selected_extras)) invalid();
  value.selected_extras.forEach(extra => { if (!extra || !uuid(extra.id) || typeof extra.title !== "string" || !decimal(extra.price_amount) || !Number.isSafeInteger(extra.extra_days) || extra.extra_days < 0) invalid(); });
  return value;
}
export function readQuote(value: QuoteV2): QuoteV2 {
  readMoney(value);
  if (!uuid(value.quote_id) || !positive(value.service_id) || !positive(value.service_revision) || !positive(value.performer_id) || !decimal(value.extras_amount)) invalid();
  return value;
}
export function readOrder(value: OrderV2): OrderV2 {
  readMoney(value);
  if (!positive(value.id) || !positive(value.service_id) || !positive(value.service_revision) || !positive(value.revision) || !uuid(value.request_key) ||
    !value.buyer || !positive(value.buyer.id) || typeof value.buyer.name !== "string" || !value.performer || !positive(value.performer.id) || typeof value.performer.name !== "string" ||
    (value.quote_id !== null && !uuid(value.quote_id)) || !Array.isArray(value.available_actions) || value.available_actions.some(x => !["accept", "cancel", "decline", "complete"].includes(x)) ||
    (value.available_actions.includes("complete") && !["review", "result_review"].includes(value.status)) ||
    !paymentStatuses.includes(value.payment_status) ||
    (value.payment_checkout_url !== undefined && value.payment_checkout_url !== `/api/v2/orders/${value.id}/payment/checkout/`) ||
    (value.status === "pending_acceptance" && (value.payment_status !== "unpaid" || value.payment_checkout_url !== undefined)) || !["pending_acceptance", "awaiting_payment", "in_progress", "review", "result_review", "cancelled", "declined", "completed"].includes(value.status) || !timestamp(value.created_at) ||
    (value.accepted_at !== null && !timestamp(value.accepted_at)) || (value.closed_at !== null && !timestamp(value.closed_at)) ||
    (value.status === "completed" && !timestamp(value.closed_at)) ||
    (value.due_at != null && !timestamp(value.due_at)) ||
    (value.is_overdue !== undefined && typeof value.is_overdue !== "boolean") ||
    (value.result !== undefined && typeof value.result !== "string") ||
    (value.can_review !== undefined && typeof value.can_review !== "boolean") ||
    (value.refunded_amount !== undefined && !decimal(value.refunded_amount)) ||
    (value.review != null && (value.status !== "completed" || !validReview(value.review)))) invalid();
  const fulfillment = value.fulfillment;
  if (fulfillment != null && (!Array.isArray(fulfillment.actions) || fulfillment.actions.some(action => !fulfillmentActions.includes(action)) ||
    (fulfillment.submitted_at != null && !timestamp(fulfillment.submitted_at)) ||
    (fulfillment.result_text != null && typeof fulfillment.result_text !== "string") ||
    (fulfillment.review != null && !validReview(fulfillment.review)) ||
    (fulfillment.dispute != null && (!positive(fulfillment.dispute.id) || typeof fulfillment.dispute.status !== "string")))) invalid();
  return value;
}
function validReview(value: OrderReview) {
  return Number.isInteger(value.rating) && value.rating >= 1 && value.rating <= 5 && typeof value.text === "string" && value.text.length <= 2000;
}
export function readConversation(value: Conversation): Conversation {
  if (!value || !uuid(value.id) || !["order", "discussion"].includes(value.kind) || !positive(value.service_id) || typeof value.title !== "string" ||
    !Array.isArray(value.participant_ids) || value.participant_ids.length !== 2 || !value.participant_ids.every(positive) || value.participant_ids[0] === value.participant_ids[1] ||
    (value.kind === "order" ? !positive(value.order_id) : value.order_id !== null) || !timestamp(value.created_at)) invalid();
  if ((value.last_message != null && (typeof value.last_message !== "object" ||
    (value.last_message.text != null && typeof value.last_message.text !== "string") ||
    (value.last_message.created_at != null && !timestamp(value.last_message.created_at)))) ||
    (value.peer != null && typeof value.peer.display_name !== "string")) invalid();
  return value;
}
export function readMessage(value: Message): Message {
  if (!value || !positive(value.id) || !positive(value.sequence) || !uuid(value.conversation_id) || !positive(value.sender_id) || !uuid(value.client_message_id) || typeof value.text !== "string" ||
    !["stored", "held"].includes(value.status) || !strings(value.categories) || typeof value.rules_version !== "string" || !timestamp(value.created_at) ||
    (value.status === "held" ? !positive(value.security_case_id) || typeof value.warning !== "string" : value.security_case_id !== null || value.warning !== null)) invalid();
  if (value.attachment != null && (!uuid(value.attachment.id) || typeof value.attachment.filename !== "string" ||
    !value.attachment.filename || !positive(value.attachment.size) || value.attachment.size > 32 * 1024 * 1024 ||
    typeof value.attachment.content_type !== "string")) invalid();
  return value;
}
export function readCase(value: SecurityCase): SecurityCase {
  if (!value || !positive(value.id) || !positive(value.message_id) || !uuid(value.conversation_id) || !positive(value.revision) || !strings(value.categories) ||
    typeof value.rules_version !== "string" || typeof value.appealed !== "boolean" || typeof value.appeal_reason !== "string" || typeof value.decision_reason !== "string" ||
    ![null, "release", "keep"].includes(value.decision)) invalid();
  return value;
}
function readEvent(value: OrderEvent): OrderEvent {
  if (!value || !positive(value.id) || !positive(value.actor_id) || typeof value.action !== "string" || !positive(value.revision) || !timestamp(value.created_at)) invalid();
  return value;
}
function readPage<T>(value: CursorPage<T>, resource: string, read: (value: T) => T, version: 1 | 2): CursorPage<T> {
  if (!value || !Array.isArray(value.results) || (value.next !== null && typeof value.next !== "string") || (value.previous !== null && typeof value.previous !== "string")) invalid();
  if (value.next) pagePath(value.next, resource, version);
  if (value.previous) pagePath(value.previous, resource, version);
  value.results.forEach(read); return value;
}
async function page<T>(resource: string, read: (value: T) => T, next: string | undefined, signal: AbortSignal | undefined, version: 1 | 2, query = ""): Promise<Page<T>> {
  const result = await apiRequest<Page<T>>(next ? pagePath(next, resource, version) : `${resource}${query}`, { signal, version });
  readPage(result, resource, read, version);
  if (!Number.isSafeInteger(result.count) || result.count < 0) invalid();
  return result;
}

// A released held message keeps its ID but receives a new visibility sequence.
// Reject foreign conversations and held content for another sender even if a bad response leaks it.
export function mergeMessages(existing: Message[], incoming: Message[], conversationId: string, viewerId: number): Message[] {
  const rows = new Map<number, Message>();
  for (const value of [...existing, ...incoming]) {
    readMessage(value);
    if (value.conversation_id !== conversationId || (value.status === "held" && value.sender_id !== viewerId)) continue;
    if (!rows.has(value.id) || rows.get(value.id)!.sequence <= value.sequence) rows.set(value.id, value);
  }
  return [...rows.values()].sort((a, b) => a.sequence - b.sequence || a.id - b.id);
}

export const messageFileTypes = [".jpg", ".jpeg", ".png", ".webp", ".pdf", ".txt", ".csv", ".md", ".docx", ".xlsx", ".pptx", ".mp4", ".mov", ".mp3", ".wav"];

export function messageFileError(file: File) {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!messageFileTypes.includes(extension)) return "Выберите фото, документ, аудио или видео поддерживаемого формата.";
  if (!file.size || file.size > 32 * 1024 * 1024) return "Выберите непустой файл размером до 32 МиБ.";
  if ([".txt", ".csv", ".md"].includes(extension) && file.size > 8 * 1024 * 1024) return "Текстовый файл должен быть не больше 8 МиБ.";
  return "";
}

export function messageAttachmentPath(conversationId: string, fileId: string) {
  return `/api/v1/conversations/${uuidId(conversationId)}/attachments/${uuidId(fileId)}/`;
}

export const commerceClient = {
  async quote(serviceId: string | number, extras: string[], signal?: AbortSignal) {
    const value = readQuote(await apiMutation<QuoteV2>("quotes/", "POST", { service_id: Number(numberId(serviceId)), extra_ids: extras }, signal, 2));
    if (value.service_id !== Number(serviceId) || value.selected_extras.map(x => x.id.toLowerCase()).sort().join(",") !== extras.map(x => x.toLowerCase()).sort().join(",")) invalid();
    return value;
  },
  async quoteDetail(id: string, signal?: AbortSignal) {
    const value = readQuote(await apiRequest<QuoteV2>(`quotes/${uuidId(id)}/`, { signal, version: 2 }));
    if (value.quote_id !== id) invalid(); return value;
  },
  async purchase(quoteId: string, requestKey: string, signal?: AbortSignal) {
    const value = readOrder(await apiMutation<OrderV2>("orders/", "POST", { quote_id: uuidId(quoteId), request_key: requestKey }, signal, 2));
    if (value.quote_id !== quoteId || value.request_key !== requestKey) invalid(); return value;
  },
  orders(role: "customer" | "performer" | "all", next?: string, signal?: AbortSignal) { return page("orders/", readOrder, next, signal, 2, role === "all" ? "" : `?role=${role}`); },
  async order(id: string | number, signal?: AbortSignal) {
    const value = readOrder(await apiRequest<OrderV2>(`orders/${numberId(id)}/`, { signal, version: 2 }));
    if (value.id !== Number(id)) invalid(); return value;
  },
  async orderAction(id: number, action: OrderAction, revision: number, requestKey: string, signal?: AbortSignal) {
    const value = readOrder(await apiMutation<OrderV2>(`orders/${numberId(id)}/${action}/`, "POST", { revision, request_key: requestKey }, signal, 2));
    if (value.id !== id) invalid(); return value;
  },
  async fulfill(id: number, action: FulfillmentAction, input: { text?: string; rating?: number }, key: string, signal: AbortSignal) {
    if (!fulfillmentActions.includes(action)) throw new ApiError(400, null);
    const value = readOrder(await apiMutation<OrderV2>(`orders/${numberId(id)}/fulfillment/${action}/`, "POST",
      { ...input, request_key: key }, signal, 2));
    if (value.id !== id) invalid();
    return value;
  },
  async publishReview(id: number, revision: number, key: string, review: OrderReview, signal: AbortSignal) {
    if (!validReview(review)) throw new ApiError(400, null);
    const value = readOrder(await apiMutation<OrderV2>(`orders/${numberId(id)}/review/`, "POST",
      { ...review, revision, request_key: key }, signal, 2));
    if (value.id !== id || !value.review) invalid();
    return value;
  },
  events(id: number, next?: string, signal?: AbortSignal) { return page(`orders/${numberId(id)}/events/`, readEvent, next, signal, 1); },
  conversations(next?: string, signal?: AbortSignal) { return page("conversations/", readConversation, next, signal, 1); },
  async conversation(id: string, signal?: AbortSignal) {
    const value = readConversation(await apiRequest<Conversation>(`conversations/${uuidId(id)}/`, { signal }));
    if (value.id !== id) invalid(); return value;
  },
  async orderConversation(id: number, signal?: AbortSignal) {
    const value = readConversation(await apiRequest<Conversation>(`orders/${numberId(id)}/conversation/`, { signal }));
    if (value.kind !== "order" || value.order_id !== id) invalid(); return value;
  },
  async discussion(serviceId: string | number, requestKey: string, signal?: AbortSignal) {
    const value = readConversation(await apiMutation<Conversation>("discussions/", "POST", { service_id: Number(numberId(serviceId)), request_key: requestKey }, signal));
    if (value.kind !== "discussion" || value.service_id !== Number(serviceId)) invalid(); return value;
  },
  async messages(id: string, next?: string, signal?: AbortSignal) {
    const resource = `conversations/${uuidId(id)}/messages/`;
    const value = readPage(await apiRequest<CursorPage<Message>>(next ? pagePath(next, resource) : resource, { signal }), resource, readMessage, 1);
    if (value.results.some(x => x.conversation_id !== id)) invalid(); return value;
  },
  async send(id: string, clientMessageId: string, text: string, signal?: AbortSignal, file?: File) {
    let payload: { client_message_id: string; text: string } | FormData = { client_message_id: clientMessageId, text };
    if (file) {
      if (messageFileError(file)) throw new ApiError(400, null);
      payload = new FormData();
      payload.set("client_message_id", clientMessageId);
      if (text.trim()) payload.set("text", text);
      payload.set("file", file);
    }
    const value = readMessage(await apiMutation<Message>(`conversations/${uuidId(id)}/messages/`, "POST", payload, signal));
    if (value.conversation_id !== id || value.client_message_id !== clientMessageId) invalid(); return value;
  },
  async securityCase(id: number, signal?: AbortSignal) {
    const value = readCase(await apiRequest<SecurityCase>(`security-cases/${numberId(id)}/appeal/`, { signal }));
    if (value.id !== id) invalid(); return value;
  },
  async appeal(id: number, revision: number, requestKey: string, reason: string, signal?: AbortSignal) {
    const value = readCase(await apiMutation<SecurityCase>(`security-cases/${numberId(id)}/appeal/`, "POST", { revision, request_key: requestKey, reason }, signal));
    if (value.id !== id) invalid(); return value;
  },
};
