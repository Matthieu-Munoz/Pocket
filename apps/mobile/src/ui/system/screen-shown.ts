// Whether a screen is on screen, and why not: a pushed screen covers it (it
// comes back as it was left), or another tab is chosen (it is left). What
// `Arrive` and `RowMotion` decide on.
import { useIsFocused, useRoute } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { useEffect } from "react";
import { BackHandler } from "react-native";
import { createMoment } from "../moment";

/**
 * `focused`: nothing covers it. `chosen`: its tab is the one selected, always
 * true for a screen that isn't a tab.
 */
export function useScreenShown(): { focused: boolean; chosen: boolean } {
  const focused = useIsFocused();
  const { key } = useRoute();
  const chosen = useNavigationState(
    (state) => state.type !== "tab" || state.routes[state.index]?.key === key,
  );
  return { focused, chosen };
}

const back = createMoment();

/**
 * Whether Android's back is what changes the screen now: from another tab it
 * goes to Accueil, which the tabs' own state tells from a tap by nothing.
 * Listened to while the screen that uses it is focused; it takes nothing.
 */
export function useBackNow(focused: boolean): () => boolean {
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back.note();
      return false;
    });
    return () => sub.remove();
  }, [focused]);
  return back.now;
}
