// Activity's list, as text (activity.md § Android layout, Row anatomy, Data;
// pocket-components § Transaction row, § Day header). Pure: the screen draws
// what this returns, and the tests pin the book's examples.
//
// - A month's operations are the live ones that count for it (`countsFor`,
//   else the budget month of the date).
// - Days newest first, rows newest first within a day; before-Pocket entries
//   sit under _Avant Pocket_, a day-level header at the bottom of the month.
// - A day header's total is the money that left that day, its income _…
//   entrés_. A pot payment counts only what its pot didn't cover (`amount −
//   potCovered`, Phase 4): 250 € paid with 180 € from Voyage counts 70 €.
// - A row's primary text, its second (and third) line as parts, each meta
//   with its words then its icon (the tag's `sell` comes first), the amount's
//   sign mode, its avatar, and what TalkBack says.
import {
  type Account,
  type ActivitySummary,
  activitySummary,
  addDays,
  type BootstrapResponse,
  budgetMonthOf,
  type Cents,
  type RowContext as CountedContext,
  capitalize,
  countedMonthOf,
  formatMoney,
  type Group,
  type Id,
  type IsoDate,
  isCounted,
  isoWeekday,
  type Line,
  type MonthKey,
  type MonthStartRule,
  monthName,
  monthWords,
  type PendingTransfer,
  type Pot,
  parseIsoDate,
  potCovered,
  type RowName,
  rowName,
  rowRules,
  type SignMode,
  spokenMoney,
  type Transaction,
} from "@pocket/shared";
import type { Delivery } from "@/data/view";
import { ACTIVITY_COPY as C } from "./copy";

/** Real amounts always show their cents (03-typography § Money; audit V2). */
const ALWAYS = { centsMode: "always" } as const;

const WEEKDAYS = [
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
] as const;

/** _1er décembre_, _8 décembre_ (lower case), with the year outside `today`'s. */
function dayWords(date: IsoDate, today: IsoDate): string {
  const [year, month, day] = parseIsoDate(date);
  const [thisYear] = parseIsoDate(today);
  const words = `${WEEKDAYS[isoWeekday(date) - 1]} ${day === 1 ? "1er" : day} ${monthName(month, "long")}`;
  return year === thisYear ? words : `${words} ${year}`;
}

/** _aujourd’hui_, _hier_, _mardi 8 décembre_: a date in running text. */
export function spokenDay(date: IsoDate, today: IsoDate): string {
  if (date === today) return C.today.toLowerCase();
  if (date === addDays(today, -1)) return C.yesterday.toLowerCase();
  return dayWords(date, today);
}

/** A day header's label: _Aujourd’hui_, _Hier_, _Mardi 8 décembre_ (_… 2025_ outside this year). */
export function dayLabel(date: IsoDate, today: IsoDate): string {
  return capitalize(spokenDay(date, today));
}

/** The live operations that count for `month`. */
export function monthTransactions(
  txs: Transaction[],
  month: MonthKey,
  ctx: CountedContext,
): Transaction[] {
  return txs.filter(
    (tx) => tx.deletedAt === null && countedMonthOf(tx, ctx) === month,
  );
}

export type DaySection = {
  /** The date, or `before-pocket`. */
  key: string;
  kind: "day" | "beforePocket";
  label: string;
  transactions: Transaction[];
};

const newestFirst = (a: Transaction, b: Transaction) =>
  a.date !== b.date
    ? b.date.localeCompare(a.date)
    : b.createdAt.localeCompare(a.createdAt);

/** Rows by day, newest first; before-Pocket entries last, under _Avant Pocket_. */
export function groupByDay(txs: Transaction[], today: IsoDate): DaySection[] {
  const sorted = [...txs].sort(newestFirst);
  const days: DaySection[] = [];
  const before: Transaction[] = [];
  for (const tx of sorted) {
    if (tx.beforePocket) {
      before.push(tx);
      continue;
    }
    const last = days[days.length - 1];
    if (last?.key === tx.date) last.transactions.push(tx);
    else
      days.push({
        key: tx.date,
        kind: "day",
        label: dayLabel(tx.date, today),
        transactions: [tx],
      });
  }
  if (before.length > 0)
    days.push({
      key: "before-pocket",
      kind: "beforePocket",
      label: C.beforePocket,
      transactions: before,
    });
  return days;
}

export type MonthSection = {
  month: MonthKey;
  /** _Décembre_, _Décembre 2025_ outside the current year. */
  title: string;
  days: DaySection[];
};

/** Search results: month headers (newest first), then their days. */
export function groupByMonth(
  txs: Transaction[],
  today: IsoDate,
  ctx: CountedContext,
): MonthSection[] {
  const current = budgetMonthOf(today, ctx.rules);
  const byMonth = new Map<MonthKey, Transaction[]>();
  for (const tx of txs) {
    const month = countedMonthOf(tx, ctx);
    const list = byMonth.get(month) ?? [];
    list.push(tx);
    byMonth.set(month, list);
  }
  return [...byMonth.keys()]
    .sort((a, b) => b.localeCompare(a))
    .map((month) => ({
      month,
      title: capitalize(monthWords(month, current)),
      days: groupByDay(byMonth.get(month) ?? [], today),
    }));
}

/** Apply the search window after sorting by counted month and day.
 * Keep a whole final day so pagination cannot change its heading total. */
export function searchPage(months: MonthSection[], limit: number) {
  let count = 0;
  const page: MonthSection[] = [];
  for (const month of months) {
    if (count >= limit) break;
    const days: DaySection[] = [];
    for (const day of month.days) {
      days.push(day);
      count += day.transactions.length;
      if (count >= limit) break;
    }
    page.push({ ...month, days });
  }
  return { page, count };
}

export type DayHeaderText = {
  /** The money that left, or null when nothing was spent or refunded that day. */
  total: string | null;
  /** _2 580,00 € entrés_, or null. */
  income: string | null;
  spoken: string;
};

/** What an expense counts in the budget: its amount less what its pot covers. */
function uncovered(
  tx: Transaction,
  pending: readonly PendingTransfer[],
): Cents {
  return tx.amount - potCovered(tx, pending as PendingTransfer[]);
}

/**
 * Spending that left: expenses − refunds, any line, each pot payment only
 * for what its pot didn't cover. Deleted rows count for nothing.
 */
export function daySpent(
  txs: readonly Transaction[],
  pending: readonly PendingTransfer[],
): Cents {
  let spent = 0;
  for (const tx of txs) {
    if (tx.deletedAt !== null) continue;
    if (tx.type === "expense") spent += uncovered(tx, pending);
    else if (tx.type === "refund") spent -= tx.amount;
  }
  return spent;
}

/** Whether a row spends: a refund, or an expense its pot didn't cover whole. */
function spendsOf(
  tx: Transaction,
  pending: readonly PendingTransfer[],
): boolean {
  if (tx.type === "refund") return true;
  return tx.type === "expense" && uncovered(tx, pending) > 0;
}

/**
 * The filter summary (activity.md § Data) with the pot rule: the spending
 * total counts only what pots didn't cover.
 */
export function summaryWithPots(
  txs: Transaction[],
  pending: readonly PendingTransfer[],
): ActivitySummary {
  const summary = activitySummary(txs);
  if (summary.form !== "total" && summary.form !== "spending") return summary;
  return { ...summary, amount: daySpent(txs, pending) };
}

/**
 * A day header's figures and spoken label (pocket-components § Day header).
 * `pending`: the pending transfers, for what pots cover.
 */
export function dayHeader(
  day: DaySection,
  pending: readonly PendingTransfer[] = [],
): DayHeaderText {
  const live = day.transactions.filter((tx) => tx.deletedAt === null);
  const spent = daySpent(live, pending);
  let income = 0;
  for (const tx of live) if (tx.type === "income") income += tx.amount;
  const spends = live.some((tx) => spendsOf(tx, pending));
  const parts = [day.label];
  if (spends) parts.push(`${spokenMoney(spent)} ${C.spentSpoken}`);
  if (income > 0) parts.push(`${spokenMoney(income)} ${C.incomeWord}`);
  return {
    total: spends ? formatMoney(spent, ALWAYS) : null,
    income:
      income > 0 ? `${formatMoney(income, ALWAYS)} ${C.incomeWord}` : null,
    spoken: `${parts.join(", ")}.`,
  };
}

// ---- rows ----

/** What a row needs to name things. */
export type RowContext = {
  today: IsoDate;
  rules: MonthStartRule[];
  /** What a row's month is read from (`countedMonthOf`). */
  counted: CountedContext;
  lines: Map<Id, Line>;
  groups: Map<Id, Group>;
  accounts: Map<Id, Account>;
  pots: Map<Id, Pot>;
  /** Settings' default account: a line without its own default uses it. */
  defaultAccountId: Id | null;
  /** The pending transfers: what a pot payment's pot covers, and its link. */
  pending: PendingTransfer[];
};

type Named = { id: Id };
const index = <T extends Named>(items: T[]) =>
  new Map(items.map((item) => [item.id, item]));

export function rowContext(
  data: Pick<
    BootstrapResponse,
    "today" | "rules" | "lines" | "groups" | "accounts" | "pots" | "settings"
  > &
    Partial<Pick<BootstrapResponse, "pendingTransfers">>,
  today: IsoDate = data.today,
): RowContext {
  return {
    today,
    rules: data.rules,
    counted: { rules: data.rules, lines: data.lines, accounts: data.accounts },
    lines: index(data.lines),
    groups: index(data.groups),
    accounts: index(data.accounts),
    pots: index(data.pots),
    defaultAccountId: data.settings.defaultAccountId,
    pending: data.pendingTransfers ?? [],
  };
}

/** The icons a row's meta uses (pocket-components § Transaction row, Meta icons). */
export type RowIcon =
  | "bolt"
  | "savings"
  | "event_repeat"
  | "history"
  | "sell"
  | "sync"
  | "sync_problem";

export type MetaPart = {
  text: string;
  icon: RowIcon | null;
  /** The tag's `sell` marks the token: it comes before the words. */
  iconFirst: boolean;
  /** `error` for the failed marker's icon only (the text stays on-surface-variant). */
  tone: "default" | "error";
};

export type RowAvatar =
  /** The group's circle; `emoji`: a named operation's own, in place of the group's icon. */
  | { kind: "group"; group: Group; emoji?: string | null }
  /** The dashed circle; `emoji`: an operation's own, in place of `more_horiz`. */
  | { kind: "unplanned"; emoji: string | null }
  | { kind: "transfer" }
  | { kind: "adjustment" }
  | { kind: "beforePocket" };

export type RowText = {
  primary: string;
  /** The second line's parts, and a third (the account) when it isn't the line's default. */
  lines: MetaPart[][];
  /** Signed as money moves; `sign` is the row's sign mode; `neutral` draws it in on-surface-variant. */
  amount: { cents: Cents; sign: SignMode; neutral: boolean };
  avatar: RowAvatar;
  spoken: string;
};

const part = (
  text: string,
  icon: RowIcon | null = null,
  extra: Partial<MetaPart> = {},
): MetaPart => ({ text, icon, iconFirst: false, tone: "default", ...extra });

/** A line's parts as shown, joined by commas (tests, labels). */
export function joinParts(parts: MetaPart[]): string {
  return parts.map((p) => p.text).join(", ");
}

/** Lower-case the first letter: meta words after a comma (_Compte courant, automatique_). */
const lowerFirst = (text: string) =>
  text.charAt(0).toLocaleLowerCase("fr-FR") + text.slice(1);

function accountName(ctx: RowContext, id: Id | null): string | null {
  return id === null ? null : (ctx.accounts.get(id)?.name ?? null);
}

function potName(ctx: RowContext, id: Id | null): string | null {
  return id === null ? null : (ctx.pots.get(id)?.name ?? null);
}

/**
 * An expense, a refund or an income by its own name, else by its line
 * (`rowName`, shared with the web); null for a transfer or an adjustment.
 * A name titles its row also with a line, the line leading the second line
 * and the emoji in the group's circle (quick add § Names everywhere).
 */
export function namedOf(
  tx: Transaction,
  line: Line | undefined,
): RowName | null {
  if (tx.type === "transfer" || tx.type === "adjustment") return null;
  return rowName(tx, line?.name ?? null);
}

function primaryText(tx: Transaction, named: RowName | null, ctx: RowContext) {
  if (tx.type === "transfer") {
    const to =
      potName(ctx, tx.toPotId) ?? accountName(ctx, tx.toAccountId) ?? "";
    return `${C.transferTo} ${to}`;
  }
  if (tx.type === "adjustment") return C.adjustment;
  return named?.primary ?? C.unplanned;
}

function avatarOf(
  tx: Transaction,
  line: Line | undefined,
  named: RowName | null,
  ctx: RowContext,
): RowAvatar {
  if (tx.type === "transfer") return { kind: "transfer" };
  if (tx.type === "adjustment") return { kind: "adjustment" };
  const group = line ? ctx.groups.get(line.groupId) : undefined;
  if (group) return { kind: "group", group, emoji: named?.emoji ?? null };
  return tx.beforePocket
    ? { kind: "beforePocket" }
    : { kind: "unplanned", emoji: named?.emoji ?? null };
}

function amountOf(tx: Transaction): RowText["amount"] {
  switch (tx.type) {
    case "expense":
      return { cents: -tx.amount, sign: "spending", neutral: false };
    case "income":
    case "refund":
      return { cents: tx.amount, sign: "spending", neutral: false };
    case "transfer":
      return { cents: tx.amount, sign: "none", neutral: true };
    case "adjustment":
      return { cents: tx.amount, sign: "ledger", neutral: false };
  }
}

/** The row's meta, in words: what's unusual about it. */
function metaOf(
  tx: Transaction,
  ctx: RowContext,
  delivery: Delivery | undefined,
): MetaPart[] {
  const meta: MetaPart[] = [];
  if (tx.source === "automatic") meta.push(part(C.automatic, "bolt"));
  const pot = potName(ctx, tx.paidFromPotId);
  if (pot) meta.push(part(`${C.paidWithPot} ${pot}`, "savings"));
  const counted = countedMonthOf(tx, ctx.counted);
  if (counted !== budgetMonthOf(tx.date, ctx.rules)) {
    // The year only when it isn't the one the row's own calendar is in.
    const current = budgetMonthOf(ctx.today, rowRules(tx, ctx.counted));
    meta.push(
      part(`${C.countsFor} ${monthWords(counted, current)}`, "event_repeat"),
    );
  }
  // Typed or dated before the month started: the balances held it already. An
  // adjustment counts in no month, so it has nothing to say.
  const before =
    tx.beforePocket ||
    (tx.type !== "adjustment" && !isCounted(tx, ctx.counted));
  if (before) meta.push(part(C.beforePocket, "history"));
  if (delivery === "queued") meta.push(part(C.notSentYet, "sync"));
  if (delivery === "failed")
    meta.push(part(C.notSent, "sync_problem", { tone: "error" }));
  return meta;
}

/** Commas between parts; meta words after the first part start lower case. */
function sentenceCase(parts: MetaPart[]): MetaPart[] {
  return parts.map((p, i) =>
    i > 0 && p.icon !== null && p.icon !== "sell"
      ? { ...p, text: lowerFirst(p.text) }
      : p,
  );
}

/**
 * A second line of `words` then the row's meta (each icon after its words),
 * as Activity writes its own: the account history's transfers say what they
 * were (_reste de novembre_) where Activity says _Compte courant → Livret A_.
 * Empty when there is nothing to say.
 */
export function metaLine(
  words: readonly string[],
  tx: Transaction,
  ctx: RowContext,
  delivery?: Delivery,
): MetaPart[] {
  return sentenceCase([
    ...words.map((text) => part(text)),
    ...metaOf(tx, ctx, delivery),
  ]);
}

/** A row's text (pocket-components § Transaction row). */
export function rowText(
  tx: Transaction,
  ctx: RowContext,
  delivery?: Delivery,
): RowText {
  const line = tx.lineId === null ? undefined : ctx.lines.get(tx.lineId);
  const named = namedOf(tx, line);
  const primary = primaryText(tx, named, ctx);
  const account = accountName(ctx, tx.accountId);
  const usual = line?.defaultAccountId ?? ctx.defaultAccountId;
  const meta = metaOf(tx, ctx, delivery);
  // What the second line says before the account: a named operation leads
  // with its line, or _Hors plan_ when it has none.
  const lead = named?.lead ?? null;
  const words = tx.description ?? null;
  const said = lead !== null || words !== null;

  // The second line: what it was, then the account unless it's elsewhere.
  const first: MetaPart[] = [];
  const lines: MetaPart[][] = [];
  if (tx.type === "transfer") {
    const from = potName(ctx, tx.potId) ?? account ?? "";
    const to = accountName(ctx, tx.toAccountId) ?? "";
    first.push(part(`${from} → ${to}`));
  } else {
    if (lead) first.push(part(lead));
    if (tx.type === "refund")
      first.push(part(lead ? lowerFirst(C.refund) : C.refund));
    if (words) first.push(part(words));
    const [tag] = tx.tags;
    if (tag) first.push(part(tag, "sell", { iconFirst: true }));
    // Before-Pocket entries have no account for the person.
    if (!said && !tx.beforePocket && account) first.push(part(account));
  }
  const third =
    tx.type !== "transfer" &&
    said &&
    !tx.beforePocket &&
    account &&
    tx.accountId !== usual
      ? [part(account)]
      : null;
  if (third) {
    lines.push(sentenceCase(first), sentenceCase([...third, ...meta]));
  } else {
    lines.push(sentenceCase([...first, ...meta]));
  }

  // Spoken: line, amount, description, account, date, then the meta in words.
  const amount = amountOf(tx);
  const spokenParts = [
    primary,
    spokenMoney(amount.cents, { sign: amount.sign }),
  ];
  // A named operation: its name, the amount, then its line (as written) or
  // _hors plan_; its account only where the row shows it (pocket-components
  // § Transaction row).
  if (lead) spokenParts.push(lead === C.unplanned ? lowerFirst(lead) : lead);
  if (tx.type === "refund") spokenParts.push(lowerFirst(C.refund));
  if (words) spokenParts.push(words);
  if (tx.type === "transfer") {
    const from = potName(ctx, tx.potId) ?? account ?? "";
    const to = accountName(ctx, tx.toAccountId) ?? "";
    spokenParts.push(`${lowerFirst(from)} ${C.towards} ${lowerFirst(to)}`);
  } else if (
    !tx.beforePocket &&
    account &&
    (lead === null || tx.accountId !== usual)
  ) {
    spokenParts.push(lowerFirst(account));
  }
  spokenParts.push(spokenDay(tx.date, ctx.today));
  for (const m of meta) {
    spokenParts.push(
      m.icon === "bolt" ? C.automaticSpoken : lowerFirst(m.text),
    );
  }
  return {
    primary,
    lines,
    amount,
    avatar: avatarOf(tx, line, named, ctx),
    spoken: `${spokenParts.join(", ")}.`,
  };
}

/** In the monthly board each amount is already printed on its operation.
 * Keep a second number only if the day combines multiple contributions. */
export function activityDay(
  day: DaySection,
  pending: PendingTransfer[],
): DayHeaderText {
  const live = day.transactions.filter(
    (t) => !t.deletedAt && spendsOf(t, pending),
  );
  if (day.kind === "beforePocket" || live.length < 2)
    return { total: null, income: null, spoken: `${day.label}.` };
  return dayHeader({ ...day, transactions: live }, pending);
}

/** Purchase-first compact copy. Keep the account history's fuller captions
 * and read-only details independent of this screen. */
export function activityRow(
  tx: Transaction,
  ctx: RowContext,
  delivery?: Delivery,
  closedAt?: string | null,
): RowText {
  const row = rowText(tx, ctx, delivery);
  const line = tx.lineId && ctx.lines.get(tx.lineId);
  const transfer = tx.type === "transfer";
  const purchase =
    tx.type === "expense" || tx.type === "refund" || tx.type === "income";
  const own = tx.name?.trim() || tx.description?.trim();
  const primary = transfer
    ? `Vers ${potName(ctx, tx.toPotId) ?? accountName(ctx, tx.toAccountId) ?? "…"}`
    : purchase && own
      ? own
      : row.primary;
  const labels: string[] = [];
  if (purchase && line && primary !== line.name) labels.push(line.name);
  if (purchase && !line && primary !== C.unplanned) labels.push("hors plan");
  if (tx.type === "refund") labels.push(lowerFirst(C.refund));
  if (tx.description && tx.description !== primary) labels.push(tx.description);
  const account = accountName(ctx, tx.accountId);
  if (
    !tx.beforePocket &&
    !transfer &&
    account &&
    tx.accountId !==
      (line
        ? (line.defaultAccountId ?? ctx.defaultAccountId)
        : ctx.defaultAccountId)
  )
    labels.push(account);
  if (tx.tags.length) labels.push(...tx.tags);
  const meta = metaOf(tx, ctx, delivery);
  for (const m of meta) labels.push(lowerFirst(m.text));
  if (closedAt && Date.parse(tx.updatedAt) > Date.parse(closedAt))
    labels.push(
      Date.parse(tx.createdAt) > Date.parse(closedAt)
        ? "ajoutée après la clôture"
        : "modifiée après la clôture",
    );
  const subtitle = labels.join(", ");
  const amount = {
    ...row.amount,
    neutral:
      transfer || (!!tx.paidFromPotId && uncovered(tx, ctx.pending) === 0),
  };
  const spoken = `${[
    primary,
    spokenMoney(amount.cents, { sign: amount.sign }),
    subtitle,
    transfer ? (potName(ctx, tx.potId) ?? account) : null,
    spokenDay(tx.date, ctx.today),
  ]
    .filter(Boolean)
    .join(", ")}.`;
  return {
    primary,
    amount,
    spoken,
    avatar: row.avatar,
    lines: subtitle ? [[part(subtitle)]] : [],
  };
}
