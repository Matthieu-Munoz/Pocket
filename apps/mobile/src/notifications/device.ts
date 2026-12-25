// The reminders wired to the phone (Phase 6 plan, Task N2; patterns.md §
// Notifications): the two channels, the permission (read, asked, the app's
// notification settings), the scheduler run against what Android has
// scheduled, and the taps routed through the reminders' links.
//
// No notification carries a figure (owner, 11 December): Android shows a
// notification in full on a lock screen left at "show all content", and
// nothing here can hide it. expo-notifications 58 sets no per-notification
// visibility or public version, and Android 17 ignores an app's channel
// lock-screen visibility (a channel created secret reads back as no override
// in `dumpsys notification`). So the weekly text names no amount
// (`weeklyReminder`, @pocket/shared).
import {
  NOTIFICATIONS_COPY,
  type NotificationText,
  weeklyReminder,
} from "@pocket/shared";
import * as Application from "expo-application";
import * as IntentLauncher from "expo-intent-launcher";
import * as Notifications from "expo-notifications";
import Storage from "expo-sqlite/kv-store";
import { Platform } from "react-native";
import { localWeekReview } from "@/data/checkin";
import { loggedToday } from "@/data/logged";
import { onBudgetRemoved } from "@/data/signed-out";
import { deviceToday } from "@/data/today";
import { currentLinkContext } from "./link-context";
import { notificationLinkOf, reminderPath } from "./links";
import { permissionOf } from "./permission";
import { budgetGone, phoneData } from "./phone-data";
import {
  type ChannelId,
  type NotificationPermission,
  type PlannedNotification,
  plan,
} from "./scheduler";

/** The explanation dialog has shown once (patterns.md § Permission, step 2). */
const EXPLAINED_KEY = "pocket.notifications.explained";

/** The system prompt was answered other than granted (settings.md § States). */
const REFUSED_KEY = "pocket.notifications.refused";

const isAndroid = Platform.OS === "android";

// ---- channels ----

/** Both channels, created at launch so they show in Android's settings. */
export async function ensureChannels(): Promise<void> {
  if (!isAndroid) return;
  await Notifications.setNotificationChannelAsync("reminders", {
    name: NOTIFICATIONS_COPY.channels.reminders,
    importance: Notifications.AndroidImportance.DEFAULT,
    showBadge: false,
  });
  await Notifications.setNotificationChannelAsync("close", {
    name: NOTIFICATIONS_COPY.channels.close,
    importance: Notifications.AndroidImportance.DEFAULT,
    showBadge: false,
  });
}

// ---- the permission, as the screens see it ----

let permission: NotificationPermission | null = null;
const listeners = new Set<() => void>();

function setPermission(next: NotificationPermission): void {
  if (next === permission) return;
  permission = next;
  for (const l of listeners) l();
}

export const permissionStore = {
  get: (): NotificationPermission | null => permission,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

async function wasRefused(): Promise<boolean> {
  return (await Storage.getItem(REFUSED_KEY).catch(() => null)) === "1";
}

/** Reads Android's answer again (at launch, back in front). */
export async function refreshPermission(): Promise<NotificationPermission> {
  const [response, refused] = await Promise.all([
    Notifications.getPermissionsAsync(),
    wasRefused(),
  ]);
  const next = permissionOf(response, refused);
  setPermission(next);
  return next;
}

/**
 * The system prompt (from the explanation dialog, _Autoriser_, a switch).
 * Any answer but granted is kept as a refusal: from then on a denied
 * permission reads as denied (_Ouvrir les réglages_), not as not asked yet.
 */
export async function askPermission(): Promise<NotificationPermission> {
  const response = await Notifications.requestPermissionsAsync();
  if (!response.granted) {
    await Storage.setItem(REFUSED_KEY, "1").catch(() => {});
  }
  const next = permissionOf(response, !response.granted);
  setPermission(next);
  void reschedule();
  return next;
}

/** _Ouvrir les réglages_: the app's notification settings. */
export async function openNotificationSettings(): Promise<void> {
  await IntentLauncher.startActivityAsync(
    "android.settings.APP_NOTIFICATION_SETTINGS",
    {
      extra: {
        "android.provider.extra.APP_PACKAGE": Application.applicationId,
      },
    },
  );
}

export async function wasExplained(): Promise<boolean> {
  return (await Storage.getItem(EXPLAINED_KEY).catch(() => null)) === "1";
}

export async function markExplained(): Promise<void> {
  await Storage.setItem(EXPLAINED_KEY, "1").catch(() => {});
}

// ---- scheduling ----

/** What Android has scheduled, as the scheduler reads it; an entry not ours reads as one to cancel. */
export function plannedOf(
  request: Pick<Notifications.NotificationRequest, "identifier" | "content">,
): PlannedNotification {
  const data = (request.content.data ?? {}) as Record<string, unknown>;
  const channel: ChannelId = data.channel === "close" ? "close" : "reminders";
  return {
    id: request.identifier,
    at: typeof data.at === "number" ? data.at : 0,
    channel,
    title: request.content.title ?? "",
    body: request.content.body ?? "",
    url: typeof data.url === "string" ? data.url : "",
  };
}

/** The request Android is given for a planned notification. */
export function requestOf(
  n: PlannedNotification,
): Notifications.NotificationRequestInput {
  return {
    identifier: n.id,
    content: {
      title: n.title,
      body: n.body,
      data: { url: n.url, at: n.at, channel: n.channel },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: n.at,
      channelId: n.channel,
    },
  };
}

async function run(): Promise<void> {
  if (!isAndroid) return;
  const data = await phoneData();
  if (!data) {
    if (budgetGone()) await clearReminders();
    return;
  }
  const granted = await refreshPermission();
  const scheduled = (
    await Notifications.getAllScheduledNotificationsAsync()
  ).map(plannedOf);
  const now = new Date();
  const today = deviceToday(now);
  const { cancel, schedule } = plan(
    data.settings.reminders,
    {
      permission: granted,
      setupDone: data.settings.setupDoneAt !== null,
      loggedToday: loggedToday(data, today),
      rules: data.rules,
      accounts: data.accounts,
      closes: data.closes,
      weekly: (day): NotificationText | null => {
        const review = localWeekReview(data, today, day);
        return review ? weeklyReminder(review) : null;
      },
      scheduled,
    },
    now,
  );
  for (const id of cancel) {
    await Notifications.cancelScheduledNotificationAsync(id);
  }
  for (const n of schedule) {
    await Notifications.scheduleNotificationAsync(requestOf(n));
  }
}

let chain: Promise<void> = Promise.resolve();

/** Runs the scheduler, one run at a time; a failure waits for the next run. */
export function reschedule(): Promise<void> {
  chain = chain
    .then(run)
    .catch((e: unknown) => console.warn("reminders not scheduled", e));
  return chain;
}

/** The budget has left this phone: nothing of it comes at 20:30, or stays shown. */
async function clearReminders(): Promise<void> {
  if (!isAndroid) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
}

// After a run under way, which would schedule its own again.
onBudgetRemoved(() => {
  const cleared = chain.then(clearReminders);
  chain = cleared.catch(() => {});
  return cleared;
});

// ---- taps ----

/** Where a tapped notification opens, or null when it carries no link of ours. */
export async function pathOfResponse(
  response: Notifications.NotificationResponse,
): Promise<string | null> {
  const url = response.notification.request.content.data?.url;
  if (typeof url !== "string") return null;
  const link = notificationLinkOf(url);
  if (!link) return null;
  return reminderPath(link, await currentLinkContext());
}

/** Shown in front too (a reminder at 20:30 while Pocket is open). */
export function presentInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Routes each tap (and the one that opened the app) to `open`. */
export function routeTaps(open: (path: string) => void): () => void {
  const handle = (response: Notifications.NotificationResponse) => {
    pathOfResponse(response).then(
      (path) => {
        if (path) open(path);
        Notifications.clearLastNotificationResponse();
      },
      () => {},
    );
  };
  const last = Notifications.getLastNotificationResponse();
  if (last) handle(last);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
