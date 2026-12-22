// _Exporter ces modifications_ (design §8.3): the plain export of the
// changes this browser couldn't send, not the whole budget, in the plain
// export's own format.
import { exportJsonSchema, type LocalRecord } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { unsentExportData } from "./export-plain";

const state = stateFromWorld(W);

describe("unsentExportData", () => {
  it("holds only the unsent records, as the plain export lays them out", () => {
    const [a, b] = state.records("transaction") as LocalRecord[];
    const [line] = state.records("line") as LocalRecord[];
    const data = unsentExportData([a, b, line] as LocalRecord[], {
      exportedAt: "2026-12-14T10:00:00.000Z",
    });
    expect(exportJsonSchema.parse(data)).toEqual(data);
    expect(data.exportedAt).toBe("2026-12-14T10:00:00.000Z");
    expect(data.transactions.map((t) => t.id).sort()).toEqual(
      [a?.id, b?.id].sort(),
    );
    expect(data.lines.map((l) => l.id)).toEqual([line?.id]);
    expect(data.accounts).toEqual([]);
    expect(data.pots).toEqual([]);
  });

  it("nothing unsent: an empty export", () => {
    const data = unsentExportData([], {
      exportedAt: "2026-12-14T10:00:00.000Z",
    });
    expect(data.transactions).toEqual([]);
    expect(data.lines).toEqual([]);
  });
});

it("keeps an unsent rollover's reference to a line that has already synced", () => {
  const entry = state
    .records("carriedEntry")
    .find((r) => r.data?.reason === "rollover");
  if (!entry?.data?.lineId) throw new Error("Missing rollover line");
  const data = unsentExportData([entry], {
    exportedAt: "2026-12-14T10:00:00.000Z",
  });
  expect(data.lines).toEqual([]);
  expect(data.carried).toEqual([entry.data]);
});
