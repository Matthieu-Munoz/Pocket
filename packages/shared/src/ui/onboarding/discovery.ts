// The discovery slips (onboarding design § One slip, on its own screen): what
// each says, when it may show, and the one record a device keeps of them.
// Nothing here is a budget record: it never syncs.
import { addDays, type IsoDate, isoDateSchema } from "../../domain/primitives";
import { budgetMonthOf } from "../../engine/calendar";
import { parisDayOf } from "../../engine/paris-day";
import { NARROW_NBSP } from "../../format/money";
import type { LocalState } from "../../local/types";
import { type SlipStack, type SlipView, stackSlips } from "../objects/slips";
import { FEATURE_KEYS, type FeatureKey } from "./feature-keys";

/**
 * Pockets set up before this release see no slip.
 * SHIP: set it to the release moment (round plan, Ship checklist).
 */
export const DISCOVERY_FROM = "2026-12-28T00:00:00.000Z";
/** And none after this many days. */
export const DISCOVERY_DAYS = 30;

export const DISCOVERY_KEYS = [
  "expense",
  "colour",
  "month",
  "pot",
  "day",
  "project",
  "compare",
] as const;
export type DiscoveryKey = (typeof DISCOVERY_KEYS)[number];

export type DiscoveryScreen =
  | "home"
  | "activity"
  | "plan"
  | "accounts"
  | "upcoming"
  | "reports";

/**
 * A slip's gesture, apart from the features: opening Rapports tries the
 * feature, reading a month there (`compare`) puts its slip away.
 */
const GESTURE_KEYS = ["colour", "compare"] as const;
export type GestureKey = (typeof GESTURE_KEYS)[number];
export const isGesture = (k: TriedKey): k is GestureKey =>
  (GESTURE_KEYS as readonly string[]).includes(k);

/** What was done on this device: a feature of Découvrir, or a slip's gesture. */
export type TriedKey = FeatureKey | GestureKey;

/** One device's memory of the tour and the slips. */
export type DiscoveryRecord = {
  /** The tour was finished or skipped here. */
  tour: boolean;
  /** The day each slip first showed. */
  shown: Partial<Record<DiscoveryKey, IsoDate>>;
  /** Put away with _Compris_ or _Plus tard_. */
  away: readonly DiscoveryKey[];
  tried: readonly TriedKey[];
  /** Visits to Plan, counted to two. */
  plan: number;
};

export const DISCOVERY_EMPTY: DiscoveryRecord = {
  tour: false,
  shown: {},
  away: [],
  tried: [],
  plan: 0,
};

/** The one key it is stored under, on both apps. */
export const DISCOVERY_STORAGE_KEY = "pocket.discovery";

const isKey = (k: unknown): k is DiscoveryKey =>
  (DISCOVERY_KEYS as readonly unknown[]).includes(k);
const isTried = (k: unknown): k is TriedKey =>
  (GESTURE_KEYS as readonly unknown[]).includes(k) ||
  (FEATURE_KEYS as readonly unknown[]).includes(k);

/** Reads what a device stored; anything unreadable counts as never written. */
export function parseDiscovery(text: string | null): DiscoveryRecord {
  if (text === null) return DISCOVERY_EMPTY;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return DISCOVERY_EMPTY;
  }
  if (typeof raw !== "object" || raw === null) return DISCOVERY_EMPTY;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const shown: DiscoveryRecord["shown"] = {};
  if (typeof r.shown === "object" && r.shown !== null) {
    for (const [key, day] of Object.entries(r.shown)) {
      const parsed = isoDateSchema.safeParse(day);
      if (isKey(key) && parsed.success) shown[key] = parsed.data;
    }
  }
  return {
    tour: r.tour === true,
    shown,
    away: list(r.away).filter(isKey),
    tried: list(r.tried).filter(isTried),
    plan: typeof r.plan === "number" && r.plan > 0 ? Math.floor(r.plan) : 0,
  };
}

const plus = <T>(list: readonly T[], ...items: readonly T[]): readonly T[] =>
  items.every((i) => list.includes(i))
    ? list
    : [...new Set([...list, ...items])];

/** Each step returns the same object when nothing changed: nothing to store. */
export const discoveryTried = (
  r: DiscoveryRecord,
  ...keys: readonly TriedKey[]
): DiscoveryRecord => {
  const tried = plus(r.tried, ...keys);
  return tried === r.tried ? r : { ...r, tried };
};

export const discoveryAway = (
  r: DiscoveryRecord,
  key: DiscoveryKey,
): DiscoveryRecord => {
  const away = plus(r.away, key);
  return away === r.away ? r : { ...r, away };
};

/** The slip was drawn with its name, today. */
export const discoveryShown = (
  r: DiscoveryRecord,
  key: DiscoveryKey,
  today: IsoDate,
): DiscoveryRecord =>
  r.shown[key] === undefined
    ? { ...r, shown: { ...r.shown, [key]: today } }
    : r;

export const discoveryPlanVisit = (r: DiscoveryRecord): DiscoveryRecord =>
  r.plan >= 2 ? r : { ...r, plan: r.plan + 1 };

/** The tour is over here, finished or skipped: it never opens alone again. */
export const discoveryTour = (r: DiscoveryRecord): DiscoveryRecord =>
  r.tour ? r : { ...r, tour: true };

/** What the budget knows (`discoveryFacts`), and what one screen knows. */
export type DiscoveryFacts = {
  setupDoneAt: string | null;
  /** An expense noted by hand. */
  expense: boolean;
  /** One month's amount changed by hand. */
  monthChanged: boolean;
  savingsAccount: boolean;
  pot: boolean;
  closedMonth: boolean;
};

/**
 * An amount changed by hand for one month: not a skip (0), not a split
 * purchase's own payments, not what setup's last step corrected, not the
 * amount a change for good leaves on the months before it.
 */
export function monthChanged(state: LocalState): boolean {
  const doneAt = state.all("settings")[0]?.setupDoneAt ?? null;
  const rules = [...state.all("monthStartRule")].sort((a, b) =>
    a.fromMonth < b.fromMonth ? -1 : 1,
  );
  return (
    doneAt !== null &&
    rules.length > 0 &&
    state
      .all("lineOverride")
      .some(
        (o) =>
          o.amount !== 0 &&
          (o.instalmentIndex === undefined || o.instalmentEdited === true) &&
          Date.parse(o.updatedAt) > Date.parse(doneAt) &&
          o.month >= budgetMonthOf(parisDayOf(o.updatedAt), rules),
      )
  );
}

export function discoveryFacts(state: LocalState): DiscoveryFacts {
  const live = <T extends { archivedAt: unknown }>(rows: T[]) =>
    rows.filter((r) => r.archivedAt === null);
  return {
    setupDoneAt: state.all("settings")[0]?.setupDoneAt ?? null,
    expense: state
      .all("transaction")
      .some((t) => t.type === "expense" && t.source === "manual"),
    monthChanged: monthChanged(state),
    savingsAccount: live(state.all("account")).some(
      (a) => a.kind === "savings",
    ),
    pot: live(state.all("pot")).length > 0,
    closedMonth: state.all("monthClose").some((c) => c.reopenedAt === null),
  };
}

export type DiscoveryInput = {
  screen: DiscoveryScreen;
  record: DiscoveryRecord;
  facts: DiscoveryFacts;
  today: IsoDate;
  /** A mouse: the line is hovered, not dragged. */
  mouse?: boolean;
  /** Activité: how many lines have spending in the month shown. */
  colours?: number;
  /** Something to do shows on this screen outside the slips. */
  busy?: boolean;
};

const SCREEN_KEYS: Record<DiscoveryScreen, readonly DiscoveryKey[]> = {
  home: ["expense"],
  activity: ["colour"],
  plan: ["month"],
  accounts: ["pot", "day"],
  upcoming: ["project"],
  reports: ["compare"],
};

/** The gesture that puts each slip away for good. */
const GESTURE: Partial<Record<DiscoveryKey, TriedKey>> = {
  colour: "colour",
  month: "month",
  day: "day",
  project: "project",
  compare: "compare",
};

/** Its moment has come, and what it teaches isn't done. */
function due(key: DiscoveryKey, i: DiscoveryInput): boolean {
  const { facts, record } = i;
  if (record.away.includes(key)) return false;
  const gesture = GESTURE[key];
  if (gesture && record.tried.includes(gesture)) return false;
  switch (key) {
    case "expense":
      return !facts.expense;
    case "colour":
      return (i.colours ?? 0) >= 2;
    case "month":
      return record.plan >= 2 && !facts.monthChanged;
    case "pot":
      return facts.savingsAccount && !facts.pot;
    case "day":
    case "project":
      return true;
    case "compare":
      return facts.closedMonth;
  }
}

/** Whether the budget is in its first 30 days with this release. */
export function discoveryOpen(
  setupDoneAt: string | null,
  today: IsoDate,
): boolean {
  if (setupDoneAt === null) return false;
  if (Date.parse(setupDoneAt) < Date.parse(DISCOVERY_FROM)) return false;
  return today < addDays(parisDayOf(setupDoneAt), DISCOVERY_DAYS);
}

const WORDS: Record<
  DiscoveryKey,
  { title: string; detail: string; mouse?: string; button: string }
> = {
  expense: {
    title: `Ta dernière dépense${NARROW_NBSP}?`,
    detail: "Note-la, tu l’as encore en tête.",
    button: "Noter",
  },
  colour: {
    title: "Une couleur, une ligne",
    detail: "Touche la barre pour ne voir qu’elle.",
    button: "Compris",
  },
  month: {
    title: `Un mois différent${NARROW_NBSP}?`,
    detail: "Change un montant pour ce mois seulement.",
    button: "Voir",
  },
  pot: {
    title: `Un projet en tête${NARROW_NBSP}?`,
    detail: "Une poche met l’argent de côté.",
    button: "Créer",
  },
  day: {
    title: "Lis n’importe quel jour",
    detail: "Fais glisser le doigt sur la courbe.",
    mouse: "Passe la souris sur la courbe.",
    button: "Compris",
  },
  project: {
    title: `Et ton prochain projet${NARROW_NBSP}?`,
    detail: "Donne un prix, Pocket te dit quand.",
    button: "Essayer",
  },
  compare: {
    title: "Compare deux mois",
    detail: "Touche un mois pour le voir de près.",
    button: "Compris",
  },
};

export type DiscoverySlip = SlipView & {
  key: "discovery";
  action: { kind: "discovery"; slip: DiscoveryKey };
};

/** _Compris_: its button puts it away. The others open the thing itself. */
export const discoveryUnderstood = (key: DiscoveryKey): boolean =>
  WORDS[key].button === "Compris";

/**
 * The slip this screen shows now, or null. One already shown stays until it
 * is put away or done; a new one waits for a day without another new one, and
 * for a screen with nothing to do.
 */
export function discoverySlip(i: DiscoveryInput): DiscoverySlip | null {
  if (!discoveryOpen(i.facts.setupDoneAt, i.today)) return null;
  const keys = SCREEN_KEYS[i.screen].filter((k) => due(k, i));
  const { shown } = i.record;
  const fresh = !i.busy && !Object.values(shown).includes(i.today);
  // In order: a new one waits for the one above it to be done, and gives way
  // to one already on the screen while it can't show.
  const first = keys[0];
  const key =
    first !== undefined && fresh
      ? first
      : keys.find((k) => shown[k] !== undefined);
  if (key === undefined) return null;
  const w = WORDS[key];
  return {
    id: `discovery:${key}`,
    key: "discovery",
    title: w.title,
    detail: i.mouse && w.mouse ? w.mouse : w.detail,
    button: w.button,
    spoken: `${w.button}, ${w.title}`,
    more: discoveryUnderstood(key)
      ? null
      : {
          text: null,
          choices: [{ kind: "later", label: "Plus tard", forGood: true }],
        },
    action: { kind: "discovery", slip: key },
  };
}

/**
 * The slip behind everything else in a stack. `named`: it is drawn with its
 * name, so the app stores it as shown (`discoveryShown`); inside the count
 * (_et 2 autres_) it wasn't seen.
 */
export function stackDiscovery<T extends SlipView>(
  slips: readonly T[],
  slip: DiscoverySlip | null,
): { stack: SlipStack<T | DiscoverySlip>; named: boolean } {
  const stack = stackSlips<T | DiscoverySlip>(
    slip ? [...slips, slip] : [...slips],
  );
  return {
    stack,
    named:
      slip !== null && (stack.front === slip || stack.behind.includes(slip)),
  };
}
