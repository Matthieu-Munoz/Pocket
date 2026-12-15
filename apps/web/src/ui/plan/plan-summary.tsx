import {
  formatMoney,
  type MonthKey,
  type MonthStartRule,
  monthWords,
  NBSP,
  openingLabelOf,
  type PlanSummary,
  planReceiptLabel,
  withDe,
} from "@pocket/shared";
import { MoneyInText, MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";

/**
 * Plan's three figures for the month as a receipt (plan.md § Android layout
 * notes, audit P1), all in pencil: _Revenus prévus_ and _Dépenses prévues_
 * (`bodyLarge` labels, `amount.title` figures, the minus the equation's
 * operator), a 1px `outlineVariant` rule, then _Marge prévue_ (`titleMedium`,
 * `amount.display`), the result of the two rows above. Sized to its content
 * on a white object (rebrand § Components), its figures on the list's amount
 * column. Read as one stop in the receipt's order. A negative margin keeps
 * its real minus and adds a sentence, no colour. The first month starts from
 * its balances: _Sur tes comptes au 15 décembre_ leads, in ink (real money);
 * `rules` name the day.
 */
export function PlanSummaryFigures({
  summary,
  month,
  current,
  rules,
  className,
}: {
  summary: PlanSummary;
  month: MonthKey;
  current: MonthKey;
  rules?: MonthStartRule[];
  className?: string;
}) {
  return (
    <section
      aria-label={`Plan ${withDe(monthWords(month, current))}`}
      className={cx(
        "flex w-fit max-w-full max-[18.75rem]:w-full flex-col gap-2 rounded-extra-large bg-object px-4 py-4",
        className,
      )}
    >
      <p className="sr-only">{planReceiptLabel(summary, rules)}</p>
      <div
        aria-hidden="true"
        className="grid grid-cols-[minmax(0,auto)_auto] max-[18.75rem]:grid-cols-[minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 medium:gap-x-8"
      >
        {summary.opening === undefined ? null : (
          <>
            <span className="text-body-large text-on-surface-variant">
              {openingLabelOf(rules)}
            </span>
            <MoneyText
              cents={summary.opening}
              size="title"
              inRow
              settles={month}
              className="justify-self-end whitespace-nowrap"
            />
          </>
        )}
        <span className="text-body-large text-on-surface-variant">
          Revenus prévus
        </span>
        <MoneyText
          cents={summary.income}
          style="pencil"
          size="title"
          inRow
          settles={month}
          className="justify-self-end whitespace-nowrap"
        />
        <span className="text-body-large text-on-surface-variant">
          Dépenses prévues
        </span>
        <span className="justify-self-end whitespace-nowrap text-amount-title text-pencil">
          {`−${NBSP}`}
          <MoneyText
            cents={summary.expenses}
            style="pencil"
            size="title"
            inRow
            settles={month}
          />
        </span>
        <span className="col-span-2 max-[18.75rem]:col-span-1 my-1 h-px bg-outline-variant" />
        <span className="text-title-medium text-on-surface">Marge prévue</span>
        <MoneyText
          cents={summary.margin}
          style="pencil"
          size="display"
          inRow
          settles={month}
          className="justify-self-end whitespace-nowrap"
        />
      </div>
      {summary.margin < 0 ? (
        <p className="max-w-80 text-body-medium text-on-surface-variant">
          <MoneyInText
            text={`Le plan dépasse les revenus de ${formatMoney(-summary.margin)}.`}
          />
        </p>
      ) : null}
    </section>
  );
}
