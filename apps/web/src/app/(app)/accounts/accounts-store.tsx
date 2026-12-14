"use client";

import { notFound } from "next/navigation";
import { useRef } from "react";
import { AccountsScreen } from "@/ui/accounts/accounts-screen";
import type { Selection } from "@/ui/accounts/accounts-view";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { accountsScreenData } from "./accounts-data";
import { AccountsSkeleton } from "./accounts-skeleton";

/**
 * Comptes from the local store: the skeleton until it can be read. A detail
 * whose subject isn't there goes to the not-found page; one archived or deleted while shown
 * (its screen is moving back to the list) shows the list meanwhile.
 */
export function AccountsFromStore({ selection }: { selection: Selection }) {
  const today = useLocalToday();
  const kind = selection?.kind;
  const id = selection?.id;
  const read = useLoadedBundle(
    (state) =>
      accountsScreenData(state, {
        today,
        selection: kind && id ? { kind, id } : null,
      }),
    [today, kind, id],
  );
  const seen = useRef<string | null>(null);
  if (!read) return <AccountsSkeleton />;
  const key = kind && id ? `${kind}:${id}` : null;
  if (read.exists) seen.current = key;
  else if (seen.current !== key) notFound();
  return (
    <AccountsScreen
      data={read.data}
      selection={read.exists ? selection : null}
      history={read.history}
    />
  );
}
