import { cx } from "@/ui/system/cx";
import styles from "./emoji.module.css";

/**
 * Asks for the emojis' one image as the app opens, on every page and whatever
 * the budget holds: no request says that an emoji is drawn, or which.
 */
export function EmojiReady() {
  return <span aria-hidden className={cx(styles.sprite, styles.ready)} />;
}
