// The backup's work on this phone, wired to the real modules: the local
// store's controller, SecureStore, the keys' relay client and words, the
// system's folder picker (Storage Access Framework, on Téléchargements, as
// the export) and document picker. The logic is in backup-save.ts and
// restore.ts, tested there.
import {
  type LocalRecord,
  type LocalStore,
  newRecoveryWords,
  RECORD_KINDS,
  type SealedRow,
} from "@pocket/shared";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { pickExportFolder } from "@/data/export-device";
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import {
  currentKey,
  keysApi,
  keyWork,
  phoneLabel,
  phraseVault,
  provider,
} from "@/keys/services";
import { createDeviceKeyVault, ensurePhoneDevice } from "@/keys/this-device";
import { createBackupHistory } from "./backup-history";
import { type OpenStore, saveBackupFile } from "./backup-save";
import { restoreBackup } from "./restore";

export const backupHistory = createBackupHistory(SecureStore);

/**
 * The rows in the store's quarantine, sealed. The store keeps them private
 * so far: until it lists them (`LocalStore.quarantined()`, asked of
 * store-core), null, and a store holding some gets no backup (backup-save.ts)
 * rather than one that leaves them out.
 */
function quarantinedOf(store: LocalStore): readonly SealedRow[] | null {
  const list = (
    store as unknown as { quarantined?: () => readonly SealedRow[] }
  ).quarantined;
  return typeof list === "function" ? list.call(store) : null;
}

/** The open store's epoch, every record (tombstones included) and its quarantine. */
function openStore(): OpenStore | null {
  const phase = localController().getPhase();
  if (phase.phase !== "ready") return null;
  const store = phase.store;
  return {
    epoch: store.meta.epoch,
    records: RECORD_KINDS.flatMap((kind) =>
      store.state.records(kind),
    ) as LocalRecord[],
    quarantined: quarantinedOf(store),
    quarantineCount: store.quarantineCount,
  };
}

/** A file in the picked folder; a half-written one isn't left behind. */
async function write(
  folderUri: string,
  name: string,
  bytes: Uint8Array,
): Promise<string> {
  // `application/octet-stream`: the provider keeps the name as given.
  const file = new Directory(folderUri).createFile(
    name,
    "application/octet-stream",
  );
  try {
    await file.write(bytes);
  } catch (error) {
    try {
      file.delete();
    } catch {}
    throw error;
  }
  return file.uri;
}

/**
 * _Sauvegarder maintenant_: `saved`, `cancelled` (the picker), or throws
 * `NeedWordsError` (the 12 words first) or the failure.
 */
export function saveBackup(): Promise<"saved" | "cancelled"> {
  return saveBackupFile({
    provider,
    key: currentKey,
    open: openStore,
    words: (pocketId) => phraseVault.read(pocketId),
    relayEnvelope: async () => (await keysApi.keysEnvelopeGet()).envelope,
    syncMode: () => localController().syncMode(),
    keepNewWords: async (key) => {
      const { words } = await newRecoveryWords(
        provider,
        key.dataKey,
        key.epoch,
      );
      await phraseVault.keep(key.pocketId, words);
    },
    pickFolder: pickExportFolder,
    write,
    today: deviceToday,
    history: backupHistory,
  });
}

/** The `.pocket` file picked in Android's document picker: its name and bytes; null when cancelled. */
export async function pickBackupFile(): Promise<{
  name: string;
  bytes: Uint8Array;
} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "*/*",
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const copy = new File(asset.uri);
  try {
    return { name: asset.name, bytes: await copy.bytes() };
  } finally {
    // The cache's copy goes: the file stays where the person keeps it.
    try {
      copy.delete();
    } catch {}
  }
}

const deviceKeys = createDeviceKeyVault(SecureStore);

/** _Restaurer_: the file with the 12 words (restore.ts). */
export function restoreFromFile(
  bytes: Uint8Array,
  words: readonly string[],
  onProgress: (fraction: number) => void,
): Promise<void> {
  return restoreBackup(
    {
      provider,
      open: () => localController().open(),
      key: currentKey,
      device: async () => {
        const { me, deviceId } = await ensurePhoneDevice({
          api: keysApi,
          provider,
          label: phoneLabel(),
          deviceKeys,
        });
        return {
          pocketId: me.pocket.id,
          deviceId,
          syncMode: me.pocket.syncMode,
        };
      },
      startWithKey: (entry) => localController().startWithKey(entry),
      // Only with the account's sync off (restore.ts).
      makeHome: async () => {
        await keysApi.pocketHome();
      },
      // Only with the account's sync off (restore.ts).
      keepOnPhone: () => localController().setSyncMode("local"),
      work: (fn) => keyWork.run(fn),
    },
    bytes,
    words,
    onProgress,
  );
}
