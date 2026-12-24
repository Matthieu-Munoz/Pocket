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
import { CONFLICT_MESSAGES } from "../api/errors";
import type { DueItem, LineProgress, MonthStatus } from "../api/months";
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { Pot } from "../domain/pots";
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
import { addMonths } from "../engine/calendar";
import type { MoveSources } from "../engine/types";
import { capitalize, monthName } from "../format/dates";
import { formatMoney, NARROW_NBSP, NBSP, spokenMoney } from "../format/money";
import { dayOrdinal } from "../format/words";
import { overTag } from "./overspend";
import { withDe } from "./schedule";
import { UNDATED_COPY } from "./undated";

// ---- copy ----

/** Home's fixed strings (09-content § Copy library, § Screen copy). */
export const HOME_COPY = {
  heroLabel: "Reste à dépenser",
  sections: {
    lines: "Dépenses au fil du mois",
    unplanned: "Hors plan",
  },
  weekLabel: "Cette semaine",
  emptyTitle: "Prépare ton premier mois",
  start: "Commencer",
  resume: "Reprendre les premiers pas",
  move: "Prendre sur une autre ligne",
  validate: "Valider",
  editLine: "Modifier la ligne",
  undo: "Annuler",
  backToToday: "Revenir à ce mois-ci",
  amountRequired: "Indique un montant",
  serverDown: "Pocket ne répond pas. Réessaie dans un moment.",
  retry: "Réessayer",
  // The _Valider_ and move-money forms (09-content § Field labels, § Plan
  // and lines: _Montant réel_, _Prévu : [montant]_; glossary: _Compte pour_).
  realAmount: "Montant réel",
  amount: "Montant",
  date: "Date",
  account: "Compte",
  choosePayer: "Choisis un compte",
  noPayer: "Ajoute ou désarchive un compte dans Comptes.",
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
  return `${dayOrdinal(day)} ${monthName(month, "long")}`;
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

  // With no date: made or not, never what is left of it. Over, as any line.
  if (progress.done !== undefined && progress.planned > 0 && monthOver <= 0) {
    const state = progress.done
      ? UNDATED_COPY.done
      : ctx.kind === "current"
        ? UNDATED_COPY.notYet
        : UNDATED_COPY.never;
    if (current) remaining = { text: state, tone: "calm" };
    else sentence = { text: state, tone: "calm" };
    spoken = `${said}, ${spentPart(progress.spent, progress.planned, true)}, ${state.toLocaleLowerCase("fr-FR")}.`;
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
  const dayText = dayOrdinal(day);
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
        ? `${formatMoney(Math.min(limit, source.room))} au maximum sur ${source.name}`
        : null,
    button:
      source && amount !== null
        ? moveButtonLabel(amount, names.get(source.lineId) ?? source)
        : null,
  };
}

/** A stale preference must not silently charge a different account. */
export function duePayer(
  accounts: readonly { id: Id }[],
  preferred: Id | null,
  fallback: Id | null,
): Id | null {
  const candidate = preferred ?? fallback;
  if (candidate === null) return accounts[0]?.id ?? null;
  return accounts.some((a) => a.id === candidate) ? candidate : null;
}

/** A deposit's destination is fixed by the line. Changing the payer cannot restore it. */
export function dueDestinationError(
  line: Pick<Line, "kind" | "potId">,
  pots: readonly Pick<Pot, "id" | "accountId" | "archivedAt">[],
  accounts: readonly Pick<Account, "id" | "archivedAt">[],
): string | null {
  if (line.kind !== "savings") return null;
  const pot = pots.find((p) => p.id === line.potId);
  if (!pot) return null;
  return pot.archivedAt !== null ||
    accounts.find((a) => a.id === pot.accountId)?.archivedAt !== null
    ? SCHEMA_MESSAGES.archivedDestination
    : null;
}

/** A waiting slip can be answered elsewhere while its form is open. The
 * browser may retry its own transaction after losing the first response. */
export function dueConfirmationError(
  current: DueItem | undefined,
  transactionId?: Id,
): string | null {
  if (!current || current.status === "skipped")
    return CONFLICT_MESSAGES.changedDue;
  if (current.status === "settled" && current.transactionId !== transactionId)
    return CONFLICT_MESSAGES.automaticEntryExists;
  return null;
}

/** The live occurrence owns its availability. A command refusal is relevant
 * only until the next store snapshot, even if its response arrives late.
 * Other failures (e.g. losing the response) still offer the original retry. */
export type DueFailure = { message: string; current: DueItem | undefined };
export function dueWriteError(
  failure: DueFailure | null,
  current: DueItem | undefined,
) {
  if (!failure) return null;
  const { message } = failure;
  if (
    failure.current !== current &&
    (message === SCHEMA_MESSAGES.archivedDestination ||
      message === SCHEMA_MESSAGES.archivedPayer ||
      message === HOME_COPY.choosePayer ||
      message === HOME_COPY.noPayer ||
      message === CONFLICT_MESSAGES.automaticEntryExists ||
      message === CONFLICT_MESSAGES.changedDue)
  )
    return null;
  return message;
}
