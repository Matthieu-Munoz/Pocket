// TalkBack's focus, moved after something the person did took away what had it.
import { AccessibilityInfo, AppState, type HostInstance } from "react-native";

/**
 * On the next frame, once `view` is laid out. `inside`: its first child
 * instead, for a wrapper around a control that takes no ref.
 */
export function focusOn(
  view: () => HostInstance | null | undefined,
  inside = false,
): void {
  requestAnimationFrame(() => {
    const found = view();
    const child = (found as { firstElementChild?: HostInstance | null } | null)
      ?.firstElementChild;
    const target = inside ? (child ?? found) : found;
    if (target) AccessibilityInfo.sendAccessibilityEvent(target, "focus");
  });
}

/**
 * TalkBack looks at the screen under a sheet a moment after it is back:
 * about 1.1 s, sometimes more.
 */
const LOOKED_AT_MS = 1500;
/** The screen says it is back; in case it doesn't. */
const NEVER_BACK_MS = 800;

/**
 * The same, once a sheet has gone. It is a window of its own: when it goes,
 * TalkBack puts its focus on the screen's first control, whatever was asked
 * before. What it returns calls it off: another sheet opened meanwhile.
 */
export function focusAfterSheet(
  view: () => HostInstance | null | undefined,
): () => void {
  const go = () => {
    off();
    timer = setTimeout(() => focusOn(view), LOOKED_AT_MS);
  };
  const back = AppState.addEventListener("focus", go);
  let timer = setTimeout(go, NEVER_BACK_MS);
  const off = () => {
    back.remove();
    clearTimeout(timer);
  };
  return off;
}
