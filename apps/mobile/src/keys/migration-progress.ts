// The owner's migration's progress on this phone (local-first design
// §11.3; the shared `migrateFromLegacy` saves its next step here), in one
// SecureStore item: a kill anywhere resumes at the step it stopped in, and
// the launch sends the phone back to `/migration` until it is `done`.
import { MIGRATION_STEPS, type MigrationStep } from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";

export const MIGRATION_ITEM = "pocket.migration.v1";
const OPTIONS = { requireAuthentication: false };

export function createMigrationProgress(secure: SecureStoreLike) {
  return {
    async load(): Promise<MigrationStep | "done" | null> {
      const raw = await secure.getItemAsync(MIGRATION_ITEM, OPTIONS);
      if (raw === "done") return "done";
      return MIGRATION_STEPS.includes(raw as MigrationStep)
        ? (raw as MigrationStep)
        : null;
    },
    save(next: MigrationStep | "done"): Promise<void> {
      return secure.setItemAsync(MIGRATION_ITEM, next, OPTIONS);
    },
    clear: (): Promise<void> => secure.deleteItemAsync(MIGRATION_ITEM, OPTIONS),
  };
}

/** The Phase 6 cache's file, read without creating it (`old-cache-file.ts`). */
export type OldCacheOnPhone = {
  /** Whether `pocket.db` is on the phone. */
  exists(): Promise<boolean>;
  /** Whether it holds Phase 6 data or a queue (`oldCacheHolds`). */
  holds(): Promise<boolean>;
};

/**
 * The owner's migration at launch: `begun` (saved, not done), `due` (this
 * phone holds the Phase 6 data or its queue), else `no`. A phone without
 * `pocket.db` has nothing to migrate: the file is never opened then, since
 * opening it would create it (and the Phase 6 store would fill it).
 */
export async function migrationStateOf(
  progress: Pick<ReturnType<typeof createMigrationProgress>, "load">,
  oldCache: OldCacheOnPhone,
): Promise<"begun" | "due" | "no"> {
  const saved = await progress.load();
  if (saved === "done") return "no";
  if (saved !== null) return "begun";
  if (!(await oldCache.exists())) return "no";
  return (await oldCache.holds()) ? "due" : "no";
}
