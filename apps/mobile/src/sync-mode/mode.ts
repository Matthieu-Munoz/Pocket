// Where the Pocket's mode leaves this phone (local-first design §8;
// docs/design/screens/sync.md), pure. The server knows the mode and the
// data home (`GET me`); this phone knows whether it holds a store, the mode
// it kept for its Pocket (`local` on the home: the first run's _Seulement
// sur ce téléphone_, turning sync off with this phone chosen, or starting
// fresh here; and on a stopped phone, so its runner leaves the relay
// alone), whether it was stopped (the store's `syncStopped` mark, gone with
// the store), and whether its own upload (turning sync on) is running.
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
 * (_Synchronisation désactivée sur Pixel 8_); it stays so once sync is back
 * on (design §8.2: the others pair again, they don't resume an old copy,
 * which may hold changes deleted here or come from a budget started over
 * since): its copy is exported or deleted, then the phone pairs. `notHome`: this phone was the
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
  /** This phone's copy was stopped (sync went off elsewhere while it held one). */
  stopped: boolean;
}): PhoneModeScreen {
  const { pocket } = s;
  // The home holds the budget: an old stopped mark never hides it (the
  // server refuses a stopped phone as the home, `home_stopped`).
  if (pocket.syncMode === "local" && pocket.homeDevice?.id === s.deviceId) {
    return "home";
  }
  if (s.hasStore && s.stopped) return "stopped";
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

/**
 * The stopped mark's value when sync was turned off from this phone with
 * another chosen as the home (`turnSyncOff`); any other value: it went off
 * on another device.
 */
export const STOPPED_HERE = "here";

/** Where this phone's stop came from, by its mark: the unsent card names it. */
export function stoppedFrom(mark: string | null): "here" | "elsewhere" | null {
  if (mark === null) return null;
  return mark === STOPPED_HERE ? "here" : "elsewhere";
}

/** The route of the full screen that replaces Home, the mode's own screens. */
export const ELSEWHERE_ROUTE = "/sync/elsewhere";
export const UPLOAD_ROUTE = "/sync/upload";

/**
 * The screens that run the mode's own work (the steps, the upload, the
 * words, a restore, the sign-in): the watcher leaves them alone. Not the
 * 'after' screen: a phone left on it learns a change of mode there too.
 */
const OWN_ROUTES = [
  "/sync/off",
  "/sync/upload",
  "/phrase",
  "/restore",
  "/sign-in",
];

export function watchSkips(pathname: string): boolean {
  return OWN_ROUTES.some((r) => pathname.startsWith(r));
}

/**
 * Where the watcher sends the phone from `pathname`, given the route the
 * mode names (`followMode`); null: nowhere. On the 'after' screen, no route
 * means the app is open to it again (sync back on and paired, or this
 * phone the home): Home.
 */
export function watchTarget(
  pathname: string,
  route: string | null,
): string | null {
  if (pathname === ELSEWHERE_ROUTE)
    return route === null ? "/" : route === pathname ? null : route;
  return route !== null && route !== pathname ? route : null;
}

/** The screens the 'after' screen shows; any other leaves it. */
export function elsewhereShows(screen: PhoneModeScreen): boolean {
  return screen === "elsewhere" || screen === "stopped" || screen === "notHome";
}

/**
 * What the watcher does with a screen: the mode this phone keeps for its
 * Pocket, where it goes (null: nowhere), and whether its copy is marked
 * stopped (first, then `local`: a kill between the two leaves it stopped,
 * never the old home).
 */
export function modeFollowUp(
  screen: PhoneModeScreen,
  keptMode: SyncMode,
  uploading: boolean,
): { setMode: SyncMode | null; route: string | null; stop: boolean } {
  switch (screen) {
    case "home":
      // Chosen as the home from another device: nothing more to send.
      return {
        setMode: keptMode === "local" ? null : "local",
        route: null,
        stop: false,
      };
    case "normal":
      if (uploading) return { setMode: null, route: UPLOAD_ROUTE, stop: false };
      // Sync on: a phone whose push came back `sync_off` while it wasn't
      // stopped (the refusal only in its runner's memory) sends again.
      return { setMode: "cloud", route: null, stop: false };
    case "stopped":
      return {
        setMode: keptMode === "local" ? null : "local",
        route: ELSEWHERE_ROUTE,
        stop: true,
      };
    case "elsewhere":
    case "notHome":
      return { setMode: null, route: ELSEWHERE_ROUTE, stop: false };
  }
}

/** The phones that can keep the budget: live Android devices, the most recently seen first. */
export function homePhones(me: Pick<MeResponse, "devices">): Device[] {
  return me.devices
    .filter((d) => d.platform === "android" && d.revokedAt === null)
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

/**
 * Step 1 on the phone (sync.md, design §8.3): this phone first and chosen
 * (_Cet appareil_), then the others, the most recently seen first. A
 * stopped phone is left out (its copy froze when sync went off with another
 * home; the server refuses it, `home_stopped`). One that isn't caught up is
 * listed but `behind`: not choosable until Pocket opens on it (the server
 * refuses it, `home_not_caught_up`). This phone is never `behind`: it sends
 * and pulls first, at _Désactiver_ (`turnSyncOff`).
 */
export function stepOnePhones(me: Pick<MeResponse, "devices" | "deviceId">): {
  phones: Device[];
  behind: Id[];
  chosen: Id | null;
} {
  const phones = homePhones(me).filter((d) => !d.stoppedAt);
  const behind = phones
    .filter((d) => d.id !== me.deviceId && d.caughtUp === false)
    .map((d) => d.id);
  const self = phones.find((d) => d.id === me.deviceId);
  if (!self) return { phones, behind, chosen: null };
  return {
    phones: [self, ...phones.filter((d) => d !== self)],
    behind,
    chosen: self.id,
  };
}

/**
 * How far before the home's last contact this device's changes count as
 * ones the home may lack, when sync goes off from a device that isn't the
 * home. The server keeps no device's pull position yet: a home seen at 10:30
 * pulled at its launch what was sent before it, give or take the clocks; what
 * this device wrote after 10:25 may never have reached it.
 */
export const HOME_PULL_MARGIN_MS = 5 * 60_000;

/** The clock from which this device's changes may be missing on `home` (`keepOwnUnsent`). */
export function unconfirmedSince(home: Pick<Device, "lastSeenAt">): number {
  return Date.parse(home.lastSeenAt) - HOME_PULL_MARGIN_MS;
}

/**
 * The phone the mode's screens name: the home the server names, else (sync
 * back on, no home) the one this phone last saw as the home, else the other
 * Android phone most recently seen.
 */
export function otherHomeLabel(
  me: Pick<MeResponse, "pocket" | "devices" | "deviceId">,
  remembered: string | null,
): string {
  const home = me.pocket.homeDevice;
  if (home && home.id !== me.deviceId) return home.label;
  if (remembered) return remembered;
  return homePhones(me).find((d) => d.id !== me.deviceId)?.label ?? "";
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
