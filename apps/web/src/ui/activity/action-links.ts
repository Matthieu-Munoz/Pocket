// Where the menus of Activité's rows and of its line lead. Pure.
import type { Id, IsoDate, MonthKey, OperationTarget } from "@pocket/shared";
import { lineActivityHref } from "./links";

/** Add, opened on a line, a day (a past month's last) or as a purchase's refund. */
export function addHref({
  type,
  line,
  date,
  refund,
}: {
  type?: "expense" | "income";
  line?: Id;
  date?: IsoDate | null;
  /** The purchase paid back. */
  refund?: Id;
} = {}): string {
  const search = new URLSearchParams();
  if (type === "income") search.set("type", type);
  if (line) search.set("line", line);
  if (refund) search.set("refund", refund);
  if (date) search.set("date", date);
  const text = search.toString();
  return text ? `/add?${text}` : "/add";
}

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
