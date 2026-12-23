// Hardware back on Home away from the current month: back to it first, as
// the accessory (_Revenir à décembre_) does, then out of the app. Only while
// Home is focused, so a screen opened over it pops itself.
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { BackHandler } from "react-native";

/** `onBack`: stable; null on the current month, where Back leaves. */
export function useMonthBack(onBack: (() => void) | null): void {
  useFocusEffect(
    useCallback(() => {
      if (!onBack) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        onBack();
        return true;
      });
      return () => sub.remove();
    }, [onBack]),
  );
}
