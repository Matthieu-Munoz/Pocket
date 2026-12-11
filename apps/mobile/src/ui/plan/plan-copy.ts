// Plan's sentences that take a name or a count (09-content § Confirmation
// dialogs, plan.md § States), written with French typography (R1): a narrow
// no-break space inside « » and before ?.
import { type Cents, formatMoney, NARROW_NBSP as N } from "@pocket/shared";

const quoted = (name: string) => `«${N}${name}${N}»`;

/** _Supprimer « Courses » ?_ */
export function deleteLineTitle(name: string): string {
  return `Supprimer ${quoted(name)}${N}?`;
}

/** _Ses 46 opérations passeront hors plan. …_, in the singular for one. */
export function deleteLineBody(count: number): string {
  const what =
    count === 1
      ? "Son opération passera hors plan."
      : `Ses ${count} opérations passeront hors plan.`;
  return `${what} Pour garder l’historique, archive-la plutôt.`;
}

/** _Archiver « Sorties » et ses 2 lignes ?_ */
export function archiveGroupTitle(name: string, lines: number): string {
  const rest = lines > 1 ? `et ses ${lines} lignes` : "et sa ligne";
  return `Archiver ${quoted(name)} ${rest}${N}?`;
}

/**
 * Setup step 5's pinned margin (setup.md § Step 5, § States; audit S4): the
 * figure from zero up; below zero, words, never a minus on money (_311 € de
 * plus que les revenus prévus_, pencil), under the same label.
 */
export function marginStrip(
  margin: Cents,
  label: string,
): { label: string; amount: Cents } | { label: string; sentence: string } {
  return margin < 0
    ? {
        label,
        sentence: `${formatMoney(-margin)} de plus que les revenus prévus`,
      }
    : { label, amount: margin };
}
