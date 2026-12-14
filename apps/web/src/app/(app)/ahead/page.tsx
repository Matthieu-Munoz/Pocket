import type { Metadata } from "next";
import { ComingContent } from "@/ui/ahead/ahead-content";
import { AheadHeader } from "@/ui/ahead/ahead-header";
import { AHEAD_PAGE } from "@/ui/ahead/ahead-page";
import { AHEAD_COPY } from "@/ui/ahead/ahead-view";

export const metadata: Metadata = { title: AHEAD_COPY.title };

/**
 * Les mois à venir (ahead.md § Web layout: coming months): compact, the
 * Android list; medium, the table, _Marge prévue_ its first row (H1);
 * expanded, the margin strip over it. From the browser's store.
 * `#pot-<id>` / `#loan-<id>` scroll to a pot's or loan's row (_Voir la
 * projection_).
 */
export default function AheadPage() {
  return (
    <div className={AHEAD_PAGE}>
      <AheadHeader view="coming" />
      <ComingContent />
    </div>
  );
}
