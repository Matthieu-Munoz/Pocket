"use client";
import {
  type ApiClient,
  type CarriedRows,
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  createApiClient,
  type HeldKey,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  POCKET_TIME_ZONE,
  type QuarantinedRow,
  type ResultOf,
  type StoreSeed,
  todayIn,
} from "@pocket/shared";
import {
  createContext,
  type DependencyList,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { forgetHere, noteChanged } from "@/keys/this-browser";
import { pageFetch } from "@/lib/api";
// The browser's local store for the screens (plan, Task WS1, Step 2). The
// provider starts this tab's `TabStore` after mount (IndexedDB, Web Locks and
// BroadcastChannel exist only in the browser), so the server render and the
// first browser render read `opening`: screens show their skeletons until
// the phase is `ready`.
//
//   const store = useStore();          // phase, run, unlock, syncNow, retry…
//   const home = useBundle((s) => homeBundle(s, { today }), [today]);
import { requireKept } from "@/sync-mode/kept-mark";
import { pageSession } from "./browser-session";
import { browserPushHeld } from "./first-envelope";
import { nameOpenStore, openIdentity } from "./identity";
import type { DataKey } from "./key";
import { leaveBudget } from "./leave-budget";
import { type DatedFetch, datedFetch } from "./relay-date";
import {
  NoLeaderError,
  type TabSnapshot,
  TabStore,
  tellSignedOut,
  type UnlockOptions,
} from "./tabs";
import { budgetUsed, finishWipe, loadWipe, wipeNoted } from "./wipe-mark";

/** What `useStore()` gives: the tab's snapshot and its actions. */
export type LocalStoreHandle = TabSnapshot & {
  /** Runs a command in the leader tab's store; rejects with `NoLeaderError` when not applied (no leader, not ready), `LeaderLostError` when the leader went away without answering (maybe applied). */
  run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): Promise<CommandOutcome<ResultOf<T>>>;
  /** Unlocks with the data key, remembered on this browser or not; `startAgain` as `TabStore.unlock` says. */
  unlock(key: DataKey, options: UnlockOptions): Promise<void>;
  /** The key rotation's switch: the store starts again under the new key, in place (no reload). */
  switchKey(
    key: DataKey,
    seed: StoreSeed | null,
    options: { remember: boolean },
  ): Promise<void>;
  /** The data key as this browser keeps it, or null: for the backup and new words. */
  dataKey(): Promise<DataKey | null>;
  /** All this browser's store holds, for a new key (the leader's `LocalStore.carried`). */
  carried(): Promise<CarriedRows>;
  /** The rows this browser can't read, as they are (`LocalStore.quarantined`), for the backup. */
  quarantined(): Promise<QuarantinedRow[]>;
  /** The relay's date is right (`SyncStatus.doubtedDate`): the clock follows it. */
  confirmDate(): Promise<void>;
  /** A sync now, waited for; resolves with the changes still unsent. */
  pushNow(): Promise<number>;
  /** The key this browser holds for the Pocket, as the relay knows it, or null. */
  heldKey(): Promise<HeldKey | null>;
  /** This browser's own changes pushed past the home's pull position back among the unsent ones (local-only's turn-off); resolves with the outbox's size. */
  keepOwnUnsent(home: { pulledSeq: number }): Promise<number>;
  /** The records no relay has yet (the outbox's), for their plain export. */
  unsentRecords(): Promise<LocalRecord[]>;
  /** A sync now (pull to refresh, _Réessayer_). */
  syncNow(): void;
  /** After `failed`: tries to open the store again. */
  retry(): void;
  /** Sign-out and deletion: closes this tab's store, then deletes this browser's copy of the Pocket and its key. */
  wipe(): Promise<void>;
};

const OPENING: TabSnapshot = {
  phase: "opening",
  role: "follower",
  state: null,
  version: 0,
  sync: null,
  notes: [],
  error: null,
  clockOffsetMs: 0,
};

/** A session that has no device yet: nothing to open until keys-ux registers one. */
const LOCKED: TabSnapshot = { ...OPENING, phase: "locked" };

const noSubscription = () => () => {};

type ContextValue = {
  tab: TabStore | null;
  pocketId?: Id | null;
  deviceId?: Id | null;
  pinnedToday?: IsoDate | null;
};

const Context = createContext<ContextValue | null>(null);

export type LocalStoreProviderProps = {
  /** The session's Pocket; null while the session is still on its way (`opening`). */
  pocketId: Id | null;
  /** The session's device; null before it has registered one (the store stays `locked`). */
  deviceId: Id | null;
  /** `pageDevKey()` (server): POCKET_DEV_KEY outside production, else null. */
  devKey?: string | null;
  /** `todayOverride()` (server): the E2E suite's pinned today, else null. */
  pinnedToday?: IsoDate | null;
  children: ReactNode;
};

let relayClient: { client: ApiClient; dated: DatedFetch } | null = null;

/**
 * The leader's relay client: `@/lib/api`'s client (offline tracking, the
 * sign-in on a 401) that also keeps the relay's last `Date`, for the sync
 * runner's clock check (R5). Made on first use, in the browser.
 */
function relay(): { client: ApiClient; dated: DatedFetch } {
  if (relayClient) return relayClient;
  const dated = datedFetch(pageFetch());
  relayClient = {
    client: createApiClient({
      baseUrl: "",
      fetch: dated.fetch,
      getIdentity: openIdentity,
    }),
    dated,
  };
  return relayClient;
}

export function LocalStoreProvider({
  pocketId,
  deviceId,
  devKey = null,
  pinnedToday = null,
  children,
}: LocalStoreProviderProps) {
  const [tab, setTab] = useState<TabStore | null>(null);
  // A sign-out a closed tab left in its middle ends here, on whatever page
  // opens next and before any store does.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let live = true;
    const left = finishWipe();
    if (!left) setSettled(true);
    else void left.then(() => live && setSettled(true));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!settled || pocketId === null || deviceId === null) return;
    // There for a sign-out later, whatever the network is then.
    void loadWipe().catch(() => {});
    const started = TabStore.start({
      pocketId,
      deviceId,
      devKey,
      pinnedToday,
      client: relay().client,
      lastServerDate: relay().dated.last,
      monoNow: () => performance.now(),
      // A new Pocket's first envelope not on the relay (or refused): no push.
      holdPush: () => browserPushHeld(pocketId),
      onEnd: leaveBudget,
    });
    // Every call names this store's Pocket and device; the first answer that
    // is another's closes it.
    const unname = nameOpenStore({ pocketId, deviceId }, () =>
      started.end("wrongPocket"),
    );
    // A tab the channel's message didn't reach hears the note go.
    const heard = (event: StorageEvent) => {
      const why = noteChanged(event, pocketId);
      if (why) started.end(why);
    };
    window.addEventListener("storage", heard);
    setTab(started);
    return () => {
      window.removeEventListener("storage", heard);
      unname();
      setTab(null);
      void started.close();
    };
  }, [settled, pocketId, deviceId, devKey, pinnedToday]);
  const value = useMemo(
    () => ({ tab, pocketId, deviceId, pinnedToday }),
    [tab, pocketId, deviceId, pinnedToday],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * Who the host opens the store for, the session's Pocket and device, with
 * the server's per-request values (read at request time, never baked into
 * the prerendered shell).
 */
type Identity = {
  pocketId: Id;
  deviceId: Id | null;
  devKey?: string | null;
  pinnedToday?: IsoDate | null;
};

/**
 * The identity the host keeps: the one it has when nothing changed, so a
 * gate mounted again (setup ↔ the app) leaves the tab's store open.
 */
export function keepIdentity(now: Identity | null, next: Identity): Identity {
  return now?.pocketId === next.pocketId &&
    now.deviceId === next.deviceId &&
    (now.devKey ?? null) === (next.devKey ?? null) &&
    (now.pinnedToday ?? null) === (next.pinnedToday ?? null)
    ? now
    : next;
}

const SetIdentity = createContext<((identity: Identity) => void) | null>(null);

/**
 * The tab's one store, in the root layout: above every page, Add's dialog
 * and Premiers pas alike, rendered at once (the shell waits for nothing),
 * so moving between /setup and the app or between segments never reopens
 * it. The session's Pocket and device arrive later, from the keys gate
 * inside the page's Suspense (`LocalStoreIdentity`, once this browser is a
 * registered device); until then the store reads `opening`. Add's dialog
 * stays outside the page's Suspense: inside it, a soft navigation to /add
 * waits on that boundary and holds back every update meanwhile.
 */
export function LocalStoreHost({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const set = useMemo(
    () => (next: Identity) => setIdentity((now) => keepIdentity(now, next)),
    [],
  );
  return (
    <SetIdentity.Provider value={set}>
      <LocalStoreProvider
        pocketId={identity?.pocketId ?? null}
        deviceId={identity?.deviceId ?? null}
        devKey={identity?.devKey ?? null}
        pinnedToday={identity?.pinnedToday ?? null}
      >
        <StoreMarker />
        {children}
      </LocalStoreProvider>
    </SetIdentity.Provider>
  );
}

/**
 * The store's state for the E2E suite, on every page: a spec waits for its
 * writes to reach the relay (`data-local-synced-at`), and checks that a
 * navigation kept the tab's store (`data-local-tab`).
 */
function StoreMarker() {
  const tab = useContext(Context)?.tab ?? null;
  const store = useStore();
  return (
    <span
      hidden
      data-local-store={store.phase}
      data-local-sync={store.sync?.state ?? ""}
      data-local-synced-at={store.sync?.lastSyncedAt ?? ""}
      data-local-tab={tab?.tabId ?? ""}
    />
  );
}

/** Hands the session's Pocket and device to the `LocalStoreHost` above; renders nothing. */
export function LocalStoreIdentity({
  pocketId,
  deviceId,
  devKey = null,
  pinnedToday = null,
}: Identity) {
  const set = useContext(SetIdentity);
  if (!set) {
    throw new Error("LocalStoreIdentity: render inside a LocalStoreHost");
  }
  useEffect(
    () => set({ pocketId, deviceId, devKey, pinnedToday }),
    [set, pocketId, deviceId, devKey, pinnedToday],
  );
  return null;
}

/** This tab's store. Throws outside a `LocalStoreProvider`. */
export function useStore(): LocalStoreHandle {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useStore: render inside a LocalStoreProvider");
  }
  return useHandle(context);
}

/**
 * This tab's store, or null outside a provider (a component test rendering
 * one screen): a write is then refused when used, rather than the screen
 * failing to render.
 */
export function useOptionalStore(): LocalStoreHandle | null {
  const context = useContext(Context);
  const handle = useHandle(context ?? NO_STORE);
  return context ? handle : null;
}

const NO_STORE: ContextValue = { tab: null };

/** Read the record revision at command completion without subscribing a
 * write-only control to every change of the store. */
export function useRecordRevision() {
  const tab = useContext(Context)?.tab;
  return useMemo(() => () => tab?.snapshot.version, [tab]);
}

/** The store's actions, without its snapshot: stable while the tab is. */
type StoreActions = Omit<LocalStoreHandle, keyof TabSnapshot>;

function useActions(context: ContextValue): StoreActions {
  const { tab, pocketId } = context;
  return useMemo(
    () => ({
      run: <T extends CommandType>(
        command: Extract<CommandInput, { type: T }>,
      ): Promise<CommandOutcome<ResultOf<T>>> =>
        tab
          ? tab.run(command).then((outcome) => {
              void budgetUsed(pocketId ?? undefined);
              return outcome;
            })
          : Promise.reject(new NoLeaderError()),
      unlock: (key: DataKey, options: UnlockOptions) =>
        tab ? tab.unlock(key, options) : Promise.reject(new NoLeaderError()),
      switchKey: (
        key: DataKey,
        seed: StoreSeed | null,
        options: { remember: boolean },
      ) =>
        tab
          ? tab.switchKey(key, seed, options)
          : Promise.reject(new NoLeaderError()),
      dataKey: () => (tab ? tab.dataKey() : Promise.resolve(null)),
      carried: () =>
        tab ? tab.carried() : Promise.reject(new NoLeaderError()),
      quarantined: () =>
        tab ? tab.quarantined() : Promise.reject(new NoLeaderError()),
      confirmDate: () =>
        tab ? tab.confirmDate() : Promise.reject(new NoLeaderError()),
      pushNow: () =>
        tab ? tab.pushNow() : Promise.reject(new NoLeaderError()),
      heldKey: () => (tab ? tab.heldKey() : Promise.resolve(null)),
      keepOwnUnsent: (home: { pulledSeq: number }) =>
        tab ? tab.keepOwnUnsent(home) : Promise.reject(new NoLeaderError()),
      unsentRecords: () =>
        tab ? tab.unsentRecords() : Promise.reject(new NoLeaderError()),
      syncNow: () => tab?.syncNow(),
      retry: () => tab?.retry(),
      wipe: () => wipeTab(tab, pocketId),
    }),
    [tab, pocketId],
  );
}

/** The snapshot a context reads before its tab answers. */
const idleOf = (context: ContextValue): TabSnapshot =>
  context.pocketId != null && context.deviceId === null ? LOCKED : OPENING;

function useHandle(context: ContextValue): LocalStoreHandle {
  const { tab } = context;
  const idle = idleOf(context);
  const snapshot = useSyncExternalStore(
    tab ? (listener) => tab.subscribe(listener) : noSubscription,
    () => tab?.snapshot ?? idle,
    () => idle,
  );
  const actions = useActions(context);
  return useMemo(() => ({ ...snapshot, ...actions }), [snapshot, actions]);
}

/**
 * The store's actions alone (`run`, `syncNow`, `retry`…), stable across
 * syncs: a screen that only writes isn't rendered again when the sync
 * status moves (Phase 7, sync-pass). Throws outside a `LocalStoreProvider`.
 */
export function useStoreActions(): StoreActions {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useStoreActions: render inside a LocalStoreProvider");
  }
  return useActions(context);
}

/**
 * One value read from the tab's snapshot, the component rendered again only
 * when it changes (`Object.is`): `select` returns a primitive or an object
 * the snapshot keeps (its `state`), never a new one.
 */
export function useStoreSelect<T>(select: (snapshot: TabSnapshot) => T): T {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useStoreSelect: render inside a LocalStoreProvider");
  }
  const { tab } = context;
  const idle = idleOf(context);
  return useSyncExternalStore(
    tab ? (listener) => tab.subscribe(listener) : noSubscription,
    () => select(tab?.snapshot ?? idle),
    () => select(idle),
  );
}

/**
 * `useStoreActions` outside a provider too: null there (a component test
 * rendering one screen), as `useOptionalStore`. Reads no snapshot, so a
 * screen that only writes isn't rendered again by a sync.
 */
export function useOptionalStoreActions(): StoreActions | null {
  const context = useContext(Context);
  const actions = useActions(context ?? NO_STORE);
  return context ? actions : null;
}

/**
 * `useStoreSelect` outside a provider too: `select` gets null there, as
 * `useOptionalStore` answers. The same rule: a primitive, or an object the
 * snapshot keeps (its `state`, read with its `version`).
 */
export function useOptionalStoreSelect<T>(
  select: (snapshot: TabSnapshot | null) => T,
): T {
  const context = useContext(Context);
  const tab = context?.tab ?? null;
  const idle = context ? idleOf(context) : null;
  return useSyncExternalStore(
    tab ? (listener) => tab.subscribe(listener) : noSubscription,
    () => select(tab?.snapshot ?? idle),
    () => select(idle),
  );
}

export type WipeOptions = {
  /** The last edit the typed confirmation covered (`outboxRevision`); a later one keeps the store. */
  through?: number;
  /** The person asked for the copy itself to go: a turn-off still being checked doesn't keep it. */
  confirmed?: boolean;
};

/**
 * This browser's one way out of a Pocket (sign-out, deletion): the other tabs
 * are told and close theirs, this tab keeps nothing more, then its copy, key
 * and words go. Rejects when something is still here; it can be asked again.
 */
async function wipeTab(
  tab: TabStore | null,
  pocketId: Id | null | undefined,
  { through, confirmed = false }: WipeOptions = {},
): Promise<void> {
  if (!pocketId) return tab?.close();
  if (!confirmed) requireKept(pocketId);
  // One message, by the channel; the note's removal reaches a tab that
  // missed it (`noteChanged`).
  if (tab) tab.signOut();
  else tellSignedOut(pocketId);
  pageSession.end(pocketId);
  forgetHere();
  await wipeNoted({ pocketId, through, confirmed }, async () => tab?.close());
}

/** The server's pinned today (E2E), as the keys gate handed it; else null. */
export function usePinnedToday(): IsoDate | null {
  return useContext(Context)?.pinnedToday ?? null;
}

/**
 * Today for the screens and their bundles: the server's pinned today (E2E),
 * else today in Paris at the store's corrected clock (the wall clock plus
 * the relay's offset), as the store's commands read it: a browser set to
 * 2030 defaults Add's date, and every date a screen offers, to the relay's
 * day, not to a date its commands refuse (R4, C-3).
 */
export function useToday(): IsoDate {
  const pinned = usePinnedToday();
  const offset = useClockOffset();
  return pinned ?? todayIn(POCKET_TIME_ZONE, new Date(Date.now() + offset));
}

/**
 * The store's clock correction, ms (`TabSnapshot.clockOffsetMs`): a screen
 * that keeps a moment (`now`) adds it to the wall clock. 0 outside a store
 * and until a sync has read the relay's `Date`.
 */
export function useClockOffset(): number {
  return useOptionalStoreSelect((s) => s?.clockOffsetMs ?? 0);
}

/**
 * A view over the store (`views/*Bundle`), recomputed when the records
 * change or a value in `deps` does; null until the store is ready.
 */
export function useBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T | null {
  // The records and their change count only: a sync status change
  // (_envoi…_, a pull's progress) renders nothing again (sync-pass).
  const state = useStoreSelect((s) => s.state);
  const version = useStoreSelect((s) => s.version);
  // `bundle` is a new closure each render: `deps` names what it reads.
  // biome-ignore lint/correctness/useExhaustiveDependencies: version and deps stand for bundle's inputs
  return useMemo(
    () => (state ? bundle(state) : null),
    [state, version, ...deps],
  );
}

/**
 * `wipe()` of this tab's store, or nothing outside a provider (a dialog
 * rendered on its own): sign-out and deletion call it either way.
 */
export function useLocalWipe(): (options?: WipeOptions) => Promise<void> {
  const context = useContext(Context);
  const tab = context?.tab ?? null;
  const pocketId = context?.pocketId;
  return useMemo(
    () => (options?: WipeOptions) => wipeTab(tab, pocketId, options),
    [tab, pocketId],
  );
}

/** The Pocket owned by this store, once the session has handed it over. */
export function useLocalPocketId(): Id | null {
  return useContext(Context)?.pocketId ?? null;
}

/**
 * Whether `useLocalUnsent` counts this session's Pocket yet: always outside
 * a provider (nothing to count), else once the gate has handed the
 * session's Pocket and its tab has started (a session without a device
 * starts none). Before that, a count reads 0 for a Pocket whose outbox
 * holds changes, and sends none: the sign-out dialog waits instead.
 */
export function useLocalUnsentKnown(): boolean {
  const context = useContext(Context);
  if (!context) return true;
  if (context.pocketId == null) return false;
  return context.tab !== null || context.deviceId == null;
}

/**
 * How many changes this browser hasn't sent (its store's outbox), read
 * fresh each call; 0 outside a provider or before the session's Pocket is
 * known (nothing to wipe either). With `push` (online), unsent changes are
 * sent first through the leader tab and only what is left is counted
 * (`unsentAfterPush`). The sign-out dialog asks before losing them.
 */
export function useLocalUnsent(): (options?: {
  push?: boolean;
}) => Promise<number> {
  const context = useContext(Context);
  const pocketId = context?.pocketId;
  const tab = context?.tab ?? null;
  return useMemo(
    () =>
      async ({ push = false } = {}) => {
        if (!pocketId) return 0;
        requireKept(pocketId);
        const { unsentAfterPush, unsentInBrowser } = await loadWipe();
        const unsent = await unsentAfterPush({
          count: () => unsentInBrowser(pocketId),
          push: push && tab ? () => tab.pushNow() : undefined,
        });
        requireKept(pocketId);
        return unsent;
      },
    [pocketId, tab],
  );
}
