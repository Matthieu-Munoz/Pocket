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
  /** The running app's package name: an update must carry the same. */
  packageName: string;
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
  /** Downloads `url` into the cache folder, `size` bytes at most; rejects when cut. */
  download: (
    url: string,
    versionCode: number,
    size: number,
    onProgress: (written: number, total: number) => void,
  ) => Promise<string>;
  /** The file's SHA-256, hex. */
  sha256: (file: string) => Promise<string>;
  /**
   * What the APK says it is, read by Android without installing it: its
   * package name, version code, and whether its signer is the running app's.
   * Null when it can't be read (or nothing can read it: then nothing installs).
   */
  inspectArchive: (file: string) => Promise<{
    packageName: string;
    versionCode: number;
    sameSigner: boolean;
  } | null>;
  deleteFile: (file: string) => void;
  /** Whether Android lets Pocket install apps (its _Installer des applis inconnues_ allowance). */
  canInstall: () => Promise<boolean>;
  /**
   * Hands the file to Android's installer; resolves when Pocket is back in
   * front without the new version (cancelled or refused: Android answers the
   * same). Rejects when the installer couldn't open; a rejection that says
   * _Canceled_ is a cancel.
   */
  openInstaller: (file: string) => Promise<void>;
  /**
   * The system's _Installer des applis inconnues_ page for Pocket. Its answer
   * can come late or never (Android may hand the page on), so nothing waits
   * for it: coming back to the front does the rest (`onForeground`).
   */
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
  /** _Ouvrir les réglages_: opens the page; back in front, the install goes on. */
  openSettings(): Promise<void>;
  /**
   * Pocket is back in front (`AppState` `active`, `watchForeground`): the
   * allowance is read again, so a detour that ends any way leaves _Installer_
   * working, and after _Ouvrir les réglages_ the install goes on.
   */
  onForeground(): Promise<void>;
};

/** The part of React Native's `AppState` the updater needs. */
export type AppStateLike = {
  addEventListener(
    type: "change",
    listener: (state: string) => void,
  ): { remove(): void };
};

/** Calls `onForeground` each time Pocket comes back to the front. Returns the unsubscribe. */
export function watchForeground(
  appState: AppStateLike,
  onForeground: () => void,
): () => void {
  const sub = appState.addEventListener("change", (state) => {
    if (state === "active") onForeground();
  });
  return () => sub.remove();
}

/** Android's installer closed without installing, reported as an error. */
function isCancel(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { message, code } = error as { message?: unknown; code?: unknown };
  return [message, code].some(
    (v) => typeof v === "string" && /cancel/i.test(v),
  );
}

/**
 * expo-intent-launcher refused the call: one it started is still open
 * (`E_ACTIVITY_ALREADY_STARTED`). Nothing new opened, and nothing failed.
 */
function isAlreadyStarted(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { message, code } = error as { message?: unknown; code?: unknown };
  return (
    code === "E_ACTIVITY_ALREADY_STARTED" ||
    (typeof message === "string" && /already started/i.test(message))
  );
}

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

  // A call to the installer not answered yet. Android's intent launcher keeps
  // one call at a time: another would be refused, so it fails out loud.
  let installerPending = false;
  // _Ouvrir les réglages_ was pressed: the next return to the front goes on.
  let detour = false;

  /** Whether Pocket may install apps; null when Android doesn't answer. */
  async function readAllowance(): Promise<boolean | null> {
    try {
      return await deps.canInstall();
    } catch {
      return null;
    }
  }

  async function openInstaller(file: string) {
    if (installerPending) {
      dispatch({ type: "installerFailed" });
      return;
    }
    dispatch({ type: "permissionGranted" });
    installerPending = true;
    try {
      // Back here without the new version: cancelled, the file stays ready.
      await deps.openInstaller(file);
    } catch (error) {
      if (!isCancel(error)) dispatch({ type: "installerFailed" });
    } finally {
      installerPending = false;
    }
  }

  async function handOver(file: string) {
    if (installerPending) {
      dispatch({ type: "installerFailed" });
      return;
    }
    // No answer: Android's installer asks for the allowance itself.
    if ((await readAllowance()) === false) {
      dispatch({ type: "permissionNeeded" });
      return;
    }
    await openInstaller(file);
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
      if (
        s.kind === "ready" ||
        s.kind === "permission" ||
        (s.kind === "failed" && s.reason === "installer")
      ) {
        // The checked file is here: straight to the installer.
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
          release.size,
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
      // The server gives both the file and its hash, so a matching hash says
      // nothing of where the file comes from. Android refuses another key
      // only for the same package name: a lookalike under another name would
      // install beside Pocket. So the file must be Pocket itself, at the
      // record's version, signed with this app's key.
      let archive: Awaited<ReturnType<UpdaterDeps["inspectArchive"]>> = null;
      try {
        archive = await deps.inspectArchive(file);
      } catch {
        // Unreadable: not Pocket's.
      }
      if (
        archive === null ||
        archive.packageName !== deps.packageName ||
        archive.versionCode !== release.versionCode ||
        !archive.sameSigner
      ) {
        deps.deleteFile(file);
        dispatch({ type: "mismatch" });
        return;
      }
      dispatch({ type: "verified", file });
      await handOver(file);
    },
    async openSettings() {
      const s = model.status;
      // Already on its way (a second tap while the page opens): the next
      // return to the front goes on, nothing else to do.
      if (s.kind !== "permission" || detour) return;
      detour = true;
      // Not chained onto the page's answer: it can come late or never, and
      // the installer opened behind it was refused (Phase 6's known issue).
      deps.openInstallSettings().catch((error: unknown) => {
        // Refused because a page is already open: that one is the detour.
        if (isAlreadyStarted(error)) return;
        // The page didn't open: Android's installer asks for the allowance itself.
        detour = false;
        void openInstaller(s.file);
      });
    },
    async onForeground() {
      const s = model.status;
      if (s.kind !== "permission") return;
      const goOn = detour;
      detour = false;
      const allowed = await readAllowance();
      // Moved on meanwhile (another tap): that one wins.
      if (current().status !== s || allowed !== true) return;
      if (goOn) await openInstaller(s.file);
      else dispatch({ type: "permissionGranted" });
    },
  };
}
