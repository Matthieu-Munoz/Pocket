"use client";
import type { ComptesPot } from "@pocket/shared";
import { notFound, useParams, useSearchParams } from "next/navigation";
import type { Selection } from "@/ui/accounts/accounts-view";
import { requestedPending } from "@/ui/accounts/comptes-links";
import { ComptesPocket } from "@/ui/accounts/comptes-pocket";
import { ComptesScreen } from "@/ui/accounts/comptes-screen";
import { PocketDrawing } from "@/ui/objects/filled-pocket";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { RowFades } from "@/ui/system/row-fades";
import { AccountsSkeleton } from "./accounts-skeleton";
import { readComptes } from "./comptes-request";
import { MALFORMED, useRouteId } from "./route-id";

function drawPot(pot: ComptesPot, detail: boolean, trial?: string) {
  return (
    <PocketDrawing
      pot={
        detail
          ? { ...pot.tile, laterLevel: pot.laterLevel ?? undefined }
          : pot.tile
      }
      size={detail ? "detail" : "tile"}
      lid={pot.reached}
      trial={trial}
    />
  );
}

/**
 * The detail the URL names. A malformed id is a 404. A valid id that has gone
 * from the local store returns to the list with the relevant message. Left,
 * but kept by Next, it stays the detail it was (`useRouteId`).
 */
export function AccountsFromUrl({
  kind,
}: {
  kind: NonNullable<Selection>["kind"];
}) {
  const id = useRouteId(useParams<{ id: string }>()?.id);
  if (id === MALFORMED) notFound();
  if (id === null) return <AccountsSkeleton />;
  return <AccountsFromStore selection={{ kind, id }} />;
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
  if (!request) return <AccountsSkeleton />;
  const scope = `${kind} ${id}`;
  return (
    <SettlingAmounts scope={scope}>
      <RowFades scope={scope} rows="li, [data-row]" own>
        <ComptesScreen
          request={request}
          archives={search?.get("archived") === "1"}
          renderPocket={(p) => <ComptesPocket {...p} />}
          drawPot={drawPot}
        />
      </RowFades>
    </SettlingAmounts>
  );
}
