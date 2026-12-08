import {
  formatMoney,
  formatMonth,
  type MonthKey,
  monthName,
  type PlanSummary,
  parseMonthKey,
} from "@pocket/shared";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";

/** _décembre_, or _janvier 2027_ outside the current year. */
export function monthInText(month: MonthKey, current: MonthKey): string {
  const [y, m] = parseMonthKey(month);
  const [cy] = parseMonthKey(current);
  return y === cy ? monthName(m, "long") : formatMonth(month, "long");
}

/**
 * Plan's three figures for the month (plan.md § Content hierarchy), all in
 * pencil: _Revenus prévus_, _Dépenses prévues_, _Marge prévue_; a negative
 * margin keeps the real minus and adds a sentence, no color. A white object
 * on the tinted page (rebrand § Components).
 */
export function PlanSummaryFigures({
  summary,
  month,
  current,
  className,
}: {
  summary: PlanSummary;
  month: MonthKey;
  current: MonthKey;
  className?: string;
}) {
  const figures = [
    { label: "Revenus prévus", cents: summary.income },
    { label: "Dépenses prévues", cents: summary.expenses },
    { label: "Marge prévue", cents: summary.margin },
  ];
  return (
    <section
      aria-label={`Plan de ${monthInText(month, current)}`}
      className={cx(
        "flex flex-col gap-2 rounded-extra-large bg-object px-5 py-4",
        className,
      )}
    >
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {figures.map((f) => (
          <div key={f.label} className="flex flex-col">
            <dt className="text-body-medium text-on-surface-variant">
              {f.label}
            </dt>
            <dd>
              <MoneyText cents={f.cents} style="pencil" size="title" />
            </dd>
          </div>
        ))}
      </dl>
      {summary.margin < 0 ? (
        <p className="text-body-medium text-on-surface-variant">
          {`Le plan dépasse les revenus de ${formatMoney(-summary.margin)}.`}
        </p>
      ) : null}
    </section>
  );
}
