"use client";
// A gesture of the discovery slips, or a feature of Découvrir, just used. No
// page waits for the record's code: a first load holds this call alone.
import type { TriedKey } from "@pocket/shared";

const kept = () => import("./gestures");
const nobodysNews = () => {};

export const tried = (...keys: TriedKey[]): void =>
  void kept()
    .then((m) => m.keepTried(...keys))
    .catch(nobodysNews);

/** Read under a finger that may still be down. */
export const triedReading = (...keys: TriedKey[]): void =>
  void kept()
    .then((m) => m.keepTriedAfterPress(...keys))
    .catch(nobodysNews);

/** Effects: a screen counted once it has stayed, not on React's double mount. */
export function visitedPlan(): () => void {
  const timer = setTimeout(
    () =>
      void kept()
        .then((m) => m.keepPlanVisit())
        .catch(nobodysNews),
  );
  return () => clearTimeout(timer);
}
