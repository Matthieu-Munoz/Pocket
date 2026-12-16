import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";
import { comptesView, type Selection } from "../ui/comptes/overview";
import { accountsBundle } from "./accounts";
import type { ForecastReader } from "./comptes-transfer";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";

/** The same snapshot feeds balances, paths and selected detail. Home owns
 * the forecast callback. Keep all stored rows for balances and history. */
export function comptesRead(
  state: LocalState,
  today: IsoDate,
  forecast: ForecastReader,
  selected?: Selection,
) {
  return inReadScope(state, () => {
    const bundle = accountsBundle(state, { today });
    const input = monthInputWithRules(state, bundle.rules, bundle.current);
    const paths = new Map(
      bundle.accounts
        .filter((a) => a.archivedAt === null && a.kind !== "loan")
        .map((a) => [a.id, forecast(input, a.id, bundle)]),
    );
    return comptesView(bundle, input, paths, selected);
  });
}

export type ComptesView = ReturnType<typeof comptesRead>;
