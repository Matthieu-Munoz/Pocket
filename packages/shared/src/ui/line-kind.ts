// One _Dépense_ (owner round 3): the line editor asks for a _Genre_ (Revenu,
// Dépense, Épargne), then for an expense _Quand ?_ (à date fixe, sans date
// fixe, au fil du mois). The stored kinds don't change: à date fixe is `bill`,
// the other two are `spending`, _sans date fixe_ with `undated` on. Both apps'
// editors and setup's quick line read this file; what a change of type does to
// their form is in line-kind-form.ts, which a page that only names a type
// (Rapports) doesn't load.
import type { Line, LineKind } from "../domain/lines";
import { NARROW_NBSP, NBSP } from "../format/money";

/** When an expense leaves _Reste à dépenser_. */
export type ExpenseTiming = "fixed" | "undated" | "flowing";

/** What the editors choose between: a kind, or _Sans date fixe_ (`isUndated`). */
export type LineType = LineKind | "undated";

/** The editor's _Genre_: `bill` and `spending` are one _Dépense_. */
export type LineGenre = "income" | "expense" | "savings";

/** _Genre_'s options, in the glossary's order. */
export const LINE_GENRES: readonly { value: LineGenre; label: string }[] = [
  { value: "income", label: "Revenu" },
  { value: "expense", label: "Dépense" },
  { value: "savings", label: "Épargne" },
];

/** The second question of a _Dépense_, right under _Genre_. */
export const TIMING_LEGEND = `Quand${NARROW_NBSP}?`;

export const EXPENSE_TIMINGS: readonly {
  value: ExpenseTiming;
  label: string;
  description: string;
}[] = [
  {
    value: "fixed",
    label: "À date fixe",
    description: `Loyer, abonnements${NBSP}: retiré du reste à dépenser dès le début du mois.`,
  },
  {
    value: "undated",
    label: "Sans date fixe",
    description: `Coiffeur, cadeau${NBSP}: un seul achat, le jour que tu veux.`,
  },
  {
    value: "flowing",
    label: "Au fil du mois",
    description: `Courses, essence${NBSP}: retiré quand tu dépenses.`,
  },
];

/** A line's kind in full, where one label says it all (the collapsed _Genre_ row). */
export const LINE_KIND_LABELS: Record<LineKind, string> = {
  income: "Revenu",
  bill: "Dépense à date fixe",
  spending: "Dépense au fil du mois",
  savings: "Épargne",
};

const LINE_TYPE_LABELS: Record<LineType, string> = {
  ...LINE_KIND_LABELS,
  undated: "Dépense sans date fixe",
};

/** Every type in one list, in the glossary's order. */
export const LINE_TYPES: readonly { value: LineType; label: string }[] = (
  ["income", "bill", "undated", "spending", "savings"] as const
).map((value) => ({ value, label: LINE_TYPE_LABELS[value] }));

/** The type a line or an editor's form is of. */
export const lineTypeOf = (
  line: Pick<Line, "kind"> & { undated?: boolean },
): LineType =>
  line.kind === "spending" && line.undated ? "undated" : line.kind;

/** A line's type in full, as the editors and the export name it. */
export const lineTypeLabel = (
  line: Pick<Line, "kind"> & { undated?: boolean },
): string => LINE_TYPE_LABELS[lineTypeOf(line)];

/** The stored fields of a type. */
export const typeFields = (
  type: LineType,
): { kind: LineKind; undated: boolean } =>
  type === "undated"
    ? { kind: "spending", undated: true }
    : { kind: type, undated: false };

/** A type named in an address or a form; undefined for anything else. */
export const lineTypeFrom = (value: unknown): LineType | undefined =>
  LINE_TYPES.find((t) => t.value === value)?.value;

export const typeOfTiming = (timing: ExpenseTiming): LineType =>
  timing === "fixed" ? "bill" : timing === "undated" ? "undated" : "spending";

/** null for a line that isn't an expense. */
export const timingOfType = (type: LineType): ExpenseTiming | null =>
  type === "bill"
    ? "fixed"
    : type === "undated"
      ? "undated"
      : type === "spending"
        ? "flowing"
        : null;

export const genreOfKind = (kind: LineKind): LineGenre =>
  kind === "bill" || kind === "spending" ? "expense" : kind;
