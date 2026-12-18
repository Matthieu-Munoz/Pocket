"use client";

import {
  type Cents,
  type Id,
  type MonthKey,
  newId,
  type PotWithBalance,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { IconPicker } from "@/ui/plan/icon-picker";
import { targetMonthOptions } from "@/ui/plan/line-form";
import { useStoreWriter } from "@/ui/plan/local-data";
import { SavingsPots } from "@/ui/plan/pot-tile";
import { Button } from "@/ui/system/button";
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
import { Select } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import { potsCheck } from "../setup-steps";
import { createOverAlert, overKey } from "./over-alert";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

type Sheet = { pot: PotWithBalance | null };

/**
 * Step 3, _Poches_: pots with what they hold today and an optional target,
 * shown the way Comptes does (setup.md § Step 3, A1): each savings account
 * as the header with its balance, its pots nested under it, _Sans poche_
 * as the last row, or Comptes' sentence when the pots hold more. Optional
 * (_Passer_); without a savings account there is nothing to create yet.
 */
export function PotsStep(props: StepData) {
  const { accounts, pots } = props;
  const { busy, advance, errorBox } = useSetupNav("pots");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const overId = useId();
  /** Continuer was pressed with pots over a balance: the alert says why. */
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [alert] = useState(() => createOverAlert(rerender));
  useEffect(() => () => alert.dispose(), [alert]);
  const savings = accounts.filter((a) => a.kind === "savings");
  const checks = savings.map((account) =>
    potsCheck(
      account,
      pots.filter((p) => p.accountId === account.id).map((p) => p.balance),
    ),
  );
  const over = checks.some((c) => c.over);
  // Told about this very state: an edit since waits for the next Continuer.
  const key = overKey(checks);
  const told = alert.told(key);

  if (savings.length === 0) {
    return (
      <>
        {errorBox}
        <p className="text-body-large text-on-surface">
          Ajoute d’abord un compte épargne pour créer une poche.
        </p>
        <StepButtons
          step="pots"
          busy={busy}
          onContinue={() => void advance("continue")}
        />
      </>
    );
  }

  return (
    <>
      {errorBox}
      {savings.map((account, i) => {
        const check = checks[i];
        return (
          <section
            key={account.id}
            aria-labelledby={`${overId}-account-${i}`}
            className="flex flex-col"
          >
            <SavingsPots
              account={account}
              world={props}
              headingId={`${overId}-account-${i}`}
              onOpen={(pot) => setSheet({ pot })}
            />
            {/* The list is the check: pots over the balance end it with
                Comptes' sentence (its last row), with no second visible
                one; Continuer announces the account-named error here
                (setup.md § Step 3, decided at the merge of 7b). */}
            <p role="alert" className="sr-only">
              {check?.over && told ? check.text : null}
            </p>
          </section>
        );
      })}

      <Button
        flush="start"
        variant="text"
        tone="muted"
        icon="add"
        aria-haspopup="dialog"
        className="mt-2 self-start"
        onClick={() => setSheet({ pot: null })}
      >
        Créer une poche
      </Button>

      <Dialog
        open={sheet !== null}
        onClose={() => setSheet(null)}
        // Titled with its trigger's label (setup.md § Step 3).
        title={sheet?.pot ? "Modifier la poche" : "Créer une poche"}
        form
      >
        {sheet ? (
          <PotForm
            key={sheet.pot?.id ?? "new"}
            pot={sheet.pot}
            data={props}
            onDone={() => setSheet(null)}
          />
        ) : null}
      </Dialog>

      <StepButtons
        step="pots"
        busy={busy}
        onSkip={() => void advance("skip")}
        // Continuer stays enabled (patterns § The save button): pots over a
        // balance keep the step, and focus goes to the sentence that says so.
        onContinue={() => {
          if (!over) {
            void advance("continue");
            return;
          }
          alert.press(key);
        }}
      />
    </>
  );
}

function PotForm({
  pot,
  data,
  onDone,
}: {
  pot: PotWithBalance | null;
  data: StepData;
  onDone: () => void;
}) {
  const { run, state } = useStoreWriter();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const invalid = useInvalidSubmit();
  const savings = data.accounts.filter((a) => a.kind === "savings");
  const [name, setName] = useState(pot?.name ?? "");
  const [accountId, setAccountId] = useState<Id>(
    pot?.accountId ?? savings[0]?.id ?? "",
  );
  const [balance, setBalance] = useState<Cents | null>(pot?.balance ?? 0);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [target, setTarget] = useState<Cents | null>(pot?.targetAmount ?? null);
  const [targetMonth, setTargetMonth] = useState<MonthKey | "">(
    pot?.targetMonth ?? "",
  );
  const [icon, setIcon] = useState<IconName>(
    (pot?.icon as IconName | undefined) ?? "savings",
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // A new pot's id, chosen once per sheet: a retry never makes a second pot.
  const [newPotId] = useState(newId);
  const months = targetMonthOptions(data.current, pot?.targetMonth ?? null);

  const dirty =
    name !== (pot?.name ?? "") ||
    accountId !== (pot?.accountId ?? savings[0]?.id ?? "") ||
    balance !== (pot?.balance ?? 0) ||
    target !== (pot?.targetAmount ?? null) ||
    targetMonth !== (pot?.targetMonth ?? "") ||
    icon !== ((pot?.icon as IconName | undefined) ?? "savings");
  const close = () => (dirty ? setConfirmLeave(true) : onDone());
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave(true));

  const errors = {
    name: submitted && name.trim() === "" ? SCHEMA_MESSAGES.potName : null,
    balance:
      submitted && balance === null
        ? (balanceError ?? SCHEMA_MESSAGES.amountMissing)
        : null,
  };

  const save = async () => {
    if (saving) return;
    setSubmitted(true);
    setFormError(null);
    const wrong = invalidFields(["name", "balance"] as const, {
      name: name.trim() === "" ? "x" : null,
      balance: balance === null ? "x" : null,
    });
    if (wrong.length > 0 || balance === null) {
      invalid.report(wrong.map((f) => `${uid}-${f}`));
      return;
    }
    setSaving(true);
    const fields = {
      name: name.trim(),
      icon,
      startingBalance: balance,
      targetAmount: target,
      targetMonth: targetMonth === "" ? null : targetMonth,
    };
    try {
      if (pot) {
        await run({ type: "pot.patch", id: pot.id, body: fields });
      } else {
        const id = newPotId;
        await createOrPatch({
          id,
          list: async () => state().all("pot"),
          create: () =>
            run({ type: "pot.create", body: { id, ...fields, accountId } }),
          patch: () => run({ type: "pot.patch", id, body: fields }),
        });
      }
      onDone();
    } catch (error) {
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
        errorText={errors.name}
        onChange={(event) => setName(event.target.value)}
      />
      {pot === null && savings.length > 1 ? (
        <Select
          label="Dans le compte"
          value={accountId}
          options={savings.map((a) => ({ value: a.id, label: a.name }))}
          onChange={(event) => {
            if (!saving) setAccountId(event.target.value as Id);
          }}
        />
      ) : null}
      <MoneyField
        id={`${uid}-balance`}
        label="Solde aujourd’hui"
        value={balance}
        allowZero
        readOnly={saving}
        errorText={errors.balance}
        onValueChange={(cents, error) => {
          setBalance(cents);
          setBalanceError(error);
        }}
      />
      <MoneyField
        label="Objectif (facultatif)"
        value={target}
        readOnly={saving}
        onValueChange={(cents) => setTarget(cents)}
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
