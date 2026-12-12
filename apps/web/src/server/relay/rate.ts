// The relay's per-device limit (local-first plan, Task R2), in the shape of
// the sign-in limit over `auth_attempts`: count the device's requests in a
// sliding window and refuse past the cap, saying when to retry. Kept in
// memory: one server process, and a restart only forgives a minute.
import "server-only";
import type { Id } from "@pocket/shared";

/**
 * 240 relay requests (pushes and pulls) a minute per device: a first sync of
 * a year pulls about 20 pages, the outbox pushes after each save, both far
 * under it; a looping client is not.
 */
export const RELAY_RATE = { max: 240, windowMs: 60_000 } as const;

const recent = new Map<Id, number[]>();

export type RelayRate = { ok: true } | { ok: false; retryAfterSeconds: number };

/** Counts one relay request of `deviceId` at `now`, or says how long to wait. */
export function takeRelayRequest(
  deviceId: Id,
  now: number = Date.now(),
): RelayRate {
  const since = now - RELAY_RATE.windowMs;
  const times = (recent.get(deviceId) ?? []).filter((at) => at > since);
  if (times.length >= RELAY_RATE.max) {
    recent.set(deviceId, times);
    const oldest = times[0] ?? now;
    const waitMs = oldest + RELAY_RATE.windowMs - now;
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
    };
  }
  times.push(now);
  recent.set(deviceId, times);
  // Housekeeping: forget devices whose window has emptied.
  if (recent.size > 1_000) {
    for (const [id, list] of recent) {
      if ((list.at(-1) ?? 0) <= since) recent.delete(id);
    }
  }
  return { ok: true };
}

/** Tests only: forget every window. */
export function resetRelayRate(): void {
  recent.clear();
}
