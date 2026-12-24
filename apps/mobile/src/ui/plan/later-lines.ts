// The lines that start after the month shown (plan.md § States): Plan says
// how many start in the first such month, _2 lignes ne commencent qu’en
// mars_, and pressed, shows them all, each with its month. Pure.
import type { Line, MonthKey } from "@pocket/shared";

export type LaterLines = {
  /** The first month one starts in, and how many do. */
  from: MonthKey;
  count: number;
  /** All of them, the next to start first, each with its month. */
  lines: { line: Line; from: MonthKey }[];
};

const startOf = (line: Line): MonthKey =>
  line.frequency === "once"
    ? (line.anchorMonth ?? line.startMonth)
    : line.startMonth;

/** The live lines that start after `month`; null when none does. */
export function laterLines(
  lines: readonly Line[],
  month: MonthKey,
): LaterLines | null {
  const later = lines
    .filter((l) => l.archivedAt === null && startOf(l) > month)
    .map((line) => ({ line, from: startOf(line) }))
    .sort(
      (a, b) =>
        a.from.localeCompare(b.from) || a.line.sortOrder - b.line.sortOrder,
    );
  const from = later[0]?.from;
  if (!from) return null;
  return {
    from,
    count: later.filter((l) => l.from === from).length,
    lines: later,
  };
}
