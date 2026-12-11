import type { AheadTableSection } from "@/ui/ahead/ahead-view";

/**
 * The coming months' table with _Marge prévue_ as its first row (ahead.md §
 * Content hierarchy: the margin per month is the figure; audit H1): in each
 * section, the emphasised row first, the totals after it as its detail.
 */
export function marginFirst(
  sections: readonly AheadTableSection[],
): AheadTableSection[] {
  return sections.map((section) => ({
    ...section,
    rows: [
      ...section.rows.filter((r) => r.emphasis),
      ...section.rows.filter((r) => !r.emphasis),
    ],
  }));
}
