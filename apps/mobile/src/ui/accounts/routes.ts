// Where Comptes and its details navigate to (accounts.md § Routes, Android).
import type { AccountKind, Id, MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import type { HistoryTarget } from "../activity/HistoryScreen";
import { sessionStore } from "../session-store";
import { sharedMonth } from "../shared-month";

/**
 * Set by Home's banner _Voir_ (and a pot tile's _Voir le virement à faire_):
 * Comptes scrolls to _Virements à faire_ when it next shows, then clears it.
 */
export const showPendingRequest = sessionStore<number>(0);

/**
 * Comptes, scrolled to _Virements à faire_ (home.md § Banners: the pending
 * transfers banner's _Voir_). Mobile-pot-flows' banner calls this.
 */
export function openPendingTransfers(): void {
  showPendingRequest.set(showPendingRequest.get() + 1);
  router.navigate("/accounts");
}

export function openAccount(id: Id): void {
  router.push({ pathname: "/accounts/[id]", params: { id } });
}

export function openPot(id: Id): void {
  router.push({ pathname: "/pots/[id]", params: { id } });
}

/** Inline destination for loan links, including the former /loans/[id] route. */
export function loanRoute(id: Id) {
  return { pathname: "/accounts" as const, params: { loan: id } };
}

/** _Ajouter un compte_ (a type from the menu) and _Ajouter un prêt_ (`loan`). */
export function openNewAccount(type: AccountKind): void {
  router.push({ pathname: "/accounts/new", params: { type } });
}

export function openEditAccount(id: Id): void {
  router.push({ pathname: "/accounts/[id]/edit", params: { id } });
}

/** _Créer une poche_, in a savings account when it is known. */
export function openNewPot(accountId?: Id): void {
  router.push({
    pathname: "/pots/new",
    params: accountId ? { account: accountId } : {},
  });
}

export function openEditPot(id: Id): void {
  router.push({ pathname: "/pots/[id]/edit", params: { id } });
}

/** _Comptes archivés_ (the header's overflow). */
export function openArchived(): void {
  router.push("/accounts/archived");
}

/**
 * A line's editor, on `month` or on the current one: Comptes reads today. The
 * editor takes the month Plan and Activité share, which may have been left on
 * another.
 */
export function openLineEditor(
  lineId: Id,
  month: MonthKey | null = null,
): void {
  sharedMonth.set(month);
  router.push({ pathname: "/plan/line/[id]", params: { id: lineId } });
}

/** _Ajouter une dépense_ and _Ajouter un revenu_ in an account's menu: Add on
 * that account. */
export function openAddOn(accountId: Id, type: "expense" | "income"): void {
  router.push({ pathname: "/add", params: { type, from: accountId } });
}

/** _Virement_ on an account's detail: Add in _Virement_ mode with _De_ set. */
export function openTransferFrom(accountId: Id): void {
  router.push({
    pathname: "/add",
    params: { type: "transfer", from: accountId },
  });
}

/**
 * _Payer avec cette poche_: Add with _Payé avec la poche …_ on. Mobile-pot-
 * flows reads `pot` (the web's `/add?pot=<id>`); until then Add opens as an
 * expense.
 */
export function openPayWithPot(potId: Id): void {
  router.push({ pathname: "/add", params: { pot: potId } });
}

/** Voir tout and Paiements: the search belongs to this stack entry, so Back
 * returns to the originating detail with its scroll position intact. */
export function openActivityHistory(subject: HistoryTarget): void {
  router.push({
    pathname: "/activity/history",
    params: { [subject.kind]: subject.id },
  });
}

/** A history row: the transaction screen. */
export function openTransaction(id: Id): void {
  router.push({ pathname: "/transaction/[id]", params: { id } });
}
