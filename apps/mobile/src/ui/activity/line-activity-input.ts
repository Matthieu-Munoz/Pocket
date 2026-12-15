// A line's Activity: its month's engine input from the store (the header,
// the move), or null before setup. Its reads run in one read scope
// (`inReadScope`, ledger F2-8): outside one, each helper derived every
// closed month's late change again.
import {
  inReadScope,
  type LocalState,
  type MonthInput,
  type MonthKey,
  monthInputFor,
  settingsResponseOf,
} from "@pocket/shared";

export function lineActivityInput(
  state: LocalState,
  month: MonthKey,
): MonthInput | null {
  return inReadScope(state, () =>
    settingsResponseOf(state).rules.length > 0
      ? monthInputFor(state, month)
      : null,
  );
}
