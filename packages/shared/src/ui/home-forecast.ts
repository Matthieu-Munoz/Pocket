// Home's live forecast. All amounts come from the same local read as Home.
// Neither a close preview (unresolved bills would disappear) nor Plan's
// original margin (which wouldn't reflect actual spending).
import type { LeftToSpend, LineProgress, MonthSummary } from "../api/months";
import type { Cents, Id, IsoDate } from "../domain/primitives";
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
  HOME_COPY,
  heroView,
} from "./home";

const always = { centsMode: "always" } as const;

// ---- the pace ----

/** _Ton rythme_ and the row under the figure (09-content § Home). */
export const PACE_COPY = {
  title: "Ton rythme",
  note: "Ce que tu peux dépenser en plus de ton plan, jour après jour.",
  /** Under the row's two amounts. */
  day: "par jour",
  week: "jusqu’à dimanche",
  /** _Il te resterait le 4 janvier_: over `PaceView.rows`, with the month's last day. */
  leftOn: (end: IsoDate) => `Il te resterait le ${dayWords(end)}`,
} as const;

/** What would be left on the month's last day at a pace: one bar of _Ton rythme_. */
export type PaceRow = {
  /** A day's spending. */
  rate: Cents;
  /** _à 10 €_. */
  label: string;
  left: Cents;
  /** _247,85 €_, pencil. */
  text: string;
  /** The bar, from 0 to 1: `left` ÷ the forecast. */
  level: number;
  /** _à 10 euros, 247 euros 85_. */
  spoken: string;
};

export type PaceView = {
  /** _19,53 €_. */
  day: string;
  /** _78,13 €_; null when it would repeat the day or the figure. */
  week: string | null;
  /** At nothing, at about half the pace, at the pace. */
  rows: PaceRow[];
  /** The sheet's two lines: _Par jour, pendant 26 jours_, _Jusqu’à dimanche, 4 jours_. */
  dayLabel: string;
  weekLabel: string | null;
  /** The row, one button: _19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme._ */
  spoken: string;
};

/** Half a pace: to the nearest 5 € from 10 € a day, down to the cent below. */
function halfPace(perDay: Cents): Cents {
  return perDay >= 1000
    ? Math.round(perDay / 1000) * 500
    : Math.floor(perDay / 2);
}

/**
 * The figure as a day's and a week's worth (pocket-objects § Pace row). Null
 * at zero and below, and on the month's last day, where it would repeat the
 * figure. No week on a Sunday, nor when the month ends by Sunday.
 */
export function paceView(
  figures: Pick<
    LeftToSpend,
    "forecast" | "perDay" | "leftThisWeek" | "daysLeft" | "daysLeftInWeek"
  >,
): PaceView | null {
  const { forecast, perDay, leftThisWeek, daysLeft, daysLeftInWeek } = figures;
  if (forecast <= 0 || daysLeft <= 1) return null;
  const hasWeek = daysLeftInWeek > 1 && daysLeftInWeek < daysLeft;
  const rates = [...new Set([0, halfPace(perDay), perDay])];
  const spokenWeek = hasWeek
    ? `, ${spokenMoney(leftThisWeek)} ${PACE_COPY.week}`
    : "";
  return {
    day: formatMoney(perDay, always),
    week: hasWeek ? formatMoney(leftThisWeek, always) : null,
    rows: rates.map((rate) => {
      // At the pace itself, the cents lost to rounding aren't a result.
      const left = rate > 0 && rate === perDay ? 0 : forecast - rate * daysLeft;
      return {
        rate,
        label: `à ${formatMoney(rate)}`,
        left,
        text: formatMoney(left),
        level: left / forecast,
        spoken: `à ${spokenMoney(rate)}, ${spokenMoney(left)}`,
      };
    }),
    dayLabel: `Par jour, pendant ${daysLeft} jours`,
    weekLabel: hasWeek ? `Jusqu’à dimanche, ${daysLeftInWeek} jours` : null,
    spoken: `${spokenMoney(perDay)} ${PACE_COPY.day}${spokenWeek}. Voir ton rythme.`,
  };
}

// ---- the current month ----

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
      // _Reste à dépenser_ is the forecast, never this amount.
      row.label = "Disponible";
      row.spoken = `${row.label}, ${spokenMoney(row.amount)}.`;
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
  const available = f.leftToSpend;
  const amount = f.forecast;
  const remaining = available - amount;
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
    amount <= 0 ? "Il ne reste rien à dépenser." : `Par jour, pendant ${days}`;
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
  }
  const shortfall = Math.max(0, -amount);
  if (canMove && shortfall > 0) details.breakdown.move = shortfall;
  const hero: HeroView = {
    ...pool,
    label: amount > 0 ? `Au ${dayWords(range.end)} si tu suis le plan` : label,
    amount,
    text: formatMoney(amount, always),
    look: amount > 0 ? "swipe" : amount < 0 ? "over" : "ink",
    sentence: amount > 0 ? null : outcome(formatMoney),
    contributor: null,
    button: null,
    shortfall,
    spoken:
      `${label}${NBSP}: ${spokenMoney(amount)}. ${outcome(spokenMoney)} ${calculation(true)}`.trim(),
    summary:
      amount > 0
        ? {
            perDay: formatMoney(f.perDay, always),
            week,
            spoken: `${paceLabel}. ${division}`,
          }
        : null,
  };
  const pace: BreakdownView = {
    title: PACE_COPY.title,
    rows: [
      figureRow("available", HOME_COPY.heroLabel, amount),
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
    note: amount <= 0 ? "Il ne reste rien à dépenser." : PACE_COPY.note,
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
