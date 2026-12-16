// Dispatch immediately. Only the decorative row may outlive the write.
import { ACCOUNTS_COPY, type Id } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import { deviceToday } from "@/data/today";
import { ACTIVITY_COPY } from "../activity/copy";
import { localApi } from "../plan/pocket-store";
import { settle } from "../settle";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";
import type { PendingItem } from "./comptes-model";

export function usePendingDone(items: readonly PendingItem[] = []) {
  const snackbar = useSnackbar();
  const active = useRef(
    new Map<Id, { timer?: ReturnType<typeof setTimeout> }>(),
  );
  const [pending, setPending] = useState(
    new Map<Id, { row?: PendingItem; index: number; saved: boolean }>(),
  );
  useEffect(() => {
    const all = active.current;
    return () => {
      for (const job of all.values()) clearTimeout(job.timer);
      all.clear();
    };
  }, []);

  const done = (id: Id) => {
    const jobs = active.current;
    if (jobs.has(id)) return;
    const job: { timer?: ReturnType<typeof setTimeout> } = {};
    jobs.set(id, job);
    const index = items.findIndex((row) => row.id === id);
    const update = (saved: boolean) =>
      setPending((previous) =>
        new Map(previous).set(id, { row: items[index], index, saved }),
      );
    const release = () => {
      if (jobs.get(id) !== job) return;
      clearTimeout(job.timer);
      jobs.delete(id);
      setPending((previous) => {
        const next = new Map(previous);
        next.delete(id);
        return next;
      });
    };
    update(false);
    settle(
      localApi.transfersDone({ params: { id }, body: { date: deviceToday() } }),
      {
        failed: release,
        done: ({ transaction }) => {
          if (jobs.get(id) === job) {
            haptic("confirm");
            update(true);
            job.timer = setTimeout(
              release,
              motion.web.effectsDefault.duration + motion.web.exit.duration,
            );
          }
          snackbar.show({
            message: ACCOUNTS_COPY.doneMessage,
            action: {
              label: ACTIVITY_COPY.undo,
              onPress: () =>
                settle(
                  localApi.transactionsDelete({
                    params: { id: transaction.id },
                  }),
                  { done: release },
                ),
            },
          });
        },
      },
    );
  };
  // The store may publish before its promise resolves. Keep just the
  // departing card at its old index, with no second accessible action.
  const rows = [...items];
  const confirming = new Set<Id>();
  for (const [id, { row, index, saved }] of pending) {
    if (saved) confirming.add(id);
    if (row && !items.some((item) => item.id === id))
      rows.splice(index, 0, row);
  }
  return { rows, confirming, busy: pending, done };
}
