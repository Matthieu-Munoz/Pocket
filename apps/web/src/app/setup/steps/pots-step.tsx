"use client";

import {
  type Cents,
  formatMoney,
  formatMonth,
  type Id,
  type MonthKey,
  newId,
  type PotWithBalance,
} from "@pocket/shared";
import { useState } from "react";
import { api } from "@/lib/api";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { IconPicker } from "@/ui/plan/icon-picker";
import { targetMonthOptions } from "@/ui/plan/line-form";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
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
  const { busy, advance } = useSetupNav("pots");
  const [sheet, setSheet] = useState<Sheet | null>(null);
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
                onEdit={() => setSheet({ pot })}
              />
            ))}
            {check ? (
              // No red near money (02-color): the overrun reads in ink.
              <p
                aria-live="polite"
                className={cx(
                  "text-body-medium text-on-surface",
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
        className="mt-2 -ms-3 self-start"
        onClick={() => setSheet({ pot: null })}
      >
        Créer une poche
      </Button>

      <Dialog
        open={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet?.pot ? sheet.pot.name : "Poche"}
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
        continueDisabled={over}
        onSkip={() => void advance("skip")}
        onContinue={() => void advance("continue")}
      />
    </>
  );
}

/** Pot tile, setup variant (pocket-components § Pot tile): icon, name, balance, target. */
function PotTile({ pot, onEdit }: { pot: PotWithBalance; onEdit: () => void }) {
  const target =
    pot.targetAmount !== null
      ? `Objectif ${formatMoney(pot.targetAmount)}${
          pot.targetMonth ? ` en ${formatMonth(pot.targetMonth, "long")}` : ""
        }`
      : null;
  return (
    <div className="flex min-h-list-two-line items-center gap-3 rounded-large bg-surface-container-low ps-4 pe-1 py-2">
      <Icon
        name={pot.icon as IconName}
        className="shrink-0 text-on-surface-variant"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body-large text-on-surface">
          {pot.name}
        </span>
        {target ? (
          <span className="text-body-medium text-on-surface-variant">
            {target}
          </span>
        ) : null}
      </span>
      <MoneyText cents={pot.balance} inRow />
      <IconButton
        icon="edit"
        label={`Modifier le solde de ${pot.name}`}
        onClick={onEdit}
      />
    </div>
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
  const { fail, router } = useSetupNav("pots");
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
  // A new pot's id, chosen once per sheet: a retry never makes a second pot.
  const [newPotId] = useState(newId);
  const months = targetMonthOptions(data.current, pot?.targetMonth ?? null);

  const save = async () => {
    setSubmitted(true);
    if (name.trim() === "" || balance === null) return;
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
      {pot === null && savings.length > 1 ? (
        <Select
          label="Dans le compte"
          value={accountId}
          options={savings.map((a) => ({ value: a.id, label: a.name }))}
          onChange={(event) => setAccountId(event.target.value as Id)}
        />
      ) : null}
      <MoneyField
        label="Solde aujourd’hui"
        value={balance}
        allowZero
        errorText={
          submitted && balance === null
            ? (balanceError ?? "Indique un montant")
            : null
        }
        onValueChange={(cents, error) => {
          setBalance(cents);
          setBalanceError(error);
        }}
      />
      <MoneyField
        label="Objectif"
        value={target}
        onValueChange={(cents) => setTarget(cents)}
      />
      {target !== null ? (
        <Select
          label="Mois"
          value={targetMonth}
          options={[{ value: "", label: "" }, ...months]}
          onChange={(event) =>
            setTargetMonth(event.target.value as MonthKey | "")
          }
        />
      ) : null}
      <IconPicker
        legend="Icône"
        value={icon}
        onChange={setIcon}
        color="ardoise"
      />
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
