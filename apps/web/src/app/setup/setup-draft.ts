"use client";
// What was changed on a step and not saved yet (setup.md § States): step 2's
// accounts wait for _Continuer_, the last step's corrections for _Commencer_. Kept in
// memory for as long as the tab's store is open, so _Retour_, another step or
// _Terminer plus tard_ loses nothing; never written to the disk. A reload
// asks first (`useReloadGuard`).
import { useCallback, useEffect, useState } from "react";
import { useOptionalStoreActions } from "@/local";
import { type AccountsDraft, hasAccountDraft } from "./account-drafts";
import type { BeginDraft } from "./first-month";

type SetupDrafts = {
  accounts: AccountsDraft | null;
  begin: BeginDraft | null;
};

const none = (): SetupDrafts => ({ accounts: null, begin: null });

/** By the open store: another Pocket's setup never sees these. */
const kept = new WeakMap<object, SetupDrafts>();

export function draftsOf(store: object): SetupDrafts {
  let drafts = kept.get(store);
  if (!drafts) {
    drafts = none();
    kept.set(store, drafts);
  }
  return drafts;
}

export const hasDraft = (drafts: SetupDrafts): boolean =>
  hasAccountDraft(drafts.accounts) || drafts.begin !== null;

/**
 * A step's unsaved changes, and their setter, which answers
 * with them (null once saved). `keep`:
 * false for the restart, which isn't setup: its draft goes with the page.
 */
export function useSetupDraft<K extends keyof SetupDrafts>(
  key: K,
  keep = true,
): [
  SetupDrafts[K],
  <T extends SetupDrafts[K]>(change: (now: SetupDrafts[K]) => T) => T,
] {
  const store = useOptionalStoreActions();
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

/** Reload and closing the tab, on any step: the browser's own prompt while something isn't saved. */
export function useReloadGuard(): void {
  const store = useOptionalStoreActions();
  useEffect(() => {
    if (!store) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasDraft(draftsOf(store))) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [store]);
}
