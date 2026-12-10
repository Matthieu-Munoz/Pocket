// An emoji as Pocket draws it (quick add § Emoji): the Fluent 3D image
// served from `/emoji/<emojiFile>.webp`, generated for the allowed set by
// scripts/emoji/build.mjs. The stored value stays the Unicode emoji; one the
// pack has no image for (an old row, a set that grew since) falls back to
// the system font. Decorative: whatever shows it names it.
import { EXPENSE_EMOJIS, emojiFile } from "@pocket/shared";
import Image from "next/image";
import { cx } from "@/ui/system/cx";

/** The images the app serves: one per emoji of the set. */
const FLUENT: ReadonlySet<string> = new Set(EXPENSE_EMOJIS.map(emojiFile));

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
  if (!FLUENT.has(file)) {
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
    // 96 × 96 WebP, already small: served as they are, no optimizer.
    <Image
      src={`/emoji/${file}.webp`}
      alt=""
      width={size}
      height={size}
      unoptimized
      draggable={false}
      className={cx("shrink-0 select-none", className)}
    />
  );
}
