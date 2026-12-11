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
  unread_conversation_count?: number;
  results: NotificationItem[];
};

const resource = "notifications/";
export const conversationReadEvent = "studly:conversation-read";
export const notificationsReadEvent = "studly:notification-read";
const chatLink = /^\/chats\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const validCount = (value: number | undefined) => value === undefined || (Number.isSafeInteger(value) && value >= 0);
const target = /^(?:\/orders\/[1-9]\d*|\/profile|\/payouts|\/help\?ticket=[1-9]\d*#help-operator|\/create-service\?id=[1-9]\d*)$/;

async function fetchPage(page: string | null, signal: AbortSignal) {
  const data = await apiRequest<NotificationPage>(page ? pagePath(page, resource) : resource, { signal });
  if (!data || !Array.isArray(data.results) ||
      !validCount(data.unread_count) || !validCount(data.unread_conversation_count) ||
      data.results.some(item => !item || !Number.isSafeInteger(item.id) || item.id < 1 || typeof item.unread !== "boolean")) {
    throw new ApiError(502, null);
  }
  for (const cursor of [data.next, data.previous]) {
    if (cursor === null) continue;
    if (typeof cursor !== "string") throw new ApiError(502, null);
    pagePath(cursor, resource);
  }
  return data;
}

function isChatMessage(item: NotificationItem) {
  return typeof item.href === "string" && chatLink.test(item.href) &&
    typeof item.title === "string" && /^Новое сообщение(?: в чате(?: STUDLY)?)?$/iu.test(item.title.trim());
}

async function* notificationPages(signal: AbortSignal) {
  const visited = new Set<string>();
  let cursor: string | null = null;
  do {
    const key = cursor ? pagePath(cursor, resource) : resource;
    if (visited.has(key)) throw new ApiError(502, null);
    visited.add(key);
    const page = await fetchPage(cursor, signal);
    yield page;
    cursor = page.next;
  } while (cursor && !signal.aborted);
}

async function postRead(id: number, signal: AbortSignal) {
  await apiMutation<void>(`${resource}${id}/read/`, "POST", undefined, signal);
}

function notifyRead() {
  window.dispatchEvent(new Event(notificationsReadEvent));
}

export const notificationsClient = {
  async list(page: string | null, signal: AbortSignal) {
    const data = await fetchPage(page, signal);
    if (typeof data.telegram_available !== "boolean" ||
      data.results.some(item => typeof item.title !== "string" || (item.body !== undefined && typeof item.body !== "string") ||
        typeof item.href !== "string" || (!target.test(item.href) && !chatLink.test(item.href)) ||
        typeof item.created_at !== "string" || !Number.isFinite(Date.parse(item.created_at)))) {
      throw new ApiError(502, null);
    }
    return { ...data, results: data.results.filter(item => !isChatMessage(item)) };
  },
  async unreadCounts(signal: AbortSignal) {
    const seen = new Set<number>();
    let total: number | undefined;
    let conversations: number | undefined;
    let activity = 0;
    for await (const page of notificationPages(signal)) {
      total ??= page.unread_count;
      conversations ??= page.unread_conversation_count;
      for (const item of page.results) {
        if (item.unread && !seen.has(item.id)) {
          seen.add(item.id);
          if (!isChatMessage(item)) activity++;
        }
      }
      if (activity > 99 || (total !== undefined && seen.size >= total)) break;
    }
    signal.throwIfAborted();
    return { notifications: activity, conversations };
  },
  async read(id: number, signal: AbortSignal) {
    await postRead(id, signal);
    notifyRead();
  },
  async readUnread(signal: AbortSignal, onRead?: (id: number) => void) {
    const ids = new Set<number>();
    for await (const page of notificationPages(signal)) {
      for (const item of page.results) {
        if (item.unread && !isChatMessage(item)) ids.add(item.id);
      }
    }
    let changed = false;
    try {
      for (const id of ids) {
        signal.throwIfAborted();
        await postRead(id, signal);
        changed = true;
        onRead?.(id);
      }
    } finally {
      if (changed) notifyRead();
    }
  },
};
