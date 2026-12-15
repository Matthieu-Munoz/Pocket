"use client";
// À venir's two views on the browser's store (local-first plan, Task WM1):
// `aheadBundle` over the records, the skeletons until the store is open.
import { aheadBundle } from "@pocket/shared";
import { marginFirst } from "@/app/(app)/ahead/margin-first";
import { useMonthsBundle, useToday } from "@/ui/close/months-store";
import { NoPlan } from "./ahead-page";
import { AHEAD_COPY, aheadNames, aheadTable, comingRows } from "./ahead-view";
import { AheadTable, ComingMonthList, MarginStrip } from "./coming-months";
import { YearGrid } from "./year-grid";
import { yearGridView } from "./year-grid-view";

/** `{ data }` once the store is open (`data` null: no plan yet), else null. */
function useAhead() {
  const today = useToday();
  return useMonthsBundle((s) => ({ data: aheadBundle(s, { today }) }), [today]);
}

/** Les mois à venir: the 12 months after today's. */
export function ComingContent() {
  const read = useAhead();
  if (!read) return <ComingSkeleton />;
  const { data } = read;
  if (!data) return <NoPlan />;
  const names = aheadNames(data.input);
  const rows = comingRows(data.ahead, names);
  const table = aheadTable(data.ahead, names);
  return (
    <section aria-labelledby="ahead-coming" className="flex flex-col gap-4">
      <div>
        {/* The section's name for assistive tech only: on screen it would
            repeat the selected segment (audit H1). */}
        <h2 id="ahead-coming" className="sr-only">
          {AHEAD_COPY.coming}
        </h2>
        <p className="text-body-small text-pencil">{AHEAD_COPY.computed}</p>
      </div>
      <div className="medium:hidden">
        <ComingMonthList rows={rows} />
      </div>
      <div className="hidden flex-col gap-6 medium:flex">
        <MarginStrip rows={rows} />
        <AheadTable
          columns={table.columns}
          sections={marginFirst(table.sections)}
        />
      </div>
    </section>
  );
}

/**
 * The year grid's timeline: every year from the first budget month's to the
 * one 12 months after today's.
 */
export function YearContent() {
  const read = useAhead();
  if (!read) return <YearSkeleton />;
  const { data } = read;
  if (!data) return <NoPlan />;
  const view = yearGridView(data.years, {
    groups: data.input.groups,
    lines: data.input.lines,
    closes: data.input.closes,
    rules: data.input.rules,
  });
  return <YearGrid view={view} />;
}

/** Loading: 12 skeleton rows. */
export function ComingSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div aria-hidden data-skeleton="" className="flex flex-col gap-5">
        {[...Array(12).keys()].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="h-5 w-40 rounded-small bg-surface-container-high" />
            <div className="h-progress-bar w-2/3 rounded-full bg-surface-container-high" />
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}

/** Loading: the header and skeleton rows. */
export function YearSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden data-skeleton="" className="flex flex-col gap-1">
        {[...Array(10).keys()].map((i) => (
          <div key={i} className="flex gap-1">
            <div className="h-year-grid-row w-year-grid-label-column rounded-small bg-surface-container-high" />
            {[...Array(6).keys()].map((j) => (
              <div
                key={j}
                className="h-year-grid-row w-year-grid-column rounded-small bg-surface-container-high"
              />
            ))}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
