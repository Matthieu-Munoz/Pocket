// The perf pass's worlds (Phase 7, Task F1): the synthetic year as the
// migration's tests hold it, and five years of use built by commands on top
// of it (expenses every day, each month closed at its end), as a person who
// keeps Pocket for five years would leave the store.
import type {
  Id,
  IsoDate,
  MonthKey,
} from "../../packages/shared/src/domain/primitives";
import { addDays } from "../../packages/shared/src/domain/primitives";
import {
  addMonths,
  budgetMonthRange,
} from "../../packages/shared/src/engine/calendar";
import {
  type ExampleWorld,
  exampleIds,
} from "../../packages/shared/src/fixtures/example-world";
import { stateFromWorld } from "../../packages/shared/src/fixtures/state-from-world";
import {
  SYNTHETIC_YEAR,
  syntheticYear,
} from "../../packages/shared/src/fixtures/synthetic-year";
import {
  type LocalState,
  RECORD_KINDS,
} from "../../packages/shared/src/local/types";
import { rulesOf } from "../../packages/shared/src/views/support";
import { TestStore } from "../../packages/shared/src/views/testing";

export type PerfWorld = {
  name: string;
  state: LocalState;
  today: IsoDate;
  month: MonthKey;
  records: number;
};

/** Every record the state holds, tombstones included. */
export function recordCount(state: LocalState): number {
  let n = 0;
  for (const kind of RECORD_KINDS) n += state.records(kind).length;
  return n;
}

export function yearWorld(seed = 7): PerfWorld {
  const world: ExampleWorld = syntheticYear(seed);
  const state = stateFromWorld(world);
  return {
    name: "synthetic year",
    state,
    today: SYNTHETIC_YEAR.today,
    month: SYNTHETIC_YEAR.last,
    records: recordCount(state),
  };
}

/** mulberry32, as the synthetic year. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The synthetic year, its open months closed, then `years − 1` more years:
 * `perDay` expenses a day (a spending line or hors plan), the automatic
 * lines logged, each budget month closed (leftover carried) on the first day
 * of the next (its other due items skipped by the close).
 */
export function fiveYearWorld(years = 5, perDay = 5, seed = 11): PerfWorld {
  const random = prng(seed);
  const s = new TestStore(syntheticYear(7), SYNTHETIC_YEAR.today);
  const rules = rulesOf(s.state);
  const A = exampleIds.accounts;
  const L = exampleIds.lines;
  const spending = [L.courses, null, null] as const;
  let index = 0;
  const id = () =>
    `0196beef-0000-7000-8000-${(index++).toString(16).padStart(12, "0")}` as Id;
  const close = (month: MonthKey) => {
    const outcome = s.run({
      type: "month.close",
      month,
      body: { leftoverChoice: { kind: "carry" } },
    });
    if ("error" in outcome) {
      throw new Error(
        `month.close ${month}: ${outcome.error} ${outcome.message}`,
      );
    }
  };
  // Décembre → juin are open in the synthetic year; juin ends on its today.
  s.at(addDays(SYNTHETIC_YEAR.today, 1));
  for (
    let m = "2026-12" as MonthKey;
    m <= SYNTHETIC_YEAR.last;
    m = addMonths(m, 1)
  ) {
    close(m);
  }
  let month = addMonths(SYNTHETIC_YEAR.last, 1);
  const last = addMonths(SYNTHETIC_YEAR.last, 12 * (years - 1));
  for (; month <= last; month = addMonths(month, 1)) {
    const range = budgetMonthRange(month, rules);
    for (let day = range.start; day <= range.end; day = addDays(day, 1)) {
      s.at(day);
      for (let k = 0; k < perDay; k++) {
        const lineId = spending[Math.floor(random() * spending.length)] ?? null;
        s.ok({
          type: "transaction.upsert",
          id: id(),
          body: {
            type: "expense",
            amount: 150 + Math.floor(random() * 4000),
            date: day,
            accountId: A.compteCourant,
            lineId,
            name: lineId === null ? `Achat ${index}` : null,
          } as never,
        });
      }
    }
    s.at(range.end);
    s.ok({ type: "automatic.materialize" });
    s.at(addDays(range.end, 1));
    close(month);
  }
  const today = addDays(budgetMonthRange(month, rules).start, 3);
  s.at(today);
  const state = s.state;
  return {
    name: `${years} years`,
    state,
    today,
    month,
    records: recordCount(state),
  };
}
