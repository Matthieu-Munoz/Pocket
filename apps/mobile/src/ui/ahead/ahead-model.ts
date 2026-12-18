// The Plan tab's words for its two views (plan.md § Android layout; ahead.md
// § Entry points) and Comptes' way in. À venir's own words are the shared
// `OUTLOOK_COPY` (RW6); the pre-redesign month list that lived here is gone
// with the locked À venir (AS-12b, RC17).
import {
  type AheadResponse,
  addMonths,
  budgetMonthOf,
  comingMonths,
  type IsoDate,
  type LocalState,
  type MonthInput,
  milestones,
  monthInputFor,
  OUTLOOK_COPY,
  settingsResponseOf,
} from "@pocket/shared";

export const AHEAD_COPY = {
  lines: "Lignes",
  ahead: OUTLOOK_COPY.title,
  seeProjection: "Voir la projection",
} as const;

/** The store's reads for the coming months: today's month's input and the 12 after it. */
export type AheadStore = { ahead: AheadResponse; input: MonthInput } | null;

/**
 * The next 12 months from the store (`aheadOf`, the web's `GET ahead`); null
 * before setup's start day. The first-month walk checks it (Home's
 * `first-month.test.ts`); À venir reads the shared `outlook`.
 */
export function buildAhead(state: LocalState, today: IsoDate): AheadStore {
  const { rules } = settingsResponseOf(state);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const input = monthInputFor(state, current);
  const from = addMonths(current, 1);
  return {
    ahead: {
      months: comingMonths(input, from, 12, today),
      milestones: milestones(input, from, 12, today),
    },
    input,
  };
}
