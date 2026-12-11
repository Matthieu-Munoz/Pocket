import { ACCOUNTS_COPY, idSchema } from "@pocket/shared";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccountsScreen } from "@/ui/accounts/accounts-screen";
import type { Selection } from "@/ui/accounts/accounts-view";
import { TitleHeader } from "@/ui/bars/month-header";
import {
  loadAccountsData,
  loadHistory,
  selectionExists,
} from "./load-accounts";

type Kind = NonNullable<Selection>["kind"];

/**
 * Comptes and its details (accounts.md § Routes, web): `/accounts`,
 * `/accounts/[id]`, `/accounts/pots/[id]`, `/accounts/loans/[id]`, each the
 * same list with the selected one in the detail pane from large (a page
 * below). An id that isn't an active account, pot or loan is a 404.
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
  const data = await loadAccountsData();
  if (selection && !selectionExists(data, selection)) notFound();
  const history = await loadHistory(data, selection);
  return <AccountsScreen data={data} selection={selection} history={history} />;
}

/** Loading (accounts.md § States): skeleton rows per section. */
function AccountsSkeleton() {
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8">
      <TitleHeader title={ACCOUNTS_COPY.title} subtitle="" />
      <div aria-hidden data-skeleton="" className="flex flex-col gap-3">
        {[0, 1, 2].map((section) => (
          <div key={section} className="flex flex-col gap-3 pt-6">
            <div className="h-6 w-32 rounded-small bg-surface-container-high" />
            {[0, 1].map((row) => (
              <div key={row} className="flex items-center gap-4 px-4">
                <div className="size-avatar rounded-full bg-surface-container-high" />
                <div className="h-4 flex-1 rounded-small bg-surface-container-high" />
                <div className="h-4 w-20 rounded-small bg-surface-container-high" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
