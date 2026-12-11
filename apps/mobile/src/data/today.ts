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

/** Today in Pocket's time zone, or the pinned date in a development build. */
export function deviceToday(now: Date = new Date()): IsoDate {
  return pinnedToday() ?? todayIn(POCKET_TIME_ZONE, now);
}

/** The day a timestamp falls on in Pocket's time zone (never pinned: a row's own time). */
export function dayOf(timestamp: string): IsoDate {
  return todayIn(POCKET_TIME_ZONE, new Date(timestamp));
}
