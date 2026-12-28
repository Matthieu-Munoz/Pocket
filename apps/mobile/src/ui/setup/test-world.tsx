// Test only: setup's steps over a real local store, one of whose writes can
// be lost, before or after it is stored. Imported by *.test.ts(x) files only.
import {
  budgetMonthOf,
  type Cents,
  type CommandInput,
  type Id,
  type IsoDate,
  newId,
} from "@pocket/shared";
import { type ReactNode, useSyncExternalStore } from "react";
import { live } from "@/test/live-render";
import { localDataOf } from "@/ui/home/local-data";
import { emptyStore } from "@/ui/home/test-store";
import { type CommandRunner, createLocalApi, runOn } from "@/ui/plan/local-api";
import { buildPlanContext } from "@/ui/plan/plan-data";
import type { SetupContextValue } from "./frame";
import type { SetupPhaseStep } from "./steps";

export const TODAY = "2026-12-10" as IsoDate;

export async function setupWorld() {
  const { store } = await emptyStore(TODAY);
  await runOn(store, { type: "settings.startDay", body: { startDay: 5 } });
  let left = Number.POSITIVE_INFINITY;
  let kept = false;
  let version = 0;
  const shown = new Set<() => void>();
  const ran: CommandInput[] = [];
  const runner = {
    get state() {
      return store.state;
    },
    run: async (command: CommandInput, options?: object) => {
      left--;
      if (left === 0 && !kept) throw new Error("down");
      ran.push(command);
      const outcome = await store.run(command, options);
      version++;
      for (const show of shown) show();
      if (left === 0) throw new Error("down");
      return outcome;
    },
  } as unknown as CommandRunner;
  const api = createLocalApi(() => runner);
  const run = (command: CommandInput) => runOn(runner, command);
  return {
    store: runner,
    api,
    run,
    /** The commands asked for, in order. */
    ran,
    state: () => store.state,
    accounts: async () => (await api.accountsList()).accounts,
    lines: () => store.state.all("line"),
    defaultId: () => store.state.all("settings")[0]?.defaultAccountId ?? null,
    /** An expense on an account, as Home's + stores one. */
    spend: (accountId: Id, amount: number, lineId?: Id) =>
      run({
        type: "transaction.upsert",
        id: newId(),
        body: {
          type: "expense",
          amount: amount as Cents,
          accountId,
          date: TODAY,
          ...(lineId && { lineId }),
        },
      }),
    /** The n-th write from now is lost. */
    failAt: (n: number, stored = false) => {
      left = n;
      kept = stored;
    },
    heal: () => {
      left = Number.POSITIVE_INFINITY;
    },
    /** What the screen gives a step (`useSetup`), as the store changes. */
    useValue: (step: SetupPhaseStep): SetupContextValue => {
      useSyncExternalStore(
        (show) => {
          shown.add(show);
          return () => shown.delete(show);
        },
        () => version,
        () => version,
      );
      const data = localDataOf(store.state, TODAY, `${TODAY}T10:00:00.000Z`);
      const { rules } = data;
      return {
        step,
        data,
        today: TODAY,
        rules,
        current: budgetMonthOf(TODAY, rules),
        ctx: {
          ...buildPlanContext({ ...data, setupDone: false }, TODAY),
          rules,
          accounts: data.accounts,
        },
        help: "",
        restart: false,
      };
    },
  };
}
export type SetupWorld = Awaited<ReturnType<typeof setupWorld>>;

/** A step given what the screen gives it, by the provider the test imported. */
export function InSetup({
  world,
  step,
  Provider,
  children,
}: {
  world: SetupWorld;
  step: SetupPhaseStep;
  Provider: (props: {
    value: SetupContextValue;
    children: ReactNode;
  }) => ReactNode;
  children: ReactNode;
}) {
  return <Provider value={world.useValue(step)}>{children}</Provider>;
}

/** Lets a press's writes, one after the other, reach the store and the screen. */
export const settle = () =>
  live(async () => {
    for (let i = 0; i < 40; i++) await new Promise((done) => setTimeout(done));
  });
