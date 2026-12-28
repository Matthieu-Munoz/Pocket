// Where each of _Découvrir Pocket_'s rows leads on Android: the real screen,
// not a copy of it. Pure: `openFeature` (DiscoverRoute) goes there.
import {
  type FeatureKey,
  type IsoDate,
  type LocalState,
  listMonthsOf,
  type MonthKey,
} from "@pocket/shared";
import { REPORTS_ROUTE } from "../reports/route";
import { SUBSCRIPTIONS_ROUTE } from "../subscriptions/row-tap";

/** A view of the Plan tab: one set of tabs, never a second one over this page. */
const plan = (view: "lines" | "ahead") =>
  ({ pathname: "/plan", params: { view } }) as const;

export type FeaturePlace =
  /** Under this page (the tabs, Réglages): it closes. */
  | {
      down:
        | "/"
        | "/activity"
        | "/accounts"
        | "/settings"
        | ReturnType<typeof plan>
        | typeof SUBSCRIPTIONS_ROUTE
        | typeof REPORTS_ROUTE;
    }
  /** Over it: back returns here. */
  | { over: "/add" | "/check-in" | "/phrase" | "/devices" | `/close/${string}` }
  /** A new line of this month. */
  | { line: MonthKey }
  /** _Tester un achat_, a sheet, which has no address. */
  | { sheet: "test" };

const PLACES: Record<
  Exclude<FeatureKey, "close" | "test" | "words" | "yearly">,
  FeaturePlace
> = {
  lines: { down: plan("lines") },
  month: { down: plan("lines") },
  subscriptions: { down: SUBSCRIPTIONS_ROUTE },
  project: { down: plan("ahead") },
  expense: { over: "/add" },
  tags: { down: "/activity" },
  search: { down: "/activity" },
  day: { down: "/accounts" },
  upcoming: { down: plan("ahead") },
  reports: { down: REPORTS_ROUTE },
  checkIn: { over: "/check-in" },
  devices: { over: "/devices" },
  export: { down: "/settings" },
};

export function featurePlace(
  key: FeatureKey,
  at: {
    state: LocalState;
    today: IsoDate;
    /** The 12 words are kept on this phone. */
    words: boolean;
  },
): FeaturePlace {
  switch (key) {
    case "words":
      return at.words ? { over: "/phrase" } : { down: "/settings" };
    case "test":
    case "yearly":
    case "close": {
      const months = listMonthsOf(at.state, at.today)?.months ?? [];
      const now = months.findIndex((m) => m.current);
      const current = months[now];
      // Before setup none has a month to read: Accueil offers setup.
      if (!current) return { down: "/" };
      if (key === "test") return { sheet: "test" };
      if (key === "yearly") return { line: current.month };
      // The month that ended, else the first one, whose page says when it ends.
      return { over: `/close/${months[Math.max(0, now - 1)]?.month}` };
    }
    default:
      return PLACES[key];
  }
}
