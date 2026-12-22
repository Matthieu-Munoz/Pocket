// When this phone last saved a backup of its Pocket (backup.md § States):
// one SecureStore item, beside the data key's, with each Pocket’s date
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

// Keep Pocket identifiers inside the secure item, including the previous
// single-Pocket format when a second profile first saves a backup.
function parse(raw: string | null): Stored[] {
  if (raw === null) return [];
  try {
    const value = JSON.parse(raw);
    const entries: unknown[] =
      value?.v === 2 && Array.isArray(value.entries) ? value.entries : [value];
    return entries.filter((entry): entry is Stored => {
      const row = entry as Partial<Stored> | null;
      return (
        row?.v === 1 &&
        typeof row.pocketId === "string" &&
        typeof row.savedOn === "string" &&
        DATE.test(row.savedOn)
      );
    });
  } catch {
    return [];
  }
}

export function createBackupHistory(secure: SecureStoreLike): BackupHistory {
  let writes = Promise.resolve();
  const listeners = new Set<() => void>();
  return {
    async read(pocketId) {
      const stored = parse(await secure.getItemAsync(BACKUP_ITEM, OPTIONS));
      return stored.find((row) => row.pocketId === pocketId)?.savedOn ?? null;
    },
    save(pocketId, savedOn) {
      const write = writes.then(async () => {
        const previous = parse(await secure.getItemAsync(BACKUP_ITEM, OPTIONS));
        const entries = previous.filter((row) => row.pocketId !== pocketId);
        entries.push({ v: 1, pocketId, savedOn });
        await secure.setItemAsync(
          BACKUP_ITEM,
          JSON.stringify({ v: 2, entries }),
          OPTIONS,
        );
        for (const listener of listeners) listener();
      });
      writes = write.catch(() => {});
      return write;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
