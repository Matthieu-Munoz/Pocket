// What the tour's page decides, apart from its drawing. The sums and the
// words are the shared model's (@pocket/shared, tour.ts).
import {
  type DiscoveryRecord,
  type FeatureKey,
  type SetupState,
  TOUR_END,
  TOUR_LAST_MONTH,
  TOUR_TRIES,
  type TourState,
  tourMade,
} from "@pocket/shared";
import { firstRunRedirect, TOUR_PATH } from "@/app/setup/first-run";
import { type Key, pressKey } from "@/ui/add/amount";

/** `setup`: the tour was seen here and setup is what comes next. */
export type TourMode = "first" | "replay" | "setup";

/** Who opened `/tour`, decided once, as it opens. */
export function tourMode(
  setup: SetupState,
  {
    tour,
    later,
    again,
  }: Pick<DiscoveryRecord, "tour"> & {
    /** _Plus tard_ was said in this session: setup is not forced. */
    later: boolean;
    /** _Refaire le tour_ was pressed. */
    again: boolean;
  },
): TourMode {
  if (again) return "replay";
  const next = firstRunRedirect(setup, { tour: tour && !later });
  if (next === null) return "replay";
  return next === TOUR_PATH ? "first" : "setup";
}

export type TourFoot = "none" | "continue" | "add" | "test" | "end";

/** What the bottom holds. `settling`: the last line's colour is still going in. */
export function tourFoot(s: TourState, settling: boolean): TourFoot {
  if (s.gesture === TOUR_END) return "end";
  if (tourMade(s)) return settling ? "none" : "continue";
  if (s.gesture === 2) return "add";
  return s.gesture === 3 ? "test" : "none";
}

/** The features whose gesture was made. */
export function triesMade(s: TourState): FeatureKey[] {
  return TOUR_TRIES.filter(
    (key, gesture): key is FeatureKey =>
      key !== null &&
      (gesture < s.gesture || (gesture === s.gesture && tourMade(s))),
  );
}

type Span = { left: number; width: number };

/** How far across a line the finger is, 0 to 1. */
export const strokeAt = (x: number, { left, width }: Span) =>
  width > 0 ? Math.max(0, Math.min(1, (x - left) / width)) : 0;

/** The month under the finger. */
export const monthAt = (x: number, box: Span) =>
  Math.min(
    TOUR_LAST_MONTH,
    Math.floor(strokeAt(x, box) * (TOUR_LAST_MONTH + 1)),
  );

/** The example's amounts stay in its month: four digits before the comma. */
const NOTE_DIGITS = 4;

/** A key on the note's amount; refused, the amount stays as it is. */
export function noteKey(raw: string, key: Key): string {
  const step = pressKey(raw, key);
  if ("reject" in step) return raw;
  const [whole = ""] = step.raw.split(",");
  return whole.length > NOTE_DIGITS ? raw : step.raw;
}
