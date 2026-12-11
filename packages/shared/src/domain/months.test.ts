// A close's frozen late changes (local-first plan, Task K1): `lateChangesIn`
// defaults to `{}`, so a close cached or exported before local-first parses.
import { describe, expect, it } from "vitest";
import { exportJsonSchema } from "../api/export";
import { exampleWorld as W } from "../fixtures/example-world";
import { monthCloseSchema } from "./months";

/** A close as stored before local-first: no `lateChangesIn`. */
const oldClose = () => {
  const close = W.closes.at(-1);
  if (!close) throw new Error("no close");
  const { lateChangesIn: _gone, ...old } = close;
  return old;
};

describe("monthCloseSchema.lateChangesIn", () => {
  it("defaults to {} on a close cached before local-first", () => {
    const old = oldClose();
    expect("lateChangesIn" in old).toBe(false);
    expect(monthCloseSchema.parse(old).lateChangesIn).toEqual({});
  });

  it("keeps the late changes a close took in, per source month", () => {
    const close = monthCloseSchema.parse({
      ...oldClose(),
      lateChangesIn: { "2026-10": -1200, "2026-09": 450 },
    });
    expect(close.lateChangesIn).toEqual({ "2026-10": -1200, "2026-09": 450 });
  });

  it.each([
    ["a key that isn't a month", { "2026-13": 100 }],
    ["an amount in euros", { "2026-10": 12.5 }],
    ["an amount too large", { "2026-10": 10_000_000_000 }],
  ])("refuses %s", (_name, lateChangesIn) => {
    expect(
      monthCloseSchema.safeParse({ ...oldClose(), lateChangesIn }).success,
    ).toBe(false);
  });

  it("an export from before local-first still parses", () => {
    const old = {
      version: 1,
      exportedAt: "2026-12-10T18:00:00.000Z",
      settings: W.settings,
      rules: W.rules,
      accounts: W.accounts,
      pots: W.pots,
      groups: W.groups,
      lines: W.lines,
      overrides: W.overrides,
      transactions: W.transactions,
      tags: W.tags,
      pendingTransfers: W.pendingTransfers,
      carried: W.carried,
      closes: W.closes.map(({ lateChangesIn: _gone, ...c }) => c),
      checkIns: [],
      closedMonthEdits: [],
    };
    const parsed = exportJsonSchema.parse(JSON.parse(JSON.stringify(old)));
    expect(parsed.closes).toHaveLength(W.closes.length);
    for (const close of parsed.closes) expect(close.lateChangesIn).toEqual({});
  });
});
