"use client";
import {
  REPORTS_COPY as C,
  type CommandInput,
  formatMoney,
  monthWord,
  newId,
  prevoirCommands,
  prevoirDraft,
  prevoirStep,
  type RapportsView,
} from "@pocket/shared";
import { useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useRun } from "@/ui/close/months-store";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SheetError } from "@/ui/objects/sheet-error";
import { Button } from "@/ui/system/button";
import { IconButton } from "@/ui/system/icon-button";
import { useSnackbar } from "@/ui/system/snackbar";
import { ReportBar, SectionHead } from "./reports-bars";
import {
  type HabitRow,
  monthUnplannedRows,
  type ReportsData,
  unplannedRows,
} from "./reports-view";

const ROWS = "flex min-h-10 items-baseline justify-between gap-3 py-1.5";

/**
 * _Ce qui n’était pas prévu_ over the closed months: the margin's share,
 * then what comes back, each opening on its purchases and _Prévoir_; while
 * a month is read, _Pas prévu en octobre_.
 */
export function Unplanned({
  data,
  view,
  open,
  onToggle,
}: {
  data: ReportsData;
  view: RapportsView;
  /** The habit opened (its key): the page keeps it across its two layouts. */
  open: string | null;
  onToggle: (key: string) => void;
}) {
  const [sheet, setSheet] = useState<HabitRow | null>(null);
  const month = monthUnplannedRows(view);
  if (month)
    return (
      <section aria-label={month.title}>
        <SectionHead title={month.title} perMonth={false} />
        <ul>
          {month.rows.map((r) => (
            <li key={r.key} className={ROWS}>
              <span className="min-w-0 text-body-large wrap-anywhere">
                {r.name}
              </span>
              <b className="flex-none num-ink font-semibold">{r.amount}</b>
            </li>
          ))}
        </ul>
        {month.late ? (
          <p className="mt-1 text-object-label-loose text-pencil">
            {month.late}
          </p>
        ) : null}
      </section>
    );
  const all = unplannedRows(view, data);
  if (!all) return null;
  return (
    <section aria-label={C.unplannedTitle}>
      <SectionHead title={C.unplannedTitle} perMonth />
      {all.share ? (
        <p className="-mt-1.5 mb-2.5 text-object-label-loose text-pencil">
          {all.share.bold ? (
            <b className="font-semibold text-on-surface">{all.share.bold}</b>
          ) : null}
          {all.share.rest}
        </p>
      ) : null}
      <ul className="flex flex-col gap-(--spacing-spending-bar-gap)">
        {all.rows.map((h) => (
          <ReportBar
            key={h.key}
            barKey={h.key}
            name={h.name}
            small={h.meta}
            color={null}
            level={h.level}
            amount={h.amount}
            open={open === h.key}
            onToggle={() => onToggle(h.key)}
          >
            <ul>
              {h.purchases.map((p) => (
                <li key={p.key} className={ROWS}>
                  <span className="min-w-0 text-body-large wrap-anywhere">
                    {p.name}
                    {p.month ? " " : null}
                    {p.month ? (
                      <small className="text-object-detail text-pencil">
                        {p.month}
                      </small>
                    ) : null}
                  </span>
                  <b className="flex-none num-ink font-semibold">{p.amount}</b>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              {h.plan ? (
                <Button
                  variant="tonal"
                  size="object"
                  aria-haspopup="dialog"
                  onClick={() => setSheet(h)}
                >
                  {h.plan}
                </Button>
              ) : (
                <p className="text-object-label-loose text-pencil">
                  {h.inPlan}
                </p>
              )}
            </div>
          </ReportBar>
        ))}
      </ul>
      {sheet ? (
        <Prevoir
          key={sheet.key}
          habit={sheet}
          data={data}
          close={() => setSheet(null)}
        />
      ) : null}
    </section>
  );
}

/**
 * _Prévoir_ (the lock's sheet): the amount from the next month, rounded
 * up, with − and + by its step, the margin it leaves, then one write that
 * the snackbar can undo.
 */
function Prevoir({
  habit,
  data,
  close,
}: {
  habit: HabitRow;
  data: ReportsData;
  close: () => void;
}) {
  const run = useRun();
  const snackbar = useSnackbar();
  const [draft, setDraft] = useState(() =>
    prevoirDraft(habit.habit, habit.habit.suggested, data.margin),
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
      <div className="grid gap-3 tabular">
        <div className="flex items-center gap-2">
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
            label={C.less}
            disabled={!draft.canLess}
            onClick={() => setDraft(prevoirStep(draft, "less"))}
          />
          <IconButton
            variant="tonal"
            icon="add"
            label={C.more}
            disabled={!draft.canMore}
            onClick={() => setDraft(prevoirStep(draft, "more"))}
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
      {text.slice(0, at)}
      <b className="font-semibold text-on-surface">{to}</b>
      {text.slice(at + to.length)}
    </p>
  );
}
