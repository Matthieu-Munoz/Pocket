// The in-app update's states, as one pure reducer (Phase 6 plan, Decisions:
// The in-app update; patterns.md § App update (Android)), its launch-check
// policy and what _Réglages_' version row shows in each state.
import type { AppRelease } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  INITIAL_UPDATE,
  isNewer,
  LAUNCH_CHECK_EVERY_MS,
  shouldCheckAtLaunch,
  shouldPrompt,
  type UpdateEvent,
  type UpdateModel,
  updateReducer,
  versionRowView,
} from "./model";

const NN = " ";

const release = (versionCode: number): AppRelease => ({
  versionCode,
  versionName: "0.1.0",
  commit: "abcdef0",
  sha256: "a".repeat(64),
  size: 1000,
  publishedAt: "2026-12-11T10:00:00.000Z",
});

const R = release(101);
const FILE = "file:///cache/update/pocket-101.apk";

function run(events: UpdateEvent[], from: UpdateModel = INITIAL_UPDATE) {
  return events.reduce(updateReducer, from);
}

describe("isNewer", () => {
  it("is a higher version code than the installed one", () => {
    expect(isNewer(R, 100)).toBe(true);
    expect(isNewer(R, 101)).toBe(false);
    expect(isNewer(R, 102)).toBe(false);
  });
});

describe("shouldPrompt", () => {
  it("asks for a build until Plus tard is said for it, then for the next one", () => {
    expect(shouldPrompt(R, null)).toBe(true);
    expect(shouldPrompt(R, 101)).toBe(false);
    expect(shouldPrompt(release(102), 101)).toBe(true);
  });
});

describe("shouldCheckAtLaunch", () => {
  const now = Date.parse("2026-12-11T12:00:00Z");
  const base = { now, lastCheckAt: null, initialUrl: null, online: true };

  it("checks a first launch, online", () => {
    expect(shouldCheckAtLaunch(base)).toBe(true);
  });

  it("checks at most once every 6 hours", () => {
    expect(LAUNCH_CHECK_EVERY_MS).toBe(6 * 60 * 60 * 1000);
    const at = (ms: number) =>
      shouldCheckAtLaunch({ ...base, lastCheckAt: now - ms });
    expect(at(LAUNCH_CHECK_EVERY_MS - 1)).toBe(false);
    expect(at(LAUNCH_CHECK_EVERY_MS)).toBe(true);
  });

  it("checks again when the clock went back before the last check", () => {
    expect(shouldCheckAtLaunch({ ...base, lastCheckAt: now + 60_000 })).toBe(
      true,
    );
  });

  it("never checks on the Add shortcut's cold start", () => {
    expect(
      shouldCheckAtLaunch({ ...base, initialUrl: "pocket://ajouter" }),
    ).toBe(false);
  });

  it("never checks offline", () => {
    expect(shouldCheckAtLaunch({ ...base, online: false })).toBe(false);
  });
});

describe("updateReducer", () => {
  it("starts idle with no dialog", () => {
    expect(INITIAL_UPDATE).toEqual({ status: { kind: "idle" }, dialog: null });
  });

  it("restores a known newer build as available, without the dialog", () => {
    const m = run([{ type: "restored", release: R, installed: 100 }]);
    expect(m).toEqual({
      status: { kind: "available", release: R },
      dialog: null,
    });
    expect(
      run([{ type: "restored", release: R, installed: 101 }]).status,
    ).toEqual({ kind: "upToDate" });
    expect(
      run([{ type: "restored", release: null, installed: 101 }]).status,
    ).toEqual({ kind: "idle" });
  });

  it("a lower installed version code is offered the build, with the dialog at launch", () => {
    const m = run([
      { type: "check", manual: false },
      { type: "checked", release: R, installed: 100, prompt: true },
    ]);
    expect(m).toEqual({ status: { kind: "available", release: R }, dialog: R });
  });

  it("an equal or higher one is up to date", () => {
    for (const installed of [101, 120]) {
      const m = run([
        { type: "check", manual: true },
        { type: "checked", release: R, installed, prompt: true },
      ]);
      expect(m).toEqual({ status: { kind: "upToDate" }, dialog: null });
    }
  });

  it("no published record is up to date", () => {
    const m = run([
      { type: "check", manual: true },
      { type: "checked", release: null, installed: 100, prompt: true },
    ]);
    expect(m.status).toEqual({ kind: "upToDate" });
  });

  it("a build said Plus tard for is available but quiet", () => {
    const m = run([
      { type: "check", manual: false },
      { type: "checked", release: R, installed: 100, prompt: false },
    ]);
    expect(m).toEqual({
      status: { kind: "available", release: R },
      dialog: null,
    });
  });

  it("Plus tard closes the dialog and keeps the build available", () => {
    const m = run([
      { type: "check", manual: false },
      { type: "checked", release: R, installed: 100, prompt: true },
      { type: "later" },
    ]);
    expect(m).toEqual({
      status: { kind: "available", release: R },
      dialog: null,
    });
  });

  it("a failed check goes back to where it was", () => {
    const available = run([{ type: "restored", release: R, installed: 100 }]);
    const m = run(
      [{ type: "check", manual: true }, { type: "checkFailed" }],
      available,
    );
    expect(m).toEqual(available);
    expect(
      run([{ type: "check", manual: false }, { type: "checkFailed" }]).status,
    ).toEqual({ kind: "idle" });
  });

  it("downloads with progress, verifies, then is ready to install", () => {
    const steps: UpdateEvent[] = [
      { type: "check", manual: false },
      { type: "checked", release: R, installed: 100, prompt: true },
      { type: "install" },
    ];
    let m = run(steps);
    expect(m).toEqual({
      status: { kind: "downloading", release: R, percent: 0 },
      dialog: null,
    });
    m = run([{ type: "progress", percent: 42 }], m);
    expect(m.status).toEqual({ kind: "downloading", release: R, percent: 42 });
    m = run([{ type: "downloaded" }], m);
    expect(m.status).toEqual({ kind: "verifying", release: R });
    m = run([{ type: "verified", file: FILE }], m);
    expect(m.status).toEqual({ kind: "ready", release: R, file: FILE });
  });

  it("a download goes on with the latest record, or stops when there is none newer", () => {
    const downloading = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
    ]);
    const R2 = release(102);
    expect(
      run([{ type: "latest", release: R2, installed: 100 }], downloading)
        .status,
    ).toEqual({ kind: "downloading", release: R2, percent: 0 });
    expect(
      run([{ type: "latest", release: null, installed: 100 }], downloading)
        .status,
    ).toEqual({ kind: "upToDate" });
    expect(
      run([{ type: "latest", release: R, installed: 101 }], downloading).status,
    ).toEqual({ kind: "upToDate" });
    expect(run([{ type: "latest", release: R2, installed: 100 }])).toBe(
      INITIAL_UPDATE,
    );
  });

  it("a hash mismatch fails with the check-failed state", () => {
    const m = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
      { type: "downloaded" },
      { type: "mismatch" },
    ]);
    expect(m.status).toEqual({ kind: "failed", release: R, reason: "check" });
  });

  it("a download cut halfway fails with the download-failed state", () => {
    const m = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
      { type: "progress", percent: 50 },
      { type: "downloadFailed" },
    ]);
    expect(m.status).toEqual({
      kind: "failed",
      release: R,
      reason: "download",
    });
  });

  it("Réessayer downloads again", () => {
    const m = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
      { type: "downloadFailed" },
      { type: "install" },
    ]);
    expect(m.status).toEqual({ kind: "downloading", release: R, percent: 0 });
  });

  it("the install permission missing, then back from the installer", () => {
    let m = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
      { type: "downloaded" },
      { type: "verified", file: FILE },
      { type: "permissionNeeded" },
    ]);
    expect(m.status).toEqual({ kind: "permission", release: R, file: FILE });
    m = run([{ type: "permissionGranted" }], m);
    expect(m.status).toEqual({ kind: "ready", release: R, file: FILE });
  });

  it("an installer that can't open: failed with the file kept, then ready or the permission again", () => {
    const ready = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
      { type: "downloaded" },
      { type: "verified", file: FILE },
    ]);
    const failed = run([{ type: "installerFailed" }], ready);
    expect(failed.status).toEqual({
      kind: "failed",
      release: R,
      reason: "installer",
      file: FILE,
    });
    // Réessayer hands the checked file over again: no new download.
    expect(run([{ type: "install" }], failed)).toBe(failed);
    expect(run([{ type: "permissionGranted" }], failed).status).toEqual({
      kind: "ready",
      release: R,
      file: FILE,
    });
    expect(run([{ type: "permissionNeeded" }], failed).status).toEqual({
      kind: "permission",
      release: R,
      file: FILE,
    });
    // Only a hand-over fails this way.
    const available = run([{ type: "restored", release: R, installed: 100 }]);
    expect(run([{ type: "installerFailed" }], available)).toBe(available);
    const permission = run([{ type: "permissionNeeded" }], ready);
    expect(run([{ type: "installerFailed" }], permission)).toBe(permission);
  });

  it("a download or check failure never turns ready without a new download", () => {
    const failed = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
      { type: "downloadFailed" },
    ]);
    expect(run([{ type: "permissionGranted" }], failed)).toBe(failed);
    expect(run([{ type: "permissionNeeded" }], failed)).toBe(failed);
  });

  it("ignores events that don't belong to the state", () => {
    const idle = INITIAL_UPDATE;
    expect(run([{ type: "install" }], idle)).toBe(idle);
    expect(run([{ type: "progress", percent: 3 }], idle)).toBe(idle);
    expect(run([{ type: "verified", file: FILE }], idle)).toBe(idle);
    const downloading = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
    ]);
    // No check while a download runs, and a second Installer starts nothing.
    expect(run([{ type: "check", manual: true }], downloading)).toBe(
      downloading,
    );
    expect(run([{ type: "install" }], downloading)).toBe(downloading);
  });

  it("never lets the progress go back", () => {
    const m = run([
      { type: "restored", release: R, installed: 100 },
      { type: "install" },
      { type: "progress", percent: 60 },
      { type: "progress", percent: 40 },
    ]);
    expect(m.status).toEqual({ kind: "downloading", release: R, percent: 60 });
  });
});

describe("versionRowView", () => {
  const view = (events: UpdateEvent[], online = true) =>
    versionRowView(run(events).status, online);
  const restored: UpdateEvent = {
    type: "restored",
    release: R,
    installed: 100,
  };

  it("up to date: À jour and Rechercher une mise à jour", () => {
    expect(view([{ type: "restored", release: R, installed: 101 }])).toEqual({
      status: "À jour",
      action: { kind: "check", label: "Rechercher une mise à jour" },
      busy: false,
      offline: false,
    });
  });

  it("never checked: no status yet", () => {
    expect(view([]).status).toBeNull();
    expect(view([]).action?.kind).toBe("check");
  });

  it("checking: the same action, busy", () => {
    const v = view([
      { type: "restored", release: R, installed: 101 },
      { type: "check", manual: true },
    ]);
    expect(v).toMatchObject({ status: "À jour", busy: true });
    expect(v.action?.kind).toBe("check");
  });

  it("available: Nouvelle version disponible and Installer", () => {
    expect(view([restored])).toMatchObject({
      status: "Nouvelle version disponible",
      action: { kind: "install", label: "Installer" },
    });
  });

  it("downloading: Téléchargement… [n] % and no action", () => {
    expect(
      view([restored, { type: "install" }, { type: "progress", percent: 42 }]),
    ).toMatchObject({ status: `Téléchargement… 42${NN}%`, action: null });
    expect(
      view([restored, { type: "install" }, { type: "downloaded" }]),
    ).toMatchObject({ status: `Téléchargement… 100${NN}%`, action: null });
  });

  it("failed: the reason and Réessayer", () => {
    expect(
      view([restored, { type: "install" }, { type: "downloadFailed" }]),
    ).toMatchObject({
      status: "Le téléchargement n’a pas abouti.",
      action: { kind: "retry", label: "Réessayer" },
    });
    expect(
      view([
        restored,
        { type: "install" },
        { type: "downloaded" },
        { type: "mismatch" },
      ]),
    ).toMatchObject({
      status:
        "Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé.",
      action: { kind: "retry", label: "Réessayer" },
    });
  });

  it("permission needed: the sentence and Ouvrir les réglages", () => {
    expect(
      view([
        restored,
        { type: "install" },
        { type: "downloaded" },
        { type: "verified", file: FILE },
        { type: "permissionNeeded" },
      ]),
    ).toMatchObject({
      status:
        "Autorise Pocket à installer des applis pour finir la mise à jour.",
      action: { kind: "openSettings", label: "Ouvrir les réglages" },
    });
  });

  it("installer failed: the sentence and Réessayer, offline too (the file is here)", () => {
    const failed: UpdateEvent[] = [
      restored,
      { type: "install" },
      { type: "downloaded" },
      { type: "verified", file: FILE },
      { type: "installerFailed" },
    ];
    expect(view(failed)).toEqual({
      status: "L’installation n’a pas pu s’ouvrir. Rien n’a été installé.",
      action: { kind: "retry", label: "Réessayer" },
      busy: false,
      offline: false,
    });
    expect(view(failed, false).offline).toBe(false);
  });

  it("offline: the network actions are disabled with Disponible en ligne", () => {
    expect(
      view([{ type: "restored", release: R, installed: 101 }], false),
    ).toMatchObject({ action: { kind: "check" }, offline: true });
    expect(view([restored], false)).toMatchObject({
      action: { kind: "install" },
      offline: true,
    });
  });

  it("offline: a file already checked still installs", () => {
    const ready: UpdateEvent[] = [
      restored,
      { type: "install" },
      { type: "downloaded" },
      { type: "verified", file: FILE },
    ];
    expect(view(ready, false)).toMatchObject({
      action: { kind: "install" },
      offline: false,
    });
    expect(view([...ready, { type: "permissionNeeded" }], false)).toMatchObject(
      {
        action: { kind: "openSettings" },
        offline: false,
      },
    );
  });
});

// Phase 7, R2 (docs/design/states.md § The in-app update): every sequence
// of up to five events from launch, the cut download and the wrong hash
// among them. What must hold in all of them:
// - `ready` (a file handed to the installer) only right after `verified`,
//   or back from the permission or the installer with the file kept;
// - a failed download or check never turns `ready` without a new download;
// - the progress of one download never goes back.
describe("updateReducer, every sequence (exhaustive, length ≤ 5)", () => {
  const R2 = release(102);
  const EVENTS: UpdateEvent[] = [
    { type: "restored", release: R, installed: 100 },
    { type: "check", manual: false },
    { type: "checked", release: R, installed: 100, prompt: true },
    { type: "checkFailed" },
    { type: "later" },
    { type: "install" },
    { type: "latest", release: R2, installed: 100 },
    { type: "latest", release: null, installed: 100 },
    { type: "progress", percent: 40 },
    { type: "progress", percent: 20 },
    { type: "downloaded" },
    { type: "downloadFailed" },
    { type: "verified", file: FILE },
    { type: "mismatch" },
    { type: "permissionNeeded" },
    { type: "permissionGranted" },
    { type: "installerFailed" },
  ];

  function check(path: UpdateEvent[]) {
    let model = INITIAL_UPDATE;
    for (const event of path) {
      const before = model.status;
      model = updateReducer(model, event);
      const after = model.status;
      if (after.kind === "ready" && before.kind !== "ready") {
        const fromVerify =
          before.kind === "verifying" && event.type === "verified";
        const fileKept =
          event.type === "permissionGranted" &&
          (before.kind === "permission" ||
            (before.kind === "failed" && before.reason === "installer"));
        if (!fromVerify && !fileKept)
          throw new Error(`ready from ${before.kind} by ${event.type}`);
      }
      if (
        before.kind === "failed" &&
        before.reason !== "installer" &&
        (after.kind === "ready" || after.kind === "permission")
      )
        throw new Error(`a failed ${before.reason} turned ${after.kind}`);
      if (
        before.kind === "downloading" &&
        after.kind === "downloading" &&
        after.release.versionCode === before.release.versionCode &&
        after.percent < before.percent
      )
        throw new Error("the progress went back");
    }
  }

  it("holds for all of them", () => {
    let count = 0;
    const walk = (path: UpdateEvent[]) => {
      check(path);
      count++;
      if (path.length === 5) return;
      for (const e of EVENTS) walk([...path, e]);
    };
    walk([]);
    expect(count).toBe(
      [0, 1, 2, 3, 4, 5].reduce((sum, n) => sum + EVENTS.length ** n, 0),
    );
  });

  it("a cut download then a wrong hash: failed each time, Réessayer downloads again, never installs the bad file", () => {
    const m = run(
      [{ type: "checked", release: R, installed: 100, prompt: true }],
      run([{ type: "check", manual: true }]),
    );
    const cut = run(
      [
        { type: "install" },
        { type: "progress", percent: 50 },
        { type: "downloadFailed" },
      ],
      m,
    );
    expect(cut.status).toMatchObject({ kind: "failed", reason: "download" });
    // A late `verified` from the cut download changes nothing.
    expect(run([{ type: "verified", file: FILE }], cut).status).toEqual(
      cut.status,
    );
    const wrong = run(
      [{ type: "install" }, { type: "downloaded" }, { type: "mismatch" }],
      cut,
    );
    expect(wrong.status).toMatchObject({ kind: "failed", reason: "check" });
    expect(run([{ type: "permissionGranted" }], wrong).status).toEqual(
      wrong.status,
    );
    const good = run(
      [
        { type: "install" },
        { type: "downloaded" },
        { type: "verified", file: FILE },
      ],
      wrong,
    );
    expect(good.status).toEqual({ kind: "ready", release: R, file: FILE });
  });
});
