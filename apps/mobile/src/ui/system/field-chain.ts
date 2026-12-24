// A form's typed fields, in their order (SY-82): the keyboard's action key
// says _Suivant_ and goes to the next one, _Terminé_ on the last. A pick
// between two (a select, a day) isn't typed: it is passed over.
//
//   const field = useFieldChain(["name", !pot && "balance", "target"]);
//   <TextField {...field("name")} … />
import { useRef } from "react";
import type { TextInputInstance } from "react-native";

export type ChainedField = {
  ref: (input: TextInputInstance | null) => void;
  /** None on the last: its key is _Terminé_. */
  onNext?: () => void;
};

export function useFieldChain<Name extends string>(
  order: readonly (Name | false)[],
): (name: Name) => ChainedField {
  const inputs = useRef(new Map<Name, TextInputInstance>());
  const shown = order.filter((name) => name !== false);
  return (name) => {
    const at = shown.indexOf(name);
    const next = at < 0 ? undefined : shown[at + 1];
    return {
      ref: (input) => {
        if (input) inputs.current.set(name, input);
        else inputs.current.delete(name);
      },
      onNext:
        next === undefined
          ? undefined
          : () => inputs.current.get(next)?.focus(),
    };
  };
}
