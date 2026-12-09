import { ApiError, apiMutation, apiRequest, pagePath } from "./client";

const statuses = ["requested", "processing", "paid", "failed", "cancelled"] as const;
const amounts = ["accrued", "held", "available", "reserved", "paid", "deficit"] as const;
const money = /^\d+\.\d{2}$/;
const time = (value: string) => typeof value === "string" && Number.isFinite(Date.parse(value));
const invalid = (): never => { throw new ApiError(502, null); };
const detailsPath = "performer/payout-details/";
const historyPath = "performer/payouts/";

type Payout = { id: number; amount: string; status: (typeof statuses)[number]; created_at: string; updated_at: string };
type Summary = {
  account_id: number; currency: "RUB"; mode: "unavailable" | "sandbox" | "manual";
  balance: Record<(typeof amounts)[number], string> | null; details_enabled?: boolean; requests_enabled?: boolean;
};
type Details = { details: { recipient_name: string; masked_account: string; bik: string; updated_at: string } | null };
type History = { results: Payout[]; count: number; next: string | null; previous: string | null };
export type PayoutDetailsInput = { recipient_name: string; account_number: string; bik: string };

function readPayout(value: Payout) {
  if (!value || !Number.isSafeInteger(value.id) || value.id < 1 || typeof value.amount !== "string" ||
    !money.test(value.amount) || !statuses.includes(value.status) || !time(value.created_at) || !time(value.updated_at)) invalid();
  return value;
}

function readDetails(value: Details) {
  if (!value || (value.details !== null && (!value.details || typeof value.details.recipient_name !== "string" ||
    !/^•••• [0-9]{4}$/.test(value.details.masked_account) || !/^[0-9]{9}$/.test(value.details.bik) ||
    !time(value.details.updated_at)))) invalid();
  return value;
}

export const payoutsClient = {
  async summary(viewer: number, signal: AbortSignal) {
    const value = await apiRequest<Summary>("performer/payout-balance/", { signal });
    if (!value || value.account_id !== viewer || value.currency !== "RUB" ||
      !["unavailable", "sandbox", "manual"].includes(value.mode) ||
      [value.details_enabled, value.requests_enabled].some(flag => flag !== undefined && typeof flag !== "boolean")) invalid();
    if (value.balance !== null && (!value.balance || amounts.some(key => typeof value.balance![key] !== "string" || !money.test(value.balance![key])))) invalid();
    return value;
  },
  async history(cursor: string | null, signal: AbortSignal) {
    const value = await apiRequest<History>(cursor ? pagePath(cursor, historyPath) : historyPath, { signal });
    if (!value || !Array.isArray(value.results) || !Number.isSafeInteger(value.count) || value.count < 0 ||
      ![value.next, value.previous].every(link => link === null || typeof link === "string")) invalid();
    if (value.next) pagePath(value.next, historyPath);
    if (value.previous) pagePath(value.previous, historyPath);
    value.results.forEach(readPayout);
    return value;
  },
  async request(amount: string, key: string, signal: AbortSignal) {
    return readPayout(await apiMutation<Payout>(historyPath, "POST", { amount, request_key: key }, signal));
  },
  async details(signal: AbortSignal) {
    return readDetails(await apiRequest<Details>(detailsPath, { signal }));
  },
  async saveDetails(input: PayoutDetailsInput, signal: AbortSignal) {
    return readDetails(await apiMutation<Details>(detailsPath, "PUT", input, signal));
  },
};
