// Activity's address (activity.md § Search and filters; patterns § Filters):
// the month, the filter chips (tags by id) and the selection, and the search
// kept beside it, so a filtered view can be reloaded and undone with Back.
// Also the no-results state.
// Pure.
import {
  type ActivityFilter,
  addMonths,
  budgetMonthRange,
  type Id,
  type IsoDate,
  idSchema,
  isoDateSchema,
  type MonthKey,
  type MonthStartRule,
  monthKeySchema,
  NARROW_NBSP,
  parseIsoDate,
  TRANSACTION_TYPE_FILTERS,
  type TransactionsListQuery,
  type TransactionTypeFilter,
} from "@pocket/shared";
import { hrefOf } from "@/ui/pocket/address";

/**
 * _Période_'s quick choices (09-content § Search), or two dates; or, from a
 * figure's link (`links.ts`), the rows counted for `month`.
 */
export const PERIODS = ["month", "lastMonth", "year", "all"] as const;
export type PeriodChoice = (typeof PERIODS)[number] | "counted" | "custom";

export type ActivityQuery = {
  /** One pocket segment or flow, applied to all matching records. */
  focus?: ActivityFilter;
  /** The month shown by the switcher; null: the current budget month. */
  month: MonthKey | null;
  /** The search, trimmed; "" when none. */
  q: string;
  period: PeriodChoice | null;
  /** A custom period's days. */
  from: IsoDate | null;
  to: IsoDate | null;
  /** _Ligne_: these lines… */
  lines: Id[];
  /** …or _Hors plan_. */
  unplanned: boolean;
  /** _Étiquette_, by id. */
  tags: Id[];
  /** _Compte_: accounts… */
  accounts: Id[];
  /** …and pots. */
  pots: Id[];
  types: TransactionTypeFilter[];
  /**
   * _Ajoutée après clôture_ (wave 5d, decision 1): the closed `month`'s
   * operations created or edited after its close. Opened from _Modifié
   * après clôture_; the month is fixed by it.
   */
  afterClose: boolean;
  /** The selected transaction (the detail). */
  tx: Id | null;
};

export const EMPTY_QUERY: ActivityQuery = {
  month: null,
  q: "",
  period: null,
  from: null,
  to: null,
  lines: [],
  unplanned: false,
  tags: [],
  accounts: [],
  pots: [],
  types: [],
  afterClose: false,
  tx: null,
};

type Params = Record<string, string | string[] | undefined>;

const all = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const first = (value: string | string[] | undefined) => all(value)[0];

const ids = (value: string | string[] | undefined): Id[] => [
  ...new Set(
    all(value).flatMap((v) => {
      const id = idSchema.safeParse(v);
      return id.success ? [id.data] : [];
    }),
  ),
];

function oneOf<T extends string>(
  list: readonly T[],
  value: string | undefined,
): T | null {
  return list.includes(value as T) ? (value as T) : null;
}

function isoDate(value: string | undefined): IsoDate | null {
  const parsed = isoDateSchema.safeParse(value);
  if (!parsed.success) return null;
  // The schema reads the shape; a month or day out of range is dropped too.
  const [, month, day] = parseIsoDate(parsed.data);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31
    ? parsed.data
    : null;
}

/** The address's params, with the search as `q`, as Activity's query; what can't be read is dropped. */
export function parseActivityQuery(params: Params): ActivityQuery {
  const focus =
    oneOf(
      ["income", "bills", "unplanned", "transfers"] as const,
      first(params.focus),
    ) ?? ids(params.focus)[0];
  const month = monthKeySchema.safeParse(first(params.month));
  const tx = idSchema.safeParse(first(params.tx));
  const from = isoDate(first(params.from));
  const to = isoDate(first(params.to));
  const asked = first(params.period);
  const period: PeriodChoice | null =
    asked === "counted" && month.success
      ? "counted"
      : (oneOf(PERIODS, asked) ?? (from || to ? "custom" : null));
  // A line's link before the pocket's one-line state (`line=`, one line,
  // the counted month) opens that state (WT2).
  const lines = ids(params.line);
  const [oldLine] = lines;
  const oldLink =
    !focus &&
    period === "counted" &&
    lines.length === 1 &&
    oldLine !== undefined &&
    all(params.q).length === 0 &&
    first(params.unplanned) !== "1" &&
    ids(params.tag).length === 0 &&
    ids(params.account).length === 0 &&
    ids(params.pot).length === 0 &&
    all(params.type).length === 0 &&
    first(params.afterClose) !== "1";
  return {
    ...(focus ? { focus } : oldLink ? { focus: oldLine } : {}),
    month: month.success ? month.data : null,
    q: (first(params.q) ?? "").trim(),
    period,
    from: period === "custom" ? from : null,
    to: period === "custom" ? to : null,
    lines: oldLink ? [] : lines,
    unplanned: first(params.unplanned) === "1",
    tags: ids(params.tag),
    accounts: ids(params.account),
    pots: ids(params.pot),
    types: [
      ...new Set(
        all(params.type).flatMap((t) => {
          const type = oneOf(TRANSACTION_TYPE_FILTERS, t);
          return type ? [type] : [];
        }),
      ),
    ],
    afterClose: first(params.afterClose) === "1",
    tx: tx.success ? tx.data : null,
  };
}

/** What Activité's address asks for, repeated filters included. */
export function queryOf({
  params,
  q,
}: {
  params: URLSearchParams;
  q: string;
}): ActivityQuery {
  const all: Record<string, string[]> = Object.create(null);
  for (const key of params.keys()) all[key] = params.getAll(key);
  return parseActivityQuery(q ? { ...all, q } : all);
}

/**
 * The address of `query` with `patch` applied, keys in one stable order: the
 * records and what they are in the fragment, the search in neither (`goTo`
 * keeps it with the history entry).
 */
export function activityHref(
  query: ActivityQuery,
  patch: Partial<ActivityQuery> = {},
): string {
  const q = { ...query, ...patch };
  const search = new URLSearchParams();
  const records = new URLSearchParams();
  if (q.month) search.set("month", q.month);
  if (q.focus) records.set("focus", q.focus);
  if (q.afterClose) search.set("afterClose", "1");
  if (q.period && q.period !== "custom") search.set("period", q.period);
  if (q.period === "custom") {
    if (q.from) records.set("from", q.from);
    if (q.to) records.set("to", q.to);
  }
  for (const id of q.lines) records.append("line", id);
  if (q.unplanned) search.set("unplanned", "1");
  for (const id of q.tags) records.append("tag", id);
  for (const id of q.accounts) records.append("account", id);
  for (const id of q.pots) records.append("pot", id);
  for (const type of q.types) records.append("type", type);
  if (q.tx) records.set("tx", q.tx);
  return hrefOf("/activity", search, records);
}

/**
 * _Modifié après clôture_'s link (wave 5d, decision 1): Activity on the
 * closed month's operations added or edited after its close.
 */
export function afterCloseHref(month: MonthKey): string {
  return activityHref({ ...EMPTY_QUERY, month, afterClose: true });
}

/** How many chips are set (_Effacer les filtres_ shows from two). */
export function filterCount(q: ActivityQuery): number {
  return [
    q.period !== null,
    q.lines.length > 0 || q.unplanned,
    q.tags.length > 0,
    q.accounts.length > 0 || q.pots.length > 0,
    q.types.length > 0,
    q.afterClose,
  ].filter(Boolean).length;
}

/** A query or any filter: results cover every month and the switcher hides (patterns § Filters). */
export function isSearching(q: ActivityQuery): boolean {
  return q.q !== "" || filterCount(q) > 0;
}

/**
 * A line's month from a figure's link (`lineActivityHref`, findings ledger
 * WT2): the pocket's one-line state, not a search, on the rows that count
 * for the month. Read as a search on that line, shown as the month.
 */
export function isLineMonth(q: ActivityQuery): boolean {
  return (
    q.period === "counted" &&
    q.focus !== undefined &&
    idSchema.safeParse(q.focus).success &&
    q.q === "" &&
    filterCount(q) === 1
  );
}

/**
 * The query of another month from this one's header: the pocket's filter
 * stays where that month has rows for it (`holds`), else the whole month
 * shows. A line's month stays one.
 */
export function monthQuery(
  q: ActivityQuery,
  data: { current: MonthKey; holds: (month: MonthKey) => boolean },
  month: MonthKey,
): ActivityQuery {
  const plain = {
    ...EMPTY_QUERY,
    month: month === data.current ? null : month,
  };
  if (!q.focus || isSearching(withoutLineMonth(q)) || !data.holds(month))
    return plain;
  return isLineMonth(q)
    ? { ...plain, month, focus: q.focus, period: "counted" }
    : { ...plain, focus: q.focus };
}

const withoutLineMonth = (q: ActivityQuery): ActivityQuery =>
  isLineMonth(q) ? { ...q, period: null } : q;

/** The same view with no filter (the search and the month stay). */
export function withoutFilters(q: ActivityQuery): ActivityQuery {
  return { ...EMPTY_QUERY, month: q.month, q: q.q };
}

/**
 * _Ajoutée après clôture_: the live rows created or edited after the close
 * (`closedAt`). A deleted one can't be listed; the late change still counts
 * it.
 */
export function addedAfterClose<
  T extends { createdAt: string; updatedAt: string; deletedAt: string | null },
>(rows: readonly T[], closedAt: string): T[] {
  const at = Date.parse(closedAt);
  return rows.filter(
    (r) =>
      r.deletedAt === null &&
      (Date.parse(r.createdAt) > at || Date.parse(r.updatedAt) > at),
  );
}

/** _Période_'s days; null for _Tout_ (or none). */
export function periodRange(
  q: Pick<ActivityQuery, "period" | "from" | "to">,
  ctx: { today: IsoDate; rules: MonthStartRule[]; current: MonthKey },
): { from: IsoDate | null; to: IsoDate | null } | null {
  switch (q.period) {
    case "month": {
      const r = budgetMonthRange(ctx.current, ctx.rules);
      return { from: r.start, to: r.end };
    }
    case "lastMonth": {
      const r = budgetMonthRange(addMonths(ctx.current, -1), ctx.rules);
      return { from: r.start, to: r.end };
    }
    case "year": {
      const year = parseIsoDate(ctx.today)[0];
      return {
        from: `${year}-01-01` as IsoDate,
        to: `${year}-12-31` as IsoDate,
      };
    }
    case "custom":
      return { from: q.from, to: q.to };
    default:
      return null;
  }
}

/**
 * The month a figure's link lists, by the month its rows count for
 * (`countedMonthOf`), not by their dates; null for any other period.
 */
export function countedIn(
  q: Pick<ActivityQuery, "period" | "month">,
): MonthKey | null {
  return q.period === "counted" ? q.month : null;
}

/** GET transactions' query for the view: the month alone, or the search over every month. */
export function listQuery(
  q: ActivityQuery,
  ctx: { today: IsoDate; rules: MonthStartRule[]; current: MonthKey },
): TransactionsListQuery {
  if (!isSearching(q)) return { month: q.month ?? ctx.current };
  const out: TransactionsListQuery = {};
  if (isLineMonth(q) && q.focus) out.lineId = [q.focus];
  if (q.q) out.q = q.q;
  if (q.lines.length > 0) out.lineId = q.lines;
  if (q.unplanned) out.unplanned = "true";
  if (q.tags.length > 0) out.tagId = q.tags;
  if (q.accounts.length > 0) out.accountId = q.accounts;
  if (q.pots.length > 0) out.potId = q.pots;
  if (q.types.length > 0) out.type = q.types;
  const range = periodRange(q, ctx);
  if (range?.from) out.from = range.from;
  if (range?.to) out.to = range.to;
  return out;
}

/** The no-results state (patterns § No results): its headline and the one action. */
export function noResults(q: ActivityQuery): {
  title: string;
  action: "Effacer la recherche" | "Effacer les filtres";
} {
  const filtered = filterCount(q) > 0;
  if (q.q === "") {
    return {
      title: "Aucune opération avec ces filtres",
      action: "Effacer les filtres",
    };
  }
  return {
    title: `Aucune opération pour «${NARROW_NBSP}${q.q}${NARROW_NBSP}»`,
    // Filters are the likelier cause: they go first.
    action: filtered ? "Effacer les filtres" : "Effacer la recherche",
  };
}
