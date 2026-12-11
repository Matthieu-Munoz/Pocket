import type { Metadata } from "next";
import { Suspense } from "react";
import { AheadHeader } from "@/ui/ahead/ahead-header";
import { AHEAD_PAGE, NoPlan } from "@/ui/ahead/ahead-page";
import { AHEAD_COPY } from "@/ui/ahead/ahead-view";
import { YearGrid } from "@/ui/ahead/year-grid";
import { yearGridView } from "@/ui/ahead/year-grid-view";
import { loadYearGrid } from "../load-ahead";

export const metadata: Metadata = { title: AHEAD_COPY.year };

/**
 * Vue année (ahead.md § Web layout: year grid): one continuous timeline from
 * the first budget month to 12 months ahead. `?year=` is accepted and
 * ignored: there is no year switcher (time doesn't restart).
 */
export default function YearPage() {
  return (
    <div className={AHEAD_PAGE}>
      <AheadHeader view="year" />
      <h2 className="sr-only">{AHEAD_COPY.year}</h2>
      <Suspense fallback={<YearSkeleton />}>
        <YearContent />
      </Suspense>
    </div>
  );
}

async function YearContent() {
  const data = await loadYearGrid();
  if (!data) return <NoPlan />;
  const view = yearGridView(data.years, {
    groups: data.input.groups,
    lines: data.input.lines,
    closes: data.input.closes,
  });
  return <YearGrid view={view} />;
}

/** Loading: the header and skeleton rows. */
function YearSkeleton() {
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
