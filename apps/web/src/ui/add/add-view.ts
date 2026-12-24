// What Add shows besides the draft: titles and confirmations by type, what
// a save says, the picker's list (add.md; pocket-components § Line picker;
// 09-content § Add and transactions). Pure.
import {
  type Account,
  budgetMonthOf,
  type Cents,
  dayLeftOut,
  formatMoney,
  type Group,
  type Id,
  type IsoDate,
  isUndated,
  type LikelyLine,
  type LikelyMode,
  type Line,
  type LineOverride,
  type LineProgress,
  likelyLines,
  lineLeft,
  lineMonthOf,
  type MonthKey,
  NBSP,
  type PendingTransfer,
  type PlanContext,
  type Pot,
  type PotWithBalance,
  planFor,
  plural,
  type RefundStart,
  scheduledIn,
  searchKey,
  type Tag,
  type Transaction,
  UNDATED_COPY,
} from "@pocket/shared";
import { type AddContext, type AddDraft, lineFits, modeOf } from "./draft";

/** Everything the server loads for Add (serializable). */
export type AddData = {
  today: IsoDate;
  closes: Pick<PlanContext["closes"][number], "month" | "reopenedAt">[];
  rules: AddContext["rules"];
  groups: Group[];
  /** Active and archived. */
  lines: Line[];
  overrides: LineOverride[];
  /** Active and archived (an edit may be on an archived one). */
  accounts: (Account & { balance?: Cents })[];
  /** With their balances and owed back (`listPots`). */
  pots: PotWithBalance[];
  /** Every pending transfer, done and deleted ones too (an edit's repay). */
  pendingTransfers: PendingTransfer[];
  defaultAccountId: Id | null;
  /** By last use, newest first (`GET tags`). */
  tags: Tag[];
  /**
   * The rows dated in the last 180 days (the suggestions' window) and those
   * counting for the current and previous budget months, deleted ones
   * included.
   */
  transactions: Transaction[];
  /** The spending lines as Home shows them today, each in its own month (what's left). */
  progress: LineProgress[];
  /** Edit mode: the transaction (null: it no longer exists). */
  edit?: Transaction | null;
  /** _Rembourser_ (`?refund=`): what the purchase gives its refund. */
  refund?: RefundStart | null;
};

export function addContext(data: AddData): AddContext {
  return {
    today: data.today,
    rules: data.rules,
    lines: data.lines,
    accounts: data.accounts,
    pots: data.pots,
    pendingTransfers: data.pendingTransfers,
    defaultAccountId: data.defaultAccountId,
    storedCountsFor: data.edit?.countsFor ?? null,
    anyMonth: Boolean(data.edit),
  };
}

export function planContextOf(data: AddData): PlanContext {
  return {
    rules: data.rules,
    groups: data.groups,
    lines: data.lines,
    overrides: data.overrides,
    transactions: data.transactions,
    carried: [],
    pendingTransfers: data.pendingTransfers,
    pots: data.pots,
    accounts: data.accounts,
    closes: [],
  };
}

/** The web dialog's title (add.md § Web layout, § Edit mode; 09-content). */
export function addTitle(
  draft: Pick<AddDraft, "type" | "refund">,
  editing: boolean,
): string {
  if (editing) {
    if (draft.type === "income") return "Modifier le revenu";
    if (draft.type === "transfer") return "Modifier le virement";
    return "Modifier la dépense";
  }
  if (draft.type === "income") return "Nouveau revenu";
  if (draft.type === "transfer") return "Nouveau virement";
  return draft.refund ? "Nouveau remboursement" : "Nouvelle dépense";
}

/**
 * The snackbar after saving a new operation (quick add § Screen 2; 09-content
 * § Add): where it went. A line with what's left: _Courses : reste 8,80 €_,
 * or _Sorties : 2,40 € de dépassement_; else a name: _Boulangerie
 * enregistrée_ (_Vinted enregistré_ for an income); else the type:
 * _Dépense enregistrée_. A transfer is _Virement enregistré_.
 */
export function savedMessage(
  draft: Pick<AddDraft, "type" | "refund"> & { name?: string },
  where: {
    line: Line | null;
    left: Cents | null;
    /** The line was due and unsettled before the save, which confirms it. */
    due?: boolean;
    amount?: Cents;
  } | null = null,
): string {
  if (draft.type === "transfer") return "Virement enregistré";
  const always = { centsMode: "always" } as const;
  const undated = where?.line ? isUndated(where.line) : false;
  if (where?.line && where.due && !undated && where.amount !== undefined) {
    // add.md § States: _Électricité validée : 71,20 €_.
    return `${where.line.name} validée${NBSP}: ${formatMoney(where.amount, always)}`;
  }
  if (where?.line && where.left !== null) {
    if (where.left < 0)
      return `${where.line.name}${NBSP}: ${formatMoney(-where.left, always)} de dépassement`;
    if (!undated)
      return `${where.line.name}${NBSP}: reste ${formatMoney(where.left, always)}`;
    // Made: nothing is left of a purchase with no date.
    if (!draft.refund && where.amount !== undefined)
      return UNDATED_COPY.noted(where.line.name, where.amount);
  }
  const name = draft.name?.trim() ?? "";
  if (name !== "") {
    return `${name} ${draft.type === "income" ? "enregistré" : "enregistrée"}`;
  }
  if (draft.type === "income") return "Revenu enregistré";
  return draft.refund ? "Remboursement enregistré" : "Dépense enregistrée";
}

/**
 * What's left on a line once a save lands, in the period its row showed
 * (`lineLeft`: this week for a weekly line, else the month): an expense
 * takes away what its pot doesn't cover, a refund gives back; a save dated
 * outside the week shown leaves it; one counting for another month than the
 * line's (`progress.month`) has none (null).
 */
export function leftAfterSave(
  progress: LineProgress,
  saved: {
    type: Transaction["type"];
    amount: Cents;
    date: IsoDate;
    countsFor: MonthKey | null;
  },
  fromPot: Cents = 0,
): Cents | null {
  // Another month's figure isn't the one shown: say what was saved instead.
  if (saved.countsFor !== progress.month) return null;
  // With no date, nothing is reserved once made: only what goes over is said.
  const left =
    progress.done === undefined
      ? lineLeft(progress)
      : progress.planned - progress.spent;
  const week = progress.week;
  if (week && (saved.date < week.start || saved.date > week.end)) return left;
  if (saved.type === "expense") return left - (saved.amount - fromPot);
  if (saved.type === "refund") return left + saved.amount;
  return left;
}

/** Likely lines per mode, computed once when Add opens and frozen (patterns § Likely lines). */
export type LikelyByMode = Record<
  Exclude<LikelyMode, "transfer">,
  LikelyLine[]
>;

export function likelyByMode(data: AddData): LikelyByMode {
  const ctx = planContextOf(data);
  const month = budgetMonthOf(data.today, data.rules);
  const of = (mode: LikelyMode) =>
    likelyLines({ mode, month, today: data.today, ctx });
  return { expense: of("expense"), refund: of("refund"), income: of("income") };
}

/** Transfer mode: the destination pot's savings line not settled this month. */
export function savingsLineFor(data: AddData, potId: Id): LikelyLine | null {
  const month = budgetMonthOf(data.today, data.rules);
  return (
    likelyLines({
      mode: "transfer",
      month,
      today: data.today,
      ctx: planContextOf(data),
      toPotId: potId,
    })[0] ?? null
  );
}

/**
 * Planned amounts by line (the pencil prefill, the picker), each in the month
 * the line is in today: its account's own, else the budget's.
 */
export function plannedByLine(data: AddData): Map<Id, Cents> {
  const ctx = planContextOf(data);
  const monthOf = (line: Line) => lineMonthOf(line, data.today, ctx);
  return new Map(
    [...new Set(data.lines.map(monthOf))].flatMap((month) =>
      planFor(month, ctx)
        .filter((p) => monthOf(p.line) === month)
        .map((p) => [p.line.id, p.planned] as const),
    ),
  );
}

/** The picker's live count for a screen reader: _0 ligne_, _1 ligne_, _2 lignes_. */
export function linesFound(count: number): string {
  return `${count} ${plural(count, "ligne")}`;
}

/**
 * The picker sheet's groups: lines of the mode active this month (each line's
 * own: its account may start its months on another day), in plan order. A line
 * whose day a change of start day moved to next month stays in: it can be
 * paid early.
 */
export type PickerGroup = { group: Group; lines: Line[] };

export function pickerGroups(
  data: Pick<AddData, "groups" | "lines" | "today" | "rules" | "accounts">,
  mode: LikelyMode,
  query: string,
): PickerGroup[] {
  const active = (line: Line) => {
    const month = lineMonthOf(line, data.today, data);
    return scheduledIn(line, month, data) || dayLeftOut(line, month, data);
  };
  const q = searchKey(query.trim());
  const groups = [...data.groups]
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return groups
    .map((group) => ({
      group,
      lines: data.lines
        .filter(
          (l) =>
            l.groupId === group.id &&
            l.archivedAt === null &&
            lineFits(l, mode) &&
            active(l) &&
            (q === "" || searchKey(l.name).includes(q)),
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .filter((g) => g.lines.length > 0);
}

/**
 * The planned amount waiting in pencil for the selected line, if any: a due
 * line or a purchase with no date not made yet (among `likely`, the mode's
 * likely lines), an income or a savings line.
 */
export function prefillFor(
  draft: AddDraft,
  likely: readonly LikelyLine[],
  planned: ReadonlyMap<Id, Cents>,
): Cents | null {
  if (draft.amountText !== "" || draft.lineId === null) return null;
  const mode = modeOf(draft);
  const due = likely.some(
    (l) => l.line.id === draft.lineId && (l.due || l.undone),
  );
  if (!due && mode !== "income" && mode !== "transfer") return null;
  const amount = planned.get(draft.lineId) ?? 0;
  return amount > 0 ? amount : null;
}

/** _De_ / _Vers_ options: accounts, each followed by its pots. */
export type SideOption = { value: string; label: string };

export function sideOptions(
  accounts: readonly Account[],
  pots: readonly Pot[],
): SideOption[] {
  return accounts.flatMap((a) => [
    { value: `account:${a.id}`, label: a.name },
    ...pots
      .filter((p) => p.accountId === a.id && p.archivedAt === null)
      .map((p) => ({
        value: `pot:${p.id}`,
        // Pots sit under their account (patterns § Pickers): indented.
        label: `   ${p.name}`,
      })),
  ]);
}

export function sideValue(side: { account: Id } | { pot: Id } | null): string {
  if (!side) return "";
  return "account" in side ? `account:${side.account}` : `pot:${side.pot}`;
}

export function parseSide(value: string): { account: Id } | { pot: Id } | null {
  const [kind, id] = value.split(":");
  if (!id) return null;
  if (kind === "account") return { account: id as Id };
  if (kind === "pot") return { pot: id as Id };
  return null;
}

/**
 * How Add leaves (add.md § Routes): back to the page it came from (the page
 * under the dialog, or an app page that linked to it), or a replace (to Plan
 * or the edited row) when there is none: a link from elsewhere, a new tab
 * with no history.
 */
export function leaveBy(opts: {
  container: "dialog" | "page";
  referrer: string;
  origin: string;
  canGoBack: boolean;
}): "back" | "replace" {
  if (!opts.canGoBack) return "replace";
  if (opts.container === "dialog") return "back";
  let from: string | null = null;
  try {
    from = new URL(opts.referrer).origin;
  } catch {}
  return from === opts.origin ? "back" : "replace";
}
