// _C’est fait_ on a pending row (accounts.md § Interactions, pocket-components
// § Pending transfer row): `CONFIRM`, the outline turns solid and the amount
// ink for a moment, then the transfer is queued (works offline) and the row
// leaves the list; snackbar _Virement noté_ with _Annuler_, which deletes
// that transfer (the delete rules of Phase 2: unsent, nothing is ever sent),
// reopening the row.
import { ACCOUNTS_COPY, type Id } from "@pocket/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { markTransferDone, undoTransferDone } from "@/data/mutations";
import { deviceToday } from "@/data/today";
import { ACTIVITY_COPY } from "../activity/copy";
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
      settle(markTransferDone(pendingId, deviceToday()), {
        done: ({ transactionId }) =>
          snackbar.show({
            message: ACCOUNTS_COPY.doneMessage,
            action: {
              label: ACTIVITY_COPY.undo,
              onPress: () => settle(undoTransferDone(transactionId)),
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
