// What waits on Home (home.md § What waits): the budget's facts, and what
// only this phone knows (the 12 words, what isn't sent, the session, the
// tips seen, what was put off), as one stack of slips. The stack is the same
// object while none of it changed: a slip put away stays away until the list
// gives a new reading of it (`SlipStack`).
import {
  type IsoDate,
  type SlipFacts,
  slipsView,
  TIPS,
  type Tip,
} from "@pocket/shared";
import Storage from "expo-sqlite/kv-store";
import { useCallback, useMemo, useState } from "react";
import { useRelaySync } from "@/data/local-store";
import { useWordsToNote } from "@/keys";
import { useSessionExpired } from "../account/useSessionExpired";
import { sessionSet, useSessionSet } from "../session-store";
import { relayFailed } from "./relay-status";
import { useRestartOffer } from "./restart-offer";

/** Remembered on this phone for good, beside the store and never synced. */
const TIPS_KEY = "pocket.tips.seen";

export function tipsSeen(): Tip[] {
  const kept = Storage.getItemSync(TIPS_KEY)?.split(",") ?? [];
  return TIPS.filter((tip) => kept.includes(tip));
}

/** The slips put off with _Plus tard_, until the next launch. */
export const putOff = sessionSet<string>();

export function useSlips(facts: SlipFacts, today: IsoDate) {
  const words = useWordsToNote();
  const unsent = relayFailed(useRelaySync());
  const expired = useSessionExpired();
  const offer = useRestartOffer(today);
  const [seen, setSeen] = useState(tipsSeen);
  const later = useSessionSet(putOff);
  const restart = facts.restart && offer.home;
  const slips = useMemo(
    () =>
      slipsView({
        ...facts,
        restart,
        sync: { words, unsent, expired },
        tipsSeen: seen,
        mouse: false,
        later: [...later],
      }),
    [facts, restart, words, unsent, expired, seen, later],
  );
  const see = useCallback((tip: Tip) => {
    const next = [...new Set([...tipsSeen(), tip])];
    Storage.setItemSync(TIPS_KEY, next.join(","));
    setSeen(next);
  }, []);
  return {
    slips,
    /** _Compris_. */
    see,
    /** _Plus tard_: until the next launch, or for good. Answers its _Annuler_. */
    later: (id: string, forGood: boolean) => {
      if (forGood) return offer.later();
      putOff.add(id);
      return () => putOff.remove(id);
    },
  };
}
