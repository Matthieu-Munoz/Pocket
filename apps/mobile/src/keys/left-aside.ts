// The changes this phone keeps aside, never sent, for the screens that tell
// them (Réglages, sync turned off): counted again each time the screen shows.
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { localController } from "@/data/local-store/device";

export function useLeftAside(): number {
  const [count, setCount] = useState(0);
  useFocusEffect(
    useCallback(() => {
      localController()
        .leftAside()
        .then(setCount, () => {});
    }, []),
  );
  return count;
}
