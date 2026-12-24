// The strings of Plan's menus and of _Lignes archivées_ (actions round § Copy,
// 09-content), the web's words.
import { type MonthKey, monthWords } from "@pocket/shared";

export const PLAN_MENU_COPY = {
  operations: "Voir les opérations",
  addExpense: "Ajouter une dépense",
  takeFrom: "Prendre sur une autre ligne",
  skip: "Pas ce mois-ci",
  /** The pot or loan a line pays: _Voir Voyage_. */
  see: (name: string) => `Voir ${name}`,
  rename: "Renommer",
  duplicate: "Dupliquer",
  // The last option of a form's picker (patterns § Pickers)
  newPot: "Nouvelle poche",
  newAccount: "Nouveau compte",
  groupArchived: "Groupe archivé",
  /** Said when a group with lines can't be deleted. */
  groupHasLines: "Déplace ou supprime ses lignes d’abord.",
  lineUnarchived: "Ligne désarchivée",
  /** A save that changed several months, or made several lines. */
  planEdited: "Plan modifié",
  /** A group brought back, as on the web. */
  saved: "Modification enregistrée",
  archivedGroups: "Groupes archivés",
  /** A line whose last month is over. */
  endedIn: (last: MonthKey, current: MonthKey) =>
    `Terminé en ${monthWords(last, current)}`,
  /** The delete dialog's body for an archived line: no advice to archive it. */
  deleteArchived: (count: number) =>
    count === 1
      ? "Son opération passera hors plan."
      : `Ses ${count} opérations passeront hors plan.`,
} as const;
