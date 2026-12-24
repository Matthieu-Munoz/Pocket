// Where a reminder's link opens (patterns.md § Tapping a notification;
// Phase 6 plan, Decisions): `pocket://ajouter` Add over Home,
// `pocket://point` the weekly check-in, `pocket://cloture` the close of the
// earliest past month not closed (Home when there is none). Setup not
// finished: setup instead. Pure; a link only opens a screen, it never writes.
import {
  type Account,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthToClose,
  type Settings,
} from "@pocket/shared";
import { isAddLink } from "@/ui/add/deep-link";
import { resumeTarget, setupStateOf } from "@/ui/setup/route";
import { SETUP_PHASE_STEPS } from "@/ui/setup/steps";

/** The weekly check-in's route (lane mobile-checkin's `app/check-in.tsx`). */
export const CHECK_IN_PATH = "/check-in";
export const ADD_PATH = "/add";
export const HOME_PATH = "/";

/** Android's own notification settings open it (`plugins/incoming-intents`). */
export const SETTINGS_PATH = "/settings";

export type ReminderLink = "ajouter" | "point" | "cloture" | "rappels";

/** What the phone knows when a link opens: null fields when it doesn't know yet. */
export type LinkContext = {
  settings: Pick<Settings, "setupStep" | "setupDoneAt"> | null;
  monthToClose: MonthKey | null;
};

/** The link's first path segment: `pocket://point`, `pocket:///point?x`, `/point` → `point`. */
function firstSegment(url: string): string {
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  return (
    (rest.split(/[?#]/)[0] ?? "").replace(/^\/+/, "").split("/")[0] ?? ""
  ).toLowerCase();
}

/** `point` or `cloture` (the reminders' own links) or `rappels`, else null. */
export function reminderLinkOf(
  url: string,
): Exclude<ReminderLink, "ajouter"> | null {
  const segment = firstSegment(url);
  return segment === "point" || segment === "cloture" || segment === "rappels"
    ? segment
    : null;
}

/** Any of the links a notification carries, else null. */
export function notificationLinkOf(url: string): ReminderLink | null {
  if (isAddLink(url)) return "ajouter";
  return reminderLinkOf(url);
}

/** What `LinkContext` needs from the phone's data. */
export function linkContext(
  data: {
    settings: Settings;
    closes: Parameters<typeof monthToClose>[0];
    rules: MonthStartRule[];
    accounts: Account[];
  } | null,
  today: IsoDate,
): LinkContext {
  if (!data) return { settings: null, monthToClose: null };
  return {
    settings: data.settings,
    monthToClose: monthToClose(data.closes, data, today),
  };
}

/** The route a reminder's link opens. */
export function reminderPath(link: ReminderLink, ctx: LinkContext): string {
  if (ctx.settings && ctx.settings.setupDoneAt === null) {
    return (
      resumeTarget(setupStateOf(ctx.settings), SETUP_PHASE_STEPS) ??
      `/setup/${SETUP_PHASE_STEPS[0]}`
    );
  }
  switch (link) {
    case "ajouter":
      return ADD_PATH;
    case "point":
      return CHECK_IN_PATH;
    case "rappels":
      return SETTINGS_PATH;
    case "cloture":
      return ctx.monthToClose ? `/close/${ctx.monthToClose}` : HOME_PATH;
  }
}
