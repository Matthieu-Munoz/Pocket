"use client";
import {
  REPORTS_COPY as C,
  type CommandInput,
  formatMoney,
  type LocalState,
  type MonthKey,
  monthInputFor,
  newId,
  planPocket,
  prevoirCommands,
  prevoirDraft,
  prevoirStep,
} from "@pocket/shared";
import { useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useMonthsBundle, useRun } from "@/ui/close/months-store";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SheetError } from "@/ui/objects/sheet-error";
// _Prévoir_'s sheet, loaded when it is first opened: the plan's margin, the
// object sheet and the write are not in the page's first load
// (e2e/first-load.spec.ts).
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { IconButton } from "@/ui/system/icon-button";
import { useSnackbar } from "@/ui/system/snackbar";
import { type HabitRow, monthWord, type ReportsData } from "./reports-view";

/**
 * _Marge prévue_ of `month` as Plan says it: what _Prévoir_ draws on.
 */
export function plannedMargin(state: LocalState, month: MonthKey): number {
  return planPocket(monthInputFor(state, month)).margin;
}

/**
 * _Prévoir_ (the lock's sheet): the amount from the next month, rounded
 * up, with − and + by its step, the margin it leaves, then one write that
 * the snackbar can undo.
 */
export default function Prevoir({
  habit,
  data,
  close,
}: {
  habit: HabitRow;
  data: ReportsData;
  close: () => void;
}) {
  const next = data.bundle.nextMonth.month;
  const margin = useMonthsBundle((s) => plannedMargin(s, next), [next]);
  if (margin === null) return null;
  return (
    <PrevoirSheet habit={habit} data={data} margin={margin} close={close} />
  );
}

function PrevoirSheet({
  habit,
  data,
  margin,
  close,
}: {
  habit: HabitRow;
  data: ReportsData;
  margin: number;
  close: () => void;
}) {
  const run = useRun();
  const snackbar = useSnackbar();
  const existing =
    habit.habit.kind === "oneOff" ? data.bundle.surprisesLine : null;
  const [amount, setAmount] = useState(habit.habit.suggested);
  const draft = prevoirDraft(
    habit.habit,
    amount,
    margin,
    existing?.ended ? 0 : (existing?.override ?? existing?.amount),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const one = habit.habit.kind === "oneOff";
  const name = one ? C.surprisesLine : habit.name;
  const next = monthWord(data.bundle.nextMonth.month);
  const money = (cents: number) => formatMoney(cents);
  const send = (command: CommandInput) =>
    run<CommandInput["type"]>(command as never);
  async function add() {
    const { groupId } = data;
    if (!groupId || busy) return;
    setBusy(true);
    setError("");
    try {
      const { write, undo } = prevoirCommands(data.bundle, {
        habit: habit.habit,
        name,
        amount: draft.amount,
        groupId,
        id: newId(),
      });
      await send(write);
      close();
      snackbar.show(C.plannedSnack(name, money(draft.amount), next), {
        label: C.undo,
        onAction: () => {
          void send(undo).catch((e) => snackbar.show(apiErrorMessage(e)));
        },
      });
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            `[data-report-bar="${CSS.escape(habit.key)}"] button`,
          )
          ?.focus({ preventScroll: true }),
      );
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <ObjectSheet
      open
      onClose={close}
      title={one ? C.planOneOffsTitle : C.planTitle(habit.name)}
    >
      <div className="grid gap-3">
        {/* Both hints sit before the stepper. The header clips them above
            and the projected margin is immediately below. */}
        <div className="flex items-center gap-2 [&_.pocket-tooltip]:top-auto [&_.pocket-tooltip]:bottom-0 [&_.pocket-tooltip]:start-auto [&_.pocket-tooltip]:end-full [&_.pocket-tooltip]:origin-right">
          <span className="me-auto">
            <small className="block text-object-detail text-pencil">
              {C.perMonthFrom(next)}
            </small>
            <b
              className="block text-headline-small-compact num-pencil"
              aria-live="polite"
            >
              {money(draft.amount)}
            </b>
          </span>
          <IconButton
            variant="tonal"
            icon="remove"
            className="[&_.pocket-tooltip]:me-1"
            label={C.less}
            disabled={!draft.canLess}
            onClick={() => setAmount(prevoirStep(draft, "less").amount)}
          />
          <IconButton
            variant="tonal"
            icon="add"
            className="[&_.pocket-tooltip]:me-[calc(var(--spacing-button)+var(--spacing)*3)]"
            label={C.more}
            disabled={!draft.canMore}
            onClick={() => setAmount(prevoirStep(draft, "more").amount)}
          />
        </div>
        <MarginMoves
          from={money(draft.marginBefore)}
          to={money(draft.marginAfter)}
        />
        {error ? <SheetError message={error} onRetry={add} /> : null}
        <Button loading={busy} onClick={add}>
          {C.addToPlan}
        </Button>
        <Button variant="text" disabled={busy} onClick={close}>
          {C.later}
        </Button>
      </div>
    </ObjectSheet>
  );
}

/** _Ta marge prévue passe de 582,35 € à **142,35 €**._ */
function MarginMoves({ from, to }: { from: string; to: string }) {
  const text = C.marginMoves(from, to);
  const at = text.lastIndexOf(to);
  return (
    <p className="text-object-label-loose text-pencil">
      <MoneyInText text={text.slice(0, at)} />
      <b className="font-semibold text-on-surface">
        <MoneyInText text={to} />
      </b>
      {text.slice(at + to.length)}
    </p>
  );
}
