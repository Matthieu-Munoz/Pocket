// Where the menus of Activité's rows and of its line lead. Pure.
import type { Id, MonthKey, OperationTarget } from "@pocket/shared";
import { lineActivityHref } from "./links";

/** The page an operation leads to (_Voir Courses_, _Corriger le solde_). */
export function targetHref(target: OperationTarget): string {
  switch (target.kind) {
    case "line":
      return lineActivityHref(target.id, target.month);
    case "pot":
      return `/accounts/pots/${target.id}`;
    case "loan":
      return `/accounts/loans/${target.id}`;
    case "account":
      return `/accounts/${target.id}`;
  }
}

/** The line's editor, in the month shown. */
export function lineEditHref(line: Id, month: MonthKey): string {
  return `/plan?month=${month}&line=${line}`;
}
