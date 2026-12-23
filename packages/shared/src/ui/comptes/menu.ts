// The one menu of an account, a pot, a loan or a split purchase: its page's
// ⋮, a hold on Android, a right click on the web. Which items, in which
// order, in which words, and why one can't be used now. The apps only draw it.
import type { Id } from "../../domain/primitives";
import type { LocalState } from "../../local/types";
import type { ComptesPage } from "../../views/comptes";
import type { TransferDraft } from "../../views/comptes-transfer";
import { ACCOUNTS_COPY } from "../accounts";
import { HOME_COPY } from "../home";
import { COMPTES_COPY as copy } from "./copy";
import { orderWrites, stepOrders } from "./order";
import { deleteChoice } from "./removal";
import { transferStarts } from "./sheets";

export type ComptesSubject = {
  kind: "account" | "pot" | "loan" | "instalment";
  id: Id;
};

export type OrderPatch = {
  type: "account.patch" | "pot.patch";
  id: Id;
  body: { sortOrder: number };
};

export type ComptesAction =
  | { kind: "correct" }
  | { kind: "transfer" | "putIn" | "takeOut"; draft: TransferDraft }
  | { kind: "createPot" }
  | { kind: "pay" }
  | { kind: "pending"; id: Id }
  | { kind: "add"; type: "expense" | "income" }
  | { kind: "visibility"; starred: boolean }
  /** The text to copy: _1482,35_, which a bank's field and a sheet both read. */
  | { kind: "copyBalance"; text: string }
  | { kind: "payments" | "line" | "editLine"; lineId: Id }
  | { kind: "addPayment" | "monthsAhead" | "edit" | "archive" | "delete" }
  | { kind: "move"; writes: OrderPatch[] };

export type ComptesMenuItem = {
  action: ComptesAction;
  label: string;
  /** Drawn as a checkbox; absent on a plain item. */
  checked?: boolean;
  /** Destroys: last, set apart. */
  danger?: boolean;
  /** Why it can't be used now, to show in its place; null when it can. */
  blocked: string | null;
};

const item = (
  action: ComptesAction,
  label: string,
  more: Partial<Omit<ComptesMenuItem, "action" | "label">> = {},
): ComptesMenuItem => ({ action, label, blocked: null, ...more });

/** _1482,35_: the balance as a person would type it. */
export function balanceText(cents: number): string {
  const abs = Math.abs(cents);
  return `${cents < 0 ? "-" : ""}${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/**
 * Null when the subject is gone. `page` is the page the menu is opened from,
 * read with the subject selected (`comptesPage(state, today, subject)`) for an
 * account or a pot.
 */
export function comptesMenu(
  state: LocalState,
  { bundle: b, view }: ComptesPage,
  subject: ComptesSubject,
): ComptesMenuItem[][] | null {
  const { kind, id } = subject;
  const shown = (groups: (ComptesMenuItem | null | undefined | false)[][]) =>
    groups
      .map((g) => g.filter((i): i is ComptesMenuItem => !!i))
      .filter((g) => g.length > 0);

  const moves = (ids: readonly Id[]) => {
    const pot = b.pots.find((p) => kind === "pot" && p.id === id);
    const rows = pot
      ? b.pots.filter((p) => p.accountId === pot.accountId)
      : b.accounts;
    const type = pot ? ("pot.patch" as const) : ("account.patch" as const);
    const { up, down } = stepOrders(ids, id);
    const move = (order: Id[] | null, label: string) =>
      order &&
      item(
        {
          kind: "move",
          writes: orderWrites(rows, order).map((w) => ({
            type,
            id: w.id,
            body: { sortOrder: w.sortOrder },
          })),
        },
        label,
      );
    return [move(up, copy.moveUp), move(down, copy.moveDown)];
  };

  if (kind === "loan" || kind === "instalment") {
    const rows = view.debts?.rows ?? [];
    const row = rows.find((r) => r.kind === kind && r.id === id);
    if (!row) return null;
    const { lineId } = row;
    if (kind === "instalment")
      return shown([
        row.actions.flatMap((a) =>
          a.kind === "line" || a.kind === "payments"
            ? [item({ kind: a.kind, lineId: a.id }, a.label)]
            : [],
        ),
      ]);
    const label = (action: string) =>
      [...row.actions, ...row.menu].find((a) => a.kind === action)?.label;
    const payments = label("payments");
    const editPayment = label("editPayment");
    return shown([
      [
        item({ kind: "correct" }, label("correct") ?? copy.correct),
        lineId !== null &&
          !!payments &&
          item({ kind: "payments", lineId }, payments),
      ],
      [
        item({ kind: "monthsAhead" }, copy.monthsAhead),
        lineId !== null &&
          !!editPayment &&
          item({ kind: "editLine", lineId }, editPayment),
        lineId === null &&
          !row.paidOff &&
          item({ kind: "addPayment" }, copy.addPayment),
        item({ kind: "edit" }, copy.edit),
        ...moves(rows.filter((r) => r.kind === "loan").map((r) => r.id)),
        item({ kind: "delete" }, copy.delete, { danger: true }),
      ],
    ]);
  }

  const detail = view.detail;
  if (detail?.kind !== kind) return null;
  const { transfer, putIn, takeOut } = transferStarts(b, { kind, id });
  const transfers = [
    transfer && item({ kind: "transfer", draft: transfer }, copy.transfer),
    putIn && item({ kind: "putIn", draft: putIn }, copy.putIn),
    takeOut && item({ kind: "takeOut", draft: takeOut }, copy.takeOut),
  ];
  const deletion = deleteChoice(state, b, kind, id);
  const last = [
    item({ kind: "archive" }, copy.archive),
    deletion &&
      item({ kind: "delete" }, copy.delete, {
        danger: true,
        blocked: deletion.blocked,
      }),
  ];

  if (detail.kind === "pot") {
    const { pot } = detail;
    const stored = b.pots.find((p) => p.id === id);
    const pending = b.pending.find(
      (t) =>
        !t.doneAt && !t.deletedAt && (t.fromPotId === id || t.toPotId === id),
    );
    const siblings = view.savings.accounts.find((a) => a.id === pot.accountId);
    return shown([
      [
        ...transfers,
        pot.pay &&
          item({ kind: "pay" }, pot.pay.label, { blocked: pot.pay.hint }),
        pending &&
          item({ kind: "pending", id: pending.id }, ACCOUNTS_COPY.viewPending),
      ],
      [
        pot.editor &&
          item(
            { kind: "editLine", lineId: pot.editor.lineId },
            HOME_COPY.editLine,
          ),
        item({ kind: "monthsAhead" }, copy.monthsAhead),
      ],
      [
        stored &&
          item(
            { kind: "copyBalance", text: balanceText(stored.balance) },
            copy.copyBalance,
          ),
        item({ kind: "edit" }, copy.edit),
        ...moves(siblings?.pots.map((p) => p.id) ?? []),
        ...last,
      ],
    ]);
  }

  const { account, visibility } = detail;
  // The main everyday account always leads the pocket: it has no place to
  // change, and the others change theirs among themselves.
  const siblings =
    account.kind === "savings" ? view.savings.accounts : view.everyday.others;
  return shown([
    [
      item({ kind: "correct" }, copy.correct),
      ...transfers,
      account.kind === "savings" && item({ kind: "createPot" }, copy.createPot),
    ],
    [
      item({ kind: "add", type: "expense" }, copy.addExpense),
      item({ kind: "add", type: "income" }, copy.addIncome),
    ],
    [
      visibility &&
        item(
          { kind: "visibility", starred: !visibility.checked },
          visibility.label,
          { checked: visibility.checked },
        ),
      item(
        { kind: "copyBalance", text: balanceText(account.balance) },
        copy.copyBalance,
      ),
      item({ kind: "edit" }, copy.edit),
      ...moves(siblings.map((a) => a.id)),
      ...last,
    ],
  ]);
}
