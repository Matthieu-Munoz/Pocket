// Plan's timing rules, pure so they can be tested: screen arrival's stagger
// (06-motion-haptics § Screen arrival), the month slide's direction
// (§ Transitions, Month switching) and the loading threshold
// (patterns § Loading).
import type { MonthKey } from "@pocket/shared";
import { motion } from "@pocket/tokens";

/** Row `index`'s arrival delay: `stagger-list` apart, rows after the eighth with the eighth. */
export function arrivalDelay(index: number): number {
  return Math.min(index, motion.stagger.cap - 1) * motion.stagger.list;
}

/**
 * Whether content's first mount plays the screen arrival: not when a
 * _Lignes ↔ À venir_ switch (`direction` ≠ 0) opened it, where the shared
 * axis X plays alone (ahead.md § Motion). Later returns to the tab still
 * arrive.
 */
export function firstArrival(direction: number): boolean {
  return direction === 0;
}

/**
 * Where each of Plan's bands starts in the arrival, after the notes and the
 * pocket: its title, then its groups or, with none, its _Ajouter_. The last
 * one is what follows the bands.
 */
export function bandPlaces(groups: readonly number[]): number[] {
  const places = [2];
  for (const count of groups)
    places.push((places.at(-1) ?? 0) + 1 + Math.max(1, count));
  return places;
}

/** +1 when `to` is later than `from` (content slides in from the end), −1 earlier, 0 same. */
export function monthDirection(from: MonthKey, to: MonthKey): 1 | -1 | 0 {
  return to > from ? 1 : to < from ? -1 : 0;
}

/** Under 300 ms a load shows nothing; the skeleton comes after. */
export const SKELETON_AFTER_MS = 300;
