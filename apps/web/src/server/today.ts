import "server-only";
import {
  type IsoDate,
  isoDateSchema,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";

type Env = { POCKET_TODAY?: string; NODE_ENV?: string; POCKET_E2E?: string };

/**
 * `POCKET_TODAY=YYYY-MM-DD` pins "today" for tests and the emulator (the
 * example world's golden figures are for Thursday 10 December 2026). Refused
 * in production, and refused when it isn't a real date, so a typo can never
 * quietly move every figure. The one production server that takes it is the
 * E2E suite's own (apps/web/e2e/, on a production build), which says so with
 * POCKET_E2E=1.
 */
export function todayOverride(environment: Env = process.env): IsoDate | null {
  const value = environment.POCKET_TODAY;
  if (!value) return null;
  if (environment.NODE_ENV === "production" && environment.POCKET_E2E !== "1")
    throw new Error(
      "POCKET_TODAY pins the date for tests only; unset it in production",
    );
  const parsed = isoDateSchema.safeParse(value);
  if (!parsed.success)
    throw new Error(
      `POCKET_TODAY must be a date as YYYY-MM-DD, not "${value}"`,
    );
  return parsed.data;
}

/** Today in Europe/Paris, or the pinned date. Every route and page reads today here. */
export function serverToday(
  now: Date = new Date(),
  environment: Env = process.env,
): IsoDate {
  return todayOverride(environment) ?? todayIn(POCKET_TIME_ZONE, now);
}
