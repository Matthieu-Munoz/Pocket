// Activité's pocket bar, _Par ligne_ (D16.1, the lock's `.lines2`): the
// lines largest first, _Hors plan_ always last (it is the rest), each inner
// cut the same 4dp slant on both sides so every gap is a parallel 3dp strip.
import type { ActivitySegment } from "@pocket/shared";
import { lock, size, space } from "@pocket/tokens";

/** The cut's lean across the bar's height (the lock's `calc(100% - 4px)`). */
export const barCut = {
  slant: space[1],
  gap: lock.space.tight,
  /** The lock's `min-width: 12px`: a small line stays a small part. */
  least: space[3],
  /** An icon shows with this much room on each side, or not at all. */
  iconRoom: space["1half"],
} as const;

/** The parts drawn, in their order: _Hors plan_ closes the bar. */
export function barParts(
  segments: readonly ActivitySegment[],
): ActivitySegment[] {
  const drawn = segments.filter((part) => part.share > 0);
  return [
    ...drawn.filter((part) => part.group !== null),
    ...drawn.filter((part) => part.group === null),
  ];
}

/** One rule: the icon when the part holds it with room on each side. */
export function showsIcon(width: number, icon: number = size.iconDense) {
  return width >= icon + 2 * barCut.iconRoom;
}

/**
 * The skew that leans a part's sides by the slant across the bar (negative:
 * the top ends further right, as the lock's cut).
 */
export function cutSkew(height: number = size.touchTarget) {
  return `${-((Math.atan(barCut.slant / height) * 180) / Math.PI)}deg`;
}

/**
 * Where a part's drawing stands against its own place in the bar: inner
 * sides come in by half the gap (the slant does the rest), the bar's own
 * ends go out by the slant so the bar's rounded corners cut them straight.
 * Before _Hors plan_, whose tile is upright, a line keeps its slant as the
 * lock draws it, and comes in by half of it more: the gap is the full 3dp at
 * the top, where the slant leans towards the tile (FX-13).
 */
export function partInsets(index: number, count: number, beforeRest = false) {
  const half = barCut.gap / 2;
  return {
    left: index === 0 ? -barCut.slant : half,
    right:
      index === count - 1
        ? -barCut.slant
        : beforeRest
          ? half + barCut.slant / 2
          : half,
  };
}
