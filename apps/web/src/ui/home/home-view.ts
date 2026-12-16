// Home's pure decisions on the web (home.md): which month the page shows,
// what _À venir_ lists, and when the hero speaks. The words come from the
// home-shared helpers in @pocket/shared; nothing here writes copy.
import {
  type DueItem,
  type Id,
  type MonthInfo,
  type MonthKey,
  monthKeySchema,
} from "@pocket/shared";
import { lineActivityHref, unplannedActivityHref } from "@/ui/activity/links";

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

/**
 * The negative hero's named part (home.md § Interactions, audit M1):
 * Activity filtered on that line, or on hors plan, for the month, the same
 * filter as the line row's or the _Hors plan_ row's tap.
 */
export function heroContributorHref(
  target: Id | "unplanned",
  month: MonthKey,
): string {
  return target === "unplanned"
    ? unplannedActivityHref(month)
    : lineActivityHref(target, month);
}

/** _À venir ce mois-ci_: items still due or upcoming, in the engine's order. */
export function upcomingItems(due: readonly DueItem[]): DueItem[] {
  return due.filter((d) => d.status === "due" || d.status === "upcoming");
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
 * The pending-transfers banner shows while there is any, unless ✕ closed it
 * for this very set (`pendingTransfersKey`): it comes back when the set
 * changes (home.md § Banners).
 */
export function bannerShown(key: string, dismissed: string | null): boolean {
  return key !== "" && key !== dismissed;
}
