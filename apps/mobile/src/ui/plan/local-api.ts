// Plan's, setup's and Comptes' writes as commands on the local store
// (local-first plan, Task RMP1; design §5.3): each call the screens made to
// the API runs the matching command instead, so it works offline, shows at
// once, and goes to the relay with the next sync. The calls keep the
// routes' names, arguments and answers (a command answers what its route
// answered), and a refusal throws the `ApiError` the route would have
// thrown, with the same French message, so the screens' error handling is
// unchanged. The list calls read the store.
import {
  type ApiClient,
  ApiError,
  type CommandErrorCode,
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  ERROR_MESSAGES,
  type LocalState,
  listAccountsOf,
  listGroupsOf,
  listLinesOf,
  listPotsOf,
  type MonthBegin,
  type MonthKey,
  planRestoreOf,
  type ResultOf,
} from "@pocket/shared";
import { noteOwnChange } from "../own-change";
import { planCopyOf } from "./state-copy";

/** What the local API needs of the store (`LocalStore`; tests pass a fake). */
export type CommandRunner = {
  readonly state: LocalState;
  run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
    options?: {
      /** In its turn, before the command reads the store. */
      beforeRun?: () => undefined;
      /** Just before the screens are told of the write; never when refused. */
      beforeEmit?: () => void;
    },
  ): Promise<CommandOutcome<ResultOf<T>>>;
};

/** The HTTP status each refusal had as a route's answer. */
const STATUS: Record<CommandErrorCode, number> = {
  invalid: 400,
  not_found: 404,
  conflict: 409,
};

/** What a write answers for its snackbar's _Annuler_. */
export type Undo = () => Promise<void>;

/** Runs the command, or throws its refusal as the route's `ApiError`. */
async function outcomeOn<T extends CommandType>(
  runner: CommandRunner | null,
  command: Extract<CommandInput, { type: T }>,
  beforeRun?: (state: LocalState) => void,
) {
  // The screens that write show only once the store is open.
  if (!runner) throw new ApiError(400, "invalid", ERROR_MESSAGES.invalid);
  const outcome = await runner.run<T>(command, {
    ...(beforeRun && {
      beforeRun: () => {
        beforeRun(runner.state);
        return undefined;
      },
    }),
    beforeEmit: noteOwnChange,
  });
  if ("error" in outcome)
    throw new ApiError(STATUS[outcome.error], outcome.error, outcome.message);
  return outcome;
}

/**
 * Runs a command the person asked for (its change is their own, so the
 * screens may move it); its result, or the refusal as the route's `ApiError`.
 */
export async function runOn<T extends CommandType>(
  runner: CommandRunner | null,
  command: Extract<CommandInput, { type: T }>,
): Promise<ResultOf<T>> {
  return (await outcomeOn<T>(runner, command)).result;
}

type OverrideGuard = Pick<
  Extract<CommandInput, { type: "lineOverride.put" }>,
  "expected" | "requireOpen"
>;

type Args<K extends keyof ApiClient> = Parameters<ApiClient[K]>[0];

/** The API calls Plan, setup and Comptes make, over the local store. */
export function createLocalApi(source: () => CommandRunner | null) {
  const run = <T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ) => runOn<T>(source(), command);
  const state = (): LocalState => {
    const runner = source();
    if (!runner) throw new ApiError(400, "invalid", ERROR_MESSAGES.invalid);
    return runner.state;
  };
  return {
    /**
     * Runs a plan write; its _Annuler_ puts back all it wrote as it was, dates
     * included, or is refused once any of it has changed (`plan.restore`).
     */
    undoably: async <T extends CommandType>(
      command: Extract<CommandInput, { type: T }>,
    ): Promise<Undo> => {
      let before: LocalState | undefined;
      const { writes } = await outcomeOn<T>(source(), command, (now) => {
        before = planCopyOf(now);
      });
      const restore = before && planRestoreOf(before, writes);
      return async () => {
        if (restore) await run<"plan.restore">(restore);
      };
    },

    // settings and setup
    settingsPatch: (a: Args<"settingsPatch">) =>
      run<"settings.patch">({ type: "settings.patch", body: a.body }),
    settingsStartDay: (a: Args<"settingsStartDay">) =>
      run<"settings.startDay">({ type: "settings.startDay", body: a.body }),
    setupPatch: (a: Args<"setupPatch">) =>
      run<"setup.patch">({ type: "setup.patch", body: a.body }),
    /** _Commencer_ and _Repartir d’aujourd’hui_. No route had it. */
    monthBegin: (a: { body: MonthBegin }) =>
      run<"month.begin">({ type: "month.begin", body: a.body }),
    /** _Annuler_ after a restart. */
    monthUndoRestart: () =>
      run<"month.undoRestart">({ type: "month.undoRestart" }),

    // accounts
    accountsList: async () => ({ accounts: listAccountsOf(state()) }),
    accountsCreate: (a: Args<"accountsCreate">) =>
      run<"account.create">({ type: "account.create", body: a.body }),
    accountsPatch: (a: Args<"accountsPatch">) =>
      run<"account.patch">({
        type: "account.patch",
        id: a.params.id,
        body: a.body,
      }),
    accountsArchive: (a: Args<"accountsArchive">) =>
      run<"account.archive">({ type: "account.archive", id: a.params.id }),
    accountsUnarchive: (a: Args<"accountsUnarchive">) =>
      run<"account.unarchive">({ type: "account.unarchive", id: a.params.id }),
    /** _Début du mois_: the account's own start day, null for _Comme le budget_. No route had it. */
    accountsMonthStart: (a: {
      params: { id: string };
      body: { startDay: number | null };
    }) =>
      run<"account.monthStart">({
        type: "account.monthStart",
        id: a.params.id,
        body: a.body,
      }),
    /** The star: the account's page on Home. No route had it. */
    accountsStar: (a: { params: { id: string }; body: { starred: boolean } }) =>
      run<"account.star">({
        type: "account.star",
        id: a.params.id,
        body: a.body,
      }),
    accountsCorrect: (a: Args<"accountsCorrect">) =>
      run<"account.correct">({
        type: "account.correct",
        id: a.params.id,
        body: a.body,
      }),

    // pots
    potsList: async () => ({ pots: listPotsOf(state()) }),
    potsCreate: (a: Args<"potsCreate">) =>
      run<"pot.create">({ type: "pot.create", body: a.body }),
    potsPatch: (a: Args<"potsPatch">) =>
      run<"pot.patch">({ type: "pot.patch", id: a.params.id, body: a.body }),
    potsArchive: (a: Args<"potsArchive">) =>
      run<"pot.archive">({ type: "pot.archive", id: a.params.id }),
    potsUnarchive: (a: Args<"potsUnarchive">) =>
      run<"pot.unarchive">({ type: "pot.unarchive", id: a.params.id }),

    // groups
    groupsList: async () => ({ groups: listGroupsOf(state()) }),
    groupsCreate: (a: Args<"groupsCreate">) =>
      run<"group.create">({ type: "group.create", body: a.body }),
    groupsPatch: (a: Args<"groupsPatch">) =>
      run<"group.patch">({
        type: "group.patch",
        id: a.params.id,
        body: a.body,
      }),
    groupsArchive: (a: Args<"groupsArchive">) =>
      run<"group.archive">({ type: "group.archive", id: a.params.id }),
    groupsUnarchive: (a: Args<"groupsUnarchive">) =>
      run<"group.unarchive">({ type: "group.unarchive", id: a.params.id }),
    groupsDelete: (a: Args<"groupsDelete">) =>
      run<"group.delete">({ type: "group.delete", id: a.params.id }),

    // lines and month overrides
    linesList: async () => listLinesOf(state()),
    linesCreate: (a: Args<"linesCreate">) =>
      run<"line.create">({ type: "line.create", body: a.body }),
    linesPatch: (
      a: Args<"linesPatch"> & { scope?: { month: MonthKey; only: boolean } },
    ) =>
      run<"line.patch">({
        type: "line.patch",
        id: a.params.id,
        body: a.body,
        ...(a.scope ? { scope: a.scope } : {}),
      }),
    linesDelete: (a: Args<"linesDelete">) =>
      run<"line.delete">({ type: "line.delete", id: a.params.id }),
    linesArchive: (a: Args<"linesArchive">) =>
      run<"line.archive">({ type: "line.archive", id: a.params.id }),
    linesUnarchive: (a: Args<"linesUnarchive">) =>
      run<"line.unarchive">({ type: "line.unarchive", id: a.params.id }),
    lineOverridesPut: ({
      params,
      body,
      ...guard
    }: Args<"lineOverridesPut"> & OverrideGuard) =>
      run<"lineOverride.put">({
        type: "lineOverride.put",
        ...guard,
        lineId: params.id,
        month: params.month,
        body,
      }),
    lineOverridesDelete: ({
      params,
      ...guard
    }: Args<"lineOverridesDelete"> & OverrideGuard) =>
      run<"lineOverride.delete">({
        type: "lineOverride.delete",
        ...guard,
        lineId: params.id,
        month: params.month,
      }),
    linesInstalment: (a: Args<"linesInstalment">) =>
      run<"instalment.create">({ type: "instalment.create", body: a.body }),
    linesSetAside: (a: Args<"linesSetAside">) =>
      run<"setAside.create">({ type: "setAside.create", body: a.body }),

    // pending transfers (Comptes' _Virements à faire_)
    transfersDone: (a: Args<"transfersDone"> & { expectedAmount?: number }) =>
      run<"transfer.done">({
        type: "transfer.done",
        expectedAmount: a.expectedAmount,
        id: a.params.id,
        body: a.body,
      }),
    transfersUpdate: (a: Args<"transfersUpdate">) =>
      run<"transfer.update">({
        type: "transfer.update",
        id: a.params.id,
        body: a.body,
      }),
    transfersDelete: (
      a: Args<"transfersDelete"> & { expectedAmount?: number },
    ) =>
      run<"transfer.delete">({
        type: "transfer.delete",
        id: a.params.id,
        expectedAmount: a.expectedAmount,
      }),
    transfersRestore: (a: Args<"transfersRestore">) =>
      run<"transfer.restore">({ type: "transfer.restore", id: a.params.id }),
    /** _Annuler_ after _C’est fait_: its transfer deleted, which reopens the row. */
    transactionsDelete: (a: { params: { id: string } }) =>
      run<"transaction.delete">({
        type: "transaction.delete",
        id: a.params.id,
      }),
  };
}

export type LocalApi = ReturnType<typeof createLocalApi>;
