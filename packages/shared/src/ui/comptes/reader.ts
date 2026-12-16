import type { pathScale } from "../objects/account-objects";

type Points = Readonly<ReturnType<typeof pathScale>["points"]>;

/** Coordinates are local to the same drawing Home scaled. First choose
 * the nearest day. For today's two readings the nearer height wins.
 * At a tie, split the actual hit band, clipped at both chart edges. */
export function readingAt(points: Points, x: number, y: number) {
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

/** Unit is the platform’s layout pixel, independent of display density. */
export function readDirection(dx: number, dy: number) {
  const x = Math.abs(dx),
    y = Math.abs(dy);
  if (Math.max(x, y) < 6) return "waiting";
  return x > y ? "read" : "scroll";
}

export type ReadingGesture = {
  x: number;
  y: number;
  index: number | null;
  direction: ReturnType<typeof readDirection>;
};

export function beginReading(
  x: number,
  y: number,
  pinned: number | null,
): ReadingGesture {
  return { x, y, index: pinned, direction: "waiting" };
}

/** A drag never turns back into a tap, even if it ends where it began.
 * Once the page wins, later sideways movement cannot steal the scroll. */
export function moveReading(
  start: ReadingGesture,
  points: Points,
  x: number,
  y: number,
): ReadingGesture {
  const direction =
    start.direction === "waiting"
      ? readDirection(x - start.x, y - start.y)
      : start.direction;
  if (direction === "waiting") return start;
  return {
    ...start,
    direction,
    index: direction === "read" ? readingAt(points, x, y) : null,
  };
}

export function endReading(
  start: ReadingGesture,
  points: Points,
  x: number,
  y: number,
) {
  // Some devices coalesce the last movement into the release event.
  if (moveReading(start, points, x, y).direction !== "waiting") return null;
  const index = readingAt(points, x, y);
  return start.index === index ? null : index;
}
