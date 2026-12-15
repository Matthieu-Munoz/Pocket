// The phone's MonthInput (plan 2026-12-09, Decisions: the phone's figures).
// Home's figures on the phone come from the same engine as the server's, run
// on the cache with the queue applied (`LocalData`), so they move offline
// exactly as online. Pure.
//
// Which months the cache can answer: the bootstrap carries every row of its
// 13 budget months (`months`, oldest first) and every later row, so any month
// from the first cached one on is complete as of that bootstrap; the engine
// decides each row's month itself (`input.transactions` holds them all, this
// week's days in the next or previous month included). An earlier month is
// fetched online (`monthSummary`). Before setup has chosen a start day there
// is no budget month at all.
import {
  budgetMonthOf,
  budgetMonthRange,
  countedInput,
  type IsoDate,
  type MonthInput,
  type MonthKey,
  type MonthSummary,
} from "@pocket/shared";
import type { LocalData } from "./view";

/** The engine's input for `month` from the phone's data, or null when the cache can't answer it (fetch it online). */
export function monthInputFor(
  data: LocalData,
  month: MonthKey,
  today: IsoDate,
): MonthInput | null {
  const { rules } = data;
  if (rules.length === 0) return null;
  // No cached month yet (setup under way): only the plan, from this month on.
  const first = data.months[0] ?? budgetMonthOf(today, rules);
  if (month < first) return null;
  const accounts = data.accounts.map(({ balance: _b, ...account }) => account);
  return {
    month,
    range: budgetMonthRange(month, rules),
    rules,
    groups: data.groups,
    lines: data.lines,
    overrides: data.overrides,
    ...countedInput(data.transactions, { rules, lines: data.lines, accounts }),
    carried: data.carried,
    pendingTransfers: data.pendingTransfers,
    // With their balances: the server's, moved by the queue (view.ts).
    pots: data.pots,
    accounts,
    closes: data.closes,
  };
}

/**
 * `local`: the month is in the cache, `input` is ready (online or not).
 * `online`: outside the cache, the server's `summary` arrived. `fetching`:
 * waiting for it (or for the first bootstrap). `offline`: outside the cache
 * and no connection (_Disponible en ligne_). `error`: the server refused or
 * failed.
 */
export type MonthFiguresState =
  | "local"
  | "online"
  | "fetching"
  | "offline"
  | "error";

export type MonthFigures = {
  input: MonthInput | null;
  summary: MonthSummary | null;
  state: MonthFiguresState;
};

/** What `useMonthFigures` shows, from what it knows. */
export function monthFiguresState(args: {
  /** `monthInputFor`'s answer. */
  input: MonthInput | null;
  /** First launch: no cache and no bootstrap yet. */
  loading: boolean;
  online: boolean;
  /** The fetch of the month's summary, once answered. */
  fetched: {
    summary: MonthSummary | null;
    error: "offline" | "error" | null;
  } | null;
}): MonthFigures {
  const { input, loading, online, fetched } = args;
  if (input) return { input, summary: null, state: "local" };
  if (fetched?.summary)
    return { input: null, summary: fetched.summary, state: "online" };
  const state: MonthFiguresState = loading
    ? "fetching"
    : fetched?.error
      ? fetched.error
      : online
        ? "fetching"
        : "offline";
  return { input: null, summary: null, state };
}
