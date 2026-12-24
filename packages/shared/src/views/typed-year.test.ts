// A date typed with a two-digit year (`0026-…`) is a very old one: every
// screen still opens, and no walk goes back to it month by month.
import { expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { aheadBundle } from "./ahead";
import { comptesRead } from "./comptes";
import { homeBundle } from "./home";
import { rapportsBundle } from "./rapports";
import { logAutomaticForTest, TestStore } from "./testing";

it("a line, an account and an operation from year 26 don't slow the screens down", () => {
  const today = "2026-12-10" as IsoDate;
  const old = "0026-01-05" as IsoDate;
  const world = {
    ...W,
    accounts: W.accounts.map((a) => ({ ...a, startingDate: old })),
    lines: W.lines.map((l) => ({ ...l, startMonth: "0026-01" as MonthKey })),
    transactions: W.transactions.map((t, i) =>
      i === 0 ? { ...t, date: old, countsFor: "0026-01" as MonthKey } : t,
    ),
  };
  const started = Date.now();
  const store = new TestStore(world as typeof W, today);
  logAutomaticForTest(store, today);
  expect(homeBundle(store.state, { today })).toBeTruthy();
  expect(comptesRead(store.state, today)).toBeTruthy();
  expect(aheadBundle(store.state, { today })).toBeTruthy();
  expect(rapportsBundle(store.state, { today })).toBeTruthy();
  expect(Date.now() - started).toBeLessThan(10_000);
});
