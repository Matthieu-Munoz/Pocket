"use client";

import {
  type Cents,
  type Id,
  type MonthKey,
  newId,
  type PotWithBalance,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { DiscardDialog } from "@/ui/plan/discard-dialog";
import { focusField, invalidFields } from "@/ui/plan/form-errors";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/plan/form-feedback";
import { IconPicker } from "@/ui/plan/icon-picker";
import { targetMonthOptions } from "@/ui/plan/line-form";
import { PotTile } from "@/ui/plan/pot-tile";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import type { IconName } from "@/ui/system/icon-names";
import { MoneyField } from "@/ui/system/money-field";
import { Select } from "@/ui/system/select";
import { TextField } from "@/ui/system/text-field";
import { potsCheck } from "../setup-steps";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

type Sheet = { pot: PotWithBalance | null };

/**
 * Step 3, _Poches_: pots with what they hold today and an optional target,
 * each savings account's unassigned rest under its pots. Optional (_Passer_);
 * without a savings account there is nothing to create yet.
 */
export function PotsStep(props: StepData) {
  const { accounts, pots } = props;
  const { busy, advance, errorBox } = useSetupNav("pots");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const overId = useId();
  const savings = accounts.filter((a) => a.kind === "savings");
  const checks = savings.map((account) =>
    potsCheck(
      account,
      pots.filter((p) => p.accountId === account.id).map((p) => p.balance),
    ),
  );
  const over = checks.some((c) => c.over);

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
        const inside = pots
          .filter((p) => p.accountId === account.id)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const check = checks[i];
        return (
          <section key={account.id} className="flex flex-col gap-3">
            {savings.length > 1 ? (
              <h2 className="text-title-medium text-on-surface">
                {account.name}
              </h2>
            ) : null}
            {inside.map((pot) => (
              <PotTile
                key={pot.id}
                pot={pot}
                account={account.name}
                current={props.current}
                onOpen={() => setSheet({ pot })}
              />
            ))}
            {check ? (
              // No red near money (02-color): the overrun reads in ink.
              <p
                id={check.over ? `${overId}-${i}` : undefined}
                tabIndex={check.over ? -1 : undefined}
                aria-live="polite"
                className={cx(
                  "text-body-medium text-on-surface outline-none",
                  check.over && "font-medium",
                )}
              >
                {check.text}
              </p>
            ) : null}
          </section>
        );
      })}

      <Button
        variant="text"
        icon="add"
        aria-haspopup="dialog"
        className="mt-2 -ms-3 self-start"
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
          const i = checks.findIndex((c) => c.over);
          if (over) focusField(`${overId}-${i}`);
          else void advance("continue");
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
  const { router } = useSetupNav("pots");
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
        await api.potsPatch({ params: { id: pot.id }, body: fields });
      } else {
        const id = newPotId;
        await createOrPatch({
          id,
          list: async () => (await api.potsList()).pots,
          create: () => api.potsCreate({ body: { id, ...fields, accountId } }),
          patch: () => api.potsPatch({ params: { id }, body: fields }),
        });
      }
      onDone();
      router.refresh();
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
        <Button type="submit" writes loading={saving}>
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
