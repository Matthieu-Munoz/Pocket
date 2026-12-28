// Mirrors apps/web/src/app/setup/setup-draft.ts.
// What was changed on a step and not saved yet (setup.md § States): step 2's
// accounts wait for _Continuer_, the last step's corrections for _Commencer_.
// Kept in memory for as long as the store is open, so Back, another step or
// _Terminer plus tard_ loses nothing; never written to the disk.
import { useCallback, useState } from "react";
import { useLocalStore } from "@/data/local-store";
import type { AccountsDraft } from "./account-drafts";
import type { BeginDraft } from "./begin";

type SetupDrafts = {
  accounts: AccountsDraft | null;
  begin: BeginDraft | null;
};

const none = (): SetupDrafts => ({ accounts: null, begin: null });

/** By the open store: another Pocket's setup never sees these. */
const kept = new WeakMap<object, SetupDrafts>();

function draftsOf(store: object): SetupDrafts {
  let drafts = kept.get(store);
  if (!drafts) {
    drafts = none();
    kept.set(store, drafts);
  }
  return drafts;
}

/**
 * A step's unsaved changes, and their setter, which answers with them (null
 * once saved). `keep`: false for the restart, which isn't setup: its draft
 * goes with the screen.
 */
export function useSetupDraft<K extends keyof SetupDrafts>(
  key: K,
  keep = true,
): [
  SetupDrafts[K],
  <T extends SetupDrafts[K]>(change: (now: SetupDrafts[K]) => T) => T,
] {
  const store = useLocalStore();
  const [own] = useState(none);
  const drafts = keep && store ? draftsOf(store) : own;
  const [value, setValue] = useState(() => drafts[key]);
  const set = useCallback(
    <T extends SetupDrafts[K]>(change: (now: SetupDrafts[K]) => T): T => {
      const next = change(drafts[key]);
      drafts[key] = next;
      setValue(() => next);
      return next;
    },
    [drafts, key],
  );
  return [value, set];
}
