"use client";
// Whether a figure's change is the person's own doing, in this tab: movement
// answers what they did here, anything else cross-fades (06-motion,
// principles 1 and 2). Every screen's write goes through `ownChange`, Home's
// hero takes it when it shows its next figure, the amounts and the rows on
// the screen ask whether one is landing now.
import { useMemo } from "react";
import { type LocalApi, useLocalApi } from "@/local/run";

/** Writes made here that Home's hero hasn't shown yet. */
let waiting = 0;
/** Writes on their way, and when the last one ended (`performance.now()`). */
let writing = 0;
let ended = Number.NEGATIVE_INFINITY;
/** The screens draw a write's figures just before or after its promise settles. */
const DRAWN_MS = 100;

/**
 * Runs a write the person asked for. It counts from its start: the store's
 * new figures may show before its promise settles. A refused one doesn't.
 */
export async function ownChange<T>(write: () => Promise<T>): Promise<T> {
  waiting++;
  writing++;
  try {
    const result = await write();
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

/** Whether the person changed something here since the last call. */
export function takeOwnChange(): boolean {
  const own = waiting > 0;
  waiting = 0;
  return own;
}

/** A screen's writes, each one an own change. */
export function ownApi<T extends object>(api: T): T {
  return Object.fromEntries(
    Object.entries(api).map(([name, write]) => [
      name,
      (...args: unknown[]) =>
        ownChange(() =>
          (write as (...a: unknown[]) => Promise<unknown>)(...args),
        ),
    ]),
  ) as T;
}

/** `useLocalApi` for a screen whose writes the person asks for. */
export function useOwnApi(): LocalApi {
  const api = useLocalApi();
  return useMemo(() => ownApi(api), [api]);
}
