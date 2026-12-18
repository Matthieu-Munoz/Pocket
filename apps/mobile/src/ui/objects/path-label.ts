// A word on a chart in the pocket never sits on a line (D16.12, FC-02): it
// takes the first place clear of the lines under its own width, or, with no
// such place, the first one on a pocket-coloured backing.

type Point = { x: number; y: number };

/**
 * The heights a step line (across to the next day, then to its balance)
 * takes between `from` and `to`; y grows down. The line runs on to `end`
 * after its last point. Null: the line doesn't pass there.
 */
export function stepBand(
  points: readonly Point[],
  from: number,
  to: number,
  end = points.at(-1)?.x ?? 0,
): { top: number; bottom: number } | null {
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  points.forEach((p, i) => {
    const next = points[i + 1]?.x ?? Math.max(end, p.x);
    if (next < from || p.x > to) return;
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  });
  return top <= bottom ? { top, bottom } : null;
}

/**
 * The label's top: the first of `tops` where `height` of words stays clear
 * of `band` and inside the chart; else the first, kept inside and backed.
 */
export function clearTop(
  tops: readonly number[],
  height: number,
  band: { top: number; bottom: number } | null,
  chart: number,
): { top: number; backed: boolean } {
  const fits = (t: number) =>
    t >= 0 &&
    t + height <= chart &&
    (!band || t + height <= band.top || t >= band.bottom);
  const clear = tops.find(fits);
  if (clear !== undefined) return { top: clear, backed: false };
  const first = tops[0] ?? 0;
  return {
    top: Math.min(Math.max(0, first), Math.max(0, chart - height)),
    backed: true,
  };
}
