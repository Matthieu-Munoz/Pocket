// The wording of a month close and of the months ahead, once for both apps
// (Phase 5, lane close-shared): the close's steps and snackbar, a closed
// month's close date and late-change note, the projection chips, the year grid's
// column headers, a closed month's planned amounts, and which month Home's
// banner asks to close. Every string comes from docs/design/09-content.md
// (§ Month close, § Months, sync, ahead, grid, § Month close and moving
// money, § Screen copy), in French typography. Pure: no clock, no React.
//
// Rules the book leaves implicit, settled here:
// - Amounts in these sentences drop `,00` (_30 € reportés_, _−12 €_), as in
//   every example; the close snackbar keeps its cents (_126,40 €_ is the
//   transfer to make, a real amount).
// - A date in running text is long (_le 4 décembre_), as month-close.md's
//   screen string; the plan's _4 déc._ is the compact row form.
// - Every "next month" is the month after the closed one: that is where
//   rollovers, a kept leftover and a short pot's rest go.
import type { Milestone, YearGridColumn } from "../api/ahead";
import type { Line } from "../domain/lines";
import type {
  MonthClose,
  MonthSnapshot,
  ReplacedOverride,
} from "../domain/months";
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  POCKET_TIME_ZONE,
  parseIsoDate,
  parseMonthKey,
  todayIn,
} from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { type CalendarContext, monthOverAfter } from "../engine/account-months";
import { addMonths, type MonthStartRule } from "../engine/calendar";
import { capitalize, formatDayMonth, monthName } from "../format/dates";
import { formatMoney, NARROW_NBSP, NBSP, spokenMoney } from "../format/money";
import { dayOrdinal, plural } from "../format/words";
import { accountPhrase } from "./accounts";
import { openingLabelOf } from "./first-month";
import { overTag } from "./overspend";
import { usualMeta, withDe } from "./schedule";

/**
 * The close's fixed strings (09-content § Month close, § Screen copy), once
 * for web and Android (wave 5d, decision 7).
 */
export const CLOSE_COPY = {
  nothingToCarry: "Rien à reporter.",
  noChoice: "Choisis quoi faire du reste",
  closed: "clôturé",
  toClose: "à clôturer",
  current: "en cours",
  /** The steps' titles (h2), in order. */
  steps: {
    due: "Toujours à valider",
    lines: "Lignes",
    leftover: "Reste du mois",
  },
  /**
   * @deprecated Wave 5d's first sentence, still drawn by both apps until the
   * audit round's wave B moves them to {@link dueBodyText} (C5).
   */
  /** _Hors plan_'s plan in the table and in step 2 (C3). */
  nothingPlanned: "rien de prévu",
  skip: "Pas ce mois-ci",
  validate: "Valider",
  /** The web table's column headers. */
  columns: {
    line: "Ligne",
    real: "Réel",
    planned: "Prévu",
    diff: "Différence",
  },
  kinds: {
    income: "Revenus",
    bill: "Dépenses à date fixe",
    spending: "Dépenses au fil du mois",
    savings: "Épargne",
    unplanned: "Hors plan",
  },
  allLines: "Toutes les lignes",
  /**
   * Before a planned figure where there is no _Prévu_ column (Android, the
   * web table stacked at 200 %): _prévu 150 €_ on a line, _sur 475 €_ on a kind.
   */
  plannedBefore: { line: "prévu", kind: "sur" },
  next: "Continuer",
  asPlanned: "Comme prévu",
  nothingSpent: "Rien dépensé",
  firstMonth: "Inclut ce qui s’est passé avant Pocket.",
  toPot: "Mettre dans une poche",
  coverFromPot: "Couvrir avec une poche",
  toPotConsequence: "Un virement à faire du compte courant vers la poche.",
  fromPotConsequence: "Un virement à faire de la poche vers le compte courant.",
  noPots: "Crée d’abord une poche",
  createPot: "Créer une poche",
  pot: "Poche",
  loading: "Calcul du mois…",
  reopen: "Rouvrir",
  reopenBody:
    "Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.",
  cancel: "Annuler",
  serverDown: "Le serveur ne répond pas. Réessaie dans un moment.",
  retry: "Réessayer",
  seeClose: "Voir la clôture",
  /** Activity's filter: the closed month's operations added or edited after its close (wave 5d, decision 1). */
  afterClose: "Ajoutée après clôture",
} as const;

/** The closed summary's overflow: _Plus d’actions pour novembre_ (09-content: _Plus d’actions pour {nom}_). */
export function closeMenuLabel(month: MonthKey): string {
  return `Plus d’actions pour ${monthOnly(month)}`;
}

/**
 * Step 1's one sentence, what the close does to the items left (owner's
 * decision on the visual hierarchy audit, C5): _Pas encore confirmés. Si tu
 * clôtures sans les valider, ils comptent pour 0 €._; one item: _Pas encore
 * confirmé. Si tu clôtures sans le valider, il compte pour 0 €._
 */
export function dueBodyText(count: number): string {
  const zero = formatMoney(0 as Cents);
  return plural(
    count,
    `Pas encore confirmé. Si tu clôtures sans le valider, il compte pour ${zero}.`,
    `Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour ${zero}.`,
  );
}

/**
 * Closing again after an earlier close's transfer was done (netted, signed
 * cents): _Déjà mis dans la poche Voyage : 126,40 €_; an earlier cover
 * from the pot (negative): _Déjà couvert par la poche Voyage : 150,00 €_;
 * null when nothing moved.
 */
export function alreadySentText(potName: string, amount: Cents): string | null {
  if (amount === 0) return null;
  const money = formatMoney(Math.abs(amount) as Cents, ALWAYS);
  return amount > 0
    ? `Déjà mis dans la poche ${potName}${NBSP}: ${money}`
    : `Déjà couvert par la poche ${potName}${NBSP}: ${money}`;
}

export type Named = { id: Id; name: string };

const ALWAYS = { centsMode: "always" } as const;

/** _novembre_: a month by name only. */
function monthOnly(month: MonthKey): string {
  const [, m] = parseMonthKey(month);
  return monthName(m, "long");
}

/** _4 décembre_, _1er décembre_: a date in running text. */
function longDate(date: IsoDate): string {
  const [, m, d] = parseIsoDate(date);
  return `${dayOrdinal(d)} ${monthName(m, "long")}`;
}

function nextMonthName(closedMonth: MonthKey): string {
  return monthOnly(addMonths(closedMonth, 1));
}

// ---- the close's steps ----

/**
 * Step 3's line under _Reste du mois_: _156,40 € restaient le 4 décembre,
 * moins 30 € reportés sur Cadeaux._; no carry: _156,40 € restaient le 4
 * décembre._; several lines: _… reportés sur 2 lignes._ A totals-only
 * snapshot doesn't know its lines: the carry names the next month instead
 * (_… reportés sur décembre._). `lines` names the snapshot's lines.
 *
 * leftover = leftToSpend − rolloverCarried, so an overspent carry (negative)
 * adds back, worded with 09-content's overspent rollover _[montant] en moins
 * sur [x]_ and unsigned: _…, plus 12,50 € en moins sur Cadeaux._ Unspent and
 * overspent carries are told apart, never netted, so an overspend stays
 * visible: _…, moins 30 € reportés sur Cadeaux, plus 10 € en moins sur
 * Courses._
 */
export function leftoverExplanation(
  snapshot: MonthSnapshot,
  lines: Named[],
): string {
  const head = `${formatMoney(snapshot.leftToSpend)} restaient le ${longDate(snapshot.range.end)}`;
  if (snapshot.rolloverCarried === 0) return `${head}.`;
  const carried = snapshot.lines.filter((l) => l.rolloverCarry !== 0);
  // A totals-only snapshot: one part, named by the next month.
  const groups =
    carried.length === 0
      ? [
          {
            total: snapshot.rolloverCarried,
            target: nextMonthName(snapshot.month),
          },
        ]
      : [
          carried.filter((l) => l.rolloverCarry > 0),
          carried.filter((l) => l.rolloverCarry < 0),
        ]
          .filter((g) => g.length > 0)
          .map((g) => {
            const first = g[0];
            const name =
              g.length === 1 && first
                ? lines.find((l) => l.id === first.lineId)?.name
                : undefined;
            return {
              total: g.reduce((s, l) => s + l.rolloverCarry, 0),
              target:
                g.length > 1
                  ? `${g.length} lignes`
                  : (name ?? nextMonthName(snapshot.month)),
            };
          });
  const parts = groups.map(({ total, target }) => {
    const amount = formatMoney(Math.abs(total));
    return total > 0
      ? `moins ${amount} reportés sur ${target}`
      : `plus ${amount} en moins sur ${target}`;
  });
  return `${head}, ${parts.join(", ")}.`;
}

/**
 * A rollover line at close: _30 € reportés sur décembre_; overspent _12,50 €
 * en moins sur janvier_; null without a carry. `closedMonth` is the month
 * being closed.
 */
export function rolloverCarryText(
  carry: Cents,
  closedMonth: MonthKey,
): string | null {
  if (carry === 0) return null;
  const next = nextMonthName(closedMonth);
  const amount = formatMoney(Math.abs(carry));
  return carry > 0
    ? `${amount} reportés sur ${next}`
    : `${amount} en moins sur ${next}`;
}

/**
 * Step 2 (and the closed summary), a line over its plan (owner round 2,
 * item 7): Home's `+20 €` tag (`overTag`) after _prévu 60 €_ (web: in the
 * _Prévu_ column, after the figure). Bills, spending and savings lines, an
 * overspent rollover line too; never income, where more than planned isn't
 * overspending (its words stay the same calm _de plus que prévu_). Null when
 * nothing is over.
 */
export function closeLineOverTag(
  row: Pick<MonthSnapshot["lines"][number], "kind" | "planned" | "actual">,
): string | null {
  if (row.kind === "income") return null;
  return overTag((row.actual - row.planned) as Cents);
}

export type EquationTerm = {
  /** _Revenus_, _Reporté de novembre_, _Dépenses à date fixe_, …, _Reporté sur décembre_. */
  label: string;
  /** Unsigned: the operator says which way it goes. */
  amount: Cents;
  /** The equation's operator, shown before the amount (U+2212 for minus). */
  sign: "+" | "−";
};

export type CloseEquation = {
  terms: EquationTerm[];
  /** _Reste du mois_: the snapshot's leftover, which the terms add up to. */
  result: Cents;
  /**
   * The list read in its order, the operator spoken (month-close.md
   * § Accessibility): _Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, …,
   * reste du mois 126 euros 40._
   */
  spoken: string;
};

/**
 * The equation that ends the close's table and the closed month's summary
 * (month-close.md § Step 2, § Data; audit C3), all real figures:
 * _Revenus_ (+ _Reporté de [mois]_, what the previous month carried in) −
 * _Dépenses à date fixe_ − _Dépenses au fil du mois_ − _Épargne_ − _Hors plan_ − _Reporté sur
 * [mois]_ (the rollover carries out) = _Reste du mois_. A term whose figure
 * is 0 gets no row and isn't spoken (audit question 2, month-close.md § Step
 * 2: an empty month never reads _− 0,00 €_); the result always shows. A negative carry in, or an
 * overspent carry out, turns its operator around rather than signing its
 * amount. The first month starts with _Sur tes comptes au [jour]_, its
 * opening; `rules` (the budget's) name the day. `month` is the month closed.
 */
export function closeEquation(
  snapshot: MonthSnapshot,
  month: MonthKey,
  rules?: MonthStartRule[],
): CloseEquation {
  const K = CLOSE_COPY.kinds;
  const add = (label: string, cents: number): EquationTerm => ({
    label,
    amount: Math.abs(cents) as Cents,
    sign: cents < 0 ? "−" : "+",
  });
  const sub = (label: string, cents: number): EquationTerm => ({
    label,
    amount: Math.abs(cents) as Cents,
    sign: cents < 0 ? "+" : "−",
  });
  const terms: EquationTerm[] = [
    ...(snapshot.opening === undefined
      ? []
      : [add(openingLabelOf(rules), snapshot.opening)]),
    add(K.income, snapshot.income),
    add(
      `Reporté ${withDe(monthOnly(addMonths(month, -1)))}`,
      snapshot.carriedIn,
    ),
    sub(K.bill, snapshot.bills),
    sub(K.spending, snapshot.spending),
    sub(K.savings, snapshot.savings),
    sub(K.unplanned, snapshot.unplanned),
    sub(`Reporté sur ${nextMonthName(month)}`, snapshot.rolloverCarried),
  ].filter((t) => t.amount !== 0);
  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const spokenTerms = terms.map((t, i) => {
    if (i === 0) {
      const money = spokenMoney(
        (t.sign === "−" ? -t.amount : t.amount) as Cents,
      );
      return `${t.label} ${money}`;
    }
    const op = t.sign === "+" ? "plus" : "moins";
    return `${op} ${lower(t.label)} ${spokenMoney(t.amount)}`;
  });
  const result = `${CLOSE_COPY.steps.leftover} ${spokenMoney(snapshot.leftover)}`;
  return {
    terms,
    result: snapshot.leftover,
    spoken: `${[...spokenTerms, terms.length > 0 ? lower(result) : result].join(", ")}.`,
  };
}

export type SkippedRow = {
  lineId: Id;
  name: string;
  /** What the line plans in a usual month: the override the skip replaced, else its amount. */
  usual: Cents;
  /** _68 € d’habitude_, pencil, beside _Pas ce mois-ci_. */
  meta: string;
};

/**
 * The items left _à valider_ and skipped at close, which stay in step 2's
 * table as rows of their kind, _Pas ce mois-ci_ with their usual amount
 * (month-close.md § Step 2; audit C3). `lineIds`: a closed month's
 * `effects.skippedLineIds` (none for a close made before Phase 5's effects),
 * or an open month's unresolved and skipped items. `replacedOverrides`: the
 * owner's own overrides a skip replaced (`effects.replacedOverrides`), whose
 * amount is the usual one for that month. A line no longer known is left out.
 */
export function skippedRows({
  lineIds,
  lines,
  replacedOverrides,
}: {
  lineIds: readonly Id[];
  lines: readonly Pick<Line, "id" | "name" | "amount">[];
  /** Missing on a close stored before the field existed. */
  replacedOverrides?: readonly ReplacedOverride[];
}): SkippedRow[] {
  const rows: SkippedRow[] = [];
  for (const lineId of lineIds) {
    const line = lines.find((l) => l.id === lineId);
    if (!line) continue;
    const usual =
      (replacedOverrides ?? []).find((o) => o.lineId === lineId)?.amount ??
      line.amount;
    rows.push({ lineId, name: line.name, usual, meta: usualMeta(usual) });
  }
  return rows;
}

/** Step 3's title: _Que faire des 126,40 € ?_, _Comment couvrir ces 150 € ?_, _Rien à reporter._ */
export function leftoverTitle(leftover: Cents): string {
  if (leftover === 0) return CLOSE_COPY.nothingToCarry;
  const amount = formatMoney(Math.abs(leftover));
  return leftover > 0
    ? `Que faire des ${amount}${NARROW_NBSP}?`
    : `Comment couvrir ces ${amount}${NARROW_NBSP}?`;
}

/**
 * Covering a negative leftover with a pot that holds less (owner-approved
 * 10 December): _La poche Voyage couvre 100 €, les 50 € restants sont gardés
 * pour décembre._ `covered` and `rest` are positive cents.
 */
export function partialCoverText(
  potName: string,
  covered: Cents,
  rest: Cents,
  closedMonth: MonthKey,
): string {
  return `La poche ${potName} couvre ${formatMoney(Math.abs(covered))}, les ${formatMoney(Math.abs(rest))} restants sont gardés pour ${nextMonthName(closedMonth)}.`;
}

/**
 * Step 3's pot line, a pot with a target after the leftover moves into it:
 * _Voyage : 1 800,00 € sur 3 000 €_ (1 673,60 € before, + 126,40 €). Its
 * balance after the move (month-close.md step 3), as on the pot tile's
 * target line (accounts.md: pot balance ÷ target), so what it owes back
 * still counts. Null without a target.
 */
export function potAfterMoveText(
  pot: { name: string; balance: number; targetAmount: number | null },
  amount: number,
): string | null {
  if (pot.targetAmount === null) return null;
  const after = (pot.balance + amount) as Cents;
  return `${pot.name}${NBSP}: ${formatMoney(after, { centsMode: "always" })} sur ${formatMoney(pot.targetAmount as Cents)}`;
}

/** Months close in order: _Clôture d’abord octobre._ */
export function closeFirstText(month: MonthKey): string {
  return `Clôture d’abord ${monthOnly(month)}.`;
}

/** Only the latest closed month reopens (owner-approved 10 December): _Rouvre d’abord novembre._ */
export function reopenFirstText(month: MonthKey): string {
  return `Rouvre d’abord ${monthOnly(month)}.`;
}

/**
 * After closing: _Novembre clôturé. Virement à faire : 126,40 €._ when the
 * close created a pending transfer (signed or not, shown unsigned), else
 * _Novembre clôturé_.
 */
export function closeSnackbar(month: MonthKey, transfer: Cents | null): string {
  const head = `${capitalize(monthOnly(month))} clôturé`;
  if (!transfer) return head;
  return `${head}. Virement à faire${NBSP}: ${formatMoney(Math.abs(transfer), ALWAYS)}.`;
}

// ---- a closed month ----

/** _Modifié après clôture : −12 €_ (icon `edit_calendar`); null without a change. */
export function lateChangeNote(amount: Cents | null): string | null {
  if (!amount) return null;
  return `Modifié après clôture${NBSP}: ${formatMoney(amount, { sign: "ledger" })}`;
}

/**
 * A closed month whose own leftover transfer was ignored (owner round 2,
 * item 9: `DELETE` on the pending transfer, its soft delete): the money
 * simply wasn't moved, the month isn't reopened and its figures stand. Its
 * summary keeps the choice and adds _Mis dans la poche Voyage, virement
 * ignoré : l’argent est resté sur le compte courant._ (`leftoverToPot`) or
 * _Couvert par la poche Voyage, virement ignoré : la poche a gardé son
 * argent._ (`coverFromPot`).
 *
 * `transfers` are the stored pending transfers, deleted ones included (both
 * apps already hold them: the bootstrap and the close page read them all).
 * The close's own transfer is its latest leftover transfer created at or
 * after `closedAt`, as the server's close answer reads it; one an earlier
 * close made was removed by the reopen, not ignored. Null when that transfer
 * is waiting, done or restored, when the close was reopened, or when the pot
 * or the account can't be named.
 */
export function ignoredCloseTransferText(
  close: Pick<MonthClose, "month" | "closedAt" | "reopenedAt">,
  transfers: readonly PendingTransfer[],
  names: { pots: readonly Named[]; accounts: readonly Named[] },
): string | null {
  if (close.reopenedAt !== null) return null;
  const at = Date.parse(close.closedAt);
  const own = transfers
    .filter(
      (t) =>
        t.sourceMonth === close.month &&
        (t.kind === "leftoverToPot" || t.kind === "coverFromPot") &&
        Date.parse(t.createdAt) >= at,
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (!own || own.deletedAt === null || own.doneAt !== null) return null;
  const potId = own.kind === "leftoverToPot" ? own.toPotId : own.fromPotId;
  const pot = names.pots.find((p) => p.id === potId);
  if (!pot) return null;
  if (own.kind === "coverFromPot") {
    return `Couvert par la poche ${pot.name}, virement ignoré${NBSP}: la poche a gardé son argent.`;
  }
  const account = names.accounts.find((a) => a.id === own.fromAccountId);
  if (!account) return null;
  return `Mis dans la poche ${pot.name}, virement ignoré${NBSP}: l’argent est resté sur ${accountPhrase(account.name).to}.`;
}

/** _Clôturé le 5 déc._: the day of the close, in Paris time. */
export function closedOnText(close: Pick<MonthClose, "closedAt">): string {
  const day = todayIn(POCKET_TIME_ZONE, new Date(close.closedAt));
  return `Clôturé le ${formatDayMonth(day)}`;
}

/**
 * A line's planned amount in a closed month, from its snapshot (Plan and
 * Home read a closed month this way); null when the snapshot doesn't have
 * the line (it doesn't show). The caller checks the close is live.
 */
export function snapshotPlanned(close: MonthClose, lineId: Id): Cents | null {
  return close.snapshot.lines.find((l) => l.lineId === lineId)?.planned ?? null;
}

/**
 * The month Home's banner asks to close (`bannerFor`'s `monthToClose`): the
 * earliest budget month, from the first one (the first month rule), that is
 * over (`monthOverAfter`: for every active account too) without a live close
 * (none, or reopened). Null when all are closed.
 */
export function monthToClose(
  closes: Pick<MonthClose, "month" | "reopenedAt">[],
  ctx: CalendarContext,
  today: IsoDate,
): MonthKey | null {
  const first = ctx.rules.map((r) => r.fromMonth).sort()[0];
  if (first === undefined) return null;
  const closed = new Set(
    closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
  );
  for (let m = first; monthOverAfter(m, ctx) < today; m = addMonths(m, 1)) {
    if (!closed.has(m)) return m;
  }
  return null;
}

// ---- the months ahead ----

export type MilestoneNames = {
  pots: Named[];
  accounts: Named[];
  /** `planned`: a pot-paid bill's amount in that month, for `potShort`. */
  lines: (Named & { planned?: Cents })[];
};

/**
 * A projection chip or note (09-content § Months, sync, ahead, grid;
 * ahead.md § States): potTarget _Voyage atteint 3 000 €_ (amount = the
 * target); loanEnd _Prêt étudiant terminé_ (a loan account or an instalment
 * line); potPaysBill _Assurance auto payée par la provision_; potShort _La
 * provision ne couvre que 320,87 € d’Assurance auto. Les 29,13 € restants
 * comptent dans juillet._ (amount = the shortfall, the line's `planned` the
 * bill); overPlanned _Le plan dépasse les revenus de 120 €._ (amount = the
 * excess). Null when a name or an amount it needs is missing.
 */
export function milestoneText(
  m: Milestone,
  names: MilestoneNames,
): string | null {
  const find = (list: Named[], id: Id | null) =>
    id === null ? undefined : list.find((x) => x.id === id);
  const line = find(names.lines, m.lineId) as
    | MilestoneNames["lines"][number]
    | undefined;
  switch (m.kind) {
    case "potTarget": {
      const pot = find(names.pots, m.potId);
      if (!pot || m.amount === null) return null;
      return `${pot.name} atteint ${formatMoney(m.amount)}`;
    }
    case "loanEnd": {
      const named = find(names.accounts, m.accountId) ?? line;
      return named ? `${named.name} terminé` : null;
    }
    case "potPaysBill":
      return line ? `${line.name} payée par la provision` : null;
    case "potShort": {
      if (!line || line.planned === undefined || m.amount === null) return null;
      const short = Math.abs(m.amount);
      const covered = Math.max(0, line.planned - short);
      return `La provision ne couvre que ${formatMoney(covered)} ${withDe(line.name)}. Les ${formatMoney(short)} restants comptent dans ${monthOnly(m.month)}.`;
    }
    case "overPlanned":
      if (m.amount === null) return null;
      return `Le plan dépasse les revenus de ${formatMoney(Math.abs(m.amount))}.`;
  }
}

export type YearColumnLabel = {
  /** The header, spoken too: _Novembre, clôturé_, _Décembre, en cours_, _Janvier_. */
  label: string;
  /** The state in words: _clôturé_, _à clôturer_ (also the _Fin du mois_ cell), _en cours_; null for a future month. */
  state: string | null;
};

/** The year grid's column header (ahead.md § Web layout: year grid, § Accessibility). */
export function yearColumnLabel(
  column: Pick<YearGridColumn, "month" | "status">,
): YearColumnLabel {
  const state =
    column.status === "closed"
      ? CLOSE_COPY.closed
      : column.status === "toClose"
        ? CLOSE_COPY.toClose
        : column.status === "current"
          ? CLOSE_COPY.current
          : null;
  const name = capitalize(monthOnly(column.month));
  return { label: state ? `${name}, ${state}` : name, state };
}
