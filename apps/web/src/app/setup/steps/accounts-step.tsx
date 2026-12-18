"use client";

import {
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountWithBalance,
  accountRowView,
  type Cents,
  type Id,
  type MonthKey,
  newId,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import {
  emptyLineForm,
  loanEndMonthOptions,
  validateLineForm,
} from "@/ui/plan/line-form";
import { useStoreWriter } from "@/ui/plan/local-data";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Chip } from "@/ui/system/chip";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { invalidFields } from "@/ui/system/form-errors";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import type { IconName } from "@/ui/system/icon-names";
import { MoneyField } from "@/ui/system/money-field";
import { Select } from "@/ui/system/select";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import { saveAccount } from "../setup-writes";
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
  loan: { label: "Prêt", chip: "Prêt", icon: "request_quote" },
};

const KIND_ORDER: readonly AccountKind[] = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
  "loan",
];

const DAY_OPTIONS = [
  { value: "", label: "" },
  ...Array.from({ length: 31 }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  })),
];

/** The sheet's fields in order, for focus on an invalid submit. */
const FIELD_ORDER = ["name", "balance", "dueDay", "endMonth"] as const;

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
        className="flex min-h-list-two-line items-center gap-3 ps-4 pe-1 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0 max-[18.75rem]:ps-0"
      >
        {/* The Account avatar (pocket-components § Avatars). */}
        <span className="grid size-avatar shrink-0 place-items-center rounded-full bg-secondary-container text-on-secondary-container">
          <Icon name={ACCOUNT_KIND_LOOK[account.kind].icon} />
        </span>
        {/* A phone at 200 %: the amount and its pencil under the name. */}
        <span className="flex min-w-0 flex-1 flex-col max-[18.75rem]:basis-[calc(100%-3.25rem)]">
          <span className="truncate text-body-large text-on-surface max-[24.375rem]:whitespace-normal">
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
          className="max-[18.75rem]:me-auto max-[18.75rem]:ms-13"
        />
        <IconButton
          icon="edit"
          label={`Modifier le solde de ${account.name}`}
          onClick={() => onEdit(account)}
        />
      </li>
    );
  };
  return (
    <>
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
    </>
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
        {KIND_ORDER.map((kind) => (
          <Chip
            key={kind}
            aria-haspopup="dialog"
            leading={<Icon name="add" size={18} />}
            onClick={() => setSheet({ mode: "new", kind })}
          >
            {ACCOUNT_KIND_LOOK[kind].chip}
          </Chip>
        ))}
      </div>

      <AccountSheet sheet={sheet} data={props} onClose={() => setSheet(null)} />

      <StepButtons
        step="accounts"
        busy={busy}
        continueDisabled={accounts.length === 0}
        onContinue={() => void advance("continue")}
      />
    </>
  );
}

function AccountSheet({
  sheet,
  data,
  onClose,
}: {
  sheet: Sheet | null;
  data: StepData;
  onClose: () => void;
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
          sheet={sheet}
          data={data}
          onDone={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function AccountForm({
  sheet,
  data,
  onDone,
}: {
  sheet: Sheet;
  data: StepData;
  onDone: () => void;
}) {
  const store = useStoreWriter();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const account = sheet.mode === "edit" ? sheet.account : null;
  const kind = account?.kind ?? (sheet.mode === "new" ? sheet.kind : "current");
  const loan = kind === "loan";
  const [name, setName] = useState(
    account?.name ?? ACCOUNT_KIND_LOOK[kind].label,
  );
  const [balance, setBalance] = useState<Cents | null>(
    account?.balance ?? null,
  );
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [monthly, setMonthly] = useState<Cents | null>(null);
  const [dueDay, setDueDay] = useState("");
  const [endMonth, setEndMonth] = useState<MonthKey | "">("");
  const [isDefault, setIsDefault] = useState(
    account !== null && account.id === data.defaultAccountId,
  );
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const dirty =
    name !== (account?.name ?? ACCOUNT_KIND_LOOK[kind].label) ||
    balance !== (account?.balance ?? null) ||
    monthly !== null ||
    dueDay !== "" ||
    endMonth !== "" ||
    isDefault !== (account !== null && account.id === data.defaultAccountId);
  const close = () => (dirty ? setConfirmLeave(true) : onDone());
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave(true));
  // Chosen once per sheet, so a retry after a failure creates nothing twice.
  const [ids] = useState(() => ({
    account: newId(),
    group: newId(),
    line: newId(),
  }));
  const ends = loanEndMonthOptions(data.current);

  const loanLine = (groupId: string) => {
    const form = {
      ...emptyLineForm({
        groupId,
        kind: "bill",
        startMonth: data.current,
        defaultAccountId: data.defaultAccountId,
      }),
      name: name.trim(),
      amount: monthly,
      dueDay,
      endMonth: endMonth === "" ? null : endMonth,
      automatic: true,
    };
    return validateLineForm(form);
  };

  const save = async () => {
    if (saving) return;
    setSubmitted(true);
    setFormError(null);
    const next: Record<string, string> = {};
    if (name.trim() === "") next.name = SCHEMA_MESSAGES.accountName;
    if (balance === null)
      next.balance = balanceError ?? SCHEMA_MESSAGES.amountMissing;
    if (loan && monthly !== null) {
      const check = loanLine(data.groups[0]?.id ?? "");
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || balance === null) {
      invalid.report(
        invalidFields(FIELD_ORDER, next).map((f) => `${uid}-${f}`),
      );
      return;
    }
    setSaving(true);
    try {
      await saveAccount(store, {
        ids,
        account,
        name: name.trim(),
        kind,
        balance,
        today: data.today,
        isDefault,
        defaultAccountId: data.defaultAccountId,
        loanLine:
          loan && !account && monthly !== null
            ? (groupId) => {
                const line = loanLine(groupId);
                return line.ok ? line.body : null;
              }
            : null,
      });
      onDone();
    } catch (error) {
      // Part of it may be stored, and shows behind the sheet. Another press
      // reuses `ids`, so it finishes the job without a second copy.
      setFormError(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      <TextField
        id={`${uid}-name`}
        label="Nom"
        value={name}
        readOnly={saving}
        errorText={errors.name ?? null}
        onChange={(event) => {
          setName(event.target.value);
          if (submitted && errors.name && event.target.value.trim() !== "") {
            setErrors(({ name: _, ...rest }) => rest);
          }
        }}
      />
      <MoneyField
        id={`${uid}-balance`}
        readOnly={saving}
        label={loan ? "Reste à payer" : "Solde aujourd’hui"}
        value={balance}
        allowZero
        allowNegative={!loan}
        errorText={errors.balance ?? null}
        onValueChange={(cents, error) => {
          setBalance(cents);
          setBalanceError(error);
          if (submitted) {
            setErrors((e) => {
              const { balance: _, ...rest } = e;
              return cents === null
                ? { ...rest, balance: error ?? SCHEMA_MESSAGES.amountMissing }
                : rest;
            });
          }
        }}
      />
      {loan && !account ? (
        <>
          <MoneyField
            label="Mensualité"
            value={monthly}
            readOnly={saving}
            onValueChange={(cents) => setMonthly(cents)}
          />
          <Select
            id={`${uid}-dueDay`}
            label="Prélevé le"
            className="max-w-60"
            value={dueDay}
            options={DAY_OPTIONS}
            errorText={errors.dueDay ?? null}
            onChange={(event) => {
              if (!saving) setDueDay(event.target.value);
            }}
          />
          <Select
            id={`${uid}-endMonth`}
            label="Jusqu’à"
            value={endMonth}
            options={[{ value: "", label: "Sans fin" }, ...ends]}
            errorText={errors.endMonth ?? null}
            onChange={(event) => {
              if (!saving) setEndMonth(event.target.value as MonthKey | "");
            }}
          />
        </>
      ) : null}
      {!loan ? (
        <Switch
          label="Compte par défaut"
          checked={isDefault}
          disabled={account !== null && account.id === data.defaultAccountId}
          onChange={(on) => {
            if (!saving) setIsDefault(on);
          }}
        />
      ) : null}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={close}>
          Annuler
        </Button>
        <Button type="submit" loading={saving}>
          Enregistrer
        </Button>
      </div>
      <DiscardDialog
        open={confirmLeave}
        onContinue={() => setConfirmLeave(false)}
        onDiscard={() => {
          setConfirmLeave(false);
          onDone();
        }}
      />
    </form>
  );
}
