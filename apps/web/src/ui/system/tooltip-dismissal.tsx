"use client";

import { useEffect } from "react";
import { TOOLTIP_TRIGGER } from "./tooltip";

/**
 * Hover and keyboard focus use the same CSS entrance. Escape uses their
 * normal exit without moving focus or swallowing the host's key handling.
 * Keep the hint hidden until the trigger is entered or focused anew.
 */
export function TooltipDismissal() {
  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      const active = `[class~="${TOOLTIP_TRIGGER}"]:is(:hover, :focus-visible)`;
      for (const trigger of document.querySelectorAll(active)) {
        if (trigger.hasAttribute("data-tooltip-dismissed")) continue;
        trigger.setAttribute("data-tooltip-dismissed", "");
        const reset = () => {
          trigger.removeAttribute("data-tooltip-dismissed");
          trigger.removeEventListener("pointerenter", reset);
          trigger.removeEventListener("focus", reset);
        };
        trigger.addEventListener("pointerenter", reset);
        trigger.addEventListener("focus", reset);
      }
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, []);
  return null;
}
