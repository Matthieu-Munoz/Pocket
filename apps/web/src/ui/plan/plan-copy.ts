// Plan's sentences that take a name or a count (09-content § Confirmation
// dialogs, plan.md § States), written with French typography (R1): a narrow
// no-break space inside « » and before ?.
import { NARROW_NBSP as N } from "@pocket/shared";

/** A line to give: the button that opens its form, and the form's title. */
export const NEW_LINE = "Nouvelle ligne";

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

/** _2 lignes ne commencent qu’en mars_ (a future month's footer). */
export function notStartedText(count: number, month: string): string {
  return count > 1
    ? `${count} lignes ne commencent qu’en ${month}`
    : `${count} ligne ne commence qu’en ${month}`;
}
