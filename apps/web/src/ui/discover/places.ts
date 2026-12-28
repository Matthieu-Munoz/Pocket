// Where each of _Découvrir Pocket_'s rows leads on the web: the real screen,
// not a copy of it.
import {
  type FeatureKey,
  type IsoDate,
  type LocalState,
  listMonthsOf,
} from "@pocket/shared";
// Its types only: read from here, its code would leave Réglages' own for a
// module every visit to it pays for.
import type { DATA_HREF, DEVICES_HREF } from "@/ui/settings/settings-view";

/** What this browser holds of the 12 words: `lost`, it only knows they were noted. */
export type WordsHere = "noted" | "kept" | "lost" | null;

const PLACES: Record<
  Exclude<FeatureKey, "close" | "test" | "words">,
  string
> = {
  lines: "/plan",
  month: "/plan",
  subscriptions: "/subscriptions",
  yearly: "/plan#line=new",
  project: "/ahead",
  expense: "/add",
  tags: "/activity",
  search: "/activity",
  day: "/accounts",
  upcoming: "/ahead",
  reports: "/reports",
  checkIn: "/check-in",
  devices: "/settings#appareils" satisfies typeof DEVICES_HREF,
  export: "/settings#donnees" satisfies typeof DATA_HREF,
};

/** Its address, or `test`: the sheet of _Tester un achat_, which has none. */
export function featurePlace(
  key: FeatureKey,
  at: { state: LocalState; today: IsoDate; words: WordsHere },
): string {
  switch (key) {
    case "words":
      if (at.words === null) return "/settings";
      return at.words === "lost" ? "/phrase/new" : "/phrase";
    case "test":
    case "close": {
      const months = listMonthsOf(at.state, at.today)?.months ?? [];
      const now = months.findIndex((m) => m.current);
      // Before setup neither has a month to read: Accueil offers setup.
      if (now < 0) return "/";
      if (key === "test") return "test";
      // The month that ended, else the first one, whose page says when it ends.
      return `/close/${months[Math.max(0, now - 1)]?.month}`;
    }
    default:
      return PLACES[key];
  }
}
