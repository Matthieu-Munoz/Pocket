// Where Activity and the transaction screen navigate to.
import type {
  Id,
  IsoDate,
  MonthClose,
  MonthKey,
  OperationTarget,
} from "@pocket/shared";
import { router } from "expo-router";
import { loanRoute, openAccount, openPot } from "../accounts/routes";
import { sharedMonth } from "../shared-month";

/** Add (expense), from the Add button or the empty month's _Ajouter une dépense_. */
export function openAdd(): void {
  // Not `push`: a double tap would stack two of them.
  router.navigate("/add");
}

/** Add on a line or a day: a past month's last, null for today. */
export function openAddOn(on: {
  type?: "expense" | "income";
  line?: Id;
  date?: IsoDate | null;
}): void {
  router.navigate({
    pathname: "/add",
    params: {
      ...(on.type === "income" ? { type: on.type } : {}),
      ...(on.line ? { line: on.line } : {}),
      ...(on.date ? { date: on.date } : {}),
    },
  });
}

/** Add as the refund of a purchase (_Rembourser_). */
export function openRefund(id: Id): void {
  router.push({ pathname: "/add", params: { refund: id } });
}

/** Where an operation leads: _Voir Courses_, _Corriger le solde_. */
export function openTarget(target: OperationTarget): void {
  if (target.kind === "line")
    router.push({
      pathname: "/line/[id]",
      params: { id: target.id, month: target.month },
    });
  else if (target.kind === "account") openAccount(target.id);
  else if (target.kind === "pot") openPot(target.id);
  else router.navigate(loanRoute(target.id));
}

/** Add on _Revenu_ or _Virement_, from what holding Add offers. */
export function openAddAs(type: "income" | "transfer"): void {
  router.navigate({ pathname: "/add", params: { type } });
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
 * decision 1): the closed summary's _Modifié après clôture_ line. Pushed
 * over the summary (`/after-close/[month]`), so Back returns to it as on the
 * web; the Activity tab's own search is left alone.
 */
export function openAfterClose(close: Pick<MonthClose, "month">): void {
  router.push({
    pathname: "/after-close/[month]",
    params: { month: close.month },
  });
}

/**
 * Plan on a month, from a future month's _Voir le plan de janvier 2027_: the
 * month is shared with Plan (patterns § Month navigation), so Plan opens on it.
 */
export function openPlan(month: MonthKey): void {
  sharedMonth.set(month);
  router.navigate("/plan");
}
