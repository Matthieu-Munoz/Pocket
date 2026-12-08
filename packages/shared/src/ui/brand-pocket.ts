// The brand pocket's proportion (05-shape-elevation § Drawing it): a square
// whose top corners are √2/10 of its side (14.142 on the mark's 100 box) and
// whose bottom is a half circle. Pass the result to pocketPath.

/** `topRadius` and `depth` of the brand pocket on a `side` × `side` square. */
export function brandPocket(side: number): {
  topRadius: number;
  depth: number;
} {
  return { topRadius: (side * Math.SQRT2) / 10, depth: side / 2 };
}
