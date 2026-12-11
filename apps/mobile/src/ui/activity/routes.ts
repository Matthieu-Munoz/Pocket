// Where Activity and the transaction screen navigate to.
import type { Id, MonthClose, MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import { sharedMonth } from "../shared-month";
import { afterCloseFilters } from "./filters";
import { showFilters } from "./session";

/** Add (expense), from the Add button or the empty month's _Ajouter une dépense_. */
export function openAdd(): void {
  router.push("/add");
}

/** Add in edit mode for a transaction (_Modifier_ on the transaction screen). */
export function openEdit(id: Id): void {
  router.push({ pathname: "/add", params: { edit: id } });
}

/** The transaction screen (a row tapped). */
export function openTransaction(id: Id): void {
  router.push({ pathname: "/transaction/[id]", params: { id } });
}

/**
 * Comptes at _Virements à faire_ (Home's banner _Voir_, a pot payment's
 * pending transfer on the transaction screen). Comptes (lane
 * mobile-accounts) reads `section=virements` to land scrolled to the
 * section, and `pending=<id>` for the row to show.
 */
export function openPendingTransfers(pendingId?: Id): void {
  router.navigate({
    pathname: "/accounts",
    params: pendingId
      ? { section: PENDING_SECTION, pending: pendingId }
      : { section: PENDING_SECTION },
  });
}

/** The Comptes section `openPendingTransfers` opens at (web: `/accounts#virements`). */
export const PENDING_SECTION = "virements";

/**
 * Activity filtered to _Ajoutée après clôture_ for a closed month (wave 5d,
 * decision 1): the closed summary's _Modifié après clôture_ line.
 */
export function openAfterClose(
  close: Pick<MonthClose, "month" | "closedAt">,
): void {
  showFilters(afterCloseFilters(close));
  router.navigate("/activity");
}

/**
 * Plan on a month, from a future month's _Voir le plan de janvier 2027_: the
 * month is shared with Plan (patterns § Month navigation), so Plan opens on it.
 */
export function openPlan(month: MonthKey): void {
  sharedMonth.set(month);
  router.navigate("/plan");
}
