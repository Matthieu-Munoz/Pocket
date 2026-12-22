// The screens' writes on the local store (plan, Task WT1). A command answers
// `{ result }` or `{ error, message }`; the screens were written against the
// API client, which throws `ApiError`. `runOrThrow` throws a refusal the same
// way (its status, code and French message), so a screen keeps its error
// handling, and `localApi` gives the API's call shapes over commands.
import {
  type ApiClient,
  ApiError,
  type CommandInput,
  type CommandType,
  ERROR_MESSAGES,
  ERROR_STATUS,
  type IsoDate,
  type ResultOf,
} from "@pocket/shared";
import { useEffect, useMemo, useRef } from "react";
import {
  type LocalStoreHandle,
  useStoreActions,
  useStoreSelect,
} from "./react";
import { NoLeaderError } from "./tabs";

export type CommandRunner = Pick<LocalStoreHandle, "run">;

/**
 * Runs `command` and returns its result; a refusal throws as the API's
 * error did (never "may have landed"). A command no tab could take
 * (`NoLeaderError`) is not applied: it throws a 409 too. A leader that left
 * before answering (`LeaderLostError`) is rethrown: it may have applied it.
 */
export async function runOrThrow<T extends CommandType>(
  store: CommandRunner,
  command: Extract<CommandInput, { type: T }>,
): Promise<ResultOf<T>> {
  let outcome: Awaited<ReturnType<CommandRunner["run"]>>;
  try {
    outcome = await store.run(command);
  } catch (error) {
    if (error instanceof NoLeaderError) {
      throw new ApiError(409, "conflict", ERROR_MESSAGES.server);
    }
    throw error;
  }
  if ("error" in outcome) {
    throw new ApiError(
      ERROR_STATUS[outcome.error],
      outcome.error,
      outcome.message,
    );
  }
  return outcome.result as ResultOf<T>;
}

/** The API's writes this lane's screens make, as commands on the store. */
export type LocalApi = Pick<
  ApiClient,
  | "transactionsUpsert"
  | "transactionsDelete"
  | "transactionsRestore"
  | "lineOverridesPut"
  | "lineOverridesDelete"
  | "dueValidate"
  | "dueSkip"
  | "planMove"
>;

export function localApi(store: CommandRunner): LocalApi {
  return {
    transactionsUpsert: ({ params, body }) =>
      runOrThrow(store, {
        type: "transaction.upsert",
        id: params.id as never,
        body,
      }),
    transactionsDelete: ({ params }) =>
      runOrThrow(store, { type: "transaction.delete", id: params.id as never }),
    transactionsRestore: ({ params }) =>
      runOrThrow(store, {
        type: "transaction.restore",
        id: params.id as never,
      }),
    lineOverridesPut: ({ params, body }) =>
      runOrThrow(store, {
        type: "lineOverride.put",
        lineId: params.id as never,
        month: params.month as never,
        body,
      }),
    lineOverridesDelete: ({ params }) =>
      runOrThrow(store, {
        type: "lineOverride.delete",
        lineId: params.id as never,
        month: params.month as never,
      }),
    dueValidate: ({ body }) =>
      runOrThrow(store, { type: "due.validate", pendingOnly: true, body }),
    dueSkip: ({ body }) =>
      runOrThrow(store, { type: "due.skip", pendingOnly: true, body }),
    planMove: ({ body }) => runOrThrow(store, { type: "plan.move", body }),
  };
}

/** `localApi` over this tab's store, for a screen. */
export function useLocalApi(): LocalApi {
  // The actions only: the writes stay the same object across syncs.
  const { run } = useStoreActions();
  return useMemo(() => localApi({ run }), [run]);
}

/**
 * Logs the automatic entries due by today once the store is ready
 * (`automatic.materialize`, what the services' summary read did first):
 * repeatable, and a device's materialization merges with another's.
 */
export function useAutomaticEntries(today?: IsoDate): void {
  const actions = useStoreActions();
  const run = useRef(actions.run);
  run.current = actions.run;
  // A partial pull can withhold an automatic payment even after this copy
  // has been ready for days. Resume when the missing rows arrive, without
  // making every routine sync trigger another pass.
  const ready = useStoreSelect(
    (s) => s.phase === "ready" && !s.sync?.pullIncomplete,
  );
  const received = useStoreSelect((s) => s.sync?.receivedPlanVersion);
  // A line and its custom amounts may arrive in different *completed*
  // pulls. A later one releases only the entries still waiting for keys.
  const waiting = useStoreSelect((s) => {
    const state = s.state;
    return state
      ?.all("line")
      .filter((line) =>
        line.instalmentOverrideIds?.some(
          (id) => !state.record("lineOverride", id),
        ),
      )
      .map((line) => line.id)
      .join(",");
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: New plans and days can both add due entries
  useEffect(() => {
    if (!ready) return;
    run
      .current({ type: "automatic.materialize" })
      // Then the icon move (D16.36): nothing to write once it has run.
      .then(() => run.current({ type: "icons.move" }))
      .catch(() => undefined);
  }, [ready, today, waiting, received]);
}
