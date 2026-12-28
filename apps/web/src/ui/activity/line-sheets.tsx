"use client";

import {
  type Cents,
  type Id,
  type IsoDate,
  type Line,
  ledgerCalendar,
  lineMonthOf,
  type MonthKey,
  monthInputFor,
  movedMessage,
  planFor,
} from "@pocket/shared";
import { apiErrorMessage } from "@/lib/api";
import { useBundle } from "@/local/react";
import { tried } from "@/ui/discover/tried";
import { useStoreWriter } from "@/ui/plan/local-data";
import { MoveSheet } from "@/ui/plan/move-sheet";
import { OverrideDialog } from "@/ui/plan/overrides-section";
import { putBackOverrides } from "@/ui/plan/plan-writes";
import { useSnackbar } from "@/ui/system/snackbar";
import type { LineSheetAsk } from "./line-menu";

/**
 * _Changer pour ce mois seulement_ and _Prendre sur une autre ligne_ for the
 * line Activité shows: Plan's sheets, the month fixed on the one shown, each
 * write with its _Annuler_.
 */
export function LineSheets({
  ask,
  line,
  month,
  today,
  onClose,
}: {
  ask: LineSheetAsk | null;
  line: Line;
  month: MonthKey;
  today: IsoDate;
  onClose: () => void;
}) {
  const { run, state } = useStoreWriter();
  const snackbar = useSnackbar();
  const view = useBundle(
    (s) => {
      const input = monthInputFor(s, month);
      const row = planFor(month, input).find((p) => p.line.id === line.id);
      return {
        input,
        rules: input.rules,
        current: lineMonthOf(line, today, ledgerCalendar(s)),
        planned: row?.planned ?? null,
        carried: row?.carried ?? 0,
      };
    },
    [month, line, today],
  );
  if (!view) return null;
  const done = (message: string, undo: () => Promise<void>) =>
    snackbar.show(message, {
      label: "Annuler",
      onAction: () =>
        void undo().catch((error: unknown) =>
          snackbar.show(apiErrorMessage(error)),
        ),
    });
  const override = async (at: MonthKey, amount: Cents) => {
    const before = state()
      .all("lineOverride")
      .find((o) => o.lineId === line.id && o.month === at);
    await run<"lineOverride.put">({
      type: "lineOverride.put",
      lineId: line.id,
      month: at,
      body: { amount },
    });
    if (amount !== 0) tried("month");
    onClose();
    done("Modification enregistrée", () =>
      putBackOverrides(run, [
        { lineId: line.id, month: at, amount: before?.amount ?? null },
      ]),
    );
  };
  const move = async (
    to: Line,
    { id, from, amount }: { id: Id; from: Line; amount: Cents },
  ) => {
    const { previous } = await run<"plan.move">({
      type: "plan.move",
      body: { id, month, fromLineId: from.id, toLineId: to.id, amount },
    });
    onClose();
    done(movedMessage(amount, from.name, to.name), () =>
      putBackOverrides(run, previous),
    );
  };
  const { planned } = view;
  return (
    <>
      <OverrideDialog
        open={ask?.kind === "overrideMonth"}
        fixed
        line={line}
        month={month}
        current={view.current}
        rules={view.rules}
        plannedIn={planned === null ? undefined : () => planned + view.carried}
        carriedIn={() => view.carried}
        onClose={onClose}
        onSave={override}
      />
      <MoveSheet
        ask={ask?.kind === "move" ? { line, over: ask.amount } : null}
        input={view.input}
        current={view.current}
        today={today}
        onClose={onClose}
        onMove={move}
      />
    </>
  );
}
