"use client";
import {
  REPORTS_COPY as C,
  capitalize,
  type IsoDate,
  type MonthKey,
  type RapportsView,
} from "@pocket/shared";
import { useEffect, useRef } from "react";
import { Reader } from "@/ui/ahead/month-reader";
import { DiscoveryMouth } from "@/ui/discover/discovery-mouth";
import { tried } from "@/ui/discover/tried";
import { percent } from "@/ui/objects/look";
import { PocketClose } from "@/ui/objects/pocket-close";
import { SinglePocket } from "@/ui/objects/pocket-frame";
import { TotalFigure } from "@/ui/objects/total-figure";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Reveal } from "@/ui/system/reveal";
import "./reports.css";
import { closeUrl, columnLabels, monthWord, pocketWords } from "./reports-view";

/**
 * The lock's pocket (rapports/app.js `pocket()`): what was saved, one
 * sentence, then one column per month, which are the page's one control
 * (`reports.chart.select-a-month`). A month to close waits in its mouth.
 */
export function ReportsPocket({
  view,
  today,
  onRead,
}: {
  view: RapportsView;
  today: IsoDate;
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
    <div className="obj-slip report-reminder">
      <div className="min-w-0">
        <strong>{C.toClose(capitalize(monthWord(view.toClose)))}</strong>
        <p>{C.countsAfter}</p>
      </div>
      <Button variant="tonal" size="object" href={closeUrl(view.toClose)}>
        {C.close}
      </Button>
    </div>
  ) : (
    <DiscoveryMouth screen="reports" today={today} />
  );
  return (
    <SinglePocket slips={slip}>
      {/* The lock's pocket closes 34px under its key. */}
      <div className="relative px-pocket-inset pt-4 pb-2">
        <p className="pe-10 text-object-name">{words.label}</p>
        <Reveal show={reading !== null} fade>
          <PocketClose label={C.backToAll} onClick={back} />
        </Reveal>
        <TotalFigure amount={words.amount} tone="ink" />
        <p className="report-caption">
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
          // Its slip leaves the mouth then: no column moves under a finger.
          onDone={() => tried("compare")}
          clear={index === null ? undefined : back}
          className="mt-3.5"
        >
          <div aria-hidden className="flex h-32">
            {columns.map((c, i) => (
              <span
                key={c.month}
                data-column={c.month}
                className={cx(
                  "flex flex-1 flex-col px-0.5 transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
                  index !== null && i !== index && "opacity-50",
                )}
              >
                <span className="report-stack">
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
                  "report-month",
                  i === index
                    ? "font-semibold text-on-brand"
                    : "text-brand-pencil",
                )}
              >
                <span className="max-narrow:hidden">{labels[i]}</span>
                <span className="hidden max-narrow:inline">{initials[i]}</span>
              </span>
            ))}
          </div>
        </Reader>
        <p className="report-legend">
          {words.key ? (
            <>
              <span className="report-swatch" />
              <MoneyInText text={words.key} />
            </>
          ) : null}
        </p>
      </div>
    </SinglePocket>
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
      className={cx("m-bar-plan block w-full flex-none", className)}
      style={{
        blockSize: atLeast ? `max(4px, ${percent(height)})` : percent(height),
      }}
    />
  );
}
