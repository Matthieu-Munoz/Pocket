// _Ignorer_ on a pending row, its swipe and its custom action (owner round 2,
// item 9; pocket-components § Pending transfer row): the money is simply not
// moved. It is the detail's _Supprimer_, the same online delete
// (`deletePendingOnline`, whose undo is `restorePendingOnline`): the sync
// contract has no queued op for it, so offline nothing is written and the
// snackbar says _Disponible en ligne_ (the swipe is off then). Online, the
// snackbar says what the dismiss leaves (per kind) with _Annuler_. No haptic
// of its own: the swipe's crossing is the delete's (Activity's `SwipeAction`);
// `CONFIRM` stays for _C’est fait_.
//
// A refused delete keeps the row: `generation(id)` changes, so a row the
// swipe had collapsed is drawn again (its key).
import { ACCOUNTS_COPY, type Id } from "@pocket/shared";
import { useCallback, useState } from "react";
import { deletePendingOnline, restorePendingOnline } from "@/data/mutations";
import { ACTIVITY_COPY } from "../activity/copy";
import { useOnline, writeErrorMessage } from "../plan/useOnline";
import { settle } from "../settle";
import { useSnackbar } from "../system/snackbar";
import type { PendingItem } from "./comptes-model";

export function usePendingIgnore(): {
  online: boolean;
  ignore: (item: PendingItem) => void;
  /** Part of a pending row's key: a refused dismiss draws the row afresh. */
  generation: (id: Id) => number;
} {
  const snackbar = useSnackbar();
  const online = useOnline();
  const [refused, setRefused] = useState<Readonly<Record<Id, number>>>({});

  const ignore = useCallback(
    (item: PendingItem) => {
      if (!online) {
        snackbar.show({ message: ACCOUNTS_COPY.onlineOnly });
        return;
      }
      const { id, view } = item;
      settle(deletePendingOnline(id), {
        done: () =>
          snackbar.show({
            message: view.ignoredMessage,
            action: {
              label: ACTIVITY_COPY.undo,
              onPress: () =>
                settle(restorePendingOnline(id), {
                  failed: (e) =>
                    snackbar.show({ message: writeErrorMessage(e) }),
                }),
            },
          }),
        failed: (e) => {
          setRefused((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }));
          snackbar.show({ message: writeErrorMessage(e) });
        },
      });
    },
    [online, snackbar],
  );

  const generation = useCallback((id: Id) => refused[id] ?? 0, [refused]);
  return { online, ignore, generation };
}
