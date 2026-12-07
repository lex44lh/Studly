import { ApiError, apiMutation, apiRequest, pagePath } from "./client";

export type NotificationItem = {
  id: number;
  title: string;
  body?: string;
  href: string;
  created_at: string;
  unread: boolean;
};

type NotificationPage = {
  next: string | null;
  previous: string | null;
  telegram_available: boolean;
  results: NotificationItem[];
};

const resource = "notifications/";
const target = /^(?:\/orders\/[1-9]\d*|\/chats\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|\/profile|\/create-service\?id=[1-9]\d*)$/;

export const notificationsClient = {
  async list(page: string | null, signal: AbortSignal) {
    const data = await apiRequest<NotificationPage>(page ? pagePath(page, resource) : resource, { signal });
    if (!data || !Array.isArray(data.results) || typeof data.telegram_available !== "boolean" ||
      data.results.some(item => !item || !Number.isSafeInteger(item.id) || item.id < 1 ||
        typeof item.title !== "string" || (item.body !== undefined && typeof item.body !== "string") ||
        typeof item.href !== "string" || !target.test(item.href) || typeof item.created_at !== "string" ||
        !Number.isFinite(Date.parse(item.created_at)) || typeof item.unread !== "boolean")) {
      throw new ApiError(502, null);
    }
    for (const cursor of [data.next, data.previous]) {
      if (cursor === null) continue;
      if (typeof cursor !== "string") throw new ApiError(502, null);
      pagePath(cursor, resource);
    }
    return data;
  },
  read(id: number, signal: AbortSignal) {
    return apiMutation<void>(`${resource}${id}/read/`, "POST", undefined, signal);
  },
};
