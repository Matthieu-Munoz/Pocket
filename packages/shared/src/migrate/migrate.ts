// The owner's first-run migration (local-first design §11.3; plan, Task B2;
// docs/design/screens/sign-in.md § The owner's migration): the Phase 6
// phone's data moves into the local store, checked to the cent against the
// legacy server before anything else happens.
//
// A state machine over six steps, each saved once done, so a kill anywhere
// resumes at the step it stopped in:
//
// 1. `flushQueue`: the old queue through the legacy `POST sync`, batch after
//    batch, accepted until the check has passed (B1: until the Pocket holds
//    its key), so a retry after a failed check sends what was logged since.
//    The platform sends it and returns once empty.
// 2. `fetchExport`: `GET legacy/export.json`, the owner's only.
// 3. `import`: the file into the store (`legacy.import`, `importLegacy`):
//    ids kept, zero-clocked, so running it again after a kill changes
//    nothing. The file isn't kept on the device: resuming here fetches it
//    again.
// 4. `check`: every month the app lists (the first budget month to 12 after
//    today's) and every account and pot balance, archived ones included,
//    against the legacy `summary` and balances; the first difference stops
//    it. A failed check discards the import (_Rien n’a été changé : Pocket
//    fonctionne comme avant._) and _Réessayer_ starts again from step one.
// 5. `makeKey`: the recovery phrase and its envelope (keys-ux's screens: the
//    12 words, no _Plus tard_). The platform's step must be safe to run
//    again (a phrase already confirmed is not made twice).
// 6. `upload`: every record, encrypted, with Cloud Sync on (the platform's
//    sync runner; the outbox survives a kill).
//
// The screens get each step as it starts (`onStep`) and the hero figure the
// check passed with (`onChecked`: _Tout est là : 507,85 € à dépenser
// jusqu’au 4 janvier, comme avant._), recomputed from the store on a resume.
// A legacy budget nobody set up (no start day yet: no month on either side)
// checks its balances alone and passes with no hero: setup follows.
// Network failures throw: the step stays to do, the next run retries it.
import type { AccountWithBalance } from "../api/accounts";
import type { ExportJson } from "../api/export";
import type { LeftToSpend, MonthSummary } from "../api/months";
import type { PotWithBalance } from "../api/pots";
import type {
  CommandInput,
  CommandOutcome,
  CommandType,
  ResultOf,
} from "../commands/types";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { budgetMonthOf } from "../engine/calendar";
import type { LocalState } from "../local/types";
import {
  listAccountsOf,
  listMonthsOf,
  listPotsOf,
  monthSummaryOf,
} from "../views/services";
import { rulesOf } from "../views/support";

export const MIGRATION_STEPS = [
  "flushQueue",
  "fetchExport",
  "import",
  "check",
  "makeKey",
  "upload",
] as const;
export type MigrationStep = (typeof MIGRATION_STEPS)[number];

/** The legacy server's reads the check compares with (its GET routes). */
export type LegacyServer = {
  /** `GET months/:month/summary`. */
  summary(month: MonthKey): Promise<MonthSummary>;
  /** `GET accounts` and `GET accounts?archived=true`, together. */
  accounts(): Promise<AccountWithBalance[]>;
  /** `GET pots` and `GET pots?archived=true`, together. */
  pots(): Promise<PotWithBalance[]>;
};

/** What the migration needs of the store: its state and its command queue (`LocalStore`). */
export type MigrationStore = {
  readonly state: LocalState;
  run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): Promise<CommandOutcome<ResultOf<T>>>;
};

/** The check passed with: today's month's left to spend and its last day. */
/** _Reste à dépenser_ and the month's last day. */
export type MigrationHero = { forecast: Cents; until: IsoDate };

/** The first figure that differs, for the logs (the screen says only that they differ). */
export type FigureDifference =
  | {
      kind: "month";
      month: MonthKey;
      /** `status`, or a field of the summary's `figures`. */
      field: "status" | keyof LeftToSpend | "missing";
      legacy: unknown;
      local: unknown;
    }
  | {
      kind: "account" | "pot";
      id: Id;
      /** Null: not on that side. */
      legacy: Cents | null;
      local: Cents | null;
    };

export type MigrationResult =
  /** `hero` null: an empty legacy budget (no plan yet), nothing to show. */
  | { status: "done"; hero: MigrationHero | null }
  | { status: "checkFailed"; difference: FigureDifference };

export type MigrationDeps = {
  /** Today in Europe/Paris. */
  today(): IsoDate;
  /** Where the next step is saved, on the device (null: not started). */
  progress: {
    load(): Promise<MigrationStep | "done" | null>;
    save(next: MigrationStep | "done"): Promise<void>;
  };
  /** Sends the Phase 6 queue through the legacy `POST sync`; resolves once it is empty. */
  flushQueue(): Promise<void>;
  /** `GET legacy/export.json`. */
  fetchExport(): Promise<ExportJson>;
  /** The device's local store (its data key made when it was first opened). */
  store(): Promise<MigrationStore>;
  legacy: LegacyServer;
  /** A failed check: the imported store is removed, the Phase 6 data stays in use. */
  discardImport(): Promise<void>;
  /** The recovery phrase and its envelope. Safe to call again. */
  makeKey(): Promise<void>;
  /** Every record to the relay, Cloud Sync on. Safe to call again. */
  upload(): Promise<void>;
  onStep?(step: MigrationStep): void;
  /** Not called for an empty legacy budget (no plan: no hero). */
  onChecked?(hero: MigrationHero): void;
};

/**
 * What both servers work out the same way. Not `forecast`, `perDay` and
 * `leftThisWeek`: an older server has no forecast and divides the available
 * amount.
 */
const FIGURES: (keyof LeftToSpend)[] = [
  "expectedIncome",
  "carriedIn",
  "committed",
  "spent",
  "beforePocketSpent",
  "leftToSpend",
  "daysLeft",
  "daysLeftInWeek",
];

/** The hero, or null when the store has no plan (an empty legacy budget). */
function heroOf(state: LocalState, today: IsoDate): MigrationHero | null {
  return rulesOf(state).length === 0 ? null : migrationHero(state, today);
}

/** Today's month's _Reste à dépenser_ and last day, from the store. */
export function migrationHero(
  state: LocalState,
  today: IsoDate,
): MigrationHero {
  const rules = rulesOf(state);
  if (rules.length === 0) throw new Error("migration: the store has no plan");
  const summary = monthSummaryOf(state, budgetMonthOf(today, rules), today);
  if (!summary) throw new Error("migration: no summary for today's month");
  return {
    forecast: summary.figures.forecast,
    until: summary.range.end,
  };
}

function balancesDiffer(
  kind: "account" | "pot",
  legacy: { id: Id; balance: Cents }[],
  local: { id: Id; balance: Cents }[],
): FigureDifference | null {
  const mine = new Map(local.map((r) => [r.id, r.balance]));
  const theirs = new Map(legacy.map((r) => [r.id, r.balance]));
  for (const { id, balance } of legacy) {
    const own = mine.get(id) ?? null;
    if (own !== balance) return { kind, id, legacy: balance, local: own };
  }
  for (const { id, balance } of local) {
    if (!theirs.has(id)) return { kind, id, legacy: null, local: balance };
  }
  return null;
}

/**
 * The store's figures against the legacy server's: each month the app lists,
 * in order (its status and the figures of `leftToSpend` in `FIGURES`, computed for the
 * server's today), then every account's balance, then every pot's. The first
 * difference, or null. A store with no plan came from an export with no
 * month start rule: the legacy server has no month either (its summary
 * answers _Choisis d’abord le jour de début du mois_), so only the balances
 * are compared.
 */
export async function checkAgainstLegacy(
  state: LocalState,
  legacy: LegacyServer,
  today: IsoDate,
): Promise<FigureDifference | null> {
  const listed = listMonthsOf(state, today);
  const months = listed?.months ?? [];
  if (listed !== null && months.length === 0) {
    return {
      kind: "month",
      month: "" as MonthKey,
      field: "missing",
      legacy: null,
      local: null,
    };
  }
  for (const { month } of months) {
    const theirs = await legacy.summary(month);
    const mine = monthSummaryOf(state, month, theirs.today);
    if (!mine) {
      return {
        kind: "month",
        month,
        field: "missing",
        legacy: theirs.figures,
        local: null,
      };
    }
    if (mine.status !== theirs.status) {
      return {
        kind: "month",
        month,
        field: "status",
        legacy: theirs.status,
        local: mine.status,
      };
    }
    for (const field of FIGURES) {
      if (mine.figures[field] !== theirs.figures[field]) {
        return {
          kind: "month",
          month,
          field,
          legacy: theirs.figures[field],
          local: mine.figures[field],
        };
      }
    }
  }
  const accounts = balancesDiffer("account", await legacy.accounts(), [
    ...listAccountsOf(state),
    ...listAccountsOf(state, { archived: true }),
  ]);
  if (accounts) return accounts;
  return balancesDiffer("pot", await legacy.pots(), [
    ...listPotsOf(state),
    ...listPotsOf(state, { archived: true }),
  ]);
}

const nextOf = (step: MigrationStep): MigrationStep | "done" =>
  MIGRATION_STEPS[MIGRATION_STEPS.indexOf(step) + 1] ?? "done";

/**
 * Runs the owner's migration from where it stopped (design §11.3). Resolves
 * `done` with the hero figure, or `checkFailed` with the first difference
 * (the import discarded, the next run starting from step one). Throws when a
 * step fails (offline, a server error): run it again later.
 */
export async function migrateFromLegacy(
  deps: MigrationDeps,
): Promise<MigrationResult> {
  const saved = await deps.progress.load();
  if (saved === "done") {
    return {
      status: "done",
      hero: heroOf((await deps.store()).state, deps.today()),
    };
  }
  let step: MigrationStep = saved ?? "flushQueue";
  let file: ExportJson | null = null;
  for (;;) {
    deps.onStep?.(step);
    switch (step) {
      case "flushQueue":
        await deps.flushQueue();
        break;
      case "fetchExport":
        file = await deps.fetchExport();
        break;
      case "import": {
        // Resumed after a kill: the file wasn't kept, fetch it again.
        const body = file ?? (await deps.fetchExport());
        const store = await deps.store();
        const outcome = await store.run({ type: "legacy.import", body });
        if ("error" in outcome) {
          throw new Error(`migration: the import failed (${outcome.error})`);
        }
        file = null;
        break;
      }
      case "check": {
        const store = await deps.store();
        const difference = await checkAgainstLegacy(
          store.state,
          deps.legacy,
          deps.today(),
        );
        if (difference) {
          await deps.discardImport();
          await deps.progress.save("flushQueue");
          return { status: "checkFailed", difference };
        }
        break;
      }
      case "makeKey": {
        // The check's note shows above _Continuer_, then the 12 words.
        const hero = heroOf((await deps.store()).state, deps.today());
        if (hero) deps.onChecked?.(hero);
        await deps.makeKey();
        break;
      }
      case "upload":
        await deps.upload();
        break;
    }
    const next = nextOf(step);
    await deps.progress.save(next);
    if (next === "done") break;
    step = next;
  }
  return {
    status: "done",
    hero: heroOf((await deps.store()).state, deps.today()),
  };
}
