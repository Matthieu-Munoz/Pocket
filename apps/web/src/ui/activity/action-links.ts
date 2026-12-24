// Where the menus of Activité's rows and of its line lead. Pure.
import type { Id, MonthKey, OperationTarget } from "@pocket/shared";
import { accountHref, loanHref, potHref } from "../accounts/account-href";
import { lineActivityHref } from "./links";

/** The page an operation leads to (_Voir Courses_, _Corriger le solde_). */
export function targetHref(target: OperationTarget): string {
  switch (target.kind) {
    case "line":
      return lineActivityHref(target.id, target.month);
    case "pot":
      return potHref(target.id);
    case "loan":
      return loanHref(target.id);
    case "account":
      return accountHref(target.id);
  }
}

/** The line's editor, in the month shown. */
export function lineEditHref(line: Id, month: MonthKey): string {
  return `/plan?month=${month}#line=${line}`;
}
