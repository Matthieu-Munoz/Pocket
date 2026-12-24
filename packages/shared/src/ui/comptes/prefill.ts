import type { Account } from "../../domain/accounts";
import type { Group } from "../../domain/groups";
import type { Pot } from "../../domain/pots";
import { startingKind } from "../line-kind-form";

/** Resolve the link from Mettre de côté against the current Plan. The normal
 * editor supplies its month and source account. Only the owner sets an amount. */
export function savingsLinePrefill(
  data: {
    groups: readonly Group[];
    accounts: readonly Account[];
    pots: readonly Pot[];
  },
  request: { kind?: string; pot?: string },
) {
  if (request.kind !== "savings" || !request.pot) return null;
  const pot = data.pots.find((p) => p.id === request.pot && !p.archivedAt);
  if (
    !pot ||
    !data.accounts.some(
      (a) => a.id === pot.accountId && a.kind === "savings" && !a.archivedAt,
    )
  )
    return null;
  const groups = data.groups.filter((g) => !g.archivedAt);
  const group =
    groups.find((g) => startingKind(g).kind === "savings") ?? groups[0];
  return group
    ? {
        kind: "savings" as const,
        subscription: false,
        groupId: group.id,
        potId: pot.id,
        name: pot.name,
      }
    : null;
}
