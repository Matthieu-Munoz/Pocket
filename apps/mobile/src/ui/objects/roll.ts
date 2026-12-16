// The figure's odometer columns, and when it rolls rather than cross-fades
// (06-motion-haptics § The signature moment: a write made here rolls it, a
// sync cross-fades it). Pure.

export type RollColumn = {
  /** The character shown at rest. */
  char: string;
  /** The digit rolled from (null: a still character). */
  from: number | null;
  /** The digit rolled to (null: a still character). */
  to: number | null;
  /** 0 for the rightmost digit: it moves first, `stagger-digit` apart. */
  order: number;
};

const digit = (c: string | undefined): number | null =>
  c !== undefined && c >= "0" && c <= "9" ? Number(c) : null;

/**
 * The odometer's columns from `from` to `to` (formatted amounts),
 * right-aligned so cents meet cents: each digit rolls from the digit in the
 * same place before (0 when there was none); signs, spaces, the comma and
 * `€` stay still.
 */
export function rollColumns(from: string, to: string): RollColumn[] {
  const a = [...from];
  const b = [...to];
  const shift = a.length - b.length;
  const cols: RollColumn[] = b.map((char, i) => {
    const target = digit(char);
    if (target === null) return { char, from: null, to: null, order: 0 };
    return { char, from: digit(a[i + shift]) ?? 0, to: target, order: 0 };
  });
  let order = 0;
  for (let i = cols.length - 1; i >= 0; i--) {
    const col = cols[i];
    if (col && col.to !== null) col.order = order++;
  }
  return cols;
}

/** What the hero shows, for comparing one render with the next. */
export type HeroState = {
  month: string;
  amount: number;
  /** `writes.ownWrites()`: changes with a write made on this phone. */
  key?: string;
};

/**
 * How the hero moves to its new figure: `roll` after a write made on the
 * phone (Add, validate, a delete), `fade` when a sync or a month change
 * moved it, `none` when the figure didn't change (or on arrival).
 */
export function heroChange(
  prev: HeroState | null,
  next: HeroState,
): "none" | "roll" | "fade" {
  if (prev === null) return "none";
  if (prev.month !== next.month) return "fade";
  if (prev.amount === next.amount) return "none";
  return prev.key !== next.key ? "roll" : "fade";
}
