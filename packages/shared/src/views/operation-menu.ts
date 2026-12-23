// An operation's menu, one list for both apps and for every place that shows
// one (Activité, the operation's own ⋮, Comptes' history, the check-in): what
// can be done with it, in one order, then where it leads (_Voir Courses_),
// _Supprimer_ last. What can't be done now is left out, as the command would
// refuse it. Pure.
import { activityEditBody } from "../commands/activity-edits";
import { ledgerCalendar } from "../commands/late-changes";
import type { CommandOf } from "../commands/types";
import type { Line } from "../domain/lines";
import type { Id, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { countedMonthOf } from "../engine/account-months";
import { isCounted } from "../engine/first-month";
import type { LocalState } from "../local/types";
import { rowName } from "../ui/row-name";
import { pendingTransfersOf } from "./rows";
import { getTransactionOf, listLinesOf } from "./services";

/** What an operation leads to. A line opens on the month it counts for. */
export type OperationTarget =
  | { kind: "line"; id: Id; month: MonthKey }
  | { kind: "account" | "pot" | "loan"; id: Id };

export type OperationMenuItem =
  | {
      kind: "repeat" | "refund" | "changeLine" | "split" | "delete";
      label: string;
    }
  | { kind: "see" | "correct"; label: string; target: OperationTarget };

export type OperationMenu = { tx: Transaction; items: OperationMenuItem[] };

export const OPERATION_MENU_COPY = {
  repeat: "Refaire aujourd’hui",
  refund: "Rembourser",
  changeLine: "Changer de ligne",
  split: "Séparer une partie",
  see: (name: string) => `Voir ${name}`,
  correct: "Corriger le solde",
  /** A loan's: what is left to pay. */
  correctLoan: "Corriger le reste",
  delete: "Supprimer",
} as const;
const C = OPERATION_MENU_COPY;

/** An operation's title, as its row has it. */
export function operationTitle(
  tx: Pick<Transaction, "type" | "lineId" | "name" | "emoji" | "description">,
  lineName: string | null,
): string {
  if (!tx.name && tx.description) return tx.description;
  return rowName(tx, lineName).primary;
}

/**
 * The menu of operation `id`; null when it is deleted or gone. The option
 * hides the line, account or pot whose page this is, which leads nowhere new.
 */
export function operationMenu(
  state: LocalState,
  id: Id,
  { hide }: { hide?: Id } = {},
): OperationMenu | null {
  const tx = getTransactionOf(state, id);
  if (!tx || tx.deletedAt !== null) return null;
  const items: OperationMenuItem[] = [];
  const line = tx.lineId ? state.get("line", tx.lineId) : null;
  const lines = operationLines(state, tx);
  const calendar = ledgerCalendar(state);

  const place = (
    accountId: Id | null,
    potId: Id | null,
  ): { name: string; target: OperationTarget } | null => {
    const pot = potId ? state.get("pot", potId) : null;
    // A pot stands for its account, but only one still there does.
    if (pot)
      return pot.archivedAt
        ? null
        : { name: pot.name, target: { kind: "pot", id: pot.id } };
    const account = accountId ? state.get("account", accountId) : null;
    if (!account || account.archivedAt) return null;
    const kind = account.kind === "loan" ? "loan" : "account";
    return { name: account.name, target: { kind, id: account.id } };
  };

  if (tx.type === "adjustment") {
    // On a pot, its account's page is where a balance is corrected.
    const at = place(tx.accountId, null);
    if (at)
      items.push({
        kind: "correct",
        label: at.target.kind === "loan" ? C.correctLoan : C.correct,
        target: at.target,
      });
  } else {
    const account = state.get("account", tx.accountId);
    const everyday =
      tx.type === "expense" &&
      !tx.beforePocket &&
      (tx.lineId === null || line?.kind === "spending");
    if (everyday && account && !account.archivedAt && !line?.archivedAt)
      items.push({ kind: "repeat", label: C.repeat });
    if (tx.type === "expense" && !tx.beforePocket)
      items.push({ kind: "refund", label: C.refund });
    if (tx.type !== "transfer" && (tx.lineId || lines.length > 0))
      items.push({ kind: "changeLine", label: C.changeLine });
    if (
      everyday &&
      tx.amount > 1 &&
      isCounted(tx, calendar) &&
      (tx.lineId || lines.some((l) => l.kind === "spending")) &&
      // Once its pot was paid back, what the pot paid can't be shared out.
      !pendingTransfersOf(state).some(
        (p) =>
          p.kind === "potRepay" &&
          p.sourceTransactionId === tx.id &&
          p.deletedAt === null &&
          p.doneAt !== null,
      )
    )
      items.push({ kind: "split", label: C.split });
    if (line && !line.archivedAt)
      items.push({
        kind: "see",
        label: C.see(line.name),
        target: {
          kind: "line",
          id: line.id,
          month: countedMonthOf(tx, calendar),
        },
      });
    const places = [
      // An entry from before Pocket names an account nobody chose.
      tx.beforePocket ? null : place(tx.accountId, tx.potId),
      place(tx.toAccountId, tx.toPotId),
      place(null, tx.paidFromPotId),
    ];
    for (const at of places)
      if (at)
        items.push({ kind: "see", label: C.see(at.name), target: at.target });
  }
  items.push({ kind: "delete", label: C.delete });
  return {
    tx,
    items: items.filter((i) => i.kind !== "see" || i.target.id !== hide),
  };
}

/**
 * The live lines an operation can go to from its own, in the plan's order: a
 * purchase to a spending line or a bill, a refund to a spending line, an
 * income to an income line. A part split off goes to the spending ones.
 */
export function operationLines(state: LocalState, tx: Transaction): Line[] {
  const fits: readonly Line["kind"][] =
    tx.type === "expense"
      ? ["spending", "bill"]
      : tx.type === "refund"
        ? ["spending"]
        : tx.type === "income"
          ? ["income"]
          : [];
  return listLinesOf(state).lines.filter(
    (l) => l.id !== tx.lineId && fits.includes(l.kind),
  );
}

/** The edit that only moves an operation to another line, or out of the plan. */
export function operationLineEdit(
  state: LocalState,
  tx: Transaction,
  lineId: Id | null,
): CommandOf<"transaction.activity">["action"] {
  return {
    kind: "edit",
    body: {
      // An opening entry keeps its month; another's follows its line, as in
      // the operation's form.
      ...activityEditBody(
        tx,
        tx.beforePocket ? undefined : ledgerCalendar(state),
      ),
      lineId,
    },
  };
}
