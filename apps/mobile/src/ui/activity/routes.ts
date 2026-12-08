// Where Activity and the transaction screen navigate to.
//
// `/add` and `/add?edit=<id>` are built by the mobile-add lane in parallel, so
// typed routes don't know them in this branch. The two navigations live here
// with one narrow cast each; the orchestrator removes the casts after merge.
import type { Id, MonthKey } from "@pocket/shared";
import { type Href, router } from "expo-router";
import { sharedMonth } from "./session";

/** Add (expense), from the Add button or the empty month's _Ajouter une dépense_. */
export function openAdd(): void {
  router.push("/add" as Href); // cast: /add lands with mobile-add
}

/** Add in edit mode for a transaction (_Modifier_ on the transaction screen). */
export function openEdit(id: Id): void {
  router.push(`/add?edit=${id}` as Href); // cast: /add lands with mobile-add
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
