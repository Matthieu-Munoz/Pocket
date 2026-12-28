// What waits in the pocket's mouth: one slip per thing, in home.md's order
// (docs/design/screens/home.md § What waits; pocket-objects.md § Slip).
import type { DueItem } from "../../api/months";
import type { Line } from "../../domain/lines";
import {
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
  monthOf,
} from "../../domain/primitives";
import type {
  PendingTransfer,
  PendingTransferKind,
} from "../../domain/transfers";
import { monthsBetween } from "../../engine/calendar";
import { parisDayOf } from "../../engine/paris-day";
import { capitalize } from "../../format/dates";
import { formatMoney, NARROW_NBSP, spokenMoney } from "../../format/money";
import { CLOTURE_COPY } from "../close-copy";
import type { HomeMonthKind } from "../home";
import { withDe } from "../schedule";
import { UNDATED_COPY, type UndatedWaiting } from "../undated";
import { againstPlan } from "./sheet-copy";
import {
  agree,
  count,
  dayNumber,
  dayWords,
  monthWord,
  sameMonth,
} from "./words";

export type SlipKey =
  | "words"
  | "unsent"
  | "session"
  | "restart"
  | "tip"
  | "renewal"
  | "short"
  | "due"
  | "undated"
  | "close"
  | "checkin"
  | "transfer"
  /** Comptes only: an account that will go below zero. `slipsView` never returns it. */
  | "low"
  /** The discovery slips (`ui/onboarding`). `slipsView` never returns it. */
  | "discovery";

export type SlipChoice = {
  kind: "later" | "edit" | "skip" | "move" | "ignore" | "amount";
  label: string;
  /** _Plus tard_ for good on this device, not until the next launch. */
  forGood?: boolean;
};

/** What a tap on the front slip's text opens. */
export type SlipMore = {
  text: string | null;
  choices: SlipChoice[];
  /** The operations not sent, from sync's own list. */
  opens?: "unsent";
};

/** One slip, as the stack draws it: it never reads `key`. */
export type SlipView = {
  id: string;
  key: SlipKey;
  title: string;
  detail: string;
  button: string;
  /** The button's accessible name: it names its object. */
  spoken: string;
  more: SlipMore | null;
};

/** The first-use tips, in the order the parts appear on the screen. */
export const TIPS = ["figure", "colour", "purchase"] as const;
export type Tip = (typeof TIPS)[number];

/** What the button does, as data. */
export type SlipAction =
  /** The subscription Abonnements opens on. */
  | { kind: "renewal"; lineId: Id }
  | { kind: "words" }
  | { kind: "retry" }
  | { kind: "signIn" }
  | { kind: "restart" }
  | { kind: "cover"; amount: Cents }
  | { kind: "validate"; lineId: Id; month: MonthKey; amount: Cents }
  /** A purchase with no date: Add on its line. `moveTo`: where _Déplacer_ takes it. */
  | ({ kind: "note" } & UndatedWaiting)
  | { kind: "tip"; tip: Tip }
  | { kind: "close"; month: MonthKey }
  | { kind: "checkIn"; week: IsoDate }
  | { kind: "transfer"; id: Id };

export type HomeSlip = SlipView & { action: SlipAction };

/** A transfer to make, with what its slip says of it. */
export type SlipTransfer = {
  id: Id;
  kind: PendingTransferKind;
  amount: Cents;
  pot: string;
  /** Out of the pot (_Reprendre_), else into it (_Mettre_). */
  out: boolean;
  /** The expense the pot pays (`pendingExpenseName`). */
  expense: string | null;
  month: MonthKey | null;
  since: IsoDate;
};

/** What the budget knows (`homeObjects` fills it). */
export type SlipFacts = {
  renewals?: { id: Id; name: string; detail: string }[];
  kind: HomeMonthKind;
  /** Purchases with no date not made yet, their month about to end (`undatedAsked`). */
  undated?: readonly UndatedWaiting[];
  /** The month shown. */
  month: MonthKey;
  /** It is over for every account too: it can be closed. */
  monthOver: boolean;
  today: IsoDate;
  /** _Reste à dépenser_. */
  forecast: Cents;
  restart: boolean;
  due: readonly DueItem[];
  lines: readonly Pick<Line, "id" | "name">[];
  /** The oldest month over and not closed. */
  monthToClose: MonthKey | null;
  /** The week's review while it is due; `unplanned`: its expenses with no line. */
  checkIn: { week: IsoDate; spent: Cents; unplanned: number } | null;
  /** Oldest first. */
  transfers: readonly SlipTransfer[];
};

/** What only the device knows. */
export type SlipDevice = {
  /** Null: sync off. The web says `unsent` only. */
  sync: { words: boolean; unsent: number; expired: boolean } | null;
  tipsSeen: readonly Tip[];
  /** A mouse: the last tip names the hover, not the hold. */
  mouse: boolean;
  /** The ids put off with _Plus tard_. */
  later: readonly string[];
};

export type SlipInput = SlipFacts & SlipDevice;

export type SlipStack<T extends SlipView = SlipView> = {
  front: T | null;
  /** Named behind the front one: two at most, one when `rest` takes a place. */
  behind: T[];
  /** Counted on the last slip (_et 2 autres_, `moreSlips`), 0 up to three. */
  rest: number;
  all: T[];
};

/** Three places: the last one becomes the count from the fourth slip on. */
export function stackSlips<T extends SlipView>(all: T[]): SlipStack<T> {
  const named = all.length > 3 ? 2 : 3;
  return {
    front: all[0] ?? null,
    behind: all.slice(1, named),
    rest: Math.max(0, all.length - named),
    all,
  };
}

/**
 * Whether the item waits for the person today: a slip. Everything else still
 * to come is a ticket, so nothing is both.
 */
export const waitsToday = (item: Pick<DueItem, "status" | "automatic">) =>
  item.status === "due" && !item.automatic;

const LATER: SlipChoice = { kind: "later", label: "Plus tard" };

const TIP_WORDS: Record<Tip, { title: string; detail: string }> = {
  figure: {
    title: "Voici ton reste",
    detail: "Tout ce qui est prévu en est déjà retiré.",
  },
  colour: {
    title: "La couleur, c’est ce qu’il reste",
    detail: "Touche une ligne pour voir combien.",
  },
  purchase: {
    title: `Envie d’un achat${NARROW_NBSP}?`,
    detail: "Appuie longuement sur + pour le tester avant.",
  },
};

/** The slips of the month shown (home.md § What waits), and how they stack. */
export function slipsView(input: SlipInput): SlipStack<HomeSlip> {
  const { kind } = input;
  const all =
    kind === "current"
      ? currentSlips(input)
      : kind === "pastOpen" && input.monthOver && input.monthToClose !== null
        ? [closeSlip(input.month, input.monthToClose)]
        : [];
  const later = new Set(input.later);
  return stackSlips(
    all.filter(
      (s) =>
        !later.has(s.id) || !s.more?.choices.some((c) => c.kind === "later"),
    ),
  );
}

type Words = Omit<HomeSlip, "spoken"> & { spoken?: string };
const slip = (s: Words): HomeSlip => ({
  ...s,
  spoken: s.spoken ?? `${s.button}, ${s.title}`,
});

function currentSlips(input: SlipInput): HomeSlip[] {
  const { sync, forecast, today, checkIn } = input;
  const slips: HomeSlip[] = [];
  if (sync?.words) {
    slips.push(
      slip({
        id: "words",
        key: "words",
        title: "Note tes 12 mots",
        detail: "Ils ouvrent ton budget ailleurs",
        button: "Les noter",
        more: {
          text: "Sans eux, un téléphone perdu emporte ton budget.",
          choices: [],
        },
        action: { kind: "words" },
      }),
    );
  }
  if (sync && sync.unsent > 0) {
    const one = sync.unsent === 1;
    slips.push(
      slip({
        id: "unsent",
        key: "unsent",
        title: `${count(sync.unsent, "modification")} pas ${one ? "envoyée" : "envoyées"}`,
        detail: one ? "Elle est gardée ici" : "Elles sont gardées ici",
        button: "Réessayer",
        more: { text: null, choices: [], opens: "unsent" },
        action: { kind: "retry" },
      }),
    );
  }
  if (sync?.expired) {
    slips.push(
      slip({
        id: "session",
        key: "session",
        title: "Reconnecte-toi",
        detail: "pour synchroniser",
        button: "Se reconnecter",
        more: null,
        action: { kind: "signIn" },
      }),
    );
  }
  if (input.restart) {
    slips.push(
      slip({
        id: "restart",
        key: "restart",
        title: `Repartir d’aujourd’hui${NARROW_NBSP}?`,
        detail: "Ton mois part de tes soldes",
        button: "Repartir",
        more: {
          text: "Ton mois part de ce que tu as sur tes comptes. Ton plan et tes opérations restent.",
          choices: [{ ...LATER, forGood: true }],
        },
        action: { kind: "restart" },
      }),
    );
  }
  if (forecast < 0) {
    slips.push(
      slip({
        id: "short",
        key: "short",
        title: "Le mois est trop juste",
        detail: "Prends sur une autre ligne",
        button: "Choisir",
        more: null,
        action: { kind: "cover", amount: -forecast },
      }),
    );
  }
  const waiting = input.due
    .filter(waitsToday)
    // Stable: plan order stays within a day.
    .sort((a, b) =>
      a.dueDate === b.dueDate ? 0 : a.dueDate < b.dueDate ? -1 : 1,
    );
  const undated = input.undated ?? [];
  const names = waiting.length || undated.length ? dueNames(input.lines) : null;
  for (const item of waiting) {
    const name = names?.get(item.lineId);
    if (name !== undefined) {
      // Older open months can leave the same line awaiting confirmation
      // more than once. Give each action a date, including its year.
      const repeated = waiting.some(
        (other) => other !== item && other.lineId === item.lineId,
      );
      slips.push(dueSlip(item, name, today, repeated));
    }
  }
  for (const item of undated) {
    const name = names?.get(item.lineId);
    if (name !== undefined) slips.push(undatedSlip(item, name));
  }
  for (const item of input.renewals ?? [])
    slips.push(
      slip({
        id: `renewal-${item.id}`,
        key: "renewal",
        title: item.name,
        detail: item.detail,
        button: "Voir",
        action: { kind: "renewal", lineId: item.id },
        more: { text: null, choices: [{ kind: "later", label: "Plus tard" }] },
      }),
    );
  const tip = TIPS.find((t) => !input.tipsSeen.includes(t));
  if (tip) {
    const { title, detail } = TIP_WORDS[tip];
    slips.push(
      slip({
        id: `tip:${tip}`,
        key: "tip",
        title,
        detail:
          tip === "purchase" && input.mouse
            ? "Survole Ajouter pour le tester avant."
            : detail,
        button: "Compris",
        more: null,
        action: { kind: "tip", tip },
      }),
    );
  }
  if (input.monthToClose !== null) {
    slips.push(closeSlip(input.monthToClose, input.monthToClose));
  }
  if (checkIn) {
    slips.push(
      slip({
        id: `checkin:${checkIn.week}`,
        key: "checkin",
        title: "Point de la semaine",
        detail:
          checkIn.unplanned > 0
            ? `${count(checkIn.unplanned, "dépense")} à ranger`
            : `${formatMoney(checkIn.spent)} ${agree(checkIn.spent, "dépensé")}`,
        button: "Commencer",
        more: { text: null, choices: [LATER] },
        action: { kind: "checkIn", week: checkIn.week },
      }),
    );
  }
  return [...slips, ...input.transfers.map(transferSlip)];
}

/**
 * Number namesakes in plan order, before any name that could be truncated.
 * Use all lines so that paying one bill doesn't renumber another. A literal
 * name like "1 · Électricité" belongs to its owner too.
 */
function dueNames(lines: SlipFacts["lines"]): Map<Id, string> {
  const key = (name: string) =>
    name.normalize().trim().replace(/\s+/gu, " ").toLowerCase();
  const reserved = new Set<string>();
  const numbers = new Map<string, number>();
  for (const { name } of lines) {
    const label = key(name);
    if (reserved.has(label)) numbers.set(label, 0);
    reserved.add(label);
  }
  const names = new Map<Id, string>();
  for (const { id, name } of lines) {
    const label = key(name);
    let number = numbers.get(label);
    if (number === undefined) {
      names.set(id, name);
      continue;
    }
    do {
      number++;
    } while (reserved.has(`${number} · ${label}`));
    numbers.set(label, number);
    names.set(id, `${number} · ${name}`);
  }
  return names;
}

function dueSlip(
  item: DueItem,
  name: string,
  today: IsoDate,
  repeated: boolean,
): HomeSlip {
  const { lineId, month, planned, dueDate } = item;
  const amount = formatMoney(planned);
  // A single old bill can outlive every other occurrence. A bare day
  // would then sound like a bill for this year.
  const dated =
    repeated || monthsBetween(monthOf(dueDate), monthOf(today)) >= 12;
  const day = dated
    ? `${dayWords(dueDate)} ${dueDate.slice(0, 4)}`
    : sameMonth(dueDate, today)
      ? dayNumber(dueDate)
      : dayWords(dueDate);
  // A literal name can itself be another action with its date suffix.
  // Speak the actual date too, even after the other bill is settled.
  const spokenDate = dated || /\sle\s+\S+\s+\S+\s+\d{4}\s*$/iu.test(name);
  return slip({
    id: `due:${lineId}:${month}`,
    key: "due",
    title: name,
    detail:
      dueDate === today
        ? `${amount} aujourd’hui`
        : `${amount} ${agree(planned, "prévu")} le ${day}`,
    button: "Valider",
    spoken: spokenDate
      ? `Valider ${name} le ${dayWords(dueDate)} ${dueDate.slice(0, 4)}`
      : `Valider ${name}`,
    more: {
      text: null,
      choices: [
        { kind: "edit", label: "Modifier" },
        { kind: "skip", label: "Pas ce mois-ci" },
      ],
    },
    action: { kind: "validate", lineId, month, amount: planned },
  });
}

/** The month ends and the purchase isn't made: noted, moved or left out. */
function undatedSlip(item: UndatedWaiting, name: string): HomeSlip {
  const { lineId, month, planned, moveTo } = item;
  return slip({
    id: `undated:${lineId}:${month}`,
    key: "undated",
    title: name,
    detail: UNDATED_COPY.planned(planned, month),
    button: UNDATED_COPY.noteShort,
    spoken: `${UNDATED_COPY.note}, ${name}`,
    more: {
      text: null,
      choices: [
        ...(moveTo === null
          ? []
          : [{ kind: "move" as const, label: UNDATED_COPY.move(moveTo) }]),
        { kind: "skip", label: UNDATED_COPY.skip },
        LATER,
      ],
    },
    action: { kind: "note", ...item },
  });
}

/** `first`: the month to close before `month`, or itself. */
function closeSlip(month: MonthKey, first: MonthKey): HomeSlip {
  return slip({
    id: `close:${month}`,
    key: "close",
    title: `${capitalize(monthWord(month))} est terminé`,
    detail:
      first === month
        ? "Clôture-le en 10 secondes"
        : `Clôture d’abord ${monthWord(first)}`,
    button: "Clôturer",
    spoken: `Clôturer ${monthWord(first)}`,
    more: { text: null, choices: [LATER] },
    action: { kind: "close", month: first },
  });
}

/** A pending transfer supplies the same words on Home and Comptes. */
export function transferFact(
  t: PendingTransfer,
  pot: string,
  expense: string | null,
): SlipTransfer {
  return {
    id: t.id,
    kind: t.kind,
    amount: t.amount,
    pot,
    out: t.fromPotId !== null,
    expense,
    month: t.sourceMonth,
    since: parisDayOf(t.createdAt),
  };
}

export function transferSlip(t: SlipTransfer) {
  const amount = formatMoney(t.amount);
  const said = spokenMoney(t.amount);
  const where = t.out ? `de la poche ${t.pot}` : `dans la poche ${t.pot}`;
  const why =
    t.kind === "potRepay"
      ? t.expense && `Pour ${t.expense}, payé avec la poche.`
      : t.month &&
        (t.kind === "leftoverToPot"
          ? `Le reste ${withDe(monthWord(t.month))}.`
          : `Pour couvrir ${monthWord(t.month)}.`);
  return {
    id: `transfer:${t.id}`,
    key: "transfer",
    title: `${t.out ? "Reprendre" : "Mettre"} ${amount}`,
    detail: where,
    button: "C’est fait",
    spoken: `C’est fait, ${said} ${t.out ? "repris" : "mis"} ${where}`,
    more: {
      text: [why, `Depuis le ${dayWords(t.since)}.`].filter(Boolean).join(" "),
      choices: [{ kind: "ignore", label: "Ignorer" }],
    },
    action: { kind: "transfer", id: t.id },
  } satisfies HomeSlip;
}

/**
 * What a slip's detail offers, in order. A transfer to make can be corrected
 * first (_Autre montant_, `transfer.update`): another sum was moved. Kept out
 * of `more.choices` while the web's Home takes any choice on a transfer for
 * _Ignorer_.
 */
export function slipChoices(slip: HomeSlip): SlipChoice[] {
  const choices = slip.more?.choices ?? [];
  return slip.action.kind === "transfer"
    ? [{ kind: "amount", label: CLOTURE_COPY.otherAmount }, ...choices]
    : choices;
}

/** The sheet _Autre montant_ opens on a transfer to make of `amount`. */
export function transferAmountSheet(
  slip: Pick<HomeSlip, "title" | "detail">,
  amount: Cents,
) {
  const text = `${slip.title} ${slip.detail}`;
  return {
    title: CLOTURE_COPY.otherAmount,
    /** The amount's accessible name. */
    label: CLOTURE_COPY.amountField,
    /** _Reprendre 180 € de la poche Voyage_. */
    note: {
      text,
      spoken: text.replace(formatMoney(amount), spokenMoney(amount)),
    },
    /** _30 € de moins que prévu_; null for the same amount, or none. */
    hint: (typed: Cents | null) => againstPlan(typed, amount)?.text ?? null,
    button: "Enregistrer",
  };
}
