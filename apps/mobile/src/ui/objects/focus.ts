// TalkBack's focus, moved after something the person did took away what had it.
import { AccessibilityInfo, type HostInstance } from "react-native";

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
