// Home's pure decisions on the web (home.md): its links, the lines that can
// cover what is missing, and when the figure speaks. The words come from
// @pocket/shared; nothing here writes copy.
import {
  type Cents,
  formatMoney,
  type GroupColor,
  type Id,
  lineIcon,
  type MonthKey,
  type MoveOffer,
  type MoveSheetView,
  moveSheetView,
} from "@pocket/shared";
import type { HomeMonth } from "./home-data";

/** Home's URL for a month: `/` for the current one. */
export function homeHref(month: MonthKey, current: MonthKey): string {
  return month === current ? "/" : `/?month=${month}`;
}

/**
 * An operation's page (_Hors plan_, what the figure is made of, the Point's
 * purchases): there it can be given a line. Beside its month from large.
 */
export function operationHref(id: Id, month: MonthKey): string {
  return `/activity?month=${month}&tx=${id}`;
}

/** A line that can give, drawn as its bar (pocket-components § Move money sheet). */
export type CoverRow = {
  id: Id;
  name: string;
  icon: string;
  color: GroupColor;
  /** What it has left of its month's plan, 0 to 1; a saving is whole. */
  level: number;
  /** _105 €_. */
  amount: string;
  /** What one tap takes. */
  take: Cents;
  spoken: string;
};

export type CoverView = Pick<MoveSheetView, "title" | "subtitle" | "note"> & {
  /** Who gets it; null: the month itself is short. */
  target: { id: Id; name: string } | null;
  month: MonthKey;
  spending: CoverRow[];
  /** _Épargne pas encore versée_, with its title; null without one. */
  savings: { title: string; rows: CoverRow[] } | null;
};

export function coverView(offer: MoveOffer, data: HomeMonth): CoverView {
  const nameOf = (id: Id) => data.lines.find((l) => l.id === id)?.name ?? "";
  const target =
    offer.target === null
      ? null
      : { id: offer.target, name: nameOf(offer.target) };
  const view = moveSheetView({
    kind: data.monthKind,
    month: offer.month,
    target,
    over: offer.over,
    sources: offer.sources,
    lines: data.lines,
    selected: null,
    amount: offer.over,
  });
  const months = data.summary.monthLines ?? data.summary.lines;
  const rowOf = (
    row: NonNullable<MoveSheetView["spending"]>["rows"][number],
  ) => {
    const line = data.lines.find((l) => l.id === row.lineId);
    const group = data.groups.find((g) => g.id === line?.groupId);
    const planned =
      line?.kind === "spending"
        ? (months.find((p) => p.lineId === row.lineId)?.planned ?? 0)
        : row.room;
    return {
      id: row.lineId,
      name: row.name,
      icon: group ? lineIcon(line, group) : "more_horiz",
      color: group?.color ?? ("ardoise" as const),
      level: planned > 0 ? Math.min(1, row.room / planned) : 1,
      amount: formatMoney(row.room),
      take: row.take,
      spoken: row.spoken,
    };
  };
  return {
    title: view.title,
    subtitle: view.subtitle,
    note: view.note,
    target,
    month: offer.month,
    spending: view.spending?.rows.map(rowOf) ?? [],
    savings: view.savings && {
      title: view.savings.title,
      rows: view.savings.rows.map(rowOf),
    },
  };
}

/**
 * What the figure's polite live region says (home.md § Accessibility): the new
 * figure once after the person's own change (`changed`), never on arrival or a
 * month switch. `shown` is each render's month and figure; `said` is the
 * region's text.
 */
export type HeroVoice = {
  month: MonthKey;
  text: string;
  /** The person changed something; the next new figure is theirs to hear. */
  expecting: boolean;
  said: string;
};

export type HeroVoiceEvent =
  | { kind: "changed" }
  | { kind: "shown"; month: MonthKey; text: string }
  /** A new reading: whatever it says, the wait is over. */
  | { kind: "answered" };

export function heroVoiceStart(month: MonthKey, text: string): HeroVoice {
  return { month, text, expecting: false, said: "" };
}

export function heroVoice(state: HeroVoice, event: HeroVoiceEvent): HeroVoice {
  if (event.kind === "changed") return { ...state, expecting: true };
  // Comes after `shown` for the same answer: a figure the change didn't
  // move (a planned purchase) mustn't leave the next one spoken.
  if (event.kind === "answered") return { ...state, expecting: false };
  const { month, text } = event;
  // Another month: a new page to read, not a change to announce.
  if (month !== state.month) return heroVoiceStart(month, text);
  // The refresh hasn't brought a new figure (yet): keep waiting.
  if (text === state.text) return state;
  return { month, text, expecting: false, said: state.expecting ? text : "" };
}
