// What Add shows besides the draft: titles and confirmations by type, the
// line chips and their labels, the picker's list (add.md; pocket-components
// § Line picker; 09-content § Add and transactions). Pure.
import {
  type Account,
  budgetMonthOf,
  type Cents,
  type Group,
  type Id,
  type IsoDate,
  type LikelyLine,
  type LikelyMode,
  type Line,
  type LineOverride,
  likelyLines,
  type MonthKey,
  occursIn,
  type PendingTransfer,
  type PlanContext,
  type Pot,
  type PotWithBalance,
  planFor,
  searchKey,
  spokenMoney,
  type Tag,
  type Transaction,
} from "@pocket/shared";
import { type AddContext, type AddDraft, lineFits, modeOf } from "./draft";

/** Everything the server loads for Add (serializable). */
export type AddData = {
  today: IsoDate;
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
  /** The current and previous budget months, deleted ones included. */
  transactions: Transaction[];
  /** Edit mode: the transaction (null: it no longer exists). */
  edit?: Transaction | null;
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

/** The snackbar after saving a new operation (patterns § After saving). */
export function savedMessage(draft: Pick<AddDraft, "type" | "refund">): string {
  if (draft.type === "income") return "Revenu enregistré";
  if (draft.type === "transfer") return "Virement enregistré";
  return draft.refund ? "Remboursement enregistré" : "Dépense enregistrée";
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

/** Planned amounts this month, by line (the pencil prefill, the picker). */
export function plannedByLine(data: AddData): Map<Id, Cents> {
  const month = budgetMonthOf(data.today, data.rules);
  return new Map(
    planFor(month, planContextOf(data)).map((p) => [p.line.id, p.planned]),
  );
}

/** One chip of the line picker. */
export type LineChip =
  | { kind: "unplanned" }
  | { kind: "line"; line: Line; due: boolean; planned: Cents };

/** Five chips at most, then _Autre ligne…_ (pocket-components § Line picker). */
export const MAX_LINE_CHIPS = 5;

/**
 * The chips in order: _Hors plan_ first when editing an operation that has a
 * line (to remove it); the first five likely lines; a line chosen in the
 * picker takes the fifth place, so the choice is visible.
 */
export function lineChips(input: {
  likely: readonly LikelyLine[];
  selected: Line | null;
  /** Edit mode, the operation has a line. */
  offerUnplanned: boolean;
  planned: ReadonlyMap<Id, Cents>;
}): LineChip[] {
  const chips: LineChip[] = input.likely.slice(0, MAX_LINE_CHIPS).map((l) => ({
    kind: "line",
    line: l.line,
    due: l.due,
    planned: l.planned,
  }));
  const { selected } = input;
  if (
    selected &&
    !chips.some((c) => c.kind === "line" && c.line.id === selected.id)
  ) {
    const chip: LineChip = {
      kind: "line",
      line: selected,
      due: false,
      planned: input.planned.get(selected.id) ?? 0,
    };
    if (chips.length >= MAX_LINE_CHIPS) chips[MAX_LINE_CHIPS - 1] = chip;
    else chips.push(chip);
  }
  return input.offerUnplanned ? [{ kind: "unplanned" }, ...chips] : chips;
}

/**
 * A line chip's accessible name: the name, and for a due line its state and
 * plan (_Électricité, à valider aujourd’hui, 68 euros prévus_). Selection is
 * the chip's pressed state.
 */
export function chipLabel(
  chip: Extract<LineChip, { kind: "line" }>,
  dueDate: IsoDate | null,
  today: IsoDate,
): string {
  return `${chip.line.name}${chipStatus(chip, dueDate, today) ?? ""}`;
}

/**
 * What a due chip says after the name (_, à valider, 68 euros prévus_), as
 * hidden text: the name comes from the chip's content, so it holds the
 * visible label (WCAG 2.5.3), and the pencil amount is spoken in words.
 */
export function chipStatus(
  chip: Extract<LineChip, { kind: "line" }>,
  dueDate: IsoDate | null,
  today: IsoDate,
): string | null {
  if (!chip.due) return null;
  const when = dueDate === today ? "à valider aujourd’hui" : "à valider";
  return `, ${when}, ${spokenMoney(chip.planned, { planned: true })}`;
}

/** The picker sheet's groups: lines of the mode active this month, in plan order. */
export type PickerGroup = { group: Group; lines: Line[] };

export function pickerGroups(
  data: Pick<AddData, "groups" | "lines" | "today" | "rules">,
  mode: LikelyMode,
  query: string,
): PickerGroup[] {
  const month: MonthKey = budgetMonthOf(data.today, data.rules);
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
            occursIn(l, month) &&
            (q === "" || searchKey(l.name).includes(q)),
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .filter((g) => g.lines.length > 0);
}

/** The planned amount waiting in pencil for the selected line, if any. */
export function prefillFor(
  draft: AddDraft,
  chips: readonly LineChip[],
  planned: ReadonlyMap<Id, Cents>,
): Cents | null {
  if (draft.amountText !== "" || draft.lineId === null) return null;
  const chip = chips.find(
    (c) => c.kind === "line" && c.line.id === draft.lineId,
  );
  const mode = modeOf(draft);
  const due = chip?.kind === "line" && chip.due;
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
