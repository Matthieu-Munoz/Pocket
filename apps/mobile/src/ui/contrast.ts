// High contrast follows Android's system contrast level (Settings >
// Accessibility > Color contrast, Android 14+), not the separate "High
// contrast text" toggle: 02-color uses the high-contrast schemes when the
// level is high, and the standard scheme at medium (11-platforms § Theming
// native components).
import {
  addContrastListener,
  getContrast,
} from "../../modules/pocket-contrast";

/** Android's levels are 0 (standard), 0.5 (medium) and 1 (high). */
export function isHighContrastLevel(level: number): boolean {
  return level > 0.5;
}

/** `useSyncExternalStore` snapshot: is the system contrast level high now? */
export function highContrastNow(): boolean {
  return isHighContrastLevel(getContrast());
}

/** `useSyncExternalStore` subscribe: calls `onChange` when the level changes. */
export function subscribeHighContrast(onChange: () => void): () => void {
  const subscription = addContrastListener(() => onChange());
  return () => subscription.remove();
}
