import type { Cents, Id, IsoDate } from "../domain/primitives";
import type { MonthInput } from "../engine/types";
import type { LocalState } from "../local/types";
import { comptesView, type Selection } from "../ui/comptes/overview";
import { potView } from "../ui/comptes/pot";
import { accountsBundle } from "./accounts";
import { comptesPaths } from "./comptes-paths";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";

/** The same snapshot feeds balances, paths and selected detail. Keep all stored rows for balances and history. */
export function comptesPage(
  state: LocalState,
  today: IsoDate,
  selected?: Selection | "lead",
  requestedTransfer?: string,
) {
  return inReadScope(state, () => {
    const bundle = accountsBundle(state, { today });
    const input = monthInputWithRules(state, bundle.rules, bundle.current);
    const paths = comptesPaths(input, bundle);
    return {
      bundle,
      input,
      view: comptesView(bundle, input, paths, selected, requestedTransfer),
    };
  });
}

export type ComptesPage = ReturnType<typeof comptesPage>;
export type ComptesView = ComptesPage["view"];

export function comptesRead(...args: Parameters<typeof comptesPage>) {
  return comptesPage(...args).view;
}

/** A local trial changes the open detail only. Re-read on submit in case a
 * different line now fills this pot. */
export function potTrial(
  input: MonthInput,
  today: IsoDate,
  id: Id,
  amount: Cents,
) {
  const pot = input.pots.find((p) => p.id === id && !p.archivedAt);
  return pot ? potView(pot, input, today, amount) : null;
}
