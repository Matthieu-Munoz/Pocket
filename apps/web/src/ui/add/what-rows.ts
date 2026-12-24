// The rows of _C’était quoi ?_, Add's screen 2 on the web (quick add §
// Screen 2; add.md § Screen 2, § Web layout): the shared suggestions as
// list rows, then _Créer « … »_ while searching, then _Sans nom, hors plan_.
// Pure: the list component only draws them.
import {
  ADD_NONAME_COPY,
  addKeepsName,
  budgetMonthOf,
  EXPENSE_NAME_MAX,
  formatMoney,
  guessEmoji,
  type Id,
  type LikelyMode,
  type Line,
  lineIcon,
  lineLeft,
  linesForNewName,
  NARROW_NBSP,
  overChoice,
  searchKey,
  spokenMoney,
  UNDATED_COPY,
  type WhatSuggestion,
  whatSuggestions,
} from "@pocket/shared";
import type { RowAvatar } from "@/ui/activity/rows";
import { type AddData, addContext, planContextOf } from "./add-view";
import { type AddDraft, applyWhat, lineFits, type WhatPick } from "./draft";

/** 09-content § Add: screen 2's last row. */
export const NONE_TITLE = "Sans nom, hors plan";
/** 09-content: a row with no line. */
const UNPLANNED = "Hors plan";
/** Quick add § Types: with _Remboursement_ on, every row says so first. */
const REFUND = "Remboursement";

/** A row's subtitle parts joined, _Remboursement_ leading a refund's; null when empty. */
function subtitleOf(
  parts: (string | null | undefined)[],
  refund: boolean,
): string | null {
  return (
    [refund ? REFUND : null, ...parts]
      .filter((p): p is string => Boolean(p))
      .join(" · ") || null
  );
}

export type WhatRow = {
  /** Stable while the list is open: `name:<searchKey>`, `line:<id>`, `create`, `on:<line id>`, `none`. */
  key: string;
  /** What a tap (or Enter) gives the draft. */
  pick: WhatPick;
  title: string;
  /**
   * _Remboursement_ in refund mode, then the line, else _Hors plan_, and the
   * account when it isn't the one shown; null for a bare expense line with
   * nothing to add.
   */
  subtitle: string | null;
  /**
   * What is left on the row's line this period (_reste 13 €_); over its
   * plan (`over`), the overspend tag's _20 € de plus_ (round 2, item 7); a
   * due line's plan in pencil.
   */
  trailing: { text: string; pencil: boolean; over?: true } | null;
  avatar: RowAvatar;
  /** The row's accessible name: _Carrefour, Courses, reste 13 euros, enregistrer_. */
  spoken: string;
  /** A row with a name (remembered or _Créer_). */
  named: boolean;
  /** The emoji this row would save. */
  emoji: string | null;
};

const whatInput = (data: AddData, mode: LikelyMode, query: string) => ({
  mode,
  month: budgetMonthOf(data.today, data.rules),
  today: data.today,
  ctx: planContextOf(data),
  query,
});

/** The suggestions for a mode and a query, as of `data.today` (frozen by the caller). */
export const whatSuggestionsFor = (
  data: AddData,
  mode: LikelyMode,
  query: string,
): WhatSuggestion[] => whatSuggestions(whatInput(data, mode, query));

/** The lines that stay under _Créer « … »_ (WB-59). */
export const linesForNewNameFor = (
  data: AddData,
  mode: LikelyMode,
  query: string,
) => linesForNewName(whatInput(data, mode, query));

/** A suggestion as a pick. */
export function pickOf(s: WhatSuggestion): WhatPick {
  return s.kind === "name"
    ? { kind: "name", name: s.name, memory: s.memory }
    : { kind: "line", lineId: s.line.id, due: s.due, planned: s.planned };
}

/** A pick's key: two picks with the same key are the same row. */
export function keyOf(pick: WhatPick): string {
  switch (pick.kind) {
    case "name":
      return `name:${searchKey(pick.name.trim())}`;
    case "line":
      return `line:${pick.lineId}`;
    case "create":
      return "create";
    case "none":
      return "none";
  }
}

/**
 * Where an emoji changed before saving is kept: by row key, and a _Créer_
 * row's by the name typed, so it doesn't follow on to the next name.
 */
export function emojiKeyOf(rowKey: string, query: string): string {
  return rowKey === "create" ? `create:${searchKey(query.trim())}` : rowKey;
}

/**
 * A first row (edit mode's own choice, a line picked in the sheet) as far as
 * it still fits the mode after a type switch: a name or a new name keeps
 * itself without a line that doesn't fit, which is what a save keeps; a bare
 * line that doesn't fit goes (null).
 */
export function fitFirst(
  pick: WhatPick,
  mode: LikelyMode,
  lines: readonly Line[],
): WhatPick | null {
  const fits = (lineId: Id | null) => {
    if (lineId === null) return true;
    const line = lines.find((l) => l.id === lineId);
    return line !== undefined && lineFits(line, mode);
  };
  switch (pick.kind) {
    case "line":
      return fits(pick.lineId) ? pick : null;
    case "name":
      return fits(pick.memory.lineId)
        ? pick
        : { ...pick, memory: { ...pick.memory, lineId: null } };
    case "create":
      return fits(pick.lineId) ? pick : { ...pick, lineId: null };
    case "none":
      return pick;
  }
}

/**
 * Edit mode (and a line known on opening): the draft's own choice, shown
 * first and selected (add.md § Edit mode).
 */
export function editRowFor(
  draft: Pick<AddDraft, "name" | "emoji" | "lineId" | "accountId">,
): WhatPick {
  const name = draft.name.trim();
  if (name !== "") {
    return {
      kind: "name",
      name,
      memory: {
        lineId: draft.lineId,
        emoji: draft.emoji,
        accountId: draft.accountId,
      },
    };
  }
  if (draft.lineId !== null) {
    return { kind: "line", lineId: draft.lineId, due: false, planned: 0 };
  }
  return draft.emoji ? { kind: "none", emoji: draft.emoji } : { kind: "none" };
}

/** A row's spoken end: a tap saves (new operations) or selects (edits). */
export type WhatAction = "save" | "select";

function spokenOf(
  parts: (string | null | undefined)[],
  action: WhatAction,
): string {
  // The subtitle's middle dots are read as commas, as on the phone.
  const text = parts
    .filter((p): p is string => Boolean(p))
    .map((p) => p.split(" · ").join(", "))
    .join(", ");
  return action === "save" ? `${text}, enregistrer` : text;
}

/** _Créer « Pressing »_ for what was typed, or null when it's only spaces. */
export function createRow(
  query: string,
  action: WhatAction,
  emoji?: string | null,
  refund = false,
): WhatRow | null {
  const name = query.trim().slice(0, EXPENSE_NAME_MAX).trim();
  if (name === "") return null;
  const chosen = emoji === undefined ? guessEmoji(name) : emoji;
  const title = `Créer «${NARROW_NBSP}${name}${NARROW_NBSP}»`;
  const subtitle = subtitleOf([UNPLANNED], refund);
  return {
    key: "create",
    pick: { kind: "create", name, emoji: chosen, lineId: null },
    title,
    subtitle,
    trailing: null,
    avatar: { kind: "unplanned", emoji: chosen },
    spoken: spokenOf([title, subtitle], action),
    named: true,
    emoji: chosen,
  };
}

/**
 * The rows, in order: `first` (edit mode's own choice, and a line picked
 * in _Toutes les lignes_ while selecting) when given; the suggestions (at most eight, already ranked); _Créer « … »_
 * while a query is typed that no remembered name already is, then the other
 * lines (`others`), which save that name on them; _Sans nom,
 * hors plan_ last. `emojis` holds manual choices by row key until save.
 */
export function whatRows(input: {
  data: AddData;
  /** The draft as it stands before any pick: the account it shows. */
  draft: AddDraft;
  mode: LikelyMode;
  query: string;
  suggestions: readonly WhatSuggestion[];
  /** The other lines, under _Créer_: a tap saves the typed name on one. */
  others?: readonly (WhatSuggestion & { kind: "line" })[];
  action: WhatAction;
  first?: readonly WhatPick[];
  /**
   * Selecting: the draft's choice now (a line from _Toutes les lignes_, a
   * name picked from a search since cleared), under the first rows when no
   * other row is it.
   */
  current?: WhatPick;
  emojis?: ReadonlyMap<string, string | null>;
}): WhatRow[] {
  const { data, draft, action, emojis } = input;
  const refund = input.mode === "refund";
  const ctx = addContext(data);
  const lineOf = (id: Id | null): Line | undefined =>
    id === null ? undefined : data.lines.find((l) => l.id === id);

  const withEmoji = (pick: WhatPick): WhatPick => {
    const emoji = emojis?.get(keyOf(pick));
    if (emoji === undefined) return pick;
    if (pick.kind === "name") {
      return { ...pick, memory: { ...pick.memory, emoji } };
    }
    if (pick.kind === "create" || pick.kind === "none")
      return { ...pick, emoji };
    return pick;
  };

  /** `keeps`: a line's row that saves the new name on it, said under it. */
  const rowOf = (
    raw: WhatPick,
    keeps?: WhatPick & { kind: "create" },
  ): WhatRow => {
    const pick = withEmoji(raw);
    if (pick.kind === "create") {
      const base = createRow(pick.name, action, pick.emoji, refund) as WhatRow;
      // Its line picked with _Ligne…_ (selecting: an edit).
      const line = lineOf(pick.lineId);
      if (!line) return base;
      const group = data.groups.find((g) => g.id === line.groupId);
      const subtitle = subtitleOf([line.name], refund);
      return {
        ...base,
        pick,
        subtitle,
        avatar: group
          ? {
              kind: "group",
              color: group.color,
              icon: lineIcon(line, group),
              emoji: pick.emoji,
            }
          : base.avatar,
        spoken: spokenOf([base.title, subtitle], action),
      };
    }
    const after = applyWhat(draft, pick, ctx);
    const line = lineOf(after.lineId);
    const account =
      after.accountId !== draft.accountId && after.accountId !== null
        ? (data.accounts.find((a) => a.id === after.accountId)?.name ?? null)
        : null;
    const named = pick.kind === "name";
    const emoji = after.emoji;
    const title =
      pick.kind === "name"
        ? pick.name.trim()
        : pick.kind === "line"
          ? (line?.name ?? UNPLANNED)
          : NONE_TITLE;
    // Sans nom's emoji is said where it shows (D14.7): _Hors plan · avec 🍕_.
    const lead =
      pick.kind === "none" && emoji
        ? ADD_NONAME_COPY.withEmoji(emoji)
        : named
          ? (line?.name ?? UNPLANNED)
          : keeps
            ? addKeepsName(keeps.name)
            : null;
    const subtitle = subtitleOf([lead, account], refund);

    let trailing: WhatRow["trailing"] = null;
    let trailingSpoken: string | null = null;
    const progress = line
      ? data.progress.find((p) => p.lineId === line.id)
      : undefined;
    if (pick.kind === "line" && pick.due && pick.planned > 0) {
      trailing = { text: formatMoney(pick.planned), pencil: true };
      trailingSpoken = spokenMoney(pick.planned, { planned: true });
    } else if (progress?.done && lineLeft(progress) >= 0) {
      // One purchase, made: nothing is left of it, whatever it cost less.
      trailing = { text: UNDATED_COPY.made, pencil: false };
      trailingSpoken = UNDATED_COPY.made;
    } else if (progress?.done === false) {
      const { planned } = progress;
      trailing = { text: formatMoney(planned), pencil: true };
      trailingSpoken = spokenMoney(planned, { planned: true });
    } else if (progress && pick.kind !== "none") {
      const left = lineLeft(progress);
      // Over its plan: the overspend tag, _20 € de plus_ (round 2, item 7).
      const over = overChoice(-left);
      trailing = over
        ? { text: over.text, pencil: false, over: true }
        : { text: `reste ${formatMoney(left)}`, pencil: false };
      trailingSpoken = over ? over.spoken : `reste ${spokenMoney(left)}`;
    }

    const group = line
      ? data.groups.find((g) => g.id === line.groupId)
      : undefined;
    const avatar: RowAvatar = group
      ? {
          kind: "group",
          color: group.color,
          icon: lineIcon(line, group),
          emoji,
        }
      : { kind: "unplanned", emoji };

    return {
      key: keeps ? `on:${keeps.lineId}` : keyOf(pick),
      pick: keeps ?? pick,
      title,
      subtitle,
      trailing,
      avatar,
      spoken: spokenOf([title, subtitle, trailingSpoken], action),
      named,
      emoji,
    };
  };

  const rows: WhatRow[] = [];
  const seen = new Set<string>();
  const push = (row: WhatRow | null) => {
    if (!row || seen.has(row.key)) return;
    seen.add(row.key);
    rows.push(row);
  };
  const typed = searchKey(input.query.trim());
  // While searching, the draft's own rows show only when they match.
  for (const pick of input.first ?? []) {
    const own = rowOf(pick);
    if (typed === "" || searchKey(own.title).includes(typed)) push(own);
  }
  const suggested = input.suggestions.map((s) => rowOf(pickOf(s)));
  if (input.current) {
    const now = rowOf(input.current);
    const listed = suggested.some((r) => r.key === now.key);
    const matches = typed === "" || searchKey(now.title).includes(typed);
    if (!listed && matches) push(now);
  }
  for (const row of suggested) push(row);
  if (typed !== "" && !seen.has(`name:${typed}`)) {
    push(
      createRow(
        input.query,
        action,
        emojis?.get(emojiKeyOf("create", input.query)),
        refund,
      ),
    );
    const made = rows.find((r) => r.key === "create")?.pick;
    if (made?.kind === "create")
      for (const { line } of input.others ?? [])
        if (line.id !== made.lineId)
          push(
            rowOf(
              { kind: "line", lineId: line.id, due: false, planned: 0 },
              { ...made, lineId: line.id },
            ),
          );
  }
  push(rowOf({ kind: "none" }));
  return rows;
}

/**
 * The highlighted row after a key in the search field (up and down, no
 * wrapping), or null when the key belongs to the field (Home, End and the
 * side arrows move its caret).
 */
export function nextActive(
  key: string,
  index: number,
  count: number,
): number | null {
  const last = Math.max(0, count - 1);
  switch (key) {
    case "ArrowDown":
      return Math.min(last, index + 1);
    case "ArrowUp":
      return Math.max(0, index - 1);
    default:
      return null;
  }
}
