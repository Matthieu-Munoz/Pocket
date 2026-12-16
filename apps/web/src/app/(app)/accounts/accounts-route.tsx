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
 * below). A malformed id is a 404. A valid id that has gone from the
 * local store returns to the list with the relevant message.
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
