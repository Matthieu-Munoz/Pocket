// One _Dépense_ (owner round 3): the line editor asks for a _Genre_ (Revenu,
// Dépense, Épargne), then for an expense _Quand ?_ (à date fixe, au fil du
// mois). The stored kinds don't change: à date fixe is `bill`, au fil du mois
// is `spending`. Both apps' editors and setup's quick line read this file.
import type { Group } from "../domain/groups";
import {
  DATED_LINE_KINDS,
  type Frequency,
  type LineKind,
} from "../domain/lines";
import { NARROW_NBSP, NBSP } from "../format/money";

/** When an expense leaves _Reste à dépenser_. */
export type ExpenseTiming = "fixed" | "flowing";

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

export const kindOfTiming = (timing: ExpenseTiming): "bill" | "spending" =>
  timing === "fixed" ? "bill" : "spending";

/** null for a line that isn't an expense. */
export const timingOfKind = (kind: LineKind): ExpenseTiming | null =>
  kind === "bill" ? "fixed" : kind === "spending" ? "flowing" : null;

export const genreOfKind = (kind: LineKind): LineGenre =>
  kind === "bill" || kind === "spending" ? "expense" : kind;

const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

/**
 * What a new line starts on, from its group's name (plan.md § Fields by
 * kind): _Revenus_ → Revenu, _Épargne_ → Épargne, _Abonnements_ → à date fixe
 * with _Abonnement_ on, _Logement_ → à date fixe, anything else → au fil du
 * mois.
 */
export function startingKind(group: Pick<Group, "name">): {
  kind: LineKind;
  subscription: boolean;
} {
  switch (normalize(group.name)) {
    case "revenus":
      return { kind: "income", subscription: false };
    case "epargne":
      return { kind: "savings", subscription: false };
    case "abonnements":
      return { kind: "bill", subscription: true };
    case "logement":
      return { kind: "bill", subscription: false };
    default:
      return { kind: "spending", subscription: false };
  }
}

/** _Automatique_ defaults on for à date fixe only (plan.md § Fields by kind). */
export const defaultAutomatic = (kind: LineKind) => kind === "bill";

/**
 * What the chosen kind can't hold, kept while the editor is open, so trying
 * another answer and coming back loses nothing. Never sent.
 */
export type KeptByKind = {
  timing?: ExpenseTiming;
  automatic?: { kind: LineKind; on: boolean };
  weekly?: { weekDay: number | null };
};

/** The part of the editors' form a change of kind touches. */
export type KindFields = {
  kind: LineKind;
  frequency: Frequency;
  weekDay: number | null;
  automatic: boolean;
  potId: string | null;
  kept?: KeptByKind;
};

/** The kind behind a chosen _Genre_: _Dépense_ comes back to the timing it had. */
export function kindOfGenre(
  genre: LineGenre,
  form: Pick<KindFields, "kind" | "kept">,
): LineKind {
  if (genre !== "expense") return genre;
  return kindOfTiming(
    timingOfKind(form.kind) ?? form.kept?.timing ?? "flowing",
  );
}

/**
 * The form on another kind: compatible values stay (the name, the amount, the
 * day typed; _Automatique_ between dated kinds), a week becomes _Tous les
 * mois_ where it can't be planned, and what was set aside comes back with the
 * kind that uses it. `firstPotId`: what _Vers la poche_ starts on.
 */
export function formWithKind<F extends KindFields>(
  form: F,
  kind: LineKind,
  firstPotId: string | null,
): F {
  if (kind === form.kind) return form;
  const wasDated = DATED_LINE_KINDS.includes(form.kind);
  const dated = DATED_LINE_KINDS.includes(kind);
  const kept: KeptByKind = { ...form.kept };
  const timing = timingOfKind(form.kind);
  if (timing) kept.timing = timing;

  let automatic = defaultAutomatic(kind);
  if (wasDated) kept.automatic = { kind: form.kind, on: form.automatic };
  if (wasDated && dated) automatic = form.automatic;
  else if (form.kept?.automatic?.kind === kind)
    automatic = form.kept.automatic.on;

  let { frequency, weekDay } = form;
  if (kind !== "spending" && frequency === "weekly") {
    kept.weekly = { weekDay };
    frequency = "monthly";
    weekDay = null;
  } else if (kind === "spending" && kept.weekly) {
    // A frequency picked since is the person's: only an untouched one goes back.
    if (frequency === "monthly") {
      frequency = "weekly";
      weekDay = kept.weekly.weekDay;
    }
    delete kept.weekly;
  }

  return {
    ...form,
    kind,
    automatic,
    frequency,
    weekDay,
    potId: kind === "savings" ? (form.potId ?? firstPotId) : form.potId,
    kept,
  };
}
