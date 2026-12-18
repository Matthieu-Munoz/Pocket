/** The item a key moves to in a menu of `count` items (wraps), or null when the key isn't a move. */
export function nextMenuIndex(
  key: string,
  current: number,
  count: number,
): number | null {
  if (count === 0) return null;
  switch (key) {
    case "ArrowDown":
      return current < 0 ? 0 : (current + 1) % count;
    case "ArrowUp":
      return current < 0 ? count - 1 : (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Type-ahead: the next item after `current` whose label starts with the
 * typed letter (accents and case ignored), wrapping; null when the key is
 * not a single letter or digit, or nothing matches.
 */
export function typeAheadIndex(
  key: string,
  current: number,
  labels: readonly string[],
): number | null {
  if (!/^[\p{L}\p{N}]$/u.test(key)) return null;
  const letter = fold(key);
  for (let step = 1; step <= labels.length; step++) {
    const i = (current + step + labels.length) % labels.length;
    if (fold(labels[i] ?? "").startsWith(letter)) return i;
  }
  return null;
}

type Ordered = { label: string; destructive?: boolean };

/** The order a menu draws its items: regular ones, then destructive ones after the divider. */
export function menuOrder<T extends Ordered>(items: readonly T[]): T[] {
  return [
    ...items.filter((i) => !i.destructive),
    ...items.filter((i) => i.destructive),
  ];
}

/**
 * Type-ahead over a menu's items in drawn order, on their labels: an item's
 * text also holds its icon's ligature name ("edit", "delete"), which must not
 * match.
 */
export function menuTypeAhead(
  key: string,
  current: number,
  items: readonly Ordered[],
): number | null {
  return typeAheadIndex(
    key,
    current,
    menuOrder(items).map((i) => i.label),
  );
}

/**
 * Where focus goes as a menu opens (WC3; APG menu button): its first item,
 * on every open, so a screen reader's activation (a click) lands in the
 * menu too. The ring shows only when the keyboard opened it.
 */
export function focusOnOpen(byKeyboard: boolean): FocusOptions & {
  focusVisible: boolean;
} {
  return { focusVisible: byKeyboard };
}
