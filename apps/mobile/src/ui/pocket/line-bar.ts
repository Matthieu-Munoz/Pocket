// The line progress bar's geometry (pocket-components § Line progress), pure.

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
