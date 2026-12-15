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
};

/**
 * Every write against the live transactions of the Pocket's records (the
 * relay's or a device's): a saved one exactly once, an unknown one at most
 * once, none twice.
 */
export function judge(
  writes: readonly WriteLog[],
  liveAmounts: readonly number[],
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
  const strangers = [...counts.keys()].filter((n) => !written.has(n)).sort();
  return {
    ok:
      lost.length === 0 &&
      doubled.length === 0 &&
      ghosts.length === 0 &&
      strangers.length === 0,
    lost,
    doubled,
    ghosts,
    landed,
    unknownLanded,
    unknownMissing,
    strangers,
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
