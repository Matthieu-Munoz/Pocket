// Home's live forecast. All amounts come from the same local read as Home.
// Neither a close preview (unresolved bills would disappear) nor Plan's
// original margin (which wouldn't reflect actual spending).
import type { LineProgress, MonthSummary } from "../api/months";
import type { Cents, Id } from "../domain/primitives";
import {
  type ForecastItem,
  forecastDues,
  remainingPlan,
} from "../engine/account-left";
import { addMonths, weekOf } from "../engine/calendar";
import { dueItems } from "../engine/month";
import type { MonthInput } from "../engine/types";
import { formatMonth } from "../format/dates";
import { formatMoney, NBSP, spokenMoney } from "../format/money";
import {
  type BreakdownRow,
  type BreakdownView,
  biggestContributor,
  breakdownRows,
  dayWords,
  type HeroView,
  heroView,
} from "./home";

export type HomeForecast = {
  available: Cents;
  remaining: Cents;
  hero: HeroView;
  breakdown: BreakdownView;
  pace: BreakdownView;
  calculation: string;
  paceLabel: string;
  adjust: boolean;
  weekLabel: string;
  dayLabel: string;
};

const always = { centsMode: "always" } as const;
export function figureRow(
  key: BreakdownRow["key"],
  label: string,
  amount: Cents,
  extra: Partial<BreakdownRow> = {},
): BreakdownRow {
  const sign = key === "entry" ? "ledger" : "negativeOnly";
  return {
    key,
    label,
    amount,
    text: formatMoney(amount, { sign }),
    spoken: `${label}, ${spokenMoney(amount, { sign })}.`,
    target: null,
    ...extra,
  };
}
export function lineLabel(item: ForecastItem) {
  const { line, due, covered } = item;
  const date = due ? ` · ${dayWords(due.dueDate)}` : "";
  const pot = covered ? ` · ${formatMoney(covered)} pris sur la poche` : "";
  return line.name + date + pot;
}
function explain(
  input: MonthInput,
  summary: MonthSummary & { monthLines?: LineProgress[] },
  planned: ForecastItem[],
  available: Cents,
  amount: Cents,
  label: string,
  mainId: Id | null,
) {
  const { figures: f, month, today } = summary;
  const names = new Map(
    input.accounts
      .filter((a) => a.archivedAt === null && a.kind !== "loan")
      .map((a) => [a.id, a.name]),
  );
  let missing = false;
  const name = (item: ForecastItem) => {
    const id = item.line.defaultAccountId ?? mainId;
    const account = id ? names.get(id) : undefined;
    if (!account) missing = true;
    return (
      lineLabel(item) +
      " · " +
      (account
        ? account + (item.line.defaultAccountId === null ? " par défaut" : "")
        : "Sans compte")
    );
  };
  const rows = breakdownRows(f, month, {
    kind: "current",
    rules: input.rules,
  }).rows;
  const dues = forecastDues(
    input,
    summary.monthLines ? dueItems(input, today) : summary.due,
  );
  for (const row of rows) {
    if (row.key === "income" || row.key === "committed") {
      const income = row.key === "income";
      const children = dues
        .filter((it) => (it.line.kind === "income") === income)
        .map((it) =>
          figureRow("entry", name(it), income ? it.amount : -it.amount, {
            target: "plan",
            month,
          }),
        );
      const actual =
        row.amount - children.reduce((sum, c) => sum + c.amount, 0);
      if (actual || !children.length)
        children.unshift(
          figureRow(
            "entry",
            income ? "Déjà reçus" : "Déjà payées ou versées",
            actual,
            { target: "activity", month },
          ),
        );
      row.children = children;
      row.target = null;
    } else if (row.key === "carried") {
      const carries = input.carried.filter((c) => c.intoMonth === month);
      row.children = carries.map((c) =>
        figureRow(
          "entry",
          `${c.reason === "rollover" ? "Report de ligne" : c.reason === "lateChange" ? "Après clôture" : "Reste du mois"} · ${formatMonth(c.fromMonth, "long")}`,
          c.amount,
          { target: "close", month: c.fromMonth },
        ),
      );
      row.target = null;
      if (carries.some((c) => c.fromMonth !== addMonths(month, -1))) {
        row.label = "Reports";
        row.spoken =
          "Reports, " + spokenMoney(row.amount, { sign: "ledger" }) + ".";
      }
    } else if (row.key === "beforePocket") row.detail = true;
    else if (row.key === "left") {
      row.key = "available";
      row.subtotal = true;
    }
  }
  const children = planned.map((item) =>
    figureRow("entry", name(item), -item.amount, {
      lineId: item.line.id,
      month,
      target: item.line.archivedAt === null ? "override" : "line",
    }),
  );
  rows.push(
    figureRow(
      "remaining",
      "Dépenses encore prévues",
      amount - available,
      children.length ? { children } : {},
    ),
    figureRow("left", label, amount),
  );
  const breakdown: BreakdownView = {
    title: "D’où vient ce chiffre",
    rows,
    perDay: null,
    week: null,
  };
  breakdown.note =
    "Les revenus en attente sont inclus. Les factures et l’épargne sont déjà déduites. Pour garder le reste prévu, suis ton plan.";
  if (missing)
    breakdown.note +=
      " Les lignes sans compte restent dans le budget. Choisis leur compte dans le plan.";
  return {
    breakdown,
    adjust: amount < 0 && children.some((r) => r.target === "override"),
  };
}

export function homeForecast(
  input: MonthInput,
  summary: MonthSummary & { monthLines?: LineProgress[] },
  mainId: Id | null,
  canMove: boolean,
): HomeForecast {
  const { figures: f, range, today } = summary;
  const planned = remainingPlan(
    new Map(input.lines.map((l) => [l.id, l])),
    summary.monthLines ?? summary.lines,
  );
  const remaining = planned.reduce((sum, item) => sum + item.amount, 0);
  const available = f.leftToSpend;
  const amount = available - remaining;
  const base = {
    ...summary,
    kind: "current" as const,
    pots: input.pots,
    lineNames: input.lines,
  };
  const pool = heroView(base);
  const label = `Reste prévu au ${dayWords(range.end)}`;
  const days = f.daysLeft === 1 ? "1 jour" : `${f.daysLeft} jours`;
  const paceLabel =
    available <= 0
      ? "Il ne reste rien à dépenser."
      : `En utilisant tout le budget sur ${days}`;
  function calculation(spoken: boolean) {
    const money = spoken ? spokenMoney : (n: Cents) => formatMoney(n, always);
    const planned = remaining < 200 ? "prévu" : "prévus";
    const stillPlanned = `${money(remaining)} encore ${planned}`;
    if (available < 0)
      return (
        `Budget dépassé de ${money(-available)}` +
        (remaining ? `. ${stillPlanned}` : "")
      );
    if (available === 0) return remaining ? stillPlanned : "";
    if (!remaining) return "Tout ce qui reste est disponible.";
    if (!amount) return stillPlanned;
    const minus = spoken ? "moins" : "−";
    return `${money(available)} disponible${available < 200 ? "" : "s"} ${minus} ${money(remaining)} ${planned}`;
  }
  const weekLabel =
    range.end < weekOf(today).end
      ? `jusqu’au ${dayWords(range.end)}`
      : "jusqu’à dimanche";
  const dayLabel = f.daysLeft === 1 ? "aujourd’hui" : "par jour";
  const week =
    f.daysLeftInWeek > 1 ? formatMoney(f.leftThisWeek, always) : null;
  const division = `${spokenMoney(f.perDay)} ${dayLabel}${week ? ", " + spokenMoney(f.leftThisWeek) + " " + weekLabel : ""}.`;
  const outcome = (money: (n: Cents) => string) => {
    if (amount === 0) return "Ton plan utilise tout le budget.";
    if (amount > 0) return "Si tu suis ton plan.";
    return `Il manque ${money(-amount)} pour tenir le plan.`;
  };
  const details = explain(
    input,
    summary,
    planned,
    available,
    amount,
    label,
    mainId,
  );
  if (available < 0) {
    const contributor = biggestContributor(base, "", "Tu as dépensé");
    if (contributor) details.breakdown.contributor = contributor;
    if (canMove && pool.button) details.breakdown.move = pool.shortfall;
  }
  const hero: HeroView = {
    ...pool,
    label: amount > 0 ? `Au ${dayWords(range.end)} si tu suis le plan` : label,
    amount,
    text: formatMoney(amount, always),
    look: amount > 0 ? "swipe" : amount < 0 ? "over" : "ink",
    sentence: amount > 0 ? null : outcome(formatMoney),
    contributor: null,
    button: null,
    spoken:
      `${label}${NBSP}: ${spokenMoney(amount)}. ${outcome(spokenMoney)} ${calculation(true)}`.trim(),
    summary:
      available > 0
        ? {
            perDay: formatMoney(f.perDay, always),
            week,
            spoken: `${paceLabel}. ${division}`,
          }
        : null,
  };
  const pace: BreakdownView = {
    title: "Ton rythme de dépense",
    rows: [
      figureRow("available", "Reste à dépenser", available),
      figureRow("entry", `Par jour · ${days}`, f.perDay, {
        text: formatMoney(f.perDay, always),
        spoken: spokenMoney(f.perDay) + " par jour.",
      }),
      ...(week
        ? [
            figureRow(
              "left",
              `Cette semaine · ${f.daysLeftInWeek} jours`,
              f.leftThisWeek,
              { text: week },
            ),
          ]
        : []),
    ],
    perDay: null,
    week: null,
    note:
      available <= 0
        ? "Il ne reste rien à dépenser."
        : "Ce rythme répartit tout le budget disponible, dépenses prévues comprises, à partir d’aujourd’hui. Pour garder le reste prévu, suis les montants de ton plan.",
  };
  return {
    available,
    remaining,
    hero,
    calculation: calculation(false),
    paceLabel,
    weekLabel,
    dayLabel,
    pace,
    ...details,
  };
}
