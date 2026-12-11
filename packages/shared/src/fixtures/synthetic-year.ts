// A synthetic year (local-first plan, Task K1; Review Focus 3): the example
// world as `pnpm db:seed` stores it (novembre's rows included), plus 2 000
// transactions spread over juillet 2026 → juin 2027, deterministic from a
// seed. The migration's tests import its export into the store and compare
// every month's figures and every balance with the legacy server's.
//
// - Closes stay the world's: juillet → novembre closed, décembre → juin open.
//   Today is 4 July 2027, the last day of juin's budget month, so no row is
//   in the future.
// - Novembre gets no synthetic row, so its late change stays the seed's
//   (−12 €, carried into décembre). Juillet → octobre do: the world has no
//   rows of its own there (only their snapshots).
// - Each budget month (but novembre) settles its dated lines' occurrences
//   not settled yet (income, bills and savings at plan; automatic lines as
//   automatic entries, the rest as validated due items), except a bill paid
//   from a pot, which would need its pending transfer. The rest of the 2 000
//   are day-to-day expenses on the spending lines and hors plan, with a few
//   refunds and tags, on random days of each month, round robin.
// - Ids: `0195<seed, 4 hex>-0000-7000-8000-<index, 12 hex>`.

import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { addDays, diffDays } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { addMonths } from "../engine/calendar";
import { dueItems } from "../engine/month";
import {
  type ExampleWorld,
  exampleIds,
  exampleNovembreTransactions,
  exampleWorld,
  exampleWorldSchema,
} from "./example-world";
import { buildMonthInput } from "./month-input";

export const SYNTHETIC_YEAR = {
  first: "2026-07" as MonthKey,
  last: "2027-06" as MonthKey,
  /** Novembre keeps the seed's rows only (its late change stays −12 €). */
  untouched: "2026-11" as MonthKey,
  today: "2027-07-04" as IsoDate,
  /** Synthetic transactions added to the seed's. */
  transactions: 2000,
} as const;

/** mulberry32: a small, fast PRNG, the same on every platform. */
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

const HORS_PLAN = [
  "Pharmacie",
  "Boulangerie",
  "Librairie",
  "Cordonnerie",
  "Quincaillerie",
  "Fleuriste",
  "Pressing",
  "Marché",
] as const;

/** The example world plus a year of transactions, the same for the same seed. */
export function syntheticYear(seed: number): ExampleWorld {
  const random = prng(seed);
  const int = (min: number, max: number) =>
    min + Math.floor(random() * (max - min + 1));
  const pick = <T>(xs: readonly T[]): T => xs[int(0, xs.length - 1)] as T;
  const prefix = ((seed >>> 0) & 0xffff).toString(16).padStart(4, "0");
  let index = 0;
  const nextId = () =>
    `0195${prefix}-0000-7000-8000-${(index++).toString(16).padStart(12, "0")}` as Id;

  const A = exampleIds.accounts;
  const base: ExampleWorld = {
    ...exampleWorld,
    today: SYNTHETIC_YEAR.today,
    transactions: [
      ...exampleWorld.transactions,
      ...exampleNovembreTransactions,
    ],
  };
  const excluded = new Set<string>(base.baselineExcludes);
  const linesById = new Map(base.lines.map((l) => [l.id, l]));
  const potsById = new Map(base.pots.map((p) => [p.id, p]));

  const months: MonthKey[] = [];
  for (
    let m = SYNTHETIC_YEAR.first;
    m <= SYNTHETIC_YEAR.last;
    m = addMonths(m, 1)
  ) {
    if (m !== SYNTHETIC_YEAR.untouched) months.push(m);
  }

  const row = (
    t: Pick<Transaction, "type" | "amount" | "date" | "accountId"> &
      Partial<Transaction>,
  ): Transaction => {
    const source = t.source ?? "manual";
    const at = `${t.date}T${source === "automatic" ? "05:00" : "18:00"}:00.000Z`;
    return {
      id: nextId(),
      countsFor: null,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: null,
      description: null,
      name: null,
      emoji: null,
      paidFromPotId: null,
      tags: [],
      beforePocket: false,
      source,
      occurrenceMonth: null,
      deletedAt: null,
      clientOpId: null,
      createdAt: at,
      updatedAt: at,
      ...t,
    };
  };

  // Each month's dated lines, settled at plan (a bill that isn't automatic
  // varies by up to 10 %).
  const ranges = new Map<MonthKey, { start: IsoDate; end: IsoDate }>();
  const dated: Transaction[] = [];
  for (const month of months) {
    const input = buildMonthInput(base, month);
    ranges.set(month, input.range);
    for (const item of dueItems(input, input.range.end)) {
      if (item.status !== "due") continue;
      const line = linesById.get(item.lineId);
      if (!line || line.paidFromPotId !== null) continue;
      const accountId = line.defaultAccountId ?? A.compteCourant;
      const settled = {
        date: item.dueDate,
        accountId,
        lineId: line.id,
        source: line.automatic ? ("automatic" as const) : ("due" as const),
        occurrenceMonth: month,
      };
      if (line.kind === "savings") {
        const pot = line.potId ? potsById.get(line.potId) : undefined;
        if (!pot) continue;
        dated.push(
          row({
            ...settled,
            type: "transfer",
            amount: item.planned,
            toAccountId: pot.accountId,
            toPotId: pot.id,
          }),
        );
      } else if (line.kind === "income") {
        dated.push(row({ ...settled, type: "income", amount: item.planned }));
      } else {
        const amount = line.automatic
          ? item.planned
          : Math.max(
              1,
              item.planned + int(-1, 1) * int(0, Math.floor(item.planned / 10)),
            );
        dated.push(row({ ...settled, type: "expense", amount }));
      }
    }
  }

  // Day to day: spending lines and hors plan, round robin over the months.
  const spendingLines = base.lines.filter(
    (l) =>
      l.kind === "spending" && l.archivedAt === null && !excluded.has(l.id),
  );
  const tag = base.tags[0]?.name;
  const daily: Transaction[] = [];
  const count = SYNTHETIC_YEAR.transactions - dated.length;
  for (let i = 0; i < count; i++) {
    const month = months[i % months.length] as MonthKey;
    const range = ranges.get(month);
    if (!range) throw new Error(`no range for ${month}`);
    const date = addDays(range.start, int(0, diffDays(range.start, range.end)));
    const line = random() < 0.25 ? null : pick(spendingLines);
    const onCard = line?.id === exampleIds.lines.courses && random() < 0.5;
    const refund = random() < 0.03;
    daily.push(
      row({
        type: refund ? "refund" : "expense",
        amount: refund ? int(500, 3000) : int(300, 12000),
        date,
        accountId: onCard ? A.carteTitresRestaurant : A.compteCourant,
        lineId: line?.id ?? null,
        description: line === null ? pick(HORS_PLAN) : null,
        tags: tag !== undefined && random() < 0.02 ? [tag] : [],
      }),
    );
  }

  return exampleWorldSchema.parse({
    ...base,
    transactions: [...base.transactions, ...dated, ...daily],
  });
}
