// How many of the wrapped tickets two rows hold (pocket-objects § Ticket).
// Pure; ticket.tsx measures and draws.

/**
 * `tops`: for each day, its tickets' tops in the order drawn. The number of
 * days that fit whole in the first two rows; null: they all do. The first
 * day always shows.
 */
export function daysInTwoRows(
  tops: readonly (readonly number[])[],
): number | null {
  const rows = [...new Set(tops.flat())].sort((a, b) => a - b);
  const third = rows[2];
  if (third === undefined) return null;
  const out = tops.findIndex((day) => day.some((top) => top >= third));
  return out < 0 ? null : Math.max(1, out);
}
