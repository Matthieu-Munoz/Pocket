// Gestures that must change nothing (owner round 4 § 2). Over `adb`, on the
// four tabs, setup's step 5 and one long sheet: scrolls, diagonal ones, a
// short flick, a drag that starts sideways, a finger that rests and then
// scrolls, a tap on a moving list. After each, the phone's store holds the
// same records with the same last clock, and the same screen is open. One
// line per gesture; exits 1 on a change, 2 when it can't run.
//
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/gestures/run.ts \
//     [--serial emulator-5554] [--package fr.matthieumnz.pocket] \
//     [--only Accueil,Activité] [--skip "Premiers pas"]
//
// What it needs first, and how to build for it: README.md beside this file.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";

const { values: opt } = parseArgs({
  options: {
    serial: { type: "string", default: "emulator-5554" },
    package: { type: "string", default: "fr.matthieumnz.pocket" },
    only: { type: "string" },
    skip: { type: "string" },
  },
});
const PKG = opt.package;

// ---- adb ----

function adb(...args: string[]): Buffer {
  return execFileSync("adb", ["-s", opt.serial, ...args], {
    timeout: 30_000,
    maxBuffer: 1 << 29,
    stdio: ["ignore", "pipe", "pipe"],
  });
}
const shell = (command: string) => adb("shell", command).toString("utf8");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function stop(why: string): never {
  console.error(`gestures: ${why}`);
  process.exit(2);
}

// ---- the store ----

/** The phone's store as the disk has it: counts and clocks, nothing opened. */
type Store = { records: number; clock: string; unsent: number };

const FILES = `files/SQLite/pocket-store.db`;
const dir = mkdtempSync(path.join(tmpdir(), "pocket-gestures-"));

/** One of the store's files, or null when the phone has none by that name. */
function pull(suffix: string): Buffer | null {
  const name = `${FILES}${suffix}`;
  const there = shell(
    `run-as ${PKG} sh -c 'test -f ${name} && echo yes; true'`,
  ).includes("yes");
  return there ? adb("exec-out", "run-as", PKG, "cat", name) : null;
}

function readStore(): Store {
  const file = path.join(dir, "store.db");
  for (let attempt = 0; ; attempt++) {
    try {
      for (const suffix of ["", "-wal", "-journal"]) {
        const bytes = pull(suffix);
        if (bytes) writeFileSync(`${file}${suffix}`, bytes);
        else rmSync(`${file}${suffix}`, { force: true });
      }
      const db = new DatabaseSync(file);
      try {
        const row = db
          .prepare(
            `SELECT (SELECT count(*) FROM journal) AS records,
                    (SELECT coalesce(max(hlc), '') FROM journal) AS clock,
                    (SELECT count(*) FROM outbox) AS unsent`,
          )
          .get();
        return row as Store;
      } finally {
        db.close();
      }
    } catch (error) {
      // A copy taken in the middle of a write: once more.
      if (attempt === 3) throw error;
    }
  }
}

const sameStore = (a: Store, b: Store) =>
  a.records === b.records && a.clock === b.clock && a.unsent === b.unsent;
const told = (s: Store) =>
  `${s.records} records, ${s.unsent} unsent, last clock ${s.clock}`;

// ---- the screen ----

type Node = {
  /** What it says: its text, else its description. */
  says: string;
  selected: boolean;
  bounds: [number, number, number, number];
};

function screen(): Node[] {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const out = shell("uiautomator dump /sdcard/pocket-gestures.xml");
      if (!out.includes("dumped")) continue;
      const xml = adb("exec-out", "cat", "/sdcard/pocket-gestures.xml");
      return [...xml.toString("utf8").matchAll(/<node\b([^>]*)>/g)].flatMap(
        ([, attributes = ""]) => {
          const of = (name: string) =>
            new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1] ?? "";
          const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(of("bounds"));
          if (!b) return [];
          const [x1, y1, x2, y2] = b.slice(1).map(Number);
          return [
            {
              says: of("text") || of("content-desc"),
              selected: of("selected") === "true",
              bounds: [x1, y1, x2, y2] as Node["bounds"],
            },
          ];
        },
      );
    } catch {
      // The dump fails while the screen animates: once more.
    }
  }
  return [];
}

function tap({ bounds: [x1, y1, x2, y2] }: Node): void {
  shell(`input tap ${Math.round((x1 + x2) / 2)} ${Math.round((y1 + y2) / 2)}`);
}

const says = (n: Node, name: string) =>
  n.says === name || n.says.startsWith(`${name}, `);

/** A tab's item on the dock: the lowest node that says its name. */
function tabOf(nodes: Node[], name: string): Node | undefined {
  return nodes
    .filter((n) => says(n, name))
    .toSorted((a, b) => b.bounds[1] - a.bounds[1])[0];
}

async function until(found: () => boolean, ms = 8_000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (found()) return true;
    await sleep(300);
  }
  return false;
}

type Screen = {
  name: string;
  /** Opens it, at its top. */
  open(): Promise<void>;
  /** Whether it is what the phone shows, with nothing over it. */
  shown(nodes: Node[]): boolean;
  /** It opens near its end: a list to set moving goes the other way. */
  atEnd?: boolean;
};

const TABS = ["Accueil", "Activité", "Plan", "Comptes"];

/** Back to the tabs: a drawer or a screen over them is closed. */
async function toTabs(): Promise<Node[]> {
  for (let i = 0; i < 4; i++) {
    const nodes = screen();
    if (TABS.every((t) => tabOf(nodes, t))) return nodes;
    // Setup's back is its previous step: its close leaves it.
    const close = nodes.find((n) => n.says === "Fermer");
    if (close && nodes.some((n) => n.says === "Retour")) tap(close);
    else shell("input keyevent 4");
    await sleep(700);
    if (!shell("dumpsys window").includes(`${PKG}/`)) break;
  }
  launch();
  await sleep(3_000);
  return screen();
}

const launch = () =>
  shell(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);

const tab = (name: string): Screen => ({
  name,
  async open() {
    const item = tabOf(await toTabs(), name);
    if (!item) return;
    tap(item);
    await sleep(700);
    // The dock's reselect scrolls to the top.
    tap(item);
    await sleep(700);
  },
  // The dock shows on the tabs alone, and not under a drawer or a menu.
  shown: (nodes) =>
    TABS.every((t) => tabOf(nodes, t)) &&
    nodes.some((n) => n.selected && says(n, name)),
});

const SHEET = "Choisir un mois";

const SCREENS: Screen[] = [
  ...TABS.map(tab),
  {
    name: "Premiers pas",
    // Setup left at step 5: the close's reminder opens it there.
    async open() {
      await toTabs();
      shell(
        `am start -a android.intent.action.VIEW -d pocket://cloture ${PKG}`,
      );
      await sleep(1_500);
    },
    // Its footer: the title scrolls away.
    shown: (nodes) =>
      nodes.some((n) => /^Marge prévue/.test(n.says)) &&
      nodes.some((n) => n.says === "Passer"),
  },
  {
    name: SHEET,
    // On the current month, with only the past ones under it.
    atEnd: true,
    async open() {
      const home = tabOf(await toTabs(), "Accueil");
      if (home) tap(home);
      await sleep(700);
      const heading = screen().find((n) => /[Cc]hoisir un mois/.test(n.says));
      if (heading) tap(heading);
      await sleep(1_200);
    },
    shown: (nodes) =>
      nodes.some((n) => n.says === SHEET) && !tabOf(nodes, "Accueil"),
  },
];

// ---- the gestures ----

const [, w = "1080", h = "2400"] =
  /(\d+)x(\d+)\s*$/.exec(shell("wm size").trim()) ?? [];
/** A point given on a 1080 × 2400 screen, on this one. */
const at = (x: number, y: number) =>
  `${Math.round((x * Number(w)) / 1080)} ${Math.round((y * Number(h)) / 2400)}`;
const swipe = (x: number, y: number, x2: number, y2: number, ms: number) =>
  `input swipe ${at(x, y)} ${at(x2, y2)} ${ms}`;
/** A finger through `points`, resting `rest` seconds on the first. */
const drag = (rest: number, ...points: [number, number][]) =>
  points
    .map(
      ([x, y], i) =>
        `input motionevent ${i === 0 ? "DOWN" : "MOVE"} ${at(x, y)}`,
    )
    .toSpliced(1, 0, `sleep ${rest}`)
    .concat(`input motionevent UP ${at(...(points.at(-1) ?? [0, 0]))}`)
    .join("; ");

/** The list set moving, then a tap on it right after. */
const tapMoving = ({ atEnd }: Screen) =>
  `${atEnd ? swipe(540, 900, 540, 1700, 60) : swipe(540, 1700, 540, 500, 60)}; input tap ${at(540, 1300)}`;

const GESTURES: [string, string | ((on: Screen) => string)][] = [
  // First, while there is a list left to move.
  ["a tap on a moving list", tapMoving],
  ["vertical", swipe(800, 1500, 800, 900, 300)],
  ["30°", swipe(800, 1500, 280, 1200, 300)],
  ["45°", swipe(800, 1500, 350, 1050, 300)],
  ["60°", swipe(800, 1500, 500, 980, 300)],
  ["a 120 ms flick", swipe(800, 1600, 450, 1250, 120)],
  [
    "a drag that starts sideways",
    drag(0, [800, 1500], [768, 1496], [700, 1350], [600, 1100], [500, 900]),
  ],
  [
    "a rest, then a scroll",
    drag(0.3, [800, 1500], [800, 1470], [790, 1300], [780, 900]),
  ],
];

// ---- the run ----

if (!shell(`run-as ${PKG} ls files/SQLite 2>&1`).includes("pocket-store.db"))
  stop(
    `the store of ${PKG} can't be read: install a build made for it (scripts/gestures/README.md)`,
  );

const named = (list: string | undefined) =>
  list?.split(",").map((s) => s.trim());
const only = named(opt.only);
const skip = named(opt.skip) ?? [];
const unknown = [...(only ?? []), ...skip].filter(
  (name) => !SCREENS.some((s) => s.name === name),
);
if (unknown.length > 0)
  stop(
    `no screen named ${unknown.join(", ")}: ${SCREENS.map((s) => s.name).join(", ")}`,
  );
let failed = 0;

launch();
await sleep(4_000);
for (const s of SCREENS) {
  if ((only && !only.includes(s.name)) || skip.includes(s.name)) {
    console.log(`SKIP  ${s.name}`);
    continue;
  }
  for (const [name, command] of GESTURES) {
    await s.open();
    if (!(await until(() => s.shown(screen())))) {
      failed++;
      console.log(`FAIL  ${s.name}: can't be opened`);
      break;
    }
    const before = readStore();
    shell(typeof command === "string" ? command : command(s));
    // The list settles, a row that left has written (its exit, then the store).
    await sleep(1_500);
    const after = readStore();
    const kept = sameStore(before, after);
    const open = s.shown(screen());
    if (!kept || !open) failed++;
    console.log(
      `${kept && open ? "ok  " : "FAIL"}  ${s.name}: ${name}${
        kept ? "" : `: the store changed (${told(before)} → ${told(after)})`
      }${open ? "" : ": another screen is open"}`,
    );
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(failed === 0 ? "nothing changed" : `${failed} changed something`);
process.exit(failed === 0 ? 0 : 1);
