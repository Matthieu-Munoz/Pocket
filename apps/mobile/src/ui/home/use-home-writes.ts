// What Home writes on the phone, each with its words and _Annuler_: a due
// item confirmed or skipped, money moved, a transfer to make done or put
// aside, or its amount put right. Every one is a command on the local store, so it works offline. A
// second call for the same thing while the first runs is the first one: two
// fast presses write once (home redesign, Review focus 4).
import {
  ACCOUNTS_COPY,
  budgetMonthOf,
  type Cents,
  COMPTES_COPY,
  type DueItem,
  dueSkippedMessage,
  dueValidatedMessage,
  ERROR_MESSAGES,
  HOME_COPY,
  type Id,
  type IsoDate,
  type MonthKey,
  movedMessage,
  transferDoneMessage,
  UNDATED_COPY,
} from "@pocket/shared";
import { useMemo, useRef } from "react";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { pendingItem } from "../accounts/comptes-model";
import { keepMonthChanged } from "../discover/tried";
import { rulesOrDefault } from "../plan/plan-data";
import type { SheetMove } from "../pocket/MoveSheet";
import type { ValidateResult } from "../pocket/ValidateSheet";
import { settle } from "../settle";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";
import { writes } from "./writes";

/** Refused: the phone says so. A payment's and a move's sheets do it themselves. */
const refused = (error: unknown): never => {
  haptic("reject");
  throw error;
};

const errorText = (e: unknown) =>
  e instanceof Error && e.message ? e.message : ERROR_MESSAGES.network;

export function useHomeWrites(data: LocalData) {
  const snackbar = useSnackbar();
  const latest = useRef(data);
  latest.current = data;
  return useMemo(() => {
    const running = new Map<string, Promise<void>>();
    const once = (
      key: string,
      write: () => Promise<void>,
      failed?: typeof refused,
    ): Promise<void> => {
      const already = running.get(key);
      if (already) return already;
      const run = write()
        .catch(failed)
        .finally(() => running.delete(key));
      running.set(key, run);
      return run;
    };
    const say = (message: string, undo: () => Promise<unknown>) =>
      snackbar.show({
        message,
        action: {
          label: HOME_COPY.undo,
          onPress: () =>
            settle(undo(), {
              failed: (e) => snackbar.show({ message: errorText(e) }),
            }),
        },
      });
    const nameOf = (id: Id) =>
      latest.current.lines.find((l) => l.id === id)?.name ?? "";

    return {
      /** _Électricité validée : 71,20 €_. */
      validate: (item: DueItem, r: ValidateResult) =>
        once(`validate:${item.lineId}:${item.month}`, async () => {
          const { transactionId } = await writes.validateDue({
            lineId: item.lineId,
            month: item.month,
            ...r,
          });
          haptic("confirm");
          say(dueValidatedMessage(nameOf(item.lineId), r.amount), () =>
            writes.undoValidate(transactionId),
          );
        }),
      /** _Pas ce mois-ci_. */
      skip: (lineId: Id, month: MonthKey) =>
        once(
          `skip:${lineId}:${month}`,
          async () => {
            const receipt = await writes.skipDue({ lineId, month });
            say(dueSkippedMessage(nameOf(lineId)), () =>
              writes.undoSkip(receipt),
            );
          },
          refused,
        ),
      /** _Déplacer en janvier_: a purchase with no date, not made yet. */
      postpone: (lineId: Id, month: MonthKey) =>
        once(
          `skip:${lineId}:${month}`,
          async () => {
            const { result, undo } = await writes.postpone(lineId, month);
            say(UNDATED_COPY.moved(result.month), undo);
          },
          refused,
        ),
      /** _Pas ce mois-ci_ on one. */
      skipUndated: (lineId: Id, month: MonthKey) =>
        once(
          `skip:${lineId}:${month}`,
          async () => {
            const { undo } = await writes.skipUndated(lineId, month);
            say(UNDATED_COPY.skipped, undo);
          },
          refused,
        ),
      /** _Changer pour ce mois seulement_: refused, its sheet says why. */
      monthAmount: (at: { lineId: Id; month: MonthKey }, amount: Cents) =>
        once(`amount:${at.lineId}:${at.month}`, async () => {
          const before = latest.current.overrides.find(
            (o) => o.lineId === at.lineId && o.month === at.month,
          );
          await writes.run({
            type: "lineOverride.put",
            ...at,
            body: { amount },
          });
          keepMonthChanged(amount);
          say(COMPTES_COPY.potEdited, () =>
            writes.undoMove([{ ...at, amount: before?.amount ?? null }]),
          );
        }),
      /** _20 € pris sur Cadeaux pour Sorties_. */
      move: (to: { lineId: Id | null; month: MonthKey }, sent: SheetMove) =>
        once(`move:${sent.id}`, async () => {
          const { previous } = await writes.moveMoney({
            ...sent,
            month: to.month,
            toLineId: to.lineId,
          });
          haptic("confirm");
          say(
            movedMessage(
              sent.amount,
              nameOf(sent.fromLineId),
              to.lineId === null ? null : nameOf(to.lineId),
            ),
            () => writes.undoMove(previous),
          );
        }),
      /** _C’est fait_, on a transfer to make. */
      transferDone: (id: Id) =>
        once(
          `transfer:${id}`,
          async () => {
            const pending = latest.current.pendingTransfers.find(
              (p) => p.id === id,
            );
            if (!pending) throw new Error(COMPTES_COPY.changedTransfer);
            const said = doneMessage(latest.current, id);
            const { transactionId } = await writes.markTransferDone(
              id,
              deviceToday(),
              pending.amount,
            );
            haptic("confirm");
            say(said, () => writes.undoTransferDone(transactionId));
          },
          refused,
        ),
      /** _Autre montant_: another sum was moved. One field, so nothing is said (patterns § Undo). */
      transferAmount: (id: Id, amount: Cents) =>
        once(
          `transfer:${id}`,
          async () => {
            await writes.run({ type: "transfer.update", id, body: { amount } });
          },
          refused,
        ),
      /** _Ignorer_: the money isn't moved. */
      transferIgnore: (id: Id, today: IsoDate) =>
        once(
          `transfer:${id}`,
          async () => {
            const now = latest.current;
            const pending = now.pendingTransfers.find((p) => p.id === id);
            const month = budgetMonthOf(
              today,
              rulesOrDefault(now.rules, today),
            );
            if (!pending) throw new Error(COMPTES_COPY.changedTransfer);
            const said = pendingItem(pending, now, month).view.ignoredMessage;
            await writes.run({
              type: "transfer.delete",
              id,
              expectedAmount: pending.amount,
            });
            say(said, () => writes.run({ type: "transfer.restore", id }));
          },
          refused,
        ),
    };
  }, [snackbar]);
}

/** _180 € sur ton compte courant_, taken back; _126,40 € dans la poche Voyage_. */
function doneMessage(data: LocalData, id: Id): string {
  const pending = data.pendingTransfers.find((p) => p.id === id);
  if (!pending) return ACCOUNTS_COPY.doneMessage;
  const pot = data.pots.find((p) => p.id === pending.toPotId);
  return transferDoneMessage(
    pending.amount,
    pot && pending.fromPotId === null
      ? { pot: pot.name }
      : { account: data.accounts.find((a) => a.id === pending.toAccountId) },
  );
}
