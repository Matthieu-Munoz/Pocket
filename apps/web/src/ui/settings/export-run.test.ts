// The web export from the browser's store (patterns.md § Export, settings.md
// § Export; local-first plan, Task WM1): the same files the export routes
// gave, built from the local state.
import { exportDataFrom, exportJsonSchema, type IsoDate } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { exportFile } from "./export-run";

const today = "2026-12-10" as IsoDate;
const data = exportDataFrom(stateFromWorld(W), {
  exportedAt: "2026-12-10T13:32:00.000Z",
});

describe("exportFile", () => {
  it("JSON: pocket-export-[date].json, the contract's shape", async () => {
    const file = exportFile("json", data, today);
    expect(file.filename).toBe("pocket-export-2026-12-10.json");
    expect(file.blob.type).toBe("application/json");
    const parsed = exportJsonSchema.parse(JSON.parse(await file.blob.text()));
    expect(parsed.transactions).toHaveLength(data.transactions.length);
  });

  it("CSV: pocket-export-[date].zip with the CSV files", async () => {
    const file = exportFile("csv", data, today);
    expect(file.filename).toBe("pocket-export-2026-12-10.zip");
    expect(file.blob.type).toBe("application/zip");
    const files = unzipSync(new Uint8Array(await file.blob.arrayBuffer()));
    expect(Object.keys(files)).toContain("operations.csv");
    expect(
      strFromU8(files["operations.csv"] as Uint8Array).length,
    ).toBeGreaterThan(0);
  });
});
