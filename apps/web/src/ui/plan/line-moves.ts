// _Monter_ / _Descendre_ on a line (plan.md): a line moves among the lines
// drawn beside it, its group's of one kind in the month shown. A line the
// month doesn't show keeps its place, so one press is always one step on the
// screen. Pure: Plan's screen sends the patches.
import type { Id, Line } from "@pocket/shared";

/** The line drawn `by` places away, or null at the edge (or not drawn). */
export function lineNeighbour(
  drawn: readonly Line[],
  line: Pick<Line, "id">,
  by: -1 | 1,
): Line | null {
  const i = drawn.findIndex((l) => l.id === line.id);
  return i < 0 ? null : (drawn[i + by] ?? null);
}

/**
 * The sortOrder writes that move `line` past its drawn neighbour: the two
 * swap theirs. Two on one sortOrder can't: then the group's lines (`lines`,
 * the hidden ones too) are numbered again in their new order.
 */
export function lineMovePatches(
  lines: readonly Line[],
  drawn: readonly Line[],
  line: Line,
  by: -1 | 1,
): { id: Id; sortOrder: number }[] {
  const other = lineNeighbour(drawn, line, by);
  if (!other) return [];
  if (other.sortOrder !== line.sortOrder) {
    return [
      { id: line.id, sortOrder: other.sortOrder },
      { id: other.id, sortOrder: line.sortOrder },
    ];
  }
  const order = lines
    .filter((l) => l.groupId === line.groupId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const i = order.findIndex((l) => l.id === line.id);
  const j = order.findIndex((l) => l.id === other.id);
  order[i] = other;
  order[j] = line;
  return order.flatMap((l, index) =>
    l.sortOrder === index ? [] : [{ id: l.id, sortOrder: index }],
  );
}
