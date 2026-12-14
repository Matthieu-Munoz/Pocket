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
  };
}
