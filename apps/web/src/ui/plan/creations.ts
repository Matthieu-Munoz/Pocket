// _Nouveau groupe_, _Nouvelle poche_, _Nouveau compte_ at the end of a form's
// picker (patterns § Pickers): the form asks, the screen that hosts it opens
// the editor over it, and the new one comes back chosen, the draft kept. A
// host that passes nothing (Premiers pas, _Tester un achat_) doesn't offer
// them. Pure.
import type { SelectOption } from "@/ui/system/select";

/** Opens the editor; `then` gets its option's value, and isn't called on _Annuler_. */
export type Create = (then: (value: string) => void) => void;

export type Creations = {
  group?: Create;
  pot?: Create;
  account?: Create;
  /** An account pots can live in: its type is set. */
  savings?: Create;
};

/** The option's value, which no id can be. */
export const NEW_OPTION = "new-item";

export const NEW_LABELS = {
  group: "Nouveau groupe",
  pot: "Nouvelle poche",
  account: "Nouveau compte",
} as const;

/** The options, then the one that makes another, when the host can. */
export function withNew(
  options: readonly SelectOption[],
  label: string,
  create: Create | undefined,
): SelectOption[] {
  return create ? [...options, { value: NEW_OPTION, label }] : [...options];
}

/** _Groupe_'s options. With none to choose yet, _Choisir_: a first press can then make one. */
export const groupOptions = (
  groups: readonly { id: string; name: string }[],
  create: Create | undefined,
): SelectOption[] =>
  withNew(
    groups.length > 0
      ? groups.map((g) => ({ value: g.id, label: g.name }))
      : [{ value: "", label: "Choisir" }],
    NEW_LABELS.group,
    create,
  );

/** A picker's change: the choice, or once made, the new one. */
export function pickOrCreate(
  value: string,
  create: Create | undefined,
  choose: (value: string) => void,
): void {
  if (value === NEW_OPTION) create?.(choose);
  else choose(value);
}
