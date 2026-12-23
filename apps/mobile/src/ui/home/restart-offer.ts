// Whether the first month can start again from today's balances (home.md §
// Starting again from today's balances; owner round 4, design §1.5), read
// from the store, so a restart made on another device removes the offer here
// with the next sync. _Plus tard_ is this phone's own: kept beside the store,
// never synced, under the setup it was said of (a Pocket started over asks
// again).
import { type IsoDate, type LocalState, restartOffer } from "@pocket/shared";
import Storage from "expo-sqlite/kv-store";
import { useCallback, useState } from "react";
import { useStoreView } from "../plan/pocket-store";

const KEY = "pocket.restart.later";

const setupOf = (state: LocalState) =>
  state.all("settings")[0]?.setupDoneAt ?? null;

export type RestartOfferState = {
  home: boolean;
  settings: { until: IsoDate } | null;
  /** _Plus tard_; answers its _Annuler_. */
  later: () => () => void;
};

export function useRestartOffer(today: IsoDate): RestartOfferState {
  const [dismissed, setDismissed] = useState(() => Storage.getItemSync(KEY));
  const build = useCallback(
    (state: LocalState) => {
      const setup = setupOf(state);
      return {
        setup,
        ...restartOffer(state, today, setup !== null && setup === dismissed),
      };
    },
    [today, dismissed],
  );
  const offer = useStoreView(build);
  const keep = (setup: string) => {
    Storage.setItemSync(KEY, setup);
    setDismissed(setup);
  };
  return {
    home: offer?.home ?? false,
    settings: offer?.settings ?? null,
    later: () => {
      if (offer?.setup) keep(offer.setup);
      return () => keep("");
    },
  };
}
