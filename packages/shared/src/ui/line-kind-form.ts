// What a line editor's form does when its type changes, and what a new line
// starts on. Apart from line-kind.ts, whose names more pages load.
import type { Group } from "../domain/groups";
import {
  DATED_LINE_KINDS,
  type Frequency,
  type LineKind,
} from "../domain/lines";
import {
  type ExpenseTiming,
  type LineGenre,
  type LineType,
  lineTypeOf,
  timingOfType,
  typeOfTiming,
} from "./line-kind";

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
  automatic?: Partial<Record<LineKind, boolean>>;
  weekly?: { weekDay: number | null };
  /** What _Sans date fixe_ replaced; `auto`: it chose _Une seule fois_ itself. */
  undated?: {
    frequency: Frequency;
    weekDay: number | null;
    rollover: boolean;
    auto: boolean;
  };
};

/** The part of the editors' form a change of kind touches. */
export type KindFields = {
  kind: LineKind;
  frequency: Frequency;
  weekDay: number | null;
  automatic: boolean;
  potId: string | null;
  rollover: boolean;
  undated: boolean;
  kept?: KeptByKind;
};

/** The type behind a chosen _Genre_: _Dépense_ comes back to the timing it had. */
export function typeOfGenre(
  genre: LineGenre,
  form: Pick<KindFields, "kind" | "undated" | "kept">,
): LineType {
  if (genre !== "expense") return genre;
  return typeOfTiming(
    timingOfType(lineTypeOf(form)) ?? form.kept?.timing ?? "flowing",
  );
}

/**
 * The form on another type (`formWithKind` for the kind). _Sans date fixe_
 * takes no week and no carry, and a new line starts on _Une seule fois_ there;
 * a saved one keeps its rhythm. Leaving it gives back what it replaced, unless
 * the frequency was changed since.
 */
export function formWithType<F extends KindFields>(
  form: F,
  type: LineType,
  firstPotId: string | null,
  { isNew }: { isNew: boolean },
): F {
  const from = lineTypeOf(form);
  if (type === from) return form;
  if (type === "undated") {
    const next = formWithKind(form, "spending", firstPotId);
    const { frequency, weekDay, rollover } = next;
    const auto = frequency === "weekly" || (isNew && frequency === "monthly");
    return {
      ...next,
      undated: true,
      rollover: false,
      weekDay: null,
      frequency: auto ? "once" : frequency,
      kept: { ...next.kept, undated: { frequency, weekDay, rollover, auto } },
    };
  }
  if (from !== "undated") return formWithKind(form, type, firstPotId);
  const { undated: was, ...kept } = form.kept ?? {};
  const back = {
    ...form,
    undated: false,
    ...(was && { rollover: was.rollover }),
    ...(was?.auto &&
      form.frequency === "once" && {
        frequency: was.frequency,
        weekDay: was.weekDay,
      }),
    kept,
  };
  const next = formWithKind(back, type, firstPotId);
  return type === "spending"
    ? next
    : { ...next, kept: { ...next.kept, timing: "undated" } };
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
  const timing = timingOfType(lineTypeOf(form));
  if (timing) kept.timing = timing;

  let automatic = defaultAutomatic(kind);
  if (wasDated)
    kept.automatic = { ...kept.automatic, [form.kind]: form.automatic };
  if (wasDated && dated) automatic = form.automatic;
  else automatic = form.kept?.automatic?.[kind] ?? automatic;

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
