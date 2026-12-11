import type { Metadata } from "next";
import { Suspense } from "react";
import { AheadHeader } from "@/ui/ahead/ahead-header";
import { AHEAD_PAGE, NoPlan } from "@/ui/ahead/ahead-page";
import { AHEAD_COPY, aheadTable, comingRows } from "@/ui/ahead/ahead-view";
import {
  AheadTable,
  ComingMonthList,
  MarginStrip,
} from "@/ui/ahead/coming-months";
import { aheadNames, loadComingMonths } from "./load-ahead";
import { marginFirst } from "./margin-first";

export const metadata: Metadata = { title: AHEAD_COPY.title };

/**
 * Les mois à venir (ahead.md § Web layout: coming months): compact, the
 * Android list; medium, the table, _Marge prévue_ its first row (H1);
 * expanded, the margin strip over it.
 * `#pot-<id>` / `#loan-<id>` scroll to a pot's or loan's row (_Voir la
 * projection_).
 */
export default function AheadPage() {
  return (
    <div className={AHEAD_PAGE}>
      <AheadHeader view="coming" />
      <Suspense fallback={<ComingSkeleton />}>
        <ComingContent />
      </Suspense>
    </div>
  );
}

async function ComingContent() {
  const data = await loadComingMonths();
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

/** Loading: 12 skeleton rows. */
function ComingSkeleton() {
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
