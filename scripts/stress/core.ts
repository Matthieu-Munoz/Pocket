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
  clockBack: 1,
  pullToRefresh: 1,
};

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
 * What `tapAround` never taps: a destructive or leaving control, a close
 * or reopen, and the two that end the run's own session of the phone
 * (_Synchroniser mes appareils_ opens pairing, _Verrouiller Pocket_ locks).
 */
const NEVER_TAP =
  /Supprimer|Déconnecter|Se déconnecter|Effacer|Désactiver|Réinitialiser|SUPPRIMER|Révoquer|Retirer|Clôturer|Rouvrir|Synchroniser mes appareils|Verrouiller Pocket/;
export function tappable(node: UiNode): boolean {
  return node.clickable && !NEVER_TAP.test(`${node.text} ${node.desc}`);
}

/** The tab bar's labels: Home or another tab is on screen. */
const TABS = ["Accueil", "Activité", "Plan", "Comptes"];
/** The range line's words while changes wait (`rangeSyncText`). */
const PENDING = /en attente|envoi…|non envoyées?/;

/**
 * The outbox sent, as the screen says it: a tab shown (not Add, not a
 * blank read) and no range line saying a change waits.
 */
export function outboxSettled(nodes: readonly UiNode[]): boolean {
  const tabs = TABS.some((t) => findNode(nodes, t) !== null);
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
  cents: number;
  seen: "saved" | "unknown" | "refused";
};

export type Verdict = {
  ok: boolean;
  lost: number[];
  doubled: number[];
  /** Refused by the app, yet landed. */
  ghosts: number[];
  landed: number;
  unknownLanded: number;
  unknownMissing: number;
  /** Stress amounts found that the run never wrote (a write from another run, or a bug). */
  strangers: number[];
  /** Live transactions dated after today (the clock jump's writes once it is back: R4). */
  future: LiveDated[];
};

/** A live transaction's amount and date. */
export type LiveDated = { amount: number; date: string };

/** The live transactions dated after `today` (none may be: Global Constraints). */
export function datedAfter(
  live: readonly LiveDated[],
  today: string,
): LiveDated[] {
  return live
    .filter((t) => t.date > today)
    .map(({ amount, date }) => ({ amount, date }));
}

/**
 * Every write against the live transactions of the Pocket's records (the
 * relay's or a device's): a saved one exactly once, an unknown one at most
 * once, none twice.
 */
export function judge(
  writes: readonly WriteLog[],
  liveAmounts: readonly number[],
  future: readonly LiveDated[] = [],
): Verdict {
  const counts = new Map<number, number>();
  for (const cents of liveAmounts) {
    const n = stressIndex(cents);
    if (n !== null) counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  const lost: number[] = [];
  const doubled: number[] = [];
  const ghosts: number[] = [];
  let landed = 0;
  let unknownLanded = 0;
  let unknownMissing = 0;
  const written = new Set<number>();
  for (const w of writes) {
    written.add(w.n);
    const count = counts.get(w.n) ?? 0;
    if (count > 1) doubled.push(w.n);
    if (count >= 1) landed++;
    if (w.seen === "saved" && count === 0) lost.push(w.n);
    if (w.seen === "refused" && count > 0) ghosts.push(w.n);
    if (w.seen === "unknown") {
      if (count === 0) unknownMissing++;
      else unknownLanded++;
    }
  }
  const strangers = [...counts.keys()]
    .filter((n) => !written.has(n))
    .sort((a, b) => a - b);
  return {
    ok:
      lost.length === 0 &&
      doubled.length === 0 &&
      ghosts.length === 0 &&
      strangers.length === 0 &&
      future.length === 0,
    lost,
    doubled,
    ghosts,
    landed,
    unknownLanded,
    unknownMissing,
    strangers,
    future: [...future],
  };
}

/** Figures by name (`leftToSpend 2026-12`, `account <id>`…), in cents. */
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

/**
 * Home's hero figure from its spoken label, for the month shown: the
 * current month's _Reste à dépenser : 785 euros 65, …_ (`month` null), a
 * past month's _Reste à dépenser en octobre : …_ or a closed one's _Reste du
 * mois de novembre : …_. Exact to the cent; null when the screen shows no
 * hero for that month; NaN when two disagree.
 */
export function heroFigure(
  labels: readonly string[],
  month: string | null,
): number | null {
  const values: number[] = [];
  for (const label of labels) {
    const m =
      /^Reste (?:à dépenser(?: en (\S+))?|du mois (?:de |d’)(\S+)) ?: (.*)$/.exec(
        flat(label),
      );
    if (!m) continue;
    const named = m[1] ?? m[2] ?? null;
    if (named !== month) continue;
    const cents = centsFromSpoken(m[3] ?? "");
    if (cents !== null) values.push(cents);
  }
  return one(values) ?? null;
}
