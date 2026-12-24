"use client";

import { useEffect } from "react";
import { cx } from "@/ui/system/cx";
import { whenIdle } from "@/ui/system/when-idle";
import styles from "./emoji.module.css";

/**
 * Asks for the emojis' one image once the page has loaded and is idle, on
 * every page and whatever the budget holds: no request says that an emoji is
 * drawn, or which. Until then each keeps its place, empty.
 */
export function EmojiReady() {
  useEffect(() => {
    const { dataset } = document.documentElement;
    let cancel = () => {};
    const ask = () => {
      cancel = whenIdle(() => {
        dataset.emojiReady = "";
      });
    };
    if (document.readyState === "complete") ask();
    else window.addEventListener("load", ask, { once: true });
    return () => {
      window.removeEventListener("load", ask);
      cancel();
    };
  }, []);
  return <span aria-hidden className={cx(styles.sprite, styles.ready)} />;
}
