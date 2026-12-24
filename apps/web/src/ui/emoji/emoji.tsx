// An emoji as Pocket draws it (quick add § Emoji): the Fluent 3D image, from
// the one sprite that holds the allowed set (scripts/emoji/sprite.mjs). The
// stored value stays the Unicode emoji; one the pack has no image for (an old
// row, a set that grew since) falls back to the system font. Decorative:
// whatever shows it names it.
import { EXPENSE_EMOJIS, emojiFile } from "@pocket/shared";
import { cx } from "@/ui/system/cx";
import styles from "./emoji.module.css";
import { spritePlace } from "./sprite";

/** Each emoji's place in the sprite. */
const FLUENT: ReadonlyMap<string, number> = new Map(
  EXPENSE_EMOJIS.map((emoji, i) => [emojiFile(emoji), i]),
);

export function Emoji({
  emoji,
  size,
  className,
}: {
  emoji: string;
  /** The side in CSS pixels, usually the icon size it stands in for. */
  size: number;
  className?: string;
}) {
  const file = emojiFile(emoji);
  const index = FLUENT.get(file);
  if (index === undefined) {
    return (
      <span
        aria-hidden
        className={cx("leading-none", className)}
        style={{ fontSize: `${size / 16}rem` }}
      >
        {emoji}
      </span>
    );
  }
  return (
    <span
      aria-hidden
      data-emoji={file}
      className={cx("block shrink-0 select-none", styles.sprite, className)}
      style={{
        width: size,
        height: size,
        ...spritePlace(index, EXPENSE_EMOJIS.length),
      }}
    />
  );
}
