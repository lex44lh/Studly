import { ApiError, apiMutation, apiRequest, pagePath } from "./client";

export const payoutChanged = "studly:payout-changed";
type Balance = Record<"accrued" | "held" | "available" | "reserved" | "paid" | "deficit", string> & {
  next_available_at?: string | null; blocked?: string;
};
export type PayoutSummary = {
  account_id: number;
  currency: "RUB";
  confirmed_order_count: number;
  requests_enabled?: boolean;
  details_enabled?: boolean;
} & ({ mode: "unavailable"; balance: null } | { mode: "sandbox"; balance: Balance } | { mode: "manual"; balance: Balance | null });

const statuses = ["requested", "processing", "paid", "failed", "cancelled"] as const;
export type PayoutRequest = {
  id: number;
  amount: string;
  status: typeof statuses[number];
  created_at: string;
  updated_at: string;
};
type PayoutPage = { count: number; next: string | null; previous: string | null; results: PayoutRequest[] };

const resource = "performer/payouts/";
const amount = /^\d+\.\d{2}$/;
const balanceFields = ["accrued", "held", "available", "reserved", "paid", "deficit"] as const;
const invalid = () => { throw new ApiError(502, null); };

function readPayout(row: PayoutRequest) {
  if (!row || !Number.isSafeInteger(row.id) || row.id <= 0 || typeof row.amount !== "string" || !amount.test(row.amount) ||
    !statuses.includes(row.status) || !Number.isFinite(Date.parse(row.created_at)) ||
    !Number.isFinite(Date.parse(row.updated_at))) invalid();
  return row;
}

export const payoutsClient = {
  async summary(actor: number, signal?: AbortSignal) {
    const data = await apiRequest<PayoutSummary>("performer/payout-balance/", { signal });
    if (!data || data.account_id !== actor || data.currency !== "RUB" ||
      !Number.isSafeInteger(data.confirmed_order_count) || data.confirmed_order_count < 0 ||
      (!["unavailable", "sandbox", "manual"].includes(data.mode)) ||
      [data.requests_enabled, data.details_enabled].some(flag => flag !== undefined && typeof flag !== "boolean")) invalid();
    const balance = data.balance;
    if ((data.mode === "sandbox" || data.requests_enabled) && !balance) invalid();
    if (balance && (balanceFields.some(key => typeof balance[key] !== "string" || !amount.test(balance[key])) ||
      (balance.blocked !== undefined && !amount.test(balance.blocked)) ||
      (balance.next_available_at != null && !Number.isFinite(Date.parse(balance.next_available_at))))) invalid();
    if (data.mode === "unavailable" && data.balance !== null) invalid();
    return data;
  },
  async history(page: string | null, signal?: AbortSignal) {
    const data = await apiRequest<PayoutPage>(page ? pagePath(page, resource) : resource, { signal });
    if (!data || !Number.isSafeInteger(data.count) || data.count < 0 || !Array.isArray(data.results)) invalid();
    if (data.next !== null) pagePath(data.next, resource);
    if (data.previous !== null) pagePath(data.previous, resource);
    data.results.forEach(readPayout);
    return data;
  },
  async request(value: string, key: string, signal: AbortSignal) {
    return readPayout(await apiMutation<PayoutRequest>(resource, "POST", { amount: value, request_key: key }, signal));
  },
};

export type PayoutDetailsInput = { recipient_name: string; account_number: string; bik: string };
type PayoutDetails = {
  details: { recipient_name: string; masked_account: string; bik: string; updated_at: string } | null;
};
const detailsResource = "performer/payout-details/";

function readDetails(value: PayoutDetails) {
  if (!value || (value.details !== null && (!value.details || typeof value.details.recipient_name !== "string" ||
    !/^•••• [0-9]{4}$/.test(value.details.masked_account) || !/^[0-9]{9}$/.test(value.details.bik) ||
    !Number.isFinite(Date.parse(value.details.updated_at))))) invalid();
  return value;
}

export const payoutDetailsClient = {
  async get(signal?: AbortSignal) {
    return readDetails(await apiRequest<PayoutDetails>(detailsResource, { signal }));
  },
  async save(data: PayoutDetailsInput, signal: AbortSignal) {
    return readDetails(await apiMutation<PayoutDetails>(detailsResource, "PUT", data, signal));
  },
};
