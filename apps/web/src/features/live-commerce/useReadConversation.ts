"use client";

import { useEffect, useRef, type RefObject } from "react";
import { commerceClient } from "@/lib/api/commerce";
import { conversationReadEvent } from "@/lib/api/notifications";
import { captureIdentity, createIdentityController } from "@/lib/api/session";

export function useReadConversation(
  id: string, viewer: number, previous: number | undefined, incoming: number | undefined,
  stream: RefObject<HTMLDivElement | null>,
) {
  const confirmed = useRef(0);

  useEffect(() => {
    const viewport = stream.current;
    if (typeof document === "undefined" || !viewport || previous === undefined || !incoming || incoming <= Math.max(previous, confirmed.current)) return;

    const controller = createIdentityController(captureIdentity(viewer));
    let pending = false;
    function markVisible() {
      if (!viewport || document.visibilityState !== "visible" || pending || controller.signal.aborted) return;
      const viewportBox = viewport.getBoundingClientRect();
      const windowTop = window.visualViewport?.offsetTop ?? 0;
      const visibleTop = Math.max(viewportBox.top, windowTop);
      const visibleBottom = Math.min(viewportBox.bottom, windowTop + (window.visualViewport?.height ?? window.innerHeight));
      let through = Math.max(previous ?? 0, confirmed.current);
      for (const message of viewport.querySelectorAll<HTMLElement>("[data-incoming-sequence]")) {
        const sequence = Number(message.dataset.incomingSequence);
        if (sequence <= through) continue;
        const box = message.getBoundingClientRect();
        if (box.bottom > visibleTop && box.top < visibleBottom) through = sequence;
      }
      if (through <= Math.max(previous ?? 0, confirmed.current)) return;

      pending = true;
      void commerceClient.readConversationThrough(id, through, controller.signal).then(sequence => {
        if (controller.signal.aborted) return;
        confirmed.current = Math.max(confirmed.current, sequence);
        pending = false;
        window.dispatchEvent(new Event(conversationReadEvent));
        markVisible();
      }).catch(() => {
        pending = false;
      });
    }
    const frame = requestAnimationFrame(markVisible);
    viewport.addEventListener("scroll", markVisible, { passive: true });
    window.addEventListener("focus", markVisible);
    window.visualViewport?.addEventListener("resize", markVisible);
    document.addEventListener("visibilitychange", markVisible);
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      viewport.removeEventListener("scroll", markVisible);
      window.removeEventListener("focus", markVisible);
      window.visualViewport?.removeEventListener("resize", markVisible);
      document.removeEventListener("visibilitychange", markVisible);
    };
  }, [id, viewer, previous, incoming, stream]);
}
