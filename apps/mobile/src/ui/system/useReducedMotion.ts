// Android's "Remove animations" setting (10-accessibility § Reduced motion):
// one store for the whole app. Reanimated read the setting as the app
// started, so the very first render has it (an entrance decides on mount
// whether it moves: AF1); the phone is then asked, and followed while a
// component listens.
import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";
import { useReducedMotion as useStartupReducedMotion } from "react-native-reanimated";

/** What the phone last said; null until it answers. */
let current: boolean | null = null;
const listeners = new Set<() => void>();
let stopFollowing: (() => void) | null = null;

function tell(value: boolean) {
  if (value === current) return;
  current = value;
  for (const listener of listeners) listener();
}

function follow(): () => void {
  let asking = true;
  AccessibilityInfo.isReduceMotionEnabled()
    .then((value) => {
      // A change heard meanwhile is newer than this answer.
      if (asking) tell(value);
    })
    .catch(() => {});
  const sub = AccessibilityInfo.addEventListener(
    "reduceMotionChanged",
    (value) => {
      asking = false;
      tell(value);
    },
  );
  return () => {
    asking = false;
    sub.remove();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  stopFollowing ??= follow();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    stopFollowing?.();
    stopFollowing = null;
  };
}

/** `initial` stands in until the phone answers; by default, what the app started with. */
export function useReducedMotion(initial?: boolean): boolean {
  const startup = useStartupReducedMotion();
  const read = () => current ?? initial ?? startup;
  return useSyncExternalStore(subscribe, read, read);
}
