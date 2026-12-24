import type { AccountCorrectResponse } from "../../api/accounts";
import { centsSchema } from "../../domain/common";
import type { Cents, Id } from "../../domain/primitives";
import { allocation, savingsGroups } from "../../engine/comptes-warning";
import { formatMoney, spokenMoney } from "../../format/money";
import type { AccountsBundle } from "../../views/accounts";
import type { TransferDraft } from "../../views/comptes-transfer";
import { ACCOUNTS_COPY, correctPreview } from "../accounts";
import type { Selection } from "./overview";

const signed = { sign: "ledger", centsMode: "always" } as const;

/** Only an untouched field follows the bank balance. Clearing it must not
 * write zero or confirm a figure the user no longer sees. */
export function correctionSheet(
  b: AccountsBundle,
  id: Id,
  draft?: Cents | null,
) {
  const account = b.accounts.find((a) => a.id === id && !a.archivedAt);
  if (!account) return null;
  const loan = account.kind === "loan";
  const amount = draft === undefined ? account.balance : draft;
  const { gap, adjustment } = correctPreview(
    account.balance,
    amount ?? account.balance,
  );
  const valid =
    amount !== null &&
    centsSchema.safeParse(amount).success &&
    centsSchema.safeParse(gap).success;
  const same = "Le même que dans Pocket";
  return {
    title: loan ? ACCOUNTS_COPY.correct.loanBankBalance : "Solde à ta banque",
    amount,
    hint: !valid ? null : adjustment ? `${adjustment}, hors budget` : same,
    spoken: !valid
      ? null
      : gap === 0
        ? same
        : `Ajustement de ${spokenMoney(gap, signed)}, hors budget`,
    button:
      valid && gap === 0
        ? "C’est le bon"
        : loan
          ? "Corriger le reste"
          : ACCOUNTS_COPY.correct.title,
    command: valid
      ? { type: "account.correct" as const, id, body: { balance: amount } }
      : null,
  };
}

/** A save can race a new local balance. Only the returned adjustment can
 * be undone, and its amount is what the snackbar must name. */
export function correctionSaved({ transaction }: AccountCorrectResponse) {
  return transaction
    ? {
        message: `Solde corrigé, ajustement de ${formatMoney(transaction.amount, signed)}`,
        undo: { type: "transaction.delete" as const, id: transaction.id },
      }
    : { message: "Solde vérifié", undo: null };
}

export function allocationSheet(
  b: AccountsBundle,
  accountId: Id,
  transactionId: Id,
  draft?: Cents | null,
) {
  const group = savingsGroups(b).find((g) => g.account.id === accountId);
  if (!group?.pots.length) return null;
  const available = Math.max(0, group.loose);
  const amount = draft === undefined ? available : draft;
  return {
    title: "Ranger dans une poche",
    amount,
    hint:
      amount !== null && amount > available
        ? `Il n’y a que ${formatMoney(available)} à ranger`
        : "Rien à faire à ta banque",
    pots: group.pots.map(({ id, name, icon }) => {
      const body =
        amount === null ? null : allocation(b, accountId, id, amount);
      return {
        id,
        name,
        icon,
        command: body
          ? { type: "transaction.upsert" as const, id: transactionId, body }
          : null,
        saved: body ? `${formatMoney(body.amount)} dans ${name}` : null,
        undo: body
          ? { type: "transaction.delete" as const, id: transactionId }
          : null,
      };
    }),
  };
}

/** Both pickers use the same order. Keep the two ids together, including
 * when two savings accounts have identically named pots. _De_ offers a
 * savings account's loose money only when it has some. _Vers_ (`"to"`)
 * always offers the account, at zero or with every euro in its pots. */
export function transferPlaces(
  b: AccountsBundle,
  side: "from" | "to" = "from",
) {
  const savings = savingsGroups(b);
  const counts = new Map<string, number>();
  for (const { pots } of savings)
    for (const { name } of pots) counts.set(name, (counts.get(name) ?? 0) + 1);
  const accounts = b.accounts.filter(
    (a) => !a.archivedAt && (a.kind === "current" || a.kind === "cash"),
  );
  return [
    ...accounts.map((a) => ({ accountId: a.id, potId: null, label: a.name })),
    ...savings.flatMap(({ account, pots, loose }) => [
      ...pots.map((p) => ({
        accountId: account.id,
        potId: p.id,
        label:
          (counts.get(p.name) ?? 0) > 1
            ? `Poche ${p.name}, ${account.name}`
            : `Poche ${p.name}`,
      })),
      ...(loose > 0 || side === "to"
        ? [
            {
              accountId: account.id,
              potId: null,
              label: `${account.name}, sans poche`,
            },
          ]
        : []),
    ]),
  ];
}

type Place = Pick<TransferDraft, "accountId" | "potId">;

/** The place chosen for _De_ or _Vers_. The other side's own place turns the
 * transfer round, instead of leaving the same place on both (AN-47). */
export function chooseTransferEnd(
  draft: TransferDraft,
  side: "from" | "to",
  { accountId, potId }: Place,
): TransferDraft {
  const from = { accountId: draft.accountId, potId: draft.potId };
  const to = { accountId: draft.toAccountId, potId: draft.toPotId };
  const other = side === "from" ? to : from;
  const swaps = other.accountId === accountId && other.potId === potId;
  const [nextFrom, nextTo] = swaps
    ? [to, from]
    : side === "from"
      ? [{ accountId, potId }, to]
      : [from, { accountId, potId }];
  return nextFrom.accountId
    ? {
        ...draft,
        accountId: nextFrom.accountId,
        potId: nextFrom.potId,
        toAccountId: nextTo.accountId,
        toPotId: nextTo.potId,
      }
    : draft;
}

/** _De_ and _Vers_ turned round, the amount kept (AC-71). */
export const turnTransfer = (draft: TransferDraft): TransferDraft =>
  chooseTransferEnd(draft, "to", draft);

/** The three ways a transfer starts from an account or a pot. _Virement_
 * goes from an account, or towards it when it has nothing to send (a savings
 * account at zero, or with every euro in its pots). On a pot it puts money
 * in (WB-61). */
export function transferStarts(b: AccountsBundle, choice: Selection) {
  const takeOut = transferStart(b, choice, "from");
  const putIn = transferStart(b, choice, "to");
  const transfer =
    choice.kind === "pot" ? (putIn ?? takeOut) : (takeOut ?? putIn);
  return { transfer, putIn, takeOut };
}

/** Start on the chosen account's loose money or on the chosen pot.
 * A transfer from the main account goes to the first pot in plan order.
 * `side: "to"` starts towards the choice instead (_Mettre de l’argent_), with
 * the same other end: the default account, or a pot when that is the choice. */
export function transferStart(
  b: AccountsBundle,
  choice: Selection,
  side: "from" | "to" = "from",
): TransferDraft | null {
  const places = transferPlaces(b, "from");
  type Option = (typeof places)[number];
  const start = transferPlaces(b, side).find((p) =>
    choice.kind === "pot"
      ? p.potId === choice.id
      : p.accountId === choice.id && p.potId === null,
  );
  if (!start) return null;
  const current = b.accounts.find(
    (a) => !a.archivedAt && a.kind === "current",
  )?.id;
  const otherEnd = (among: Option[]) => {
    const others = among.filter(
      (p) => p.accountId !== start.accountId || p.potId !== start.potId,
    );
    return (
      others.find(
        (p) => p.accountId === b.defaultAccountId && p.potId === null,
      ) ??
      (start.accountId === b.defaultAccountId
        ? others.find((p) => p.potId !== null)
        : undefined) ??
      others.find((p) => p.accountId === current && p.potId === null) ??
      others[0]
    );
  };
  // Nowhere with money to send it: a savings account at zero will do.
  const other =
    otherEnd(places) ??
    (side === "from" && choice.kind === "account"
      ? otherEnd(transferPlaces(b, "to"))
      : undefined);
  const [from, to] = side === "to" ? [other, start] : [start, other];
  return from && to
    ? {
        origin: "ordinary",
        accountId: from.accountId,
        potId: from.potId,
        toAccountId: to.accountId,
        toPotId: to.potId,
        amount: 0,
      }
    : null;
}
