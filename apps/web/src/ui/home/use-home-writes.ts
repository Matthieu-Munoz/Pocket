"use client";

import {
  accountUndoCheck,
  addMonths,
  type Cents,
  type DueItem,
  dueSkippedMessage,
  dueValidatedMessage,
  FIRST_MONTH_COPY,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  mayHaveLanded,
  movedMessage,
  type PendingTransfer,
  pendingGuard,
  transferDoneMessage,
  UNDATED_COPY,
  undoSkipCommand,
} from "@pocket/shared";
import { useRef } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useStoreWriter } from "@/ui/plan/local-data";
import { skipMonth, undoably } from "@/ui/plan/plan-writes";
import { useSend } from "@/ui/plan/use-send";
import { useOwnApi } from "@/ui/pocket/own-change";
import { restoreOverrides } from "@/ui/pocket/undo";
import { useSnackbar } from "@/ui/system/snackbar";
import type { HomeMonth } from "./home-data";
import type { CoverRow, CoverView } from "./home-view";

/** What the bill's form gives. */
export type RealAmount = {
  amount: number;
  date: IsoDate;
  accountId: Id;
  /** Made once per form: a retry after a lost answer finds the same one. */
  transactionId: Id;
};

/**
 * What Home writes, each with its snackbar and _Annuler_. A write resolves
 * once it is in the store, or throws its refusal for the slip or the sheet to
 * say. Pressed twice, it is written once: the second press gets the first
 * one's answer. `onChanged` comes before each write, whose new figures may
 * show before it settles; `onUnchanged` takes it back.
 */
export function useHomeWrites(
  data: HomeMonth,
  voice: { onChanged: () => void; onUnchanged: () => void },
) {
  // Into the browser's store; the data above is read again from it.
  const api = useOwnApi();
  const { run, state } = useStoreWriter();
  const send = useSend();
  const snackbar = useSnackbar();
  const running = useRef(new Map<string, Promise<void>>());

  const write = (key: string, work: () => Promise<void>): Promise<void> => {
    const already = running.current.get(key);
    if (already) return already;
    voice.onChanged();
    const job = work()
      .catch((error: unknown) => {
        // It may have landed with its leader tab gone: the figure still
        // speaks when the store's next change brings it.
        if (!mayHaveLanded(error)) voice.onUnchanged();
        throw error;
      })
      .finally(() => running.current.delete(key));
    running.current.set(key, job);
    return job;
  };
  /** Written, and said with its _Annuler_. */
  const done = (message: string, undo: () => Promise<unknown>) =>
    snackbar.show(message, {
      label: HOME_COPY.undo,
      onAction: () => {
        write(`undo:${message}`, async () => void (await undo())).catch(
          (error) => snackbar.show(apiErrorMessage(error)),
        );
      },
    });
  const nameOf = (id: Id) => data.lines.find((l) => l.id === id)?.name ?? "";

  return {
    validate: (item: DueItem, real: RealAmount) =>
      write(`due:${item.lineId}:${item.month}`, async () => {
        const { transaction } = await api.dueValidate({
          body: { lineId: item.lineId, month: item.month, ...real },
        });
        done(dueValidatedMessage(nameOf(item.lineId), transaction.amount), () =>
          api.transactionsDelete({ params: { id: transaction.id } }),
        );
      }),

    skip: ({ lineId, month }: Pick<DueItem, "lineId" | "month">) =>
      write(`due:${lineId}:${month}`, async () => {
        const receipt = await api.dueSkip({ body: { lineId, month } });
        done(dueSkippedMessage(nameOf(lineId)), () =>
          run(undoSkipCommand(receipt)),
        );
      }),

    /** _Déplacer en janvier_: a purchase with no date, to the next month. */
    postpone: (lineId: Id, month: MonthKey) =>
      write(`line:${lineId}:${month}`, async () => {
        const undo = await undoably(
          { run, state, send },
          { type: "line.postpone", id: lineId, month },
        );
        done(UNDATED_COPY.moved(addMonths(month, 1)), undo);
      }),

    /** _Pas ce mois-ci_ on one: its month plans nothing. */
    leaveOut: (lineId: Id, month: MonthKey) =>
      write(`line:${lineId}:${month}`, async () => {
        const undo = await skipMonth(
          { run, state },
          { lineId, month, amount: 0 },
        );
        done(dueSkippedMessage(nameOf(lineId)), undo);
      }),

    /** `moveId`: one per opened sheet, so the store moves nothing twice. */
    takeFrom: (cover: CoverView, row: CoverRow, moveId: Id) =>
      write(`move:${moveId}`, async () => {
        const { previous } = await api.planMove({
          body: {
            id: moveId,
            month: cover.month,
            fromLineId: row.id,
            toLineId: cover.target?.id ?? null,
            amount: row.take,
          },
        });
        done(movedMessage(row.take, row.name, cover.target?.name ?? null), () =>
          restoreOverrides(api, previous),
        );
      }),

    transferDone: (transfer: PendingTransfer) =>
      write(`transfer:${transfer.id}`, async () => {
        const latest = state();
        const pending = latest.get("pendingTransfer", transfer.id);
        if (
          !pending ||
          pending.doneAt ||
          pending.updatedAt !== transfer.updatedAt
        )
          return;
        const { transaction } = await run<"transfer.done">({
          type: "transfer.done",
          id: transfer.id,
          body: { date: data.today },
          ...pendingGuard(latest, transfer.id),
          expectedAmount: transfer.amount,
        });
        const undo = {
          type: "transaction.delete" as const,
          id: transaction.id,
        };
        const check = accountUndoCheck(state(), undo, transfer.id);
        const account = data.allAccounts.find(
          (a) => a.id === transfer.toAccountId,
        );
        const pot = data.pots.find((p) => p.id === transfer.toPotId);
        done(
          transferDoneMessage(
            transfer.amount,
            pot && transfer.fromPotId === null
              ? { pot: pot.name }
              : { account },
          ),
          // Undoing it deletes the transfer it made: the slip is back.
          () => run({ ...undo, ...check.guard }),
        );
      }),

    /** _Autre montant_: one field, so nothing is said (patterns § Undo). */
    transferAmount: (transfer: PendingTransfer, amount: Cents) =>
      write(`transfer:${transfer.id}`, async () => {
        await run<"transfer.update">({
          type: "transfer.update",
          id: transfer.id,
          body: { amount },
        });
      }),

    transferIgnore: (transfer: PendingTransfer, message: string) =>
      write(`transfer:${transfer.id}`, async () => {
        await run({
          type: "transfer.delete",
          id: transfer.id,
          expectedAmount: transfer.amount,
        });
        done(message, () => run({ type: "transfer.restore", id: transfer.id }));
      }),

    /** _Plus tard_: kept by this browser, so nothing is written. */
    later: (label: string, undo: () => void) =>
      snackbar.show(label, { label: HOME_COPY.undo, onAction: undo }),

    /** The restart, confirmed on its step and said here. */
    sayRestarted: () =>
      done(FIRST_MONTH_COPY.restarted, () =>
        run({ type: "month.undoRestart" }),
      ),
    /** A refusal no sheet or slip is there to say. */
    say: (error: unknown) => snackbar.show(apiErrorMessage(error)),
  };
}
