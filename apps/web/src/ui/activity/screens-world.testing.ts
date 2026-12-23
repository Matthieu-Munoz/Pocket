// The example world on a store kept in the page, in place of `@/local/react`
// (screens-harness.testing.ts): the real commands, no database, no relay.
import { type Command, type Id, newId, runCommand } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import {
  fixtureRecord,
  recordsFromWorld,
  stateFromRecords,
} from "@pocket/shared/fixtures/state-from-world";
import { useMemo, useSyncExternalStore } from "react";

export const today = "2026-12-10";
/** What a test sets: how long a write takes, whether it is refused, held. */
const control = { delay: 5, refuse: false, writes: [] as string[] };
let held: Promise<void> | null = null;

let world = { ...exampleWorld };
const extra = Number(new URLSearchParams(location.search).get("extra") ?? 0);
const model = exampleWorld.transactions?.find(
  (t) => t.type === "expense" && t.lineId && !t.deletedAt,
);
if (extra && model)
  world = {
    ...world,
    transactions: [
      ...(world.transactions ?? []),
      ...Array.from({ length: extra }, (_, i) => ({
        ...model,
        id: newId() as Id,
        lineId: null,
        name: `Extra ${i}`,
        amount: 100 + i,
        date: `2026-12-${String(5 + (i % 6)).padStart(2, "0")}`,
      })),
    ] as typeof world.transactions,
  };
let records = recordsFromWorld(world);
let state = stateFromRecords(records);
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const get = () => state;

function apply(command: Command) {
  const out = runCommand(state, command, {
    today,
    now: new Date(
      Date.parse("2026-12-10T10:00:00Z") + performance.now(),
    ).toISOString(),
    deviceId: "01939a00-0000-7000-8000-00000000d002" as Id,
    newId,
  } as never);
  if ("error" in out) return out;
  records = [
    ...records,
    ...out.writes.flatMap((w) =>
      w.data ? [fixtureRecord(w.kind, w.data as never)] : [],
    ),
  ];
  state = stateFromRecords(records);
  for (const f of subs) f();
  return out;
}

const store = {
  async run(command: Command) {
    control.writes.push(command.type);
    await new Promise((done) => setTimeout(done, control.delay));
    await held;
    if (control.refuse) return { error: "conflict", message: "Refus de test" };
    return apply(command);
  },
  syncNow() {},
};
Object.assign(window, {
  control,
  hold() {
    held = new Promise((done) => {
      Object.assign(window, {
        release: () => {
          held = null;
          done();
        },
      });
    });
  },
});

const ready = () => ({ phase: "ready", sync: {}, state, ...store });
export const useRecordRevision = () => () => records.length;
export const useBundle = <T>(f: (s: typeof state) => T, deps: unknown[]): T => {
  const now = useSyncExternalStore(sub, get);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the caller's own, as in local/react
  return useMemo(() => f(now), [now, ...deps]);
};
export const useToday = () => today;
export const useStoreActions = () => store;
export const useStore = ready;
export const useStoreSelect = (f: (s: ReturnType<typeof ready>) => unknown) =>
  f(ready());
export const useOptionalStoreActions = () => store;
export const useOptionalStore = ready;
export const useOptionalStoreSelect = useStoreSelect;
export const usePinnedToday = () => today;
// The rest of `@/local`, which re-exports the module this one stands in for.
const inside = ({ children }: { children?: unknown }) => children;
export const LocalStoreHost = inside;
export const LocalStoreIdentity = inside;
export const LocalStoreProvider = inside;
