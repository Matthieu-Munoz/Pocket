// What Comptes and its details show and say, once for both apps (Phase 4, lane
// pots-shared): the pot tile and pot detail facts (pocket-components § Pot
// tile, accounts.md § Pot detail), account and loan rows (§ Account row,
// § Loan row, accounts.md § Loan detail), instalment progress and the
// instalment form's preview (§ Instalment progress, plan.md § Instalment
// purchase), pending transfer rows (§ Pending transfer row), Add's pot payment
// line (patterns § Paid from a pot), the set-aside summary (plan.md
// § Set-aside), the correct-balance sheet (accounts.md § Correct balance) and
// the Comptes badge (system-components § Badges). Every string comes from
// docs/design/09-content.md, in French typography. Pure: no clock, no React;
// figures come from the engine (`potTargetPace`, `loanProgress`,
// `instalmentProgress`, `setAsideProposal`, `spendFromPot`).
//
// Rules the book leaves implicit, settled here:
// - A month in running text drops its year when it is less than 12 months
//   from the reference month (_objectif juin_ in décembre 2026 for juin 2027,
//   _juin 2028_ beyond). Loan end months always say the year (_jusqu’en mars
//   2028_, _Mars 2028_, _finirait en mai 2028_: 09-content's _{mois année}_).
// - Pot figures compare the available amount (balance − owed back) with the
//   target: the bar's fill, _Objectif atteint_, _dépassé de_ / _Il manquait_.
//   The balance itself stays what the bank shows.
// - Real amounts keep their cents (balances, _Déjà payé_, a pot's _contient_,
//   the shortfall); planned ones drop `,00` (targets, _par mois_, pending
//   amounts, _Reste à payer_ of an instalment).
// - A pending transfer's account reads with its article when its name is a
//   type's name (_vers le compte courant_, _Des espèces_), bare otherwise
//   (_vers Boursorama_, 09-content § Pending transfer row: _De [compte]_).
import type { AccountWithBalance } from "../api/accounts";
import type { SetAsideRequest } from "../api/lines";
import type { PotWithBalance } from "../api/pots";
import type { AccountKind } from "../domain/accounts";
import {
  type Cents,
  type IsoDate,
  type MonthKey,
  POCKET_TIME_ZONE,
  parseIsoDate,
  parseMonthKey,
  todayIn,
} from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { addMonths, monthsBetween } from "../engine/calendar";
import { instalmentSchedule } from "../engine/schedule";
import type {
  InstalmentProgress,
  LoanProgress,
  PotPace,
  SetAsideProposal,
} from "../engine/types";
import {
  capitalize,
  formatDayMonth,
  formatMonth,
  monthName,
} from "../format/dates";
import { formatMoney, NARROW_NBSP, NBSP, spokenMoney } from "../format/money";
import { dayLabel, withDe } from "./schedule";

// ---- copy ----

/** The type of each account (09-content § Glossary, Account types). */
export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  current: "Compte courant",
  savings: "Compte épargne",
  mealVoucher: "Carte titres-restaurant",
  cash: "Espèces",
  loan: "Prêt",
};

/** Comptes' fixed strings (accounts.md § Copy, 09-content). */
export const ACCOUNTS_COPY = {
  title: "Comptes",
  sections: {
    pending: "Virements à faire",
    accounts: "Comptes",
    pots: "Poches",
    loans: "Prêts",
    inAccount: "Dans ce compte",
    history: "Historique",
    fedBy: "Alimentée par",
    pays: "Sert à payer",
    payments: "Paiements",
    archived: "Comptes archivés",
  },
  addAccount: "Ajouter un compte",
  createPot: "Créer une poche",
  addLoan: "Ajouter un prêt",
  noPotsTitle: "Pas encore de poche",
  noPotsText: "Une poche met de l’argent de côté pour un projet.",
  unassigned: "Non attribué",
  payWithPot: "Payer avec cette poche",
  potEmpty: "La poche est vide",
  changeSavings: "Changer l’épargne",
  editPayment: "Modifier la mensualité",
  remaining: "Reste à payer",
  paidOff: "Remboursé",
  pendingTitle: "Virement à faire",
  done: "C’est fait",
  /** Owner round 2, item 9: a pending transfer dismissed (the delete, with undo). */
  ignore: "Ignorer",
  doneMessage: "Virement noté",
  deletedMessage: "Virement supprimé",
  viewPending: "Voir le virement à faire",
  transfer: "Virement",
  archived: "Archivé",
  archive: "Archiver",
  unarchive: "Désarchiver",
  accountArchived: "Compte archivé",
  edit: "Modifier",
  onlineOnly: "Disponible en ligne",
  correct: {
    title: "Corriger le solde",
    loanTitle: "Corriger le reste à payer",
    pocketBalance: "Solde dans Pocket",
    bankBalance: "Solde affiché par ta banque",
    loanBankBalance: "Reste à payer affiché par ta banque",
  },
  sameBalance: "C’est le même solde",
  notInBudget: "Ne compte pas dans le budget.",
  /** _Soldes au 10 déc._: Comptes' subtitle (bars spec § Header, Comptes). */
  balancesAsOf: (today: IsoDate) => `Soldes au ${formatDayMonth(today)}`,
  /**
   * _Les poches dépassent le solde de 20 €._: in place of a negative _Non
   * attribué_, the excess unsigned (accounts.md, audit item 14).
   */
  potsOver: (excess: Cents) =>
    `Les poches dépassent le solde de ${formatMoney(excess, { sign: "none" })}.`,
  /** The same, spoken in words: _Les poches dépassent le solde de 20 euros._ */
  potsOverSpoken: (excess: Cents) =>
    `Les poches dépassent le solde de ${spokenMoney(excess, { sign: "none" })}.`,
} as const;

const MONEY_ALWAYS = { centsMode: "always" } as const;

// ---- shared wording ----

/** Whether a spoken amount takes the singular (_1 euro_, _0 euro_). */
function singular(cents: Cents): boolean {
  const abs = Math.abs(cents);
  return abs === 0 || abs === 1 || abs === 100;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** _2 paiements sur 4_; 0 and 1 take the singular: _0 paiement sur 4_, _1 paiement sur 48_. */
function paymentsOf(made: number, total: number): string {
  return `${made} ${made < 2 ? "paiement" : "paiements"} sur ${total}`;
}

/** _juin_ within a year of `ref`, _juin 2028_ beyond. */
function monthText(month: MonthKey, ref: MonthKey): string {
  const [, m] = parseMonthKey(month);
  return Math.abs(monthsBetween(ref, month)) < 12
    ? monthName(m, "long")
    : formatMonth(month, "long");
}

/** _de janvier à avril 2027_, _de novembre 2026 à février 2027_. */
function monthRange(first: MonthKey, last: MonthKey): string {
  const [firstYear, firstMonth] = parseMonthKey(first);
  const [lastYear] = parseMonthKey(last);
  const from =
    firstYear === lastYear
      ? monthName(firstMonth, "long")
      : formatMonth(first, "long");
  return `de ${from} à ${formatMonth(last, "long")}`;
}

/** _200 € par mois_ (planned: no zero cents). */
function perMonth(cents: Cents): string {
  return `${formatMoney(cents)} par mois`;
}

/** _200 euros par mois prévus_. */
function spokenPerMonth(cents: Cents): string {
  return `${spokenMoney(cents)} par mois ${singular(cents) ? "prévu" : "prévus"}`;
}

/** The Europe/Paris civil date of a stored timestamp. */
function parisDate(timestamp: string): IsoDate {
  return todayIn(POCKET_TIME_ZONE, new Date(timestamp));
}

/** _1er décembre_: a date as a screen reader says it. */
function spokenDay(date: IsoDate): string {
  const [, month, day] = parseIsoDate(date);
  return `${day === 1 ? "1er" : day} ${monthName(month, "long")}`;
}

/** A pending transfer counts until it is done or deleted. */
function isLive(p: PendingTransfer): boolean {
  return p.doneAt === null && p.deletedAt === null;
}

// ---- pot tile and pot detail ----

export type PotTileView = {
  name: string;
  /** The account the pot lives in (_Livret A_). */
  account: string;
  /** What is in the pot at the bank, ink: _1 800,00 €_. */
  balance: string;
  /** Balance − owed back: what the pot can still cover. */
  available: Cents;
  /** Pickers (_Payé avec la poche…_): _1 620,00 €_. */
  availableText: string;
  /** Nothing available: _Payer avec cette poche_ disabled with `ACCOUNTS_COPY.potEmpty`. */
  empty: boolean;
  /** The target bar: solid fill to the available part, dashed owed part after it, track = the target. Null without a target. */
  bar: { fill: Cents; owed: Cents; track: Cents } | null;
  /** _1 800,00 € sur 3 000 € (objectif juin)_, _116,68 € sur 350 € (objectif juillet)_. */
  target: string | null;
  /** The detail, under the big balance: _sur 3 000 € (objectif juin)_ (pencil). */
  targetDetail: string | null;
  /** _200 € par mois, à ce rythme 2 820 € en juin_ (pencil); _Objectif atteint_ (ink). */
  projection: { text: string; tone: "pencil" | "ink" } | null;
  /** The tile's pending line: _180 € à reprendre_ (plain text, `pending` icon). */
  pending: string | null;
  /** Account detail, _Dans ce compte_: _dont 180 € à reprendre_ (pencil). */
  owedNote: string | null;
  /**
   * The pot detail's fact: _Pour juin, il faudrait 230 € par mois_ (with
   * _Changer l’épargne_), or, the target month passed, _Objectif de juin
   * dépassé de 120 €_ / _Il manquait 300 € en juin_. No judgement, no color.
   */
  fact: { kind: "needed" | "over" | "short"; text: string } | null;
  /** The tile's custom action (and the web detail's link) to its pending transfer. */
  pendingAction: string | null;
  /** One focus stop: _Poche Voyage, 1800 euros, objectif 3000 euros en juin, …_ */
  spoken: string;
};

/**
 * A pot on Comptes and its detail's figures (`pace` from `potTargetPace`).
 * `opts.current` is the current budget month (`budgetMonthOf(today, rules)`),
 * as for `loanRowView`: it decides when a month drops its year.
 */
export function potTileView(
  pot: PotWithBalance,
  pace: PotPace,
  accountName: string,
  opts: { current: MonthKey },
): PotTileView {
  const ref = opts.current;
  const available = Math.max(0, pot.balance - pot.owedBack);
  const owed = Math.max(0, pot.owedBack);
  const balance = formatMoney(pot.balance, MONEY_ALWAYS);
  const target = pace.targetAmount;
  // A set-aside pot reads as any pot: _objectif juillet_ (Q6; _prélevé_ is
  // for bills). It still has no projection toward its month.
  const setAside = pace.fromBill !== null;
  const reached = target !== null && available >= target;

  const bar =
    target === null
      ? null
      : (() => {
          const fill = Math.min(available, target);
          return {
            fill,
            owed: Math.min(owed, target - fill),
            track: target,
          };
        })();

  let targetDetail: string | null = null;
  let spokenTarget = "";
  if (target !== null) {
    const month =
      pace.targetMonth === null ? null : monthText(pace.targetMonth, ref);
    const suffix = month === null ? "" : ` (objectif ${month})`;
    targetDetail = `sur ${formatMoney(target)}${suffix}`;
    spokenTarget =
      month === null
        ? `, objectif ${spokenMoney(target)}`
        : `, objectif ${spokenMoney(target)} en ${month}`;
  }

  let projection: PotTileView["projection"] = null;
  let spokenProjection = "";
  if (reached) {
    projection = { text: "Objectif atteint", tone: "ink" };
    spokenProjection = ". Objectif atteint";
  } else if (pace.monthly > 0) {
    let text = perMonth(pace.monthly);
    spokenProjection = `, ${spokenPerMonth(pace.monthly)}`;
    if (!setAside && pace.targetMonth !== null) {
      const month = monthText(pace.targetMonth, ref);
      if (pace.reachedIn !== null && pace.reachedIn < pace.targetMonth) {
        const when = monthText(pace.reachedIn, ref);
        text += `, à ce rythme objectif atteint en ${when}`;
        spokenProjection += `, à ce rythme objectif atteint en ${when}`;
      } else if (pace.projectedAtTarget !== null) {
        text += `, à ce rythme ${formatMoney(pace.projectedAtTarget)} en ${month}`;
        spokenProjection += `, à ce rythme ${spokenMoney(pace.projectedAtTarget)} en ${month}`;
      }
    }
    projection = { text, tone: "pencil" };
  }

  let fact: PotTileView["fact"] = null;
  if (target !== null && pace.targetMonth !== null) {
    const month = monthText(pace.targetMonth, ref);
    if (pace.neededMonthly !== null) {
      fact = {
        kind: "needed",
        text: `Pour ${month}, il faudrait ${perMonth(pace.neededMonthly)}`,
      };
    } else if (pace.projectedAtTarget === null && !setAside) {
      // The target month passed: say by how much, as a fact.
      const gap = available - target;
      if (gap > 0) {
        fact = {
          kind: "over",
          text: `Objectif ${withDe(month)} dépassé de ${formatMoney(gap)}`,
        };
      } else if (gap < 0) {
        fact = {
          kind: "short",
          text: `Il manquait ${formatMoney(-gap)} en ${month}`,
        };
      }
    }
  }

  const pending = owed > 0 ? `${formatMoney(owed)} à reprendre` : null;
  const spokenPending = owed > 0 ? ` ${spokenMoney(owed)} à reprendre.` : "";

  return {
    name: pot.name,
    account: accountName,
    balance,
    available,
    availableText: formatMoney(available, MONEY_ALWAYS),
    empty: available <= 0,
    bar,
    target: targetDetail === null ? null : `${balance} ${targetDetail}`,
    targetDetail,
    projection,
    pending,
    owedNote: pending === null ? null : `dont ${pending}`,
    fact,
    pendingAction: owed > 0 ? ACCOUNTS_COPY.viewPending : null,
    spoken: `Poche ${pot.name}, ${spokenMoney(pot.balance)}${spokenTarget}${spokenProjection}.${spokenPending}`,
  };
}

// ---- account row ----

export type AccountRowView = {
  name: string;
  /**
   * _Compte courant, par défaut_, _Compte épargne, 3 poches_; _Archivé_. The
   * type is left out when it is the name (S8): _par défaut_, or null (no
   * meta line) for _Espèces_ alone.
   */
  meta: string | null;
  /** Ink, cents always, − only below zero: _1 482,35 €_, _−32,10 €_. */
  balance: string;
  /** _Compte courant, compte par défaut, solde 1482 euros 35._ */
  spoken: string;
};

/** An account in Comptes' list (loans use `loanRowView`). */
export function accountRowView(
  account: AccountWithBalance,
  ctx: { isDefault: boolean; potCount: number },
): AccountRowView {
  const type = ACCOUNT_KIND_LABELS[account.kind];
  const pots =
    account.kind === "savings" && ctx.potCount > 0
      ? plural(ctx.potCount, "poche", "poches")
      : null;
  const archived = account.archivedAt !== null;

  const sameAsName =
    type.toLocaleLowerCase("fr-FR") ===
    account.name.trim().toLocaleLowerCase("fr-FR");
  const metaParts = sameAsName ? [] : [type];
  if (ctx.isDefault) metaParts.push("par défaut");
  if (pots) metaParts.push(pots);

  const spokenParts = [account.name];
  if (ctx.isDefault) spokenParts.push("compte par défaut");
  else if (!sameAsName) spokenParts.push(type.toLocaleLowerCase("fr-FR"));
  if (pots) spokenParts.push(pots);
  spokenParts.push(`solde ${spokenMoney(account.balance)}`);
  if (archived) spokenParts.push("archivé");

  return {
    name: account.name,
    meta: archived
      ? ACCOUNTS_COPY.archived
      : metaParts.length > 0
        ? metaParts.join(", ")
        : null,
    balance: formatMoney(account.balance, MONEY_ALWAYS),
    spoken: `${spokenParts.join(", ")}.`,
  };
}

/** _Vérifié le 10 déc._ under a detail's balance; null when never checked. */
export function checkedNote(checkedOn: IsoDate | null): string | null {
  return checkedOn === null ? null : `Vérifié le ${formatDayMonth(checkedOn)}`;
}

// ---- loan row and loan detail ----

export type LoanRowView = {
  name: string;
  /** _216 € par mois_; null without a line. The end month is on the count line (A4). */
  meta: string | null;
  /** _Reste à payer_, above the amount. */
  remainingLabel: string;
  /** A real balance, ink, unsigned: _3 240,00 €_. */
  remaining: string;
  /** Payments made ÷ total; full when paid off; null when the start is unknown. */
  bar: { made: number; total: number } | null;
  /** _Encore 15 paiements, jusqu’en mars 2028_, _Encore 1 paiement, …_; _Remboursé_. */
  count: string | null;
  /** The detail: _Mensualité_ _216 € le 10_, _Fin_ _Mars 2028_, _Restants_ _15 paiements_. */
  rows: { label: string; value: string }[];
  /** _Au rythme actuel, le prêt finirait en mai 2028._ when it ends more than a month off. */
  mismatch: string | null;
  /** _Prêt auto, reste à payer 3240 euros, 216 euros par mois, encore 15 paiements, jusqu’en mars 2028._ */
  spoken: string;
};

/**
 * A loan in Comptes and its detail (`progress` from `loanProgress`).
 * `_current`, the current budget month, is no longer read: since A4 the end
 * month always says its year (_jusqu’en mars 2028_) and the meta no longer
 * says _dernier paiement en mars_. Kept so both apps' calls stay as they are.
 */
export function loanRowView(
  loan: AccountWithBalance,
  progress: LoanProgress,
  _current: MonthKey,
): LoanRowView {
  const { payment, endMonth, made, total, remainingPayments, paidOff } =
    progress;

  // The meta is the payment alone: the count line carries the end month
  // (A4), so _fin en mars 2028_ would read twice.
  const meta = payment === null ? null : perMonth(payment);
  const spokenMeta =
    payment === null ? null : `${spokenMoney(payment)} par mois`;

  // What's left, as _Reste à payer_ and the detail's _Restants_ (A4), with
  // or without a known start: _Encore 15 paiements, jusqu’en mars 2028_.
  let count: string | null = null;
  if (paidOff) count = ACCOUNTS_COPY.paidOff;
  else if (remainingPayments !== null) {
    const left = `Encore ${remainingPayments} ${remainingPayments < 2 ? "paiement" : "paiements"}`;
    count =
      endMonth === null
        ? left
        : `${left}, jusqu’en ${formatMonth(endMonth, "long")}`;
  }

  const bar = paidOff
    ? { made: total ?? 1, total: total ?? 1 }
    : made !== null && total !== null
      ? { made, total }
      : null;

  const rows: LoanRowView["rows"] = [];
  if (payment !== null) {
    rows.push({
      label: "Mensualité",
      value:
        progress.dueDay === null
          ? formatMoney(payment)
          : `${formatMoney(payment)} ${dayLabel(progress.dueDay)}`,
    });
  }
  if (endMonth !== null) {
    rows.push({
      label: "Fin",
      value: capitalize(formatMonth(endMonth, "long")),
    });
  }
  if (!paidOff && remainingPayments !== null) {
    rows.push({
      label: "Restants",
      value: plural(remainingPayments, "paiement", "paiements"),
    });
  }

  const mismatch =
    !paidOff &&
    endMonth !== null &&
    progress.projectedEnd !== null &&
    Math.abs(monthsBetween(endMonth, progress.projectedEnd)) > 1
      ? `Au rythme actuel, le prêt finirait en ${formatMonth(progress.projectedEnd, "long")}.`
      : null;

  const remainingSpoken = `${ACCOUNTS_COPY.remaining.toLocaleLowerCase("fr-FR")} ${spokenMoney(loan.balance, { sign: "none" })}`;
  const spokenParts = [loan.name, remainingSpoken];
  if (spokenMeta) spokenParts.push(spokenMeta);
  if (count)
    spokenParts.push(
      paidOff ? "remboursé" : count.charAt(0).toLowerCase() + count.slice(1),
    );

  return {
    name: loan.name,
    meta,
    remainingLabel: ACCOUNTS_COPY.remaining,
    remaining: formatMoney(loan.balance, { sign: "none", centsMode: "always" }),
    bar,
    count,
    rows,
    mismatch,
    spoken: `${spokenParts.join(", ")}.`,
  };
}

// ---- instalment progress ----

export type InstalmentSegment = {
  month: MonthKey;
  amount: Cents;
  /** paid: the group accent, solid; toPay: hatched pencil. */
  state: "paid" | "toPay";
  /** The next payment, due this budget month and not settled: 1.5dp dashed outline. */
  due: boolean;
};

export type InstalmentView = {
  /** Full: _Ordinateur : 2 paiements sur 4_; compact (Plan row meta): _2 paiements sur 4_. */
  title: string;
  /** One segment per payment up to 12, continuous above; null in compact. */
  bar:
    | { kind: "segments"; segments: InstalmentSegment[] }
    | { kind: "continuous"; made: number; count: number }
    | null;
  /** Real, ink, cents always: _Déjà payé 600,00 €_. */
  paid: string;
  /** Planned, pencil: _Reste à payer 600 €_; null when finished. */
  toPay: string | null;
  /** _Dernier paiement en février_; finished: _Terminé en février_. */
  last: string;
  finished: boolean;
  /** _Ordinateur, 2 paiements sur 4, déjà payé 600 euros, reste à payer 600 euros prévus, dernier paiement en février._ */
  spoken: string;
};

/**
 * A _paiement en plusieurs fois_ (`progress` from `instalmentProgress`).
 * `opts.current` is the current budget month (`budgetMonthOf(today, rules)`),
 * not the calendar one nor the month on screen: it places the dashed outline
 * and drops the year of months less than 12 months away.
 */
export function instalmentView(
  progress: InstalmentProgress,
  lineName: string,
  mode: "full" | "compact",
  opts: { current?: MonthKey } = {},
): InstalmentView {
  const current = opts.current ?? null;
  const ref = current ?? progress.payments[0]?.month ?? progress.lastMonth;
  const count = paymentsOf(progress.made, progress.count);
  const finished = progress.made >= progress.count;
  const lastMonth = monthText(progress.lastMonth, ref);
  const last = finished
    ? `Terminé en ${lastMonth}`
    : `Dernier paiement en ${lastMonth}`;

  let bar: InstalmentView["bar"] = null;
  if (mode === "full") {
    if (progress.count <= 12) {
      const next = progress.payments.find((p) => !p.settled);
      bar = {
        kind: "segments",
        segments: progress.payments.map((p) => ({
          month: p.month,
          amount: p.amount,
          state: p.settled ? "paid" : "toPay",
          due: p === next && p.month === current,
        })),
      };
    } else {
      bar = { kind: "continuous", made: progress.made, count: progress.count };
    }
  }

  const toPay = finished
    ? null
    : `Reste à payer ${formatMoney(progress.toPay)}`;
  const spokenToPay = finished
    ? ""
    : `, reste à payer ${spokenMoney(progress.toPay, { planned: true })}`;

  return {
    title: mode === "full" ? `${lineName}${NBSP}: ${count}` : count,
    bar,
    paid: `Déjà payé ${formatMoney(progress.paid, MONEY_ALWAYS)}`,
    toPay,
    last,
    finished,
    spoken: `${lineName}, ${count}, déjà payé ${spokenMoney(progress.paid)}${spokenToPay}, ${last.charAt(0).toLocaleLowerCase("fr-FR")}${last.slice(1)}.`,
  };
}

export type InstalmentPreviewRequest = {
  total: Cents;
  count?: number;
  payments?: Cents[];
  firstMonth: MonthKey;
};

/**
 * The instalment form's preview (pencil): _4 paiements de 300 €, de novembre
 * 2026 à février 2027_; _4 paiements : 3 de 225 € puis 224,99 €, de janvier
 * à avril 2027_. Null when the form can't be saved as typed (no count or
 * payments, or a split the ceil rule can't honour).
 */
export function instalmentPreview(
  request: InstalmentPreviewRequest,
): string | null {
  let payments: Cents[];
  if (request.payments !== undefined) {
    payments = request.payments;
  } else if (request.count !== undefined) {
    try {
      payments = instalmentSchedule(request.total, request.count);
    } catch {
      return null;
    }
  } else {
    return null;
  }
  const n = payments.length;
  const first = payments[0];
  const lastAmount = payments[n - 1];
  if (n < 2 || first === undefined || lastAmount === undefined) return null;
  const range = monthRange(
    request.firstMonth,
    addMonths(request.firstMonth, n - 1),
  );
  const head = payments.slice(0, -1);
  if (payments.every((p) => p === first)) {
    return `${n} paiements de ${formatMoney(first)}, ${range}`;
  }
  if (head.every((p) => p === first)) {
    return `${n} paiements${NBSP}: ${n - 1} de ${formatMoney(first)} puis ${formatMoney(lastAmount)}, ${range}`;
  }
  return `${n} paiements, ${range}`;
}

// ---- pending transfers ----

/** Account names that are a type's name read with their article. */
const ARTICLED: Record<string, { to: string; from: string }> = {
  "compte courant": { to: "le compte courant", from: "du compte courant" },
  "compte épargne": { to: "le compte épargne", from: "du compte épargne" },
  "carte titres-restaurant": {
    to: "la carte titres-restaurant",
    from: "de la carte titres-restaurant",
  },
  espèces: { to: "les espèces", from: "des espèces" },
};

/** An account in running text: _le compte courant_ / _du compte courant_, else its name as it is. */
export function accountPhrase(name: string): { to: string; from: string } {
  const known = ARTICLED[name.trim().toLocaleLowerCase("fr-FR")];
  return known ?? { to: name, from: withDe(name) };
}

export type PendingRowView = {
  /** _Virement à faire_: the detail's title and the spoken label's start. */
  title: string;
  /**
   * The row's title, its direction (owner round 2, item 9): _Poche Voyage
   * vers Compte courant_, _Compte courant vers Poche Voyage_ (the account's
   * name as it is).
   */
  heading: string;
  /**
   * Why and since when, the row's third line: _Pour Restaurant, payé avec la
   * poche · depuis le 1er déc._, _Reste de novembre, mis de côté à la clôture
   * · depuis le 5 déc._, _Pour couvrir novembre · depuis le 5 déc._
   */
  why: string;
  /** The detail's direction: _De la poche Voyage vers le compte courant_, _Du compte courant vers la poche Voyage_. */
  direction: string;
  /** _Depuis le 1er déc._ */
  age: string;
  /** Pencil, planned: _180 €_. */
  amount: string;
  /** The detail's origin: _Créé par la clôture de novembre_, or the expense's name. */
  origin: string | null;
  /** _Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Restaurant, depuis le 1er décembre._ */
  spoken: string;
  /** The button, its own focus stop and a custom action. */
  doneLabel: string;
  /** _Ignorer_: the row's other button and custom action (and Android's swipe). */
  ignoreLabel: string;
  /** Snackbar after _C’est fait_ (with _Annuler_). */
  doneMessage: string;
  /** Snackbar after the detail's _Supprimer_ (with _Annuler_). */
  deletedMessage: string;
  /**
   * Snackbar after _Ignorer_ (with _Annuler_), what it leaves: _Virement
   * ignoré. Restaurant compte dans novembre._, _… Les 126,40 € restent sur le
   * compte courant._, _… La poche Voyage garde ses 50 €._
   */
  ignoredMessage: string;
  /** The detail's note before deleting a pot payment's transfer: _La dépense comptera dans le budget de décembre._ */
  deleteNote: string | null;
};

/** 09-content § Pending transfer row: _Virement ignoré._ leads each dismiss snackbar. */
const IGNORED = "Virement ignoré.";

/** 09-content: an expense with no line. */
const UNPLANNED = "Hors plan";

/**
 * What a pending row's why and its dismiss snackbar call the pot-paid
 * expense (owner round 2, item 9): its name, else its description, else its
 * line's name; null when it has none (or isn't on hand).
 */
export function pendingExpenseName(
  tx: { name?: string | null; description?: string | null } | null | undefined,
  lineName: string | null,
): string | null {
  if (!tx) return null;
  return tx.name || tx.description || lineName || null;
}

/**
 * A _virement à faire_. `names.pot` is the pot on either side, `names.account`
 * the account on the other side (a `potRepay`'s paying account, a leftover's
 * current account); `names.expense` the pot-paid expense, for its detail;
 * `names.forExpense` its `pendingExpenseName`, for the row's why and the
 * dismiss snackbar. `current` is the current budget month, as for
 * `loanRowView`.
 *
 * A `potRepay` with no `forExpense` drops _Pour …_ (the why is its age) and
 * its snackbar says _Hors plan_; a transfer with no `sourceMonth` says only
 * its age.
 */
export function pendingRowView(
  p: PendingTransfer,
  names: {
    pot: string;
    account: string;
    expense?: string | null;
    forExpense?: string | null;
  },
  current: MonthKey,
): PendingRowView {
  const ref = current;
  const account = accountPhrase(names.account);
  const pot = `la poche ${names.pot}`;
  const outOfPot = p.fromPotId !== null || p.toPotId === null;
  const direction = outOfPot
    ? `De ${pot} vers ${account.to}`
    : capitalize(`${account.from} vers ${pot}`);
  const heading = outOfPot
    ? `Poche ${names.pot} vers ${names.account}`
    : `${names.account} vers Poche ${names.pot}`;
  const created = parisDate(p.createdAt);
  const month = p.sourceMonth === null ? null : monthText(p.sourceMonth, ref);
  const amount = formatMoney(p.amount);
  const expense = names.forExpense || null;

  let origin: string | null = null;
  let deleteNote: string | null = null;
  /** The why, lower case (capitalized on the row). */
  let reason: string | null = null;
  /** The why as spoken, after a comma: a pot payment says only _pour Restaurant_. */
  let spokenReason: string | null = null;
  let ignoredMessage = IGNORED;
  if (p.kind === "potRepay") {
    origin = names.expense ?? null;
    if (expense !== null) {
      reason = `pour ${expense}, payé avec la poche`;
      spokenReason = `pour ${expense}`;
    }
    if (month !== null) {
      deleteNote = `La dépense comptera dans le budget ${withDe(month)}.`;
      ignoredMessage = `${IGNORED} ${expense ?? UNPLANNED} compte dans ${month}.`;
    }
  } else {
    if (month !== null) {
      origin = `Créé par la clôture ${withDe(month)}`;
      reason =
        p.kind === "leftoverToPot"
          ? `reste ${withDe(month)}, mis de côté à la clôture`
          : `pour couvrir ${month}`;
      spokenReason = reason;
    }
    ignoredMessage =
      p.kind === "leftoverToPot"
        ? `${IGNORED} Les ${amount} restent sur ${account.to}.`
        : `${IGNORED} La poche ${names.pot} garde ses ${amount}.`;
  }
  const since = `depuis le ${formatDayMonth(created)}`;
  const lower = (s: string) =>
    `${s.charAt(0).toLocaleLowerCase("fr-FR")}${s.slice(1)}`;

  return {
    title: ACCOUNTS_COPY.pendingTitle,
    heading,
    why: capitalize(reason === null ? since : `${reason} · ${since}`),
    direction,
    age: capitalize(since),
    amount,
    origin,
    spoken: `${ACCOUNTS_COPY.pendingTitle}, ${spokenMoney(p.amount, { planned: true })}, ${lower(direction)}, ${spokenReason === null ? "" : `${spokenReason}, `}depuis le ${spokenDay(created)}.`,
    doneLabel: ACCOUNTS_COPY.done,
    ignoreLabel: ACCOUNTS_COPY.ignore,
    doneMessage: ACCOUNTS_COPY.doneMessage,
    deletedMessage: ACCOUNTS_COPY.deletedMessage,
    ignoredMessage,
    deleteNote,
  };
}

export type ComptesBadge = {
  /** Live undone pending transfers. */
  count: number;
  /** The badge's text: _1_ … _9_, _9+_; null hides it. */
  label: string | null;
  /** Comptes' accessible name with the badge: _Comptes, 2 virements à faire_. */
  spoken: string | null;
};

/** The badge on Comptes (dock, rail, sidebar): the virements à faire. */
export function comptesBadge(pending: PendingTransfer[]): ComptesBadge {
  const count = pending.filter(isLive).length;
  if (count === 0) return { count, label: null, spoken: null };
  return {
    count,
    label: count > 9 ? "9+" : String(count),
    spoken: `${ACCOUNTS_COPY.title}, ${plural(count, "virement à faire", "virements à faire")}`,
  };
}

/**
 * The live undone pending transfers as one key: Home's pending-transfers
 * banner, closed with ✕, stays hidden until this key changes (home.md
 * § Banners: _until the state changes_).
 */
export function pendingTransfersKey(pending: PendingTransfer[]): string {
  return pending
    .filter(isLive)
    .map((p) => `${p.id}:${p.amount}`)
    .sort()
    .join(",");
}

// ---- paying from a pot ----

export type PotPaymentLine = {
  text: string;
  /** pencil: _180 € à reprendre de la poche Voyage_; info: the shortfall, `onSurfaceVariant`, not an error. */
  tone: "pencil" | "info";
  spoken: string;
};

/**
 * The line under Add's amount (and the _Valider_ sheet's) with a pot chosen:
 * `covered` is `spendFromPot(available, amount)`. Null with no amount yet.
 */
export function potPaymentLine(
  covered: { fromPot: Cents; fromBudget: Cents },
  potName: string,
  available: Cents,
): PotPaymentLine | null {
  if (covered.fromBudget > 0) {
    const has = Math.max(0, available);
    return {
      text: `La poche ${potName} contient ${formatMoney(has, MONEY_ALWAYS)}. Les ${formatMoney(covered.fromBudget, MONEY_ALWAYS)} restants comptent dans ce mois.`,
      tone: "info",
      spoken: `La poche ${potName} contient ${spokenMoney(has)}. Les ${spokenMoney(covered.fromBudget)} restants comptent dans ce mois.`,
    };
  }
  if (covered.fromPot > 0) {
    return {
      text: `${formatMoney(covered.fromPot)} à reprendre de la poche ${potName}`,
      tone: "pencil",
      spoken: `${spokenMoney(covered.fromPot)} à reprendre de la poche ${potName}`,
    };
  }
  return null;
}

/** A transfer out of a pot, or a pending amount, above what it has: the inline error. */
export function potOverdrawnError(potName: string, available: Cents): string {
  return `La poche ${potName} contient ${formatMoney(Math.max(0, available), MONEY_ALWAYS)}.`;
}

// ---- set-aside ----

export type SetAsideSummaryRequest = Pick<
  SetAsideRequest,
  | "billName"
  | "billAmount"
  | "billMonth"
  | "monthlyAmount"
  | "fromMonth"
  | "pot"
>;

/**
 * The set-aside form's summary: _Pocket crée :_ the bill (_la charge
 * Assurance auto, 350 € en juillet, payée par la poche ;_), the savings line
 * (named after the pot) and, when it is new, the pot.
 */
export function setAsideSummary(
  request: SetAsideSummaryRequest,
  potName: string,
): { title: string; lines: string[] } {
  const month = monthText(request.billMonth, request.fromMonth);
  const newPot = "newPot" in request.pot;
  const end = (last: boolean) => (last ? "." : `${NARROW_NBSP};`);
  const lines = [
    `la dépense ${request.billName}, ${formatMoney(request.billAmount)} en ${month}, payée par la poche${end(false)}`,
    `la ligne d’épargne ${potName}, ${perMonth(request.monthlyAmount)}${end(!newPot)}`,
  ];
  if (newPot) lines.push(`la poche ${potName}${end(true)}`);
  return { title: `Pocket crée${NBSP}:`, lines };
}

/** _Pour être prêt en juillet : 50 € par mois pendant 7 mois_; null when a full cycle fits. */
export function setAsideCatchUpText(
  proposal: SetAsideProposal,
  billMonth: MonthKey,
): string | null {
  if (proposal.catchUp === null) return null;
  const [, m] = parseMonthKey(billMonth);
  const { months, monthly } = proposal.catchUp;
  return `Pour être prêt en ${monthName(m, "long")}${NBSP}: ${perMonth(monthly)} pendant ${months} mois`;
}

// ---- correct balance ----

export type CorrectPreview = {
  /** typed − current: the adjustment to write; 0 saves only _Vérifié le_. */
  gap: Cents;
  /** _Ajustement de −12,40 €_ (live, under the field); null when the same. */
  adjustment: string | null;
  /** _Corriger le solde_, or _C’est le même solde_ when nothing changes. */
  button: string;
  /** _Ne compte pas dans le budget._ (pencil). */
  helper: string;
};

/** The correct-balance sheet as the owner types the bank's figure. */
export function correctPreview(current: Cents, typed: Cents): CorrectPreview {
  const gap = typed - current;
  return {
    gap,
    adjustment:
      gap === 0
        ? null
        : `Ajustement de ${formatMoney(gap, { sign: "ledger", centsMode: "always" })}`,
    button: gap === 0 ? ACCOUNTS_COPY.sameBalance : ACCOUNTS_COPY.correct.title,
    helper: ACCOUNTS_COPY.notInBudget,
  };
}

/** Snackbar: _Solde corrigé : ajustement de −12,40 €_ (with _Annuler_). */
export function correctedMessage(gap: Cents): string {
  return `Solde corrigé${NBSP}: ajustement de ${formatMoney(gap, { sign: "ledger", centsMode: "always" })}`;
}

/**
 * A pot nested under its account (pocket-components § Account row, Nested
 * pots), its one focus stop: the tile's label with its account after the
 * name, _Poche Voyage, dans Livret A, 1800 euros, …_.
 */
export function nestedPotSpoken(view: PotTileView): string {
  const head = `Poche ${view.name}`;
  if (!view.account) return view.spoken;
  const rest = view.spoken.startsWith(head)
    ? view.spoken.slice(head.length)
    : `, ${view.spoken}`;
  return `${head}, dans ${view.account}${rest}`;
}

/** _Non attribué, 203 euros 32._: what an account holds outside its pots. */
export function unassignedSpoken(amount: Cents): string {
  return `${ACCOUNTS_COPY.unassigned}, ${spokenMoney(amount)}.`;
}
