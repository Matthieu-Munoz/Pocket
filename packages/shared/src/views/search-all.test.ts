// The search's full list in one pass (Phase 7, F1): the same rows, in the
// same order, as reading every page of `searchTransactions`.
import { describe, expect, it } from "vitest";
import type { Id, IsoDate } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import {
  MAX_LIST_LIMIT,
  searchAllTransactions,
  searchTransactions,
} from "./search";
import { isRefusal } from "./support";
import { TestStore, txRow } from "./testing";

function pages(s: TestStore, q: string): Transaction[] {
  const out: Transaction[] = [];
  let cursor: string | undefined;
  do {
    const page = searchTransactions(s.state, {
      q,
      limit: MAX_LIST_LIMIT,
      cursor,
    });
    if (isRefusal(page)) throw new Error("refused");
    out.push(...page.transactions);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out;
}

describe("searchAllTransactions", () => {
  it("gives every page's rows, in order, over 1 200 matches on the same days", () => {
    const s = new TestStore(W, "2026-12-10" as IsoDate);
    const rows = Array.from({ length: 1200 }, (_, i) =>
      txRow({
        id: `01939a00-0000-7000-8000-${(0xabc000 + i).toString(16).padStart(12, "0")}` as Id,
        accountId: X.accounts.compteCourant,
        amount: 100 + i,
        date: `2026-12-0${1 + (i % 9)}` as IsoDate,
        name: `Achat ${i}`,
      }),
    );
    s.put("transaction", ...rows);
    const all = searchAllTransactions(s.state, {
      q: "achat",
      cursor: "x",
      limit: 3,
    });
    if (isRefusal(all)) throw new Error("refused");
    expect(all.length).toBe(1200);
    expect(all.map((t) => t.id)).toEqual(pages(s, "achat").map((t) => t.id));
    expect(
      isRefusal(searchAllTransactions(s.state, { from: "nope" as IsoDate })),
    ).toBe(true);
  });
});
