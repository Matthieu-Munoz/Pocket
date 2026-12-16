// What Home shows and says, once for both apps (phase 3, lane home-shared):
// the hero and its states (home.md § States, pocket-components § Hero amount,
// § Summary figures), the breakdown _D’où vient ce chiffre_, line rows (§ Line
// row, § Line progress), upcoming rows (§ Upcoming row), hors plan, the banner
// (home.md § Banners), the snackbars and the move money sheet (§ Move money
// sheet). Every string comes from docs/design/09-content.md, in French
// typography. Pure: no clock, no React; figures come from the engine.
//
// Rules the book leaves implicit, settled here:
// - The hero never names a year: the month switcher above it does
//   (_Marge prévue pour janvier_, _… en novembre_, _gardé pour décembre_).
// - The hero's real figure keeps its cents (`always`); the future margin is
//   planned, so it drops `,00` like every planned amount.
// - _cette semaine_ shows when the week has more than one day left in the
//   month: on its last day it would equal _par jour_.
// - A weekly line leads with this week in the current month only; in a past
//   month (closed or not) it shows the month's final real vs planned.
// - The move button sits on the hero only when it is negative (home.md
//   § States; patterns.md also lists zero, but nothing is short then).
// - A singular count says _1 jour_, _1 dépense_, _1 opération n’a pas pu
//   être envoyée._: the 09-content pattern in the singular.
import type {
  DueItem,
  LeftToSpend,
  LineProgress,
  MonthStatus,
  MonthSummary,
  UnplannedSummary,
} from "../api/months";
import type { Line } from "../domain/lines";
import {
  addDays,
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { addMonths, type MonthStartRule } from "../engine/calendar";
import type { MoveSources } from "../engine/types";
import { capitalize, monthName } from "../format/dates";
import { formatMoney, NARROW_NBSP, NBSP, spokenMoney } from "../format/money";
import { openingLabelOf } from "./first-month";
import { overTag } from "./overspend";
import { withDe } from "./schedule";

// ---- copy ----

/** Home's fixed strings (09-content § Copy library, § Screen copy). */
export const HOME_COPY = {
  heroLabel: "Reste à dépenser",
  leftoverLabel: "Reste du mois",
  marginLabel: "Marge prévue",
  perDay: "par jour",
  thisWeek: "cette semaine",
  sections: {
    lines: "Dépenses au fil du mois",
    upcoming: "À venir ce mois-ci",
    unplanned: "Hors plan",
  },
  weekLabel: "Cette semaine",
  noLines: "Aucune dépense au fil du mois prévue.",
  addLine: "Ajouter une ligne",
  nothingDue: "Tout est passé ce mois-ci",
  emptyTitle: "Prépare ton premier mois",
  start: "Commencer",
  resume: "Reprendre les premiers pas",
  move: "Prendre sur une autre ligne",
  validate: "Valider",
  skip: "Pas ce mois-ci",
  editLine: "Modifier la ligne",
  undo: "Annuler",
  backToToday: "Revenir à ce mois-ci",
  details: "Voir le détail",
  accounts: "Comptes",
  allAccounts: "Voir tous les comptes",
  upcomingNote:
    "Les opérations de ce mois sont déjà prises en compte dans le reste prévu.",
  breakdownTitle: "D’où vient ce chiffre",
  amountRequired: "Indique un montant",
  onlineOnly: "Disponible en ligne",
  serverDown: "Le serveur ne répond pas. Réessaie dans un moment.",
  retry: "Réessayer",
  // The _Valider_ and move-money forms (09-content § Field labels, § Plan
  // and lines: _Montant réel_, _Prévu : [montant]_; glossary: _Compte pour_).
  realAmount: "Montant réel",
  amount: "Montant",
  date: "Date",
  account: "Compte",
  /** _Prévu : 68 €_, in pencil under _Montant réel_. */
  planned: (amount: Cents) => `Prévu${NBSP}: ${formatMoney(amount)}`,
  /** _Compte pour novembre_: a validated item counts for its own month. */
  countsFor: (month: MonthKey) => `Compte pour ${monthOnly(month)}`,
} as const;

const MONEY_ALWAYS = { centsMode: "always" } as const;

/** _janvier_: a month by name only (the hero never names a year). */
function monthOnly(month: MonthKey): string {
  const [, m] = parseMonthKey(month);
  return monthName(m, "long");
}

/** _4 janvier_, _1er janvier_: a date in running text. */
export function dayWords(date: IsoDate): string {
  const [, month, day] = parseIsoDate(date);
  return `${day === 1 ? "1er" : day} ${monthName(month, "long")}`;
}

/** _60_ from _60 euros_: an amount whose unit the sentence already said. */
function bare(cents: Cents): string {
  return spokenMoney(cents).replace(/ euros?$/, "");
}

/** Whether a spoken amount takes the singular (_1 euro_, _1 centime_, _0 euro_). */
function singular(cents: Cents): boolean {
  const abs = Math.abs(cents);
  return abs === 0 || abs === 1 || abs === 100;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

// ---- month kind ----

export type HomeMonthKind = "current" | "pastOpen" | "closed" | "future";

/**
 * Which hero a month gets. A date belongs to its calendar month's budget
 * month or the one before, so a month that isn't current is in the future
 * when it is at least today's calendar month.
 */
export function homeMonthKind(
  month: MonthKey,
  info: { current: boolean; status: MonthStatus },
  today: IsoDate,
): HomeMonthKind {
  if (info.status === "closed") return "closed";
  if (info.current) return "current";
  return month >= today.slice(0, 7) ? "future" : "pastOpen";
}

// ---- the hero ----

/**
 * swipe: ink on the yellow swipe; ink: `pocket.onBrand` on the card; over:
 * `pocket.onBrand` on a hatched swipe (a negative current month, or a past
 * month not closed; round 2, item 7); pencil: planned.
 */
export type HeroLook = "swipe" | "ink" | "over" | "pencil";

export type HeroInput = Pick<
  MonthSummary,
  "month" | "range" | "figures" | "plannedMargin" | "close" | "lateChange"
> & {
  kind: HomeMonthKind;
  /** For the closed status line (_envoyé à la poche Voyage_). */
  pots: { id: Id; name: string }[];
  /**
   * For a negative hero's biggest contributor (M1): the month's lines with
   * how far each is over its plan (`MonthSummary.lines`, in plan order) and
   * hors plan (`MonthSummary.unplanned`), in the summary's own shapes so a
   * caller can spread the summary in.
   */
  lines?: readonly Pick<LineProgress, "lineId" | "over">[];
  /** The lines in the budget month itself, when `lines` shows one in its account's own month. */
  monthLines?: readonly Pick<LineProgress, "lineId" | "over">[];
  unplanned?: Pick<UnplannedSummary, "amount">;
  /**
   * The lines' names. The contributor is named only when these are given:
   * the apps opt in with them in the audit round's wave B, so a caller that
   * spreads the summary today keeps its sentence.
   */
  lineNames?: readonly { id: Id; name: string }[];
};

/**
 * A negative current month's biggest contributor (home.md § States
 * _Negative_, audit M1): the named part of the hero's sentence, a link to
 * Activity filtered on that line, or on hors plan, for the month.
 */
export type HeroContributor = {
  /** The line's id, or hors plan. */
  target: Id | "unplanned";
  /** The sentence before the named part: _114,35 € de plus que le plan ce mois-ci, _. */
  lead: string;
  /** The named part, the link: _dont 900,00 € hors plan_, _dont 20 € de plus que prévu sur Sorties_. */
  text: string;
  /** The link's own focus stop: _dont 900 euros hors plan_. */
  spoken: string;
};

export type SummaryFiguresView = {
  /** _30,21 €_ (label `HOME_COPY.perDay`). */
  perDay: string;
  /** _120,86 €_ (label `HOME_COPY.thisWeek`); null on the week's or month's last day. */
  week: string | null;
  /** One focus stop: _30 euros 21 par jour, 120 euros 86 cette semaine._ */
  spoken: string;
};

export type HeroView = {
  /** An account page's name, over the label (`accountHeroView`). */
  title?: string;
  /** _Reste à dépenser_, _Reste du mois_, _Marge prévue_. */
  label: string;
  amount: Cents;
  /** The figure: _785,65 €_, _−48,00 €_, _582,35 €_. */
  text: string;
  /** swipe: on the yellow swipe; ink: `pocket.onBrand` on the card; over: on the hatched swipe; pencil: planned. */
  look: HeroLook;
  /** Per day and this week; null when hidden (negative, another month). */
  summary: SummaryFiguresView | null;
  /** The state sentence under the figure (zero, negative). */
  sentence: string | null;
  /** Closed month: _Clôturé, envoyé à la poche Voyage_. */
  status: string | null;
  /** Closed month changed since: _Modifié après clôture : −12 €_ (icon `edit_calendar`). */
  lateChange: string | null;
  /** The one text button on the card: _Prendre sur une autre ligne_ (Phase 3). */
  button: "move" | null;
  /** What the move from the hero covers (the shortfall), 0 when not negative. */
  shortfall: Cents;
  /** The button's label: _Reste à dépenser : 785 euros 65, jusqu’au 4 janvier._ */
  spoken: string;
  /** The hero button's hint. */
  hint: string;
  /**
   * The current month's negative hero names its biggest contributor; the
   * sentence then reads `${lead}${text}.`. Null otherwise. `heroView`
   * always sets it; optional only so views written by hand (the apps' tests)
   * still type until the audit round's wave B.
   */
  contributor?: HeroContributor | null;
};

/**
 * The line most over its plan (the first in plan order on a tie), or hors
 * plan when its total is larger; null when nothing is over and nothing is
 * hors plan, or without `lineNames` (the caller hasn't opted in). A line
 * with no name given can't be named, so it isn't a candidate.
 */
export function biggestContributor(
  input: HeroInput,
  lead: string,
  prefix = "dont",
): HeroContributor | null {
  const names = input.lineNames;
  if (names === undefined) return null;
  let top: { lineId: Id; over: Cents; name: string } | null = null;
  for (const line of input.monthLines ?? input.lines ?? []) {
    const name = names.find((n) => n.id === line.lineId)?.name;
    if (name === undefined || line.over <= 0) continue;
    if (top === null || line.over > top.over) top = { ...line, name };
  }
  const unplanned = input.unplanned?.amount ?? 0;
  if (unplanned > 0 && unplanned > (top?.over ?? 0)) {
    return {
      target: "unplanned",
      lead,
      text: `${prefix} ${formatMoney(unplanned, MONEY_ALWAYS)} hors plan`,
      spoken: `${prefix} ${spokenMoney(unplanned)} hors plan`,
    };
  }
  if (top === null) return null;
  return {
    target: top.lineId,
    lead,
    text: `${prefix} ${formatMoney(top.over)} de plus que prévu sur ${top.name}`,
    spoken: `${prefix} ${spokenMoney(top.over)} de plus que prévu sur ${top.name}`,
  };
}

function closedStatus(input: HeroInput): string {
  const close = input.close;
  const choice = close?.leftoverChoice ?? null;
  if (!close || !choice) return "Clôturé";
  if (choice.kind === "carry") {
    return `Clôturé, gardé pour ${monthOnly(addMonths(input.month, 1))}`;
  }
  const pot = input.pots.find((p) => p.id === choice.potId);
  if (!pot) return "Clôturé";
  return close.snapshot.leftover < 0
    ? `Clôturé, couvert par la poche ${pot.name}`
    : `Clôturé, envoyé à la poche ${pot.name}`;
}

/** The hero card for the month shown (home.md § States). */
export function heroView(input: HeroInput): HeroView {
  const { kind, figures } = input;
  const base = {
    summary: null,
    sentence: null,
    status: null,
    lateChange: null,
    button: null,
    shortfall: 0,
    hint: HOME_COPY.details,
    contributor: null,
  };

  if (kind === "future") {
    const amount = input.plannedMargin;
    return {
      ...base,
      label: HOME_COPY.marginLabel,
      amount,
      text: formatMoney(amount),
      look: "pencil",
      spoken: `${HOME_COPY.marginLabel} pour ${monthOnly(input.month)}${NBSP}: ${spokenMoney(amount)}, prévu.`,
    };
  }

  if (kind === "closed") {
    const amount = input.close?.snapshot.leftover ?? figures.leftToSpend;
    const status = closedStatus(input);
    const late =
      input.lateChange !== null && input.lateChange !== 0
        ? input.lateChange
        : null;
    const lateText =
      late === null
        ? null
        : `Modifié après clôture${NBSP}: ${formatMoney(late, { sign: "ledger" })}`;
    const spokenLate =
      late === null
        ? ""
        : ` Modifié après clôture${NBSP}: ${spokenMoney(late, { sign: "ledger" })}.`;
    return {
      ...base,
      label: HOME_COPY.leftoverLabel,
      amount,
      text: formatMoney(amount, MONEY_ALWAYS),
      look: "ink",
      status,
      lateChange: lateText,
      spoken: `${HOME_COPY.leftoverLabel} ${withDe(monthOnly(input.month))}${NBSP}: ${spokenMoney(amount)}. ${status}.${spokenLate}`,
    };
  }

  const amount = figures.leftToSpend;
  const text = formatMoney(amount, MONEY_ALWAYS);
  const over = -amount;

  if (kind === "pastOpen") {
    const name = monthOnly(input.month);
    const sentence =
      amount < 0
        ? `${formatMoney(over)} de plus que le plan en ${name}.`
        : null;
    const spokenSentence =
      amount < 0 ? ` ${spokenMoney(over)} de plus que le plan en ${name}.` : "";
    return {
      ...base,
      label: HOME_COPY.heroLabel,
      amount,
      text,
      look: amount < 0 ? "over" : "ink",
      sentence,
      spoken: `${HOME_COPY.heroLabel} en ${name}${NBSP}: ${spokenMoney(amount)}.${spokenSentence}`,
    };
  }

  // The current month.
  const until = `jusqu’au ${dayWords(input.range.end)}`;
  const label = `${HOME_COPY.heroLabel}${NBSP}: ${spokenMoney(amount)}`;
  if (amount < 0) {
    const head = `${formatMoney(over)} de plus que le plan ce mois-ci`;
    const spokenHead = `${spokenMoney(over)} de plus que le plan ce mois-ci`;
    const contributor = biggestContributor(input, `${head}, `);
    return {
      ...base,
      label: HOME_COPY.heroLabel,
      amount,
      text,
      look: "over",
      sentence: contributor
        ? `${contributor.lead}${contributor.text}.`
        : `${head}.`,
      button: "move",
      shortfall: over,
      spoken: contributor
        ? `${label}. ${spokenHead}, ${contributor.spoken}.`
        : `${label}. ${spokenHead}.`,
      contributor,
    };
  }
  const summary = summaryFigures(figures);
  if (amount === 0) {
    const sentence = `Plus rien à dépenser ${until}.`;
    return {
      ...base,
      label: HOME_COPY.heroLabel,
      amount,
      text,
      look: "ink",
      summary,
      sentence,
      spoken: `${label}. ${sentence}`,
    };
  }
  return {
    ...base,
    label: HOME_COPY.heroLabel,
    amount,
    text,
    look: "swipe",
    summary,
    spoken: `${label}, ${until}.`,
  };
}

/** _par jour_ and _cette semaine_ (pocket-components § Summary figures). */
function summaryFigures(f: LeftToSpend): SummaryFiguresView {
  const showWeek = f.daysLeftInWeek > 1;
  const perDay = formatMoney(f.perDay, MONEY_ALWAYS);
  const week = showWeek ? formatMoney(f.leftThisWeek, MONEY_ALWAYS) : null;
  const spokenWeek = showWeek
    ? `, ${spokenMoney(f.leftThisWeek)} ${HOME_COPY.thisWeek}`
    : "";
  return {
    perDay,
    week,
    spoken: `${spokenMoney(f.perDay)} ${HOME_COPY.perDay}${spokenWeek}.`,
  };
}

// ---- the breakdown ----

export type BreakdownRowKey =
  // An account page's own (`accountBreakdown`).
  | "available"
  | "remaining"
  | "entry"
  | "balance"
  | "transfersIn"
  | "transfersOut"
  | "opening"
  | "income"
  | "carried"
  | "committed"
  | "spent"
  | "beforePocket"
  | "left";

export type BreakdownRow = {
  key: BreakdownRowKey;
  label: string;
  /** Signed as shown: committed and spent are negative. */
  amount: Cents;
  text: string;
  spoken: string;
  /** Where a tap goes: Plan, Activity, the previous month's close summary. */
  target:
    | "plan"
    | "activity"
    | "close"
    | "override"
    | "account"
    | "line"
    | null;
  month?: MonthKey;
  lineId?: Id;
  accountId?: Id;
  subtotal?: boolean;
  detail?: boolean;
  children?: BreakdownRow[];
};

export type BreakdownView = {
  /** Secondary actions on the budget calculation and account recap only. */
  contributor?: HeroContributor;
  move?: Cents;
  accounts?: boolean;
  note?: string;
  title: string;
  rows: BreakdownRow[];
  /** _785,65 € pour 26 jours_; null when per day isn't shown. */
  perDay: string | null;
  /** _4 jours restants cette semaine_; null when this week isn't shown. */
  week: string | null;
};

/**
 * _D’où vient ce chiffre_ for the current month or a past month not closed:
 * Sur tes comptes au [jour] (the first month started from its balances: then
 * Revenus attendus only when not 0), Revenus attendus, Reporté de [mois précédent] (when not 0), Dépenses à date fixe et
 * épargne, Déjà dépensé, Dont avant Pocket (when not 0), Reste à dépenser.
 * `rules` (the budget's) name the opening's day.
 */
export function breakdownRows(
  figures: LeftToSpend,
  month: MonthKey,
  opts: { kind: HomeMonthKind; rules?: MonthStartRule[] },
): BreakdownView {
  const row = (
    key: BreakdownRowKey,
    label: string,
    amount: Cents,
    sign: "ledger" | "negativeOnly",
    target: BreakdownRow["target"],
  ): BreakdownRow => ({
    key,
    label,
    amount,
    text: formatMoney(amount, { sign }),
    spoken: `${label}, ${spokenMoney(amount, { sign })}.`,
    target,
  });

  const rows: BreakdownRow[] = [];
  if (figures.opening !== undefined) {
    rows.push(
      row(
        "opening",
        openingLabelOf(opts.rules),
        figures.opening,
        "negativeOnly",
        "plan",
      ),
    );
  }
  if (figures.opening === undefined || figures.expectedIncome !== 0) {
    rows.push(
      row(
        "income",
        "Revenus attendus",
        figures.expectedIncome,
        "negativeOnly",
        "plan",
      ),
    );
  }
  if (figures.carriedIn !== 0) {
    const previous = monthOnly(addMonths(month, -1));
    rows.push({
      ...row(
        "carried",
        `Reporté ${withDe(previous)}`,
        figures.carriedIn,
        "ledger",
        "close",
      ),
      month: addMonths(month, -1),
    });
  }
  rows.push(
    row(
      "committed",
      "Dépenses à date fixe et épargne",
      -figures.committed,
      "ledger",
      "plan",
    ),
  );
  rows.push(row("spent", "Déjà dépensé", -figures.spent, "ledger", "activity"));
  if (figures.beforePocketSpent !== 0) {
    rows.push(
      row(
        "beforePocket",
        "Dont avant Pocket",
        -figures.beforePocketSpent,
        "ledger",
        "activity",
      ),
    );
  }
  rows.push(
    row("left", HOME_COPY.heroLabel, figures.leftToSpend, "negativeOnly", null),
  );

  const divided = opts.kind === "current" && figures.leftToSpend >= 0;
  const perDay = divided
    ? `${formatMoney(figures.leftToSpend, MONEY_ALWAYS)} pour ${plural(figures.daysLeft, "jour", "jours")}`
    : null;
  const week =
    divided && figures.daysLeftInWeek > 1
      ? `${figures.daysLeftInWeek} jours restants cette semaine`
      : null;
  return { title: HOME_COPY.breakdownTitle, rows, perDay, week };
}

// ---- line rows ----

export type LineProgressContext = {
  /** Only Home leads with room. Activity and Check-in show spending first. */
  home?: boolean;
  kind: HomeMonthKind;
  month: MonthKey;
  /**
   * The budget month the screen shows. A line whose account is in another one
   * says so (owner round 3, design §4): _janvier_ in its meta and its
   * sentence. Left out where the month is said elsewhere.
   */
  shown?: MonthKey;
};

/** _janvier_ when `month` isn't the one the screen shows; null otherwise. */
function otherMonth(
  month: MonthKey,
  shown: MonthKey | undefined,
): string | null {
  return shown === undefined || month === shown ? null : monthOnly(month);
}

export type LineProgressView = {
  /** Primary figure for the current period. The bar still tracks actual spending. */
  remaining?: { text: string; tone: "over" | "calm" };
  name: string;
  /**
   * The trailing figure: real (ink) this week for a weekly line in the
   * current month, the month's otherwise (a past month shows its final
   * figure); _Rien dépensé_ (words, pencil color) when nothing is spent; the
   * planned amount (_155 € prévus_) in a future month.
   */
  trailing: { text: string; kind: "real" | "words" | "planned" };
  /** _sur 60 €_ (pencil) under the trailing figure; null in a future month. */
  plan: string | null;
  /** The `redo` icon after the plan: a positive rollover carry. */
  rollover: boolean;
  /** _Cette semaine_ on a weekly line in the current month only. */
  weekLabel: string | null;
  /** _janvier_: the figures' month, when it isn't the one the screen shows. */
  monthLabel: string | null;
  /** A weekly line's month in the current month: _64,30 € sur 155 € ce mois-ci_ (64,30 € ink, 155 € pencil). */
  monthLine: { spent: string; planned: string; text: string } | null;
  /** _dont 30 € reportés de novembre_, _30 € en moins, reportés de novembre_. */
  carriedNote: string | null;
  /** over: `pocket.over` weight 600, led by the hatch swatch; calm: `onSurfaceVariant`. */
  sentence: { text: string; tone: "over" | "calm" } | null;
  /**
   * `+20 €` before _sur 60 €_ (`overTag`): what the figures beside it are
   * over (a weekly line: its week); null when they aren't. Not spoken.
   */
  overTag: string | null;
  /** The bar's values (the week's for a weekly line in the current month); null in a future month. */
  bar: { spent: Cents; planned: Cents; carried: Cents } | null;
  /** _Prendre sur une autre ligne_ shows: the amount to prefill; null when it doesn't. */
  move: Cents | null;
  /** The row's one sentence. */
  spoken: string;
};

/** A spending line on Home (pocket-components § Line row, § Line progress). */
export function lineProgressView(
  progress: LineProgress,
  line: Pick<Line, "name">,
  ctx: LineProgressContext,
): LineProgressView {
  const { name } = line;
  const monthLabel = otherMonth(ctx.month, ctx.shown);
  const said = monthLabel === null ? name : `${name}, ${monthLabel}`;
  const none = {
    rollover: false,
    weekLabel: null,
    monthLabel,
    monthLine: null,
    carriedNote: null,
    sentence: null,
    overTag: null,
    bar: null,
    move: null,
  };

  if (ctx.kind === "future") {
    return {
      ...none,
      name,
      trailing: {
        text: `${formatMoney(progress.planned)} prévus`,
        kind: "planned",
      },
      plan: null,
      spoken: `${said}, ${spokenMoney(progress.planned, { planned: true })}.`,
    };
  }

  const previous = withDe(monthOnly(addMonths(ctx.month, -1)));
  const carried = progress.carried;
  const carriedNote =
    carried > 0
      ? `dont ${formatMoney(carried)} reportés ${previous}`
      : carried < 0
        ? `${formatMoney(-carried)} en moins, reportés ${previous}`
        : null;
  const spokenCarried =
    carried > 0
      ? `, dont ${bare(carried)} reportés ${previous}`
      : carried < 0
        ? `, ${spokenMoney(-carried)} en moins, reportés ${previous}`
        : "";

  // Only the current month has a _this week_. For a past month the engine's
  // week is the month's last one (clamped to its end), which may hold the
  // next month's spending and isn't loaded whole unless today falls in it;
  // home.md § States: a closed month's lines show the final real vs planned,
  // and a past month not closed drops _cette semaine_ like its hero.
  const week = ctx.kind === "current" ? progress.week : null;
  // The figure the row leads with: the week for a weekly line.
  const lead = week ?? progress;
  const trailing =
    lead.spent === 0
      ? { text: "Rien dépensé", kind: "words" as const }
      : { text: formatMoney(lead.spent, MONEY_ALWAYS), kind: "real" as const };

  const monthOver = progress.spent - progress.planned;
  const room = lead.planned - lead.spent;
  const overAmount = week && week.over > 0 ? week.over : monthOver;
  const current = ctx.home && ctx.kind === "current";
  const exhausted =
    lead.planned === 0 && lead.spent === 0
      ? current && week
        ? "Rien de prévu cette semaine"
        : "Rien de prévu ce mois-ci"
      : "Tout est dépensé";
  let remaining: LineProgressView["remaining"];
  let sentence: LineProgressView["sentence"] = null;
  if (current) {
    remaining =
      room < 0
        ? { text: `${formatMoney(-room)} de dépassement`, tone: "over" }
        : {
            text:
              room === 0
                ? exhausted
                : `${formatMoney(room)} restant${singular(room) ? "" : "s"}`,
            tone: "calm",
          };
    if (week && monthOver < 0 && -monthOver < room) {
      sentence = {
        text: `Il reste ${formatMoney(-monthOver)} pour le mois`,
        tone: "calm",
      };
    } else if (
      week &&
      room >= 0 &&
      (monthOver > 0 || (monthOver === 0 && room > 0))
    ) {
      sentence = {
        text: monthOver
          ? `Budget du mois dépassé de ${formatMoney(monthOver)}`
          : "Budget du mois épuisé",
        tone: "over",
      };
    }
  } else if (week && week.over > 0) {
    sentence = {
      text: `${formatMoney(week.over)} de plus cette semaine`,
      tone: "over",
    };
  } else if (monthOver > 0) {
    sentence = {
      text: `${formatMoney(monthOver)} de plus que prévu`,
      tone: "over",
    };
  } else if (room === 0) {
    sentence = { text: exhausted, tone: "calm" };
  }

  // _80 euros dépensés sur 60 prévus_, _rien dépensé sur 25 euros prévus_;
  // then the carry, then what's left or over.
  const spentPart = (spent: Cents, planned: Cents, verb: boolean) => {
    if (spent === 0)
      return `rien dépensé sur ${spokenMoney(planned, { planned: true })}`;
    const word = verb ? ` dépensé${singular(spent) ? "" : "s"}` : "";
    return `${spokenMoney(spent)}${word} sur ${bare(planned)} prévu${singular(planned) ? "" : "s"}`;
  };
  const tail = (spent: Cents, planned: Cents, overText: string) => {
    if (spent === 0) return "";
    if (spent > planned) return `, ${spokenMoney(spent - planned)} ${overText}`;
    if (spent === planned) return ", tout est dépensé";
    return `, reste ${spokenMoney(planned - spent)}`;
  };

  let spoken: string;
  if (week) {
    const weekPart = `${spentPart(week.spent, week.planned, true)}${tail(week.spent, week.planned, "de plus cette semaine")}`;
    const monthPart = spentPart(progress.spent, progress.planned, false);
    spoken = `${said}, cette semaine ${weekPart}. Ce mois-ci ${monthPart}.`;
  } else if (progress.planned === 0 && progress.spent === 0) {
    spoken = `${said}, rien de prévu ce mois-ci.`;
  } else {
    const head = spentPart(progress.spent, progress.planned, true);
    spoken = `${said}, ${head}${spokenCarried}${tail(progress.spent, progress.planned, "de plus que prévu")}.`;
  }

  if (current && week && sentence) {
    spoken +=
      monthOver < 0
        ? ` Il reste ${spokenMoney(-monthOver)} pour le mois.`
        : monthOver > 0
          ? ` Budget du mois dépassé de ${spokenMoney(monthOver)}.`
          : " Budget du mois épuisé.";
  }
  return {
    name,
    remaining,
    trailing,
    plan: `sur ${formatMoney(lead.planned)}`,
    rollover: !week && carried > 0,
    weekLabel: week ? HOME_COPY.weekLabel : null,
    monthLabel,
    monthLine: week
      ? {
          spent: formatMoney(progress.spent, MONEY_ALWAYS),
          planned: formatMoney(progress.planned),
          text: `${formatMoney(progress.spent, MONEY_ALWAYS)} sur ${formatMoney(progress.planned)} ce mois-ci`,
        }
      : null,
    carriedNote,
    sentence,
    overTag: current ? null : overTag(-room),
    bar: week
      ? { spent: week.spent, planned: week.planned, carried: 0 }
      : {
          spent: progress.spent,
          planned: progress.planned,
          carried: Math.max(0, carried),
        },
    move: overAmount > 0 && ctx.kind !== "closed" ? overAmount : null,
    spoken,
  };
}

/**
 * The line under a Line row's name: _Cette semaine_, _Cette semaine ·
 * janvier_, or _Janvier_ alone where the week isn't said (a monthly line, the
 * wide web row: `week` false). Null when there is nothing to say.
 */
export function lineRowMeta(
  view: Pick<LineProgressView, "weekLabel" | "monthLabel">,
  opts: { week?: boolean } = {},
): string | null {
  const parts = [opts.week === false ? null : view.weekLabel, view.monthLabel];
  const text = parts.filter((p) => p !== null).join(" · ");
  return text === "" ? null : capitalize(text);
}

// ---- upcoming rows ----

export type UpcomingView = {
  name: string;
  /** Planned, pencil: _68 €_. */
  amount: string;
  /** The meta: _Le 12, automatique_, _À valider, aujourd’hui_. */
  meta: string;
  /** The meta before the icon, and after it: the icon follows its word. */
  metaStart: string;
  metaEnd: string;
  icon: "bolt" | "schedule" | null;
  /** The avatar: a dashed ring for an item waiting for _Valider_. */
  ring: "dashed" | "plain";
  /** _Valider_ shows (text button under the amount). */
  validate: boolean;
  validateLabel: string;
  /** _Valider Électricité_: the button's accessible name and TalkBack action. */
  validateSpoken: string;
  /** _Électricité, 68 euros prévus, à valider aujourd’hui._ */
  spoken: string;
};

/**
 * A due or upcoming item in _À venir ce mois-ci_. The relative date is
 * _Aujourd’hui_, _Demain_, then _Le 12_; an item waiting for _Valider_ says
 * _À valider, aujourd’hui_ on its day and _Prévu le 10, à valider_ after it.
 * An item of another month than the one `shown` ends with it: _Prévu le 2, à
 * valider · janvier_.
 */
export function upcomingView(
  item: DueItem,
  line: Pick<Line, "name">,
  today: IsoDate,
  shown?: MonthKey,
): UpcomingView {
  const { name } = line;
  const month = otherMonth(item.month, shown);
  const [, , day] = parseIsoDate(item.dueDate);
  const dayText = day === 1 ? "1er" : String(day);
  const relative =
    item.dueDate === today
      ? "Aujourd’hui"
      : item.dueDate === addDays(today, 1)
        ? "Demain"
        : `Le ${dayText}`;
  const spokenDate =
    item.dueDate === today
      ? "aujourd’hui"
      : item.dueDate === addDays(today, 1)
        ? "demain"
        : `le ${dayWords(item.dueDate)}`;
  const sign = item.kind === "income" ? "ledger" : "negativeOnly";
  const amount = spokenMoney(item.planned, { planned: true, sign });

  let metaStart: string;
  let metaEnd = "";
  let icon: UpcomingView["icon"] = null;
  let spokenMeta: string;
  if (item.automatic) {
    metaStart = `${relative}, automatique`;
    icon = "bolt";
    spokenMeta = `${spokenDate}, automatique`;
  } else if (item.dueDate === today) {
    metaStart = "À valider";
    metaEnd = ", aujourd’hui";
    icon = "schedule";
    spokenMeta = "à valider aujourd’hui";
  } else if (item.dueDate < today) {
    // A passed date isn't late: no icon, no color (§ Upcoming row).
    metaStart = `Prévu le ${dayText}, à valider`;
    spokenMeta = `prévu le ${dayWords(item.dueDate)}, à valider`;
  } else {
    metaStart = `${relative}, à valider`;
    spokenMeta = `${spokenDate}, à valider`;
  }
  if (month !== null) metaEnd += ` · ${month}`;

  return {
    name,
    amount: formatMoney(item.planned, { sign }),
    meta: metaStart + metaEnd,
    metaStart,
    metaEnd,
    icon,
    ring: item.automatic ? "plain" : "dashed",
    validate: !item.automatic,
    validateLabel: HOME_COPY.validate,
    validateSpoken: `${HOME_COPY.validate} ${name}`,
    spoken: `${month === null ? name : `${name}, ${month}`}, ${amount}, ${spokenMeta}.`,
  };
}

// ---- hors plan ----

export type UnplannedView = {
  label: string;
  /** Real, ink: _42,50 €_. */
  amount: string;
  /** _3 dépenses_. */
  meta: string;
  spoken: string;
  /** A refund alone still changes the available amount. */
  visible: boolean;
};

export function unplannedView(summary: UnplannedSummary): UnplannedView {
  const label = HOME_COPY.sections.unplanned;
  const meta =
    summary.count === 0 && summary.amount < 0
      ? "Remboursement"
      : plural(summary.count, "dépense", "dépenses");
  return {
    label,
    amount: formatMoney(summary.amount, MONEY_ALWAYS),
    meta,
    spoken: `${label}, ${spokenMoney(summary.amount)}, ${meta}.`,
    visible: summary.count > 0 || summary.amount !== 0,
  };
}

// ---- banner ----

export type BannerInput = {
  /** Operations still unsent after the automatic retries (Android). */
  syncFailed: number;
  /** A past budget month not closed (Phase 5 switches it on). */
  monthToClose: MonthKey | null;
  /** This week's check-in is due (Phase 6 switches it on). */
  checkIn: { spent: Cents } | null;
  /**
   * _Virements à faire_: the pending transfers as stored (done and deleted
   * ones are left out here).
   */
  pendingTransfers: PendingTransfer[];
  /** Pot names, for _180 € à reprendre de la poche Voyage_. */
  pots?: { id: Id; name: string }[];
};

export type HomeBanner = {
  kind: "syncFailed" | "monthToClose" | "checkIn" | "pendingTransfers";
  icon: "sync_problem" | "event_available" | "checklist" | "pending";
  headline: string;
  supporting: string | null;
  action: string;
  /** The action's accessible name (_Clôturer novembre_). */
  actionLabel: string;
  /**
   * The pending transfers' banner only (owner round 2, item 9; home.md § The
   * pending-transfers banner). With one transfer it is settled on the banner
   * (_Ignorer_, _C’est fait_: `one`, whose row view gives the avatar, the why
   * line and the spoken label); with several, the headline is followed by
   * _ · _ and their `total` in pencil, and _Voir_ opens Comptes.
   */
  pending?: {
    one: PendingTransfer | null;
    total: { cents: Cents; text: string } | null;
    /** The region's label: _2 virements à faire, 306 euros 40 prévus_; with one, the apps say the row's. */
    spoken: string;
  };
};

/** The one banner Home shows, by home.md § Banners' priority; null when none applies. */
export function bannerFor(input: BannerInput): HomeBanner | null {
  if (input.syncFailed > 0) {
    const n = input.syncFailed;
    return {
      kind: "syncFailed",
      icon: "sync_problem",
      headline:
        n === 1
          ? "1 opération n’a pas pu être envoyée."
          : `${n} opérations n’ont pas pu être envoyées.`,
      supporting: null,
      action: HOME_COPY.retry,
      actionLabel: HOME_COPY.retry,
    };
  }
  if (input.monthToClose !== null) {
    const name = monthOnly(input.monthToClose);
    return {
      kind: "monthToClose",
      icon: "event_available",
      headline: `${capitalize(name)} est terminé`,
      supporting: "Clôture-le en 10 secondes.",
      action: "Clôturer",
      actionLabel: `Clôturer ${name}`,
    };
  }
  if (input.checkIn !== null) {
    return {
      kind: "checkIn",
      icon: "checklist",
      headline: "Le point de la semaine",
      supporting: `${formatMoney(input.checkIn.spent)} dépensés cette semaine.`,
      action: "Faire le point",
      actionLabel: "Faire le point",
    };
  }
  // One live transfer names its pot and is settled on the banner; several
  // are counted, with their total (09-content § Home banners).
  const transfers = input.pendingTransfers.filter(
    (p) => p.doneAt === null && p.deletedAt === null,
  );
  if (transfers.length === 0) return null;
  const base = {
    kind: "pendingTransfers",
    icon: "pending",
    supporting: null,
    action: "Voir",
    actionLabel: "Voir",
  } as const;
  const [one] = transfers;
  if (one !== undefined && transfers.length === 1) {
    const potId = one.fromPotId ?? one.toPotId;
    const potName = input.pots?.find((p) => p.id === potId)?.name;
    const amount = formatMoney(one.amount);
    const headline =
      potName === undefined
        ? "1 virement à faire"
        : one.kind === "leftoverToPot"
          ? `${amount} à mettre dans la poche ${potName}`
          : `${amount} à reprendre de la poche ${potName}`;
    return {
      ...base,
      headline,
      pending: { one, total: null, spoken: headline },
    };
  }
  const total = transfers.reduce((sum, p) => sum + p.amount, 0);
  const headline = `${transfers.length} virements à faire`;
  return {
    ...base,
    headline,
    pending: {
      one: null,
      total: { cents: total, text: formatMoney(total) },
      spoken: `${headline}, ${spokenMoney(total, { planned: true })}`,
    },
  };
}

// ---- snackbars ----

/** _Électricité validée : 71,20 €_ (with _Annuler_). */
export function dueValidatedMessage(lineName: string, amount: Cents): string {
  return `${lineName} validée${NBSP}: ${formatMoney(amount, MONEY_ALWAYS)}`;
}

/** _Électricité : pas ce mois-ci_ (with _Annuler_). */
export function dueSkippedMessage(lineName: string): string {
  return `${lineName}${NBSP}: pas ce mois-ci`;
}

/**
 * _20 € pris sur Cadeaux pour Sorties_; from a negative hero (no target
 * line) _29,17 € pris sur Provision assurance auto_. With _Annuler_.
 */
export function movedMessage(
  amount: Cents,
  from: string,
  to: string | null,
): string {
  const taken = `${formatMoney(amount)} pris sur ${from}`;
  return to === null ? taken : `${taken} pour ${to}`;
}

// ---- the move money sheet ----

/** 09-content § Writing checklist: a button stays within 40 characters. */
const BUTTON_MAX = 40;

export type MoveSourceName = {
  name: string;
  /** A provision's savings line: named _la provision_ when the label is too long. */
  provision?: boolean;
};

/** _Prendre 20 € sur Cadeaux_; _Prendre 29,17 € sur la provision_ past 40 characters. */
export function moveButtonLabel(amount: Cents, source: MoveSourceName): string {
  const label = (name: string) => `Prendre ${formatMoney(amount)} sur ${name}`;
  const full = label(source.name);
  if (full.length <= BUTTON_MAX || !source.provision) return full;
  return label("la provision");
}

export type MoveSheetInput = {
  kind: HomeMonthKind;
  month: MonthKey;
  /** The line the money goes to; null for a short month. */
  target: { name: string } | null;
  /** What is missing: the line's overspend, or the month's. 0 from a line in Plan, where nothing is. */
  over: Cents;
  /** engine `moveSources()`. */
  sources: MoveSources;
  /** Names of the lines the sources point to. */
  lines: ({ id: Id } & MoveSourceName)[];
  /** The chosen source; null: `sources.preselected`. */
  selected: Id | null;
  /** The amount in the field; null when empty or not a valid amount. */
  amount: Cents | null;
};

export type MoveSourceRow = {
  lineId: Id;
  name: string;
  room: Cents;
  /** What one tap takes: what is missing (or the amount typed), or as much as the line has. */
  take: Cents;
  /** Pencil: _105 € disponibles_; savings _29,17 € prévus_. */
  text: string;
  /** _Prendre 20 euros sur Cadeaux, 105 euros disponibles_; without the first part while nothing is asked. */
  spoken: string;
};

export type MoveSection = {
  title: string;
  rows: MoveSourceRow[];
};

export type MoveSheetView = {
  /** _Rattraper 20 €_, _Trouver 52,15 €_, _Prendre sur une autre ligne (en janvier)_. */
  title: string;
  /** _Sur quelle ligne les prendre ?_ */
  subtitle: string;
  spending: MoveSection | null;
  savings: MoveSection | null;
  /** No source at all: _Aucune ligne n’a de reste ce mois-ci. Tu choisiras quoi faire à la clôture._ */
  note: string | null;
  selected: Id | null;
  /** The amount the button takes: the field's, capped at the source's room. */
  amount: Cents | null;
  capped: boolean;
  /** The field's helper when capped: _25 € au maximum sur Coiffeur_. */
  helper: string | null;
  /** _Prendre 20 € sur Cadeaux_; null without a source or an amount. */
  button: string | null;
};

/** The Move money sheet's text for its state (pocket-components § Move money sheet). */
export function moveSheetView(input: MoveSheetInput): MoveSheetView {
  const names = new Map(input.lines.map((l) => [l.id, l]));
  const nameOf = (id: Id) => names.get(id)?.name ?? "";

  const fromMonth = input.target === null;
  const asked = input.amount !== null && input.amount > 0 ? input.amount : null;
  // A short month never takes more than it lacks.
  const most = (room: Cents) => (fromMonth ? Math.min(input.over, room) : room);
  const row = (
    s: { lineId: Id; room: Cents },
    text: string,
    spokenRoom: string,
  ): MoveSourceRow => {
    const name = nameOf(s.lineId);
    const take = Math.min(asked ?? Math.max(0, input.over), most(s.room));
    return {
      lineId: s.lineId,
      name,
      room: s.room,
      take,
      text,
      spoken:
        take > 0
          ? `Prendre ${spokenMoney(take)} sur ${name}, ${spokenRoom}`
          : `${name}, ${spokenRoom}`,
    };
  };
  const spendingRows = input.sources.spending.map((s) => {
    const available = singular(s.room) ? "disponible" : "disponibles";
    return row(
      s,
      `${formatMoney(s.room)} ${available}`,
      `${spokenMoney(s.room)} ${available}`,
    );
  });
  const savingsRows = input.sources.savings.map((s) =>
    row(
      s,
      `${formatMoney(s.room)} ${singular(s.room) ? "prévu" : "prévus"}`,
      spokenMoney(s.room, { planned: true }),
    ),
  );

  const spending: MoveSection | null =
    spendingRows.length > 0
      ? { title: HOME_COPY.sections.lines, rows: spendingRows }
      : null;
  const savings: MoveSection | null =
    savingsRows.length > 0
      ? { title: "Épargne pas encore versée", rows: savingsRows }
      : null;
  const note =
    spending || savings
      ? null
      : "Aucune ligne n’a de reste ce mois-ci. Tu choisiras quoi faire à la clôture.";

  const rows = [...spendingRows, ...savingsRows];
  const wanted = input.selected ?? input.sources.preselected;
  const source = rows.find((r) => r.lineId === wanted) ?? null;
  const limit = source ? most(source.room) : undefined;
  const capped = limit !== undefined && asked !== null && asked > limit;
  const amount =
    asked === null
      ? null
      : limit === undefined
        ? asked
        : Math.min(asked, limit);

  const missing = formatMoney(input.over);
  const title =
    input.over > 0
      ? `${fromMonth ? "Trouver" : "Rattraper"} ${missing}`
      : input.kind === "current"
        ? HOME_COPY.move
        : `${HOME_COPY.move} en ${monthOnly(input.month)}`;
  const subtitle = `Sur quelle ligne les prendre${NARROW_NBSP}?`;

  return {
    title,
    subtitle,
    spending,
    savings,
    note,
    selected: source?.lineId ?? null,
    amount,
    capped,
    helper:
      capped && source
        ? limit < source.room
          ? `${formatMoney(limit)} au maximum pour couvrir le dépassement`
          : `${formatMoney(source.room)} au maximum sur ${source.name}`
        : null,
    button:
      source && amount !== null
        ? moveButtonLabel(amount, names.get(source.lineId) ?? source)
        : null,
  };
}
