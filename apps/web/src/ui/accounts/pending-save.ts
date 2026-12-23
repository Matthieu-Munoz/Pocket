"use client";

import {
  COMPTES_COPY as copy,
  type Id,
  type PendingShown,
} from "@pocket/shared";
import { useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { NoLeaderError } from "@/local";
import { useLocalToday, useRun } from "@/ui/plan/local-data";
import { useSnackbar } from "@/ui/system/snackbar";
import { useRequiredWrite } from "./comptes-write";
import {
  type PendingAction,
  type SheetWriter,
  saveOnce,
  savePending,
} from "./pending-write";

export type SavePending = (
  id: Id,
  action: PendingAction,
  shown?: PendingShown,
) => Promise<void>;

/** What a sheet or a slip reads and writes with. */
export function useSheetWriter(): SheetWriter {
  const latest = useLatestStore();
  const snackbar = useSnackbar();
  const run = useRun();
  const today = useLocalToday();
  const write = useRequiredWrite();
  return {
    today,
    run,
    ignore: (cmd) => write(cmd, copy.goneTransfer),
    latest: () => {
      const state = latest().state;
      if (!state) throw new NoLeaderError();
      return state;
    },
    show: (message, undo) =>
      snackbar.show(
        message,
        undo
          ? {
              label: copy.undo,
              onAction: async () => {
                try {
                  await undo();
                } catch (error) {
                  snackbar.show(apiErrorMessage(error));
                }
              },
            }
          : undefined,
      ),
  };
}

/** The stack and its detail share this save. The stack owns its feedback
 * and only puts the slip away after the returned promise resolves. */
export function usePendingSave(): SavePending {
  const writer = useSheetWriter();
  const [once] = useState(saveOnce);
  return (id, action, shown) =>
    once(id, () => savePending(writer, id, action, shown));
}
