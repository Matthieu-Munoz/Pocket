// The month Activity and Plan show (patterns.md § Month navigation): shared
// between them during a session, so July in Activity then Plan shows July's
// plan. It resets to the current month on a cold start (a new JS context
// clears this module) and after the app has spent 30 minutes in the
// background (`watchBackground`, wired by the root layout).
import type { MonthKey } from "@pocket/shared";
import { sessionStore, useSessionStore } from "./session-store";

/** null: the current month. */
export const sharedMonth = sessionStore<MonthKey | null>(null);

export function useSharedMonth() {
  return useSessionStore(sharedMonth);
}

export const BACKGROUND_RESET_MS = 30 * 60_000;

/** The part of React Native's `AppState` this needs. */
export type AppStateLike = {
  addEventListener(
    type: "change",
    listener: (state: string) => void,
  ): { remove(): void };
};

/**
 * Back from `background` after `BACKGROUND_RESET_MS` or more: the shared
 * month goes back to the current one. `inactive` (a system dialog, the
 * switcher's first frames) doesn't count as leaving. Returns the unsubscribe.
 */
export function watchBackground(
  appState: AppStateLike,
  now: () => number = Date.now,
): () => void {
  let leftAt: number | null = null;
  const sub = appState.addEventListener("change", (state) => {
    if (state === "background") {
      leftAt ??= now();
    } else if (state === "active") {
      if (leftAt !== null && now() - leftAt >= BACKGROUND_RESET_MS)
        sharedMonth.set(null);
      leftAt = null;
    }
  });
  return () => sub.remove();
}
