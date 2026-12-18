"use client";
import {
  REPORTS_COPY as C,
  capitalize,
  type MonthKey,
  type RapportsView,
} from "@pocket/shared";
import { useEffect, useRef } from "react";
import { Reader } from "@/ui/ahead/month-reader";
import { percent } from "@/ui/objects/look";
import { PocketClose } from "@/ui/objects/pocket-close";
import { Pocket } from "@/ui/objects/pocket-pager";
import { TotalFigure } from "@/ui/objects/total-figure";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { closeUrl, columnLabels, monthWord, pocketWords } from "./reports-view";

/** reports.month.change-the-breakdown-month: a length eases from where it is painted. */
export const GROW =
  "motion-safe:duration-(--budget-plan) motion-safe:ease-(--easing-standard-spatial-default)";

/**
 * The lock's pocket (rapports/app.js `pocket()`): what was saved, one
 * sentence, then one column per month, which are the page's one control
 * (`reports.chart.select-a-month`). A month to close waits in its mouth.
 */
export function ReportsPocket({
  view,
  onRead,
}: {
  view: RapportsView;
  onRead: (month: MonthKey | null) => void;
}) {
  const words = pocketWords(view);
  const reader = useRef<HTMLDivElement>(null);
  const { columns, reading } = view;
  const at = reading ? columns.findIndex((c) => c.month === reading) : -1;
  const index = at < 0 ? null : at;
  const read = (i: number) => onRead(columns[i]?.month ?? null);
  const back = () => {
    onRead(null);
    reader.current?.focus({ preventScroll: true });
  };
  // Escape comes back to all of them from anywhere on the page, a sheet aside.
  useEffect(() => {
    if (reading === null) return;
    function leave(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        onRead(null);
    }
    document.addEventListener("keydown", leave);
    return () => document.removeEventListener("keydown", leave);
  }, [onRead, reading]);

  const max = Math.max(1, ...columns.map((c) => c.saved + c.sent + c.ghost));
  const labels = columnLabels(columns);
  // At 200 % zoom the short names don't fit side by side: initials.
  const initials = columnLabels(columns, true);
  const slip = view.toClose ? (
    <div className="obj-slip mx-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <strong>{C.toClose(capitalize(monthWord(view.toClose)))}</strong>
        <p>{C.countsAfter}</p>
      </div>
      <Button variant="tonal" size="object" href={closeUrl(view.toClose)}>
        {C.close}
      </Button>
    </div>
  ) : null;
  return (
    <Pocket
      slips={slip}
      pages={[
        {
          id: "saved",
          name: words.label,
          content: (
            // The lock's pocket closes 34px under its key.
            <div className="relative px-pocket-inset pt-4 pb-2">
              <p className="pe-10 text-object-name">{words.label}</p>
              {reading !== null ? (
                <PocketClose label={C.backToAll} onClick={back} />
              ) : null}
              <TotalFigure amount={words.amount} tone="ink" />
              <p className="min-h-6 text-object-label-loose text-brand-pencil">
                <MoneyInText text={words.sentence} />
              </p>
              {/* À venir's reader (ahead.pocket.read), with all of them past the last. */}
              <Reader
                ref={reader}
                all
                label={C.reader}
                count={columns.length}
                index={index}
                value={words.value}
                onRead={read}
                clear={index === null ? undefined : back}
                className="mt-3.5"
              >
                <div aria-hidden className="flex h-32">
                  {columns.map((c, i) => (
                    <span
                      key={c.month}
                      data-column={c.month}
                      className={cx(
                        "flex flex-1 flex-col px-0.5 motion-safe:transition-opacity motion-safe:duration-(--duration-effects-fast)",
                        index !== null && i !== index && "opacity-50",
                      )}
                    >
                      <span className="flex min-h-0 flex-1 flex-col justify-end">
                        <Part
                          height={c.ghost / max}
                          // The month in progress is marked by the lock's thin
                          // lighter cap, even with nothing left to plan (FO-14).
                          atLeast={c.status === "current"}
                          className="mb-0.5 rounded-t-small bg-on-brand/24"
                        />
                        <Part
                          height={c.sent / max}
                          className="mb-0.5 rounded-t-small bg-hero-swipe"
                        />
                        <Part
                          height={c.saved / max}
                          className={cx(
                            "rounded-extra-small bg-on-brand/85",
                            !c.sent && !c.ghost && "rounded-t-small",
                          )}
                        />
                      </span>
                    </span>
                  ))}
                </div>
                <div aria-hidden className="mt-1 flex">
                  {columns.map((c, i) => (
                    <span
                      key={c.month}
                      className={cx(
                        "flex-1 text-center text-object-caption whitespace-nowrap",
                        i === index
                          ? "font-semibold text-on-brand"
                          : "text-brand-pencil",
                      )}
                    >
                      <span className="max-narrow:hidden">{labels[i]}</span>
                      <span className="hidden max-narrow:inline">
                        {initials[i]}
                      </span>
                    </span>
                  ))}
                </div>
              </Reader>
              <p className="flex min-h-6.5 items-center gap-1.75 pt-1.5 text-object-detail text-brand-pencil">
                {words.key ? (
                  <>
                    <span className="size-3 flex-none rounded-extra-small bg-hero-swipe" />
                    <MoneyInText text={words.key} />
                  </>
                ) : null}
              </p>
            </div>
          ),
        },
      ]}
    />
  );
}

/** One part of a column; nothing drawn at 0. */
function Part({
  height,
  className,
  atLeast = false,
}: {
  height: number;
  className: string;
  /** Drawn at least 4px tall, whatever the height. */
  atLeast?: boolean;
}) {
  if (height <= 0 && !atLeast) return null;
  return (
    <span
      className={cx(
        "block w-full flex-none motion-safe:transition-[height]",
        GROW,
        className,
      )}
      style={{
        blockSize: atLeast ? `max(4px, ${percent(height)})` : percent(height),
      }}
    />
  );
}
