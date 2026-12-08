"use client";

import type {
  AccountKind,
  AccountWithBalance,
  Cents,
  Id,
  MonthKey,
} from "@pocket/shared";
import { useState } from "react";
import { api } from "@/lib/api";
import { LOANS_GROUP } from "@/ui/plan/group-style";
import {
  emptyLineForm,
  monthOptions,
  validateLineForm,
} from "@/ui/plan/line-form";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import type { IconName } from "@/ui/system/icon-names";
import { MoneyField } from "@/ui/system/money-field";
import { Select } from "@/ui/system/select";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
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

type Sheet =
  | { mode: "new"; kind: AccountKind }
  | { mode: "edit"; account: AccountWithBalance };

/**
 * Step 2, _Comptes_: the accounts with today's balance, the default account,
 * the loans (with their bill line in _Prêts_). At least one account to go on.
 */
export function AccountsStep(props: StepData) {
  const { accounts, defaultAccountId } = props;
  const { busy, advance } = useSetupNav("accounts");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const ordered = [...accounts].sort(
    (a, b) =>
      Number(a.kind === "loan") - Number(b.kind === "loan") ||
      a.sortOrder - b.sortOrder,
  );

  return (
    <>
      {ordered.length > 0 ? (
        <ul className="flex flex-col">
          {ordered.map((account) => {
            const look = ACCOUNT_KIND_LOOK[account.kind];
            const meta =
              account.kind === "loan"
                ? "Reste à payer"
                : account.id === defaultAccountId
                  ? `${look.label}, par défaut`
                  : look.label;
            return (
              <li
                key={account.id}
                className="flex min-h-list-two-line items-center gap-3 ps-4 pe-1"
              >
                <span className="grid size-avatar shrink-0 place-items-center rounded-full bg-surface-container-high text-on-surface-variant">
                  <Icon name={look.icon} size={20} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-large text-on-surface">
                    {account.name}
                  </span>
                  <span className="text-body-medium text-on-surface-variant">
                    {meta}
                  </span>
                </span>
                <MoneyText cents={account.balance} inRow />
                <IconButton
                  icon="edit"
                  label={`Modifier le solde de ${account.name}`}
                  onClick={() => setSheet({ mode: "edit", account })}
                />
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {KIND_ORDER.map((kind) => (
          <Button
            key={kind}
            variant="outlined"
            icon="add"
            onClick={() => setSheet({ mode: "new", kind })}
          >
            {ACCOUNT_KIND_LOOK[kind].chip}
          </Button>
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
  const { fail, router } = useSetupNav("accounts");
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
  const ends = monthOptions(data.current, 0, 120);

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
    setSubmitted(true);
    const next: Record<string, string> = {};
    if (name.trim() === "") next.name = "";
    if (balance === null) next.balance = balanceError ?? "Indique un montant";
    if (loan && monthly !== null) {
      const check = loanLine(data.groups[0]?.id ?? "");
      if (!check.ok) {
        if (check.errors.dueDay) next.dueDay = check.errors.dueDay;
        if (check.errors.endMonth) next.endMonth = check.errors.endMonth;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || balance === null) return;
    setSaving(true);
    try {
      let saved: { id: Id } | null = account;
      if (account) {
        saved = await api.accountsPatch({
          params: { id: account.id },
          body: { name: name.trim(), startingBalance: balance },
        });
      } else {
        saved = await api.accountsCreate({
          body: {
            name: name.trim(),
            kind,
            startingBalance: balance,
            startingDate: data.today,
          },
        });
      }
      if (saved && !loan && isDefault && saved.id !== data.defaultAccountId) {
        await api.settingsPatch({ body: { defaultAccountId: saved.id } });
      }
      if (saved && loan && !account && monthly !== null) {
        const group =
          data.groups.find((g) => g.name === LOANS_GROUP.name) ??
          (await api.groupsCreate({ body: LOANS_GROUP }));
        const line = loanLine(group.id);
        if (line.ok) {
          await api.linesCreate({
            body: { ...line.body, loanAccountId: saved.id },
          });
        }
      }
      onDone();
      router.refresh();
    } catch (error) {
      fail(error);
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
      <TextField
        label="Nom"
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-invalid={submitted && name.trim() === "" ? true : undefined}
      />
      <MoneyField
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
                ? { ...rest, balance: error ?? "Indique un montant" }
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
            onValueChange={(cents) => setMonthly(cents)}
          />
          <Select
            label="Prélevé le"
            className="max-w-60"
            value={dueDay}
            options={DAY_OPTIONS}
            errorText={errors.dueDay ?? null}
            onChange={(event) => setDueDay(event.target.value)}
          />
          <Select
            label="Jusqu’à"
            value={endMonth}
            options={[{ value: "", label: "Sans fin" }, ...ends]}
            errorText={errors.endMonth ?? null}
            onChange={(event) =>
              setEndMonth(event.target.value as MonthKey | "")
            }
          />
        </>
      ) : null}
      {!loan ? (
        <Switch
          label="Compte par défaut"
          checked={isDefault}
          disabled={account !== null && account.id === data.defaultAccountId}
          onChange={setIsDefault}
        />
      ) : null}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={onDone}>
          Annuler
        </Button>
        <Button type="submit" writes loading={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
