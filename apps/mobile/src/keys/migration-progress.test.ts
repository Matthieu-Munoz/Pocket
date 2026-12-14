import { describe, expect, it } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import {
  createMigrationProgress,
  migrationStateOf,
} from "./migration-progress";

function memory(): SecureStoreLike {
  const items = new Map<string, string>();
  return {
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      items.set(k, v);
    },
    deleteItemAsync: async (k) => {
      items.delete(k);
    },
  };
}

describe("the owner's migration's progress", () => {
  it("keeps the next step across launches, then done", async () => {
    const secure = memory();
    expect(await createMigrationProgress(secure).load()).toBeNull();
    await createMigrationProgress(secure).save("check");
    expect(await createMigrationProgress(secure).load()).toBe("check");
    await createMigrationProgress(secure).save("done");
    expect(await createMigrationProgress(secure).load()).toBe("done");
  });
});

describe("whether the owner's migration is due at launch", () => {
  const oldCache = (exists: boolean, holds: boolean) => {
    const asked: string[] = [];
    return {
      asked,
      port: {
        exists: async () => {
          asked.push("exists");
          return exists;
        },
        holds: async () => {
          asked.push("holds");
          return holds;
        },
      },
    };
  };

  it("no pocket.db on the phone: not due, and the file is never opened (opening it would create it)", async () => {
    const { asked, port } = oldCache(false, false);
    expect(
      await migrationStateOf(createMigrationProgress(memory()), port),
    ).toBe("no");
    expect(asked).toEqual(["exists"]);
  });

  it("the Phase 6 data or its queue in pocket.db: due; an empty file: not due", async () => {
    expect(
      await migrationStateOf(
        createMigrationProgress(memory()),
        oldCache(true, true).port,
      ),
    ).toBe("due");
    expect(
      await migrationStateOf(
        createMigrationProgress(memory()),
        oldCache(true, false).port,
      ),
    ).toBe("no");
  });

  it("begun: begun, whatever the file; done: no, without reading it", async () => {
    const secure = memory();
    await createMigrationProgress(secure).save("check");
    expect(
      await migrationStateOf(
        createMigrationProgress(secure),
        oldCache(false, false).port,
      ),
    ).toBe("begun");
    await createMigrationProgress(secure).save("done");
    const done = oldCache(true, true);
    expect(
      await migrationStateOf(createMigrationProgress(secure), done.port),
    ).toBe("no");
    expect(done.asked).toEqual([]);
  });
});
