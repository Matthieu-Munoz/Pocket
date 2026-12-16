import { idSchema } from "@pocket/shared";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Selection } from "@/ui/accounts/accounts-view";
import { AccountsSkeleton } from "./accounts-skeleton";
import { AccountsFromStore } from "./accounts-store";

type Kind = NonNullable<Selection>["kind"];

/**
 * Comptes and its details (accounts.md § Routes, web): `/accounts`,
 * `/accounts/[id]` and `/accounts/pots/[id]` show a page or the detail
 * pane on wide screens. `/accounts/loans/[id]` opens its bar in the list.
 * A malformed id is a 404. A valid id that has gone from the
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
