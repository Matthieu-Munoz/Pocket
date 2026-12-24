"use client";
import { type ComptesPot, type Id, idSchema } from "@pocket/shared";
import { Activity, useLayoutEffect, useRef, useState } from "react";
import { MissingPage } from "@/app/error";
import { useOptionalLatestStore } from "@/lib/latest-store";
import { PENDING_ANCHOR, type Selection } from "@/ui/accounts/accounts-view";
import { requestedPending } from "@/ui/accounts/comptes-links";
import { ComptesPocket } from "@/ui/accounts/comptes-pocket";
import { ComptesScreen } from "@/ui/accounts/comptes-screen";
import { PocketDrawing } from "@/ui/objects/filled-pocket";
import { useLoadedBundle, useLocalToday } from "@/ui/plan/local-data";
import { type Address, useAddress } from "@/ui/pocket/use-address";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { RowFades } from "@/ui/system/row-fades";
import { cameBack } from "@/ui/system/screen-arrival-logic";
import { TitleKept, titleNow } from "@/ui/system/use-object-title";
import { AccountsSkeleton } from "./accounts-skeleton";
import { readComptes } from "./comptes-request";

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

/** What Comptes shows: the list, or one detail in it. */
type Shown = {
  key: string;
  selection: Selection | "malformed";
  /** The transfer asked for, first in the list. */
  pending?: Id;
  /** Lands on _Virements à faire_. */
  pendingFirst: boolean;
  archives: boolean;
};

function shownAt({ params, anchor }: Address): Shown {
  const pending = requestedPending(params);
  const rest = {
    pending,
    pendingFirst: pending !== undefined || anchor === PENDING_ANCHOR,
    archives: params.get("archived") === "1",
  };
  for (const kind of ["account", "pot", "loan"] as const) {
    const asked = params.get(kind);
    if (asked === null) continue;
    const id = idSchema.safeParse(asked);
    return {
      ...rest,
      key: `${kind} ${asked}`,
      selection: id.success ? { kind, id: id.data } : "malformed",
    };
  }
  return { ...rest, key: "list", selection: null };
}

/** As many as Next keeps of the pages left. */
const KEPT = 3;

/**
 * Comptes for its address, read in the browser: the server never gets the
 * account. The list and each detail are kept when left, hidden, as Next keeps
 * its pages: Back finds what was open and typed there. An id that can't be
 * one is a page that doesn't exist; one that has gone from the store returns
 * to the list with its message.
 */
export function AccountsFromAddress() {
  const latest = useOptionalLatestStore();
  const address = useAddress("/accounts", (to) => {
    const { selection } = shownAt(to);
    const kind = selection !== "malformed" && selection?.kind;
    const named =
      kind === "account" || kind === "pot"
        ? latest()
            ?.state?.all(kind)
            .find((o) => o.id === to.params.get(kind) && !o.archivedAt)
        : null;
    titleNow("Comptes", named?.name ?? null);
  });
  const [kept, setKept] = useState<readonly Shown[]>([]);
  const now = address && shownAt(address);
  if (now && JSON.stringify(now) !== JSON.stringify(kept[0]))
    setKept([now, ...kept.filter((k) => k.key !== now.key)].slice(0, KEPT));
  // Another page of the app was put at its top by the router.
  const was = useRef<string | null>(null);
  const key = now?.key ?? null;
  useLayoutEffect(() => {
    if (key === null) return;
    if (was.current !== null && was.current !== key && !cameBack())
      window.scrollTo(0, 0);
    was.current = key;
  }, [key]);
  if (kept.length === 0) return <AccountsSkeleton />;
  // One order whatever is shown: an element that moves would start again.
  const pages = [...kept]
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ key, ...shown }) => (
      <Activity key={key} mode={key === kept[0]?.key ? "visible" : "hidden"}>
        {shown.selection === "malformed" ? (
          <MissingPage />
        ) : (
          <AccountsFromStore {...shown} selection={shown.selection} />
        )}
      </Activity>
    ));
  return (
    <>
      <TitleKept of="Comptes" path="/accounts" />
      {pages}
    </>
  );
}

/** One store snapshot drives the list and the detail at every width. */
export function AccountsFromStore({
  selection,
  pending,
  pendingFirst = false,
  archives = false,
}: Partial<Omit<Shown, "key" | "selection">> & { selection: Selection }) {
  const today = useLocalToday();
  const kind = selection?.kind;
  const id = selection?.id;
  const request = useLoadedBundle(
    (state) =>
      readComptes(state, today, kind && id ? { kind, id } : null, pending),
    [today, kind, id, pending],
  );
  const loaded = request !== undefined && request !== null;
  useLayoutEffect(() => {
    if (!loaded || !pendingFirst || cameBack()) return;
    // A detail kept hidden holds one too.
    for (const el of document.querySelectorAll(`#${PENDING_ANCHOR}`))
      if (el.checkVisibility()) el.scrollIntoView();
  }, [loaded, pendingFirst]);
  if (!request) return <AccountsSkeleton />;
  const scope = `${kind} ${id}`;
  return (
    <SettlingAmounts scope={scope}>
      <RowFades scope={scope} rows="li, [data-row]" own>
        <ComptesScreen
          request={request}
          archives={archives}
          renderPocket={(p) => <ComptesPocket {...p} />}
          drawPot={drawPot}
        />
      </RowFades>
    </SettlingAmounts>
  );
}
