"use client";
// Whether a figure's change is the person's own doing, in this tab: movement
// answers what they did here, anything else cross-fades (06-motion,
// principles 1 and 2). Every screen's write goes through `ownChange`, Home's
// hero takes it when it shows its next figure, the amounts and the rows on
// the screen ask whether one is landing now.
import { useMemo } from "react";
import { useRecordRevision } from "@/local/react";
import { type LocalApi, useLocalApi } from "@/local/run";

/** Writes made here that Home's hero hasn't shown yet. */
let waiting = 0;
type Revision = () => number | undefined;
let stillCurrent: (() => boolean) | undefined;
/** Writes on their way, and when the last one ended (`performance.now()`). */
let writing = 0;
let ended = Number.NEGATIVE_INFINITY;
/** The screens draw a write's figures just before or after its promise settles. */
const DRAWN_MS = 100;

/**
 * Runs a write the person asked for. It counts from its start: the store's
 * new figures may show before its promise settles. A refused one doesn't.
 */
export async function ownChange<T>(
  write: () => Promise<T>,
  revision?: Revision,
): Promise<T> {
  waiting++;
  writing++;
  try {
    const result = await write();
    // A background pull while Home is away supersedes this interaction.
    // The next figure must not borrow a reward from an older revision.
    if (waiting > 0) {
      const at = revision?.();
      stillCurrent = revision ? () => revision() === at : undefined;
    }
    ended = performance.now();
    return result;
  } catch (error) {
    waiting = Math.max(0, waiting - 1);
    throw error;
  } finally {
    writing--;
  }
}

/**
 * Whether what changes on the screen now is the person's own doing: one of
 * their writes is on its way, or has just landed. Reading it takes nothing
 * (Home's hero waits for its own with `takeOwnChange`).
 */
export function ownChangeNow(): boolean {
  return writing > 0 || performance.now() - ended < DRAWN_MS;
}

/**
 * Something the person just did changes what is on the screen, with no write
 * and no figure of Home's (a discovery slip put away).
 */
export function landOwnChange(): void {
  ended = performance.now();
}

/** Whether the person changed something here since the last call. */
export function takeOwnChange(): boolean {
  const own = waiting > 0 && (writing > 0 || !stillCurrent || stillCurrent());
  stillCurrent = undefined;
  waiting = 0;
  return own;
}

/** A screen's writes, each one an own change. */
export function ownApi<T extends object>(api: T, revision?: Revision): T {
  return Object.fromEntries(
    Object.entries(api).map(([name, write]) => [
      name,
      (...args: unknown[]) =>
        ownChange(
          () => (write as (...a: unknown[]) => Promise<unknown>)(...args),
          revision,
        ),
    ]),
  ) as T;
}

/** `useLocalApi` for a screen whose writes the person asks for. */
export function useOwnApi(): LocalApi {
  const api = useLocalApi();
  const revision = useRecordRevision();
  return useMemo(() => ownApi(api, revision), [api, revision]);
}
