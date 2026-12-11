// Hardware back on the check-in (weekly-check-in.md: pushed over Home).
// Opened cold from the weekly notification (`pocket://point`), nothing is
// under it, so back would leave the app: it lands on Home instead, as the
// close and Add do. With a screen underneath, the navigator pops as usual.
// Only while the check-in is focused (`useFocusEffect`), so a line opened
// on top pops itself.
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { BackHandler } from "react-native";

export function useCheckInBack(): void {
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (router.canGoBack()) return false;
        router.replace("/");
        return true;
      });
      return () => sub.remove();
    }, []),
  );
}
