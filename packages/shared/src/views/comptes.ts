import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";
import { comptesView, type Selection } from "../ui/comptes/overview";
import { accountsBundle } from "./accounts";
import { comptesPaths } from "./comptes-paths";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";

/** The same snapshot feeds balances, paths and selected detail. Keep all stored rows for balances and history. */
export function comptesRead(
  state: LocalState,
  today: IsoDate,
  selected?: Selection,
  requestedTransfer?: string,
) {
  return inReadScope(state, () => {
    const bundle = accountsBundle(state, { today });
    const input = monthInputWithRules(state, bundle.rules, bundle.current);
    const paths = comptesPaths(input, bundle);
    return comptesView(bundle, input, paths, selected, requestedTransfer);
  });
}

export type ComptesView = ReturnType<typeof comptesRead>;
