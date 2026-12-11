// The updater: runs the reducer's effects (model.ts) against the device's
// parts, injected so the whole flow is tested without a device (device.ts
// wires the real ones). Patterns.md § App update (Android):
// - the launch check, at most every 6 hours, online, never on the Add
//   shortcut's cold start; _Plus tard_ is remembered for that build;
// - _Installer_ sends the queue first (an update loses nothing, but sending
//   is better), downloads into the cache folder, compares the SHA-256 with
//   the record and only then hands the file to Android's installer; a
//   mismatch or a cut download deletes the file and installs nothing.
import {
  type AppRelease,
  appReleaseSchema,
  downloadPercent,
} from "@pocket/shared";
import {
  INITIAL_UPDATE,
  isNewer,
  shouldCheckAtLaunch,
  shouldPrompt,
  type UpdateEvent,
  type UpdateModel,
  updateReducer,
} from "./model";

export type UpdaterDeps = {
  /** The running build: `versionCode` and `versionName`. */
  installed: { versionCode: number; versionName: string };
  /** The APK's address (`/pocket.apk` on the server). */
  apkUrl: string;
  now: () => number;
  /** A small persistent key-value store (the last check, the last record, _Plus tard_). */
  store: {
    get(key: string): string | null;
    set(key: string, value: string): void;
  };
  /** `GET /api/app/release`: the record, null when none is published (404); throws when unreachable. */
  fetchRelease: () => Promise<AppRelease | null>;
  /** Sends the queue; a failure is ignored. */
  sendQueue: () => Promise<void>;
  /** Deletes every downloaded APK. */
  clearDownloads: () => void;
  /** Downloads `url` into the cache folder; rejects when cut. */
  download: (
    url: string,
    versionCode: number,
    onProgress: (written: number, total: number) => void,
  ) => Promise<string>;
  /** The file's SHA-256, hex. */
  sha256: (file: string) => Promise<string>;
  deleteFile: (file: string) => void;
  /** Whether Android lets Pocket install apps (its _Installer des applis inconnues_ allowance). */
  canInstall: () => Promise<boolean>;
  /** Hands the file to Android's installer; resolves when Pocket is back in front. */
  openInstaller: (file: string) => Promise<void>;
  /** The system's _Installer des applis inconnues_ page for Pocket; resolves on return. */
  openInstallSettings: () => Promise<void>;
};

export const UPDATE_KEYS = {
  lastCheckAt: "update.lastCheckAt",
  release: "update.release",
  laterBuild: "update.laterBuild",
} as const;

export type CheckOutcome = "available" | "upToDate" | "failed" | "busy";

export type Updater = {
  get(): UpdateModel;
  subscribe(listener: () => void): () => void;
  /** The last record seen, read back at start (no network). */
  restore(): void;
  launchCheck(i: { initialUrl: string | null; online: boolean }): Promise<void>;
  /** _Rechercher une mise à jour_. */
  check(): Promise<CheckOutcome>;
  /** _Plus tard_. */
  later(): void;
  /** _Installer_ and _Réessayer_. */
  install(): Promise<void>;
  /** _Ouvrir les réglages_, then the install goes on. */
  openSettings(): Promise<void>;
};

function readInt(raw: string | null): number | null {
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : null;
}

function readRelease(raw: string | null): AppRelease | null {
  if (raw === null) return null;
  try {
    const parsed = appReleaseSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function createUpdater(deps: UpdaterDeps): Updater {
  let model: UpdateModel = INITIAL_UPDATE;
  const listeners = new Set<() => void>();
  const installed = deps.installed.versionCode;
  // Read through a call: TypeScript would keep a narrowing across a dispatch.
  const current = (): UpdateModel => model;

  function dispatch(event: UpdateEvent) {
    const next = updateReducer(model, event);
    if (next === model) return;
    model = next;
    for (const l of listeners) l();
  }

  async function runCheck(manual: boolean): Promise<CheckOutcome> {
    dispatch({ type: "check", manual });
    if (current().status.kind !== "checking") return "busy";
    let release: AppRelease | null;
    try {
      release = await deps.fetchRelease();
    } catch {
      dispatch({ type: "checkFailed" });
      return "failed";
    }
    deps.store.set(UPDATE_KEYS.lastCheckAt, String(deps.now()));
    deps.store.set(UPDATE_KEYS.release, JSON.stringify(release));
    const laterBuild = readInt(deps.store.get(UPDATE_KEYS.laterBuild));
    const prompt =
      !manual && release !== null && shouldPrompt(release, laterBuild);
    dispatch({ type: "checked", release, installed, prompt });
    return current().status.kind === "available" ? "available" : "upToDate";
  }

  async function handOver(file: string) {
    let allowed = true;
    try {
      allowed = await deps.canInstall();
    } catch {
      // No answer: Android's installer asks for the allowance itself.
    }
    if (!allowed) {
      dispatch({ type: "permissionNeeded" });
      return;
    }
    dispatch({ type: "permissionGranted" });
    try {
      // Back here without the new version: cancelled, the file stays ready.
      await deps.openInstaller(file);
    } catch {
      // The installer couldn't open: the file stays ready for another try.
    }
  }

  return {
    get: () => model,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    restore() {
      const release = readRelease(deps.store.get(UPDATE_KEYS.release));
      if (release === null) return;
      // Installed since: the downloaded file has done its job.
      if (!isNewer(release, installed)) deps.clearDownloads();
      dispatch({ type: "restored", release, installed });
    },
    async launchCheck({ initialUrl, online }) {
      const lastCheckAt = readInt(deps.store.get(UPDATE_KEYS.lastCheckAt));
      if (
        !shouldCheckAtLaunch({
          now: deps.now(),
          lastCheckAt,
          initialUrl,
          online,
        })
      )
        return;
      await runCheck(false);
    },
    check: () => runCheck(true),
    later() {
      const release = model.dialog;
      if (release === null) return;
      deps.store.set(UPDATE_KEYS.laterBuild, String(release.versionCode));
      dispatch({ type: "later" });
    },
    async install() {
      const s = model.status;
      if (s.kind === "ready" || s.kind === "permission") {
        await handOver(s.file);
        return;
      }
      if (s.kind !== "available" && s.kind !== "failed") return;
      dispatch({ type: "install" });
      try {
        await deps.sendQueue();
      } catch {
        // Not sent: the queue survives the update anyway.
      }
      // The latest record: the file is checked against it, never an older one.
      let latest: AppRelease | null;
      try {
        latest = await deps.fetchRelease();
      } catch {
        dispatch({ type: "downloadFailed" });
        return;
      }
      deps.store.set(UPDATE_KEYS.release, JSON.stringify(latest));
      dispatch({ type: "latest", release: latest, installed });
      const now = current().status;
      if (now.kind !== "downloading") return;
      const release = now.release;
      deps.clearDownloads();
      let file: string;
      try {
        file = await deps.download(
          deps.apkUrl,
          release.versionCode,
          (written, total) =>
            dispatch({
              type: "progress",
              percent: downloadPercent(
                written,
                total > 0 ? total : release.size,
              ),
            }),
        );
      } catch {
        deps.clearDownloads();
        dispatch({ type: "downloadFailed" });
        return;
      }
      dispatch({ type: "progress", percent: 100 });
      dispatch({ type: "downloaded" });
      let hash = "";
      try {
        hash = await deps.sha256(file);
      } catch {
        // An unreadable file is a mismatch.
      }
      if (hash.toLowerCase() !== release.sha256.toLowerCase()) {
        deps.deleteFile(file);
        dispatch({ type: "mismatch" });
        return;
      }
      dispatch({ type: "verified", file });
      await handOver(file);
    },
    async openSettings() {
      const s = model.status;
      if (s.kind !== "permission") return;
      try {
        await deps.openInstallSettings();
      } catch {
        // The page didn't open: the installer asks itself.
      }
      await handOver(s.file);
    },
  };
}
