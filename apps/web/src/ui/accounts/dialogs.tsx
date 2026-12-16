"use client";

import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountWithBalance,
  accountMonthSentence,
  accountStartChoice,
  accountStartDayOf,
  type Cents,
  COMPTES_COPY,
  correctedMessage,
  correctPreview,
  type Id,
  type MonthKey,
  newId,
  type PotWithBalance,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { type RefObject, useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { DiscardDialog } from "@/ui/plan/discard-dialog";
import { invalidFields } from "@/ui/plan/form-errors";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/plan/form-feedback";
import { IconPicker } from "@/ui/plan/icon-picker";
import {
  emptyLineForm,
  loanEndMonthOptions,
  targetMonthOptions,
  validateLineForm,
} from "@/ui/plan/line-form";
import { useRun, useStoreWriter } from "@/ui/plan/local-data";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import type { IconName } from "@/ui/system/icon-names";
import { MoneyField } from "@/ui/system/money-field";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import { saveAccountForm, savePotForm } from "./account-save";
import { saveOnce } from "./account-sheet-model";
import { type AccountsData, potColor } from "./accounts-view";
import { archivedList } from "./archived";
import { AccountAvatar, PotAvatar } from "./parts";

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

// ---- correct balance ----

/**
 * Correct balance (accounts.md § Correct balance), web: the form in a dialog
 * with _Annuler_ and the filled _Corriger le solde_, which reads _C’est le
 * même solde_ while the bank's figure equals Pocket's. Saving writes an
 * adjustment dated today (snackbar _Solde corrigé : ajustement de −12,40 €_
 * with _Annuler_), or only _Vérifié le_.
 */
export function CorrectDialog({
  account,
  onClose,
}: {
  account: AccountWithBalance | null;
  onClose: () => void;
}) {
  const loan = account?.kind === "loan";
  return (
    <Dialog
      open={account !== null}
      onClose={onClose}
      title={
        loan ? ACCOUNTS_COPY.correct.loanTitle : ACCOUNTS_COPY.correct.title
      }
      form
    >
      {account ? (
        <CorrectForm key={account.id} account={account} onClose={onClose} />
      ) : null}
    </Dialog>
  );
}

function CorrectForm({
  account,
  onClose,
}: {
  account: AccountWithBalance;
  onClose: () => void;
}) {
  const uid = useId();
  const run = useRun();
  const snackbar = useSnackbar();
  const loan = account.kind === "loan";
  const [typed, setTyped] = useState<Cents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const preview = correctPreview(account.balance, typed ?? account.balance);
  const button =
    preview.gap !== 0 && loan
      ? ACCOUNTS_COPY.correct.loanTitle
      : preview.button;

  const save = async () => {
    if (saving) return;
    // An unreadable figure stays an error; an empty field is the button's
    // _C’est le même solde_ (the preview compares Pocket's to itself).
    if (error) return;
    setSaving(true);
    setFormError(null);
    try {
      const { transaction } = await run({
        type: "account.correct",
        id: account.id,
        body: { balance: typed ?? account.balance },
      });
      onClose();
      if (transaction) {
        snackbar.show(correctedMessage(preview.gap), {
          label: "Annuler",
          onAction: async () => {
            try {
              await run({ type: "transaction.delete", id: transaction.id });
            } catch (problem) {
              snackbar.show(apiErrorMessage(problem));
            }
          },
        });
      }
    } catch (problem) {
      setFormError(apiErrorMessage(problem));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={formError} onRetry={() => void save()} />
      <p className="-mt-2 text-body-large text-on-surface">{account.name}</p>
      <p className="flex items-baseline justify-between gap-4 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0 text-body-large text-on-surface">
        {ACCOUNTS_COPY.correct.pocketBalance}
        <MoneyText cents={account.balance} sign="none" />
      </p>
      <MoneyField
        id={`${uid}-balance`}
        // The dialog opens on the field (accounts.md § Correct balance).
        autoFocus
        label={
          loan
            ? ACCOUNTS_COPY.correct.loanBankBalance
            : ACCOUNTS_COPY.correct.bankBalance
        }
        value={typed}
        allowZero
        allowNegative={!loan}
        readOnly={saving}
        errorText={error}
        onValueChange={(cents, problem) => {
          setTyped(cents);
          setError(cents === null && problem ? problem : null);
        }}
      />
      <div className="flex flex-col gap-1">
        <p
          aria-live="polite"
          className="min-h-5 text-body-medium text-on-surface"
        >
          {typed === null ? null : preview.adjustment}
        </p>
        <p className="text-body-medium text-pencil">{preview.helper}</p>
      </div>
      <FormButtons label={button} saving={saving} onCancel={onClose} />
    </form>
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

const KINDS: readonly AccountKind[] = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
];

const DAY_OPTIONS = [
  { value: "", label: "" },
  ...Array.from({ length: 31 }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  })),
];

const ACCOUNT_FIELDS = [
  "name",
  "balance",
  "monthly",
  "dueDay",
  "endMonth",
] as const;

/** MoneyField returns null for empty and malformed amounts alike. Capture
 * whether the input was cleared before it reports its parsed value. */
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
      onChangeCapture: (event: { currentTarget: { value: string } }) => {
        setEmpty(event.currentTarget.value.trim() === "");
      },
      onValueChange: (cents: Cents | null, message: string | null) => {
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
        ? ACCOUNTS_COPY.edit
        : sheet.loan
          ? ACCOUNTS_COPY.addLoan
          : ACCOUNTS_COPY.addAccount;
  return (
    <Dialog open={sheet !== null} onClose={onClose} title={title} form>
      {sheet ? (
        <AccountForm
          key={sheet.mode === "edit" ? sheet.account.id : String(sheet.loan)}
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
  onSavingsSaved,
}: {
  sheet: AccountSheet;
  data: AccountsData;
  onDone: () => void;
  /** Only the first pot continues after a successful savings account save. */
  onSavingsSaved?: (id: Id) => void;
}) {
  const store = useStoreWriter();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const account = sheet.mode === "edit" ? sheet.account : null;
  const initialKind =
    account?.kind ??
    (sheet.mode === "new" && sheet.loan
      ? "loan"
      : onSavingsSaved
        ? "savings"
        : "current");
  const [kind, setKind] = useState<AccountKind>(initialKind);
  const loan = kind === "loan";
  const initialName = account?.name ?? ACCOUNT_KIND_LABELS[kind];
  const [name, setName] = useState(initialName);
  const [balance, setBalance] = useState<Cents | null>(
    account ? account.balance : null,
  );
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
  const dirty =
    kind !== initialKind ||
    name !== initialName ||
    (account === null && (balance !== null || balanceError !== null)) ||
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
    if (account === null && balance === null)
      next.balance = balanceError ?? SCHEMA_MESSAGES.amountMissing;
    if (loan && payment.error) next.monthly = payment.error;
    if (loan && monthly !== null) {
      const check = loanLine(data.groups[0]?.id ?? "");
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      invalid.report(
        invalidFields(ACCOUNT_FIELDS, next).map((f) => `${uid}-${f}`),
      );
      return;
    }
    setSaving(true);
    try {
      await saveAccountForm(store, {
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
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      {account === null && !loan ? (
        <Select
          label="Type"
          value={kind}
          readOnly={typeLocked}
          options={KINDS.map((k) => ({
            value: k,
            label: ACCOUNT_KIND_LABELS[k],
          }))}
          onChange={(event) => {
            if (typeLocked) return;
            const next = event.target.value as AccountKind;
            // The name follows the type until it is typed.
            if (name === ACCOUNT_KIND_LABELS[kind])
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
      {account === null ? (
        <MoneyField
          id={`${uid}-balance`}
          readOnly={saving}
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
      {loan && account === null ? (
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
      {!loan ? (
        <Select
          label={ACCOUNT_MONTH_COPY.label}
          value={start}
          options={ACCOUNT_START_OPTIONS}
          readOnly={saving}
          supportingText={accountMonthSentence({
            monthStart,
            base: data.rules,
            closed: new Set(data.closed),
            today: data.today,
            startDay: accountStartDayOf(start),
          })}
          onChange={(event) => setPicked(event.target.value)}
        />
      ) : null}
      {!loan ? (
        <Switch
          label="Compte par défaut"
          checked={isDefault}
          disabled={wasDefault || data.defaultAccountId === ids.account}
          onChange={(on) => {
            if (!saving) setIsDefault(on);
          }}
        />
      ) : null}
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
        />
      ) : null}
    </Dialog>
  );
}

function PotForm({
  pot,
  accountId: firstAccount,
  data,
  onDone,
}: {
  pot: PotWithBalance | null;
  accountId: Id;
  data: AccountsData;
  onDone: () => void;
}) {
  const store = useStoreWriter();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const savings = data.accounts.filter(
    (a) => a.kind === "savings" && a.archivedAt === null,
  );
  const [name, setName] = useState(pot?.name ?? "");
  const [accountId, setAccountId] = useState(firstAccount);
  const missingAccount = !savings.some((a) => a.id === accountId);
  const [balance, setBalance] = useState<Cents | null>(0);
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
    (pot === null && balance !== 0) ||
    goal.dirty ||
    targetMonth !== (pot?.targetMonth ?? "") ||
    icon !== ((pot?.icon as IconName | undefined) ?? "savings");
  const { close, discard } = useFormClose(formRef, dirty, saving, onDone);

  const errors = {
    name: submitted && name.trim() === "" ? SCHEMA_MESSAGES.potName : null,
    balance:
      submitted && pot === null && balance === null
        ? (balanceError ?? SCHEMA_MESSAGES.amountMissing)
        : null,
  };

  const write = async () => {
    setSubmitted(true);
    setFormError(null);
    const wrong = invalidFields(["name", "balance", "target"] as const, {
      name: name.trim() === "" ? "x" : null,
      balance: pot === null && balance === null ? "x" : null,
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
      await savePotForm(store, {
        id: pot?.id ?? newPotId,
        accountId,
        startingBalance: pot ? null : balance,
        fields,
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
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      <TextField
        id={`${uid}-name`}
        label="Nom"
        value={name}
        readOnly={saving}
        autoFocus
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
      {pot === null ? (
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
      {target !== null ? (
        <Select
          label="Mois"
          value={targetMonth}
          options={[{ value: "", label: "" }, ...months]}
          onChange={(event) => {
            if (!saving) setTargetMonth(event.target.value as MonthKey | "");
          }}
        />
      ) : null}
      <IconPicker
        legend="Icône"
        value={icon}
        onChange={setIcon}
        disabled={saving}
      />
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
 * _Désarchiver_. Archived pots sit under their account (phase 6, open
 * question 1; the audit's A1), meta _Archivée_, each with _Désarchiver_
 * while its account is active; an active account only heads its pots.
 */
export function ArchivedDialog({
  open,
  data,
  onClose,
}: {
  open: boolean;
  data: AccountsData;
  onClose: () => void;
}) {
  const run = useRun();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState<Id | null>(null);
  const [restore] = useState(saveOnce);
  const unarchive = async (kind: "account" | "pot", id: Id) => {
    setBusy(id);
    try {
      if (kind === "account") {
        await run({ type: "account.unarchive", id });
      } else {
        await run({ type: "pot.unarchive", id });
      }
    } catch (problem) {
      snackbar.show(apiErrorMessage(problem));
    } finally {
      setBusy(null);
    }
  };
  const unarchiveButton = (kind: "account" | "pot", id: Id, name: string) => (
    <Button
      variant="text"
      loading={busy === id}
      disabled={busy !== null && busy !== id}
      aria-label={`${ACCOUNTS_COPY.unarchive} ${name}`}
      onClick={() => void restore("restore", () => unarchive(kind, id))}
    >
      {ACCOUNTS_COPY.unarchive}
    </Button>
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={ACCOUNTS_COPY.sections.archived}
      actions={
        <Button variant="text" onClick={onClose}>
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
                <span className={ARCHIVED_NAME}>
                  <span className="text-body-large">{account.name}</span>
                  <span className="text-body-medium">
                    {ACCOUNTS_COPY.archived}
                  </span>
                </span>
                <span className={ARCHIVED_END}>
                  <MoneyText
                    cents={account.balance}
                    className="text-on-surface-variant!"
                  />
                  {unarchiveButton("account", account.id as Id, account.name)}
                </span>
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
                    <span className={ARCHIVED_NAME}>
                      <span className="text-body-large">{pot.name}</span>
                      <span className="text-body-medium">{POT_ARCHIVED}</span>
                    </span>
                    <span className={ARCHIVED_END}>
                      <MoneyText
                        cents={pot.balance}
                        className="text-on-surface-variant!"
                      />
                      {archived
                        ? null
                        : unarchiveButton("pot", pot.id as Id, pot.name)}
                    </span>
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
