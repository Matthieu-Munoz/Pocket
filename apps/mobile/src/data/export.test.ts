import {
  ApiError,
  type IsoDate,
  type SyncOp,
  type SyncResult,
} from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ExportDeps,
  type ExportKind,
  exportFileName,
  exportTo,
  exportUnsentText,
  fileNameFromDisposition,
  prepareExport,
  saveExport,
} from "./export";
import { createMemoryStorage } from "./storage";
import { createDataStore, type DataStore } from "./store";
import { bootstrapFixture, date, tid, upsertBody } from "./test-fixtures";
import type { BalanceEngine } from "./view";

// The export on Android (patterns.md § Export, Phase 6 plan, Task D2): what
// is queued is sent first, the server's file is downloaded and written
// through the folder the system picker gave. Offline it is online only;
// operations that couldn't be sent are counted for the note.
const TODAY = date("2026-12-13");
const FOLDER =
  "content://com.android.externalstorage.documents/tree/primary%3ADownload";

const flatEngine: BalanceEngine = {
  accountBalance: (a) => a.startingBalance,
  potBalance: (p) => ({ balance: p.startingBalance, owedBack: 0 }),
  loanRemaining: (a) => a.startingBalance,
};

/** The order things happened in: `sync:n`, `download:kind`, `write:name`. */
let calls: string[];
let syncMode: "ok" | "reject" | "network";
let store: DataStore;
let n: number;

function fakeApi() {
  return {
    sync: vi.fn(async ({ body }: { body: { ops: SyncOp[] } }) => {
      calls.push(`sync:${body.ops.length}`);
      if (syncMode === "network") throw new ApiError(0, "network", "x");
      return {
        results: body.ops.map(
          (op): SyncResult =>
            syncMode === "reject"
              ? { opId: op.opId, status: "rejected", reason: "Non." }
              : { opId: op.opId, status: "ok" },
        ),
      };
    }),
    bootstrap: vi.fn(async () => bootstrapFixture()),
  };
}

const BYTES: Record<ExportKind, Uint8Array> = {
  json: new Uint8Array([123, 125]),
  zip: new Uint8Array([80, 75, 3, 4]),
};

function deps(overrides: Partial<ExportDeps> = {}): ExportDeps & {
  written: { folder: string; name: string; mime: string; bytes: Uint8Array }[];
} {
  const written: {
    folder: string;
    name: string;
    mime: string;
    bytes: Uint8Array;
  }[] = [];
  return {
    store,
    today: () => TODAY as IsoDate,
    download: vi.fn(async (kind: ExportKind) => {
      calls.push(`download:${kind}`);
      return { bytes: BYTES[kind], fileName: null };
    }),
    write: vi.fn(async (folder, name, mime, bytes) => {
      calls.push(`write:${name}`);
      written.push({ folder, name, mime, bytes });
      return `${folder}/document/${name}`;
    }),
    ...overrides,
    written,
  };
}

beforeEach(async () => {
  calls = [];
  syncMode = "ok";
  n = 0;
  const storage = createMemoryStorage();
  await storage.saveCache(bootstrapFixture());
  store = createDataStore({
    storage,
    api: fakeApi() as never,
    newId: () => tid(`n${++n}`),
    now: () => new Date("2026-12-13T18:05:00.000Z"),
    engine: flatEngine,
    // Retries never fire here.
    timers: { setTimeout: () => null, clearTimeout: () => {} },
  });
  await store.start();
});

describe("exportTo", () => {
  it.each([
    ["json", "pocket-export-2026-12-13.json", "application/json"],
    ["zip", "pocket-export-2026-12-13.zip", "application/zip"],
  ] as const)(
    "%s: sends the queue first, downloads the server's file and writes it into the picked folder",
    async (kind, name, mime) => {
      store.setOnline(false);
      await store.saveTransaction(tid(1), upsertBody());
      store.setOnline(true);
      calls = [];
      const d = deps();
      const result = await exportTo(d, kind, FOLDER);
      expect(calls[0]).toBe("sync:1");
      expect(calls.slice(-2)).toEqual([`download:${kind}`, `write:${name}`]);
      expect(d.written).toEqual([
        { folder: FOLDER, name, mime, bytes: BYTES[kind] },
      ]);
      expect(result).toEqual({
        state: "saved",
        uri: `${FOLDER}/document/${name}`,
        fileName: name,
        unsent: 0,
      });
    },
  );

  it("names the file as the server does when it says (Content-Disposition)", async () => {
    const d = deps({
      download: async () => ({
        bytes: BYTES.zip,
        fileName: "pocket-export-2026-12-14.zip",
      }),
    });
    const result = await exportTo(d, "zip", FOLDER);
    expect(result).toMatchObject({ fileName: "pocket-export-2026-12-14.zip" });
  });

  it("offline: the online-only marker; nothing downloaded or written", async () => {
    store.setOnline(false);
    const d = deps();
    expect(await exportTo(d, "json", FOLDER)).toEqual({ state: "offline" });
    expect(d.download).not.toHaveBeenCalled();
    expect(d.write).not.toHaveBeenCalled();
  });

  it("the server unreachable when sending the queue: offline too", async () => {
    store.setOnline(false);
    await store.saveTransaction(tid(1), upsertBody());
    syncMode = "network";
    store.setOnline(true);
    const d = deps();
    expect(await exportTo(d, "zip", FOLDER)).toEqual({ state: "offline" });
    expect(d.download).not.toHaveBeenCalled();
  });

  it("operations that couldn't be sent: exported anyway, counted for the note", async () => {
    store.setOnline(false);
    await store.saveTransaction(tid(1), upsertBody());
    await store.saveTransaction(tid(2), upsertBody({ amount: 500 }));
    syncMode = "reject";
    store.setOnline(true);
    const result = await exportTo(deps(), "json", FOLDER);
    expect(result).toMatchObject({ state: "saved", unsent: 2 });
  });

  it("a failed download writes nothing and throws (_L’export n’a pas abouti._)", async () => {
    const d = deps({
      download: async () => {
        throw new ApiError(503, "server", "x");
      },
    });
    await expect(exportTo(d, "zip", FOLDER)).rejects.toMatchObject({
      code: "server",
    });
    expect(d.write).not.toHaveBeenCalled();
  });
});

describe("prepareExport and saveExport (generated first, then the picker)", () => {
  it("prepares without a folder; the save writes it once picked", async () => {
    const d = deps();
    const prepared = await prepareExport(d, "zip");
    expect(prepared).toEqual({
      state: "ready",
      kind: "zip",
      bytes: BYTES.zip,
      fileName: "pocket-export-2026-12-13.zip",
      mimeType: "application/zip",
      unsent: 0,
    });
    expect(d.write).not.toHaveBeenCalled();
    if (prepared.state !== "ready") throw new Error("not ready");
    expect(await saveExport(d, prepared, FOLDER)).toEqual({
      state: "saved",
      uri: `${FOLDER}/document/pocket-export-2026-12-13.zip`,
      fileName: "pocket-export-2026-12-13.zip",
      unsent: 0,
    });
  });
});

describe("names and the note", () => {
  it("pocket-export-[date] with Paris's date", () => {
    expect(exportFileName("json", TODAY)).toBe("pocket-export-2026-12-13.json");
    expect(exportFileName("zip", TODAY)).toBe("pocket-export-2026-12-13.zip");
  });

  it("reads the server's file name", () => {
    expect(
      fileNameFromDisposition(
        'attachment; filename="pocket-export-2026-12-10.json"',
      ),
    ).toBe("pocket-export-2026-12-10.json");
    expect(
      fileNameFromDisposition("attachment; filename=pocket-export.zip"),
    ).toBe("pocket-export.zip");
    expect(fileNameFromDisposition(null)).toBeNull();
    expect(fileNameFromDisposition("attachment")).toBeNull();
    // Never a path.
    expect(
      fileNameFromDisposition('attachment; filename="../../evil.zip"'),
    ).toBeNull();
  });

  it("_[n] opérations pas encore envoyées ne sont pas dans l’export._", () => {
    expect(exportUnsentText(0)).toBeNull();
    expect(exportUnsentText(1)).toBe(
      "1 opération pas encore envoyée n’est pas dans l’export.",
    );
    expect(exportUnsentText(2)).toBe(
      "2 opérations pas encore envoyées ne sont pas dans l’export.",
    );
  });
});
