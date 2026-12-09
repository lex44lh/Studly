import { ApiError, apiMutation, apiRequest } from "./client";
import { readModeration, readExample, type PerformerModeration, type PortfolioExample } from "./account";
import { readCase, readFiscalReceipt, readMessage, type FiscalReceipt, type SecurityCase, type Message } from "./commerce";
import { readOwnService, readServicePage, type OwnService, type Page } from "./services";

export const staffResources = ["users", "performers", "services", "orders", "events", "security-cases"] as const;
export type StaffResource = typeof staffResources[number];
export type StaffSession = { id: number; display_name: string; resources: StaffResource[]; unavailable: string[]; analytics?: boolean; fiscal_receipts?: boolean; user_management?: boolean; refunds?: boolean; support?: { reply: boolean; close: boolean } };
export type AnalyticsDays = 7 | 30 | 90;
export const activityMetrics = ["users", "orders", "messages", "tickets"] as const;
type ActivityCounts = Record<(typeof activityMetrics)[number], number>;
export type StaffAnalytics = {
  days: AnalyticsDays; timezone: "Europe/Moscow"; series: (ActivityCounts & { date: string })[];
  totals: ActivityCounts & { captured_orders: number };
  queues: { performers: number; services: number; support: number };
};
export type StaffRefund = {
  id: number; ticket_id: number; amount: string; status: "approved" | "confirmed" | "cancelled"; dispatched: boolean;
};
type StaffRefunds = { results: StaffRefund[]; can_approve: boolean };
type ReceiptStatus = { can_publish: boolean; receipt: FiscalReceipt | null };
export type StaffUserManagement = { is_active: boolean; telegram_username: string | null; can_change_status: boolean };
export type StaffUserChat = { id: string; title: string; peer_name: string; created_at: string };
export type StaffChatReview = {
  results: { id: number; text: string; sender_name: string; created_at: string; has_attachment: boolean }[];
  next_before: number | null;
};
export type StaffUser = { id: number; display_name: string; is_active: boolean; roles: ("customer" | "performer")[] };
export type StaffPerformer = PerformerModeration & { display_name: string; description: string; examples: PortfolioExample[] };
export type StaffOrder = { id: number; title: string; description: string; included: string[]; duration_days: number;
  buyer: { id: number; name: string }; performer: { id: number; name: string }; price_amount: string; currency: string;
  buyer_fee_percent: string; buyer_fee_amount: string; total_amount: string; status: string; created_at: string };
export type StaffEvent = { id: number; actor_id: number | null; operation: string; target: string; details: Record<string, unknown>; created_at: string };
export type StaffRows = { users: StaffUser; performers: StaffPerformer; services: OwnService; orders: StaffOrder; events: StaffEvent; "security-cases": SecurityCase };
export type StaffRow = StaffRows[StaffResource];
export type StaffCase = SecurityCase & { message: Message };
export type StaffDecision = "approved" | "rejected" | "changes";
type Version = { revision: number; request_key: string };
const chatId = (value: unknown) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const telegramName = (value: unknown) => typeof value === "string" && /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(value);
const nonnegative = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;
const positive = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(x => typeof x === "string");
function invalid(): never { throw new ApiError(502, null); }
function numberId(id: number) { if (!positive(id)) throw new ApiError(404, null); return id; }
export function readStaffSession(value: StaffSession): StaffSession {
  if (!value || !positive(value.id) || typeof value.display_name !== "string" || !Array.isArray(value.resources) ||
      value.resources.some(x => !staffResources.includes(x)) || new Set(value.resources).size !== value.resources.length || !strings(value.unavailable) ||
      (value.analytics !== undefined && typeof value.analytics !== "boolean") ||
      (value.fiscal_receipts !== undefined && typeof value.fiscal_receipts !== "boolean") ||
      (value.refunds !== undefined && typeof value.refunds !== "boolean") ||
      (value.user_management !== undefined && typeof value.user_management !== "boolean") ||
      (value.support !== undefined && (!value.support || typeof value.support.reply !== "boolean" ||
        typeof value.support.close !== "boolean"))) invalid();
  return value;
}
export function readStaffRow<R extends StaffResource>(resource: R, value: StaffRows[R]): StaffRows[R] {
  if (!value) invalid();
  switch (resource) {
    case "users": {
      const row = value as StaffUser;
      if (!positive(row.id) || typeof row.display_name !== "string" || typeof row.is_active !== "boolean" ||
          !Array.isArray(row.roles) || row.roles.some(x => !["customer", "performer"].includes(x))) invalid(); break;
    }
    case "performers": {
      const row = value as StaffPerformer; readModeration(row);
      if (typeof row.display_name !== "string" || typeof row.description !== "string" || !Array.isArray(row.examples)) invalid();
      row.examples.forEach(readExample); break;
    }
    case "services": readOwnService(value as OwnService); break;
    case "security-cases": readCase(value as SecurityCase); break;
    case "orders": {
      const row = value as StaffOrder;
      if (!positive(row.id) || typeof row.title !== "string" || typeof row.description !== "string" || !strings(row.included) ||
          !positive(row.duration_days) || !row.buyer || !positive(row.buyer.id) || typeof row.buyer.name !== "string" ||
          !row.performer || !positive(row.performer.id) || typeof row.performer.name !== "string" || row.currency !== "RUB" ||
          ![row.price_amount, row.buyer_fee_percent, row.buyer_fee_amount, row.total_amount].every(x => typeof x === "string" && /^\d+\.\d{2}$/.test(x)) ||
          !["pending_acceptance", "awaiting_payment", "cancelled", "declined"].includes(row.status) || typeof row.created_at !== "string") invalid(); break;
    }
    case "events": {
      const row = value as StaffEvent;
      if (!positive(row.id) || (row.actor_id !== null && !positive(row.actor_id)) || typeof row.operation !== "string" ||
          typeof row.target !== "string" || !row.details || typeof row.details !== "object" || Array.isArray(row.details) || typeof row.created_at !== "string") invalid(); break;
    }
  }
  return value;
}
function readManagement(value: StaffUserManagement) {
  if (!value || typeof value.is_active !== "boolean" || typeof value.can_change_status !== "boolean" ||
      (value.telegram_username !== null && !telegramName(value.telegram_username))) invalid();
  return value;
}
function readRefund(value: StaffRefund) {
  if (!value || !positive(value.id) || !positive(value.ticket_id) || typeof value.amount !== "string" ||
      !/^\d+\.\d{2}$/.test(value.amount) || !["approved", "confirmed", "cancelled"].includes(value.status) ||
      typeof value.dispatched !== "boolean") invalid();
  return value;
}
export const staffClient = {
  async orderRefunds(id: number, signal?: AbortSignal) {
    const value = await apiRequest<StaffRefunds>(`staff/orders/${numberId(id)}/refunds/`, { signal });
    if (!value || typeof value.can_approve !== "boolean" || !Array.isArray(value.results)) invalid();
    value.results.forEach(readRefund);
    return value;
  },
  async approveRefund(id: number, ticket: number, amount: string, signal?: AbortSignal) {
    const value = readRefund(await apiMutation<StaffRefund>(`staff/orders/${numberId(id)}/refunds/`, "POST",
      { ticket_id: Number(numberId(ticket)), amount }, signal));
    if (value.ticket_id !== ticket) invalid();
    return value;
  },
  async executeRefund(id: number, refund: number, signal?: AbortSignal) {
    const value = readRefund(await apiMutation<StaffRefund>(`staff/orders/${numberId(id)}/refunds/${numberId(refund)}/execute/`,
      "POST", {}, signal));
    if (value.id !== refund) invalid();
    return value;
  },
  async userManagement(id: number, signal?: AbortSignal) {
    return readManagement(await apiRequest<StaffUserManagement>(`staff/users/${numberId(id)}/management/`, { signal }));
  },
  async setUserStatus(id: number, active: boolean, reason: string, signal?: AbortSignal) {
    return readManagement(await apiMutation<StaffUserManagement>(`staff/users/${numberId(id)}/management/`, "POST", { is_active: active, reason }, signal));
  },
  async userChats(id: number, page: number, signal?: AbortSignal) {
    const path = `staff/users/${numberId(id)}/conversations/`;
    return readServicePage(await apiRequest<Page<StaffUserChat>>(`${path}?page=${numberId(page)}`, { signal }), path, 1, value => {
      if (!value || !chatId(value.id) || typeof value.title !== "string" || typeof value.peer_name !== "string" ||
          typeof value.created_at !== "string" || !Number.isFinite(Date.parse(value.created_at))) invalid();
      return value;
    });
  },
  async reviewChat(id: number, conversation: string, reason: string, before: number | null, signal?: AbortSignal) {
    if (!chatId(conversation)) throw new ApiError(404, null);
    const value = await apiMutation<StaffChatReview>(`staff/users/${numberId(id)}/conversations/${conversation}/review/`, "POST",
      { reason, ...(before === null ? {} : { before: Number(numberId(before)) }) }, signal);
    if (!value || (value.next_before !== null && !positive(value.next_before)) ||
        !Array.isArray(value.results) || value.results.length > 25 || value.results.some(row => !row || !positive(row.id) ||
          typeof row.text !== "string" || typeof row.sender_name !== "string" || typeof row.has_attachment !== "boolean" ||
          typeof row.created_at !== "string" || !Number.isFinite(Date.parse(row.created_at)))) invalid();
    return value;
  },
  async analytics(days: AnalyticsDays, signal?: AbortSignal) {
    const value = await apiRequest<StaffAnalytics>(`staff/analytics/?days=${days}`, { signal });
    if (!value || value.days !== days || value.timezone !== "Europe/Moscow" || !Array.isArray(value.series) ||
        value.series.length !== days || value.series.some(row => !row || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
          activityMetrics.some(metric => !nonnegative(row[metric]))) ||
        !value.totals || activityMetrics.some(metric => !nonnegative(value.totals[metric])) ||
        !nonnegative(value.totals.captured_orders) || !value.queues ||
        ![value.queues.performers, value.queues.services, value.queues.support].every(nonnegative)) invalid();
    return value;
  },
  async fiscalReceipt(id: number, signal?: AbortSignal) {
    const value = await apiRequest<ReceiptStatus>(`staff/orders/${numberId(id)}/fiscal-receipt/`, { signal });
    if (!value || typeof value.can_publish !== "boolean") invalid();
    if (value.receipt !== null) readFiscalReceipt(value.receipt);
    return value;
  },
  async publishFiscalReceipt(id: number, value: FiscalReceipt, signal?: AbortSignal) {
    return readFiscalReceipt(await apiMutation<FiscalReceipt>(`staff/orders/${numberId(id)}/fiscal-receipt/`, "POST", value, signal));
  },
  async me(signal?: AbortSignal) { return readStaffSession(await apiRequest<StaffSession>("staff/me/", { signal })); },
  async list<R extends StaffResource>(resource: R, query = "", signal?: AbortSignal): Promise<Page<StaffRows[R]>> {
    return readServicePage(await apiRequest<Page<StaffRows[R]>>(`staff/${resource}/${query ? `?${query}` : ""}`, { signal }), `staff/${resource}/`, 1, value => readStaffRow(resource, value));
  },
  async detail<R extends Exclude<StaffResource, "security-cases">>(resource: R, id: number, signal?: AbortSignal): Promise<StaffRows[R]> {
    const value = readStaffRow(resource, await apiRequest<StaffRows[R]>(`staff/${resource}/${numberId(id)}/`, { signal }));
    if (("user_id" in value ? value.user_id : value.id) !== id) invalid();
    return value;
  },
  async caseContent(id: number, purpose: string, signal?: AbortSignal): Promise<StaffCase> {
    if (!purpose.trim() || purpose.trim().length > 500) throw new ApiError(400, null);
    const value = await apiRequest<StaffCase>(`staff/security-cases/${numberId(id)}/?${new URLSearchParams({ purpose: purpose.trim() })}`, { signal });
    readCase(value); readMessage(value.message);
    if (value.id !== id || value.message.id !== value.message_id || value.message.conversation_id !== value.conversation_id) invalid();
    return value;
  },
  async decideProfile(id: number, input: Version & { decision: StaffDecision; reason: string }, signal?: AbortSignal) {
    return readModeration(await apiMutation<PerformerModeration>(`staff/performers/${numberId(id)}/decision/`, "POST", input, signal));
  },
  async decideService(id: number, input: Version & { decision: StaffDecision; reason: string }, signal?: AbortSignal) {
    return readOwnService(await apiMutation<OwnService>(`staff/services/${numberId(id)}/decision/`, "POST", input, signal));
  },
  async decideCase(id: number, input: Version & { decision: "release" | "keep"; reason: string }, signal?: AbortSignal) {
    return readCase(await apiMutation<SecurityCase>(`staff/security-cases/${numberId(id)}/`, "POST", input, signal));
  },
};
