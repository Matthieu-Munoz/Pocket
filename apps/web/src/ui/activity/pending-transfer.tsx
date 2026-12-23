"use client";

import {
  accountUndoCheck,
  type Id,
  type IsoDate,
  pendingGuard,
  type Transaction,
  transferDoneMessage,
} from "@pocket/shared";
import { useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useStoreWriter } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { useSnackbar } from "@/ui/system/snackbar";
import { type PendingNote, pendingNote } from "./detail";
import type { ActivityWorld } from "./rows";

/**
 * What a pot still owes for the purchase it paid (activity.md § Transaction
 * detail): _180 € à reprendre de la poche Voyage_, _C’est fait_ to note the
 * transfer here, and the way to it on Comptes.
 */
export function PendingTransferNote({
  tx,
  pending,
  world,
  today,
}: {
  tx: Transaction;
  pending: Parameters<typeof pendingNote>[1];
  world: ActivityWorld;
  today: IsoDate;
}) {
  const { run, state } = useStoreWriter();
  const snackbar = useSnackbar();
  const writing = useRef(false);
  const [busy, setBusy] = useState(false);
  const note: PendingNote | null = pendingNote(tx, pending, world);
  const transfer = pending.find((p) => p.id === note?.id);
  if (!note || !transfer) return null;
  const done = async () => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    try {
      const { transaction } = await run<"transfer.done">({
        type: "transfer.done",
        id: note.id as Id,
        body: { date: today },
        ...pendingGuard(state(), note.id as Id),
        expectedAmount: transfer.amount,
      });
      const undo = {
        type: "transaction.delete" as const,
        id: transaction.id,
      };
      const { guard } = accountUndoCheck(state(), undo, note.id as Id);
      snackbar.show(
        transferDoneMessage(transfer.amount, {
          account: world.accounts.find((a) => a.id === transfer.toAccountId),
        }),
        {
          label: "Annuler",
          onAction: () =>
            void run({ ...undo, ...guard }).catch((error: unknown) =>
              snackbar.show(apiErrorMessage(error)),
            ),
        },
      );
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="mt-2 text-pencil">
      <p>{note.text}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="tonal" loading={busy} onClick={() => void done()}>
          C’est fait
        </Button>
        <Button variant="text" href={note.href}>
          {note.action}
        </Button>
      </div>
    </div>
  );
}
