import {
  buildMonthInput,
  type IsoDate,
  type MonthInput,
  type Transaction,
  weekOf,
  weekReview,
} from "@pocket/shared";
import {
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { checkInInput, localWeekReview } from "./checkin";
import { emptyQueue } from "./storage";
import { bootstrapFixture, date, month, tid } from "./test-fixtures";
import { applyQueue } from "./view";

// Review Focus 2 (Phase 6 plan, Task D1): the phone's check-in equals the
// server's `GET check-in` on the seed. The server runs `weekReview` on
// `loadMonthInput` (the example world's `buildMonthInput`), the phone on its
// cache; both on the example week with what weekly-check-in.md § The example
// adds (Sunday 13 December).
const SUNDAY = date("2026-12-13");
const DEC = month("2026-12");

/** A row of the example week, as the server stores it. */
function row(
  n: number,
  fields: Partial<Transaction> &
    Pick<Transaction, "amount" | "date" | "accountId">,
): Transaction {
  const at = `${fields.date}T17:00:00.000Z`;
  return {
    id: tid(`e${n}`),
    createdAt: at,
    updatedAt: at,
    type: "expense",
    countsFor: DEC,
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
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    ...fields,
  };
}

/** Courses 12,50 € vendredi 11, Boulangerie 4,20 € samedi 12 (Espèces), Électricité validated at 71,20 €, Téléphone 15,99 € on the 12th. */
const ADDED: Transaction[] = [
  row(1, {
    amount: 1250,
    date: date("2026-12-11"),
    accountId: X.accounts.carteTitresRestaurant,
    lineId: X.lines.courses,
  }),
  row(2, {
    amount: 420,
    date: date("2026-12-12"),
    accountId: X.accounts.especes,
    name: "Boulangerie",
    emoji: "🥖",
  }),
  row(3, {
    amount: 7120,
    date: date("2026-12-11"),
    accountId: X.accounts.compteCourant,
    lineId: X.lines.electricite,
    source: "due",
    occurrenceMonth: DEC,
  }),
  row(4, {
    amount: 1599,
    date: date("2026-12-12"),
    accountId: X.accounts.compteCourant,
    lineId: X.lines.telephone,
    source: "due",
    occurrenceMonth: DEC,
  }),
];

const world = {
  ...exampleWorld,
  today: SUNDAY,
  transactions: [...exampleWorld.transactions, ...ADDED],
};

/** The phone's cache after a bootstrap on Sunday that has the added rows. */
function phone() {
  const b = bootstrapFixture();
  b.today = SUNDAY;
  b.transactions = [...b.transactions, ...ADDED];
  return applyQueue(b, emptyQueue());
}

describe("the check-in on the phone equals the server's (example week)", () => {
  it("same engine input as the server's loader", () => {
    const args = checkInInput(phone(), SUNDAY);
    const expected = buildMonthInput(world, DEC);
    for (const key of Object.keys(expected) as (keyof MonthInput)[]) {
      expect({ [key]: args?.input[key] }).toEqual({ [key]: expected[key] });
    }
  });

  it("same figures: 189,00 € spent, Courses 34,50 € of 35 €, two hors plan, Netflix and Prêt étudiant next week, 500,45 € left (765,75 − 265,30 still planned), ÷ 23 = 21,75 € a day", () => {
    const server = weekReview(
      buildMonthInput(world, DEC),
      weekOf(SUNDAY),
      SUNDAY as IsoDate,
    );
    const local = localWeekReview(phone(), SUNDAY);
    expect(local).toEqual(server);
    expect(local?.spent).toBe(18900);
    expect(
      local?.weeklyLines.find((l) => l.lineId === X.lines.courses),
    ).toMatchObject({ spent: 3450, planned: 3500 });
    expect(local?.unplanned.map((t) => t.amount)).toEqual([740, 420]);
    expect(local?.dueNextWeek.map((d) => d.planned).sort()).toEqual([
      1349, 9500,
    ]);
    expect(local?.monthReminder).toMatchObject({
      month: DEC,
      leftToSpend: 76575,
      forecast: 50045,
      perDay: 2175,
      monthEnd: "2027-01-04",
    });
  });
});
