"use client";

import {
  budgetMonthOf,
  capitalize,
  HOME_COPY,
  monthName,
  monthSwitcherText,
  parseMonthKey,
  setupSlip,
  toDoLabel,
} from "@pocket/shared";
import { useId, useRef } from "react";
import {
  HEADER_ACTIONS,
  HEADER_GRID,
  HEADER_ROW,
  HEADER_TITLE,
} from "@/ui/bars/month-header";
import { DryFigure } from "@/ui/objects/figure";
import { MONTH_COLUMN } from "@/ui/objects/page-column";
import { SinglePocket } from "@/ui/objects/pocket-frame";
import { Spoken } from "@/ui/objects/spoken";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { BAR_ICON_END } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { useShownMark } from "@/ui/system/use-shown-mark";
import type { HomeData } from "./home-data";

type BeforeSetup = Extract<HomeData, { kind: "setup" }>;

/** The month the budget is in, once step 1 has said when one starts; else the calendar's. */
function monthWords({ today, rules }: Pick<BeforeSetup, "today" | "rules">) {
  if (rules.length > 0) {
    const text = monthSwitcherText(budgetMonthOf(today, rules), today, rules);
    return { title: text.title, range: text.range };
  }
  const [, month] = parseMonthKey(today.slice(0, 7) as never);
  return { title: capitalize(monthName(month, "long")), range: null };
}

/**
 * Home before setup is done, as locked (docs/design/prototypes/decouverte):
 * one slip in the mouth of a dry pocket, and nothing to choose between yet:
 * no other month and no Add button while it shows (`data-no-add`,
 * globals.css).
 */
export function HomeBeforeSetup({ data }: { data: BeforeSetup }) {
  const page = useRef<HTMLDivElement>(null);
  const mark = useShownMark(page, "data-no-add");
  const waiting = useId();
  const slip = setupSlip(data.resume);
  const { title, range } = monthWords(data);
  return (
    <div ref={page} {...mark} className={cx(MONTH_COLUMN, "medium:pb-12")}>
      <header className={HEADER_ROW}>
        <div className={HEADER_GRID}>
          <div className={cx(HEADER_TITLE, "flex-col items-start")}>
            <h1 className="py-0.5 text-headline-small text-on-surface medium:text-headline-large">
              {title}
            </h1>
            {range === null ? null : (
              <p className="text-body-small text-on-surface-variant medium:text-body-medium">
                {range}
              </p>
            )}
          </div>
          <div className={cx(HEADER_ACTIONS, "medium:hidden")}>
            <IconButton
              icon="settings"
              label="Réglages"
              href="/settings"
              className={BAR_ICON_END}
            />
          </div>
        </div>
      </header>
      <div className="expanded:max-w-135">
        <SinglePocket
          slips={
            <section aria-labelledby={waiting} className="px-2">
              <h2 id={waiting} className="sr-only">
                {toDoLabel(1)}
              </h2>
              <div
                data-tip=""
                className="obj-slip flex flex-col justify-center gap-x-3 gap-y-2 @min-object-md/pocket:flex-row @min-object-md/pocket:items-center"
              >
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <p className="text-object-name/5.25 font-semibold">
                    {slip.title}
                  </p>
                  <p className="text-object-detail text-pencil">
                    {slip.detail}
                  </p>
                </div>
                <Button
                  size="object"
                  variant="tonal"
                  href={data.href}
                  className="self-start @min-object-md/pocket:self-center"
                >
                  <Spoken name={slip.spoken}>{slip.button}</Spoken>
                </Button>
              </div>
            </section>
          }
        >
          <DryFigure label={HOME_COPY.heroLabel} />
        </SinglePocket>
      </div>
    </div>
  );
}
