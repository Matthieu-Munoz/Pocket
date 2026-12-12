import { describe, expect, it } from "vitest";
import type { Id, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { hlcZero } from "./hlc";
import { idFor } from "./ids";
import { mergeRecord } from "./merge";
import { RECORD_VERSION } from "./records";
import type { Hlc, IsoDateTime, LocalRecord } from "./types";

const A = "0193a5b2-7c00-7000-8000-0000000000a1" as Id;
const B = "0193a5b2-7c00-7000-8000-0000000000b2" as Id;
const T = 1_765_400_000_000;
const DAY = 86_400_000;
const DELETED = "2026-12-10T10:00:00.000Z" as IsoDateTime;
const at = (ms: number, device: Id, counter = 0): Hlc =>
  `${ms}-${counter.toString(16).padStart(4, "0")}-${device}`;

const tx0 = W.transactions.find((t) => t.id === X.transactions.coursesDimanche);
if (!tx0) throw new Error("no transaction");
const txData = { ...tx0, tags: [] as Id[] };

function tx(
  hlc: Hlc,
  patch: Partial<typeof txData> = {},
  deletedAt: IsoDateTime | null = null,
): LocalRecord<"transaction"> {
  return {
    kind: "transaction",
    id: txData.id,
    v: RECORD_VERSION.transaction,
    hlc,
    deletedAt,
    data: { ...txData, ...patch, deletedAt },
  };
}
const tombstone = (hlc: Hlc) => tx(hlc, {}, DELETED);
const purged = (hlc: Hlc): LocalRecord<"transaction"> => ({
  ...tombstone(hlc),
  data: null,
});

/** Both orders give the same winner. */
function merged<R extends LocalRecord>(a: R, b: R): R {
  const ab = mergeRecord(a, b) as R;
  expect(mergeRecord(b, a)).toEqual(ab);
  return ab;
}

describe("mergeRecord", () => {
  it("S1: the higher clock wins, the same whichever order", () => {
    const older = tx(at(T, B), { amount: 100 });
    const newer = tx(at(T + 1, A), { amount: 200 });
    expect(merged(older, newer)).toBe(newer);
    // Equal millis and counters: the higher device id.
    const fromA = tx(at(T, A, 3), { amount: 300 });
    const fromB = tx(at(T, B, 3), { amount: 400 });
    expect(merged(fromA, fromB)).toBe(fromB);
  });

  it("S1: a record merged with itself is itself", () => {
    const r = tx(at(T, A));
    expect(mergeRecord(r, { ...r })).toEqual(r);
  });

  it("S1: two zero-clock materializations tie and merge into one", () => {
    const id = idFor("transaction", [X.lines.netflix, "2026-12"]);
    const fromA = { ...tx(hlcZero(A)), id, data: { ...txData, id } };
    const fromB = { ...tx(hlcZero(B)), id, data: { ...txData, id } };
    expect(merged(fromA, fromB)).toBe(fromB);
  });

  it("S1: a tombstone beats a zero-clock materialization", () => {
    const materialized = tx(hlcZero(B));
    const deleted = tombstone(at(T, A));
    expect(merged(materialized, deleted)).toBe(deleted);
  });

  it("S1: a newer edit beats an older tombstone (undelete)", () => {
    const deleted = tombstone(at(T, A));
    const restored = tx(at(T + 10, B), { amount: 999 });
    expect(merged(deleted, restored)).toBe(restored);
    // An older edit doesn't.
    expect(merged(deleted, tx(at(T - 10, B)))).toBe(deleted);
  });

  it("S1: a purged row stays purged, even against a later edit", () => {
    const gone = purged(at(T, A));
    const staleEdit = tx(at(T + 60 * DAY, B), { amount: 999 });
    expect(merged(gone, staleEdit)).toBe(gone);
    // Against its own tombstone at the same clock, the wiped one wins.
    expect(merged(gone, tombstone(at(T, A)))).toBe(gone);
    // Two purged versions: the higher clock.
    const later = purged(at(T + DAY, B));
    expect(merged(gone, later)).toBe(later);
  });

  it("S1: a purged natural-key row can be made again (an override put after 30 days)", () => {
    const month = "2027-01" as MonthKey;
    const id = idFor("lineOverride", [X.lines.courses, month]);
    const data = {
      id,
      createdAt: DELETED,
      updatedAt: DELETED,
      lineId: X.lines.courses,
      month,
      amount: 5000,
    };
    const gone: LocalRecord<"lineOverride"> = {
      kind: "lineOverride",
      id,
      v: 1,
      hlc: at(T, A),
      deletedAt: DELETED,
      data: null,
    };
    const again: LocalRecord<"lineOverride"> = {
      ...gone,
      hlc: at(T + 40 * DAY, B),
      deletedAt: null,
      data,
    };
    expect(merged(gone, again)).toBe(again);
  });

  it("S1: equal clocks with different contents still pick one winner in both orders", () => {
    const one = tx(at(T, A), { amount: 1 });
    const two = tx(at(T, A), { amount: 2 });
    expect([one, two]).toContain(merged(one, two));
    expect(merged(one, tombstone(at(T, A)))).toEqual(tombstone(at(T, A)));
  });
});
