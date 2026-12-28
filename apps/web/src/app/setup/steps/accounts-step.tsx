"use client";

import {
  ACCOUNT_KIND_LABELS,
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountWithBalance,
  ApiError,
  accountRowView,
  type Cents,
  COMPTES_COPY,
  type Id,
  setupAccountRemoval,
} from "@pocket/shared";
import { type ReactNode, useId, useState } from "react";
import { AccountForm, type AccountWrite } from "@/ui/accounts/dialogs";
import { useStoreWriter } from "@/ui/plan/local-data";
import { MoneyText } from "@/ui/pocket/money-text";
import { ownChange } from "@/ui/pocket/own-change";
import { Dialog } from "@/ui/system/dialog";
import { useInvalidSubmit } from "@/ui/system/form-feedback";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { MoneyField } from "@/ui/system/money-field";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import {
  type AccountRow,
  type AccountsDraft,
  accountRows,
  defaultIdOf,
  kindsLeft,
  newDraft,
  saveAccountDrafts,
  startingDraft,
} from "../account-drafts";
import { useSetupDraft } from "../setup-draft";
import { removeAccount, saveAccount } from "../setup-writes";
import { Pick, Picks } from "./pick";
import { RemoveButton, useRemoval } from "./removal";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

/** Each type's icon (07-iconography) and the words of its choice. */
const KIND_LOOK: Record<AccountKind, { pick: string; icon: IconName }> = {
  current: { pick: "Compte courant", icon: "account_balance" },
  savings: { pick: "Compte épargne", icon: "savings" },
  mealVoucher: { pick: "Titres-restaurant", icon: "restaurant" },
  cash: { pick: "Espèces", icon: "payments" },
  loan: { pick: "Prêt", icon: "request_quote" },
};

const fieldId = (id: Id) => `solde-${id}`;
const pickId = (kind: AccountKind) => `ajouter-${kind}`;

const NAME =
  "state-layer -mx-1 flex min-h-11 min-w-0 flex-1 flex-col max-narrow:basis-[calc(100%-2.25rem)] justify-center rounded-small px-1 text-start text-body-large text-on-surface";

/**
 * The accounts with their balance to type, then the loans under a small
 * _Prêts_ heading: a debt isn't read as money you have (audit S7). The name
 * opens the account's sheet.
 */
export function AccountList({
  rows,
  loans,
  defaultId,
  problems = {},
  saving = false,
  onOpen,
  onBalance,
}: {
  rows: readonly AccountRow[];
  loans: readonly AccountWithBalance[];
  defaultId: Id | null;
  /** What is wrong with a balance, by account, once _Continuer_ is pressed. */
  problems?: Readonly<Record<Id, string>>;
  saving?: boolean;
  onOpen: (id: Id) => void;
  onBalance: (id: Id, cents: Cents | null, problem: string | null) => void;
}) {
  const heading = useId();
  const currents = rows.filter((r) => r.kind === "current").length;
  const line = (
    { id, kind, name }: Pick<AccountRow, "id" | "kind" | "name">,
    meta: string | null,
    end: ReactNode,
  ) => (
    <li
      key={id}
      data-row=""
      className="flex min-h-14 items-center gap-3 border-rule border-t px-1.5 py-1 first:border-t-0 max-narrow:flex-wrap"
    >
      <Icon name={KIND_LOOK[kind].icon} className="text-on-surface" />
      <button
        type="button"
        aria-haspopup="dialog"
        className={NAME}
        onClick={() => onOpen(id)}
      >
        <span className="wrap-break-word">{name}</span>
        {meta ? (
          <span className="text-object-detail text-pencil leading-[1.125rem]!">
            {meta}
          </span>
        ) : null}
      </button>
      {end}
    </li>
  );
  return (
    <RowFades scope="accounts" rows="[data-row]" own>
      <ul className="flex flex-col">
        {rows.map((row) =>
          line(
            row,
            accountRowView(row.account, {
              // The one current account needs no word on it.
              isDefault:
                row.id === defaultId &&
                (row.kind !== "current" || currents > 1),
              potCount: 0,
            }).meta,
            <MoneyField
              id={fieldId(row.id)}
              inRow
              label={row.name}
              hint="0"
              hintAtRest
              value={row.balance}
              allowZero
              allowNegative
              readOnly={saving}
              errorText={problems[row.id] ?? null}
              onValueChange={(cents, problem, { text, refused }) =>
                // Left empty, it is 0; not when a refused paste left it so.
                onBalance(
                  row.id,
                  cents,
                  !refused && text.trim() === "" ? null : problem,
                )
              }
            />,
          ),
        )}
      </ul>
      {loans.length > 0 ? (
        <section aria-labelledby={heading} className="mt-4 flex flex-col">
          <h2 id={heading} className="px-1.5 text-title-small text-on-surface">
            {ACCOUNTS_COPY.sections.loans}
          </h2>
          <ul className="flex flex-col">
            {loans.map((loan) =>
              line(
                loan,
                ACCOUNTS_COPY.remaining,
                <MoneyText
                  cents={loan.balance}
                  className="max-narrow:ms-auto"
                />,
              ),
            )}
          </ul>
        </section>
      ) : null}
    </RowFades>
  );
}

type Sheet = { mode: "loan" } | { mode: "edit"; id: Id };

/**
 * Step 2, _Tes comptes aujourd’hui_: each account with today's balance, the
 * other kinds added in one tap, a loan through its sheet. They are drafts
 * until _Continuer_ (`account-drafts.ts`). At least one account to go on.
 */
export function AccountsStep(props: StepData) {
  const { accounts, today } = props;
  const { busy, advance, errorBox } = useSetupNav("accounts");
  const store = useStoreWriter();
  const removal = useRemoval();
  const invalid = useInvalidSubmit();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [blank, setBlank] = useState(() => newDraft("current"));
  const [kept, setKept] = useSetupDraft("accounts");
  const [problems, setProblems] = useState<Record<Id, string>>({});
  const [told, setTold] = useState(false);

  const draft = kept ?? startingDraft(accounts, blank);
  const change = (next: (now: AccountsDraft) => AccountsDraft) =>
    setKept((now) => next(now ?? startingDraft(accounts, blank)));
  const rows = accountRows(accounts, draft, today);
  const loans = accounts
    .filter((a) => a.kind === "loan")
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const defaultId = defaultIdOf(rows, draft, props.defaultAccountId);

  const solved = (id: Id) => setProblems(({ [id]: _, ...rest }) => rest);

  const setBalance = (
    id: Id,
    balance: Cents | null,
    problem: string | null,
  ) => {
    setProblems(({ [id]: _, ...rest }) =>
      problem === null ? rest : { ...rest, [id]: problem },
    );
    change(({ added, balances }) =>
      added.some((a) => a.id === id)
        ? {
            added: added.map((a) => (a.id === id ? { ...a, balance } : a)),
            balances,
          }
        : { added, balances: { ...balances, [id]: balance } },
    );
  };

  const drop = (id: Id) => {
    solved(id);
    change(({ added, balances: { [id]: __, ...balances } }) => ({
      added: added.filter((a) => a.id !== id),
      balances,
    }));
  };

  const add = (kind: AccountKind) => {
    if (kind === "loan") return setSheet({ mode: "loan" });
    const account = newDraft(kind);
    // Kept here until _Continuer_, and the person's own all the same.
    void ownChange(async () =>
      change(({ added, balances }) => ({
        added: [...added, account],
        balances,
      })),
    );
    requestAnimationFrame(() =>
      document.getElementById(fieldId(account.id))?.focus(),
    );
  };

  const remove = (id: Id, kind: AccountKind) => {
    setSheet(null);
    if (!store.state().get("account", id)) {
      void ownChange(async () => drop(id));
      requestAnimationFrame(() =>
        document.getElementById(pickId(kind))?.focus({ preventScroll: true }),
      );
      return;
    }
    void removal(
      COMPTES_COPY.accountDeleted,
      async () => {
        const undo = await removeAccount(store, id);
        drop(id);
        return undo;
      },
      pickId(kind),
    );
  };

  const write: AccountWrite = async (to, save) => {
    if (save.balance === null) return;
    const { name, balance, isDefault } = save;
    const id = save.account?.id;
    const waiting = draft.added.find((a) => a.id === id);
    if (waiting) {
      await ownChange(async () =>
        change(({ added, balances }) => ({
          added: added.map((a) =>
            a.id === id
              ? {
                  ...a,
                  name,
                  balance,
                  isDefault: isDefault && id !== props.defaultAccountId,
                }
              : isDefault
                ? { ...a, isDefault: false }
                : a,
          ),
          balances,
        })),
      );
      solved(waiting.id);
      return;
    }
    // As it is stored: the sheet was given the balance typed in the row.
    const account = accounts.find((a) => a.id === id) ?? null;
    if (id !== undefined && !account)
      throw new ApiError(409, "conflict", COMPTES_COPY.goneAccount);
    await saveAccount(to, { ...save, account, balance });
    if (id === undefined) return;
    solved(id);
    change(({ added, balances: { [id]: _, ...balances } }) => ({
      added: isDefault ? added.map((a) => ({ ...a, isDefault: false })) : added,
      balances,
    }));
  };

  const go = () => {
    const wrong = rows.filter((r) => problems[r.id] !== undefined);
    if (wrong.length > 0) {
      setTold(true);
      invalid.report(wrong.map((r) => fieldId(r.id)));
      return;
    }
    setTold(false);
    // Kept with its ids: another press after a failure makes no second copy.
    setKept(() => draft);
    void advance(
      () =>
        saveAccountDrafts(store, draft, {
          accounts,
          today,
          defaultAccountId: props.defaultAccountId,
        }),
      () => {
        setKept(() => null);
        setBlank(newDraft("current"));
      },
    );
  };

  return (
    <>
      {errorBox}
      {invalid.region}
      <AccountList
        rows={rows}
        loans={loans}
        defaultId={defaultId}
        problems={told ? problems : undefined}
        saving={busy}
        onOpen={(id) => setSheet({ mode: "edit", id })}
        onBalance={setBalance}
      />
      <Picks>
        {kindsLeft(rows).map((kind) => (
          <Pick
            key={kind}
            id={pickId(kind)}
            icon={KIND_LOOK[kind].icon}
            sheet={kind === "loan"}
            onClick={() => {
              if (!busy) add(kind);
            }}
          >
            {KIND_LOOK[kind].pick}
          </Pick>
        ))}
      </Picks>

      <AccountSheet
        sheet={sheet}
        accounts={[...loans, ...rows.map((row) => row.account)]}
        data={{
          ...props,
          // A loan's payment is stored at once, and can only name an account
          // that is: with none, it goes by the default one.
          defaultAccountId:
            sheet?.mode === "edit" ? defaultId : props.defaultAccountId,
        }}
        write={write}
        unread={sheet?.mode === "edit" && problems[sheet.id] !== undefined}
        onClose={() => setSheet(null)}
        onRemove={remove}
      />

      <StepButtons
        busy={busy}
        missing={
          rows.length === 0 && loans.length === 0 ? "Ajouter un compte" : null
        }
        onContinue={go}
      />
    </>
  );
}

/**
 * Comptes' own account form (WS-02): the account whose name was pressed, or a
 * new loan; its balance is a starting one and stays editable.
 */
function AccountSheet({
  sheet,
  accounts,
  data,
  write,
  unread,
  onClose,
  onRemove,
}: {
  sheet: Sheet | null;
  accounts: readonly AccountWithBalance[];
  data: StepData;
  write: AccountWrite;
  /** The row holds a balance that can't be read. */
  unread: boolean;
  onClose: () => void;
  onRemove: (id: Id, kind: AccountKind) => void;
}) {
  const account =
    sheet?.mode === "edit"
      ? (accounts.find((a) => a.id === sheet.id) ?? null)
      : null;
  const open = sheet?.mode === "loan" || account !== null;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={account?.name ?? ACCOUNT_KIND_LABELS.loan}
      form
    >
      {open ? (
        <AccountForm
          key={account?.id ?? "loan"}
          sheet={
            account ? { mode: "edit", account } : { mode: "new", loan: true }
          }
          preset={account ? undefined : "loan"}
          editBalance
          balanceUnread={unread}
          monthStart={false}
          write={write}
          data={data}
          onDone={onClose}
        >
          {account ? (
            <RemoveAccount
              id={account.id}
              onRemove={() => onRemove(account.id, account.kind)}
            />
          ) : null}
        </AccountForm>
      ) : null}
    </Dialog>
  );
}

/** _Supprimer_ (SY-32), or why it stays: a pot, a line or the default account. */
function RemoveAccount({ id, onRemove }: { id: Id; onRemove: () => void }) {
  const { state } = useStoreWriter();
  const [refused, setRefused] = useState<string | null>(null);
  return (
    <div className="flex flex-col">
      <RemoveButton
        onClick={() => {
          const blocked = setupAccountRemoval(state(), id)?.blocked ?? null;
          setRefused(blocked);
          if (blocked === null) onRemove();
        }}
      />
      <Reveal show={refused !== null}>
        <p role="alert" className="text-body-medium text-on-surface-variant">
          {refused}
        </p>
      </Reveal>
    </div>
  );
}
