// What the Home page hands its client screen (load-home.ts builds it).
import type {
  Cents,
  Group,
  HomeMonthKind,
  Id,
  IsoDate,
  Line,
  MonthInfo,
  MonthKey,
  MonthStartRule,
  MonthSummary,
  MoveSources,
} from "@pocket/shared";

/** The key of the move from a negative hero in `HomeMonth.moves`. */
export const HERO_MOVE = "hero";

/** A move the page offers: its target, the amount to prefill, its sources. */
export type MoveOffer = {
  target: Id | null;
  over: Cents;
  sources: MoveSources;
};

export type HomeMonth = {
  kind: "month";
  today: IsoDate;
  rules: MonthStartRule[];
  current: MonthKey;
  months: MonthInfo[];
  info: MonthInfo;
  monthKind: HomeMonthKind;
  summary: MonthSummary;
  /** Every line, archived ones too (an old month still names them). */
  lines: Line[];
  groups: Group[];
  /** Accounts a validated item can land on (no loans). */
  accounts: { id: Id; name: string }[];
  pots: { id: Id; name: string }[];
  defaultAccountId: Id | null;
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
