// A finger across a control that is read or set by its place on it (the
// months, the price): from where it lands, wherever it goes, until it lifts.
// The page and the sheet under it don't move meanwhile: `true` on the grant
// holds Android's own scrolling (`AccountDayReader` does the same). TalkBack adjusts it
// one step at a time.
import { useRef } from "react";
import type {
  AccessibilityActionEvent,
  GestureResponderEvent,
  LayoutChangeEvent,
} from "react-native";
import { ratioAt } from "./tour-logic";

const ACTIONS = [{ name: "increment" }, { name: "decrement" }];

export function useAcross({
  onAt,
  onStep,
  inset = 0,
}: {
  /** The finger is there, 0 to 1. */
  onAt: (ratio: number) => void;
  onStep: (by: 1 | -1) => void;
  /** At each end, what the finger can't reach (half a thumb). */
  inset?: number;
}) {
  const width = useRef(0);
  const at = (e: GestureResponderEvent) =>
    onAt(ratioAt(e.nativeEvent.locationX - inset, width.current - 2 * inset));
  return {
    accessible: true,
    accessibilityRole: "adjustable" as const,
    accessibilityActions: ACTIONS,
    onAccessibilityAction: (e: AccessibilityActionEvent) =>
      onStep(e.nativeEvent.actionName === "increment" ? 1 : -1),
    onLayout: (e: LayoutChangeEvent) => {
      width.current = e.nativeEvent.layout.width;
    },
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      at(e);
      return true;
    },
    onResponderMove: at,
  };
}
