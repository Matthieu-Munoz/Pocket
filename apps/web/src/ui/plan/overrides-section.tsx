"use client";

import {
  addMonths,
  type Cents,
  capitalize,
  formatMonth,
  type Line,
  type LineOverride,
  type MonthKey,
  monthName,
  parseMonthKey,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { api, useApiErrorHandler } from "@/lib/api";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";
import { MoneyField } from "@/ui/system/money-field";
import { formatMoneyInput } from "@/ui/system/money-field-logic";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { monthOptions } from "./line-form";

/** _Décembre 2026_, or _Décembre_ in the current year. */
function monthTitle(month: MonthKey, current: MonthKey): string {
  const [y, m] = parseMonthKey(month);
  const [cy] = parseMonthKey(current);
  return capitalize(
    y === cy ? monthName(m, "long") : formatMonth(month, "long"),
  );
}

/**
 * _Montants différents_ (plan.md § Month overrides): every override of the
 * line, oldest first, each removable with undo; _Changer pour un mois_ opens
 * the sheet (month, amount; a weekly line asks for an extra, any sign).
 */
export function OverridesSection({
  line,
  overrides,
  month,
  current,
}: {
  line: Line;
  overrides: LineOverride[];
  month: MonthKey;
  current: MonthKey;
}) {
  const router = useRouter();
  const snackbar = useSnackbar();
  const handleError = useApiErrorHandler();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const refresh = () => startTransition(() => router.refresh());
  const mine = overrides
    .filter((o) => o.lineId === line.id)
    .sort((a, b) => (a.month < b.month ? -1 : 1));

  const put = async (m: MonthKey, amount: Cents) => {
    await api.lineOverridesPut({
      params: { id: line.id, month: m },
      body: { amount },
    });
  };

  const remove = async (o: LineOverride) => {
    try {
      await api.lineOverridesDelete({
        params: { id: line.id, month: o.month },
      });
      refresh();
      const [, m] = parseMonthKey(o.month);
      snackbar.show(`Montant de ${monthName(m, "long")} retiré`, {
        label: "Annuler",
        onAction: () => {
          void put(o.month, o.amount).then(refresh, (error) => {
            const message = handleError(error);
            if (message) snackbar.show(message);
          });
        },
      });
    } catch (error) {
      const message = handleError(error);
      if (message) snackbar.show(message);
    }
  };

  return (
    <section className="mt-4 flex flex-col gap-1">
      <h3 className="text-title-medium text-on-surface">Montants différents</h3>
      {mine.length > 0 ? (
        <ul className="flex flex-col">
          {mine.map((o) => (
            <li
              key={o.month}
              className="flex min-h-12 items-center gap-2 text-body-large text-on-surface"
            >
              <span className="flex-1">{monthTitle(o.month, current)}</span>
              <MoneyText
                cents={o.amount}
                style="pencil"
                sign={line.frequency === "weekly" ? "always" : "auto"}
              />
              <IconButton
                icon="delete"
                label="Supprimer"
                onClick={() => void remove(o)}
              />
            </li>
          ))}
        </ul>
      ) : null}
      <Button
        variant="text"
        icon="edit_calendar"
        className="self-start"
        writes
        onClick={() => setOpen(true)}
      >
        Changer pour un mois
      </Button>
      <OverrideDialog
        open={open}
        line={line}
        month={month < current ? current : month}
        current={current}
        onClose={() => setOpen(false)}
        onSave={async (m, amount) => {
          await put(m, amount);
          setOpen(false);
          refresh();
        }}
      />
    </section>
  );
}

function OverrideDialog({
  open,
  line,
  month,
  current,
  onClose,
  onSave,
}: {
  open: boolean;
  line: Line;
  month: MonthKey;
  current: MonthKey;
  onClose: () => void;
  onSave: (month: MonthKey, amount: Cents) => Promise<void>;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Changer pour un mois" form>
      {open ? (
        <OverrideForm
          line={line}
          month={month}
          current={current}
          onCancel={onClose}
          onSave={onSave}
        />
      ) : null}
    </Dialog>
  );
}

function OverrideForm({
  line,
  month,
  current,
  onCancel,
  onSave,
}: {
  line: Line;
  month: MonthKey;
  current: MonthKey;
  onCancel: () => void;
  onSave: (month: MonthKey, amount: Cents) => Promise<void>;
}) {
  const handleError = useApiErrorHandler();
  const weekly = line.frequency === "weekly";
  const [m, setM] = useState<MonthKey>(month);
  const [amount, setAmount] = useState<Cents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const options = monthOptions(current, 0, 12);
  if (!options.some((o) => o.value === m)) {
    options.push(...monthOptions(addMonths(m, 0), 0, 0));
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-2 text-on-surface"
      onSubmit={async (event) => {
        event.preventDefault();
        if (amount === null) {
          setError(parseError ?? "Indique un montant");
          return;
        }
        setSaving(true);
        try {
          await onSave(m, amount);
        } catch (e) {
          const message = handleError(e);
          if (message) setError(message);
        } finally {
          setSaving(false);
        }
      }}
    >
      <Select
        label="Mois"
        options={options}
        value={m}
        onChange={(event) => setM(event.target.value as MonthKey)}
      />
      <MoneyField
        label="Montant"
        value={amount}
        allowZero
        allowNegative={weekly}
        hint={weekly ? "0" : formatMoneyInput(line.amount)}
        errorText={error}
        onValueChange={(cents, message) => {
          setAmount(cents);
          setParseError(message);
          if (cents !== null) setError(null);
        }}
      />
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" writes loading={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
