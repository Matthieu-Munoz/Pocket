// Tests only. Quick add's Task S2 (lane shared-what) gives `rowName` its new
// meaning, built in parallel with these rows (Task W1): with a name, the
// name titles the row, its emoji shows (also with a line), and the line's
// name (else _Hors plan_) leads the second line. Until S2 is on the branch,
// the row tests run against this stand-in of that contract; once it is,
// `withRowNameContract` hands back the shared module untouched, so the tests
// check the real function. Delete this file once S2 has merged.
import type * as Shared from "@pocket/shared";

type SharedModule = typeof Shared;

export function withRowNameContract(shared: SharedModule): SharedModule {
  const probe = shared.rowName(
    { lineId: "l" as Shared.Id, name: "Carrefour", emoji: "🛒" },
    "Courses",
  );
  if (probe.primary === "Carrefour") return shared;
  return {
    ...shared,
    rowName: (tx, lineName) =>
      tx.name
        ? {
            primary: tx.name,
            emoji: tx.emoji ?? null,
            lead: lineName ?? "Hors plan",
            nameAsSecondary: null,
          }
        : shared.rowName(tx, lineName),
  };
}
