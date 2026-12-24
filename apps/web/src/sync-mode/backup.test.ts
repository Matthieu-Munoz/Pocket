import {
  type LocalRecord,
  type LocalState,
  RECORD_KINDS,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { allRecords } from "./backup";

describe("what the web's backup file holds", () => {
  it("is every record of every kind, tombstones included", () => {
    const held = new Map(
      RECORD_KINDS.map((kind) => [
        kind,
        [
          { kind, id: `${kind}-1`, deletedAt: null },
          { kind, id: `${kind}-2`, deletedAt: "2026-12-01T00:00:00.000Z" },
        ] as unknown as LocalRecord[],
      ]),
    );
    const state = {
      records: (kind: LocalRecord["kind"]) => held.get(kind) ?? [],
    } as unknown as LocalState;
    expect(allRecords(state)).toEqual([...held.values()].flat());
  });
});
