// Home's live forecast. All amounts come from the same local read as Home.
// Neither a close preview (unresolved bills would disappear) nor Plan's
// original margin (which wouldn't reflect actual spending).
import type { LeftToSpend, LineProgress, MonthSummary } from "../api/months";
import type { Line } from "../domain/lines";
import type { CarriedEntry } from "../domain/months";
import {
  type Cents,
  type Id,
  type IsoDate,
  parseMonthKey,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import {
  type ForecastItem,
  forecastDues,
  remainingPlan,
} from "../engine/account-left";
import { addMonths, weekOf } from "../engine/calendar";
import { openingOf } from "../engine/first-month";
import { dueItems, monthParts } from "../engine/month";
import type { MonthInput } from "../engine/types";
import { capitalize, formatMonth, monthName } from "../format/dates";
import { formatMoney, NBSP, spokenMoney } from "../format/money";
import { openingLabelOf } from "./first-month";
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
import { withDe } from "./schedule";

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
  /** The same without the instruction: a month ahead, where the row isn't a button. */
  spokenPlain: string;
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
    spokenPlain: `${spokenMoney(perDay)} ${PACE_COPY.day}${spokenWeek}.`,
  };
}

// ---- D’où vient ton reste ----

/** 09-content § Home, _D’où vient ton reste_. */
const REST_COPY = {
  title: "D’où vient ton reste",
  margin: "Marge prévue",
  unplanned: "Hors plan",
  over: "Dépassements",
  bills: "Écart sur les factures",
  income: "Écart sur les revenus",
  savings: "Écart sur l’épargne",
  short: "Il manque",
  note: "Un achat prévu ne le fait pas bouger. Tes comptes montrent plus, car ils gardent aussi l’argent des mois passés.",
  /** The margin's own rows, Plan's words. */
  plan: {
    income: "Revenus prévus",
    bill: "Dépenses à date fixe",
    savings: "Épargne",
    spending: HOME_COPY.sections.lines,
  },
} as const;

export type RestDetail = {
  label: string;
  /** Signed: what it adds to the figure. */
  amount: Cents;
  text: string;
  spoken: string;
  /** In pencil: planned, not real yet. */
  planned: boolean;
  /** The line it is about, if one. */
  lineId: Id | null;
};

export type RestRow = Omit<RestDetail, "lineId"> & {
  key:
    | "margin"
    | "carried"
    | "unplanned"
    | "over"
    | "bills"
    | "income"
    | "savings";
  /** What the row opens on; they add up to it. */
  details: RestDetail[];
};

export type RestBreakdown = {
  title: string;
  /** What made the figure, never a row of 0 €: they add up to `total` exactly. */
  rows: RestRow[];
  /** _Reste à dépenser_, or _Il manque_ with the amount and no minus. `amount` is the forecast, signed. */
  total: Pick<RestRow, "label" | "amount" | "text" | "spoken">;
  note: string;
};

/** A row's amount with its sign (+18 €), the margin's with its minus only. */
function signedText(
  label: string,
  amount: Cents,
  sign: "ledger" | "negativeOnly" = "ledger",
) {
  return {
    label,
    amount,
    text: formatMoney(amount, { sign }),
    spoken: `${label}, ${spokenMoney(amount, { sign })}.`,
  };
}

const detail = (
  label: string,
  amount: Cents,
  extra: Partial<RestDetail> = {},
): RestDetail => ({
  ...signedText(label, amount),
  planned: false,
  lineId: null,
  ...extra,
});

const sumOf = (list: readonly { amount: Cents }[]): Cents =>
  list.reduce((sum, { amount }) => sum + amount, 0);

/** _Cadeaux, reporté de novembre_; _Novembre, modifié après clôture_; _Le reste de novembre_. */
function carriedLabel(entry: CarriedEntry, lines: readonly Line[]): string {
  const month = monthName(parseMonthKey(entry.fromMonth)[1], "long");
  if (entry.reason === "lateChange")
    return `${capitalize(month)}, modifié après clôture`;
  const line = lines.find((l) => l.id === entry.lineId);
  return entry.reason === "rollover" && line
    ? `${line.name}, reporté ${withDe(month)}`
    : `Le reste ${withDe(month)}`;
}

/** What a row on no line is called: its name, else its note, else what it is. */
function looseLabel(tx: Transaction): string {
  const own = tx.name?.trim() || tx.description?.trim();
  if (own) return own;
  if (tx.type === "income") return "Revenu";
  return tx.type === "refund" ? "Remboursement" : REST_COPY.unplanned;
}

/**
 * _D’où vient ton reste_ (home.md): Plan's _Marge prévue_, then only what
 * moved it. Read from the same `monthParts` as the figure: each line adds
 * `planned` to the margin and what it counts beyond it to a difference, so
 * the rows add up to `figures.forecast` whatever the month.
 *
 * An overspent line is a _Dépassement_, one the month doesn't plan too; money
 * given back on such a line is _hors plan_, as no plan will use it.
 */
export function breakdownView(
  input: MonthInput,
  figures: Pick<LeftToSpend, "forecast">,
): RestBreakdown {
  const { lines, loose } = monthParts(input);
  const opening = openingOf(input.month, input.rules);

  const margin: RestDetail[] = [];
  if (opening !== undefined)
    margin.push(detail(openingLabelOf(input.rules), opening));
  for (const kind of ["income", "bill", "savings", "spending"] as const) {
    const planned = lines
      .filter((p) => p.line.kind === kind)
      .reduce((sum, p) => sum + p.planned, 0);
    margin.push(
      detail(REST_COPY.plan[kind], kind === "income" ? planned : 0 - planned, {
        planned: true,
      }),
    );
  }

  const carries = input.carried.filter((c) => c.intoMonth === input.month);
  const previous = addMonths(input.month, -1);
  const carriedFrom = carries.every((c) => c.fromMonth === previous)
    ? `Reporté ${withDe(monthName(parseMonthKey(previous)[1], "long"))}`
    : "Reports";

  const unplanned: RestDetail[] = [];
  const over: RestDetail[] = [];
  const differences: Record<"bill" | "income" | "savings", RestDetail[]> = {
    bill: [],
    income: [],
    savings: [],
  };
  for (const { tx, amount } of loose) {
    (tx.type === "income" ? differences.income : unplanned).push(
      detail(looseLabel(tx), amount),
    );
  }
  for (const { line, planned, counted, remaining } of lines) {
    const extra = { lineId: line.id };
    if (line.kind === "spending") {
      const amount = planned - counted - remaining;
      (amount > 0 ? unplanned : over).push(detail(line.name, amount, extra));
    } else {
      const amount =
        line.kind === "income" ? counted - planned : planned - counted;
      differences[line.kind].push(detail(line.name, amount, extra));
    }
  }

  const row = (
    key: RestRow["key"],
    label: string,
    all: RestDetail[],
  ): RestRow[] => {
    const details = all.filter((d) => d.amount !== 0);
    const amount = sumOf(details);
    if (amount === 0) return [];
    const planned = key === "margin";
    const sign = planned ? "negativeOnly" : "ledger";
    return [{ key, ...signedText(label, amount, sign), planned, details }];
  };
  const { forecast } = figures;
  const short = forecast < 0;
  const label = short ? REST_COPY.short : HOME_COPY.heroLabel;
  const shown = Math.abs(forecast);
  return {
    title: REST_COPY.title,
    rows: [
      ...row("margin", REST_COPY.margin, margin),
      ...row(
        "carried",
        carriedFrom,
        carries.map((c) =>
          detail(carriedLabel(c, input.lines), c.amount, { lineId: c.lineId }),
        ),
      ),
      ...row("unplanned", REST_COPY.unplanned, unplanned),
      ...row("over", REST_COPY.over, over),
      ...row("bills", REST_COPY.bills, differences.bill),
      ...row("income", REST_COPY.income, differences.income),
      ...row("savings", REST_COPY.savings, differences.savings),
    ],
    total: {
      label,
      amount: forecast,
      text: formatMoney(shown, always),
      spoken: short
        ? `${label} ${spokenMoney(shown)}.`
        : `${label}, ${spokenMoney(shown)}.`,
    },
    note: REST_COPY.note,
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
