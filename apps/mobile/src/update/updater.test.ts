// The updater: the reducer's effects against fake device parts (the release
// route, the key-value store, the download, the hash, the installer).
// Phase 6 plan, Task U1 and Review Focus 5: an update that can't install the
// wrong file.
import type { AppRelease } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LAUNCH_CHECK_EVERY_MS } from "./model";
import {
  createUpdater,
  UPDATE_KEYS,
  type UpdaterDeps,
  watchForeground,
} from "./updater";

const SHA = "b".repeat(64);
const release = (versionCode: number, sha256 = SHA): AppRelease => ({
  versionCode,
  versionName: "0.1.0",
  commit: "abcdef0",
  sha256,
  size: 4,
  publishedAt: "2026-12-11T10:00:00.000Z",
});
const NOW = Date.parse("2026-12-11T12:00:00Z");

type Fake = UpdaterDeps & {
  kv: Map<string, string>;
  log: string[];
  published: AppRelease | null | Error;
  hash: string;
  /** The most bytes the download may take. */
  sizeAsked: number | null;
  downloadFails: boolean;
  /** Whether Android lets Pocket install apps (canRequestPackageInstalls). */
  allowed: boolean;
  clock: number;
  /** What the APK says it is (PocketPackage): null when it can't be read. */
  archive:
    | { packageName: string; versionCode: number; sameSigner: boolean }
    | null
    | Error;
};

function fake(installed = 100): Fake {
  const f: Fake = {
    kv: new Map(),
    log: [],
    published: release(101),
    hash: SHA,
    sizeAsked: null,
    downloadFails: false,
    allowed: true,
    clock: NOW,
    archive: { packageName: "fr.pocket", versionCode: 101, sameSigner: true },
    installed: { versionCode: installed, versionName: "0.1.0" },
    packageName: "fr.pocket",
    apkUrl: "http://server/pocket.apk",
    now: () => f.clock,
    store: {
      get: (k) => f.kv.get(k) ?? null,
      set: (k, v) => {
        f.kv.set(k, v);
      },
    },
    fetchRelease: async () => {
      f.log.push("fetch");
      if (f.published instanceof Error) throw f.published;
      return f.published;
    },
    sendQueue: async () => {
      f.log.push("sendQueue");
      throw new Error("offline queue");
    },
    clearDownloads: () => {
      f.log.push("clear");
    },
    download: async (url, versionCode, size, onProgress) => {
      f.log.push(`download ${url} ${versionCode}`);
      f.sizeAsked = size;
      onProgress(2, 4);
      if (f.downloadFails) throw new Error("cut");
      onProgress(4, 4);
      return `file:///cache/pocket-${versionCode}.apk`;
    },
    sha256: async (file) => {
      f.log.push(`sha ${file}`);
      return f.hash;
    },
    inspectArchive: async (file) => {
      f.log.push(`inspect ${file}`);
      if (f.archive instanceof Error) throw f.archive;
      return f.archive;
    },
    deleteFile: (file) => {
      f.log.push(`delete ${file}`);
    },
    canInstall: async () => {
      f.log.push(`allowed ${f.allowed}`);
      return f.allowed;
    },
    openInstaller: async (file) => {
      f.log.push(`install ${file}`);
    },
    openInstallSettings: async () => {
      f.log.push("settings");
    },
  };
  return f;
}

let f: Fake;
beforeEach(() => {
  f = fake();
});

describe("the launch check", () => {
  it("offers a newer build with the dialog and remembers when it checked", async () => {
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    expect(u.get()).toEqual({
      status: { kind: "available", release: release(101) },
      dialog: release(101),
    });
    expect(f.kv.get(UPDATE_KEYS.lastCheckAt)).toBe(String(NOW));
    expect(JSON.parse(f.kv.get(UPDATE_KEYS.release) ?? "null")).toEqual(
      release(101),
    );
  });

  it("stays quiet for the same build or a lower one", async () => {
    for (const installed of [101, 102]) {
      const g = fake(installed);
      const u = createUpdater(g);
      await u.launchCheck({ initialUrl: null, online: true });
      expect(u.get()).toEqual({ status: { kind: "upToDate" }, dialog: null });
    }
  });

  it("Plus tard stores the build; the next launch stays quiet for it", async () => {
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    u.later();
    expect(u.get().dialog).toBeNull();
    expect(f.kv.get(UPDATE_KEYS.laterBuild)).toBe("101");

    f.clock += LAUNCH_CHECK_EVERY_MS;
    const next = createUpdater(f);
    next.restore();
    await next.launchCheck({ initialUrl: null, online: true });
    expect(next.get()).toEqual({
      status: { kind: "available", release: release(101) },
      dialog: null,
    });

    // The next build asks again.
    f.published = release(102);
    f.clock += LAUNCH_CHECK_EVERY_MS;
    const later = createUpdater(f);
    await later.launchCheck({ initialUrl: null, online: true });
    expect(later.get().dialog).toEqual(release(102));
  });

  it("checks at most once every 6 hours", async () => {
    await createUpdater(f).launchCheck({ initialUrl: null, online: true });
    f.clock += LAUNCH_CHECK_EVERY_MS - 1;
    await createUpdater(f).launchCheck({ initialUrl: null, online: true });
    expect(f.log.filter((l) => l === "fetch")).toHaveLength(1);
  });

  it("never checks on the Add shortcut's cold start, nor offline", async () => {
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: "pocket://ajouter", online: true });
    await u.launchCheck({ initialUrl: null, online: false });
    expect(f.log).toEqual([]);
    expect(u.get().status).toEqual({ kind: "idle" });
  });

  it("an unreachable server or a missing record installs nothing and says nothing", async () => {
    f.published = new Error("network");
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    expect(u.get()).toEqual({ status: { kind: "idle" }, dialog: null });

    f.published = null;
    f.clock += LAUNCH_CHECK_EVERY_MS;
    const v = createUpdater(f);
    await v.launchCheck({ initialUrl: null, online: true });
    expect(v.get()).toEqual({ status: { kind: "upToDate" }, dialog: null });
    expect(f.log.some((l) => l.startsWith("download"))).toBe(false);
  });
});

describe("restore", () => {
  it("shows the last record seen without the network", () => {
    f.kv.set(UPDATE_KEYS.release, JSON.stringify(release(101)));
    const u = createUpdater(f);
    u.restore();
    expect(u.get().status).toEqual({
      kind: "available",
      release: release(101),
    });
    expect(f.log).toEqual([]);
  });

  it("once installed, the record is up to date and the old file goes", () => {
    const g = fake(101);
    g.kv.set(UPDATE_KEYS.release, JSON.stringify(release(101)));
    const v = createUpdater(g);
    v.restore();
    expect(v.get().status).toEqual({ kind: "upToDate" });
    expect(g.log).toEqual(["clear"]);
  });

  it("ignores a stored record it can't read", () => {
    f.kv.set(UPDATE_KEYS.release, "{oops");
    const u = createUpdater(f);
    u.restore();
    expect(u.get().status).toEqual({ kind: "idle" });
  });
});

describe("the manual check", () => {
  it("answers upToDate for the snackbar _Pocket est à jour._", async () => {
    f.published = release(100);
    const u = createUpdater(f);
    expect(await u.check()).toBe("upToDate");
    expect(u.get()).toEqual({ status: { kind: "upToDate" }, dialog: null });
  });

  it("answers available without opening the dialog (the row says it)", async () => {
    const u = createUpdater(f);
    expect(await u.check()).toBe("available");
    expect(u.get().dialog).toBeNull();
  });

  it("ignores the 6 hours", async () => {
    await createUpdater(f).launchCheck({ initialUrl: null, online: true });
    await createUpdater(f).check();
    expect(f.log.filter((l) => l === "fetch")).toHaveLength(2);
  });

  it("answers failed when the server can't be reached, and goes back", async () => {
    f.published = new Error("network");
    const u = createUpdater(f);
    expect(await u.check()).toBe("failed");
    expect(u.get().status).toEqual({ kind: "idle" });
  });
});

describe("install", () => {
  async function available(): Promise<ReturnType<typeof createUpdater>> {
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    f.log.length = 0;
    return u;
  }

  it("sends the queue, downloads with progress, checks the hash, then hands the file to the installer", async () => {
    const u = await available();
    const seen: string[] = [];
    u.subscribe(() => {
      const s = u.get().status;
      seen.push(s.kind === "downloading" ? `downloading ${s.percent}` : s.kind);
    });
    await u.install();
    const file = "file:///cache/pocket-101.apk";
    expect(f.log).toEqual([
      "sendQueue",
      "fetch",
      "clear",
      "download http://server/pocket.apk 101",
      `sha ${file}`,
      `inspect ${file}`,
      "allowed true",
      `install ${file}`,
    ]);
    expect(f.sizeAsked).toBe(release(101).size);
    expect(seen).toEqual([
      "downloading 0",
      "downloading 50",
      "downloading 100",
      "verifying",
      "ready",
    ]);
    // Back from the installer without the new version (cancelled): ready again.
    expect(u.get().status).toEqual({
      kind: "ready",
      release: release(101),
      file,
    });
  });

  it("reads the record again first: the build published since is the one downloaded and checked", async () => {
    // The APK is uploaded before its record: a record seen earlier can be
    // behind the file. Installer and Réessayer always compare with the latest.
    const u = await available();
    f.published = release(102, "d".repeat(64));
    f.hash = "d".repeat(64);
    f.archive = {
      packageName: "fr.pocket",
      versionCode: 102,
      sameSigner: true,
    };
    await u.install();
    expect(f.log).toContain("download http://server/pocket.apk 102");
    expect(f.log).toContain("install file:///cache/pocket-102.apk");
    expect(u.get().status).toMatchObject({
      kind: "ready",
      release: release(102, "d".repeat(64)),
    });
    expect(JSON.parse(f.kv.get(UPDATE_KEYS.release) ?? "null")).toEqual(
      release(102, "d".repeat(64)),
    );
  });

  it("a record withdrawn or no longer newer since: up to date, nothing downloaded", async () => {
    for (const published of [null, release(100)]) {
      f = fake();
      const u = await available();
      f.published = published;
      await u.install();
      expect(u.get().status).toEqual({ kind: "upToDate" });
      expect(f.log.some((l) => l.startsWith("download"))).toBe(false);
    }
  });

  it("a record that can't be read: the download failed, nothing downloaded", async () => {
    const u = await available();
    f.published = new Error("network");
    await u.install();
    expect(u.get().status).toEqual({
      kind: "failed",
      release: release(101),
      reason: "download",
    });
    expect(f.log.some((l) => l.startsWith("download"))).toBe(false);
  });

  it("a hash mismatch deletes the file and installs nothing", async () => {
    f.hash = "c".repeat(64);
    const u = await available();
    await u.install();
    expect(u.get().status).toEqual({
      kind: "failed",
      release: release(101),
      reason: "check",
    });
    expect(f.log).toContain("delete file:///cache/pocket-101.apk");
    expect(f.log.some((l) => l.startsWith("install"))).toBe(false);
  });

  it("a file that isn't Pocket signed with this app's key, at the record's version, installs nothing", async () => {
    // The server gives both the file and its hash: a matching hash says
    // nothing of where the file comes from. Android only refuses another
    // key for the same package name; a lookalike under another would
    // install beside Pocket (security review, 16 December).
    const good = {
      packageName: "fr.pocket",
      versionCode: 101,
      sameSigner: true,
    };
    for (const archive of [
      { ...good, packageName: "fr.pocket.other" },
      { ...good, sameSigner: false },
      { ...good, versionCode: 100 },
      null,
      new Error("unreadable"),
    ]) {
      f = fake();
      f.archive = archive;
      const u = await available();
      await u.install();
      expect(u.get().status).toEqual({
        kind: "failed",
        release: release(101),
        reason: "check",
      });
      expect(f.log).toContain("delete file:///cache/pocket-101.apk");
      expect(f.log.some((l) => l.startsWith("install"))).toBe(false);
    }
  });

  it("compares the hash whatever its case", async () => {
    f.hash = SHA.toUpperCase();
    const u = await available();
    await u.install();
    expect(f.log.some((l) => l.startsWith("install"))).toBe(true);
  });

  it("a download cut halfway clears the folder and installs nothing", async () => {
    f.downloadFails = true;
    const u = await available();
    await u.install();
    expect(u.get().status).toEqual({
      kind: "failed",
      release: release(101),
      reason: "download",
    });
    expect(f.log.filter((l) => l === "clear")).toHaveLength(2);
    expect(f.log.some((l) => l.startsWith("install"))).toBe(false);
  });

  it("Réessayer after a failure downloads again", async () => {
    f.downloadFails = true;
    const u = await available();
    await u.install();
    f.downloadFails = false;
    await u.install();
    expect(f.log.filter((l) => l.startsWith("install"))).toHaveLength(1);
  });

  it("Installer on a checked file hands it over again without downloading", async () => {
    const u = await available();
    await u.install();
    f.log.length = 0;
    await u.install();
    expect(f.log).toEqual([
      "allowed true",
      "install file:///cache/pocket-101.apk",
    ]);
  });

  it("not allowed to install apps: the permission state, not the installer", async () => {
    f.allowed = false;
    const u = await available();
    await u.install();
    const file = "file:///cache/pocket-101.apk";
    expect(u.get().status).toEqual({
      kind: "permission",
      release: release(101),
      file,
    });
    expect(f.log.some((l) => l.startsWith("install"))).toBe(false);
  });

  it("Ouvrir les réglages, allowed there: back in front, the install goes on", async () => {
    f.allowed = false;
    const u = await available();
    await u.install();
    f.allowed = true;
    f.log.length = 0;
    await u.openSettings();
    // The page's own answer isn't waited for: coming back to the front is.
    expect(f.log).toEqual(["settings"]);
    expect(u.get().status.kind).toBe("permission");
    await u.onForeground();
    const file = "file:///cache/pocket-101.apk";
    expect(f.log).toEqual(["settings", "allowed true", `install ${file}`]);
    expect(u.get().status.kind).toBe("ready");
  });

  it("back in front still not allowed: the permission state stays", async () => {
    f.allowed = false;
    const u = await available();
    await u.install();
    f.log.length = 0;
    await u.openSettings();
    await u.onForeground();
    expect(f.log).toEqual(["settings", "allowed false"]);
    expect(u.get().status.kind).toBe("permission");
  });

  it("a settings page that can't open lets Android's installer ask itself", async () => {
    f.allowed = false;
    f.openInstallSettings = async () => {
      throw new Error("no page");
    };
    const u = await available();
    await u.install();
    f.log.length = 0;
    await u.openSettings();
    await vi.waitFor(() =>
      expect(f.log).toContain("install file:///cache/pocket-101.apk"),
    );
  });

  it("a probe that fails lets Android's installer ask itself", async () => {
    f.canInstall = async () => {
      throw new Error("no probe");
    };
    const u = await available();
    await u.install();
    expect(f.log.some((l) => l.startsWith("install"))).toBe(true);
  });

  it("a second Installer while downloading starts nothing", async () => {
    const u = await available();
    const first = u.install();
    const second = u.install();
    await Promise.all([first, second]);
    expect(f.log.filter((l) => l.startsWith("download"))).toHaveLength(1);
  });
});

// Phase 6's known issue (audit round, Task IF1): after the _Installer des
// applis inconnues_ detour, a cancelled installer left _Installer_ doing
// nothing until Pocket restarted.
describe("the installer after the permission detour", () => {
  const FILE = "file:///cache/pocket-101.apk";

  async function inPermission() {
    f.allowed = false;
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    await u.install();
    expect(u.get().status.kind).toBe("permission");
    f.log.length = 0;
    return u;
  }

  const installs = () => f.log.filter((l) => l === `install ${FILE}`).length;

  it("the page answers, the installer is cancelled (Canceled): Installer opens it again", async () => {
    const u = await inPermission();
    f.allowed = true;
    f.openInstaller = async (file) => {
      f.log.push(`install ${file}`);
      throw new Error("Canceled");
    };
    await u.openSettings();
    await u.onForeground();
    expect(installs()).toBe(1);
    expect(u.get().status).toEqual({
      kind: "ready",
      release: release(101),
      file: FILE,
    });
    await u.install();
    expect(installs()).toBe(2);
    expect(u.get().status.kind).toBe("ready");
  });

  it("the page never answers: back in front reads the allowance again and Installer works", async () => {
    const u = await inPermission();
    f.allowed = true;
    f.openInstallSettings = () => {
      f.log.push("settings");
      return new Promise<void>(() => {});
    };
    await u.openSettings();
    expect(f.log).toEqual(["settings"]);
    await u.onForeground();
    expect(f.log).toEqual(["settings", "allowed true", `install ${FILE}`]);
    expect(u.get().status.kind).toBe("ready");
    await u.install();
    expect(installs()).toBe(2);
  });

  // expo-intent-launcher keeps one call at a time: a second one, while the
  // first page is still opening, is refused with E_ACTIVITY_ALREADY_STARTED.
  const alreadyStarted = () =>
    Object.assign(
      new Error(
        "IntentLauncher activity is already started. You need to wait for its result before starting another activity.",
      ),
      { code: "E_ACTIVITY_ALREADY_STARTED" },
    );

  it("Ouvrir les réglages twice while the page opens: still the permission state, and back in front the install goes on", async () => {
    const u = await inPermission();
    let calls = 0;
    f.openInstallSettings = () => {
      calls += 1;
      f.log.push("settings");
      return calls === 1
        ? new Promise<void>(() => {})
        : Promise.reject(alreadyStarted());
    };
    await u.openSettings();
    await u.openSettings();
    // Let a refused second call settle before looking.
    await new Promise((r) => setTimeout(r, 0));
    expect(installs()).toBe(0);
    expect(u.get().status.kind).toBe("permission");
    f.allowed = true;
    await u.onForeground();
    expect(installs()).toBe(1);
    expect(u.get().status).toEqual({
      kind: "ready",
      release: release(101),
      file: FILE,
    });
  });

  it("a page refused as already started counts as open: no installer behind it, back in front goes on", async () => {
    const u = await inPermission();
    f.openInstallSettings = () => {
      f.log.push("settings");
      return Promise.reject(alreadyStarted());
    };
    await u.openSettings();
    await new Promise((r) => setTimeout(r, 0));
    expect(f.log).toEqual(["settings"]);
    expect(u.get().status.kind).toBe("permission");
    f.allowed = true;
    await u.onForeground();
    expect(f.log).toEqual(["settings", "allowed true", `install ${FILE}`]);
    expect(u.get().status.kind).toBe("ready");
  });

  it("allowed from elsewhere: back in front, ready without opening the installer", async () => {
    const u = await inPermission();
    f.allowed = true;
    await u.onForeground();
    expect(f.log).toEqual(["allowed true"]);
    expect(u.get().status.kind).toBe("ready");
    await u.install();
    expect(installs()).toBe(1);
  });

  it("back in front in any other state reads nothing", async () => {
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    f.log.length = 0;
    await u.onForeground();
    expect(f.log).toEqual([]);
  });

  it("an installer that can't open: failed with its sentence, and Réessayer hands the file over again", async () => {
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    f.openInstaller = async () => {
      throw new Error("No Activity found to handle Intent");
    };
    await u.install();
    expect(u.get().status).toEqual({
      kind: "failed",
      release: release(101),
      reason: "installer",
      file: FILE,
    });
    f.openInstaller = async (file) => {
      f.log.push(`install ${file}`);
    };
    f.log.length = 0;
    await u.install();
    expect(f.log).toEqual(["allowed true", `install ${FILE}`]);
    expect(u.get().status.kind).toBe("ready");
  });

  it("a call while the installer's call is still pending: failed, not swallowed", async () => {
    const u = createUpdater(f);
    await u.launchCheck({ initialUrl: null, online: true });
    f.openInstaller = (file) => {
      f.log.push(`install ${file}`);
      return new Promise<void>(() => {});
    };
    void u.install();
    await vi.waitFor(() => expect(installs()).toBe(1));
    expect(u.get().status.kind).toBe("ready");
    await u.install();
    expect(installs()).toBe(1);
    expect(u.get().status).toEqual({
      kind: "failed",
      release: release(101),
      reason: "installer",
      file: FILE,
    });
  });
});

describe("watchForeground", () => {
  it("reads again on every return to the front, until removed", () => {
    let listener: ((state: string) => void) | null = null;
    const appState = {
      addEventListener: (_: "change", l: (state: string) => void) => {
        listener = l;
        return { remove: () => (listener = null) };
      },
    };
    const calls: string[] = [];
    const stop = watchForeground(appState, () => calls.push("front"));
    const emit = (state: string) => listener?.(state);
    emit("background");
    emit("active");
    emit("inactive");
    emit("active");
    expect(calls).toEqual(["front", "front"]);
    stop();
    expect(listener).toBeNull();
  });
});
