// The scheduler's notifications to and from what Android schedules, and
// where a tap opens (Phase 6 plan, Task N2).
import { describe, expect, it, vi } from "vitest";
import type { PlannedNotification } from "./scheduler";

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
const android = vi.hoisted(() => ({
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => {}),
  dismissAllNotificationsAsync: vi.fn(async () => {}),
}));
vi.mock("expo-notifications", () => ({
  SchedulableTriggerInputTypes: { DATE: "date" },
  AndroidImportance: { DEFAULT: 3 },
  AndroidNotificationVisibility: { PRIVATE: 2 },
  ...android,
}));
vi.mock("expo-application", () => ({ applicationId: "fr.pocket" }));
vi.mock("expo-intent-launcher", () => ({ startActivityAsync: vi.fn() }));
const kept = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-sqlite/kv-store", () => ({
  default: {
    getItem: async (k: string) => kept.get(k) ?? null,
    setItem: async (k: string, v: string) => void kept.set(k, v),
  },
}));
// The phone's data, none yet: a scheduler run reads it and stops there.
const phone = vi.hoisted(() => ({
  phoneData: vi.fn(async () => null),
  budgetGone: () => false,
}));
vi.mock("./phone-data", () => phone);
vi.mock("@/data/checkin", () => ({ localWeekReview: vi.fn() }));
vi.mock("./link-context", () => ({
  currentLinkContext: async () => ({
    settings: { setupStep: "already", setupDoneAt: "2026-07-05T10:00:00Z" },
    monthToClose: "2026-11",
  }),
}));

const {
  askPermission,
  pathOfResponse,
  permissionStore,
  plannedOf,
  refreshPermission,
  requestOf,
} = await import("./device");

const WEEKLY: PlannedNotification = {
  id: "weekly:2026-12-20",
  at: Date.parse("2026-12-20T18:00:00.000Z"),
  channel: "reminders",
  title: "Le point de la semaine",
  body: "189 € dépensés cette semaine.",
  url: "pocket://point",
};

function response(data: Record<string, unknown> | undefined) {
  return {
    notification: { request: { content: { data } } },
  } as unknown as Parameters<typeof pathOfResponse>[0];
}

describe("requestOf / plannedOf", () => {
  it("a one-off at its instant, in its channel, read back as planned", () => {
    const request = requestOf(WEEKLY);
    expect(request).toEqual({
      identifier: "weekly:2026-12-20",
      content: {
        title: "Le point de la semaine",
        body: "189 € dépensés cette semaine.",
        data: { url: "pocket://point", at: WEEKLY.at, channel: "reminders" },
      },
      trigger: { type: "date", date: WEEKLY.at, channelId: "reminders" },
    });
    expect(
      plannedOf({
        identifier: request.identifier ?? "",
        content: request.content as never,
      }),
    ).toEqual(WEEKLY);
  });

  it("an entry that isn't ours reads as one to cancel (no instant)", () => {
    expect(
      plannedOf({
        identifier: "x",
        content: { title: null, body: null, data: {} } as never,
      }),
    ).toMatchObject({ id: "x", at: 0, url: "" });
  });
});

describe("pathOfResponse", () => {
  it("each notification's tap: Add, the check-in, novembre's close", async () => {
    expect(await pathOfResponse(response({ url: "pocket://ajouter" }))).toBe(
      "/add",
    );
    expect(await pathOfResponse(response({ url: "pocket://point" }))).toBe(
      "/check-in",
    );
    expect(await pathOfResponse(response({ url: "pocket://cloture" }))).toBe(
      "/close/2026-11",
    );
  });

  it("no link of ours: nothing", async () => {
    expect(await pathOfResponse(response({ url: "https://x" }))).toBeNull();
    expect(await pathOfResponse(response(undefined))).toBeNull();
  });
});

describe("the permission, asked and read again", () => {
  const notAsked = { status: "denied", granted: false, canAskAgain: true };

  it("a refusal is kept: Réglages offers Android's settings, not the prompt", async () => {
    android.getPermissionsAsync.mockResolvedValue(notAsked);
    expect(await refreshPermission()).toBe("undetermined");
    // Refused once: Android 13+ could still show its dialog, Pocket opens
    // the settings instead (settings.md § States).
    android.requestPermissionsAsync.mockResolvedValue(notAsked);
    expect(await askPermission()).toBe("denied");
    expect(permissionStore.get()).toBe("denied");
    expect(await refreshPermission()).toBe("denied");
    // Allowed later from Android's settings.
    android.getPermissionsAsync.mockResolvedValue({
      status: "granted",
      granted: true,
      canAskAgain: true,
    });
    expect(await refreshPermission()).toBe("granted");
  });

  it("an answer reschedules", async () => {
    phone.phoneData.mockClear();
    android.requestPermissionsAsync.mockResolvedValue({
      status: "granted",
      granted: true,
      canAskAgain: true,
    });
    expect(await askPermission()).toBe("granted");
    await vi.waitFor(() => expect(phone.phoneData).toHaveBeenCalledTimes(1));
  });
});

it("the budget leaving this phone takes its reminders, planned and shown", async () => {
  const { runBudgetRemoved } = await import("@/data/signed-out");
  await runBudgetRemoved();
  expect(android.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(android.dismissAllNotificationsAsync).toHaveBeenCalledTimes(1);
});
