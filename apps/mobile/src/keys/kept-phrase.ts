// The 12 words kept on this phone, as Home's banner and Réglages read them
// (ledger Y5).
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { currentKey, phraseVault, subscribeKeptWords } from "./services";

/** `doubted`: they don't open the Pocket's envelope as the relay gives it. */
export type ShownPhrase = { noted: boolean; doubted: boolean };

/**
 * The 12 words kept on this phone and whether they were noted; null when
 * none, undefined while read. Read again each time the screen comes back,
 * when Pocket comes back in front, after each sync and when
 * `resumePhoneWords` marked them (ledger Y5: words
 * changed on another device are to check here, and the old ones must stop
 * showing _Notés_ without leaving the screen).
 */
export function useKeptPhrase(): ShownPhrase | null | undefined {
  const [kept, setKept] = useState<ShownPhrase | null | undefined>(undefined);
  const { lastSyncedAt } = useRelaySync();
  const [front, setFront] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setFront((n) => n + 1);
    });
    // Words marked by the launch's check (changed on another device).
    const told = subscribeKeptWords(() => setFront((n) => n + 1));
    return () => {
      sub.remove();
      told();
    };
  }, []);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      // Read again on these: the effect's inputs, not used otherwise.
      void front;
      void lastSyncedAt;
      currentKey()
        .then((key) => (key ? phraseVault.read(key.pocketId) : null))
        .then(
          (phrase) => {
            if (!live) return;
            const doubted = phrase?.doubted === true;
            setKept(
              phrase ? { noted: phrase.noted && !doubted, doubted } : null,
            );
          },
          () => {},
        );
      return () => {
        live = false;
      };
    }, [front, lastSyncedAt]),
  );
  return kept;
}
