"use client";

import { useEffect, useRef } from "react";
import { cx } from "@/ui/system/cx";
import { whenIdle } from "@/ui/system/when-idle";
import styles from "./emoji.module.css";

/** The page's files may never all come: the image is asked for by then. */
const AT_LAST_MS = 10_000;

/**
 * Asks for the emojis' one image once the page has loaded and is idle, on
 * every page and whatever the budget holds: no request says that an emoji is
 * drawn, or which. Until it has come each keeps its place, empty. One that
 * didn't come is asked for again as another page opens, or the tab is shown.
 */
export function EmojiReady() {
  const corner = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const { dataset } = document.documentElement;
    let state: "waiting" | "asked" | "failed" | "left" = "waiting";
    let cancel = () => {};
    const ask = () => {
      const el = corner.current;
      if (!el || state === "asked" || state === "left") return;
      state = "asked";
      // The one element that names the file until it is here.
      el.dataset.ask = "";
      const image = new Image();
      image.onload = () => {
        dataset.emojiReady = "";
      };
      image.onerror = () => {
        delete el.dataset.ask;
        if (state === "asked") state = "failed";
      };
      image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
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
    document.addEventListener("visibilitychange", again);
    window.navigation?.addEventListener("currententrychange", again);
    return () => {
      state = "left";
      clearTimeout(last);
      cancel();
      window.removeEventListener("load", soon);
      document.removeEventListener("visibilitychange", again);
      window.navigation?.removeEventListener("currententrychange", again);
    };
  }, []);
  return (
    <span
      ref={corner}
      aria-hidden
      className={cx(styles.sprite, styles.ready)}
    />
  );
}
