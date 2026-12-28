// What the tour's screen decides, apart from its drawing. The sums and the
// words are the shared model's (@pocket/shared, tour.ts). Pure.
import {
  type Cents,
  type FeatureKey,
  firstRunScreen,
  type SetupState,
  TOUR_END,
  TOUR_PRICE,
  TOUR_TRIES,
  type TourState,
  tourMade,
} from "@pocket/shared";
import { type KeypadKey, pressKey } from "../add/keypad-input";

/**
 * Whether `/tour` is a replay: _Refaire le tour_ was pressed, or setup has
 * begun. It then writes no step ahead and goes back to Découvrir.
 */
export const tourReplayed = (
  setup: SetupState,
  { again }: { again: boolean },
): boolean => again || firstRunScreen(setup, { tour: false }) === null;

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

/** How far across something `width` wide the finger is, 0 to 1. */
export function ratioAt(x: number, width: number): number {
  "worklet";
  return width > 0 ? Math.max(0, Math.min(1, x / width)) : 0;
}

const { min, max, step } = TOUR_PRICE;

/** The slider's price there. */
export const priceAt = (ratio: number): Cents =>
  min + Math.round((ratio * (max - min)) / step) * step;

/** The example's amounts stay in its month: four digits before the comma. */
const wholeDigits = 4;

/** A key on the note's amount; refused, the amount stays as it is. */
export function noteKey(text: string, key: KeypadKey): string {
  const next = pressKey(text, key);
  if (next.outcome !== "ok") return text;
  const [whole = ""] = next.text.split(",");
  return whole.length > wholeDigits ? text : next.text;
}
