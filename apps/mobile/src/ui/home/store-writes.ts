// Today's writes on the local store (local-first plan, Task RMT1): every
// write Home, Activity, Add, the transaction, the close and the check-in
// make is a command run by the store (`store.run`), offline as online; the
// sync sends it when it can. The names and answers are those of the old
// queue's `data/mutations.ts`, so the screens' flows (undo, snackbars) stay.
// A refusal throws an `ApiError` with the command's French message.
//
// The one write that still needs the relay is the close (and its reopen)
// with Cloud Sync on: the phone must be caught up first (design §5.3,
// 09-content: _Disponible en ligne_), `caughtUp` says whether it is.
import {
  ApiError,
  CAUGHT_UP_MS,
  type Cents,
  type ClosePreview,
  type CommandErrorCode,
  type CommandInput,
  type CommandType,
  type DueSkipRequest,
  type DueSkipResponse,
  type DueValidateRequest,
  ERROR_MESSAGES,
  getTransactionOf,
  type Id,
  type IsoDate,
  type LeftoverChoice,
  type LocalState,
  type LocalStore,
  type MonthKey,
  type Note,
  type PlanMoveRequest,
  type PreviousOverride,
  planRestoreOf,
  type ResultOf,
  type SettingsPatch,
  type TransactionUpsert,
  undoSkipCommand,
} from "@pocket/shared";
import type { RelaySyncStatus } from "@/data/local-store";
import { upsertOf } from "@/data/store";
import { CLOSE_ANDROID_COPY } from "../close/copy";
import { noteOwnChange } from "../own-change";
import { planCopyOf } from "../plan/state-copy";

export type WritesDeps = {
  /** The open store, null while it opens (or has no key). */
  store: () => LocalStore | null;
  /** The relay sync's status (offline, the outbox, the last complete pull). */
  status: () => RelaySyncStatus;
  /** A sync now that rejects when it fails (pull to refresh). */
  refresh: () => Promise<void>;
  today: () => IsoDate;
  /** The wall clock, ms (uncorrected: `caughtUp` adds the store's offset). */
  now: () => number;
};

const STATUS: Record<CommandErrorCode, number> = {
  invalid: 400,
  not_found: 404,
  conflict: 409,
};

/**
 * How long the close (or reopen) waits for the sync that catches it up: no
 * answer by then (the relay unreachable) is not caught up, and the button
 * says _Disponible en ligne_ instead of spinning on.
 */
export const CAUGHT_UP_WAIT_MS = 10_000;

export type Writes = ReturnType<typeof createWrites>;

export function createWrites(deps: WritesDeps) {
  /**
   * This phone's writes through here: Home's hero rolls when it changed
   * with the figure, and cross-fades on a change it didn't cause (a sync,
   * an automatic entry). Counted by the store just before it tells the
   * screens of the write (`beforeEmit`), so a change queued ahead of it
   * still reads the old count, and a refused write never counts. The rows
   * and the amounts ask the same of `own-change`, told there too.
   */
  let own = 0;
  const counted = {
    beforeEmit: () => {
      own++;
      noteOwnChange();
    },
  };

  function caughtUpNow(store: LocalStore | null, s: RelaySyncStatus): boolean {
    if (s.state === "local") return true;
    if (!store || s.state !== "idle" || s.outbox > 0 || s.lastSyncedAt === null)
      return false;
    // The store stamps its pulls with the corrected clock.
    const age =
      deps.now() + store.meta.clockOffsetMs - Date.parse(s.lastSyncedAt);
    return age >= 0 && age <= CAUGHT_UP_MS;
  }

  async function run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
    before?: (state: LocalState) => void,
  ) {
    const store = deps.store();
    // The screens write only once they show the store's data.
    if (!store) throw new ApiError(503, "network", ERROR_MESSAGES.network);
    const outcome = await store.run<T>(command, {
      ...counted,
      beforeRun: () => {
        before?.(store.state);
        if (command.type !== "month.close" && command.type !== "month.reopen")
          return;
        // A save ahead of us may have grown the outbox before the runner
        // publishes its count. Local-only months never depend on a push.
        const status = deps.status();
        if (
          store !== deps.store() ||
          !caughtUpNow(store, status) ||
          (status.state !== "local" && store.outboxCount > 0)
        ) {
          throw new ApiError(503, "offline", CLOSE_ANDROID_COPY.online);
        }
      },
    });
    if ("error" in outcome) {
      throw new ApiError(STATUS[outcome.error], outcome.error, outcome.message);
    }
    return outcome;
  }

  /** A plan write; `undo` puts back all it wrote (`planRestoreOf`). */
  async function undoably<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): Promise<{ result: ResultOf<T>; undo: () => Promise<void> }> {
    let copy: LocalState | undefined;
    const { result, writes } = await run<T>(command, (state) => {
      copy = planCopyOf(state);
    });
    const restore = copy && planRestoreOf(copy, writes);
    return {
      result,
      undo: async () => {
        if (restore) await run<"plan.restore">(restore);
      },
    };
  }

  /**
   * Saved while the relay can't be reached (Cloud Sync on): the first such
   * save says _Enregistrée sur le téléphone. Envoi dès que possible._;
   * never with sync off, where nothing is sent (09-content).
   */
  const queuedOffline = () => deps.status().state === "offline";

  const putBack = (o: PreviousOverride) =>
    o.amount === null
      ? run({ type: "lineOverride.delete", lineId: o.lineId, month: o.month })
      : run({
          type: "lineOverride.put",
          lineId: o.lineId,
          month: o.month,
          body: { amount: o.amount },
        });

  return {
    /** How many writes this phone made here (see `own`). */
    ownWrites: (): number => own,

    run,

    /** _Déplacer en janvier_, on a purchase with no date: where it went. */
    postpone: (id: Id, month: MonthKey) =>
      undoably<"line.postpone">({ type: "line.postpone", id, month }),

    /** _Pas ce mois-ci_ on one: it has no due item for `skipDue`. */
    skipUndated: (lineId: Id, month: MonthKey) =>
      undoably<"lineOverride.put">({
        type: "lineOverride.put",
        lineId,
        month,
        body: { amount: 0 },
      }),

    /** Create or edit (the id is the client's, `newId()` for a new one). */
    async saveTransaction(
      id: Id,
      body: TransactionUpsert,
    ): Promise<{ queuedOffline: boolean; notes: Note[] }> {
      const { notes } = await run({ type: "transaction.upsert", id, body });
      return { queuedOffline: queuedOffline(), notes };
    },

    /** Soft delete; _Annuler_ restores it. */
    async deleteTransaction(id: Id): Promise<void> {
      await run({ type: "transaction.delete", id });
    },

    /** _Annuler_ after a delete. */
    async undoDelete(id: Id): Promise<void> {
      await run({ type: "transaction.restore", id });
    },

    /**
     * _Valider_ a due item: a new transaction counting for the item's month.
     * Validating early dates it today: a transaction is never in the future.
     */
    async validateDue(
      body: Omit<DueValidateRequest, "transactionId">,
    ): Promise<{ transactionId: Id; queuedOffline: boolean }> {
      const today = deps.today();
      // ISO dates compare as strings: the earlier of the two.
      const [date = today] = [body.date, today].sort();
      const { result } = await run({
        type: "due.validate",
        pendingOnly: true,
        body: { ...body, date },
      });
      return {
        transactionId: result.transaction.id,
        queuedOffline: queuedOffline(),
      };
    },

    /** _Annuler_ after _Valider_: the transaction it wrote goes. */
    async undoValidate(transactionId: Id): Promise<void> {
      await run({ type: "transaction.delete", id: transactionId });
    },

    /** _Pas ce mois-ci_: `previous` is the month's override before (null: none). */
    async skipDue(
      body: DueSkipRequest,
    ): Promise<DueSkipResponse & { queuedOffline: boolean }> {
      const { result } = await run({
        type: "due.skip",
        pendingOnly: true,
        body,
      });
      return { ...result, queuedOffline: queuedOffline() };
    },

    /** _Annuler_ after a skip: the month's override as it was. */
    async undoSkip(receipt: DueSkipResponse): Promise<void> {
      await run(undoSkipCommand(receipt));
    },

    /** _Prendre sur une autre ligne_ (offline too). */
    async moveMoney(body: PlanMoveRequest) {
      const { result } = await run({ type: "plan.move", body });
      return result;
    },

    /** _Annuler_ after a move: each touched override as it was. */
    async undoMove(previous: readonly PreviousOverride[]): Promise<void> {
      for (const o of previous) await putBack(o);
    },

    /**
     * _C’est fait_ on a pending transfer: its transfer, dated `date` (today
     * at the latest: a transaction is never in the future).
     */
    async markTransferDone(
      pendingId: Id,
      date: IsoDate,
      expectedAmount?: Cents,
    ): Promise<{ transactionId: Id; queuedOffline: boolean }> {
      const today = deps.today();
      const { result } = await run({
        type: "transfer.done",
        expectedAmount,
        id: pendingId,
        body: { date: [date, today].sort()[0] ?? today },
      });
      return {
        transactionId: result.transaction.id,
        queuedOffline: queuedOffline(),
      };
    },

    /** _Annuler_ after _C’est fait_: its transfer goes, which reopens the row. */
    async undoTransferDone(transactionId: Id): Promise<void> {
      await run({ type: "transaction.delete", id: transactionId });
    },

    /**
     * _Corriger le solde_ of an account, or of one of its pots: sets _Vérifié
     * le_ and writes the gap as an adjustment (none for the same balance).
     */
    async correctBalance(
      accountId: Id,
      balance: Cents,
      potId?: Id,
    ): Promise<{ transactionId: Id | null; queuedOffline: boolean }> {
      const { result } = await run({
        type: "account.correct",
        id: accountId,
        body: { balance, ...(potId === undefined ? {} : { potId }) },
      });
      return {
        transactionId: result.transaction?.id ?? null,
        queuedOffline: queuedOffline(),
      };
    },

    /** _Clôturer [mois]_ (after `caughtUp` with Cloud Sync on). */
    async closeMonth(
      month: MonthKey,
      leftoverChoice: LeftoverChoice | null,
      /** What was reviewed: refused if it changed since (`isChangedClose`). */
      expected?: ClosePreview,
    ) {
      const { result } = await run({
        type: "month.close",
        expected,
        month,
        body: { leftoverChoice },
      });
      return result;
    },

    /** _Rouvrir_ (after `caughtUp` with Cloud Sync on). */
    async reopenMonth(month: MonthKey) {
      const { result } = await run({ type: "month.reopen", month });
      return result;
    },

    /** The check-in of the week holding `day` is done: after its last slip (D14). */
    async markCheckInDone(day: IsoDate): Promise<{ queuedOffline: boolean }> {
      await run({ type: "checkIn.done", body: { week: day } });
      return { queuedOffline: queuedOffline() };
    },

    /** A suggestion chip on a hors plan expense: it gets the line. */
    async assignLine(
      id: Id,
      lineId: Id,
    ): Promise<{ previous: TransactionUpsert; queuedOffline: boolean }> {
      const store = deps.store();
      const tx = store ? getTransactionOf(store.state, id) : null;
      if (!tx || tx.deletedAt !== null) {
        throw new ApiError(404, "not_found", ERROR_MESSAGES.not_found);
      }
      const previous = upsertOf(tx);
      await run({
        type: "transaction.upsert",
        id,
        body: { ...previous, lineId },
      });
      return { previous, queuedOffline: queuedOffline() };
    },

    /** _Laisser hors plan_ (D14): the check-in won't ask about it again. */
    async keepUnplanned(transactionId: Id): Promise<void> {
      await run({ type: "checkIn.keepUnplanned", body: { transactionId } });
    },

    /** _Annuler_ after `keepUnplanned`. */
    async unkeepUnplanned(transactionId: Id): Promise<void> {
      await run({ type: "checkIn.unkeepUnplanned", body: { transactionId } });
    },

    /** _Annuler_ after `assignLine`. */
    async undoAssign(id: Id, previous: TransactionUpsert): Promise<void> {
      await run({ type: "transaction.upsert", id, body: previous });
    },

    /** _Réglages_: the default account, the reminders. */
    async patchSettings(body: SettingsPatch) {
      const { result } = await run({ type: "settings.patch", body });
      return result;
    },

    /** _Jour de début du mois_ in _Réglages_. */
    async setStartDay(startDay: number) {
      const { result } = await run({
        type: "settings.startDay",
        body: { startDay },
      });
      return result;
    },

    /**
     * Whether the close (or reopen) may run now: always with sync off;
     * with Cloud Sync on, once a sync has just sent everything and pulled
     * (online, the outbox empty, a complete pull within `CAUGHT_UP_MS`).
     */
    async caughtUp(): Promise<boolean> {
      if (deps.status().state === "local") return true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const answered = await Promise.race([
        // A refresh that throws before it returns a promise is no answer either.
        Promise.resolve()
          .then(() => deps.refresh())
          .then(
            () => true,
            () => false,
          ),
        new Promise<false>((resolve) => {
          timer = setTimeout(() => resolve(false), CAUGHT_UP_WAIT_MS);
        }),
      ]);
      clearTimeout(timer);
      if (!answered) return false;
      return caughtUpNow(deps.store(), deps.status());
    },
  };
}
