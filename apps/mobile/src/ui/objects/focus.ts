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

/** TalkBack looks at the screen under a sheet a moment after it is back. */
const LOOKED_AT_MS = 400;
/** The screen says it is back; in case it doesn't. */
const NEVER_BACK_MS = 800;

/**
 * The same, once a sheet has gone. It is a window of its own: when it goes,
 * TalkBack puts its focus on the screen's first control, whatever was asked
 * before.
 */
export function focusAfterSheet(
  view: () => HostInstance | null | undefined,
): void {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    back.remove();
    clearTimeout(never);
    setTimeout(() => focusOn(view), LOOKED_AT_MS);
  };
  const back = AppState.addEventListener("focus", go);
  const never = setTimeout(go, NEVER_BACK_MS);
}
