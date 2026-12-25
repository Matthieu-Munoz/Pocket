// The data key on the phone (local-first design §6.2; Task MS1): in
// expo-secure-store (the Android Keystore) without `requireAuthentication`,
// so the quick-add shortcut, the notifications and a new fingerprint never
// lose it. Read once at launch, then kept in memory. Never logged.
//
// One item holds the Pocket it belongs to, this device's id, the epoch and
// the 32-byte key (base64url): the store opens offline from it alone.
import {
  base64urlToBytes,
  bytesToBase64url,
  type Id,
  idSchema,
} from "@pocket/shared";

/** The part of expo-secure-store used here (tests pass a map). */
export type SecureStoreLike = {
  getItemAsync(key: string, options?: SecureOptions): Promise<string | null>;
  setItemAsync(
    key: string,
    value: string,
    options?: SecureOptions,
  ): Promise<void>;
  deleteItemAsync(key: string, options?: SecureOptions): Promise<void>;
};
type SecureOptions = { requireAuthentication?: boolean };

/** SecureStore keys take letters, digits, `.`, `-` and `_`. */
export const DATA_KEY_ITEM = "pocket.dataKey.v1";
/**
 * The key a store is moving to, kept from before the move until the new
 * store has opened: a launch in between finishes the move with it.
 */
export const NEXT_KEY_ITEM = "pocket.dataKey.next.v1";
const OPTIONS: SecureOptions = { requireAuthentication: false };

export type DataKeyEntry = {
  pocketId: Id;
  /** This device's id (`POST devices`), the HLC's and the store's. */
  deviceId: Id;
  epoch: number;
  /** 32 bytes. */
  dataKey: Uint8Array;
};

const isId = (v: unknown): v is Id => idSchema.safeParse(v).success;

function parse(raw: string): DataKeyEntry | null {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof json !== "object" || json === null || json.v !== 1) return null;
  const { pocketId, deviceId, epoch, key } = json;
  if (!isId(pocketId) || !isId(deviceId) || typeof key !== "string") {
    return null;
  }
  if (typeof epoch !== "number" || !Number.isSafeInteger(epoch) || epoch < 1) {
    return null;
  }
  let dataKey: Uint8Array;
  try {
    dataKey = base64urlToBytes(key);
  } catch {
    return null;
  }
  if (dataKey.length !== 32) return null;
  return { pocketId, deviceId, epoch, dataKey };
}

export type KeyStore = {
  /**
   * The key, or null when there is none (or the item doesn't read as one: it
   * is left in place, never deleted here). The first call reads SecureStore;
   * later ones answer from memory. A failed read throws and is tried again.
   */
  read(): Promise<DataKeyEntry | null>;
  save(entry: DataKeyEntry): Promise<void>;
  /** Forgets the key, and a next one: only with the store it opens (sign-out, a typed wipe). */
  remove(): Promise<void>;
  /** Keeps the key a store is about to move to, beside the current one. */
  stage(entry: DataKeyEntry): Promise<void>;
  staged(): Promise<DataKeyEntry | null>;
  unstage(): Promise<void>;
};

const serialize = (entry: DataKeyEntry): string => {
  if (entry.dataKey.length !== 32) {
    throw new Error("key-store: a data key is 32 bytes");
  }
  return JSON.stringify({
    v: 1,
    pocketId: entry.pocketId,
    deviceId: entry.deviceId,
    epoch: entry.epoch,
    key: bytesToBase64url(entry.dataKey),
  });
};

export function createKeyStore(
  secure: SecureStoreLike,
  /** Another item (the emulator bench's own key), never the app's. */
  item: string = DATA_KEY_ITEM,
  nextItem: string = item === DATA_KEY_ITEM ? NEXT_KEY_ITEM : `${item}.next`,
): KeyStore {
  let cached: Promise<DataKeyEntry | null> | null = null;
  return {
    read() {
      cached ??= secure
        .getItemAsync(item, OPTIONS)
        .then((raw) => (raw === null ? null : parse(raw)))
        .catch((error: unknown) => {
          cached = null;
          throw error;
        });
      return cached;
    },
    async save(entry) {
      await secure.setItemAsync(item, serialize(entry), OPTIONS);
      cached = Promise.resolve({ ...entry, dataKey: entry.dataKey.slice() });
    },
    async remove() {
      await secure.deleteItemAsync(item, OPTIONS);
      cached = Promise.resolve(null);
      await secure.deleteItemAsync(nextItem, OPTIONS);
    },
    stage: (entry) => secure.setItemAsync(nextItem, serialize(entry), OPTIONS),
    async staged() {
      const raw = await secure.getItemAsync(nextItem, OPTIONS);
      return raw === null ? null : parse(raw);
    },
    unstage: () => secure.deleteItemAsync(nextItem, OPTIONS),
  };
}
