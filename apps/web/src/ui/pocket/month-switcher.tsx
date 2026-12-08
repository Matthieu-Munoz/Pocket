import type { MonthKey } from "@pocket/shared";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { IconButton } from "@/ui/system/icon-button";
import {
  type MonthSwitcherInput,
  monthSwitcherState,
} from "./month-switcher-logic";

export type MonthSwitcherProps = MonthSwitcherInput & {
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
  ...input
}: MonthSwitcherProps) {
  const state = monthSwitcherState(input);
  const go = (month: MonthKey | null) =>
    month === null
      ? { disabled: true }
      : hrefFor
        ? { href: hrefFor(month) }
        : { onClick: () => onChange?.(month) };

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
      <p className="flex items-center gap-2 px-1 text-title-large min-[600px]:text-headline-large text-on-surface">
        <span
          aria-hidden
          // The current month is marked with the highlighter (rebrand § Surligneur; D21: a text-box fill).
          className={cx(
            input.month === input.current &&
              "-mx-1 rounded-extra-small bg-highlight px-1 text-on-highlight",
          )}
        >
          {state.title}
        </span>
        <span
          aria-hidden
          className={cx(
            "size-status-dot shrink-0 rounded-full",
            input.closed ? "bg-ink" : "border-[1.5px] border-pencil-line",
          )}
        />
        <span className="sr-only">{state.spoken}</span>
      </p>
      <IconButton
        icon="chevron_right"
        label="Mois suivant"
        {...go(state.next)}
      />
      {state.dates ? (
        <span
          aria-hidden
          className="ms-2 text-body-small text-on-surface-variant"
        >
          {state.dates}
        </span>
      ) : null}
      {state.isCurrent ? null : (
        <Button
          variant="text"
          className="ms-auto"
          {...(hrefFor
            ? { href: hrefFor(input.current) }
            : { onClick: () => onChange?.(input.current) })}
        >
          Ce mois-ci
        </Button>
      )}
    </div>
  );
}
