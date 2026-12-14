// The 12 words this browser made, kept until noted and after (Réglages).
import type { Id } from "@pocket/shared";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { requestResult } from "@/local/idb";
import { PhraseVault, phraseDatabaseName } from "./vault";

const POCKET = "0193a5b2-7c00-7000-8000-000000000001" as Id;
const words = Array.from({ length: 12 }, (_, i) => `mot${i}`);

describe("PhraseVault", () => {
  it("keeps the words sealed (never in clear) and reads them back after a reload", async () => {
    const idb = new IDBFactory();
    await new PhraseVault({ indexedDB: idb }).keep(POCKET, words, {
      remember: true,
    });
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = idb.open(phraseDatabaseName);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const raw = await requestResult(
      db.transaction(["phrases"]).objectStore("phrases").get(POCKET),
    );
    db.close();
    expect(JSON.stringify(raw)).not.toContain("mot1");
    const again = new PhraseVault({ indexedDB: idb });
    expect(await again.read(POCKET)).toEqual({ words, noted: false });
  });

  it("marks them noted, and forgets them", async () => {
    const vault = new PhraseVault({ indexedDB: new IDBFactory() });
    expect(await vault.read(POCKET)).toBeNull();
    await vault.keep(POCKET, words, { remember: true });
    await vault.markNoted(POCKET);
    expect(await vault.read(POCKET)).toEqual({ words, noted: true });
    await vault.forget(POCKET);
    expect(await vault.read(POCKET)).toBeNull();
  });

  it("keeps them in memory only when the browser isn't remembered", async () => {
    const idb = new IDBFactory();
    const vault = new PhraseVault({ indexedDB: idb });
    await vault.keep(POCKET, words, { remember: false });
    expect(await vault.read(POCKET)).toEqual({ words, noted: false });
    expect(await new PhraseVault({ indexedDB: idb }).read(POCKET)).toBeNull();
  });
});
