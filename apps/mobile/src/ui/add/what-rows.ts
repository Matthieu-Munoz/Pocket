// Screen 2's rows, _C’était quoi ?_ (add.md § Screen 2, § Edit mode; quick
// add § The flow): what each suggestion shows and says, _Créer « … »_ for a
// new name, _Sans nom, hors plan_ last; the snackbar after a save from
// them (where the money went); the emoji sheet's recents. Pure.
import {
  type Account,
  ADD_NONAME_COPY,
  addKeepsName,
  budgetMonthOf,
  type Cents,
  countedMonthOf,
  EXPENSE_NAME_MAX,
  formatMoney,
  type Group,
  guessEmoji,
  type Id,
  type IsoDate,
  isCounted,
  type Line,
  type LineProgress,
  lineIcon,
  lineLeft,
  lineMonthOf,
  lineProgress,
  type MonthInput,
  overChoice,
  progressToday,
  searchKey,
  spokenMoney,
  type Transaction,
  UNDATED_COPY,
  type WhatSuggestion,
} from "@pocket/shared";
import { monthInputFor } from "@/data/month-input";
import type { LocalData } from "@/data/view";
import type { RowAvatar } from "../activity/days";
import { ADD_COPY } from "./copy";
import { type AddType, lineFits, type WhatPick } from "./draft";

export type WhatRow = {
  /** `name:<key>`, `line:<id>`, `create` or `none`. */
  key: string;
  /** The name, else the line (_Créer « … »_, _Sans nom, hors plan_). */
  title: string;
  /**
   * The line, else _Hors plan_ (a bare line: none), then the account the
   * tap saves on when it isn't the options row's (_Courses · Carte
   * titres-restaurant_; a bare line: _Carte titres-restaurant_).
   */
  subtitle: string | null;
  /**
   * What's left on the line this period (_reste 13 €_); over its plan
   * (`over`), the overspend tag's _20 € de plus_ (round 2, item 7); a due
   * line's planned amount (`planned`, pencil). Null with no line.
   */
  trailing: { text: string; over: boolean; planned?: true } | null;
  avatar: RowAvatar;
  /** One TalkBack node: _Carrefour, Courses, reste 13 euros, enregistrer_. */
  spoken: string;
  /** What a tap gives the draft. */
  pick: WhatPick;
  /** Carries a name: a long-press changes its emoji (_Changer l’émoji_). */
  named: boolean;
  /** Edit mode: the current choice. */
  selected: boolean;
};

export type RowsOptions = {
  lines: Line[];
  accounts: Account[];
  /** The account the options row shows (the default, or one picked by hand). */
  accountId: Id | null;
  /**
   * The account a tap on a row saves on (`applyWhat(draft, pick, ctx)`):
   * a row says it in its subtitle when it isn't `accountId`, so nothing is
   * set silently (quick add § Screen 2). An account picked by hand wins
   * over any row, so then no row names one.
   */
  savesOn: (pick: WhatPick) => Id | null;
  /** _Remboursement_ is on: rows read _Remboursement · Courses_. */
  refund: boolean;
  /** Edit mode: a tap selects; rows speak _sélectionnée_ instead of _enregistrer_. */
  editing: boolean;
};

/** The parts a row is drawn from. */
type Parts = {
  key: string;
  title: string;
  lineId: Id | null;
  /** Under a name: the line or _Hors plan_; a bare line has none. */
  lead: boolean;
  /** A line offered for a new name: that name, said under it. */
  keeps?: string;
  emoji: string | null;
  due: { planned: Cents } | null;
  pick: WhatPick;
  named: boolean;
};

function rowOf(
  p: Parts,
  progress: ReadonlyMap<Id, LineProgress>,
  groups: Group[],
  opts: RowsOptions,
  selected = false,
): WhatRow {
  const line =
    p.lineId === null ? undefined : opts.lines.find((l) => l.id === p.lineId);
  const owner = line ? groups.find((g) => g.id === line.groupId) : undefined;
  // The line's own icon on its group's colour (D14.6).
  const group =
    line && owner ? { ...owner, icon: lineIcon(line, owner) } : undefined;

  const sub: string[] = [];
  if (opts.refund) sub.push(ADD_COPY.refund);
  if (p.lead) sub.push(line ? line.name : ADD_COPY.unplanned);
  if (p.keeps) sub.push(addKeepsName(p.keeps));
  // _Sans nom_ with its emoji (D14.7): _Hors plan · avec 🍕_.
  if (p.key === "none" && p.emoji !== null)
    sub.push(ADD_NONAME_COPY.withEmoji(p.emoji));
  const savesOn = opts.savesOn(p.pick);
  const account =
    savesOn !== null && savesOn !== opts.accountId
      ? opts.accounts.find((a) => a.id === savesOn)
      : undefined;
  if (account) sub.push(account.name);
  const subtitle = sub.length > 0 ? sub.join(" · ") : null;

  let trailing: WhatRow["trailing"] = null;
  let trailingSpoken: string | null = null;
  const lineProgressOf = line ? progress.get(line.id) : undefined;
  if (p.due) {
    trailing = {
      text: formatMoney(p.due.planned),
      over: false,
      planned: true,
    };
    trailingSpoken = spokenMoney(p.due.planned, { planned: true });
  } else if (lineProgressOf?.done && lineLeft(lineProgressOf) >= 0) {
    // One purchase, made: nothing is left of it, whatever it cost less.
    trailing = { text: UNDATED_COPY.made, over: false };
    trailingSpoken = UNDATED_COPY.made;
  } else if (lineProgressOf?.done === false) {
    const { planned } = lineProgressOf;
    trailing = { text: formatMoney(planned), over: false, planned: true };
    trailingSpoken = spokenMoney(planned, { planned: true });
  } else if (lineProgressOf) {
    const left = lineLeft(lineProgressOf);
    // Over its plan: the overspend tag, _20 € de plus_ (round 2, item 7).
    const over = overChoice(-left);
    trailing = over
      ? { text: over.text, over: true }
      : { text: ADD_COPY.left(formatMoney(left)), over: false };
    trailingSpoken = over ? over.spoken : ADD_COPY.left(spokenMoney(left));
  }

  const avatar: RowAvatar = group
    ? p.emoji === null
      ? { kind: "group", group }
      : { kind: "group", group, emoji: p.emoji }
    : { kind: "unplanned", emoji: p.emoji };

  const spoken = [p.title];
  if (subtitle) spoken.push(subtitle.split(" · ").join(", "));
  if (trailingSpoken) spoken.push(trailingSpoken);
  if (!opts.editing) spoken.push(ADD_COPY.rowSave);
  else if (selected) spoken.push(ADD_COPY.selected);

  return {
    key: p.key,
    title: p.title,
    subtitle,
    trailing,
    avatar,
    spoken: spoken.join(", "),
    pick: p.pick,
    named: p.named,
    selected,
  };
}

function partsOf(s: WhatSuggestion): Parts {
  if (s.kind === "name")
    return {
      key: `name:${s.key}`,
      title: s.name,
      lineId: s.memory.lineId,
      lead: true,
      emoji: s.memory.emoji,
      due: null,
      pick: { kind: "name", name: s.name, memory: s.memory },
      named: true,
    };
  return {
    key: `line:${s.line.id}`,
    title: s.line.name,
    lineId: s.line.id,
    lead: false,
    emoji: null,
    due: s.due ? { planned: s.planned } : null,
    pick: {
      kind: "line",
      lineId: s.line.id,
      due: s.due,
      planned: s.planned,
    },
    named: false,
  };
}

/**
 * A row with the emoji picked from the sheet (_Changer l’émoji_): it
 * shows, and the save carries it, so it becomes the name's memory. An unnamed
 * expense can carry its own emoji without creating a memory.
 */
export function withEmoji(row: WhatRow, emoji: string | null): WhatRow {
  if (row.pick.kind === "line") return row;
  // A line under _Créer_ keeps its own avatar; the name takes the emoji.
  if (row.pick.kind === "create" && row.key !== "create")
    return { ...row, pick: { ...row.pick, emoji } };
  const avatar: RowAvatar =
    row.avatar.kind === "group"
      ? emoji === null
        ? { kind: "group", group: row.avatar.group }
        : { kind: "group", group: row.avatar.group, emoji }
      : { kind: "unplanned", emoji };
  const pick: WhatPick =
    row.pick.kind === "name"
      ? { ...row.pick, memory: { ...row.pick.memory, emoji } }
      : { ...row.pick, emoji };
  if (row.key !== "none") return { ...row, avatar, pick };
  // _Sans nom_ says it under its title (D14.7): _Hors plan · avec 🍕_.
  const base = (row.subtitle?.split(" · ") ?? []).filter(
    (part) => part !== NONAME_HORS_PLAN && !part.startsWith(NONAME_WITH),
  );
  // Where `rowOf` says it: after _Remboursement_, before the account.
  const at = base[0] === ADD_COPY.refund ? 1 : 0;
  const subtitle =
    [
      ...base.slice(0, at),
      ...(emoji === null ? [] : [ADD_NONAME_COPY.withEmoji(emoji)]),
      ...base.slice(at),
    ].join(" · ") || null;
  return { ...withSubtitle(row, subtitle), avatar, pick };
}

/** _Hors plan_ and _avec _, the two parts of `ADD_NONAME_COPY.withEmoji`. */
const [NONAME_HORS_PLAN = "", NONAME_WITH = ""] =
  ADD_NONAME_COPY.withEmoji("").split(" · ");

/** The row with another subtitle, said where the old one was. */
function withSubtitle(row: WhatRow, subtitle: string | null): WhatRow {
  const said = (s: string | null) =>
    s ? `, ${s.split(" · ").join(", ")}` : "";
  const rest = row.spoken.slice(row.title.length + said(row.subtitle).length);
  return { ...row, subtitle, spoken: row.title + said(subtitle) + rest };
}

/** The suggestions as rows, in their order. */
export function whatRows(
  suggestions: WhatSuggestion[],
  progressByLine: ReadonlyMap<Id, LineProgress>,
  groups: Group[],
  opts: RowsOptions,
): WhatRow[] {
  return suggestions.map((s) =>
    rowOf(partsOf(s), progressByLine, groups, opts),
  );
}

const NONE_PARTS: Parts = {
  key: "none",
  title: ADD_COPY.noName,
  lineId: null,
  lead: false,
  emoji: null,
  due: null,
  pick: { kind: "none" },
  named: false,
};

/** _Sans nom, hors plan_: always last. */
export function noneRow(opts: RowsOptions, selected = false): WhatRow {
  return rowOf(NONE_PARTS, new Map(), [], opts, selected);
}

/** What the draft holds now, for edit mode's first row. */
export type CurrentChoice = {
  name: string;
  emoji: string | null;
  lineId: Id | null;
  accountId: Id | null;
};

/**
 * Where an emoji changed before saving is kept: by row key, and a _Créer_
 * row's by the name typed, so it doesn't follow on to the next name.
 */
export function emojiKeyOf(rowKey: string, query: string): string {
  return rowKey === "create" ? `create:${searchKey(query.trim())}` : rowKey;
}

/**
 * Edit mode's pinned row: the original's choice, as far as it still fits
 * the type on screen. After a switch whose line doesn't fit (Dépense to
 * Revenu), a name stays without its line, which is what a save keeps; a bare
 * line goes. None on a transfer, either side.
 */
export function pinnedOf(
  original: Pick<
    Transaction,
    "type" | "name" | "emoji" | "lineId" | "accountId"
  > | null,
  draft: { type: AddType; refund: boolean },
  lines: readonly Line[],
): CurrentChoice | undefined {
  if (!original || original.type === "transfer" || draft.type === "transfer")
    return undefined;
  const line =
    original.lineId === null
      ? undefined
      : lines.find((l) => l.id === original.lineId);
  const fits =
    line !== undefined &&
    lineFits(line, draft.type) &&
    !(draft.type === "expense" && draft.refund && line.kind !== "spending");
  const name = original.name ?? "";
  if (original.lineId !== null && !fits && name.trim() === "") return undefined;
  return {
    name,
    emoji: original.emoji,
    lineId: fits ? original.lineId : null,
    accountId: original.accountId,
  };
}

/** The key of the row a choice is: `name:<key>`, `line:<id>` or `none`. */
export function choiceKey(c: CurrentChoice): string {
  const name = c.name.trim();
  if (name !== "") return `name:${searchKey(name)}`;
  return c.lineId === null ? "none" : `line:${c.lineId}`;
}

function currentParts(c: CurrentChoice, lines: Line[]): Parts {
  const name = c.name.trim();
  if (name !== "")
    return {
      key: choiceKey(c),
      title: name,
      lineId: c.lineId,
      lead: true,
      emoji: c.emoji,
      due: null,
      pick: {
        kind: "name",
        name,
        memory: { lineId: c.lineId, emoji: c.emoji, accountId: c.accountId },
      },
      named: true,
    };
  const line =
    c.lineId === null ? undefined : lines.find((l) => l.id === c.lineId);
  if (line)
    return {
      key: choiceKey(c),
      title: line.name,
      lineId: line.id,
      lead: false,
      emoji: null,
      due: null,
      pick: { kind: "line", lineId: line.id, due: false, planned: 0 },
      named: false,
    };
  return c.emoji
    ? { ...NONE_PARTS, emoji: c.emoji, pick: { kind: "none", emoji: c.emoji } }
    : NONE_PARTS;
}

/**
 * Screen 2's list: in edit mode the original's choice pinned first (even
 * when it isn't among the suggestions) and not repeated, and the row of the
 * draft's choice selected (`selectedKey`): a tap selects in place, nothing
 * moves; the suggestions; with a query, _Créer « … »_ (the typed name,
 * trimmed, with its guessed emoji) unless that name is already remembered,
 * then the other lines, which save that name on them (WB-59);
 * _Sans nom, hors plan_ last.
 */
export function screenRows(i: {
  suggestions: WhatSuggestion[];
  /** The other lines, under _Créer_: a tap saves the typed name on one. */
  others?: readonly Line[];
  query: string;
  progress: ReadonlyMap<Id, LineProgress>;
  groups: Group[];
  opts: RowsOptions;
  /** Edit mode: the original's choice, pinned first. */
  pinned?: CurrentChoice;
  /**
   * Edit mode: the draft's choice now (a line picked in _Toutes les lignes_,
   * a name picked from a search since cleared), shown under the pinned row
   * when no other row is it.
   */
  current?: CurrentChoice;
  /** Edit mode: the key of the draft's choice (`choiceKey`). */
  selectedKey?: string | null;
}): WhatRow[] {
  const { progress, groups, opts } = i;
  const selectedKey = i.selectedKey ?? null;
  const at = (parts: Parts, key = parts.key) =>
    rowOf(parts, progress, groups, opts, key === selectedKey);
  const rows: WhatRow[] = [];
  let pinnedKey: string | null = null;
  if (i.pinned) {
    const parts = currentParts(i.pinned, opts.lines);
    pinnedKey = parts.key;
    rows.push(at(parts));
  }
  const suggested = i.suggestions.map(partsOf);
  // The name a save keeps: at most `EXPENSE_NAME_MAX` characters.
  const name = i.query.trim().slice(0, EXPENSE_NAME_MAX).trim();
  const key = searchKey(name);
  if (i.current) {
    const parts = currentParts(i.current, opts.lines);
    const shown =
      parts.key === "none" ||
      parts.key === pinnedKey ||
      (name !== "" && parts.key === `name:${key}`) ||
      suggested.some((p) => p.key === parts.key);
    // Searching, it shows only when it matches, like the pinned row.
    const matches = key === "" || searchKey(parts.title).includes(key);
    if (!shown && matches) rows.push(at(parts));
  }
  for (const parts of suggested) {
    if (parts.key !== pinnedKey) rows.push(at(parts));
  }

  if (
    name !== "" &&
    `name:${key}` !== pinnedKey &&
    !i.suggestions.some((s) => s.kind === "name" && s.key === key)
  ) {
    const emoji = guessEmoji(name);
    // Edit mode: already put on a line, it shows and keeps it.
    const lineId =
      i.current && choiceKey(i.current) === `name:${key}`
        ? i.current.lineId
        : null;
    const pick = { kind: "create" as const, name, emoji, lineId };
    rows.push(
      at(
        {
          key: "create",
          title: ADD_COPY.create(name),
          lineId,
          lead: true,
          emoji,
          due: null,
          pick,
          named: true,
        },
        `name:${key}`,
      ),
    );
    for (const line of i.others ?? [])
      if (line.id !== lineId)
        rows.push(
          at({
            key: `on:${line.id}`,
            title: line.name,
            lineId: line.id,
            lead: false,
            keeps: name,
            emoji: null,
            due: null,
            pick: { ...pick, lineId: line.id },
            named: false,
          }),
        );
  }
  if (pinnedKey !== "none") rows.push(at(NONE_PARTS));
  return rows;
}

/** What each line has spent and planned today, in its own month: Home's figures. */
export function progressNow(
  data: LocalData | null,
  today: IsoDate,
): Map<Id, LineProgress> {
  const input =
    data && data.rules.length > 0
      ? monthInputFor(data, budgetMonthOf(today, data.rules), today)
      : null;
  return new Map(
    input ? progressToday(input, today).map((p) => [p.lineId, p]) : [],
  );
}

/**
 * The snackbar's figure: `leftAfterSave` in the month the line is in today
 * (its account's own). Null when the row counts for another one: its figure
 * would go unnamed, so the snackbar says what was saved instead. Null too for
 * one dated before the first month's start: it moves no figure.
 */
export function savedLineLeft(
  data: LocalData,
  saved: Transaction,
  today: IsoDate,
  fromPot: Cents = 0,
): Cents | null {
  const line = data.lines.find((l) => l.id === saved.lineId);
  if (!line || data.rules.length === 0) return null;
  const month = lineMonthOf(line, today, data);
  if (countedMonthOf(saved, data) !== month) return null;
  if (!isCounted(saved, data)) return null;
  const input = monthInputFor(data, month, today);
  return input ? leftAfterSave(input, saved, today, fromPot) : null;
}

/**
 * What's left on the saved operation's line after it (its own month's
 * figures, the saved row in, an edit's original out): null when the line
 * has no progress (no line, a bill, an income line). A purchase with no date
 * is made by it: null too, unless it cost more than planned.
 */
export function leftAfterSave(
  input: MonthInput,
  tx: Transaction,
  today: IsoDate,
  /** Paid from a pot: the part the pot covers, which the line doesn't carry. */
  fromPot: Cents = 0,
): Cents | null {
  if (tx.lineId === null) return null;
  const transactions = [
    ...input.transactions.filter((t) => t.id !== tx.id),
    tx,
  ];
  const progress = lineProgress({ ...input, transactions }, today).find(
    (p) => p.lineId === tx.lineId,
  );
  if (!progress) return null;
  if (progress.done) {
    const under = progress.planned - progress.spent + fromPot;
    return under < 0 ? under : null;
  }
  return lineLeft(progress) + fromPot;
}

/** The snackbar's money is real money: its cents always show (D12). */
const ALWAYS = { centsMode: "always" } as const;

/**
 * The snackbar after a save from screen 2 (add.md § Entry points): the line
 * and what's left on it (_Courses : reste 8,80 €_) or over it (_Courses :
 * 2,40 € de dépassement_), or _Électricité validée : 71,20 €_ for a due line
 * it confirms; else the name (_Boulangerie enregistrée_,
 * _Vinted enregistré_); else the type (_Dépense enregistrée_).
 */
export function savedMessage(i: {
  tx: Pick<Transaction, "type" | "name" | "amount">;
  lineName: string | null;
  left: Cents | null;
  /** The line was due and unsettled before the save, which confirms it. */
  due?: boolean;
  /** The purchase of a line with no date: _Coiffeur : c’est fait, 22 €_. */
  made?: boolean;
}): string {
  if (i.due && i.lineName !== null)
    return ADD_COPY.savedDue(i.lineName, formatMoney(i.tx.amount, ALWAYS));
  if (i.made && i.lineName !== null && i.left === null)
    return UNDATED_COPY.noted(i.lineName, i.tx.amount);
  if (i.lineName !== null && i.left !== null)
    return i.left >= 0
      ? ADD_COPY.savedLeft(i.lineName, formatMoney(i.left, ALWAYS))
      : ADD_COPY.savedOver(i.lineName, formatMoney(-i.left, ALWAYS));
  const name = i.tx.name?.trim() ?? "";
  if (name !== "") return ADD_COPY.savedName(name, i.tx.type === "income");
  switch (i.tx.type) {
    case "refund":
      return ADD_COPY.saved.refund;
    case "income":
      return ADD_COPY.saved.income;
    case "transfer":
      return ADD_COPY.saved.transfer;
    default:
      return ADD_COPY.saved.expense;
  }
}

/**
 * A save that runs once at a time (Review focus 3): a double tap on a row,
 * or a row and the keyboard's action key in the same moment, save one
 * operation. `save` answers whether it saved: once it has, the gate stays
 * shut (Add is closing); a refused or failed save opens it again.
 */
export function onceAtATime<A extends unknown[]>(
  save: (...args: A) => Promise<boolean>,
): (...args: A) => Promise<void> {
  let state: "open" | "busy" | "done" = "open";
  return async (...args: A) => {
    if (state !== "open") return;
    state = "busy";
    let saved = false;
    try {
      saved = await save(...args);
    } finally {
      state = saved ? "done" : "open";
    }
  };
}
