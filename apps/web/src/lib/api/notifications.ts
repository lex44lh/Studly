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
  unread_count?: number;
  results: NotificationItem[];
};

const resource = "notifications/";
export const notificationsReadEvent = "studly:notification-read";
const target = /^(?:\/orders\/[1-9]\d*|\/chats\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|\/profile|\/payouts|\/help\?ticket=[1-9]\d*#help-operator|\/create-service\?id=[1-9]\d*)$/;

export const notificationsClient = {
  async list(page: string | null, signal: AbortSignal) {
    const data = await apiRequest<NotificationPage>(page ? pagePath(page, resource) : resource, { signal });
    if (!data || !Array.isArray(data.results) || typeof data.telegram_available !== "boolean" ||
      (data.unread_count !== undefined && (!Number.isSafeInteger(data.unread_count) || data.unread_count < 0)) ||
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
  async unreadCount(signal: AbortSignal) {
    const seen = new Set<number>();
    const pages = new Set<string>();
    let cursor: string | null = null;
    let count = 0;
    do {
      if (cursor && pages.has(cursor)) throw new ApiError(502, null);
      if (cursor) pages.add(cursor);
      const page = await notificationsClient.list(cursor, signal);
      if (page.unread_count !== undefined) return page.unread_count;
      for (const notification of page.results) {
        if (seen.has(notification.id)) continue;
        seen.add(notification.id);
        if (notification.unread) count++;
      }
      if (!page.next || count > 99) return count;
      cursor = page.next;
    } while (!signal.aborted);
    throw new DOMException("Aborted", "AbortError");
  },
  read(id: number, signal: AbortSignal) {
    return apiMutation<void>(`${resource}${id}/read/`, "POST", undefined, signal);
  },
};
