// What the Home page hands its client screen (load-home.ts builds it).
import type {
  CalendarContext,
  Cents,
  Group,
  HomeForecast,
  HomeMonthKind,
  HomePages,
  Id,
  IsoDate,
  Line,
  MonthInfo,
  MonthKey,
  MonthStartRule,
  MoveSources,
  PendingTransfer,
  ShownMonthSummary,
} from "@pocket/shared";
import type { PendingLook } from "@/ui/accounts/accounts-view";
import type { HomePot } from "./home-view";

/** The key of the move from a negative hero in `HomeMonth.moves`. */
export const HERO_MOVE = "hero";

/** A move the page offers: its target, the amount to prefill, its sources. */
export type MoveOffer = {
  target: Id | null;
  /** The month the money moves in: the line's own, else the one shown. */
  month: MonthKey;
  over: Cents;
  sources: MoveSources;
};

export type HomeMonth = {
  kind: "month";
  today: IsoDate;
  rules: MonthStartRule[];
  /** The months' dates: the budget's, and each account's own (`ownRange`). */
  calendar: CalendarContext;
  current: MonthKey;
  months: MonthInfo[];
  info: MonthInfo;
  monthKind: HomeMonthKind;
  /** The month shown is over for every active account too: it can be closed. */
  monthOver: boolean;
  /** Each line in the month its figures are for, by line id. */
  lineKinds: Record<Id, HomeMonthKind>;
  summary: ShownMonthSummary;
  /** Every line, archived ones too (an old month still names them). */
  lines: Line[];
  groups: Group[];
  /** Accounts a validated item can land on (no loans). */
  accounts: { id: Id; name: string }[];
  /** Archived ones too (an old month names them), with what each can still cover. */
  pots: HomePot[];
  /** Live and undone (`GET transfers/pending`): the banner. */
  pendingTransfers: PendingTransfer[];
  /**
   * When exactly one is pending, how its row reads (avatar, why, spoken
   * label): the banner settles it on Home (owner round 2, item 9).
   */
  pendingOne: PendingLook | null;
  /**
   * _Repartir de tes soldes d’aujourd’hui ?_ can be offered, for this first
   * month (`canRestart`); null otherwise.
   */
  restart: MonthKey | null;
  /** The earliest past month not closed: the banner _Novembre est terminé_. */
  monthToClose: MonthKey | null;
  defaultAccountId: Id | null;
  forecast: HomeForecast | null;
  /** Main and starred accounts, with a separate everyday recap. */
  accountPages: HomePages | null;
  /** Savings lines that fill a provision (_la provision_ in a long button). */
  provisions: Id[];
  /** By target line id, and `HERO_MOVE` for the negative hero. */
  moves: Record<string, MoveOffer>;
};

export type HomeData =
  | {
      kind: "setup";
      /** Never started: _Commencer_; left halfway: _Reprendre les premiers pas_. */
      resume: boolean;
      href: string;
    }
  | HomeMonth;
