// Tests only: Plan as it runs, in Chromium (plan-motion.wiring.test.ts). It
// stands in for `./local-data` (the example world in memory, where a write is
// the person's own and `sync` another device's) and for `next/navigation`
// (the browser's own history, so Back is a real traversal).
import type {
  CommandInput,
  CommandOutcome,
  CommandType,
  IsoDate,
  IsoDateTime,
  LocalState,
  ResultOf,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import {
  type DependencyList,
  startTransition,
  useMemo,
  useSyncExternalStore,
} from "react";
import { ownChange } from "@/ui/pocket/own-change";

const TODAY = "2026-12-10" as IsoDate;
const store = new TestStore(exampleWorld, TODAY);
let state: LocalState = store.state;
let clock = Date.parse(store.ctx.now);
const readers = new Set<() => void>();
const subscribe = (reader: () => void) => {
  readers.add(reader);
  return () => void readers.delete(reader);
};

type Done<T extends CommandType> = Exclude<
  CommandOutcome<ResultOf<T>>,
  { error: unknown }
>;

function write<T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
): Done<T> {
  // Each write a second after the last, so a row's `updatedAt` always changes.
  clock += 1000;
  store.at(TODAY, new Date(clock).toISOString() as IsoDateTime);
  const outcome = store.run(command);
  if ("error" in outcome) throw new Error(outcome.message);
  state = store.state;
  for (const reader of readers) reader();
  return outcome as Done<T>;
}

/** Another device's change, as a sync brings it. */
export const sync = (command: CommandInput) => void write(command as never);

/** A line's id by its name, for a test's commands. */
export const idOf = (name: string) =>
  state.all("line").find((line) => line.name === name)?.id;

export const lineOf = (name: string) =>
  state.all("line").find((line) => line.name === name);

export type Run = <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => Promise<ResultOf<T>>;

const send = <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
): Promise<Done<T>> =>
  ownChange(async () => {
    // `window.slow`: a write that takes its time; `window.refuse`: refused.
    const { slow } = window as { slow?: number };
    await (slow && new Promise((done) => setTimeout(done, slow)));
    if ((window as { refuse?: boolean }).refuse) throw new Error("refused");
    return write<T>(command);
  });
const run: Run = async (command) => (await send(command)).result as never;

/** Copies of a line, so its group is long enough to fold. */
export const copies = (name: string, count: number) => {
  const line = state.all("line").find((l) => l.name === name);
  if (!line) throw new Error(name);
  for (let i = 1; i <= count; i++) {
    const {
      id: _i,
      createdAt: _c,
      updatedAt: _u,
      archivedAt: _a,
      ...body
    } = line;
    sync({ type: "line.create", body: { ...body, name: `${name} ${i}` } });
  }
};

/** The person swaps two lines of a group, as _Monter_ does. */
export const move = (a: string, b: string) => {
  const [one, two] = [a, b].map((name) =>
    state.all("line").find((line) => line.name === name),
  );
  if (!one || !two) throw new Error("no such lines");
  return ownChange(async () => {
    await Promise.resolve();
    write({
      type: "line.patch",
      id: one.id,
      body: { sortOrder: two.sortOrder },
    });
    write({
      type: "line.patch",
      id: two.id,
      body: { sortOrder: one.sortOrder },
    });
  });
};

export const useRun = () => run;
export const useSend = () => send;
const writer = { run, state: () => state };
export const useStoreWriter = () => writer;
export const useLoadedState = () =>
  useSyncExternalStore(subscribe, () => state);
export const useFirstPullDone = () => true;
export const useLocalToday = () => TODAY;
export function useLoadedBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T {
  const now = useLoadedState();
  // biome-ignore lint/correctness/useExhaustiveDependencies: deps stand for bundle's inputs
  return useMemo(() => bundle(now), [now, ...deps]);
}

// ---- next/navigation ----

const moves = new Set<() => void>();
const moved = () =>
  startTransition(() => {
    for (const move of moves) move();
  });
if (typeof window !== "undefined") window.addEventListener("popstate", moved);
const router = {
  push(to: string) {
    window.history.pushState(null, "", to);
    moved();
  },
  replace(to: string) {
    window.history.replaceState(null, "", to);
    moved();
  },
  prefetch() {},
  refresh() {},
  back: () => window.history.back(),
};
export const useRouter = () => router;
export const onNavigation = (move: () => void) => {
  moves.add(move);
  return () => void moves.delete(move);
};
export const usePathname = () => "/plan";
export const useSearchParams = () => new URLSearchParams(location.search);
export const useSelectedLayoutSegments = () => ["plan"];
