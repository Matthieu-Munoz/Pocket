import { describe, expect, it } from "vitest";
import { Ledger } from "../commands/ledger.testkit";
import type { IsoDate } from "../domain/primitives";
import { exampleIds as X } from "../fixtures/example-world";
import {
  activityAmountMatches,
  activityHighlights,
  searchAllTransactions,
} from "./search";

const ledger = new Ledger();
const { today } = ledger;
const days = (q: string, on: IsoDate = today) => {
  const found = searchAllTransactions(ledger.state, { q }, null, on);
  if (!Array.isArray(found)) throw new Error(found.message);
  return [...new Set(found.map((t) => t.date))];
};
const ids = (q: string) => {
  const found = searchAllTransactions(ledger.state, { q }, null, today);
  if (!Array.isArray(found)) throw new Error(found.message);
  return found.map((t) => t.id);
};
const tx = ledger.tx(X.transactions.sortiesResto);
if (!tx) throw new Error("missing operation");
/** _8 décembre_ of the example's purchase. */
const [, month, day] = tx.date.split("-").map(Number) as [
  number,
  number,
  number,
];
const MONTHS = ["novembre", "décembre"];
const word = MONTHS[month - 11] as string;

describe("searching a day (03-features § Transactions, search by date)", () => {
  it.each([
    `${day} ${word}`,
    `${day} ${word} 2026`,
    `${day} ${word.toUpperCase()}`,
    `${day} ${word.slice(0, 3)}.`,
    `${day}/${month}`,
    `${String(day).padStart(2, "0")}/${month}/2026`,
    `${day}/${month}/26`,
    `mardi ${day} ${word}`,
  ])("%s lists that day's operations, and no other's", (q) => {
    expect(days(q)).toEqual([tx.date]);
    expect(ids(q)).toContain(tx.id);
  });

  it("reads the first of the month as people write it", () => {
    ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: {
        type: "expense",
        amount: 990,
        date: "2026-12-01" as IsoDate,
        accountId: X.accounts.compteCourant,
      },
    });
    for (const q of ["1er décembre", "1 décembre", "01/12"])
      expect(days(q)).toEqual(["2026-12-01"]);
  });

  it("knows hier and aujourd’hui from the day it is", () => {
    const next = new Date(`${tx.date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const after = next.toISOString().slice(0, 10) as IsoDate;
    expect(days("hier", after)).toEqual([tx.date]);
    for (const q of ["aujourd’hui", "aujourd'hui"])
      expect(days(q, tx.date)).toEqual([tx.date]);
  });

  it("combines a day with other words and amounts", () => {
    expect(ids(`sorties ${day} ${word}`)).toContain(tx.id);
    expect(ids(`courses ${day} ${word}`)).not.toContain(tx.id);
    expect(ids(`${tx.amount / 100} € ${day} ${word}`)).toEqual([tx.id]);
  });

  it("another year's day finds nothing", () => {
    expect(days(`${day} ${word} 2025`)).toEqual([]);
    expect(days(`${day}/${month}/2025`)).toEqual([]);
  });

  it("still finds a day written in a note", () => {
    const id = ledger.newId();
    ledger.ok({
      type: "transaction.upsert",
      id,
      body: {
        type: "expense",
        amount: 990,
        date: today,
        description: "Facture du 24/12",
        accountId: X.accounts.compteCourant,
      },
    });
    expect(ids("24/12")).toEqual([id]);
  });
});

describe("what isn't a day", () => {
  it("a number and a month that can't be a date stay an amount and a word", () => {
    expect(activityAmountMatches(4200, "42 décembre")).toBe(true);
    expect(activityAmountMatches(3100, "31 novembre")).toBe(true);
  });

  it("an amount alone, or with cents, stays one", () => {
    expect(activityAmountMatches(1200, "12")).toBe(true);
    expect(activityAmountMatches(1212, "12,12")).toBe(true);
    expect(activityAmountMatches(1200, "12 ciné")).toBe(true);
    expect(activityAmountMatches(1200, "12 €  décembre")).toBe(true);
  });

  it("a day never marks an amount of the same number", () => {
    expect(activityAmountMatches(1200, "12 décembre")).toBe(false);
    expect(activityAmountMatches(1200, "12/12")).toBe(false);
  });

  it("marks a day only where a text holds it, never hier in another word", () => {
    const marked = (text: string, q: string) =>
      activityHighlights(text, q)
        .filter((p) => p.match)
        .map((p) => p.text);
    expect(marked("Facture du 24/12", "24/12")).toEqual(["24/12"]);
    expect(marked("Cahier", "hier")).toEqual([]);
  });
});
