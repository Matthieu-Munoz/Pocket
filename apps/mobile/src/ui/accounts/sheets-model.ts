// The rules of Comptes' two sheets, pure: the pending transfer's amount
// (Phase 4 Decisions: a `potRepay` stays within 1 … min(its expense,
// available + its own amount); any other row drawing on a pot within its
// available amount, the server's `ceilingOf`), and the correct-balance sheet
// (accounts.md § Correct balance; Decisions: _C’est le même solde_ offline is
// _Disponible en ligne_, a gap offline is queued).
import {
  ACCOUNTS_COPY,
  ApiError,
  type Cents,
  correctPreview,
  ERROR_MESSAGES,
  type PendingTransfer,
  potOverdrawnError,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import type { AccountsData } from "@/data/accounts-data";
import type { LocalData } from "@/data/view";

/** The inline error for a pending amount, or null when the server will take it. */
export function pendingAmountCheck(
  p: PendingTransfer,
  amount: Cents | null,
  data: Pick<LocalData, "transactions">,
  acc: Pick<AccountsData, "pots">,
): string | null {
  if (amount === null || amount <= 0) return SCHEMA_MESSAGES.amountMissing;
  if (p.fromPotId === null) return null;
  const pot = acc.pots.find((x) => x.id === p.fromPotId);
  if (!pot) return null;
  // What the pot could give without this row (its own amount is in owed back).
  const available = pot.available + (p.doneAt === null ? p.amount : 0);
  const expense =
    p.kind === "potRepay" && p.sourceTransactionId !== null
      ? data.transactions.find((t) => t.id === p.sourceTransactionId)
      : undefined;
  const ceiling =
    expense === undefined ? available : Math.min(expense.amount, available);
  return amount > ceiling ? potOverdrawnError(pot.name, available) : null;
}

export type CorrectSheet = {
  /** The sheet's title, the trigger's label. */
  title: string;
  /** _Solde dans Pocket_. */
  pocketLabel: string;
  /** _Solde affiché par ta banque_ / _Reste à payer affiché par ta banque_. */
  fieldLabel: string;
  /** _Ajustement de −12,40 €_ (live); null when nothing to adjust. */
  preview: string | null;
  /** _Ne compte pas dans le budget._ (pencil). */
  helper: string;
  /** _Corriger le solde_ or _C’est le même solde_. */
  button: string;
  canSave: boolean;
  /** _Disponible en ligne_ under the button when only the route can save it. */
  note: string | null;
  /** typed − current; null before a figure is typed. */
  gap: Cents | null;
};

export function correctSheet(i: {
  current: Cents;
  typed: Cents | null;
  loan: boolean;
  online: boolean;
}): CorrectSheet {
  const C = ACCOUNTS_COPY.correct;
  const title = i.loan ? C.loanTitle : C.title;
  const base = {
    title,
    pocketLabel: C.pocketBalance,
    fieldLabel: i.loan ? C.loanBankBalance : C.bankBalance,
    helper: ACCOUNTS_COPY.notInBudget,
  };
  if (i.typed === null)
    return {
      ...base,
      preview: null,
      button: C.title,
      canSave: false,
      note: null,
      gap: null,
    };
  const p = correctPreview(i.current, i.typed);
  // Only the route writes _Vérifié le_: the same balance needs the server.
  const offlineSame = p.gap === 0 && !i.online;
  return {
    ...base,
    preview: p.adjustment,
    button: p.button,
    canSave: !offlineSame,
    note: offlineSame ? ACCOUNTS_COPY.onlineOnly : null,
    gap: p.gap,
  };
}

/**
 * A failed correction: the server's words (_Le serveur ne répond pas.
 * Réessaie dans un moment._ when a queued op may already be on the server:
 * nothing was written), else the network's.
 */
export function correctWriteMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : ERROR_MESSAGES.network;
}
