// The lines that start after the month shown (plan.md § States): Plan says
// how many start in the first such month, _2 lignes ne commencent qu’en
// mars_, and shows those when pressed. Pure.
import type { Line, MonthKey } from "@pocket/shared";

export type LaterLines = { from: MonthKey; lines: Line[] };

const startOf = (line: Line): MonthKey =>
  line.frequency === "once"
    ? (line.anchorMonth ?? line.startMonth)
    : line.startMonth;

/** The live lines that start next after `month`, in the plan's order; null when none does. */
export function laterLines(
  lines: readonly Line[],
  month: MonthKey,
): LaterLines | null {
  const later = lines.filter(
    (l) => l.archivedAt === null && startOf(l) > month,
  );
  const [from] = later.map(startOf).sort();
  if (!from) return null;
  return {
    from,
    lines: later
      .filter((l) => startOf(l) === from)
      .sort((a, b) => a.sortOrder - b.sortOrder),
  };
}
