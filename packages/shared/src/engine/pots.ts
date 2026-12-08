// Pots: spending from a pot, set-asides, target pace
// (docs/spec/02-concepts.md#pot, #set-aside-sinking-fund). Implemented in
// Phase 4 (engine-pots).
import type { Line } from "../domain/lines";
import type { Cents, IsoDate } from "../domain/primitives";
import { notImplemented } from "./stub";
import type { PotWithBalance } from "./types";

/** The pot covers what it has, never going below zero; the rest counts as normal spending. */
export function spendFromPot(
  potBalance: Cents,
  amount: Cents,
): { fromPot: Cents; fromBudget: Cents } {
  return notImplemented("pots.spendFromPot", potBalance, amount);
}

/** The monthly savings that cover a bill in `months` months (350 € ÷ 12 = 29,17 €). */
export function setAsideMonthly(billAmount: Cents, months: number): Cents {
  return notImplemented("pots.setAsideMonthly", billAmount, months);
}

/**
 * What the pot's savings lines put in each month, and where the pot will be
 * at its target month (balance − owed back + the savings lines until then).
 */
export function potTargetPace(
  pot: PotWithBalance,
  lines: Line[],
  today: IsoDate,
): { monthly: Cents; projectedAtTarget: Cents } {
  return notImplemented("pots.potTargetPace", pot, lines, today);
}
