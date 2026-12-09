// The pure parts of Home's visuals: the line progress bar's geometry
// (pocket-components § Line progress), the hero's odometer columns and when
// the hero rolls rather than cross-fades (06-motion-haptics § The signature
// moment: a write made here rolls it, a sync cross-fades it).

/** The bar's values (the home-shared `LineProgressView.bar`). */
export type BarValues = { spent: number; planned: number; carried: number };

export type BarGeometry = {
  /** The group-accent fill's width, from the start. */
  fill: number;
  /** The plan mark's position when over plan; null otherwise. */
  mark: number | null;
  /** Where the overspend stripes start (to the end); null when not over. */
  stripesFrom: number | null;
  /** The rollover marker: where the carried amount starts; null without a positive carry. */
  rollover: number | null;
};

/** A 1 € expense on a 500 € line still shows a dot. */
const MIN_FILL = 6;
/** A line 10 times over still shows its plan mark. */
const MIN_MARK = 8;

export function barGeometry(v: BarValues, width: number): BarGeometry {
  const { spent, planned, carried } = v;
  if (spent > planned) {
    if (planned <= 0)
      return { fill: 0, mark: 0, stripesFrom: 0, rollover: null };
    const mark = Math.max(MIN_MARK, Math.round((planned / spent) * width));
    return { fill: mark, mark, stripesFrom: mark, rollover: null };
  }
  const fill =
    spent <= 0 || planned <= 0
      ? 0
      : Math.max(MIN_FILL, Math.round((spent / planned) * width));
  const rollover =
    carried > 0 && planned > 0
      ? Math.round(((planned - carried) / planned) * width)
      : null;
  return { fill, mark: null, stripesFrom: null, rollover };
}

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
  /** `localWriteKey` (and Home's own writes): changes with a write made here. */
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

/**
 * A key that changes when the phone writes (a queued create, edit or delete),
 * and not when the server's rows change: the transactions not yet on the
 * server, with their versions.
 */
export function localWriteKey(data: {
  transactions: { id: string; updatedAt: string; deletedAt: string | null }[];
  delivery: Record<string, string>;
}): string {
  const parts: string[] = [];
  for (const tx of data.transactions) {
    if ((data.delivery[tx.id] ?? "sent") === "sent") continue;
    parts.push(`${tx.id}@${tx.updatedAt}@${tx.deletedAt ?? ""}`);
  }
  return parts.sort().join("|");
}
