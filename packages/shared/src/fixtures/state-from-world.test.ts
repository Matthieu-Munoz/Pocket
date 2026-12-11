import { describe, expect, it } from "vitest";
import type { Id, MonthKey } from "../domain/primitives";
import { leftToSpend } from "../engine/month";
import { RECORD_VERSION } from "../local/records";
import type { LocalState } from "../local/types";
import { exampleWorld as W, exampleIds as X } from "./example-world";
import { buildMonthInput } from "./month-input";
import {
  FIXTURE_HLC,
  fixtureRecord,
  recordsFromWorld,
  ruleId,
  stateFromRecords,
  stateFromWorld,
} from "./state-from-world";

const DEC = "2026-12" as MonthKey;

/** The state back as a world (tag ids as names), for the engine's fixture adapter. */
function worldOf(state: LocalState) {
  const tagNames = new Map(state.all("tag").map((t) => [t.id, t.name]));
  return {
    ...W,
    settings: state.all("settings")[0] ?? W.settings,
    rules: state
      .all("monthStartRule")
      .map(({ fromMonth, startDay }) => ({ fromMonth, startDay })),
    accounts: state.all("account"),
    pots: state.all("pot"),
    groups: state.all("group"),
    lines: state.all("line"),
    overrides: state.all("lineOverride"),
    tags: state.all("tag"),
    transactions: state
      .all("transaction")
      .map((t) => ({ ...t, tags: t.tags.map((id) => tagNames.get(id) ?? "") })),
    pendingTransfers: state.all("pendingTransfer"),
    carried: state.all("carriedEntry"),
    closes: state.all("monthClose"),
    baselineExcludes: [],
  };
}

describe("stateFromWorld", () => {
  const state = stateFromWorld(W);

  it("holds what the seed stores: Ordinateur and its rows left out", () => {
    expect(state.all("settings")).toHaveLength(1);
    expect(state.all("monthStartRule")).toHaveLength(W.rules.length);
    expect(state.all("account")).toHaveLength(W.accounts.length);
    expect(state.all("pot")).toHaveLength(W.pots.length);
    expect(state.all("group")).toHaveLength(W.groups.length);
    expect(state.all("line")).toHaveLength(W.lines.length - 1);
    expect(state.get("line", X.lines.ordinateur)).toBeNull();
    expect(state.all("transaction")).toHaveLength(W.transactions.length - 2);
    expect(
      state.get("transaction", X.transactions.ordinateurNovembre),
    ).toBeNull();
    expect(state.all("tag")).toHaveLength(W.tags.length);
    expect(state.all("pendingTransfer")).toHaveLength(
      W.pendingTransfers.length,
    );
    expect(state.all("carriedEntry")).toHaveLength(W.carried.length);
    expect(state.all("monthClose")).toHaveLength(W.closes.length);
    expect(state.all("checkIn")).toEqual([]);
    expect(state.all("device")).toEqual([]);
  });

  it("keeps Ordinateur when the world excludes nothing", () => {
    const all = stateFromWorld({ ...W, baselineExcludes: [] });
    expect(all.get("line", X.lines.ordinateur)?.name).toBe("Ordinateur");
    expect(all.all("transaction")).toHaveLength(W.transactions.length);
  });

  it("folds tag names into tag ids", () => {
    const resto = state.get("transaction", X.transactions.sortiesResto);
    expect(resto?.tags).toEqual([X.tags.anniversaireLea]);
    expect(state.get("transaction", X.transactions.cadeaux)?.tags).toEqual([]);
  });

  it("gives the rules their fixed ids and stamps", () => {
    const [rule] = state.all("monthStartRule");
    expect(rule).toEqual({
      id: ruleId("2026-07" as MonthKey),
      fromMonth: "2026-07",
      startDay: 5,
      createdAt: W.settings.createdAt,
      updatedAt: W.settings.createdAt,
    });
  });

  it("wraps each row as a live record at the current version", () => {
    const loyer = state.record("line", X.lines.loyer);
    expect(loyer).toMatchObject({
      kind: "line",
      id: X.lines.loyer,
      v: RECORD_VERSION.line,
      hlc: FIXTURE_HLC,
      deletedAt: null,
    });
    expect(loyer?.data).toEqual(state.get("line", X.lines.loyer));
  });

  it("lists by id, the same order on every device", () => {
    const ids = state.all("line").map((l) => l.id);
    expect(ids).toEqual([...ids].sort());
  });

  it("leaves soft-deleted rows out", () => {
    const deleted = {
      ...W,
      transactions: W.transactions.map((t) =>
        t.id === X.transactions.pharmacie
          ? { ...t, deletedAt: "2026-12-09T20:00:00.000Z" }
          : t,
      ),
    };
    expect(
      stateFromWorld(deleted).get("transaction", X.transactions.pharmacie),
    ).toBeNull();
  });

  it("gives the golden figure: 785,65 € left to spend in décembre", () => {
    const input = buildMonthInput(worldOf(state), DEC);
    expect(leftToSpend(input, W.today).leftToSpend).toBe(78565);
  });

  it("refuses a row that fails its schema", () => {
    const [loyer] = W.lines;
    if (!loyer) throw new Error("no line");
    expect(() => fixtureRecord("line", { ...loyer, amount: -1 })).toThrow(
      /fixture line .*: schema/,
    );
  });
});

describe("stateFromRecords", () => {
  const records = recordsFromWorld(W);
  const pharmacie = X.transactions.pharmacie as Id;
  const tx = records.find((r) => r.id === pharmacie);
  if (tx?.kind !== "transaction") throw new Error("no Pharmacie");

  it("reads a tombstone through record() and records(), never get() or all()", () => {
    const tombstone = {
      ...tx,
      hlc: `1765400000000-0001-${tx.id}`,
      deletedAt: "2026-12-10T08:00:00.000Z",
    };
    const state = stateFromRecords([...records, tombstone]);
    expect(state.get("transaction", pharmacie)).toBeNull();
    expect(state.all("transaction").map((t) => t.id)).not.toContain(pharmacie);
    expect(state.record("transaction", pharmacie)).toEqual(tombstone);
    expect(state.records("transaction")).toContainEqual(tombstone);
  });

  it("answers null and [] for what it has never seen", () => {
    const state = stateFromRecords([]);
    expect(state.get("account", pharmacie)).toBeNull();
    expect(state.record("account", pharmacie)).toBeNull();
    expect(state.all("meta")).toEqual([]);
    expect(state.records("meta")).toEqual([]);
  });
});
