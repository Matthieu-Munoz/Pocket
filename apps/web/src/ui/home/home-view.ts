// Home's pure decisions on the web (home.md): which month the page shows,
// where its rows lead, the geometry of a line's bar, what _À venir_ lists
// what the _Valider_ popover starts with, when the hero speaks and what a
// retried _Valider_ rewrites. The words come from the home-shared helpers in
// @pocket/shared (`heroView`, `lineProgressView`, `upcomingView`,
// `HOME_COPY`…); nothing here writes copy.
import {
  budgetMonthOf,
  type Cents,
  type DueItem,
  HOME_COPY,
  type Id,
  type IsoDate,
  type Line,
  type MonthInfo,
  type MonthKey,
  type MonthStartRule,
  monthKeySchema,
  type PotPaymentLine,
  potPaymentLine,
  spendFromPot,
  type Transaction,
  type TransactionUpsert,
} from "@pocket/shared";
import { potOptionLabel } from "@/ui/add/draft";

/** A pot as Home's pot-paid bills read it: its name and what it can still cover. */
export type HomePot = { id: Id; name: string; available: Cents };

/** Home's URL for a month: `/` for the current one. */
export function homeHref(month: MonthKey, current: MonthKey): string {
  return month === current ? "/" : `/?month=${month}`;
}

/**
 * The month `?month=` asks for when the switcher offers it (the first budget
 * month to 12 ahead); otherwise the current month. Null when there is none.
 */
export function homeMonth(
  param: string | string[] | undefined,
  months: readonly MonthInfo[],
): MonthInfo | null {
  const raw = Array.isArray(param) ? param[0] : param;
  const parsed = monthKeySchema.safeParse(raw);
  const asked = parsed.success
    ? months.find((m) => m.month === parsed.data)
    : undefined;
  return asked ?? months.find((m) => m.current) ?? null;
}

type Range = { start: IsoDate; end: IsoDate };

/** Activity over the month's dates, keys in Activity's own order. */
function activityOver(month: MonthKey, range: Range, extra: string): string {
  return `/activity?month=${month}&from=${range.start}&to=${range.end}&${extra}`;
}

/** A line row: Activity filtered to the line for the month (with its header). */
export function lineActivityHref(
  lineId: Id,
  month: MonthKey,
  range: Range,
): string {
  return activityOver(month, range, `line=${lineId}`);
}

/** _Hors plan_: Activity filtered to hors plan for the month. */
export function unplannedActivityHref(month: MonthKey, range: Range): string {
  return activityOver(month, range, "unplanned=1");
}

/**
 * The negative hero's named part (home.md § Interactions, audit M1):
 * Activity filtered on that line, or on hors plan, for the month, the same
 * filter as the line row's or the _Hors plan_ row's tap.
 */
export function heroContributorHref(
  target: Id | "unplanned",
  month: MonthKey,
  range: Range,
): string {
  return target === "unplanned"
    ? unplannedActivityHref(month, range)
    : lineActivityHref(target, month, range);
}

/** An upcoming row, _Modifier la ligne_: the line editor, on the month shown. */
export function planLineHref(
  lineId: Id,
  month: MonthKey,
  current: MonthKey,
): string {
  return month === current
    ? `/plan?line=${lineId}`
    : `/plan?month=${month}&line=${lineId}`;
}

/** Fractions of the track (0 to 1). */
export type BarGeometry = {
  /** The group-accent fill. */
  fill: number;
  /** The plan mark, only when over (null: none). */
  mark: number | null;
  /** Stripes from the mark to the end. */
  over: boolean;
  /** Where the carried amount starts (a positive rollover). */
  rollover: number | null;
};

/**
 * pocket-components § Line progress: under plan the track is the plan; over
 * it, the track is what was spent and the mark sits at the plan; a zero plan
 * with spending is all stripes from the very start.
 */
export function barGeometry({
  spent,
  planned,
  carried,
}: {
  spent: Cents;
  planned: Cents;
  carried: Cents;
}): BarGeometry {
  const plan = Math.max(0, planned);
  const used = Math.max(0, spent);
  if (plan === 0) {
    return used > 0
      ? { fill: 0, mark: 0, over: true, rollover: null }
      : { fill: 0, mark: null, over: false, rollover: null };
  }
  const over = used > plan;
  const track = over ? used : plan;
  const rollover =
    carried > 0 && carried < plan ? (plan - carried) / track : null;
  return {
    fill: over ? plan / track : used / plan,
    mark: over ? plan / track : null,
    over,
    rollover,
  };
}

/** A piece of a sentence: plain words, or the `figure`-th figure given. */
export type FigurePart = { text: string; figure: number | null };

/**
 * A helper's sentence cut around its figures, in order, so each can take
 * its own style (_64,30 € sur 155 € ce mois-ci_: real in ink, plan in
 * pencil). The words stay the helper's. A figure not found: the text whole.
 */
export function splitFigures(
  text: string,
  figures: readonly string[],
): FigurePart[] {
  const parts: FigurePart[] = [];
  let at = 0;
  for (const [i, figure] of figures.entries()) {
    const found = text.indexOf(figure, at);
    if (found < 0) return [{ text, figure: null }];
    if (found > at) parts.push({ text: text.slice(at, found), figure: null });
    parts.push({ text: figure, figure: i });
    at = found + figure.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), figure: null });
  return parts;
}

/** _À venir ce mois-ci_: items still due or upcoming, in the engine's order. */
export function upcomingItems(due: readonly DueItem[]): DueItem[] {
  return due.filter((d) => d.status === "due" || d.status === "upcoming");
}

/**
 * What the _Valider_ popover starts with (patterns § À valider): the planned
 * amount, the due date once it has come (today when validating early: never
 * a future date), the line's account or the default one.
 */
export function validateDefaults(
  item: Pick<DueItem, "planned" | "dueDate">,
  line: { defaultAccountId: Id | null },
  today: IsoDate,
  settings: { defaultAccountId: Id | null },
): { amount: Cents; date: IsoDate; accountId: Id | null } {
  return {
    amount: item.planned,
    date: item.dueDate <= today ? item.dueDate : today,
    accountId: line.defaultAccountId ?? settings.defaultAccountId,
  };
}

/**
 * _Compte pour novembre_ when the date is in another budget month than the
 * item's: a validated item always counts for its own month (plan Decisions).
 */
export function countsForNote(
  date: IsoDate,
  month: MonthKey,
  rules: MonthStartRule[],
): string | null {
  if (budgetMonthOf(date, rules) === month) return null;
  return HOME_COPY.countsFor(month);
}

/**
 * What the hero's polite live region says (home.md § Accessibility): the new
 * figure once after the user's own change (validate, skip, move or an undo:
 * `changed`), never on arrival or a month switch. `shown` is each render's
 * month and figure; `said` is the region's text.
 */
export type HeroVoice = {
  month: MonthKey;
  text: string;
  /** The user changed something; the next new figure is theirs to hear. */
  expecting: boolean;
  said: string;
};

export type HeroVoiceEvent =
  | { kind: "changed" }
  | { kind: "shown"; month: MonthKey; text: string }
  /** A new answer from the server: whatever it says, the wait is over. */
  | { kind: "answered" };

export function heroVoiceStart(month: MonthKey, text: string): HeroVoice {
  return { month, text, expecting: false, said: "" };
}

export function heroVoice(state: HeroVoice, event: HeroVoiceEvent): HeroVoice {
  if (event.kind === "changed") return { ...state, expecting: true };
  // Comes after `shown` for the same answer: a figure the change didn't
  // move (a move between spending lines) mustn't leave the next one spoken.
  if (event.kind === "answered") return { ...state, expecting: false };
  const { month, text } = event;
  // Another month: a new page to read, not a change to announce.
  if (month !== state.month) return heroVoiceStart(month, text);
  // The refresh hasn't brought a new figure (yet): keep waiting.
  if (text === state.text) return state;
  return { month, text, expecting: false, said: state.expecting ? text : "" };
}

/**
 * A _Valider_ retried after a lost answer finds the row the first try made
 * (same `transactionId`). When the form changed since (_Montant réel_ or the
 * date), the upsert that rewrites the stored row with them, its account kept,
 * everything else kept (it still counts for the item's month); null when
 * there is nothing to change (wave 3c decision).
 */
export function validateCorrection(
  stored: Transaction,
  form: { amount: Cents; date: IsoDate; accountId: Id },
): TransactionUpsert | null {
  // The account stays the stored one: a plain upsert skips due/validate's
  // checks (a pot's own account, transferSameAccount).
  if (stored.amount === form.amount && stored.date === form.date) return null;
  return {
    type: stored.type,
    amount: form.amount,
    date: form.date,
    countsFor: stored.countsFor,
    accountId: stored.accountId,
    potId: stored.potId,
    toAccountId: stored.toAccountId,
    toPotId: stored.toPotId,
    lineId: stored.lineId,
    description: stored.description,
    name: stored.name,
    emoji: stored.emoji,
    paidFromPotId: stored.paidFromPotId,
    tags: stored.tags,
  };
}

/**
 * A pot-paid bill's upcoming row (patterns § Provision): _Payé avec la poche
 * Provision assurance auto_ under its name, and the same words in its spoken
 * sentence. Null for a bill its pot doesn't pay.
 */
export function upcomingPot(
  line: Pick<Line, "paidFromPotId">,
  pots: readonly Pick<HomePot, "id" | "name">[],
): { text: string; spoken: string } | null {
  const pot = pots.find((p) => p.id === line.paidFromPotId);
  if (!pot) return null;
  const text = potOptionLabel(pot.name);
  return { text, spoken: `${text.charAt(0).toLowerCase()}${text.slice(1)}` };
}

/**
 * _Valider_ for a pot-paid bill: what its pot will cover of the amount typed
 * (_100 € à reprendre de la poche …_), or the shortfall sentence when the
 * pot holds less. The server pays from the line's pot; the form doesn't
 * change it (Outcome of wave 4a).
 */
export function validatePotLine(
  amount: Cents | null,
  pot: Pick<HomePot, "name" | "available"> | null,
): PotPaymentLine | null {
  if (pot === null || amount === null || amount <= 0) return null;
  return potPaymentLine(
    spendFromPot(pot.available, amount),
    pot.name,
    pot.available,
  );
}

/**
 * The pending-transfers banner shows while there is any, unless ✕ closed it
 * for this very set (`pendingTransfersKey`): it comes back when the set
 * changes (home.md § Banners).
 */
export function bannerShown(key: string, dismissed: string | null): boolean {
  return key !== "" && key !== dismissed;
}

/**
 * `text` on two lines, split at the space that leaves the longer line the
 * shortest. Any box as wide as that line shows the whole text in two lines,
 * wherever the browser breaks it.
 */
export function twoLines(text: string): string {
  const words = text.split(" ");
  let best = text;
  let width = text.length;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(...lines.map((line) => line.length));
    if (longest < width) {
      width = longest;
      best = lines.join("\n");
    }
  }
  return best;
}
