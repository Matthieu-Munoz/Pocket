// How much of the server one Pocket may use at once: two relay requests in
// progress, a few more waiting a moment for their turn, the rest told to
// come back (429). Each one holds a database connection for its whole
// transaction, and every account shares the pool. In memory, as the other
// limits: Pocket is one web process.
import "server-only";
import type { Id } from "@pocket/shared";
import { rateLimited } from "./http";

export const RELAY_SLOTS = { active: 2, waiting: 8, waitMs: 5_000 } as const;

type Lane = { active: number; queue: (() => void)[] };
const lanes = new Map<Id, Lane>();

/** Resolves once a slot is this caller's; throws 429, or the signal's reason. */
function takeSlot(lane: Lane, signal?: AbortSignal): Promise<void> {
  if (lane.active < RELAY_SLOTS.active) {
    lane.active += 1;
    return Promise.resolve();
  }
  if (lane.queue.length >= RELAY_SLOTS.waiting) throw rateLimited(1);
  return new Promise((resolve, reject) => {
    const leave = (error: unknown) => {
      done();
      lane.queue.splice(lane.queue.indexOf(turn), 1);
      reject(error);
    };
    const aborted = () => leave(signal?.reason);
    const timer = setTimeout(() => leave(rateLimited(1)), RELAY_SLOTS.waitMs);
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", aborted);
    };
    // The slot is handed over as it is freed: `active` stays the same.
    const turn = () => {
      done();
      resolve();
    };
    signal?.addEventListener("abort", aborted);
    lane.queue.push(turn);
  });
}

/** Runs `run` in one of the Pocket's slots; a request already given up starts nothing. */
export async function withRelaySlot<T>(
  pocketId: Id,
  run: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  signal?.throwIfAborted();
  const lane = lanes.get(pocketId) ?? { active: 0, queue: [] };
  lanes.set(pocketId, lane);
  await takeSlot(lane, signal);
  try {
    return await run();
  } finally {
    const next = lane.queue.shift();
    if (next) next();
    else {
      lane.active -= 1;
      if (lane.active === 0) lanes.delete(pocketId);
    }
  }
}
