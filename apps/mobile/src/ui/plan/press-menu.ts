// A Plan row's two presses (a group's header, a band's standing for its one
// group, a one-line group's row): a tap acts (collapses, opens the editor), a
// long press opens the group's menu (audit X2: no ⋮ after the amount). TalkBack hears both: the long press is named
// _Plus d’actions_, and a plain tap stays a tap.
import type { AccessibilityActionEvent } from "react-native";
import { PLAN_COPY } from "./copy";

export function pressAndMenu(onPress: () => void, onMenu?: () => void) {
  if (!onMenu) return { onPress };
  return {
    onPress,
    onLongPress: onMenu,
    accessibilityActions: [
      { name: "activate" },
      { name: "longpress", label: PLAN_COPY.moreActions },
    ],
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === "longpress") onMenu();
      else onPress();
    },
  };
}
