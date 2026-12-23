"use client";
import { REPORTS_COPY as C, type RapportsView } from "@pocket/shared";
import { lazy, Suspense, useState } from "react";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { useBarHold } from "@/ui/system/use-bar-hold";
import { ReportBar, SectionHead } from "./reports-bars";
import {
  type HabitRow,
  monthUnplannedRows,
  type ReportsData,
  unplannedRows,
} from "./reports-view";

const Prevoir = lazy(() => import("./prevoir"));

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
  const all = unplannedRows(view, data);
  // Closed, the sheet keeps what it was opened on while it leaves; `round`
  // starts its form again.
  const [sheet, setSheet] = useState<{
    habit: HabitRow;
    open: boolean;
    round: number;
  } | null>(null);
  const close = () => setSheet((s) => s && { ...s, open: false });
  const { list, still, press } = useBarHold<HTMLUListElement>(open);
  // A sync can schedule this habit while its sheet is open. It closes, so a
  // later deletion cannot reopen an obsolete draft.
  const habit = all?.rows.find((h) => h.key === sheet?.habit.key && h.plan);
  if (sheet?.open && !habit) close();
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
            <MoneyInText text={month.late} />
          </p>
        ) : null}
      </section>
    );
  if (!all) return null;
  return (
    <section aria-label={C.unplannedTitle}>
      <SectionHead title={C.unplannedTitle} perMonth />
      {all.share ? (
        <p className="-mt-1.5 mb-2.5 text-object-label-loose text-pencil">
          {all.share.bold ? (
            <b className="font-semibold text-on-surface">{all.share.bold}</b>
          ) : null}
          <MoneyInText text={all.share.rest} />
        </p>
      ) : null}
      <ul ref={list} className="flex flex-col gap-(--spacing-spending-bar-gap)">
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
            still={still === h.key}
            onToggle={() => {
              press(h.key);
              onToggle(h.key);
            }}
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
            {h.plan ? (
              <div className="mt-3">
                <Button
                  variant="tonal"
                  size="object"
                  aria-haspopup="dialog"
                  onClick={() =>
                    setSheet((s) => ({
                      habit: h,
                      open: true,
                      round: (s?.round ?? 0) + 1,
                    }))
                  }
                >
                  {h.plan}
                </Button>
              </div>
            ) : h.inPlan ? (
              <p className="mt-3 text-object-label-loose text-pencil">
                <MoneyInText text={h.inPlan} />
              </p>
            ) : null}
          </ReportBar>
        ))}
      </ul>
      {sheet ? (
        <Suspense fallback={null}>
          <Prevoir
            key={sheet.round}
            open={sheet.open}
            habit={habit ?? sheet.habit}
            data={data}
            close={close}
          />
        </Suspense>
      ) : null}
    </section>
  );
}
