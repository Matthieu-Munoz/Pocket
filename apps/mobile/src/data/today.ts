// The phone's "today" (plan 2026-12-09, Decisions: a pinned today for tests
// and the emulator). Every screen and data module reads the date through
// `deviceToday()`, never `todayIn(…, new Date())` directly.
//
// A development build honours `EXPO_PUBLIC_POCKET_TODAY=YYYY-MM-DD` (in
// apps/mobile/.env), so the emulator can show the example world's Thursday
// 10 December 2026. A release build ignores it (`__DEV__` is false), as does
// a value that isn't a real date.
import {
  type IsoDate,
  isoDateSchema,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";

/** The pinned date, in a development build only. */
function pinnedToday(): IsoDate | null {
  if (typeof __DEV__ === "undefined" || !__DEV__) return null;
  // Read as written: Expo inlines `process.env.EXPO_PUBLIC_*` at build time.
  const pinned = isoDateSchema.safeParse(process.env.EXPO_PUBLIC_POCKET_TODAY);
  return pinned.success ? pinned.data : null;
}

/** The store's offset to the relay's clock as of now, in ms (`LocalStore.meta.clockOffsetMs`). */
let clockOffset: () => number = () => 0;

/**
 * Where the corrected today's offset comes from: the local store, once open
 * (`local-store/device.ts`). Registered rather than imported, so this module
 * stays free of the store (tests and the store's own `today`).
 */
export function setClockOffset(source: () => number): void {
  clockOffset = source;
}

/**
 * The corrected clock: the wall clock plus the store's offset to the relay
 * (the device's own clock while no offset is known). Once the relay has
 * answered, the sum holds whatever the wall clock is set to (G-5). What a screen reads
 * when it needs the time of day too (Home's check-in banner, R4).
 */
export function correctedNow(): Date {
  return new Date(Date.now() + clockOffset());
}

/**
 * Today in Pocket's time zone, or the pinned date in a development build.
 * With no date given, the corrected today: the wall clock plus the store's
 * offset to the relay, so Add's default date and every write a screen dates
 * agree with the store's own today on a phone whose clock is wrong (R4,
 * ledger C-3). With no offset known it is the device's own clock.
 */
export function deviceToday(now?: Date): IsoDate {
  const at = now ?? correctedNow();
  return pinnedToday() ?? todayIn(POCKET_TIME_ZONE, at);
}

/** The day a timestamp falls on in Pocket's time zone (never pinned: a row's own time). */
export function dayOf(timestamp: string): IsoDate {
  return todayIn(POCKET_TIME_ZONE, new Date(timestamp));
}
