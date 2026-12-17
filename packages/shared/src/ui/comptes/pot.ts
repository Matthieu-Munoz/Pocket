// The same figures drive the pot tile, the detail and its spoken estimate.
import {
  type Cents,
  type IsoDate,
  type MonthKey,
  parseMonthKey,
} from "../../domain/primitives";
import { monthsBetween } from "../../engine/calendar";
import { type PotPlan, potPlan } from "../../engine/comptes-pot";
import type { MonthInput, PotWithBalance } from "../../engine/types";
import { formatMonth, monthName } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import { filledPocket, pocketLevel, potColor } from "../objects/pots";
import { withDe } from "../schedule";

function when(month: MonthKey, current: MonthKey) {
  return Math.abs(monthsBetween(current, month)) < 12
    ? monthName(parseMonthKey(month)[1], "long")
    : formatMonth(month, "long");
}

type Money = (amount: Cents) => string;

function estimate(plan: PotPlan) {
  const {
    result,
    current,
    pace: { targetAmount },
  } = plan;
  if (!result) return null;
  const month = when(result.month, current);
  const fact = (text: string, spoken = text) => ({
    text,
    spoken,
    amount: null,
    suffix: "",
  });
  if (result.kind === "past" && targetAmount !== null) {
    const gap = result.amount - targetAmount;
    if (gap === 0) return fact("Objectif atteint");
    const past = (money: Money) =>
      gap < 0
        ? `Il manquait ${money(-gap)} en ${month}`
        : `Objectif ${withDe(month)} dépassé de ${money(gap)}`;
    return fact(past(formatMoney), past(spokenMoney));
  }
  if (plan.reached) return fact("Objectif atteint");
  if (!plan.lines.length) return null;
  const hit = targetAmount !== null && result.amount >= targetAmount;
  const suffix = ` en ${month}${hit ? ", objectif atteint" : ""}`;
  const amount = formatMoney(result.amount);
  return {
    amount,
    suffix,
    text: amount + suffix,
    spoken: spokenMoney(result.amount) + suffix,
  };
}

function monthlyEditor({ editor, current, pace }: PotPlan) {
  if (!editor) return null;
  const { lineId, amount, delta, original, firstMonth, aim } = editor;
  const step = (next: Cents | null) =>
    next === null
      ? null
      : {
          amount: next,
          spoken: `${spokenMoney(Math.abs(next - amount))} de ${next < amount ? "moins" : "plus"}`,
        };
  const month = when(firstMonth, current);
  const effect = (money: Money) =>
    `${money(Math.abs(delta))} de ${delta > 0 ? "moins" : "plus"} à dépenser par mois, dès ${month}`;
  const patch = (value: Cents) => ({
    type: "line.patch" as const,
    id: lineId,
    body: { amount: value },
  });
  return {
    lineId,
    label: "Chaque mois",
    amount,
    amountText: formatMoney(amount),
    spoken: `Chaque mois, ${spokenMoney(amount)}`,
    decrease: step(editor.decrease),
    increase: step(editor.increase),
    aim:
      aim !== null && pace.targetAmount !== null
        ? {
            amount: aim,
            label: `Viser ${formatMoney(pace.targetAmount)}`,
            spoken: `Viser ${spokenMoney(pace.targetAmount)}`,
          }
        : null,
    change:
      delta === 0
        ? null
        : {
            effect: effect(formatMoney),
            spoken: effect(spokenMoney),
            keep: `Garder ${formatMoney(amount)}`,
            keepSpoken: `Garder ${spokenMoney(amount)}`,
            cancel: "Annuler",
            saved: `${formatMoney(amount)} par mois dès ${month}`,
            save: patch(amount),
            undo: patch(original),
          },
  };
}

export function potView(
  pot: PotWithBalance,
  input: MonthInput,
  today: IsoDate,
  draft?: Cents,
) {
  const plan = potPlan(pot, input, today, draft);
  const { targetAmount: target, targetMonth, fromBill } = plan.pace;
  const { balance, owedBack, id, accountId, name, icon } = pot;
  const { reached } = plan;
  const pocket = filledPocket({
    id,
    name,
    icon,
    color: potColor(id, input),
    balance,
    goal: target,
  });
  const level = pocket.level;
  const projected =
    plan.result?.kind === "projected"
      ? pocketLevel(plan.result.amount, target)
      : null;
  const laterLevel =
    target !== null && projected !== null && projected > level
      ? projected
      : null;
  const goal = target === null ? null : `sur ${formatMoney(target)}`;
  const monthly = plan.lines.reduce(
    (sum, line) => (line.frequency === "monthly" ? sum + line.amount : sum),
    0,
  );
  const monthlyFact = target === null && monthly > 0;
  const fact = monthlyFact
    ? `${formatMoney(monthly, { sign: "ledger" })} par mois`
    : pocket.goal;
  const spoken = monthlyFact
    ? `Poche ${name}, ${spokenMoney(balance)}, ${spokenMoney(monthly, { sign: "ledger" })} par mois`
    : `Poche ${pocket.spoken}`;
  const billName =
    fromBill === null ? null : input.lines.find((l) => l.id === fromBill)?.name;
  const bill = (money: Money) =>
    billName && billName !== name && target !== null && targetMonth !== null
      ? `pour ${billName}, ${money(target)} en ${when(targetMonth, plan.current)}`
      : null;
  const editor = monthlyEditor(plan);
  const disabled = plan.available <= 0;
  return {
    plan,
    id,
    accountId,
    name,
    icon,
    balance: pocket.amount,
    exactBalance: formatMoney(balance, { centsMode: "always" }),
    tile: { ...pocket, goal: fact, spoken },
    goal,
    fact,
    level,
    laterLevel,
    reached,
    spoken,
    owed: owedBack > 0 ? `dont ${formatMoney(owedBack)} à reprendre` : null,
    owedSpoken:
      owedBack > 0 ? `dont ${spokenMoney(owedBack)} à reprendre` : null,
    bill: bill(formatMoney),
    billSpoken: bill(spokenMoney),
    editor,
    lines: editor
      ? []
      : plan.lines.map((line) => ({
          lineId: line.id,
          name: line.name,
          amount: formatMoney(line.amount),
          spoken: `${line.name}, ${spokenMoney(line.amount)}`,
        })),
    create:
      plan.lines.length === 0
        ? { label: "Mettre de côté", kind: "savings" as const, potId: id }
        : null,
    result: estimate(plan),
    pay: editor?.change
      ? null
      : {
          potId: id,
          label: "Payer avec cette poche",
          disabled,
          hint: disabled ? "La poche est vide" : null,
        },
  };
}

export type PotView = ReturnType<typeof potView>;
