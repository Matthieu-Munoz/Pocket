import { ApiError, ERROR_MESSAGES } from "@pocket/shared";
import type { LocalStoreHandle } from "@/local";

// These operations require a live relay. Load their upload, resealing and
// row-reading code only for a rotation or a copy moving to a new key.
export { moveToNewKey, rotateKey, showSavedKey } from "@pocket/shared";

const CATCH_UP_MS = 15_000;

/**
 * What a sync's error says of this browser's key or Pocket: Pocket's own
 * answer, which no other try changes. Null: nothing.
 */
const ANSWERS = [
  "epoch_stale",
  "key_refused",
  "key_unconfirmed",
  "sync_off",
  "wrong_pocket",
] as const;
function answerOf(code: string | null): ApiError | null {
  const known = ANSWERS.find((c) => c === code);
  return known ? new ApiError(409, known, ERROR_MESSAGES[known]) : null;
}

/**
 * A sync that pushed everything and pulled to the end, after now (the
 * rotation's catch-up). Throws what Pocket answers instead (another key is
 * the Pocket's), or the network error when nothing comes.
 */
export async function catchUp(read: () => LocalStoreHandle): Promise<void> {
  const first = read().sync;
  const before = first?.lastSyncedAt ?? null;
  read().syncNow();
  for (let waited = 0; waited < CATCH_UP_MS; waited += 200) {
    await new Promise((r) => setTimeout(r, 200));
    const s = read().sync;
    if (
      s &&
      s.state === "idle" &&
      s.lastSyncedAt !== null &&
      s.lastSyncedAt !== before
    ) {
      return;
    }
    // Not what the sync before this one was told.
    const refused =
      s && s !== first && s.state !== "syncing" ? answerOf(s.error) : null;
    if (refused) throw refused;
  }
  throw new ApiError(0, "network", ERROR_MESSAGES.network);
}
