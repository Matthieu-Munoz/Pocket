// _C’est fait_ on a pending row (accounts.md § Interactions, pocket-components
// § Pending transfer row): `CONFIRM`, the outline turns solid and the amount
// ink for a moment, then the transfer is written (`transfer.done`, a command
// on the local store: offline too) and the row leaves the list; snackbar
// _Virement noté_ with _Annuler_, which deletes that transfer, reopening the
// row.
import { ACCOUNTS_COPY, type Id } from "@pocket/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { deviceToday } from "@/data/today";
import { ACTIVITY_COPY } from "../activity/copy";
import { localApi } from "../plan/pocket-store";
import { settle } from "../settle";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";
import { useReducedMotion } from "../system/useReducedMotion";

/** How long the row shows solid and ink before it goes (pencil → ink). */
const CONFIRM_MS = 280;

export function usePendingDone(): {
  confirming: ReadonlySet<Id>;
  done: (pendingId: Id) => void;
} {
  const snackbar = useSnackbar();
  const reduced = useReducedMotion();
  const [confirming, setConfirming] = useState<ReadonlySet<Id>>(new Set());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const t of all) clearTimeout(t);
    };
  }, []);

  const write = useCallback(
    (pendingId: Id) => {
      const done = localApi.transfersDone({
        params: { id: pendingId },
        body: { date: deviceToday() },
      });
      settle(done, {
        done: ({ transaction }) =>
          snackbar.show({
            message: ACCOUNTS_COPY.doneMessage,
            action: {
              label: ACTIVITY_COPY.undo,
              onPress: () =>
                settle(
                  localApi.transactionsDelete({
                    params: { id: transaction.id },
                  }),
                ),
            },
          }),
        always: () =>
          setConfirming((s) => {
            const next = new Set(s);
            next.delete(pendingId);
            return next;
          }),
      });
    },
    [snackbar],
  );

  const done = useCallback(
    (pendingId: Id) => {
      if (confirming.has(pendingId)) return;
      haptic("confirm");
      if (reduced) {
        write(pendingId);
        return;
      }
      setConfirming((s) => new Set(s).add(pendingId));
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        write(pendingId);
      }, CONFIRM_MS);
      timers.current.add(timer);
    },
    [confirming, reduced, write],
  );

  return { confirming, done };
}
