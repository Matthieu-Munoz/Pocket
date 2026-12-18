// The export's file on Android (patterns.md § Export, Phase 6 plan, Task
// D2; built from the local store, ui/settings/local-export.ts): its name,
// the note for operations not in it, and the write into the picked folder.
import type { IsoDate } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  exportFileName,
  exportUnsentText,
  type PreparedExport,
  saveExport,
} from "./export";

const TODAY = "2026-12-13" as IsoDate;
const FOLDER =
  "content://com.android.externalstorage.documents/tree/primary%3ADownload";

describe("saveExport (built first, then the picker)", () => {
  it("writes the prepared file into the picked folder", async () => {
    const write = vi.fn(
      async (folder: string, name: string) => `${folder}/document/${name}`,
    );
    const prepared: PreparedExport = {
      kind: "zip",
      bytes: new Uint8Array([1, 2, 3]),
      fileName: "pocket-export-2026-12-13.zip",
      mimeType: "application/zip",
      unsent: 0,
    };
    expect(await saveExport({ write }, prepared, FOLDER)).toEqual({
      state: "saved",
      uri: `${FOLDER}/document/pocket-export-2026-12-13.zip`,
      fileName: "pocket-export-2026-12-13.zip",
      unsent: 0,
    });
    expect(write).toHaveBeenCalledWith(
      FOLDER,
      "pocket-export-2026-12-13.zip",
      "application/zip",
      prepared.bytes,
    );
  });
});

describe("names and the note", () => {
  it("pocket-export-[date] with Paris's date", () => {
    expect(exportFileName("json", TODAY)).toBe("pocket-export-2026-12-13.json");
    expect(exportFileName("zip", TODAY)).toBe("pocket-export-2026-12-13.zip");
  });

  it("_[n] modifications pas encore envoyées ne sont pas dans l’export._", () => {
    expect(exportUnsentText(0)).toBeNull();
    expect(exportUnsentText(1)).toBe(
      "1 modification pas encore envoyée n’est pas dans l’export.",
    );
    expect(exportUnsentText(2)).toBe(
      "2 modifications pas encore envoyées ne sont pas dans l’export.",
    );
  });
});
