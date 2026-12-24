// Clôture as locked (D14; docs/design/prototypes/cloture-point, README ›
// Clôture; month-close.md § As locked), pure: the header, the pocket with
// Plan's bar of what really happened, the slips still to answer, the pots of
// _Où vont les 126,40 € ?_, the several bills' answer and _Novembre en
// détail_. Amounts in cents; the words are `CLOTURE_COPY`'s; TalkBack reads
// every amount from its cents (`spokenMoney`).
import {
  addMonths,
  CLOTURE_COPY as C,
  type Cents,
  type ClosePreview,
  type CloseShareView,
  capitalize,
  closeEquation,
  type DueItem,
  dayOrdinal,
  type FilledPocketView,
  filledPocket,
  formatMoney,
  type GroupColor,
  type Id,
  type IsoDate,
  type LeftoverSlip,
  type LeftoverSplit,
  lateChangeNote,
  type MonthKey,
  type MonthSnapshot,
  type MonthStartRule,
  monthName,
  parseIsoDate,
  parseMonthKey,
  pocketLevel,
  spokenMoney,
  UNDATED_COPY,
} from "@pocket/shared";
import { dayOf as dayAt } from "@/data/today";
import { captionLines, type SplitCaption } from "../plan/split-captions";

/** _novembre_. */
export function monthWord(month: MonthKey): string {
  return monthName(parseMonthKey(month)[1], "long");
}

const dayOf = (date: IsoDate) => parseIsoDate(date)[2];
const monthOfDate = (date: IsoDate) => monthName(parseIsoDate(date)[1], "long");

// ---- the header ----

/** _Clôturer novembre_ / _Du 5 novembre au 4 décembre_, or _Novembre_ / _Clôturé le 5 décembre_. */
export function closeHeader(
  snapshot: Pick<MonthSnapshot, "month" | "range">,
  closedAt: string | null,
): { title: string; subtitle: string } {
  const word = monthWord(snapshot.month);
  if (closedAt !== null) {
    const day = dayAt(closedAt);
    return {
      title: C.closedTitle(word),
      subtitle: C.closedOn(dayOf(day), monthOfDate(day)),
    };
  }
  const { start, end } = snapshot.range;
  return {
    title: C.title(word),
    subtitle: C.period(
      dayOf(start),
      monthOfDate(start),
      dayOf(end),
      monthOfDate(end),
    ),
  };
}

// ---- the pocket ----

export type ClosePartKey =
  | "fixed"
  | "everyday"
  | "unplanned"
  | "savings"
  | "left";

export type ClosePart = {
  key: ClosePartKey;
  /** Its caption under the bar; none for the leftover's yellow. */
  label: string | null;
  amount: Cents;
  /** Its width, 0..1 of the bar. */
  share: number;
};

export type CloseBarView = {
  parts: ClosePart[];
  /** Over: where the income ends on the bar, 0..1 (_tes revenus_). */
  income: number | null;
  spoken: string;
};

export type ClosePocketView = {
  /** _Il devrait rester_, _Reste de novembre_, _Il a manqué_. */
  label: string;
  /** While a bill isn't confirmed: the figure in pencil. */
  pencil: boolean;
  /** Unsigned. */
  amount: Cents;
  /** _sur 587,35 € de marge prévue_, or where it went once closed. */
  under: string | null;
  spoken: string;
  bar: CloseBarView;
};

export type ClosedOutcome = {
  /** The pot the choice named; null without one. */
  potName: string | null;
  /** The close's two amounts (`leftoverSplitOf`). */
  split: LeftoverSplit;
  /** The whole leftover kept for (or taken from) the next month. */
  carry: boolean;
};

const plannedOf = (items: readonly Pick<DueItem, "planned">[]) =>
  items.reduce((s, i) => s + i.planned, 0);

/** The pocket: the figure, what it is, and Plan's bar with what really happened. */
export function closePocketView(
  snapshot: MonthSnapshot & {
    unresolved?: readonly DueItem[];
    undone?: ClosePreview["undone"];
  },
  { closed }: { closed: ClosedOutcome | null },
): ClosePocketView {
  // A bill still to confirm counts at its plan while open (the close would skip it).
  // So does a purchase with no date not made.
  const bills = closed ? 0 : plannedOf(snapshot.unresolved ?? []);
  const undone = closed ? 0 : plannedOf(snapshot.undone ?? []);
  const pending = bills + undone;
  const value = snapshot.leftover - pending;
  const word = monthWord(snapshot.month);
  const next = monthWord(addMonths(snapshot.month, 1));
  const label =
    value < 0 ? C.missed : pending > 0 ? C.shouldRemain : C.remainOf(word);
  const margin =
    snapshot.planned.income -
    snapshot.planned.bills -
    snapshot.planned.spending -
    snapshot.planned.savings;
  let under: string | null;
  let underSpoken: string | null;
  if (!closed) {
    under = C.marginPlanned(formatMoney(margin));
    underSpoken = C.marginPlanned(spokenMoney(margin));
  } else if (snapshot.leftover === 0) {
    under = underSpoken = C.allUsed;
  } else if (closed.potName !== null) {
    const rest = Math.abs(closed.split.nextMonth);
    const over = closed.split.pot < 0 || snapshot.leftover < 0;
    under = C.putIn(
      closed.potName,
      rest ? formatMoney(rest) : null,
      next,
      over,
    );
    underSpoken = C.putIn(
      closed.potName,
      rest ? spokenMoney(rest) : null,
      next,
      over,
    );
  } else {
    under = underSpoken =
      snapshot.leftover < 0 ? C.catchUp(next) : C.keptFor(next);
  }
  const amount = Math.abs(value);
  return {
    label,
    pencil: pending > 0,
    amount,
    under,
    spoken: `${label} : ${spokenMoney(amount)}.${underSpoken ? ` ${underSpoken}.` : ""}`,
    bar: closeBar(snapshot, { bills, undone }, value),
  };
}

function closeBar(
  snapshot: MonthSnapshot,
  pending: { bills: Cents; undone: Cents },
  left: Cents,
): CloseBarView {
  const income = snapshot.income + snapshot.carriedIn + (snapshot.opening ?? 0);
  const out: [ClosePartKey, string, Cents][] = [
    ["fixed", C.split.fixed, snapshot.bills + pending.bills],
    [
      "everyday",
      C.split.everyday,
      snapshot.spending + snapshot.rolloverCarried + pending.undone,
    ],
    ["unplanned", C.split.unplanned, snapshot.unplanned],
    ["savings", C.split.savings, snapshot.savings],
  ];
  const spent = out.reduce((s, [, , a]) => s + Math.max(0, a), 0);
  const whole = Math.max(income, spent + Math.max(0, left), 1);
  const parts: ClosePart[] = out
    .filter(([, , a]) => a > 0)
    .map(([key, label, amount]) => ({
      key,
      label,
      amount,
      share: amount / whole,
    }));
  if (left > 0)
    parts.push({ key: "left", label: null, amount: left, share: left / whole });
  return {
    parts,
    income: spent > income && income > 0 ? income / whole : null,
    spoken: C.splitLabel(
      parts
        .filter((p) => p.label !== null)
        .map((p) => `${p.label} ${spokenMoney(p.amount)}`),
      spokenMoney(income),
    ),
  };
}

/** A caption on one line from this share; narrower parts take two. */
const ONE_LINE_FROM = 0.34;
/** A part under this share hides its caption (Épargne never), as the lock. */
const CAPTION_FROM = 0.13;

/** The captions under the bar's parts, as the lock: the yellow has none. */
export function closeCaptions(
  parts: readonly ClosePart[],
): SplitCaption<ClosePartKey>[] {
  const out: SplitCaption<ClosePartKey>[] = [];
  let start = 0;
  for (const { key, label, share } of parts) {
    if (label)
      out.push({
        kind: key,
        lines: share > ONE_LINE_FROM ? [label] : captionLines(label),
        start,
        end: start + share,
        align: "left",
        hidden: key !== "savings" && share < CAPTION_FROM,
      });
    start += share;
  }
  return out;
}

// ---- the slips ----

export type CloseSlip =
  | { key: string; kind: "bill"; name: string; item: DueItem }
  | { key: "bills"; kind: "bills"; name: string; items: DueItem[] }
  | {
      key: string;
      kind: "undated";
      name: string;
      lineId: Id;
      planned: Cents;
    }
  | { key: "left"; kind: "left"; name: string; leftover: LeftoverSlip };

/**
 * What the open month still asks, in order: the front one first. A purchase
 * with no date not made has its own slip, after the bills.
 */
export function closeSlips(
  preview: ClosePreview,
  lines: readonly { id: Id; name: string }[],
): CloseSlip[] {
  const nameOf = (lineId: Id) => lines.find((l) => l.id === lineId)?.name ?? "";
  const items = preview.unresolved;
  const toChoose = preview.leftover - (preview.alreadySent?.amount ?? 0);
  const leftover: LeftoverSlip =
    toChoose < 0 ? "over" : toChoose > 0 ? "left" : "none";
  const bills: CloseSlip[] =
    items.length > 1
      ? [
          {
            key: "bills",
            kind: "bills",
            name: C.slipBills(items.length),
            items,
          },
        ]
      : items.map((item) => ({
          key: `bill:${item.lineId}`,
          kind: "bill" as const,
          name: nameOf(item.lineId),
          item,
        }));
  const undone = (preview.undone ?? []).map((u) => ({
    key: `undated:${u.lineId}`,
    kind: "undated" as const,
    name: nameOf(u.lineId),
    ...u,
  }));
  return [
    ...bills,
    ...undone,
    { key: "left", kind: "left", name: C.slipLeftover(leftover), leftover },
  ];
}

/** _Prévue le 10 novembre, à confirmer_. */
export function dueText(item: Pick<DueItem, "dueDate">): string {
  return C.due(
    `le ${dayOrdinal(dayOf(item.dueDate))} ${monthOfDate(item.dueDate)}`,
  );
}

/** _Valider les 5_: validate what stays ticked (its own amount if changed), skip the rest. */
export function billsAnswer(
  items: readonly DueItem[],
  state: { off: ReadonlySet<Id>; amounts: Readonly<Record<Id, Cents>> },
): {
  validate: { lineId: Id; month: MonthKey; amount: Cents }[];
  skip: { lineId: Id; month: MonthKey }[];
} {
  return {
    validate: items
      .filter((i) => !state.off.has(i.lineId))
      .map((i) => ({
        lineId: i.lineId,
        month: i.month,
        amount: state.amounts[i.lineId] ?? i.planned,
      })),
    skip: items
      .filter((i) => state.off.has(i.lineId))
      .map((i) => ({ lineId: i.lineId, month: i.month })),
  };
}

// ---- the sharing's pots ----

export type SharePot = {
  id: Id;
  selected: boolean;
  /** Its balance once the share lands: _1 793,60 €_. */
  amount: string;
  /** The same, to count to. */
  after: Cents;
  /** _sur 3 000 €_; empty without a goal. */
  goal: string;
  name: string;
  /** The pot at the lower of its balance and `after`, `laterLevel` the higher. */
  view: FilledPocketView;
  spoken: string;
};

export type ShareSource = {
  id: Id;
  name: string;
  icon: string;
  color: GroupColor;
  balance: Cents;
  goal: Cents | null;
};

/** Comptes' filled pots for the choice: their levels now and after the share. */
export function sharePots(
  pots: CloseShareView["pots"],
  sources: readonly ShareSource[],
): SharePot[] {
  return pots.flatMap((p) => {
    const pot = sources.find((s) => s.id === p.id);
    if (!pot) return [];
    // The lock's `share()`: solid to the lower of now and after, light to the
    // higher. Without a goal, the higher is the full pot.
    const high = Math.max(pot.balance, p.after);
    const low = Math.min(pot.balance, p.after);
    const full = pot.goal ?? high;
    return [
      {
        id: p.id,
        selected: p.selected,
        amount: formatMoney(p.after),
        after: p.after,
        goal: pot.goal === null ? "" : C.goal(formatMoney(pot.goal)),
        name: pot.name,
        view: {
          ...filledPocket(pot),
          level: pocketLevel(low, full),
          laterLevel: pocketLevel(high, full),
        },
        spoken: C.potLabel(pot.name, spokenMoney(p.after)),
      },
    ];
  });
}

// ---- Novembre en détail ----

export type DetailLine = {
  key: string;
  /** A purchase outside the plan: its operation. Null for a line. */
  tx: Id | null;
  name: string;
  /** Its real amount; a bill to confirm, its plan in pencil. */
  amount: string;
  pencil: boolean;
  /** _sur 68 €_, only when the plan and the amount differ. */
  planned: string | null;
  /** _à confirmer_, _pas ce mois-ci_, _30 € passent en décembre_. */
  note: string | null;
  spoken: string;
};

export type DetailRow = {
  key: string;
  label: string;
  /** _+ 2 580 €_, _− 1 191,68 €_. */
  text: string;
  pencil: boolean;
  spoken: string;
  lines: DetailLine[];
};

export type CloseDetailView = {
  title: string;
  rows: DetailRow[];
  /** In pencil while a bill waits, like the pocket's figure. */
  total: { label: string; text: string; pencil: boolean; spoken: string };
};

const signed = (cents: Cents) =>
  `${cents < 0 ? "−" : "+"} ${formatMoney(Math.abs(cents))}`;
const signedSpoken = (cents: Cents) =>
  `${cents < 0 ? "moins" : "plus"} ${spokenMoney(Math.abs(cents))}`;

export function closeDetailView(
  snapshot: MonthSnapshot,
  ctx: {
    lines: readonly { id: Id; name: string; rollover?: boolean }[];
    rules?: MonthStartRule[];
    /** The month's purchases outside the plan. */
    unplanned: readonly { id: Id; name: string; amount: Cents }[];
    /** Open: the bills still to confirm, counted at their plan. */
    unresolved: readonly DueItem[];
    /** Open: the purchases with no date not made yet, at their plan too. */
    undone?: ClosePreview["undone"];
    /** Closed: the bills the close skipped. */
    skipped: readonly Id[];
  },
): CloseDetailView {
  const word = monthWord(snapshot.month);
  const next = monthWord(addMonths(snapshot.month, 1));
  const nameOf = (lineId: Id) =>
    ctx.lines.find((l) => l.id === lineId)?.name ?? "";
  const undone = new Set(ctx.undone?.map((u) => u.lineId));
  const waiting = new Map<Id, { planned: Cents }>(
    [...ctx.unresolved, ...(ctx.undone ?? [])].map((u) => [u.lineId, u]),
  );
  const skipped = new Set(ctx.skipped);
  const lineRows = (kind: MonthSnapshot["lines"][number]["kind"]) =>
    snapshot.lines
      .filter((l) => l.kind === kind)
      .filter(
        (l) =>
          l.planned !== 0 ||
          l.actual !== 0 ||
          waiting.has(l.lineId) ||
          skipped.has(l.lineId),
      )
      .map((l): DetailLine => {
        const wait = waiting.get(l.lineId);
        const amount = wait ? wait.planned : l.actual;
        const name = nameOf(l.lineId);
        const note = undone.has(l.lineId)
          ? UNDATED_COPY.notYet.toLowerCase()
          : wait
            ? C.toConfirm
            : skipped.has(l.lineId) && l.actual === 0
              ? C.notThisMonth
              : l.rolloverCarry > 0
                ? C.carries(formatMoney(l.rolloverCarry), next)
                : null;
        const planned = !wait && l.planned !== l.actual ? l.planned : null;
        return {
          key: l.lineId,
          tx: null,
          name,
          amount: formatMoney(amount),
          pencil: wait !== undefined,
          planned: planned === null ? null : C.goal(formatMoney(planned)),
          note,
          spoken: [
            name,
            spokenMoney(amount, { planned: wait !== undefined }),
            planned === null ? null : C.goal(spokenMoney(planned)),
            note === null
              ? null
              : l.rolloverCarry > 0 && !wait
                ? C.carries(spokenMoney(l.rolloverCarry), next)
                : note,
          ]
            .filter(Boolean)
            .join(", "),
        };
      });
  const bills = plannedOf(ctx.unresolved);
  const purchases = plannedOf(ctx.undone ?? []);
  const pending = bills + purchases;
  const row = (
    key: string,
    label: string,
    cents: Cents,
    lines: DetailLine[],
    pencil = false,
  ): DetailRow => ({
    key,
    label,
    text: signed(cents),
    pencil,
    spoken: `${label}, ${signedSpoken(cents)}`,
    lines,
  });
  const carries = snapshot.lines
    .filter((l) => l.rolloverCarry !== 0)
    .map(
      (l): DetailLine => ({
        key: l.lineId,
        tx: null,
        name: nameOf(l.lineId),
        amount: formatMoney(l.rolloverCarry),
        pencil: false,
        planned: null,
        note: null,
        spoken: `${nameOf(l.lineId)}, ${spokenMoney(l.rolloverCarry)}`,
      }),
    );
  const { terms } = closeEquation(snapshot, snapshot.month, ctx.rules);
  const opening = snapshot.opening ? terms[0] : undefined;
  const incoming = terms.find(
    (t) => t.label.startsWith("Reporté ") && !t.label.startsWith("Reporté sur"),
  );
  const rows = [
    ...(opening
      ? [row("opening", opening.label, snapshot.opening ?? 0, [])]
      : []),
    row("income", C.incomeRow, snapshot.income, lineRows("income")),
    ...(incoming
      ? [row("carriedIn", incoming.label, snapshot.carriedIn, [])]
      : []),
    row(
      "fixed",
      C.split.fixed,
      -(snapshot.bills + bills),
      lineRows("bill"),
      bills > 0,
    ),
    row(
      "everyday",
      C.split.everyday,
      -(snapshot.spending + purchases),
      lineRows("spending"),
      purchases > 0,
    ),
    row("savings", C.split.savings, -snapshot.savings, lineRows("savings")),
    row(
      "unplanned",
      C.split.unplanned,
      -snapshot.unplanned,
      ctx.unplanned.map((t) => ({
        key: t.id,
        tx: t.id,
        name: t.name,
        amount: formatMoney(t.amount),
        pencil: false,
        planned: null,
        note: null,
        spoken: `${t.name}, ${spokenMoney(t.amount)}`,
      })),
    ),
    ...(snapshot.rolloverCarried !== 0
      ? [row("carried", C.carriedTo(next), -snapshot.rolloverCarried, carries)]
      : []),
  ].filter((r) => r.text !== signed(0) || r.lines.length);
  const value = snapshot.leftover - pending;
  const label = value < 0 ? C.missed : C.remainOf(word);
  return {
    title: C.detailTitle(word),
    rows,
    total: {
      label,
      text: formatMoney(Math.abs(value), { centsMode: "always" }),
      pencil: waiting.size > 0,
      spoken: `${label} : ${spokenMoney(Math.abs(value))}`,
    },
  };
}

/** The month's late purchases: _Pharmacie, 12 €, ajoutée le 8 décembre : comptée en décembre._ */
export function lateLines(
  late: readonly { id: Id; name: string; amount: Cents; createdOn: IsoDate }[],
  into: MonthKey | null,
  net?: Cents | null,
): { key: string; tx: Id | null; text: string; spoken: string }[] {
  // A correction or deletion may also have changed the carry. The store's
  // net amount then explains it more accurately than the new purchases.
  if (
    !into ||
    (net !== undefined &&
      late.reduce((sum, t) => sum - t.amount, 0) !== (net ?? 0))
  ) {
    const text = lateChangeNote(net ?? null);
    if (!text || !net) return [];
    const sign = { sign: "ledger" } as const;
    return [
      {
        key: "net",
        tx: null,
        text,
        spoken: text.replace(formatMoney(net, sign), spokenMoney(net, sign)),
      },
    ];
  }
  const word = monthWord(into);
  return late.map((t) => {
    const date = `${dayOrdinal(dayOf(t.createdOn))} ${monthOfDate(t.createdOn)}`;
    return {
      key: t.id,
      tx: t.id,
      text: C.late(t.name, formatMoney(Math.abs(t.amount)), date, word),
      spoken: C.late(t.name, spokenMoney(Math.abs(t.amount)), date, word),
    };
  });
}

/** _Novembre_ capitalised, for the closed month's title. */
export const monthTitle = (month: MonthKey) => capitalize(monthWord(month));
