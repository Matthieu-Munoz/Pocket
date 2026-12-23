import { Suspense } from "react";
import type { Selection } from "@/ui/accounts/accounts-view";
import { AccountsSkeleton } from "./accounts-skeleton";
import { AccountsFromStore, AccountsFromUrl } from "./accounts-store";

type Kind = NonNullable<Selection>["kind"];

/**
 * Comptes and its details (accounts.md § Routes, web): `/accounts`,
 * `/accounts/[id]` and `/accounts/pots/[id]` show a page or the detail
 * pane on wide screens. `/accounts/loans/[id]` opens its bar in the list.
 * The browser reads the id from its URL: the server has nothing to add, and
 * waiting for it would put the skeleton between the list and its detail.
 */
export function AccountsRoute({ kind }: { kind?: Kind }) {
  return (
    <Suspense fallback={<AccountsSkeleton />}>
      {kind ? (
        <AccountsFromUrl kind={kind} />
      ) : (
        <AccountsFromStore selection={null} />
      )}
    </Suspense>
  );
}
