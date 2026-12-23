// Hardware back in Activity's search view (activity.md § Search: back closes
// the search and restores the month).
//
// Only while Activity is the focused screen: RN calls back listeners newest
// first and the navigator's own listener is the oldest, so a listener left
// registered while a result's transaction screen is pushed on top (or while
// another tab is shown) would close the search instead of popping that
// screen. `useFocusEffect` removes it on blur and adds it back on focus.
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { BackHandler } from "react-native";

/**
 * Back runs `onBack` while Activity is focused: it closes the search, or puts
 * a pocket's filter away first. Off (`enabled` false), Back is the screen's.
 */
export function useSearchBack(onBack: () => void, enabled = true): void {
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        onBack();
        return true;
      });
      return () => sub.remove();
    }, [onBack, enabled]),
  );
}
