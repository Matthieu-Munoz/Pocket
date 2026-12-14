import { type IsoDate, type MonthKey, monthSummaryOf } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it, vi } from "vitest";
import { monthInputFor as legacyMonthInput } from "@/data/month-input";
import { bootstrapFixture } from "@/data/test-fixtures";
import { summaryFromInput } from "./home-model";
import { localDataOf } from "./local-data";
import { snapshotOf } from "./store-data";

vi.mock("@/data/local-store", () => ({}));
vi.mock("@/data/local-store/device", () => ({}));

const today = "2026-12-10" as IsoDate;
const NOW = "2026-12-10T08:00:00.000Z";

describe("localDataOf", () => {
  const state = stateFromWorld(W);
  const data = localDataOf(state, today, NOW);

  it("holds every budget month from the first one, not only the last 13", () => {
    expect(data.months[0]).toBe(W.rules[0]?.fromMonth);
    expect(data.months.at(-1)).toBe("2026-12");
  });

  it("gives the balances over the whole history, as the server did", () => {
    const fixture = bootstrapFixture();
    const balance = (id: string, rows: { id: string; balance: number }[]) =>
      rows.find((a) => a.id === id)?.balance;
    for (const id of [
      X.accounts.compteCourant,
      X.accounts.livretA,
      X.accounts.pretAuto,
    ]) {
      expect(balance(id, data.accounts)).toBe(balance(id, fixture.accounts));
    }
    expect(data.pots.map((p) => [p.id, p.balance])).toEqual(
      fixture.pots.map((p) => [p.id, p.balance]),
    );
  });

  it("reads every row as on the phone (sent), none rejected", () => {
    expect(data.transactions.length).toBeGreaterThan(0);
    expect(new Set(Object.values(data.delivery))).toEqual(new Set(["sent"]));
    expect(data.failures).toEqual({});
  });

  it("gives Home the golden figure through the old month input too", () => {
    const input = legacyMonthInput(data, "2026-12" as MonthKey, today);
    if (!input) throw new Error("no input");
    const old = summaryFromInput(input, today);
    const shared = monthSummaryOf(state, "2026-12" as MonthKey, today);
    expect(old.figures.leftToSpend).toBe(78565);
    expect(shared?.figures.leftToSpend).toBe(78565);
  });

  it("lists a row moved out of a closed month after its close", () => {
    const closed = W.closes.find((c) => c.reopenedAt === null);
    if (!closed) throw new Error("the world has a close");
    const tx = W.transactions[0];
    if (!tx) throw new Error("the world has transactions");
    const withEdit = stateFromWorld({
      ...W,
      closedMonthEdits: [
        {
          id: "01939a00-0000-7000-8000-00000000e001",
          month: closed.month,
          kind: "movedOut",
          transactionId: tx.id,
          createdAt: "2026-12-09T08:00:00.000Z",
          updatedAt: "2026-12-09T08:00:00.000Z",
        },
        {
          // Before the month's live close: an older log row, not counted.
          id: "01939a00-0000-7000-8000-00000000e002",
          month: closed.month,
          kind: "movedOut",
          transactionId: "01939a00-0000-7000-8000-00000000e0ff",
          createdAt: "2000-01-01T08:00:00.000Z",
          updatedAt: "2000-01-01T08:00:00.000Z",
        },
      ] as never,
    });
    const moved = localDataOf(withEdit, today, NOW).movedOut ?? {};
    expect(moved[tx.id]).toEqual([closed.month]);
    expect(Object.keys(moved)).toHaveLength(1);
  });
});

describe("snapshotOf", () => {
  it("is loading while the store opens or waits for its key, an error when it fails", () => {
    expect(snapshotOf({ phase: "opening" }, null)).toMatchObject({
      loading: true,
      error: null,
    });
    expect(snapshotOf({ phase: "noKey" }, null).loading).toBe(true);
    const failed = snapshotOf({ phase: "failed" }, null);
    expect(failed.loading).toBe(false);
    expect(failed.error).not.toBeNull();
  });
});
