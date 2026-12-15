// The web export from the browser's store (patterns.md § Export, settings.md
// § Export; local-first plan, Task WM1): the same files the export routes
// gave, built from the local state.
import { exportDataFrom, exportJsonSchema, type IsoDate } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { strFromU8, unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exportFile, runExport, SLOW_AFTER_MS } from "./export-run";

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

// Phase 6 web-settings nit: the export's failure and its 2 s _Préparation
// de l’export…_ had no test. `runExport` is the buttons' run, without React.
describe("runExport", () => {
  afterEach(() => vi.useRealTimers());

  function deps(build: () => Promise<void>) {
    const said: { text: string; action?: string }[] = [];
    const slow: boolean[] = [];
    return {
      said,
      slow,
      deps: {
        build,
        setSlow: (on: boolean) => slow.push(on),
        show: (text: string, action?: { label: string }) =>
          said.push(action ? { text, action: action.label } : { text }),
        retry: vi.fn(),
      },
    };
  }

  it("a quick export: Export prêt, never Préparation", async () => {
    const t = deps(async () => {});
    await runExport(t.deps);
    expect(t.said).toEqual([{ text: "Export prêt" }]);
    expect(t.slow).not.toContain(true);
  });

  it("past 2 s: Préparation de l’export… until it ends", async () => {
    vi.useFakeTimers();
    let finish = () => {};
    const t = deps(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const done = runExport(t.deps);
    await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS - 1);
    expect(t.slow).toEqual([false]);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.slow).toEqual([false, true]);
    finish();
    await done;
    expect(t.slow).toEqual([false, true, false]);
    expect(t.said).toEqual([{ text: "Export prêt" }]);
  });

  it("a failure: L’export n’a pas abouti. with Réessayer, which runs it again", async () => {
    const t = deps(() => Promise.reject(new Error("quota")));
    await runExport(t.deps);
    expect(t.said).toEqual([
      { text: "L’export n’a pas abouti.", action: "Réessayer" },
    ]);
    expect(t.slow.at(-1)).toBe(false);
  });
});
