// _Mes données_' export on Android (settings.md § Export, § States;
// patterns.md § Export): generate, then the folder picker, then the save.
import { describe, expect, it, vi } from "vitest";
import type { ExportSaved, PreparedExport } from "@/data/export";
import {
  type ExportFlowDeps,
  exportOutcomeView,
  runExport,
} from "./export-flow";

const prepared: PreparedExport & { state: "ready" } = {
  state: "ready",
  kind: "zip",
  bytes: new Uint8Array([1, 2, 3]),
  fileName: "pocket-export-2026-12-10.zip",
  mimeType: "application/zip",
  unsent: 2,
};
const saved: ExportSaved = {
  state: "saved",
  uri: "content://downloads/pocket-export-2026-12-10.zip",
  fileName: "pocket-export-2026-12-10.zip",
  unsent: 2,
};

function deps(over: Partial<ExportFlowDeps> = {}): ExportFlowDeps {
  return {
    prepare: vi.fn(async () => prepared),
    pick: vi.fn(async () => "content://tree/primary%3ADownload"),
    save: vi.fn(async () => saved),
    ...over,
  };
}

describe("runExport", () => {
  it("generates first, then opens the picker, then saves there", async () => {
    const d = deps();
    const order: string[] = [];
    vi.mocked(d.prepare).mockImplementation(async () => {
      order.push("prepare");
      return prepared;
    });
    vi.mocked(d.pick).mockImplementation(async () => {
      order.push("pick");
      return "content://tree/x";
    });
    await expect(runExport(d, "zip")).resolves.toEqual({
      kind: "saved",
      saved,
      mimeType: "application/zip",
    });
    expect(order).toEqual(["prepare", "pick"]);
    expect(d.save).toHaveBeenCalledWith(prepared, "content://tree/x");
  });

  it("saves nothing and shows nothing when the picker is cancelled", async () => {
    const d = deps({ pick: vi.fn(async () => null) });
    await expect(runExport(d, "json")).resolves.toEqual({ kind: "cancelled" });
    expect(d.save).not.toHaveBeenCalled();
  });

  it("opens no picker offline", async () => {
    const d = deps({
      prepare: vi.fn(async () => ({ state: "offline" as const })),
    });
    await expect(runExport(d, "json")).resolves.toEqual({ kind: "offline" });
    expect(d.pick).not.toHaveBeenCalled();
  });

  it("fails when the download or the write fails", async () => {
    const down = deps({
      prepare: vi.fn(async () => {
        throw new Error("500");
      }),
    });
    await expect(runExport(down, "zip")).resolves.toEqual({ kind: "failed" });
    expect(down.pick).not.toHaveBeenCalled();
    const write = deps({
      save: vi.fn(async () => {
        throw new Error("disk");
      }),
    });
    await expect(runExport(write, "zip")).resolves.toEqual({ kind: "failed" });
  });
});

describe("exportOutcomeView", () => {
  it("says _Export prêt_ with _Ouvrir_, and the unsent note", () => {
    expect(
      exportOutcomeView({ kind: "saved", saved, mimeType: "application/zip" }),
    ).toEqual({
      snackbar: { message: "Export prêt", action: "open" },
      unsent: "2 opérations pas encore envoyées ne sont pas dans l’export.",
    });
    expect(
      exportOutcomeView({
        kind: "saved",
        saved: { ...saved, unsent: 0 },
        mimeType: "application/zip",
      }).unsent,
    ).toBeNull();
  });

  it("offers _Réessayer_ after a failure", () => {
    expect(exportOutcomeView({ kind: "failed" })).toEqual({
      snackbar: { message: "L’export n’a pas abouti.", action: "retry" },
      unsent: null,
    });
  });

  it("says it is online only when the server was out of reach", () => {
    expect(exportOutcomeView({ kind: "offline" })).toEqual({
      snackbar: { message: "Disponible en ligne", action: null },
      unsent: null,
    });
  });

  it("shows nothing when the picker was cancelled", () => {
    expect(exportOutcomeView({ kind: "cancelled" })).toEqual({
      snackbar: null,
      unsent: null,
    });
  });
});
