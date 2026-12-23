// Plan's sentences that take a name or a count (09-content § Confirmation
// dialogs, plan.md § States), written with French typography (R1): a narrow
// no-break space inside « » and before ?.
import { NARROW_NBSP as N, plural } from "@pocket/shared";

/** A line to give: the button that opens its form, and the form's title. */
export const NEW_LINE = "Nouvelle ligne";

const quoted = (name: string) => `«${N}${name}${N}»`;

/** _Supprimer « Courses » ?_ */
export function deleteLineTitle(name: string): string {
  return `Supprimer ${quoted(name)}${N}?`;
}

/**
 * _Ses 46 opérations passeront hors plan. …_, in the singular for one. An
 * archived line keeps no advice to archive it.
 */
export function deleteLineBody(count: number, archived = false): string {
  const what = plural(
    count,
    "Son opération passera",
    `Ses ${count} opérations passeront`,
  );
  return archived
    ? `${what} hors plan.`
    : `${what} hors plan. Pour garder l’historique, archive-la plutôt.`;
}

/** _Archiver « Sorties » et ses 2 lignes ?_ */
export function archiveGroupTitle(name: string, lines: number): string {
  const rest = plural(lines, "et sa ligne", `et ses ${lines} lignes`);
  return `Archiver ${quoted(name)} ${rest}${N}?`;
}

/** _2 lignes ne commencent qu’en mars_ (a future month's footer). */
export function notStartedText(count: number, month: string): string {
  return `${count} ${plural(count, "ligne")} ${plural(count, "ne commence", "ne commencent")} qu’en ${month}`;
}
