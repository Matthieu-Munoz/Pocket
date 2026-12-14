// Writes through the browser's local store for the months' screens (the
// close, the check-in, Réglages; local-first plan, Task WM1): a command's
// result or its refusal, the message a snackbar says, and the close's
// caught-up rule (design §7.3: with Cloud Sync on, closing and reopening
// need a complete sync within the last 30 s; offline, _Disponible en
// ligne_; with Cloud Sync off the close works offline). Pure.
import {
  ApiError,
  CAUGHT_UP_MS,
  type CommandErrorCode,
  type CommandOutcome,
  ERROR_MESSAGES,
  ERROR_STATUS,
  type IsoDate,
} from "@pocket/shared";
import type { SyncStatus } from "@/local";

/**
 * A command the store refused (`invalid`, `not_found`, `conflict`), with the
 * services' French message. An `ApiError` with the route's status, so what
 * already says an API error's message (`apiErrorMessage`, the shared
 * dialogs) says this one too.
 */
export class CommandRefused extends ApiError {
  constructor(code: CommandErrorCode, message: string) {
    super(ERROR_STATUS[code], code, message);
    this.name = "CommandRefused";
  }
}

/** The command's result; throws `CommandRefused` when the store refused it. */
export function resultOf<R>(outcome: CommandOutcome<R>): R {
  if ("error" in outcome)
    throw new CommandRefused(outcome.error, outcome.message);
  return outcome.result;
}

/**
 * What a snackbar says after a failed write: the refusal's or the API's
 * message; anything else (no leader tab, the leader gone) as the app says
 * a write that didn't go through.
 */
export function localErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return ERROR_MESSAGES.network;
}

/** A complete sync (pushed everything, pulled to the end) within `CAUGHT_UP_MS`, and the relay answering. */
export function isCaughtUp(sync: SyncStatus | null, nowMs: number): boolean {
  if (sync?.state !== "idle" || sync.lastSyncedAt === null) {
    return false;
  }
  const age = nowMs - Date.parse(sync.lastSyncedAt);
  return age >= 0 && age <= CAUGHT_UP_MS;
}

/**
 * _Clôturer_ and _Rouvrir_ (design §7.3):
 * - `ready`: close now (caught up, or Cloud Sync off: the close is local);
 * - `catchUp`: sync first (_Envoi de tes modifications avant la clôture…_);
 * - `offline`: disabled, _Disponible en ligne_.
 */
export type CloseGate = "ready" | "catchUp" | "offline";

export function closeGate(
  sync: SyncStatus | null,
  online: boolean,
  nowMs: number,
): CloseGate {
  if (sync?.state === "off") return "ready";
  if (!online) return "offline";
  return isCaughtUp(sync, nowMs) ? "ready" : "catchUp";
}

export type CatchUpDeps = {
  /** The tab's sync status now. */
  read: () => SyncStatus | null;
  syncNow: () => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** How long to wait for the relay (default 15 s). */
  timeoutMs?: number;
};

const POLL_MS = 100;

/**
 * Asks for a sync and waits until the tab is caught up (true), or Cloud
 * Sync turns out to be off (true: the close is local), or the relay
 * doesn't answer in time (false: _Disponible en ligne_).
 */
export async function catchUp({
  read,
  syncNow,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  timeoutMs = 15_000,
}: CatchUpDeps): Promise<boolean> {
  const done = () => {
    const sync = read();
    return sync?.state === "off" || isCaughtUp(sync, now());
  };
  if (done()) return true;
  syncNow();
  const deadline = now() + timeoutMs;
  while (now() < deadline) {
    await sleep(POLL_MS);
    if (done()) return true;
  }
  return false;
}

/** The last `automatic.materialize` pass: the records' version and the day it ran for. */
export type Materialized = { version: number; today: IsoDate };

/**
 * Whether the months' pages run `automatic.materialize` again: once the
 * store opens, then only when the records or the day changed since the
 * last pass. Every run asks for a sync and a sync moves `lastSyncedAt`, so
 * running on every sync would never stop.
 */
export function materializeDue(
  last: Materialized | null,
  version: number,
  today: IsoDate,
): boolean {
  return last === null || last.version !== version || last.today !== today;
}
