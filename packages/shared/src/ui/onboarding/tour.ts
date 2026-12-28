// The first-run tour as a pure model (docs/superpowers/specs/2026-12-28-
// onboarding-design.md): five gestures on an example month. It lives in
// memory: no command, no record, nothing sent. Its sums are the app's own
// rules, checked against the real forecast in tour.test.ts.
import type { GroupColor } from "../../domain/groups";
import type { Cents, MonthKey } from "../../domain/primitives";
import { testPurchase } from "../../engine/purchase";
import { formatMoney, NARROW_NBSP, NBSP } from "../../format/money";

export type TourLineKey = "loyer" | "courses" | "sorties" | "voyage";

export type TourLine = {
  key: TourLineKey;
  name: string;
  icon: string;
  color: GroupColor;
  planned: Cents;
};

export const TOUR_PAY: Cents = 200_000;

export const TOUR_LINES: readonly TourLine[] = [
  {
    key: "loyer",
    name: "Loyer",
    icon: "cottage",
    color: "ardoise",
    planned: 78_000,
  },
  {
    key: "courses",
    name: "Courses",
    icon: "shopping_cart",
    color: "menthe",
    planned: 32_000,
  },
  {
    key: "sorties",
    name: "Sorties",
    icon: "local_bar",
    color: "abricot",
    planned: 10_000,
  },
  {
    key: "voyage",
    name: "Voyage",
    icon: "flight",
    color: "mimosa",
    planned: 20_000,
  },
];

/** The lines an expense can go to: the others leave after gesture 2. */
export const TOUR_SPENDING: readonly TourLineKey[] = ["courses", "sorties"];

/** Gesture 5: the example's months, and what the trip costs. */
export const TOUR_GOAL: Cents = 140_000;
export const TOUR_MONTHS = [
  { short: "déc.", long: "décembre" },
  { short: "janv.", long: "janvier" },
  { short: "févr.", long: "février" },
  { short: "mars", long: "mars" },
  { short: "avr.", long: "avril" },
  { short: "mai", long: "mai" },
  { short: "juin", long: "juin" },
] as const;
export const TOUR_LAST_MONTH = TOUR_MONTHS.length - 1;

/** Gesture 4's slider. */
export const TOUR_PRICE = {
  min: 2_000,
  max: 120_000,
  step: 1_000,
  start: 12_000,
} as const;

/** 0 to 4: the five gestures; 5: _À toi._ */
export type TourGesture = 0 | 1 | 2 | 3 | 4 | 5;
export const TOUR_END: TourGesture = 5;

export type TourState = {
  gesture: TourGesture;
  paid: boolean;
  planned: readonly TourLineKey[];
  /** The one expense of gesture 3. */
  expense: { line: TourLineKey; amount: Cents } | null;
  tested: boolean;
  /** Gesture 5: the month under the finger, and whether June was reached. */
  month: number;
  arrived: boolean;
};

export const TOUR_START: TourState = {
  gesture: 0,
  paid: false,
  planned: [],
  expense: null,
  tested: false,
  month: 0,
  arrived: false,
};

export type TourAction =
  | { type: "pay" }
  | { type: "plan"; line: TourLineKey }
  | { type: "spend"; line: TourLineKey; amount: Cents }
  | { type: "test" }
  | { type: "month"; index: number }
  | { type: "next" }
  | { type: "back" };

/** Whether the gesture shown is made: _Continuer_ appears only then. */
export function tourMade(s: TourState): boolean {
  switch (s.gesture) {
    case 0:
      return s.paid;
    case 1:
      return s.planned.length === TOUR_LINES.length;
    case 2:
      return s.expense !== null;
    case 3:
      return s.tested;
    case 4:
      return s.arrived;
    default:
      return false;
  }
}

/** The state with gesture `from` and those after it to be made again. */
function redo(s: TourState, from: TourGesture): TourState {
  return {
    gesture: from,
    paid: from > 0 && s.paid,
    planned: from > 1 ? s.planned : [],
    expense: from > 2 ? s.expense : null,
    tested: from > 3 && s.tested,
    month: 0,
    arrived: false,
  };
}

/** An action that doesn't belong to the gesture shown changes nothing. */
export function tourReducer(s: TourState, action: TourAction): TourState {
  switch (action.type) {
    case "pay":
      return s.gesture === 0 ? { ...s, paid: true } : s;
    case "plan":
      return s.gesture === 1 && !s.planned.includes(action.line)
        ? { ...s, planned: [...s.planned, action.line] }
        : s;
    case "spend":
      return s.gesture === 2 &&
        s.expense === null &&
        action.amount > 0 &&
        TOUR_SPENDING.includes(action.line)
        ? { ...s, expense: { line: action.line, amount: action.amount } }
        : s;
    case "test":
      return s.gesture === 3 ? { ...s, tested: true } : s;
    case "month": {
      if (s.gesture !== 4) return s;
      const month = Math.max(0, Math.min(TOUR_LAST_MONTH, action.index));
      return month === s.month
        ? s
        : { ...s, month, arrived: s.arrived || month === TOUR_LAST_MONTH };
    }
    case "next":
      return tourMade(s)
        ? { ...s, gesture: (s.gesture + 1) as TourGesture }
        : s;
    case "back":
      return s.gesture === 0 ? s : redo(s, (s.gesture - 1) as TourGesture);
  }
}

const spentOn = (s: TourState, line: TourLineKey): Cents =>
  s.expense?.line === line ? s.expense.amount : 0;

/**
 * What the pocket shows: the pay, less what is planned, less what an expense
 * takes over its line's plan (_Reste à dépenser_'s own rule). Below zero, the
 * app says _Il manque_.
 */
export function tourRest(s: TourState): Cents {
  if (!s.paid) return 0;
  return TOUR_LINES.reduce(
    (rest, l) =>
      rest -
      (s.planned.includes(l.key) ? l.planned : 0) -
      Math.max(0, spentOn(s, l.key) - l.planned),
    TOUR_PAY,
  );
}

/** _Colorie_: the figure while `line` is coloured up to `ratio` (0 to 1), to the euro. */
export function tourRestWhile(
  s: TourState,
  line: TourLineKey,
  ratio: number,
): Cents {
  const l = lineOf(line);
  if (s.planned.includes(line)) return tourRest(s);
  const part = Math.max(0, Math.min(1, ratio));
  return Math.round((tourRest(s) - l.planned * part) / 100) * 100;
}

/** A stroke let go past this part of the line finishes alone; before it, it goes back. */
export const TOUR_STROKE = 1 / 3;

/** The slip goes in once dragged this far (px or dp); before it, it goes back. */
export const TOUR_DROP = 38;

export type TourBar = TourLine & {
  /** 0 to 1: what is left of the line. */
  level: number;
  over: boolean;
  /** _reste 296 €_, _dépassé_; null before an expense. */
  end: string | null;
};

/** The two lines of gestures 3 and 4. */
export function tourBars(s: TourState): TourBar[] {
  return TOUR_SPENDING.map((key) => {
    const line = lineOf(key);
    const spent = spentOn(s, key);
    const left = line.planned - spent;
    return {
      ...line,
      level: Math.max(0, left) / line.planned,
      over: left < 0,
      end:
        spent === 0
          ? null
          : left < 0
            ? "dépassé"
            : `reste ${formatMoney(left)}`,
    };
  });
}

function lineOf(key: TourLineKey): TourLine {
  const line = TOUR_LINES.find((l) => l.key === key);
  if (!line) throw new RangeError(key);
  return line;
}

export type TourVerdict = { ok: boolean; verdict: string; detail: string };

/** What a month ahead leaves, as planned: no expense there yet. */
const TOUR_MARGIN: Cents = TOUR_LINES.reduce(
  (rest, l) => rest - l.planned,
  TOUR_PAY,
);

/**
 * _Tester un achat_: yes while the month covers the price, else in two
 * payments when both months do, else the app's own answer (`testPurchase`):
 * after a large expense in gesture 3, two payments may not fit either.
 */
export function tourTest(s: TourState, price: Cents): TourVerdict {
  const rest = tourRest(s);
  const hint = "Fais glisser le prix.";
  if (price <= rest)
    return {
      ok: true,
      verdict: `Oui. Il te restera ${formatMoney(rest - price)}.`,
      detail: hint,
    };
  const first = Math.ceil(price / 2);
  if (first <= rest && price - first <= TOUR_MARGIN)
    return {
      ok: false,
      verdict: "Pas d’un coup. En deux fois, oui.",
      detail: `${formatMoney(first)} en décembre, ${formatMoney(price - first)} en janvier.`,
    };
  const { verdict } = testPurchase(
    {
      month: "2026-12" as MonthKey,
      forecast: rest,
      coming: [
        { month: "2027-01" as MonthKey, margin: TOUR_MARGIN },
        { month: "2027-02" as MonthKey, margin: TOUR_MARGIN },
      ],
    },
    { amount: price, when: "now" },
  );
  return { ok: false, verdict, detail: hint };
}

/** Gesture 5: what the trip's pocket holds at the end of a month. */
export function tourSaved(month: number): Cents {
  return lineOf("voyage").planned * (month + 1);
}

/** Gesture 5's texts for a month: _400 € sur 1 400 €_, and what a slider says. */
export function tourMonthText(month: number): {
  month: string;
  goal: string;
  spoken: string;
} {
  const saved = tourSaved(month);
  const long = TOUR_MONTHS[month]?.long ?? "";
  return {
    month: long,
    goal: `${formatMoney(saved)} sur ${formatMoney(TOUR_GOAL)}`,
    spoken: `${long}, ${saved / 100} euros de côté`,
  };
}

/** The label over the figure. */
export function tourLabel(s: TourState): string {
  if (s.gesture === 4) return `De côté fin ${TOUR_MONTHS[s.month]?.long ?? ""}`;
  if (s.gesture === 5 || s.gesture === 0) return "Dans ta poche";
  if (s.gesture === 1)
    return tourMade(s) ? "Reste à dépenser" : "Dans ta poche";
  return tourRest(s) < 0 ? "Il manque" : "Reste à dépenser";
}

const ASK: Record<TourGesture, { title: string; detail: string | null }> = {
  0: { title: "Glisse ta paie dans la poche.", detail: null },
  1: {
    title: "Colorie ce qui est prévu.",
    detail: "D’un trait, ligne par ligne.",
  },
  2: {
    title: `Tu achètes quelque chose${NARROW_NBSP}? Note-le.`,
    detail: "Un montant, une ligne, c’est noté.",
  },
  3: {
    title: `Envie d’un achat${NARROW_NBSP}? Garde + appuyé.`,
    detail: "Pour le tester avant.",
  },
  4: {
    title: `Et dans six mois${NARROW_NBSP}?`,
    detail: "Parcours les mois, jusqu’en juin.",
  },
  5: {
    title: "À toi.",
    detail: "Quatre étapes, et cette poche est la tienne.",
  },
};

/** The sentence over the pocket: what to do, then what it did. */
export function tourText(
  s: TourState,
  /** _Refaire le tour_: setup is done, so the end promises no step. */
  { replay = false }: { replay?: boolean } = {},
): { title: string; detail: string | null } {
  if (s.gesture === TOUR_END && replay)
    return { title: ASK[5].title, detail: null };
  if (!tourMade(s)) return ASK[s.gesture];
  switch (s.gesture) {
    case 0:
      return {
        title: `${formatMoney(TOUR_PAY)} dans ta poche.`,
        detail: "Mais une partie est déjà prise.",
      };
    case 1:
      return {
        title: `${formatMoney(tourRest(s))}${NBSP}: ton reste à dépenser.`,
        detail: "Tout ce qui est prévu en est déjà retiré.",
      };
    case 2:
      return expenseText(s);
    case 3:
      return {
        title: "Tu sais avant d’acheter.",
        detail: "Un test n’enregistre rien.",
      };
    default:
      return {
        title: "En juin, le voyage est prêt.",
        detail: `${formatMoney(lineOf("voyage").planned)} par mois, mis de côté avant de dépenser.`,
      };
  }
}

function expenseText(s: TourState): { title: string; detail: string } {
  const { line, amount } = s.expense ?? { line: "courses", amount: 0 };
  const over = amount - lineOf(line).planned;
  if (over <= 0)
    return {
      title: "Ta ligne raccourcit, ton reste ne bouge pas.",
      detail: "C’était prévu.",
    };
  const rest = tourRest(s);
  return rest < 0
    ? {
        title: "Bien plus que prévu.",
        detail: `Il manque ${formatMoney(-rest)} pour finir le mois.`,
      }
    : {
        title: "Un peu plus que prévu.",
        detail: `Ton reste couvre les ${formatMoney(over)} en trop.`,
      };
}

/** The tour's other words (09-content § Le tour). */
export const TOUR_COPY = {
  skip: "Passer",
  back: "Geste précédent",
  continue: "Continuer",
  example: "un exemple",
  payName: "Salaire",
  payDay: "reçu le 5",
  paySpoken: `Glisser le salaire dans la poche, ${TOUR_PAY / 100} euros`,
  addExpense: "Ajouter une dépense",
  test: "Tester un achat",
  testHint: "Flèche haut\u00a0: tester un achat",
  noteTitle: "Dépense",
  noteHint: "Un montant, puis sa ligne.",
  noteMissing: "Indique d’abord un montant.",
  price: "Prix",
  understood: "Compris",
  months: "Mois",
  goalName: "Voyage",
  prepare: "Préparer mon mois",
  later: "Plus tard",
  /** The end of a replay. */
  finish: "Terminer",
  /** _Geste 2 sur 5_: the segments' name. */
  progress: (gesture: TourGesture) =>
    gesture === TOUR_END ? "5 gestes sur 5" : `Geste ${gesture + 1} sur 5`,
  /** A line to colour in, then coloured in. */
  planLine: (l: TourLine) => `Prévoir ${l.name}, ${l.planned / 100} euros`,
  planned: (l: TourLine) => `${l.name}, ${l.planned / 100} euros prévus`,
  /** Spoken once a line is full. */
  plannedSaid: (l: TourLine, rest: Cents) =>
    `${l.name}, prévu. Il reste ${rest / 100} euros.`,
} as const;
