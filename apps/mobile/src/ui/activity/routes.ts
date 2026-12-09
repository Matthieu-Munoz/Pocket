// Where Activity and the transaction screen navigate to.
import type { Id, MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import { sharedMonth } from "../shared-month";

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
 * Plan on a month, from a future month's _Voir le plan de janvier 2027_: the
 * month is shared with Plan (patterns § Month navigation), so Plan opens on it.
 */
export function openPlan(month: MonthKey): void {
  sharedMonth.set(month);
  router.navigate("/plan");
}
