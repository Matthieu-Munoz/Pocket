// When the last backup was saved, per Pocket (Réglages' _Dernière : le 1er
// déc._, the close's _il y a 34 jours_).
import type { Id } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { TEST_POCKET_ID } from "@/data/local-store/test-support";
import { date } from "@/data/test-fixtures";
import { BACKUP_ITEM, createBackupHistory } from "./backup-history";
import { memorySecure } from "./test-secure";

const OTHER = "01939a00-0000-7000-8000-00000000ffff" as Id;

describe("the last backup's date", () => {
  it("is none until one is saved, then the newest", async () => {
    const h = createBackupHistory(memorySecure());
    expect(await h.read(TEST_POCKET_ID)).toBeNull();
    await h.save(TEST_POCKET_ID, date("2026-11-01"));
    await h.save(TEST_POCKET_ID, date("2026-12-11"));
    expect(await h.read(TEST_POCKET_ID)).toBe("2026-12-11");
  });

  it("belongs to its Pocket: another Pocket's date reads as none", async () => {
    const h = createBackupHistory(memorySecure());
    await h.save(OTHER, date("2026-12-11"));
    expect(await h.read(TEST_POCKET_ID)).toBeNull();
  });

  it("keeps both Pockets' dates on the same phone, including a previous installation", async () => {
    const secure = memorySecure();
    secure.items.set(
      BACKUP_ITEM,
      JSON.stringify({ v: 1, pocketId: TEST_POCKET_ID, savedOn: "2026-11-01" }),
    );
    const h = createBackupHistory(secure);
    await h.save(OTHER, date("2026-12-11"));
    expect(await createBackupHistory(secure).read(TEST_POCKET_ID)).toBe(
      "2026-11-01",
    );
    await h.save(TEST_POCKET_ID, date("2026-12-15"));
    expect(await createBackupHistory(secure).read(OTHER)).toBe("2026-12-11");
    expect(await h.read(TEST_POCKET_ID)).toBe("2026-12-15");
  });

  it("an unreadable item reads as none", async () => {
    const secure = memorySecure();
    secure.items.set(BACKUP_ITEM, "{oops");
    expect(await createBackupHistory(secure).read(TEST_POCKET_ID)).toBeNull();
  });

  it("tells who listens when a backup is saved", async () => {
    const h = createBackupHistory(memorySecure());
    let told = 0;
    const stop = h.subscribe(() => told++);
    await h.save(TEST_POCKET_ID, date("2026-12-11"));
    stop();
    await h.save(TEST_POCKET_ID, date("2026-12-12"));
    expect(told).toBe(1);
  });
});
