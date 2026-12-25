// The mark of a running upload (turning sync on): kept, so a kill resumes it
// at the next launch.
import type { Id } from "@pocket/shared";
import { secureStore } from "@/data/local-store/secure";

/** SecureStore's key of a Pocket's running upload (its keys allow `.`, `-`, `_`). */
const uploadingKey = (pocketId: Id): string => `pocket.syncUpload.${pocketId}`;

export const isUploading = async (pocketId: Id): Promise<boolean> =>
  (await secureStore.getItemAsync(uploadingKey(pocketId))) === "1";

export const setUploading = (pocketId: Id, on: boolean): Promise<void> =>
  on
    ? secureStore.setItemAsync(uploadingKey(pocketId), "1")
    : forgetUpload(pocketId);

export const forgetUpload = (pocketId: Id): Promise<void> =>
  secureStore.deleteItemAsync(uploadingKey(pocketId));
