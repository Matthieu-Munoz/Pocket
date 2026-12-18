// The month reader's keys and taps (ahead.pocket.read). À venir's and
// Abonnements' readers are always on a month; Rapports' also reads all of
// them, a place past the last month (`null`).

const STEPS: Record<string, number> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
};

/**
 * Where a key takes the reader from month `reading` of `count`. Always on a
 * month: arrows step and stop at the ends, Home and End go to them. With
 * `all`: an arrow steps from the month read (from all of them, ← reads the
 * last); past the last, End and Escape come back to all (`null`); Home
 * reads the first. `undefined`: not the reader's key.
 */
export function readerKey(
  key: string,
  reading: number | null,
  count: number,
  { all = false }: { all?: boolean } = {},
): number | null | undefined {
  const last = count - 1;
  if (key === "Home") return 0;
  if (all && (key === "Escape" || key === "End")) return null;
  if (key === "End") return last;
  const step = STEPS[key];
  if (step === undefined) return undefined;
  const to = (reading ?? count) + step;
  if (all && to > last) return null;
  return Math.max(0, Math.min(last, to));
}

/** A tap: the month read again comes back to all (or the reader's own `clear`). */
export function readerTap(reading: number | null, at: number): number | null {
  return reading === at ? null : at;
}

/**
 * What a tap or drag on month `at` does. A tap that lands on the month read
 * when it began goes back to rest (`"clear"`, when the reader can). À venir
 * and Abonnements always read the month pointed at, the resting column too
 * (`index` is then their resting place, not a month read). With `all`
 * (Rapports), the month already read isn't read again: `undefined`.
 */
export function readerPoint(
  at: number,
  {
    index,
    initial,
    moved,
    canClear,
    all = false,
  }: {
    index: number | null;
    initial: number | null;
    moved: boolean;
    canClear: boolean;
    all?: boolean;
  },
): number | "clear" | undefined {
  if (!moved && canClear && at === initial) return "clear";
  if (all && at === index) return undefined;
  return at;
}
