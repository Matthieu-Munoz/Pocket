"use client";
// `useRun` (local-data.tsx) answering what was written too, for an _Annuler_
// that puts the records back (`undoably`). A module of its own: every screen
// loads `useRun`, only Plan needs this.
import type {
  CommandInput,
  CommandOutcome,
  CommandType,
  ResultOf,
} from "@pocket/shared";
import { useCallback } from "react";
import { NoLeaderError, useOptionalStoreActions } from "@/local";
import { useRecordRevision } from "@/local/react";
import { ownChange } from "@/ui/pocket/own-change";
import { commandResult } from "./local-data";

type Done<R> = Exclude<CommandOutcome<R>, { error: unknown }>;

/** Runs a command; what it wrote and its result, or throws on a refusal. */
export type Send = <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => Promise<Done<ResultOf<T>>>;

export function commandDone<R>(outcome: CommandOutcome<R>): Done<R> {
  commandResult(outcome);
  return outcome as Done<R>;
}

export function useSend(): Send {
  const revision = useRecordRevision();
  const run = useOptionalStoreActions()?.run ?? null;
  return useCallback(
    async <T extends CommandType>(
      command: Extract<CommandInput, { type: T }>,
    ): Promise<Done<ResultOf<T>>> => {
      if (!run) throw new NoLeaderError();
      return ownChange(async () => commandDone(await run(command)), revision);
    },
    [run, revision],
  ) as Send;
}
