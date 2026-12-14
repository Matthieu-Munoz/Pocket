import {
  exportDataFrom,
  type Id,
  type LocalRecord,
  type LocalState,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { onlyRecords } from "./unsent-export";

const account = (n: number, name: string): LocalRecord =>
  ({
    kind: "account",
    id: `0190a000-0000-7000-8000-${String(n).padStart(12, "0")}`,
    v: 1,
    hlc: `1765620000000-${String(n).padStart(4, "0")}-0190a000-0000-7000-8000-0000000000d1`,
    deletedAt: null,
    data: {
      id: `0190a000-0000-7000-8000-${String(n).padStart(12, "0")}`,
      name,
      kind: "current",
      startingBalance: 10_000,
      startingDate: "2026-12-01",
      sortOrder: n,
      archivedAt: null,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    },
  }) as unknown as LocalRecord;

describe("_Exporter ces modifications_: the plain export of the unsent changes only", () => {
  it("a state of the given records alone, read as the export reads a store", () => {
    const state: LocalState = onlyRecords([account(2, "Livret A")]);
    expect(state.all("account").map((a) => a.name)).toEqual(["Livret A"]);
    expect(state.get("account", account(2, "").id as Id)?.name).toBe(
      "Livret A",
    );
    expect(state.records("pot")).toEqual([]);
    const data = exportDataFrom(state, {
      exportedAt: "2026-12-14T10:00:00.000Z",
    });
    expect(data.accounts.map((a) => a.name)).toEqual(["Livret A"]);
    expect(data.transactions).toEqual([]);
  });

  it("tombstones are kept as records, never read as live", () => {
    const gone = {
      ...account(3, "Ancien"),
      deletedAt: "2026-12-02T10:00:00.000Z",
    } as LocalRecord;
    const state = onlyRecords([gone]);
    expect(state.all("account")).toEqual([]);
    expect(state.records("account")).toHaveLength(1);
  });
});
