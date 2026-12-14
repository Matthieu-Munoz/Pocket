// The export from the phone's local store (local-first, Task RMT1): the
// whole history is on the phone, so it works offline and leaves nothing out.
import type { IsoDate } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { prepareLocalExport } from "./local-export";

const state = stateFromWorld(W);
const at = "2026-12-13T09:00:00.000Z";
const today = "2026-12-13" as IsoDate;

describe("prepareLocalExport", () => {
  it("the JSON file: every transaction, named for today, nothing left out", () => {
    const p = prepareLocalExport(state, "json", today, at);
    expect(p).toMatchObject({
      state: "ready",
      kind: "json",
      fileName: "pocket-export-2026-12-13.json",
      mimeType: "application/json",
      unsent: 0,
    });
    const json = JSON.parse(new TextDecoder().decode(p.bytes));
    expect(json.exportedAt).toBe(at);
    expect(json.transactions).toHaveLength(state.all("transaction").length);
  });

  it("the zip: the CSV files of 09-content (shared's `exportZip`)", () => {
    const p = prepareLocalExport(state, "zip", today, at);
    expect(p.fileName).toBe("pocket-export-2026-12-13.zip");
    expect(p.mimeType).toBe("application/zip");
    // A zip starts with its local file header, PK\x03\x04.
    expect([...p.bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const names = new TextDecoder().decode(p.bytes);
    expect(names).toContain(".csv");
  });
});
