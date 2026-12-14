// When this phone last saved a backup of its Pocket (backup.md § States):
// one SecureStore item, beside the data key's, for the Pocket it belongs to
// (another Pocket's date reads as none). Read by Réglages and the close.
import type { Id, IsoDate } from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";

export const BACKUP_ITEM = "pocket.backup.v1";
const OPTIONS = { requireAuthentication: false };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Stored = { v: 1; pocketId: Id; savedOn: IsoDate };

export type BackupHistory = {
  /** The day the last backup of this Pocket was saved, or null. */
  read(pocketId: Id): Promise<IsoDate | null>;
  save(pocketId: Id, savedOn: IsoDate): Promise<void>;
  /** Told after each save (the rows read the date again). */
  subscribe(listener: () => void): () => void;
};

function parse(raw: string | null): Stored | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    if (
      value.v !== 1 ||
      typeof value.pocketId !== "string" ||
      typeof value.savedOn !== "string" ||
      !DATE.test(value.savedOn)
    ) {
      return null;
    }
    return value as Stored;
  } catch {
    return null;
  }
}

export function createBackupHistory(secure: SecureStoreLike): BackupHistory {
  const listeners = new Set<() => void>();
  return {
    async read(pocketId) {
      const stored = parse(await secure.getItemAsync(BACKUP_ITEM, OPTIONS));
      return stored?.pocketId === pocketId ? stored.savedOn : null;
    },
    async save(pocketId, savedOn) {
      const stored: Stored = { v: 1, pocketId, savedOn };
      await secure.setItemAsync(BACKUP_ITEM, JSON.stringify(stored), OPTIONS);
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
