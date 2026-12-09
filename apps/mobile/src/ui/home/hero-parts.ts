// The hero figure's two type sizes and its shrink-to-fit (pocket-components
// § Hero amount): euros in `amount.hero`, the `,65 €` part in
// `amount.heroCents`; too wide, the size steps down 2sp at a time to the
// floor (44sp on Android).
import { type } from "@pocket/tokens";

const HERO = type.amount.hero;
const STEP = 2;

/** `785,65 €` → `785` and `,65 €`; a figure with no cents stays whole. */
export function heroPartsOf(text: string): { euros: string; rest: string } {
  const comma = text.lastIndexOf(",");
  if (comma < 0) return { euros: text, rest: "" };
  return { euros: text.slice(0, comma), rest: text.slice(comma) };
}

/** The figure's font size for `naturalWidth` (measured at full size) in `room`. */
export function fitSize(naturalWidth: number, room: number): number {
  if (naturalWidth <= 0 || room <= 0) return HERO.fontSize;
  let size = HERO.fontSize;
  while (
    size > HERO.minFontSize &&
    naturalWidth * (size / HERO.fontSize) > room
  )
    size -= STEP;
  return Math.max(size, HERO.minFontSize);
}
