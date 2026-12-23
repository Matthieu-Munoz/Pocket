"use client";
import {
  REPORTS_COPY as C,
  type CommandInput,
  formatMoney,
  type Id,
  type LocalState,
  type MonthKey,
  monthInputFor,
  newId,
  planPocket,
  prevoirCommands,
  prevoirDraft,
  prevoirStep,
} from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import { useMonthsBundle, useRun } from "@/ui/close/months-store";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { ObjectSheet, useSheetDraft } from "@/ui/objects/sheet";
import { SheetError } from "@/ui/objects/sheet-error";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
// _Prévoir_'s sheet, loaded when it is first opened: the plan's margin, the
// object sheet and the write are not in the page's first load
// (e2e/first-load.spec.ts).
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { IconButton } from "@/ui/system/icon-button";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { type HabitRow, monthWord, type ReportsData } from "./reports-view";

/**
 * Where _Prévoir_ puts a new line (the lock doesn't say): the group that
 * holds the most live spending lines, the first in plan order on a tie.
 */
export function prevoirGroup(state: LocalState): Id | null {
  const count = new Map<Id, number>();
  for (const l of state.all("line"))
    if (l.archivedAt === null && l.kind === "spending")
      count.set(l.groupId, (count.get(l.groupId) ?? 0) + 1);
  const groups = state
    .all("group")
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  let best: Id | null = groups[0]?.id ?? null;
  let most = 0;
  for (const g of groups) {
    const n = count.get(g.id) ?? 0;
    if (n > most) {
      best = g.id;
      most = n;
    }
  }
  return best;
}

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
  open,
  habit,
  data,
  close,
}: {
  open: boolean;
  habit: HabitRow;
  data: ReportsData;
  close: () => void;
}) {
  const next = data.bundle.nextMonth.month;
  const plan = useMonthsBundle(
    (state) => ({
      margin: plannedMargin(state, next),
      groupId: prevoirGroup(state),
    }),
    [next],
  );
  if (!plan) return null;
  return (
    <PrevoirSheet
      open={open}
      habit={habit}
      data={data}
      {...plan}
      close={close}
    />
  );
}

function PrevoirSheet({
  open,
  habit,
  data,
  margin,
  groupId,
  close,
}: {
  open: boolean;
  habit: HabitRow;
  data: ReportsData;
  margin: number;
  groupId: Id | null;
  close: () => void;
}) {
  const run = useRun();
  const snackbar = useSnackbar();
  const existing =
    habit.habit.kind === "oneOff" ? data.bundle.surprisesLine : null;
  const { raw, entry, onKey, fill } = useSheetAmount(
    rawFromCents(habit.habit.suggested),
  );
  // Pressed, the figure becomes a field (HZ-42); − and + stay beside it.
  const [typing, setTyping] = useState(false);
  const figure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typing) figure.current?.querySelector("input")?.focus();
  }, [typing]);
  const amount = rawCents(raw) ?? 0;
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
  const step = (way: "less" | "more") =>
    fill(rawFromCents(prevoirStep(draft, way).amount));
  const send = (command: CommandInput) =>
    run<CommandInput["type"]>(command as never);
  async function add() {
    if (!groupId || busy || amount <= 0) return;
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
      open={open}
      onClose={close}
      title={one ? C.planOneOffsTitle : C.planTitle(habit.name)}
    >
      <Draft
        typed={typing && rawCents(raw) !== habit.habit.suggested && !busy}
      />
      <div className="grid gap-3">
        {/* Both hints sit before the stepper. The header clips them above
            and the projected margin is immediately below. */}
        <div className="flex items-center gap-2 [&_.pocket-tooltip]:top-auto [&_.pocket-tooltip]:bottom-0 [&_.pocket-tooltip]:start-auto [&_.pocket-tooltip]:end-full [&_.pocket-tooltip]:origin-right">
          <div
            ref={figure}
            className="me-auto min-w-0 [--entry-width:calc(min(100vw,26.875rem)-10rem)]"
          >
            <Reveal show fade swap={typing ? "field" : "figure"}>
              {typing ? (
                <div className="w-fit">
                  <small className="block text-object-detail text-pencil">
                    {C.perMonthFrom(next)}
                  </small>
                  <AmountEntry {...entry} readOnly={busy} />
                </div>
              ) : (
                <button
                  type="button"
                  className="state-layer block rounded-small text-start"
                  onClick={() => setTyping(true)}
                >
                  <small className="block text-object-detail text-pencil">
                    {C.perMonthFrom(next)}
                  </small>
                  <b
                    className="block text-headline-small-compact num-pencil"
                    aria-live="polite"
                  >
                    {money(draft.amount)}
                  </b>
                </button>
              )}
            </Reveal>
          </div>
          <IconButton
            variant="tonal"
            icon="remove"
            className="[&_.pocket-tooltip]:me-1"
            label={C.less}
            disabled={!draft.canLess}
            onClick={() => step("less")}
          />
          <IconButton
            variant="tonal"
            icon="add"
            className="[&_.pocket-tooltip]:me-[calc(var(--spacing-button)+var(--spacing)*3)]"
            label={C.more}
            disabled={!draft.canMore}
            onClick={() => step("more")}
          />
        </div>
        <MarginMoves
          from={money(draft.marginBefore)}
          to={money(draft.marginAfter)}
        />
        <Reveal show={Boolean(error)} className="[--reveal-gap:--spacing(3)]">
          <SheetError message={error} onRetry={add} />
        </Reveal>
        <Button loading={busy} disabled={amount <= 0} onClick={add}>
          {C.addToPlan}
        </Button>
        <Button variant="text" disabled={busy} onClick={close}>
          {C.later}
        </Button>
      </div>
      {typing ? (
        <SheetKeypad
          onKey={(key) => {
            if (!busy) onKey(key);
          }}
        />
      ) : null}
    </ObjectSheet>
  );
}

/** Leaving a typed figure asks first: said from inside the sheet. */
function Draft({ typed }: { typed: boolean }) {
  useSheetDraft(typed);
  return null;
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
