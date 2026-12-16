"use client";
import type { ComptesPot } from "@pocket/shared";
import { useSearchParams } from "next/navigation";
import type { Selection } from "@/ui/accounts/accounts-view";
import { requestedPending } from "@/ui/accounts/comptes-links";
import { ComptesPocket } from "@/ui/accounts/comptes-pocket";
import { ComptesScreen } from "@/ui/accounts/comptes-screen";
import { PocketDrawing } from "@/ui/objects/filled-pocket";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { AccountsSkeleton } from "./accounts-skeleton";
import { readComptes } from "./comptes-request";

function drawPot(pot: ComptesPot, detail: boolean) {
  return (
    <PocketDrawing
      pot={
        detail
          ? { ...pot.tile, laterLevel: pot.laterLevel ?? undefined }
          : pot.tile
      }
      size={detail ? "detail" : "tile"}
      lid={pot.reached}
    />
  );
}

/** One store snapshot drives the list and the detail at every width. */
export function AccountsFromStore({ selection }: { selection: Selection }) {
  const today = useLocalToday();
  const kind = selection?.kind;
  const id = selection?.id;
  const search = useSearchParams();
  const pending = search ? requestedPending(search) : undefined;
  const request = useLoadedBundle(
    (state) =>
      readComptes(state, today, kind && id ? { kind, id } : null, pending),
    [today, kind, id, pending],
  );
  return request ? (
    <ComptesScreen
      request={request}
      renderPocket={(p) => <ComptesPocket {...p} />}
      drawPot={drawPot}
    />
  ) : (
    <AccountsSkeleton />
  );
}
