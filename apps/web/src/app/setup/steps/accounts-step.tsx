"use client";

import {
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountWithBalance,
  accountRowView,
  COMPTES_COPY,
  type Id,
  setupAccountRemoval,
} from "@pocket/shared";
import { useId, useState } from "react";
import { AccountForm, type AccountWrite } from "@/ui/accounts/dialogs";
import { useStoreWriter } from "@/ui/plan/local-data";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import type { IconName } from "@/ui/system/icon-names";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { removeAccount, saveAccount } from "../setup-writes";
import { RemoveButton, useRemoval } from "./removal";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

/** Account types (09-content § Accounts), their icons (07-iconography) and add chips. */
export const ACCOUNT_KIND_LOOK: Record<
  AccountKind,
  { label: string; chip: string; icon: IconName }
> = {
  current: {
    label: "Compte courant",
    chip: "Compte courant",
    icon: "account_balance",
  },
  savings: { label: "Compte épargne", chip: "Compte épargne", icon: "savings" },
  mealVoucher: {
    label: "Carte titres-restaurant",
    chip: "Titres-restaurant",
    icon: "restaurant",
  },
  cash: { label: "Espèces", chip: "Espèces", icon: "payments" },
  loan: { label: "Prêt", chip: "Prêt", icon: "account_balance" },
};

const KIND_ORDER: readonly AccountKind[] = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
  "loan",
];

type Sheet =
  | { mode: "new"; kind: AccountKind }
  | { mode: "edit"; account: AccountWithBalance };

/**
 * The accounts added so far, then the loans under a small _Prêts_ heading: a
 * debt isn't read as money you have (audit S7). A meta never repeats the
 * name: _Compte courant_ reads _par défaut_ alone (S8), as in Comptes.
 */
export function AccountList({
  accounts,
  defaultAccountId,
  onEdit,
}: {
  accounts: readonly AccountWithBalance[];
  defaultAccountId: Id | null;
  onEdit: (account: AccountWithBalance) => void;
}) {
  const id = useId();
  const sorted = [...accounts].sort((a, b) => a.sortOrder - b.sortOrder);
  const own = sorted.filter((a) => a.kind !== "loan");
  const loans = sorted.filter((a) => a.kind === "loan");
  const row = (account: AccountWithBalance) => {
    const meta =
      account.kind === "loan"
        ? "Reste à payer"
        : accountRowView(account, {
            isDefault: account.id === defaultAccountId,
            potCount: 0,
          }).meta;
    return (
      <li
        key={account.id}
        data-row=""
        className="relative flex items-center pe-1"
      >
        {/* The row opens its sheet, as the pots' and the lines' do (SY-37). */}
        <button
          type="button"
          aria-haspopup="dialog"
          className="state-layer flex min-h-list-two-line min-w-0 flex-1 items-center gap-3 rounded-medium ps-4 pe-3 text-start max-narrow:flex-wrap max-narrow:gap-y-0 max-narrow:ps-0"
          onClick={() => onEdit(account)}
        >
          {/* The Account avatar (pocket-components § Avatars). */}
          <span className="grid size-avatar shrink-0 place-items-center rounded-full bg-secondary-container text-on-secondary-container">
            <Icon name={ACCOUNT_KIND_LOOK[account.kind].icon} />
          </span>
          {/* A phone at 200 %: the amount and its pencil under the name. */}
          <span className="flex min-w-0 flex-1 flex-col max-narrow:basis-[calc(100%-3.25rem)]">
            <span className="truncate text-body-large text-on-surface max-compact-small:whitespace-normal">
              {account.name}
            </span>
            {meta ? (
              <span className="text-body-medium text-on-surface-variant">
                {meta}
              </span>
            ) : null}
          </span>
          <MoneyText
            cents={account.balance}
            className="max-narrow:me-auto max-narrow:ms-13"
          />
        </button>
        <span className="max-narrow:absolute max-narrow:end-1 max-narrow:bottom-0">
          <IconButton
            icon="edit"
            label={`Modifier le solde de ${account.name}`}
            onClick={() => onEdit(account)}
          />
        </span>
      </li>
    );
  };
  return (
    <RowFades scope="accounts" rows="[data-row]" own>
      {own.length > 0 ? (
        <ul className="flex flex-col">{own.map(row)}</ul>
      ) : null}
      {loans.length > 0 ? (
        <section aria-labelledby={id} className="mt-4 flex flex-col">
          <h2 id={id} className="px-4 text-title-small text-on-surface">
            {ACCOUNTS_COPY.sections.loans}
          </h2>
          <ul className="flex flex-col">{loans.map(row)}</ul>
        </section>
      ) : null}
    </RowFades>
  );
}

/**
 * Step 2, _Comptes_: the accounts with today's balance, the default account,
 * the loans (with their bill line in _Prêts_). At least one account to go on.
 */
export function AccountsStep(props: StepData) {
  const { accounts, defaultAccountId } = props;
  const { busy, advance, errorBox } = useSetupNav("accounts");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const store = useStoreWriter();
  const removal = useRemoval();
  const addId = useId();
  const remove = (id: Id) => {
    setSheet(null);
    void removal(
      COMPTES_COPY.accountDeleted,
      () => removeAccount(store, id),
      addId,
    );
  };
  return (
    <>
      {errorBox}
      <AccountList
        accounts={accounts}
        defaultAccountId={defaultAccountId}
        onEdit={(account) => setSheet({ mode: "edit", account })}
      />

      {/* Assist chips, one per account type (setup.md § Step 2). */}
      <div className="mt-4 flex flex-wrap gap-2">
        {KIND_ORDER.map((kind, i) => (
          <Button
            key={kind}
            id={i === 0 ? addId : undefined}
            variant="tonal"
            icon="add"
            aria-haspopup="dialog"
            onClick={() => setSheet({ mode: "new", kind })}
          >
            {ACCOUNT_KIND_LOOK[kind].chip}
          </Button>
        ))}
      </div>

      <AccountSheet
        sheet={sheet}
        data={props}
        onClose={() => setSheet(null)}
        onRemove={remove}
      />

      <StepButtons
        step="accounts"
        busy={busy}
        missing={accounts.length === 0 ? "Ajouter un compte" : null}
        onContinue={() => void advance("continue")}
      />
    </>
  );
}

/** Setup's writer: a starting balance, edited before the first month. */
const saveSetupAccount: AccountWrite = async (store, save) => {
  if (save.balance === null) return;
  await saveAccount(store, { ...save, balance: save.balance });
};

/**
 * The chip's sheet, titled with its type (setup.md § Step 2): Comptes' own
 * account form (WS-02) with the type preset, the balance editable and
 * setup's writer.
 */
function AccountSheet({
  sheet,
  data,
  onClose,
  onRemove,
}: {
  sheet: Sheet | null;
  data: StepData;
  onClose: () => void;
  onRemove: (id: Id) => void;
}) {
  const title =
    sheet === null
      ? ""
      : sheet.mode === "edit"
        ? sheet.account.name
        : ACCOUNT_KIND_LOOK[sheet.kind].label;
  return (
    <Dialog open={sheet !== null} onClose={onClose} title={title} form>
      {sheet ? (
        <AccountForm
          key={sheet.mode === "edit" ? sheet.account.id : sheet.kind}
          sheet={
            sheet.mode === "edit"
              ? sheet
              : { mode: "new", loan: sheet.kind === "loan" }
          }
          preset={sheet.mode === "new" ? sheet.kind : undefined}
          editBalance
          monthStart={false}
          write={saveSetupAccount}
          data={data}
          onDone={onClose}
        >
          {sheet.mode === "edit" ? (
            <RemoveAccount id={sheet.account.id} onRemove={onRemove} />
          ) : null}
        </AccountForm>
      ) : null}
    </Dialog>
  );
}

/** _Supprimer_ (SY-32), or why it stays: a pot, a line or the default account. */
function RemoveAccount({
  id,
  onRemove,
}: {
  id: Id;
  onRemove: (id: Id) => void;
}) {
  const { state } = useStoreWriter();
  const [refused, setRefused] = useState<string | null>(null);
  return (
    <div className="flex flex-col">
      <RemoveButton
        onClick={() => {
          const blocked = setupAccountRemoval(state(), id)?.blocked ?? null;
          setRefused(blocked);
          if (blocked === null) onRemove(id);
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
