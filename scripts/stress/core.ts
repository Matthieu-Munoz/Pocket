// The stress run's pure parts (Phase 7, Task R3), tested by core.test.ts
// with `node --test`: the seeded random plan, the screen read from
// uiautomator's XML, the amounts that identify each write, and the verdict
// (no write lost, none doubled; the figures equal to the cent).

/** A seeded PRNG (mulberry32): the same seed, the same run. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Action =
  | "add"
  | "addDoubleTap"
  | "tapAround"
  | "airplaneOn"
  | "airplaneOff"
  | "forceStop"
  | "clockJump"
  | "clockPast"
  | "clockBack"
  | "pullToRefresh";

/** How often each action comes (weights): mostly writes, some abuse. */
export const WEIGHTS: Record<Action, number> = {
  add: 8,
  addDoubleTap: 3,
  tapAround: 3,
  airplaneOn: 2,
  airplaneOff: 2,
  forceStop: 2,
  clockJump: 1,
  clockPast: 1,
  clockBack: 1,
  pullToRefresh: 1,
};

/**
 * The clock's own run (`--plan clock`, ledger G-5): offline, the clock set
 * ahead then behind, the app killed between, a write at each turn; the
 * network comes back once the clock is right, then once while it is wrong.
 */
export const CLOCK_PLAN: readonly Action[] = [
  ...(["pullToRefresh", "airplaneOn"] as const),
  ...(["clockJump", "add", "forceStop", "add"] as const),
  ...(["clockPast", "add", "forceStop", "add"] as const),
  ...(["clockBack", "add", "airplaneOff", "pullToRefresh", "add"] as const),
  ...(["airplaneOn", "clockJump", "forceStop", "add"] as const),
  ...(["airplaneOff", "pullToRefresh", "add", "clockBack", "add"] as const),
];

/**
 * `--plan`'s steps: null for the random run, else the plan's own. Throws on a
 * name it doesn't know (a typo would run the random plan and pass for the
 * other), and on the clock's plan with `--no-clock`, which skips its steps.
 */
export function planOf(
  name: string,
  { noClock }: { noClock: boolean },
): readonly Action[] | null {
  if (name === "random") return null;
  if (name !== "clock") {
    throw new Error(`stress: unknown --plan "${name}" (random or clock)`);
  }
  if (noClock) {
    throw new Error("stress: --plan clock can't run with --no-clock");
  }
  return CLOCK_PLAN;
}

/** The next action, by weight. */
export function pick(next: () => number): Action {
  const entries = Object.entries(WEIGHTS) as [Action, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = next() * total;
  for (const [action, weight] of entries) {
    roll -= weight;
    if (roll < 0) return action;
  }
  return entries[entries.length - 1]?.[0] ?? "add";
}

/**
 * The amount of the run's write `n`, in cents: 4 321,00 € plus `n` cents,
 * unlike any amount a budget holds, so each write is found by its amount
 * alone, on every device.
 */
export const STRESS_BASE_CENTS = 432_100;
export function stressCents(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 9_999) {
    throw new Error(`stress: write ${n} out of range`);
  }
  return STRESS_BASE_CENTS + n;
}

/** Whether an amount is one of the run's writes; its number, or null. */
export function stressIndex(cents: number): number | null {
  const n = cents - STRESS_BASE_CENTS;
  return Number.isInteger(n) && n >= 0 && n <= 9_999 ? n : null;
}

/** Cents as typed in Add's amount field: `4321,07`. */
export function typedAmount(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;
}

// ---- the screen, from `uiautomator dump` ----

export type UiNode = {
  text: string;
  desc: string;
  cls: string;
  focused: boolean;
  clickable: boolean;
  bounds: [number, number, number, number];
};

const ATTR = /([a-z-]+)="([^"]*)"/g;

function unescapeXml(s: string): string {
  return s
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&#10;", "\n")
    .replaceAll("&amp;", "&");
}

/** Every node of a dump, with its text, description, class and bounds. */
export function parseUi(xml: string): UiNode[] {
  const nodes: UiNode[] = [];
  for (const match of xml.matchAll(/<node\b([^>]*)\/?>/g)) {
    const attrs = new Map<string, string>();
    for (const [, k, v] of (match[1] ?? "").matchAll(ATTR)) {
      attrs.set(k as string, unescapeXml(v as string));
    }
    const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(attrs.get("bounds") ?? "");
    if (!b) continue;
    nodes.push({
      text: attrs.get("text") ?? "",
      desc: attrs.get("content-desc") ?? "",
      cls: attrs.get("class") ?? "",
      focused: attrs.get("focused") === "true",
      clickable: attrs.get("clickable") === "true",
      bounds: [Number(b[1]), Number(b[2]), Number(b[3]), Number(b[4])],
    });
  }
  return nodes;
}

/** The node whose text or description is `label` (a regex tests either). */
export function findNode(
  nodes: readonly UiNode[],
  label: string | RegExp,
): UiNode | null {
  const hit = (s: string) =>
    typeof label === "string" ? s === label : label.test(s);
  return nodes.find((n) => hit(n.text) || hit(n.desc)) ?? null;
}

/**
 * Add's save seen on screen: its snackbar (where the money went, the due
 * line validated, the name saved, the first offline save) or its undo.
 * Add merely gone is no sign (a crash, a back, another screen): the write
 * stays `unknown`, allowed to land at most once.
 */
const SAVED_SIGNS = [
  /^Annuler$/,
  /\u00a0: reste /,
  / de dépassement$/,
  / validée\u00a0: /,
  / enregistrée?$/,
  /^Enregistrée sur le téléphone\./,
];
export function savedSign(nodes: readonly UiNode[]): boolean {
  return SAVED_SIGNS.some((sign) => findNode(nodes, sign) !== null);
}

/**
 * What `tapAround` never taps: a destructive or leaving control (the
 * snackbar's _Annuler_ takes back a write the run counts), a close
 * or reopen, a transfer's _C’est fait_ (it writes the transfer, a record the
 * run would count as a stranger), and the two that end the run's own session of the phone
 * (_Synchroniser mes appareils_ opens pairing, _Verrouiller Pocket_ locks).
 */
const NEVER_TAP =
  /Annuler|Supprimer|Déconnecter|Se déconnecter|Effacer|Désactiver|Réinitialiser|SUPPRIMER|Révoquer|Retirer|Clôturer|Rouvrir|Synchroniser mes appareils|Verrouiller Pocket|C[’']est fait/;
export function tappable(node: UiNode): boolean {
  return node.clickable && !NEVER_TAP.test(`${node.text} ${node.desc}`);
}

/** The tab bar's labels: Home or another tab is on screen. */
const TABS = ["Accueil", "Activité", "Plan", "Comptes"];
/**
 * A tab of the bar, its badge's count read with it (_Comptes, 2 virements à
 * faire_): the lowest node of that name, so never a screen's title.
 */
export function findTab(nodes: readonly UiNode[], name: string): UiNode | null {
  const named = (s: string) => s === name || s.startsWith(`${name}, `);
  return nodes
    .filter((n) => named(n.text) || named(n.desc))
    .reduce<UiNode | null>(
      (low, n) => (low === null || n.bounds[1] > low.bounds[1] ? n : low),
      null,
    );
}
/** The range line's words while changes wait (`rangeSyncText`). */
const PENDING = /en attente|envoi…|non envoyées?/;

/**
 * The outbox sent, as the screen says it: a tab shown (not Add, not a
 * blank read) and no range line saying a change waits.
 */
export function outboxSettled(nodes: readonly UiNode[]): boolean {
  const tabs = TABS.some((t) => findTab(nodes, t) !== null);
  return tabs && findNode(nodes, PENDING) === null;
}

export function center(node: UiNode): [number, number] {
  const [x1, y1, x2, y2] = node.bounds;
  return [Math.round((x1 + x2) / 2), Math.round((y1 + y2) / 2)];
}

// ---- the verdict ----

/**
 * A write of the run, as the run saw it: `saved` (Add closed after the
 * save), `refused` (Add stayed open with an error: nothing may land), or
 * `unknown` (killed, offline or cut before the run could tell): an unknown
 * write may land once or not at all, never twice.
 */
export type WriteLog = {
  n: number;
  /** The amount typed. */
  cents: number;
  seen: "saved" | "unknown" | "refused";
  /** The computer's time just before the tap that saves, ms: never the phone's. */
  at: number;
  /** The real day (Paris) of the save; two when it fell around midnight. */
  days: string[];
};

/** A live transaction, as the relay's records hold it. */
export type LiveTx = {
  id: string;
  amount: number;
  date: string;
  createdAt: string;
  /** `manual` for what Add saves; `automatic` and `due` are Pocket's own. */
  source: string;
};

/** A live transaction's amount and date. */
export type LiveDated = { amount: number; date: string };

export type Verdict = {
  ok: boolean;
  lost: number[];
  doubled: number[];
  /** Refused by the app, yet landed. */
  ghosts: number[];
  /** Landed with another amount than the one typed (a key lost). */
  wrongAmount: { n: number; typed: number; saved: number }[];
  /** Landed on another day than the real one, past or future. */
  wrongDate: { n: number; days: string[]; saved: string }[];
  landed: number;
  unknownLanded: number;
  unknownMissing: number;
  /** Saved by hand during the run, yet by none of its writes. */
  strangers: LiveDated[];
  /** Live transactions dated after today, the automatic entries included (R4). */
  future: LiveDated[];
};

/** The live transactions dated after `today` (none may be: Global Constraints). */
export function datedAfter(
  live: readonly LiveDated[],
  today: string,
): LiveDated[] {
  return live
    .filter((t) => t.date > today)
    .map(({ amount, date }) => ({ amount, date }));
}

/** Every amount the keypad shows for `cents` typed with some keys lost (or none). */
function typedWithKeysLost(cents: number): Set<number> {
  let typed = [""];
  for (const key of typedAmount(cents)) {
    typed = [...new Set(typed.flatMap((t) => [t, t + key]))];
  }
  return new Set(
    typed.map((t) => {
      const [units = "", decimals = ""] = t.split(",");
      return Number(units) * 100 + Number(decimals.padEnd(2, "0"));
    }),
  );
}

/** The phone's time may read a little before the tap's: the relay's `Date` is in whole seconds. */
const CREATED_SLACK_MS = 5_000;

/**
 * Every write against the live transactions of the Pocket's records (the
 * relay's or a device's): a saved one exactly once, an unknown one at most
 * once, none twice, each with the amount typed and on the real day.
 *
 * A transaction belongs to the write whose turn it was created in, not to
 * the one whose amount it has: an amount saved wrong is then wrong, neither
 * a write lost nor, when it falls on another write's amount, one doubled.
 * Created at a time the run doesn't know (the phone's clock was wrong), it
 * goes to the write of its amount, then to one a lost key explains.
 * `before` holds the ids the Pocket had before the run.
 */
export function judge(
  writes: readonly WriteLog[],
  live: readonly LiveTx[],
  today: string,
  before: ReadonlySet<string> = new Set(),
): Verdict {
  const made = new Map<number, LiveTx[]>(writes.map((w) => [w.n, []]));
  const keysLost = new Map(
    writes.map((w) => [w.n, typedWithKeysLost(w.cents)]),
  );
  const of = (w: WriteLog) => made.get(w.n) as LiveTx[];
  const free = (w: WriteLog) => of(w).length === 0;
  const fits = (w: WriteLog, t: LiveTx) =>
    keysLost.get(w.n)?.has(t.amount) === true;
  const inTurn = (w: WriteLog, t: LiveTx) => {
    const at = Date.parse(t.createdAt) + CREATED_SLACK_MS;
    const next = writes[writes.indexOf(w) + 1];
    return at >= w.at && (next === undefined || at < next.at);
  };
  let left = live.filter((t) => t.source === "manual" && !before.has(t.id));
  for (const belongs of [
    (w: WriteLog, t: LiveTx) => inTurn(w, t) && fits(w, t),
    (w: WriteLog, t: LiveTx) => free(w) && t.amount === w.cents,
    (w: WriteLog, t: LiveTx) => free(w) && inTurn(w, t),
    (w: WriteLog, t: LiveTx) => free(w) && fits(w, t),
    // A second copy whose creation time says nothing.
    (w: WriteLog, t: LiveTx) => t.amount === w.cents,
  ]) {
    left = left.filter((t) => {
      const write = writes.find((w) => belongs(w, t));
      if (write) of(write).push(t);
      return write === undefined;
    });
  }

  const lost: number[] = [];
  const doubled: number[] = [];
  const ghosts: number[] = [];
  const wrongAmount: Verdict["wrongAmount"] = [];
  const wrongDate: Verdict["wrongDate"] = [];
  let landed = 0;
  let unknownLanded = 0;
  let unknownMissing = 0;
  for (const w of writes) {
    const txs = of(w);
    if (txs.length > 1) doubled.push(w.n);
    if (txs.length >= 1) landed++;
    if (w.seen === "saved" && txs.length === 0) lost.push(w.n);
    if (w.seen === "refused" && txs.length > 0) ghosts.push(w.n);
    if (w.seen === "unknown") {
      if (txs.length === 0) unknownMissing++;
      else unknownLanded++;
    }
    for (const t of txs) {
      if (t.amount !== w.cents) {
        wrongAmount.push({ n: w.n, typed: w.cents, saved: t.amount });
      }
      if (!w.days.includes(t.date)) {
        wrongDate.push({ n: w.n, days: w.days, saved: t.date });
      }
    }
  }
  const strangers = left
    .map(({ amount, date }) => ({ amount, date }))
    .sort((a, b) => a.amount - b.amount);
  const future = datedAfter(live, today);
  return {
    ok: [
      lost,
      doubled,
      ghosts,
      wrongAmount,
      wrongDate,
      strangers,
      future,
    ].every((faults) => faults.length === 0),
    lost,
    doubled,
    ghosts,
    wrongAmount,
    wrongDate,
    landed,
    unknownLanded,
    unknownMissing,
    strangers,
    future,
  };
}

/** Figures by name (`month 2026-12`, `account <id>`…), in cents. */
export type Figures = Record<string, number>;

/** Every figure that differs between two devices (or a device and the relay), to the cent. */
export function differences(
  truth: Figures,
  seen: Figures,
): { name: string; truth: number | null; seen: number | null }[] {
  const names = [...new Set([...Object.keys(truth), ...Object.keys(seen)])];
  return names
    .sort()
    .filter((name) => truth[name] !== seen[name])
    .map((name) => ({
      name,
      truth: truth[name] ?? null,
      seen: seen[name] ?? null,
    }));
}

/** `4 321,07 €` (narrow no-break spaces, as the apps print it) → 432107; null if none. */
export function centsFromText(text: string): number | null {
  const m = /(−|-)?\s?((?:\d{1,3}[\s  ]?)+),(\d{2})\s?€/.exec(text);
  if (!m) return null;
  const units = Number((m[2] ?? "").replace(/[\s  ]/g, ""));
  const cents = units * 100 + Number(m[3]);
  return m[1] ? -cents : cents;
}

// ---- the figures as the apps say them ----

/** Every run of spaces (no-break and narrow included) as one space. */
const flat = (s: string) => s.replace(/[\s\u00a0\u202f]+/g, " ").trim();

/**
 * The first amount of a spoken text, as `spokenMoney` says it
 * (`1234 euros 56`, `moins 48 euros`, `50 centimes`), in cents: exact, no
 * rounding; null if none.
 */
export function centsFromSpoken(text: string): number | null {
  const m =
    /(moins |plus )?(?:(\d+) euros?(?: (\d{2})(?!\d))?|(\d+) centimes?)/.exec(
      flat(text),
    );
  if (!m) return null;
  const cents =
    m[4] !== undefined ? Number(m[4]) : Number(m[2]) * 100 + Number(m[3] ?? 0);
  return m[1] === "moins " ? -cents : cents;
}

/** A row of Comptes to read: an account (_solde_), a loan (_reste à payer_) or a pot. */
export type Row = {
  key: string;
  kind: "account" | "loan" | "pot";
  name: string;
};

/** One figure from every reading of a row: NaN when two readings disagree. */
function one(values: readonly number[]): number | undefined {
  const distinct = [...new Set(values)];
  if (distinct.length === 0) return undefined;
  return distinct.length === 1 ? distinct[0] : Number.NaN;
}

/**
 * Each row's figure, read from that row's own spoken label (the accounts'
 * `view.spoken`: _Livret A, épargne, solde 1234 euros 10._; _Poche Voyage,
 * 850 euros…_; _Prêt auto, reste à payer 3240 euros…_), never from a figure
 * elsewhere on the screen. A row not found is absent (a difference); two
 * labels of one row that disagree give NaN (a difference).
 */
export function rowFigures(
  labels: readonly string[],
  rows: readonly Row[],
): Figures {
  const texts = labels.map(flat);
  const out: Figures = {};
  for (const row of rows) {
    const values: number[] = [];
    for (const text of texts) {
      let rest: string | null = null;
      if (row.kind === "pot") {
        const head = `Poche ${row.name}, `;
        if (text.startsWith(head)) rest = text.slice(head.length);
      } else if (
        row.kind === "account" &&
        (text.startsWith(`${row.name}, `) ||
          text.startsWith(`Épargne, ${row.name}, `)) &&
        text.includes(". Ouvrir le compte")
      ) {
        const start = text.indexOf(`${row.name}, `) + row.name.length + 2;
        rest = text.slice(start, text.indexOf(". Ouvrir le compte"));
      } else if (
        row.kind === "loan" &&
        text.startsWith(`${row.name}, reste `) &&
        !text.startsWith(`${row.name}, reste à payer `) &&
        text.includes(" à payer")
      ) {
        rest = text.slice(
          row.name.length + ", reste ".length,
          text.indexOf(" à payer"),
        );
      } else if (text.startsWith(`${row.name}, `)) {
        const marker = row.kind === "loan" ? ", reste à payer " : ", solde ";
        const at = text.indexOf(marker);
        if (at >= 0) rest = text.slice(at + marker.length);
      }
      const cents = rest === null ? null : centsFromSpoken(rest);
      if (cents !== null) values.push(cents);
    }
    const value = one(values);
    if (value !== undefined) out[row.key] = value;
  }
  return out;
}

/** What Home says of its figure (`figureView`), and the sign its label carries. */
const HERO_SIGN: Record<string, 1 | -1> = {
  "Reste à dépenser": 1,
  "Il manque": -1,
  "Il restait": 1,
  "Il a manqué": -1,
};

/**
 * Home's figure from its spoken label, for the month on screen: the current
 * month's _Reste à dépenser, 507 euros 85. Voir le calcul._ or _Il manque 52
 * euros 15._, a past one's _Il restait …_ or _Il a manqué …_. The figure
 * doesn't name its month, so the header must say it is `month` (_octobre_;
 * null, the current one: _Décembre, …, en cours. Choisir un mois._, the sync
 * status after it when there is one; `monthSwitcherText`). Signed, exact to the
 * cent; null when the screen shows no figure for that month; NaN when two
 * disagree.
 */
export function heroFigure(
  labels: readonly string[],
  month: string | null,
): number | null {
  const texts = labels.map(flat);
  const shown = texts.some((text) => {
    const m = /^(\S+?)(?: \d{4})?(?:,.*)?\. Choisir un mois\.$/.exec(text);
    if (!m) return false;
    return month === null
      ? /, en cours[,.]/.test(text)
      : (m[1] ?? "").toLowerCase() === month;
  });
  if (!shown) return null;
  const values: number[] = [];
  for (const text of texts) {
    const m =
      /^(Reste à dépenser|Il manque|Il restait|Il a manqué),? (\d.*)$/.exec(
        text,
      );
    const cents = m ? centsFromSpoken(m[2] ?? "") : null;
    if (m && cents !== null) values.push((HERO_SIGN[m[1] ?? ""] ?? 1) * cents);
  }
  return one(values) ?? null;
}
