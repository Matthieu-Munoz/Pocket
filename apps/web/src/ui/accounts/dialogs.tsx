"use client";

import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountWithBalance,
  accountFormTitle,
  accountKindOptions,
  accountKindProblem,
  accountMonthSentence,
  accountStartChoice,
  accountStartDayOf,
  type Cents,
  COMPTES_COPY,
  type Id,
  type MonthKey,
  newId,
  type PotWithBalance,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, type RefObject, useId, useRef, useState } from "react";
import type { SetupStore } from "@/app/setup/setup-writes";
import { apiErrorMessage } from "@/lib/api";
import { IconPicker } from "@/ui/plan/icon-picker";
import {
  emptyLineForm,
  loanEndMonthOptions,
  targetMonthOptions,
  validateLineForm,
} from "@/ui/plan/line-form";
import { useRun, useStoreWriter } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { invalidFields } from "@/ui/system/form-errors";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import type { IconName } from "@/ui/system/icon-names";
import { MoneyField } from "@/ui/system/money-field";
import { Reveal } from "@/ui/system/reveal";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import {
  type AccountFormSave,
  saveAccountForm,
  savePotForm,
} from "./account-save";
import { type AccountsData, potColor } from "./accounts-view";
import { archivedList, restoreSteps } from "./archived";
import { accountActivity } from "./comptes-links";
import { useFormSaid, useRestored } from "./comptes-write";
import { AccountAvatar, PotAvatar } from "./parts";
import { saveOnce } from "./pending-write";

/** The buttons at the end of a web form dialog: _Annuler_, then the filled save. */
function FormButtons({
  label,
  saving,
  onCancel,
}: {
  label: string;
  saving: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap justify-end gap-2">
      <Button variant="text" onClick={onCancel}>
        Annuler
      </Button>
      <Button type="submit" loading={saving}>
        {label}
      </Button>
    </div>
  );
}

// Escape and Annuler share the same discard decision. A save in flight
// owns the form until it has either completed or shown its retry message.
function useFormClose(
  ref: RefObject<HTMLFormElement | null>,
  dirty: boolean,
  saving: boolean,
  onDismiss: () => void,
) {
  const [confirm, setConfirm] = useState(false);
  const close = () => {
    if (saving) return;
    if (dirty) setConfirm(true);
    else onDismiss();
  };
  useDialogGuard(ref, dirty || saving, close);
  // The browser's Back, and a link behind it.
  useLeaveGuard(dirty && !saving);
  return {
    close,
    discard: (
      <DiscardDialog
        open={confirm}
        onContinue={() => setConfirm(false)}
        onDiscard={onDismiss}
      />
    ),
  };
}

// ---- accounts and loans ----

const DAY_OPTIONS = [
  { value: "", label: "" },
  ...Array.from({ length: 31 }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  })),
];

const ACCOUNT_FIELDS = [
  "kind",
  "name",
  "balance",
  "monthly",
  "dueDay",
  "endMonth",
] as const;

/** MoneyField gives null for empty and malformed amounts alike, and for one
 * a refused paste holds back: only what was cleared is no amount asked. */
export function useOptionalAmount(initial: Cents | null) {
  const [value, setValue] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [empty, setEmpty] = useState(initial === null);
  const error = empty ? null : problem;
  return {
    dirty: value !== initial || error !== null,
    error,
    input: {
      value,
      onValueChange: (
        cents: Cents | null,
        message: string | null,
        field: { text: string; refused: boolean },
      ) => {
        setEmpty(!field.refused && field.text.trim() === "");
        setValue(cents);
        setProblem(message);
      },
    },
  };
}

export type AccountSheet =
  | { mode: "new"; loan: boolean }
  | { mode: "edit"; account: AccountWithBalance };

/**
 * New and edit dialogs for an account or a loan (accounts.md § Routes, web:
 * dialog), setup's step 2 sheet in Comptes: a new account with its type,
 * name, today's balance, _Début du mois_ with its live sentence and _Compte
 * par défaut_; a new loan with what is
 * left, the payment, its day and its end (its bill line goes in _Prêts_);
 * an edit changes the name, _Début du mois_ and the default (the balance is corrected, not
 * edited).
 */
export function AccountDialog({
  sheet,
  data,
  onClose,
}: {
  sheet: AccountSheet | null;
  data: AccountsData;
  onClose: () => void;
}) {
  const title =
    sheet === null
      ? ""
      : sheet.mode === "edit"
        ? accountFormTitle(sheet.account.kind, true)
        : sheet.loan
          ? accountFormTitle("loan", false)
          : // The type is picked in the form: the title can't name it yet.
            ACCOUNTS_COPY.addAccount;
  return (
    <Dialog open={sheet !== null} onClose={onClose} title={title} form>
      {sheet ? (
        <AccountForm
          key={sheet.mode === "edit" ? sheet.account.id : String(sheet.loan)}
          sheet={sheet}
          data={data}
          onDone={onClose}
          announces
        />
      ) : null}
    </Dialog>
  );
}

/** What the account and pot forms read: Comptes' bundle, or setup's step. */
export type FormData = Pick<
  AccountsData,
  "accounts" | "defaultAccountId" | "current" | "groups" | "today" | "rules"
> &
  Partial<Pick<AccountsData, "closed" | "pots" | "lines">>;

/** Stores the account form's save: Comptes' writer unless setup passes its own. */
export type AccountWrite = (
  store: SetupStore,
  save: AccountFormSave,
) => Promise<void>;

/**
 * Comptes' account form, also setup's step 2 sheet (WS-02): there the type
 * comes from the chip (`preset`, no _Type_), the balance is a starting one
 * and stays editable (`editBalance`), _Début du mois_ waits for Comptes
 * (`monthStart`) and setup's writer stores it (`write`).
 */
export function AccountForm({
  sheet,
  data,
  onDone,
  onSavingsSaved,
  preset,
  editBalance = false,
  balanceUnread = false,
  monthStart: withMonthStart = true,
  announces = false,
  write: writeAccount = saveAccountForm,
  children,
}: {
  sheet: AccountSheet;
  data: FormData;
  onDone: () => void;
  /** Only the first pot continues after a successful savings account save. */
  onSavingsSaved?: (id: Id) => void;
  /** A new account's type, chosen before the form opened: no _Type_. */
  preset?: AccountKind;
  /** The balance is shown and saved when editing too (setup). */
  editBalance?: boolean;
  /** What was typed for it elsewhere can't be read: asked again, never 0. */
  balanceUnread?: boolean;
  /** Shows _Début du mois_ (Comptes). */
  monthStart?: boolean;
  /** Says what it saved, with _Annuler_ (Comptes' own dialogs). */
  announces?: boolean;
  write?: AccountWrite;
  /** After the fields, before the buttons: setup's _Supprimer_. */
  children?: ReactNode;
}) {
  const store = useStoreWriter();
  const say = useFormSaid();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const account = sheet.mode === "edit" ? sheet.account : null;
  const initialKind =
    account?.kind ??
    preset ??
    (sheet.mode === "new" && sheet.loan
      ? "loan"
      : onSavingsSaved
        ? "savings"
        : "current");
  const [kind, setKind] = useState<AccountKind>(initialKind);
  const loan = kind === "loan";
  const kindProblem = account
    ? accountKindProblem(account, kind, data.pots ?? [])
    : null;
  // A loan made without its payment takes it later (AC-31).
  const asksPayment =
    loan &&
    (account === null ||
      (!editBalance &&
        account.balance > 0 &&
        !data.lines?.some(
          (l) => l.kind === "bill" && l.loanAccountId === account.id,
        )));
  const initialName = account?.name ?? ACCOUNT_KIND_LABELS[kind];
  const [name, setName] = useState(initialName);
  const [initialBalance] = useState<Cents | null>(
    account && !balanceUnread ? account.balance : null,
  );
  const [balance, setBalance] = useState(initialBalance);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const payment = useOptionalAmount(null);
  const monthly = payment.input.value;
  const [dueDay, setDueDay] = useState("");
  const [endMonth, setEndMonth] = useState<MonthKey | "">("");
  const wasDefault = account !== null && account.id === data.defaultAccountId;
  const [isDefault, setIsDefault] = useState(wasDefault);
  // _Début du mois_ once picked; until then, the account's own.
  const [picked, setPicked] = useState<string | null>(null);
  const monthStart = account?.monthStart ?? [];
  const storedStart = accountStartChoice(monthStart);
  const start = picked ?? storedStart;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submit] = useState(saveOnce);
  const withBalance = account === null || editBalance;
  const dirty =
    kind !== initialKind ||
    name !== initialName ||
    (withBalance && (balance !== initialBalance || balanceError !== null)) ||
    payment.dirty ||
    dueDay !== "" ||
    endMonth !== "" ||
    start !== storedStart ||
    isDefault !== wasDefault;
  const { close, discard } = useFormClose(formRef, dirty, saving, onDone);
  // Chosen once per dialog, so a retry after a failure creates nothing twice.
  const [ids] = useState(() => ({
    account: newId(),
    group: newId(),
    line: newId(),
  }));
  const typeLocked =
    saving ||
    Boolean(onSavingsSaved) ||
    data.accounts.some((a) => a.id === ids.account);
  const ends = loanEndMonthOptions(data.current);

  const loanLine = (groupId: string) =>
    validateLineForm({
      ...emptyLineForm({
        groupId,
        kind: "bill",
        // The month Pocket learns of the loan: its start is unknown there
        // (`loanProgress`), and no open month before it gets a
        // payment planned or logged.
        startMonth: data.current,
        defaultAccountId: data.defaultAccountId,
      }),
      name: name.trim(),
      amount: monthly,
      dueDay,
      endMonth: endMonth === "" ? null : endMonth,
      automatic: true,
    });

  const write = async () => {
    setFormError(null);
    const next: Record<string, string> = {};
    if (name.trim() === "") next.name = SCHEMA_MESSAGES.accountName;
    if (withBalance && balance === null)
      next.balance = balanceError ?? SCHEMA_MESSAGES.amountMissing;
    if (loan && payment.error) next.monthly = payment.error;
    if (loan && monthly !== null) {
      const check = loanLine(data.groups[0]?.id ?? "");
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors({ ...next });
    if (kindProblem) next.kind = kindProblem;
    if (Object.keys(next).length > 0) {
      invalid.report(
        invalidFields(ACCOUNT_FIELDS, next).map((f) => `${uid}-${f}`),
      );
      return;
    }
    setSaving(true);
    try {
      await writeAccount(store, {
        ids,
        account,
        name: name.trim(),
        kind,
        balance,
        today: data.today,
        isDefault,
        defaultAccountId: data.defaultAccountId,
        loanLine:
          loan && monthly !== null
            ? (groupId) => {
                const line = loanLine(groupId);
                return line.ok ? line.body : null;
              }
            : null,
        startDay: picked === null ? undefined : accountStartDayOf(picked),
      });
      if (announces && (dirty || !account))
        say(
          {
            kind: loan ? "loan" : "account",
            id: account?.id ?? ids.account,
            before: account && { name: account.name, kind: account.kind },
            previousDefault: data.defaultAccountId,
            ...(loan && monthly !== null && { made: ids }),
          },
          // _Début du mois_ keeps its history: no way back to offer (AC-75).
          account === null || start === storedStart,
        );
      if (onSavingsSaved) onSavingsSaved(ids.account);
      else onDone();
    } catch (problem) {
      // Part of it may be stored, and shows behind the dialog. Another press
      // reuses `ids`, so it finishes the job without a second copy.
      setFormError(apiErrorMessage(problem));
    } finally {
      setSaving(false);
    }
  };
  const save = () => submit("account", write);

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
      <FormError
        message={formError}
        onRetry={() => void save()}
        className="[--reveal-gap:--spacing(4)]"
      />
      {invalid.region}
      {!loan && preset === undefined && !(account && editBalance) ? (
        <Select
          id={`${uid}-kind`}
          label={COMPTES_COPY.kind}
          value={kind}
          readOnly={typeLocked}
          errorText={kindProblem}
          options={accountKindOptions}
          onChange={(event) => {
            if (typeLocked) return;
            const next = event.target.value as AccountKind;
            // The name follows the type until it is typed.
            if (!account && name === ACCOUNT_KIND_LABELS[kind])
              setName(ACCOUNT_KIND_LABELS[next]);
            setKind(next);
          }}
        />
      ) : null}
      <TextField
        id={`${uid}-name`}
        label="Nom"
        value={name}
        readOnly={saving}
        errorText={errors.name ?? null}
        onChange={(event) => setName(event.target.value)}
      />
      {withBalance ? (
        <MoneyField
          id={`${uid}-balance`}
          readOnly={saving}
          // A new account has its name already: the first empty field.
          data-autofocus={account === null || undefined}
          label={loan ? ACCOUNTS_COPY.remaining : "Solde aujourd’hui"}
          value={balance}
          allowZero
          allowNegative={!loan}
          errorText={errors.balance ?? null}
          onValueChange={(cents, problem) => {
            setBalance(cents);
            setBalanceError(problem);
          }}
        />
      ) : null}
      {asksPayment ? (
        <>
          <MoneyField
            id={`${uid}-monthly`}
            label="Mensualité"
            {...payment.input}
            readOnly={saving}
            errorText={errors.monthly ? (payment.error ?? "") : null}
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
      {!loan && withMonthStart ? (
        <Select
          label={ACCOUNT_MONTH_COPY.label}
          value={start}
          options={ACCOUNT_START_OPTIONS}
          readOnly={saving}
          supportingText={accountMonthSentence({
            monthStart,
            base: data.rules,
            closed: new Set(data.closed ?? []),
            today: data.today,
            startDay: accountStartDayOf(start),
          })}
          onChange={(event) => setPicked(event.target.value)}
        />
      ) : null}
      {!loan ? (
        <Switch
          label="Compte par défaut"
          // Why it can't be turned off here (AC-77).
          supportingText={
            wasDefault ? ACCOUNTS_COPY.defaultAccountReason : undefined
          }
          checked={isDefault}
          disabled={wasDefault || data.defaultAccountId === ids.account}
          onChange={(on) => {
            if (!saving) setIsDefault(on);
          }}
        />
      ) : null}
      {children}
      <FormButtons label="Enregistrer" saving={saving} onCancel={close} />
      {discard}
    </form>
  );
}

// ---- pots ----

/**
 * _Créer une poche_ and _Modifier la poche_ (setup's step 3 sheet in
 * Comptes): name, account, today's balance (new pots only: a pot's balance
 * then moves with its transfers), an optional target and month, the icon.
 */
export function PotDialog({
  sheet,
  data,
  onClose,
}: {
  sheet: { pot: PotWithBalance | null; accountId?: Id } | null;
  data: AccountsData;
  onClose: () => void;
}) {
  // Snapshot the initial destination once. A partially saved account or a
  // sync update must not replace the first step, its draft or its error.
  // Undefined is closed or editing, null means a savings account is needed.
  const [parent, setParent] = useState<Id | null>();
  if (sheet?.pot === null && parent === undefined) {
    const first = data.accounts.find(
      (a) => a.kind === "savings" && a.archivedAt === null,
    );
    // Keep an unavailable selection visible until the owner picks another.
    setParent(first ? (sheet.accountId ?? first.id) : null);
  } else if (sheet?.pot !== null && parent !== undefined) {
    setParent(undefined);
  }
  const accountId = sheet?.pot?.accountId ?? parent;
  const needsAccount = sheet?.pot === null && parent === null;
  return (
    <Dialog
      open={sheet !== null}
      onClose={onClose}
      title={
        sheet?.pot
          ? "Modifier la poche"
          : needsAccount
            ? ACCOUNTS_COPY.addAccount
            : ACCOUNTS_COPY.createPot
      }
      form
    >
      {needsAccount ? (
        <AccountForm
          sheet={{ mode: "new", loan: false }}
          data={data}
          onDone={onClose}
          onSavingsSaved={setParent}
        />
      ) : sheet && accountId ? (
        <PotForm
          key={sheet.pot?.id ?? "new"}
          pot={sheet.pot}
          accountId={accountId}
          data={data}
          onDone={onClose}
          announces
        />
      ) : null}
    </Dialog>
  );
}

/** Stores the pot form's save: Comptes' writer unless setup passes its own. */
export type PotWrite = (
  store: SetupStore,
  save: Parameters<typeof savePotForm>[1],
) => Promise<void>;

/**
 * Comptes' pot form, also setup's step 3 sheet (WS-02): there a pot's
 * balance is a starting one and stays editable (`editBalance`) and setup's
 * writer stores it (`write`).
 */
export function PotForm({
  pot,
  accountId: firstAccount,
  data,
  onDone,
  editBalance = false,
  announces = false,
  write: writePot = savePotForm,
  children,
}: {
  pot: PotWithBalance | null;
  accountId: Id;
  data: Pick<FormData, "accounts" | "current">;
  onDone: () => void;
  /** The balance is shown and saved when editing too (setup). */
  editBalance?: boolean;
  /** Says what it saved, with _Annuler_ (Comptes' own dialog). */
  announces?: boolean;
  write?: PotWrite;
  /** After the fields, before the buttons: setup's _Supprimer_. */
  children?: ReactNode;
}) {
  const store = useStoreWriter();
  const say = useFormSaid();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const savings = data.accounts.filter(
    (a) => a.kind === "savings" && a.archivedAt === null,
  );
  const [name, setName] = useState(pot?.name ?? "");
  const [accountId, setAccountId] = useState(firstAccount);
  const missingAccount = !savings.some((a) => a.id === accountId);
  const withBalance = pot === null || editBalance;
  const startBalance = pot && editBalance ? pot.balance : 0;
  const [balance, setBalance] = useState<Cents | null>(startBalance);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const goal = useOptionalAmount(pot?.targetAmount ?? null);
  const target = goal.input.value;
  const [targetMonth, setTargetMonth] = useState<MonthKey | "">(
    pot?.targetMonth ?? "",
  );
  const [icon, setIcon] = useState<IconName>(
    (pot?.icon as IconName | undefined) ?? "savings",
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submit] = useState(saveOnce);
  // A new pot's id, chosen once per dialog: a retry never makes a second pot.
  const [newPotId] = useState(newId);
  const months = targetMonthOptions(data.current, pot?.targetMonth ?? null);

  const dirty =
    name !== (pot?.name ?? "") ||
    accountId !== firstAccount ||
    (withBalance && balance !== startBalance) ||
    goal.dirty ||
    targetMonth !== (pot?.targetMonth ?? "") ||
    icon !== ((pot?.icon as IconName | undefined) ?? "savings");
  const { close, discard } = useFormClose(formRef, dirty, saving, onDone);

  const errors = {
    name: submitted && name.trim() === "" ? SCHEMA_MESSAGES.potName : null,
    balance:
      submitted && withBalance && balance === null
        ? (balanceError ?? SCHEMA_MESSAGES.amountMissing)
        : null,
  };

  const write = async () => {
    setSubmitted(true);
    setFormError(null);
    const wrong = invalidFields(["name", "balance", "target"] as const, {
      name: name.trim() === "" ? "x" : null,
      balance: withBalance && balance === null ? "x" : null,
      target: goal.error,
    });
    if (wrong.length > 0) {
      invalid.report(wrong.map((f) => `${uid}-${f}`));
      return;
    }
    setSaving(true);
    const fields = {
      name: name.trim(),
      icon,
      targetAmount: target,
      targetMonth: target === null || targetMonth === "" ? null : targetMonth,
    };
    try {
      await writePot(store, {
        id: pot?.id ?? newPotId,
        accountId,
        startingBalance: withBalance ? balance : null,
        fields,
      });
      if (announces && (dirty || !pot))
        say({
          kind: "pot",
          id: pot?.id ?? newPotId,
          before: pot && {
            name: pot.name,
            icon: pot.icon,
            targetAmount: pot.targetAmount,
            targetMonth: pot.targetMonth,
          },
          previousDefault: null,
        });
      onDone();
    } catch (problem) {
      setFormError(apiErrorMessage(problem));
    } finally {
      setSaving(false);
    }
  };
  const save = () => submit("pot", write);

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
      <FormError
        message={formError}
        onRetry={() => void save()}
        className="[--reveal-gap:--spacing(4)]"
      />
      {invalid.region}
      <TextField
        id={`${uid}-name`}
        label="Nom"
        value={name}
        readOnly={saving}
        data-autofocus={pot === null || undefined}
        errorText={errors.name}
        onChange={(event) => setName(event.target.value)}
      />
      {pot === null && (savings.length > 1 || missingAccount) ? (
        <Select
          label="Dans le compte"
          value={accountId}
          readOnly={saving}
          options={[
            ...(missingAccount
              ? [
                  {
                    value: accountId,
                    label: COMPTES_COPY.goneAccount,
                    disabled: true,
                  },
                ]
              : []),
            ...savings.map((a) => ({ value: a.id, label: a.name })),
          ]}
          onChange={(event) => {
            if (!saving) setAccountId(event.target.value as Id);
          }}
        />
      ) : null}
      {withBalance ? (
        <MoneyField
          id={`${uid}-balance`}
          label="Solde aujourd’hui"
          value={balance}
          allowZero
          readOnly={saving}
          errorText={errors.balance}
          onValueChange={(cents, problem) => {
            setBalance(cents);
            setBalanceError(problem);
          }}
        />
      ) : null}
      <MoneyField
        id={`${uid}-target`}
        label="Objectif (facultatif)"
        {...goal.input}
        readOnly={saving}
        errorText={submitted ? (goal.error ?? "") : null}
      />
      <Reveal show={target !== null} className="[--reveal-gap:--spacing(4)]">
        <Select
          label="Mois"
          value={targetMonth}
          options={[{ value: "", label: "" }, ...months]}
          onChange={(event) => {
            if (!saving) setTargetMonth(event.target.value as MonthKey | "");
          }}
        />
      </Reveal>
      <IconPicker
        legend="Icône"
        value={icon}
        onChange={setIcon}
        disabled={saving}
      />
      {children}
      <FormButtons label="Enregistrer" saving={saving} onCancel={close} />
      {discard}
    </form>
  );
}

// ---- archived accounts and pots ----

/** A pot's meta in _Comptes archivés_ (09-content § Terms: _Archivée_, a pot is feminine). */
const POT_ARCHIVED = "Archivée";

/**
 * An archived row: on a phone its balance and _Désarchiver_ go under the
 * name, which keeps the width and wraps (system-components § Dialogs).
 */
const ARCHIVED_ROW =
  "flex min-h-list-two-line flex-wrap items-center gap-x-3 px-2 py-2";
const ARCHIVED_NAME = "flex min-w-0 flex-[1_1_9rem] flex-col";
const ARCHIVED_END = "ms-auto flex flex-wrap items-center justify-end gap-x-3";

/**
 * _Comptes archivés_ (pocket-components § Account row, archived): read-only
 * rows, name and balance in `onSurfaceVariant`, meta _Archivé_, and
 * _Désarchiver_ with _Annuler_. A row opens its operations (its page is
 * read only). Archived pots sit under their account (phase 6, open question
 * 1; the audit's A1), meta _Archivée_; one of an archived account brings the
 * account back with it. An active account only heads its pots.
 */
export function ArchivedDialog({
  open,
  data,
  onClose,
}: {
  open: boolean;
  data: AccountsData;
  /** `leaving`: a row was pressed, its operations open. */
  onClose: (leaving?: boolean) => void;
}) {
  const run = useRun();
  const snackbar = useSnackbar();
  const restored = useRestored();
  const [busy, setBusy] = useState<Id | null>(null);
  const [once] = useState(saveOnce);
  const unarchive = async (id: Id, steps: ReturnType<typeof restoreSteps>) => {
    setBusy(id);
    try {
      for (const step of steps)
        await run({ type: `${step.kind}.unarchive`, id: step.id });
      restored(steps);
      // Its _Annuler_ is behind the list: gone, it can be pressed.
      onClose();
    } catch (problem) {
      snackbar.show(apiErrorMessage(problem));
    } finally {
      setBusy(null);
    }
  };
  function archivedDetails(
    kind: "account" | "pot",
    { id, name, balance }: Pick<AccountWithBalance, "id" | "name" | "balance">,
    account: AccountWithBalance,
  ) {
    return (
      <>
        <Link
          href={accountActivity({ kind, id })}
          className={cx(ARCHIVED_NAME, "state-layer rounded-small")}
          onClick={(event) => {
            // A new tab leaves the list as it is.
            if (!event.metaKey && !event.ctrlKey && !event.shiftKey)
              onClose(true);
          }}
        >
          <span className="text-body-large">{name}</span>
          <span className="text-body-medium">
            {kind === "pot" ? POT_ARCHIVED : ACCOUNTS_COPY.archived}
          </span>
          <span className="sr-only">{COMPTES_COPY.operations}</span>
        </Link>
        <span className={ARCHIVED_END}>
          <MoneyText cents={balance} className="text-on-surface-variant!" />
          <Button
            variant="text"
            loading={busy === id}
            disabled={busy !== null && busy !== id}
            aria-label={`${ACCOUNTS_COPY.unarchive} ${name}`}
            onClick={() =>
              void once("restore", () =>
                unarchive(id, restoreSteps(kind, id, account)),
              )
            }
          >
            {ACCOUNTS_COPY.unarchive}
          </Button>
        </span>
      </>
    );
  }
  return (
    <Dialog
      open={open}
      onClose={() => onClose()}
      title={ACCOUNTS_COPY.sections.archived}
      actions={
        <Button variant="text" onClick={() => onClose()}>
          Fermer
        </Button>
      }
    >
      <ul className="-mx-2 flex flex-col">
        {archivedList(data).map(({ account, archived, pots }) => (
          <li key={account.id} className="flex flex-col">
            {archived ? (
              <div className={ARCHIVED_ROW}>
                <AccountAvatar kind={account.kind} />
                {archivedDetails("account", account, account)}
              </div>
            ) : (
              <p className="px-2 pt-3 pb-1 text-title-small text-on-surface-variant">
                {account.name}
              </p>
            )}
            {pots.length > 0 ? (
              <ul className="flex flex-col ps-6">
                {pots.map((pot) => (
                  <li key={pot.id} className={ARCHIVED_ROW}>
                    <PotAvatar
                      icon={pot.icon}
                      color={potColor(pot, data)}
                      size="dense"
                    />
                    {archivedDetails("pot", pot, account)}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
