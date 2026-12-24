"use client";

import { useEffect } from "react";
import { whenIdle } from "@/ui/system/when-idle";

/** The file the style sheet names. */
const SPRITE = new URL("./sprite.webp", import.meta.url).href;

/** The page's files may never all come: the image is asked for by then. */
const AT_LAST_MS = 10_000;
/** How often a page load asks by itself. */
const TIMES = 3;
let times = 0;

/**
 * Asks for the emojis' one image once the page has loaded and is idle, on
 * every page and whatever the budget holds: no request says that an emoji is
 * drawn, or which. Until it has come each keeps its place, empty. One that
 * didn't come is asked for again as another page opens, a few times at most,
 * and whenever the tab is shown.
 */
export function EmojiReady() {
  useEffect(() => {
    const { dataset } = document.documentElement;
    let state: "waiting" | "asked" | "failed" | "left" = "waiting";
    let cancel = () => {};
    const ask = () => {
      if (state === "asked" || state === "left") return;
      state = "asked";
      times++;
      const image = new Image();
      image.onload = () => {
        dataset.emojiReady = "";
      };
      image.onerror = () => {
        if (state === "asked") state = "failed";
      };
      image.src = SPRITE;
    };
    const soon = () => {
      clearTimeout(last);
      cancel = whenIdle(ask);
    };
    const last = setTimeout(ask, AT_LAST_MS);
    if (document.readyState === "complete") soon();
    else window.addEventListener("load", soon, { once: true });
    const again = () => {
      if (state === "failed" && !document.hidden) ask();
    };
    const moved = (e: NavigationCurrentEntryChangeEvent) => {
      // The router also writes the entry on screen again.
      if (e.navigationType !== "replace" && times < TIMES) again();
    };
    document.addEventListener("visibilitychange", again);
    window.navigation?.addEventListener("currententrychange", moved);
    return () => {
      state = "left";
      clearTimeout(last);
      cancel();
      window.removeEventListener("load", soon);
      document.removeEventListener("visibilitychange", again);
      window.navigation?.removeEventListener("currententrychange", moved);
    };
  }, []);
  return null;
}
