// Where the Pocket's mode leaves this phone (local-first design §8;
// docs/design/screens/sync.md), pure. The server knows the mode and the
// data home (`GET me`); this phone knows whether it holds a store, the mode
// it kept for its Pocket (`local` only ever on the home: the first run's
// _Seulement sur ce téléphone_, turning sync off with this phone chosen, or
// starting fresh here), and whether its own upload (turning sync on) is
// running.
import type {
  Device,
  Id,
  MeResponse,
  PocketInfo,
  SyncMode,
} from "@pocket/shared";

/**
 * `normal`: the app. `home`: this phone is the data home (the app, Réglages
 * shows the backup tools). `elsewhere`: the home is another phone and
 * nothing is here (_Tes données sont sur un autre appareil_). `stopped`:
 * sync was turned off elsewhere and this phone holds an old synced copy
 * (_Synchronisation désactivée sur Pixel 8_). `notHome`: this phone was the
 * home and another took over (_Cet appareil n’est plus celui de ton
 * Pocket._): read-only, never merged.
 */
export type PhoneModeScreen =
  | "normal"
  | "home"
  | "elsewhere"
  | "stopped"
  | "notHome";

export function phoneModeScreen(s: {
  pocket: PocketInfo;
  deviceId: Id | null;
  hasStore: boolean;
  keptMode: SyncMode;
  uploading: boolean;
}): PhoneModeScreen {
  const { pocket } = s;
  if (pocket.syncMode === "cloud") {
    // This phone kept its budget as the home, and sync is on without its
    // upload: another phone's budget is the Pocket's now (it kept its
    // data, or started fresh and turned sync on). Its key isn't this one's.
    if (s.hasStore && s.keptMode === "local" && !s.uploading) return "notHome";
    return "normal";
  }
  if (pocket.homeDevice?.id === s.deviceId) return "home";
  if (!s.hasStore) return "elsewhere";
  return s.keptMode === "local" ? "notHome" : "stopped";
}

/** The route of the full screen that replaces Home, the mode's own screens. */
export const ELSEWHERE_ROUTE = "/sync/elsewhere";
export const UPLOAD_ROUTE = "/sync/upload";

/**
 * What the watcher does with a screen: the mode this phone keeps for its
 * Pocket, and where it goes (null: nowhere).
 */
export function modeFollowUp(
  screen: PhoneModeScreen,
  keptMode: SyncMode,
  uploading: boolean,
): { setMode: SyncMode | null; route: string | null } {
  switch (screen) {
    case "home":
      // Chosen as the home from another device: nothing more to send.
      return { setMode: keptMode === "local" ? null : "local", route: null };
    case "normal":
      if (uploading) return { setMode: null, route: UPLOAD_ROUTE };
      // Sync on: a phone whose pushes were refused (`sync_off`) sends again.
      return { setMode: "cloud", route: null };
    case "elsewhere":
    case "stopped":
    case "notHome":
      return { setMode: null, route: ELSEWHERE_ROUTE };
  }
}

/** The phones that can keep the budget (step 1): live Android devices, the most recently seen first. */
export function homePhones(me: Pick<MeResponse, "devices">): Device[] {
  return me.devices
    .filter((d) => d.platform === "android" && d.revokedAt === null)
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

/**
 * How recently another phone must have been seen to count as online: the
 * server stamps `lastSeenAt` at most once an hour, so 65 minutes (the web's
 * rule, `apps/web/src/sync-mode/logic.ts`). This phone is always ready.
 */
export const PHONE_SEEN_WITHIN_MS = 65 * 60_000;

export function phoneReady(
  phone: Pick<Device, "lastSeenAt">,
  nowMs: number,
): boolean {
  return nowMs - Date.parse(phone.lastSeenAt) <= PHONE_SEEN_WITHIN_MS;
}
