// The notification permission (patterns.md § Permission; settings.md §
// States). Pure. Pocket never asks at first launch: the explanation dialog
// shows over Home once setup is finished (on the phone, or the first launch
// after a web setup), while Android hasn't asked yet, once. In _Réglages_ the
// switches reflect reality (off while notifications aren't allowed) and stay
// usable: turning one on stores it, then asks once more while undecided or
// opens the system settings once refused.
import {
  NOTIFICATIONS_COPY,
  type ReminderKind,
  type Reminders,
} from "@pocket/shared";
import type { NotificationPermission } from "./scheduler";

/**
 * Android's answer (`getPermissionsAsync`); below Android 13 it is
 * `granted`. Android 13+ answers `denied` before it has ever asked, so
 * while it can still ask (`canAskAgain`) and the person hasn't refused
 * yet, it counts as not asked yet: _Autoriser_ opens the system prompt.
 * Once refused (`refused`: a request answered other than granted, kept on
 * the phone) it reads as denied, _Ouvrir les réglages_ (settings.md §
 * States), even though Android 13+ would show its dialog once more.
 */
export function permissionOf(
  response: {
    status: string;
    granted: boolean;
    canAskAgain: boolean;
  },
  refused = false,
): NotificationPermission {
  if (response.granted) return "granted";
  if (response.status === "undetermined") return "undetermined";
  return response.canAskAgain && !refused ? "undetermined" : "denied";
}

export function shouldExplain(s: {
  /** Null until the phone has read it. */
  permission: NotificationPermission | null;
  setupDone: boolean;
  /** The dialog has shown once already (kept on the phone). */
  explained: boolean;
  /** Home is the screen in front. */
  onHome: boolean;
}): boolean {
  return (
    s.permission === "undetermined" && s.setupDone && !s.explained && s.onHome
  );
}

export type PermissionRow = {
  text: string;
  action: string;
  /** `ask`: the system prompt; `settings`: the app's notification settings. */
  does: "ask" | "settings";
};

/** The row above the switches while notifications aren't allowed. */
export function permissionRow(
  permission: NotificationPermission,
): PermissionRow | null {
  if (permission === "granted") return null;
  return permission === "undetermined"
    ? {
        text: NOTIFICATIONS_COPY.denied,
        action: NOTIFICATIONS_COPY.allow,
        does: "ask",
      }
    : {
        text: NOTIFICATIONS_COPY.denied,
        action: NOTIFICATIONS_COPY.openSettings,
        does: "settings",
      };
}

export function switchChecked(
  enabled: boolean,
  permission: NotificationPermission,
): boolean {
  return enabled && permission === "granted";
}

const FIELD = {
  daily: "dailyEnabled",
  weekly: "weeklyEnabled",
  close: "closeEnabled",
} as const satisfies Record<ReminderKind, keyof Reminders>;

export function enabledOf(kind: ReminderKind, reminders: Reminders): boolean {
  return reminders[FIELD[kind]];
}

/**
 * The reminders as their switches show them: each one off while
 * notifications aren't allowed, so a row's spoken value says what its
 * switch shows (patterns.md § Permission, step 3).
 */
export function shownReminders(
  reminders: Reminders,
  permission: NotificationPermission,
): Reminders {
  if (permission === "granted") return reminders;
  return {
    ...reminders,
    dailyEnabled: false,
    weeklyEnabled: false,
    closeEnabled: false,
  };
}

/** A switch tapped to `on`: what to store, then what to open. */
export function toggleReminder(
  kind: ReminderKind,
  on: boolean,
  permission: NotificationPermission,
): { patch: Partial<Reminders>; open: "ask" | "settings" | null } {
  const patch = { [FIELD[kind]]: on } as Partial<Reminders>;
  if (!on || permission === "granted") return { patch, open: null };
  return { patch, open: permission === "undetermined" ? "ask" : "settings" };
}
