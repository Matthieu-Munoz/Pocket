import type { Metadata } from "next";
import { YearContent } from "@/ui/ahead/ahead-content";
import { AheadHeader } from "@/ui/ahead/ahead-header";
import { AHEAD_PAGE } from "@/ui/ahead/ahead-page";
import { AHEAD_COPY } from "@/ui/ahead/ahead-view";

export const metadata: Metadata = { title: AHEAD_COPY.year };

/**
 * Vue année (ahead.md § Web layout: year grid): one continuous timeline from
 * the first budget month to 12 months ahead, from the browser's store.
 * `?year=` is accepted and ignored: there is no year switcher (time doesn't
 * restart).
 */
export default function YearPage() {
  return (
    <div className={AHEAD_PAGE}>
      <AheadHeader view="year" />
      <h2 className="sr-only">{AHEAD_COPY.year}</h2>
      <YearContent />
    </div>
  );
}
