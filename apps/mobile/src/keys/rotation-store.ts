// A key rotation in progress on this phone (devices.md § Key rotation: it
// resumes if the app is closed, from where it stopped): the shared
// `RotationState`, new key included, in one SecureStore item beside the
// data key's.
import {
  base64urlToBytes,
  bytesToBase64url,
  ROTATION_STEPS,
  type RotationState,
} from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";

export const ROTATION_ITEM = "pocket.rotation.v1";
const OPTIONS = { requireAuthentication: false };

export function createRotationStore(secure: SecureStoreLike) {
  return {
    async read(): Promise<RotationState | null> {
      const raw = await secure.getItemAsync(ROTATION_ITEM, OPTIONS);
      if (raw === null) return null;
      try {
        const v = JSON.parse(raw) as Omit<RotationState, "dataKey"> & {
          key: string;
        };
        const dataKey = base64urlToBytes(v.key);
        if (dataKey.length !== 32 || !ROTATION_STEPS.includes(v.step)) {
          return null;
        }
        return {
          pocketId: v.pocketId ?? null,
          epoch: v.epoch,
          dataKey,
          step: v.step,
          uploaded: v.uploaded,
          newWords: v.newWords,
        };
      } catch {
        return null;
      }
    },
    async save(state: RotationState | null): Promise<void> {
      if (state === null) {
        await secure.deleteItemAsync(ROTATION_ITEM, OPTIONS);
        return;
      }
      const { dataKey, ...rest } = state;
      await secure.setItemAsync(
        ROTATION_ITEM,
        JSON.stringify({ ...rest, key: bytesToBase64url(dataKey) }),
        OPTIONS,
      );
    },
  };
}
