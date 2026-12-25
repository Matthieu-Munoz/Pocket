// The updater wired to the device (Phase 6, Task U2): the running build
// (expo-application), the release route, a small key-value store
// (expo-sqlite's), the cache folder and the file's SHA-256 (expo-file-system)
// and Android's installer (expo-intent-launcher: `ACTION_VIEW` on the file's
// content URI, with `REQUEST_INSTALL_PACKAGES` from app.config.ts), once the
// local PocketPackage module has read the file as Pocket itself, at the
// record's version, signed with this app's key. Whether
// Pocket may install apps is asked first (expo-device), so Pocket's own
// sentence and _Ouvrir les réglages_ show instead of Android's dialog.
import { ApiError, type AppRelease } from "@pocket/shared";
import * as Application from "expo-application";
import { isSideLoadingEnabledAsync } from "expo-device";
import { Directory, File, Paths } from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import Storage from "expo-sqlite/kv-store";
import { API_URL, api } from "@/data/api";
import { syncLocalNow } from "@/data/local-store";
import { inspectArchive } from "../../modules/pocket-package";
import { createUpdater, type Updater } from "./updater";

/** The release record's answer, or the outbox's send, never waits longer than this. */
const WAIT_MS = 15_000;
const APK_MIME = "application/vnd.android.package-archive";
/** `Intent.FLAG_GRANT_READ_URI_PERMISSION`: the installer reads Pocket's file. */
const GRANT_READ_URI = 0x1;

/** The running build: `versionCode` (1 in dev) and `versionName`. */
export const INSTALLED = {
  versionCode: Number(Application.nativeBuildVersion) || 1,
  versionName: Application.nativeApplicationVersion ?? "0.1.0",
};

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Downloaded APKs live here, in the cache folder; nothing else does. */
function folder(): Directory {
  return new Directory(Paths.cache, "update");
}

async function fetchRelease(): Promise<AppRelease | null> {
  try {
    return await within(api.appRelease(), WAIT_MS);
  } catch (error) {
    // Nothing published yet (or a record the server can't read).
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Hands the file to Android's installer. It resolves when Pocket is back in
 * front, which means the new version didn't replace this one (installing it
 * ends this process): every way back (cancelled, refused) answers the same
 * `Canceled`, so nothing is read from it.
 */
async function openInstaller(file: string): Promise<void> {
  await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
    data: new File(file).contentUri,
    type: APK_MIME,
    flags: GRANT_READ_URI,
  });
}

let instance: Updater | null = null;

/** The one updater, created on first use. */
export function updater(): Updater {
  if (instance) return instance;
  instance = createUpdater({
    installed: INSTALLED,
    // Unknown (never on a device): no file is Pocket's, nothing installs.
    packageName: Application.applicationId ?? "",
    apkUrl: `${API_URL}/pocket.apk`,
    now: () => Date.now(),
    store: {
      get: (key) => Storage.getItemSync(key),
      set: (key, value) => Storage.setItemSync(key, value),
    },
    fetchRelease,
    // The local store's outbox goes to the relay before the install.
    sendQueue: () => within(syncLocalNow(), WAIT_MS),
    clearDownloads: () => {
      const dir = folder();
      if (dir.exists) dir.delete();
    },
    async download(url, versionCode, size, onProgress) {
      const dir = folder();
      dir.create({ intermediates: true, idempotent: true });
      // Never more than the record says: past it, it isn't that file.
      const tooLong = new AbortController();
      const file = await File.downloadFileAsync(
        url,
        new File(dir, `pocket-${versionCode}.apk`),
        {
          idempotent: true,
          signal: tooLong.signal,
          onProgress: ({ bytesWritten, totalBytes }) => {
            if (bytesWritten > size || totalBytes > size) tooLong.abort();
            else onProgress(bytesWritten, totalBytes);
          },
        },
      );
      if (file.size !== size) throw new Error("update: not the record's file");
      return file.uri;
    },
    sha256: (file) => new File(file).digest("SHA-256"),
    inspectArchive,
    deleteFile: (file) => {
      const f = new File(file);
      if (f.exists) f.delete();
    },
    // `PackageManager.canRequestPackageInstalls()` (expo-device).
    canInstall: isSideLoadingEnabledAsync,
    openInstaller,
    async openInstallSettings() {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
        { data: `package:${Application.applicationId}` },
      );
    },
  });
  instance.restore();
  return instance;
}
