import {
  type Cents,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { monthListRows } from "./month-list-logic";
import { HIGHLIGHTED, StatusDot } from "./month-parts";
import {
  type MonthSwitcherInput,
  monthSwitcherState,
} from "./month-switcher-logic";
import { MonthSwitcherTitle } from "./month-switcher-title";

export type MonthSwitcherProps = MonthSwitcherInput & {
  /**
   * Today (Europe/Paris) and the month start rules: with both, the switcher
   * takes its title, dates, spoken label and note from `monthSwitcherText`,
   * and the title becomes the button that opens the month list.
   */
  today?: IsoDate;
  rules?: MonthStartRule[];
  /** Closed months, for the month list's dots and _Clôturé_. */
  closedMonths?: readonly MonthKey[];
  /** Net change to the shown closed month since its close: _Modifié après clôture : −12 €_. */
  lateChange?: Cents | null;
  /** Links (Server Components): the URL of another month, e.g. `/plan?month=…`. */
  hrefFor?: (month: MonthKey) => string;
  /** Buttons (Client Components). */
  onChange?: (month: MonthKey) => void;
  className?: string;
};

/**
 * Which budget month the page is about, its dates and status; chevrons to the
 * previous and next month within [min, max], and _Ce mois-ci_ away from the
 * current month (pocket-components § Month switcher, web page header variant).
 * Pass `hrefFor` or `onChange`.
 */
export function MonthSwitcher({
  hrefFor,
  onChange,
  className,
  today,
  rules,
  closedMonths,
  lateChange,
  ...input
}: MonthSwitcherProps) {
  const state = monthSwitcherState(input);
  const { month, current, closed = false } = input;
  const text =
    today && rules
      ? monthSwitcherText(month, today, rules, { closed, lateChange })
      : null;
  const dates = text ? text.range : state.dates;
  const go = (target: MonthKey | null) =>
    target === null
      ? { disabled: true }
      : hrefFor
        ? { href: hrefFor(target) }
        : { onClick: () => onChange?.(target) };

  let title: ReactNode;
  if (text && today && rules) {
    const rows = monthListRows({
      from: input.min,
      to: input.max,
      selected: month,
      current,
      today,
      rules,
      closedMonths: closed
        ? [...(closedMonths ?? []), month]
        : (closedMonths ?? []),
    });
    title = (
      <MonthSwitcherTitle
        title={text.title}
        spoken={text.spoken}
        isCurrent={text.isCurrent}
        closed={closed}
        rows={rows}
        hrefs={
          hrefFor
            ? Object.fromEntries(rows.map((r) => [r.month, hrefFor(r.month)]))
            : undefined
        }
        onChange={hrefFor ? undefined : onChange}
        current={current}
      />
    );
  } else {
    title = (
      <>
        <span
          aria-hidden
          // The current month is marked with the highlighter (rebrand § Surligneur; D21: a text-box fill).
          className={cx(month === current && HIGHLIGHTED)}
        >
          {state.title}
        </span>
        <StatusDot closed={closed} />
        <span className="sr-only">{state.spoken}</span>
      </>
    );
  }

  const changed = closed && lateChange != null && lateChange !== 0;

  return (
    <div
      className={cx("flex flex-wrap items-center gap-x-1 gap-y-1", className)}
    >
      <IconButton
        icon="chevron_left"
        label="Mois précédent"
        {...go(state.prev)}
      />
      {/* titleLarge at compact, as in Android's bar; headlineLarge from medium,
          where the switcher heads the page (pocket-components § Month switcher). */}
      {/* A div: the title button's month list (a dialog) can't sit in a <p>. */}
      <div className="flex items-center gap-2 px-1 text-title-large medium:text-headline-large text-on-surface">
        {title}
      </div>
      <IconButton
        icon="chevron_right"
        label="Mois suivant"
        {...go(state.next)}
      />
      {dates || text?.note ? (
        <div className="ms-2 flex flex-col">
          {dates ? (
            <span
              aria-hidden
              className="text-body-small text-on-surface-variant"
            >
              {dates}
            </span>
          ) : null}
          {/* Under the dates on web: a future month, or a closed month changed since (labelSmall, onSurfaceVariant). */}
          {text?.note ? (
            <span className="flex items-center gap-1 text-label-small text-on-surface-variant">
              {changed ? <Icon name="edit_calendar" size={18} /> : null}
              {text.note}
            </span>
          ) : null}
        </div>
      ) : null}
      {state.isCurrent ? null : (
        <Button
          variant="text"
          className="ms-auto"
          {...(hrefFor
            ? { href: hrefFor(current) }
            : { onClick: () => onChange?.(current) })}
        >
          Ce mois-ci
        </Button>
      )}
    </div>
  );
}
