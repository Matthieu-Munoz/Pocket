// The same words, amounts and action targets for Comptes on both platforms.
import type { Cents, Id } from "../../domain/primitives";
import {
  type DebtRow,
  type DebtTrial,
  debtRows,
} from "../../engine/comptes-debt";
import type { MonthInput } from "../../engine/types";
import { formatMonth } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import { plural } from "../../format/words";
import type { AccountsBundle } from "../../views/accounts";
import { lineIcon } from "../group-icons";
import type { BarView } from "../objects/spending-bars";

const labels = {
  correct: "Corriger le reste",
  payments: "Paiements",
  editPayment: "Modifier la mensualité",
  edit: "Modifier",
  delete: "Supprimer",
  line: "Voir la ligne",
};

function action(kind: keyof typeof labels, id: Id) {
  return { kind, id, label: labels[kind] };
}

function actions({ kind, id, lineId, payment }: DebtRow) {
  if (kind === "instalment") {
    return { actions: [action("line", id), action("payments", id)], menu: [] };
  }
  const actions = [action("correct", id)];
  const menu = [action("edit", id), action("delete", id)];
  if (lineId !== null) {
    actions.push(action("payments", lineId));
    if (payment !== null) menu.unshift(action("editPayment", lineId));
  }
  return { actions, menu };
}

function monthly(payment: Cents | null) {
  return {
    paymentLabel: payment === null ? null : formatMoney(payment),
    paymentSpoken: payment === null ? null : `${spokenMoney(payment)} par mois`,
  };
}

/** Keeps the payment tried on the loan's line, and puts it back. */
function keepTrial({ lineId, payment }: DebtRow, tried: Cents) {
  if (lineId === null || payment === null) return null;
  const patch = (amount: Cents) => ({
    type: "line.patch" as const,
    id: lineId,
    body: { amount },
  });
  return {
    label: `Garder ${formatMoney(tried)}`,
    spoken: `Garder ${spokenMoney(tried)}`,
    saved: `${formatMoney(tried)} par mois`,
    save: patch(tried),
    undo: patch(payment),
  };
}

function trialView(row: DebtRow, trial: DebtTrial) {
  const { end, monthsEarlier } = trial;
  const gain = monthsEarlier > 0 ? `, ${monthsEarlier} mois plus tôt` : "";
  const result = (style: "short" | "long") =>
    `Fini vers ${formatMonth(end, style)}${gain}`;
  const note = "Calcul sans les intérêts";
  return {
    ...trial,
    ...monthly(trial.payment),
    result: result("short"),
    note,
    keep: keepTrial(row, trial.payment),
    spoken: `${result("long")}. ${note}`,
  };
}

function debtView(row: DebtRow, input: MonthInput) {
  const { name, remaining, kind, paidOff, end, made, total, planEnd } = row;
  const loan = kind === "loan";
  const amount = formatMoney(remaining);
  const endLabel =
    loan && paidOff ? "remboursé" : end && formatMonth(end, "short");
  const spoken =
    loan && paidOff
      ? `${name}, remboursé`
      : `${name}, reste ${spokenMoney(remaining)} à payer${end ? `, fini en ${formatMonth(end, "long")}` : ""}`;
  const countLabel =
    !loan && made !== null
      ? `${made} ${plural(made, "paiement")} sur ${total}`
      : null;
  const result = (style: "short" | "long") =>
    loan && end ? `Fini en ${formatMonth(end, style)}` : null;
  const remainingLabel =
    loan && paidOff
      ? null
      : `Il reste ${amount} à ${loan ? "rembourser" : "payer"}`;
  const line = input.lines.find((l) => l.id === row.lineId);
  const group = input.groups.find((g) => g.id === line?.groupId);
  const bar: BarView = {
    id: row.id,
    name,
    spoken,
    // The loan line's own icon (Prêt auto's car), else its group's (FV-09).
    icon: lineIcon(line, { icon: group?.icon ?? "account_balance" }),
    color: group?.color ?? "ardoise",
    end: endLabel,
    level: row.level,
    outline: row.level === null,
    over: false,
    planned: false,
    panel: {
      sentence: [{ look: "text", text: remainingLabel ?? endLabel ?? name }],
      second: null,
      history: null,
      actions: [],
    },
  };
  return {
    ...row,
    bar,
    ...actions(row),
    ...monthly(row.payment),
    menuLabel: loan ? `Plus d’actions pour ${name}` : null,
    endLabel,
    spoken,
    amount,
    remainingLabel,
    countLabel,
    discrepancyLabel:
      row.discrepancy && planEnd
        ? `Dans ton plan, il s’arrête en ${formatMonth(planEnd, "long")}.`
        : null,
    trialPrompt: row.trials.length > 0 ? "Et si tu payais chaque mois" : null,
    result: result("short"),
    resultSpoken: result("long"),
    trials: row.trials.map((trial) => trialView(row, trial)),
  };
}

export type DebtView = ReturnType<typeof debtView>;

export function debtViews(
  bundle: AccountsBundle,
  input: MonthInput,
): DebtView[] {
  return debtRows(bundle, input).map((row) => debtView(row, input));
}
