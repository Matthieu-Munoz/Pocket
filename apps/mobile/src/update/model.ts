// The in-app update's states (Phase 6 plan, Decisions: The in-app update;
// patterns.md § App update (Android)): one pure reducer, so Phase 7's
// resilience pass can write its table from it, the launch-check policy and
// what _Réglages_' version row shows. No device, no clock: the updater
// (updater.ts) runs the effects and feeds the events back.
//
//   idle ─restored─▶ available | upToDate
//   idle | upToDate | available | failed ─check─▶ checking ─checked─▶ available | upToDate
//                                                 checking ─checkFailed─▶ (where it was)
//   available | failed ─install─▶ downloading ─downloaded─▶ verifying ─verified─▶ ready
//                                 downloading ─latest─▶ downloading (the latest record) | upToDate
//                                 downloading ─downloadFailed─▶ failed (download)
//                                 verifying ─mismatch─▶ failed (check)
//   ready ─permissionNeeded─▶ permission ─permissionGranted─▶ ready
//   ready ─installerFailed─▶ failed (installer, the file kept)
//   failed (installer) ─permissionGranted─▶ ready | ─permissionNeeded─▶ permission
import {
  type AppRelease,
  downloadProgressLabel,
  UPDATE_COPY,
} from "@pocket/shared";
import { isAddLink } from "../ui/add/deep-link";

/** A launch checks at most this often (patterns § App update: every 6 hours). */
export const LAUNCH_CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/** The states a check can go back to when it fails. */
type Settled =
  | { kind: "idle" }
  | { kind: "upToDate" }
  | { kind: "available"; release: AppRelease }
  | { kind: "failed"; release: AppRelease; reason: "download" | "check" }
  /** Android's installer couldn't open; the checked file stays for _Réessayer_. */
  | { kind: "failed"; release: AppRelease; reason: "installer"; file: string };

export type UpdateStatus =
  | Settled
  | { kind: "checking"; manual: boolean; before: Settled }
  | { kind: "downloading"; release: AppRelease; percent: number }
  | { kind: "verifying"; release: AppRelease }
  /** Android needs Pocket allowed to install apps; `file` is checked. */
  | { kind: "permission"; release: AppRelease; file: string }
  /** The file is downloaded and its SHA-256 matches: hand it to the installer. */
  | { kind: "ready"; release: AppRelease; file: string };

export type UpdateModel = {
  status: UpdateStatus;
  /** The launch dialog's build, or null when it is closed. */
  dialog: AppRelease | null;
};

export type UpdateEvent =
  /** The last record seen, read back at start (no network). */
  | { type: "restored"; release: AppRelease | null; installed: number }
  | { type: "check"; manual: boolean }
  /** `release` null: nothing published (404). `prompt`: open the launch dialog. */
  | {
      type: "checked";
      release: AppRelease | null;
      installed: number;
      prompt: boolean;
    }
  | { type: "checkFailed" }
  | { type: "later" }
  | { type: "install" }
  /**
   * The record read again as the download starts (the APK is uploaded before
   * its record, so one seen earlier can be behind the file): the download
   * follows it, or stops when nothing newer is published any more.
   */
  | { type: "latest"; release: AppRelease | null; installed: number }
  | { type: "progress"; percent: number }
  | { type: "downloaded" }
  | { type: "downloadFailed" }
  | { type: "verified"; file: string }
  | { type: "mismatch" }
  /** Pocket isn't allowed to install apps (read before each hand-over and at each return to the front). */
  | { type: "permissionNeeded" }
  /** Pocket is allowed: the file goes (back) to Android's installer. */
  | { type: "permissionGranted" }
  /** The installer couldn't open, or a call to it was still pending. */
  | { type: "installerFailed" };

export const INITIAL_UPDATE: UpdateModel = {
  status: { kind: "idle" },
  dialog: null,
};

/** A build is newer when its version code (the commit count) is higher. */
export function isNewer(release: AppRelease, installed: number): boolean {
  return release.versionCode > installed;
}

/** The launch dialog asks for a build until _Plus tard_ is said for it (or a later one). */
export function shouldPrompt(
  release: AppRelease,
  laterBuild: number | null,
): boolean {
  return laterBuild === null || release.versionCode > laterBuild;
}

/**
 * Whether this launch checks: online, never on the Add shortcut's cold start
 * (the keypad's 1,5 s), at most every 6 hours (a clock set back checks again).
 */
export function shouldCheckAtLaunch(i: {
  now: number;
  lastCheckAt: number | null;
  initialUrl: string | null;
  online: boolean;
}): boolean {
  if (!i.online || isAddLink(i.initialUrl)) return false;
  if (i.lastCheckAt === null) return true;
  const since = i.now - i.lastCheckAt;
  return since < 0 || since >= LAUNCH_CHECK_EVERY_MS;
}

function sameRelease(a: AppRelease, b: AppRelease): boolean {
  return (
    a.versionCode === b.versionCode &&
    a.sha256 === b.sha256 &&
    a.size === b.size
  );
}

function settle(release: AppRelease | null, installed: number): Settled {
  if (release && isNewer(release, installed))
    return { kind: "available", release };
  return { kind: "upToDate" };
}

export function updateReducer(
  model: UpdateModel,
  event: UpdateEvent,
): UpdateModel {
  const s = model.status;
  switch (event.type) {
    case "restored":
      if (s.kind !== "idle" || event.release === null) return model;
      return { ...model, status: settle(event.release, event.installed) };
    case "check":
      if (
        s.kind !== "idle" &&
        s.kind !== "upToDate" &&
        s.kind !== "available" &&
        s.kind !== "failed"
      )
        return model;
      return {
        ...model,
        status: { kind: "checking", manual: event.manual, before: s },
      };
    case "checked": {
      if (s.kind !== "checking") return model;
      const status = settle(event.release, event.installed);
      const dialog =
        status.kind === "available" && event.prompt ? status.release : null;
      return { status, dialog };
    }
    case "checkFailed":
      if (s.kind !== "checking") return model;
      return { ...model, status: s.before };
    case "later":
      return model.dialog ? { ...model, dialog: null } : model;
    case "install":
      if (s.kind !== "available" && s.kind !== "failed") return model;
      // The checked file is still here: the updater hands it over again.
      if (s.kind === "failed" && s.reason === "installer") return model;
      return {
        status: { kind: "downloading", release: s.release, percent: 0 },
        dialog: null,
      };
    case "latest": {
      if (s.kind !== "downloading") return model;
      const status = settle(event.release, event.installed);
      if (status.kind !== "available") return { ...model, status };
      if (sameRelease(status.release, s.release)) return model;
      return {
        ...model,
        status: { kind: "downloading", release: status.release, percent: 0 },
      };
    }
    case "progress":
      if (s.kind !== "downloading" || event.percent <= s.percent) return model;
      return {
        ...model,
        status: { ...s, percent: Math.min(100, event.percent) },
      };
    case "downloaded":
      if (s.kind !== "downloading") return model;
      return { ...model, status: { kind: "verifying", release: s.release } };
    case "downloadFailed":
      if (s.kind !== "downloading") return model;
      return {
        ...model,
        status: { kind: "failed", release: s.release, reason: "download" },
      };
    case "verified":
      if (s.kind !== "verifying") return model;
      return {
        ...model,
        status: { kind: "ready", release: s.release, file: event.file },
      };
    case "mismatch":
      if (s.kind !== "verifying") return model;
      return {
        ...model,
        status: { kind: "failed", release: s.release, reason: "check" },
      };
    case "permissionNeeded":
    case "permissionGranted": {
      const kind = event.type === "permissionNeeded" ? "permission" : "ready";
      const from =
        s.kind === "ready" ||
        s.kind === "permission" ||
        (s.kind === "failed" && s.reason === "installer");
      if (!from || s.kind === kind) return model;
      return {
        ...model,
        status: { kind, release: s.release, file: s.file },
      };
    }
    case "installerFailed":
      if (s.kind !== "ready") return model;
      return {
        ...model,
        status: {
          kind: "failed",
          release: s.release,
          reason: "installer",
          file: s.file,
        },
      };
  }
}

export type VersionRowAction = {
  kind: "check" | "install" | "retry" | "openSettings";
  label: string;
};

export type VersionRowView = {
  /** The line under _Pocket [version] ([build])_, or null before any check. */
  status: string | null;
  action: VersionRowAction | null;
  /** A check is running: the action shows its progress. */
  busy: boolean;
  /** The action needs the network and there is none: disabled, _Disponible en ligne_. */
  offline: boolean;
};

const CHECK: VersionRowAction = { kind: "check", label: UPDATE_COPY.check };
const INSTALL: VersionRowAction = {
  kind: "install",
  label: UPDATE_COPY.install,
};

function settledView(s: Settled): Omit<VersionRowView, "busy" | "offline"> {
  switch (s.kind) {
    case "idle":
      return { status: null, action: CHECK };
    case "upToDate":
      return { status: UPDATE_COPY.upToDate, action: CHECK };
    case "available":
      return { status: UPDATE_COPY.available, action: INSTALL };
    case "failed":
      return {
        status:
          s.reason === "check"
            ? UPDATE_COPY.checkFailed
            : s.reason === "installer"
              ? UPDATE_COPY.installerFailed
              : UPDATE_COPY.downloadFailed,
        action: { kind: "retry", label: UPDATE_COPY.retry },
      };
  }
}

/** What _Réglages_' version row shows for a state (settings.md § App update). */
export function versionRowView(
  s: UpdateStatus,
  online: boolean,
): VersionRowView {
  switch (s.kind) {
    case "checking":
      return { ...settledView(s.before), busy: true, offline: !online };
    case "downloading":
      return {
        status: downloadProgressLabel(s.percent),
        action: null,
        busy: false,
        offline: false,
      };
    case "verifying":
      return {
        status: downloadProgressLabel(100),
        action: null,
        busy: false,
        offline: false,
      };
    // The file is here and checked: installing needs no network.
    case "ready":
      return {
        status: UPDATE_COPY.available,
        action: INSTALL,
        busy: false,
        offline: false,
      };
    case "permission":
      return {
        status: UPDATE_COPY.permissionNeeded,
        action: { kind: "openSettings", label: UPDATE_COPY.openSettings },
        busy: false,
        offline: false,
      };
    default:
      return {
        ...settledView(s),
        busy: false,
        // The installer's _Réessayer_ hands over the file already here.
        offline: !online && !(s.kind === "failed" && s.reason === "installer"),
      };
  }
}
