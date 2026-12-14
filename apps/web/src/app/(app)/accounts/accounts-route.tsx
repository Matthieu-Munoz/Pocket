import { idSchema } from "@pocket/shared";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Selection } from "@/ui/accounts/accounts-view";
import { AccountsSkeleton } from "./accounts-skeleton";
import { AccountsFromStore } from "./accounts-store";

type Kind = NonNullable<Selection>["kind"];

/**
 * Comptes and its details (accounts.md § Routes, web): `/accounts`,
 * `/accounts/[id]`, `/accounts/pots/[id]`, `/accounts/loans/[id]`, each the
 * same list with the selected one in the detail pane from large (a page
 * below). An id that isn't one at all is a 404; one the Pocket doesn't hold
 * as an active account, pot or loan goes to the not-found page once the
 * browser's store is read (`AccountsFromStore`: a 200 by then, as only the
 * browser knows the ids). The figures come from the local store.
 */
export function AccountsRoute({
  kind,
  params,
}: {
  kind?: Kind;
  params?: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<AccountsSkeleton />}>
      <AccountsContent kind={kind} params={params} />
    </Suspense>
  );
}

async function AccountsContent({
  kind,
  params,
}: {
  kind?: Kind;
  params?: Promise<{ id: string }>;
}) {
  let selection: Selection = null;
  if (kind && params) {
    const id = idSchema.safeParse((await params).id);
    if (!id.success) notFound();
    selection = { kind, id: id.data };
  }
  return <AccountsFromStore selection={selection} />;
}
