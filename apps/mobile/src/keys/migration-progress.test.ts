import { describe, expect, it } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import { createMigrationProgress } from "./migration-progress";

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
