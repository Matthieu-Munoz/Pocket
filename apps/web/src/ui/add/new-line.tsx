"use client";
// The line that wasn't there, made over the operation (patterns § Pickers:
// _its editor opens over the draft, and what it makes comes back chosen_;
// LG-17, LG-60): Plan's own line editor in a dialog. Loaded on press.
import {
  budgetMonthOf,
  type Line,
  listAccountsOf,
  listGroupsOf,
  listPotsOf,
  monthInputFor,
  type NewLineStart,
  type PlanAheadStart,
  settingsResponseOf,
  UNDATED_COPY,
} from "@pocket/shared";
import type { HTMLAttributes, SyntheticEvent } from "react";
import { useBundle, useToday } from "@/local/react";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm } from "@/ui/plan/line-form";
import { NEW_LINE } from "@/ui/plan/plan-copy";
import { Dialog } from "@/ui/system/dialog";

// Its closing is its own, not Add's dialog around it.
const stop = {
  onClose: (event: SyntheticEvent) => event.stopPropagation(),
  onCancel: (event: SyntheticEvent) => event.stopPropagation(),
} as HTMLAttributes<HTMLDivElement>;

export default function NewLineDialog({
  open,
  start,
  round,
  onClose,
  onSaved,
}: {
  open: boolean;
  start: NewLineStart | PlanAheadStart;
  /** New at each opening: the form starts again. */
  round: number;
  onClose: () => void;
  onSaved: (line: Line) => void;
}) {
  const today = useToday();
  const data = useBundle(
    (state) => {
      const { settings, rules } = settingsResponseOf(state);
      return {
        input: monthInputFor(state, start.startMonth),
        groups: listGroupsOf(state),
        accounts: listAccountsOf(state),
        pots: listPotsOf(state),
        current: budgetMonthOf(today, rules),
        defaultAccountId: settings.defaultAccountId,
      };
    },
    [today, start],
  );
  return (
    <div className="contents" {...stop}>
      <Dialog
        open={open}
        onClose={onClose}
        title={"undated" in start ? UNDATED_COPY.newTitle : NEW_LINE}
        form
      >
        {open && data ? (
          <LineEditor
            key={round}
            hosted
            autoFocus
            input={data.input}
            today={today}
            initial={{
              ...emptyLineForm({
                groupId: start.groupId ?? "",
                kind: start.kind,
                undated: "undated" in start,
                startMonth: start.startMonth,
                defaultAccountId: data.defaultAccountId,
              }),
              name: start.name,
              ...("amount" in start && start.amount > 0
                ? { amount: start.amount }
                : {}),
              dueDay: start.dueDay === null ? "" : String(start.dueDay),
            }}
            groups={data.groups}
            accounts={data.accounts}
            pots={data.pots}
            current={data.current}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </Dialog>
    </div>
  );
}
