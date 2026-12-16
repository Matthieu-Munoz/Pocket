import type { pathScale } from "../objects/account-objects";

/** Coordinates are local to the same drawing Home scaled. First choose
 * the nearest day. For today's two readings the nearer height wins.
 * At a tie, split the actual hit band, clipped at both chart edges. */
export function readingAt(
  points: Readonly<ReturnType<typeof pathScale>["points"]>,
  x: number,
  y: number,
) {
  const first = points[0];
  if (!first) return null;
  let index = 0;
  let point = first;
  for (const [i, p] of points.entries()) {
    if (Math.abs(x - p.x) < Math.abs(x - point.x)) {
      point = p;
      index = i;
    }
  }
  const next = points[index + 1];
  if (!next || next.x !== point.x) return index;
  const real = Math.abs(y - point.y),
    planned = Math.abs(y - next.y);
  if (real !== planned) return real < planned ? index : index + 1;
  const left = ((points[index - 1]?.x ?? point.x) + point.x) / 2;
  const right = ((points[index + 2]?.x ?? point.x) + point.x) / 2;
  return x < (left + right) / 2 ? index : index + 1;
}
