// The stress run (Phase 7, Task R3; Review Focus 1: never lose or duplicate
// a write under abuse). Over `adb`, against the phone's own store, a seeded
// random run: Add's writes (some tapped twice), taps around the app,
// airplane mode on and off, `am force-stop` between steps, the clock jumped
// ahead and set back. Then the network back and the app opened until it has
// sent everything, the relay read in Node with the Pocket's key, and a
// browser of the same Pocket (Playwright) pulling it: every write the run
// saw saved is there exactly once, an unknown one (killed or offline before
// the run could tell) at most once, none twice, each with the amount typed
// and on the real day (this computer's, never the phone's); and each figure the relay's
// records give (every month's headline on Home, every account,
// loan and pot on Comptes) is the one the web and the phone show, read from
// each figure's own spoken label and equal to the cent; and no live
// transaction is dated after today (the clock jump's writes: R4).
//
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file-if-exists=.env \
//     scripts/stress/android.ts [--minutes 5] [--seed 1] [--serial emulator-5554] \
//       [--package fr.matthieumnz.pocket] [--out /private/tmp/pocket-stress] \
//       [--web http://localhost:3041] [--email <the phone's account>] \
//       [--no-compare] [--no-clock] [--plan random|clock]
//
// `--plan clock` runs the clock's own steps instead of the random ones
// (`CLOCK_PLAN`, a few minutes whatever `--minutes` says). Any other name is
// refused, and so is `--plan clock` with `--no-clock`.
//
// Before it (the gate prepares these; the run checks what it can):
// - the emulator lock (`mkdir /private/tmp/pocket-emulator.lock`), the
//   phone on a build of the commit under test, signed in against the
//   server `--web` names (its database in DATABASE_URL), Cloud Sync on,
//   holding the budget to stress (the synthetic year; `pocket://dev/seed-local`
//   gives the example world on a dev build);
// - POCKET_STRESS_WORDS: the Pocket's 12 words (_Réglages › Mots de
//   récupération_), so Node opens the relay's records; never logged.
//
// Everything the run does goes to `<out>/<timestamp>/events.jsonl`, the
// writes to `writes.json`, the verdict to `verdict.json`. Exit 0 only when
// the verdict passes.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const relative = specifier.startsWith(".") || specifier.startsWith("/");
      const code = (error as { code?: string }).code;
      if (
        !relative ||
        (code !== "ERR_MODULE_NOT_FOUND" &&
          code !== "ERR_UNSUPPORTED_DIR_IMPORT")
      ) {
        throw error;
      }
      for (const suffix of [".ts", "/index.ts"]) {
        try {
          return nextResolve(`${specifier}${suffix}`, context);
        } catch {}
      }
      throw error;
    }
  },
});

const core = await import("./core.ts");
const {
  center,
  centsFromSpoken,
  differences,
  findNode,
  findTab,
  heroFigure,
  judge,
  outboxSettled,
  parseUi,
  pick,
  planOf,
  rng,
  rowFigures,
  savedSign,
  stressCents,
  tappable,
  typedAmount,
} = core;
type UiNode = import("./core.ts").UiNode;
type WriteLog = import("./core.ts").WriteLog;
type LiveTx = import("./core.ts").LiveTx;
type Id = import("../../packages/shared/src/index.ts").Id;
type Action = import("./core.ts").Action;
type Row = import("./core.ts").Row;

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..");

const { values: opt } = parseArgs({
  options: {
    minutes: { type: "string", default: "5" },
    seed: { type: "string", default: String(Date.now() % 100_000) },
    serial: { type: "string", default: "emulator-5554" },
    package: { type: "string", default: "fr.matthieumnz.pocket" },
    out: { type: "string", default: "/private/tmp/pocket-stress" },
    web: { type: "string", default: "http://localhost:3041" },
    email: { type: "string" },
    "no-compare": { type: "boolean", default: false },
    "no-clock": { type: "boolean", default: false },
    plan: { type: "string", default: "random" },
  },
});

const PKG = opt.package as string;
const SERIAL = opt.serial as string;
const MINUTES = Number(opt.minutes);
const SEED = Number(opt.seed);
// Before anything is touched: a plan it can't run stops here.
const plan = planOf(opt.plan as string, { noClock: opt["no-clock"] === true });
const runDir = path.join(
  opt.out as string,
  new Date().toISOString().replaceAll(":", "-").slice(0, 19),
);
mkdirSync(runDir, { recursive: true });
const startedAt = Date.now();

function log(event: string, detail: Record<string, unknown> = {}): void {
  const line = { t: Date.now() - startedAt, event, ...detail };
  appendFileSync(
    path.join(runDir, "events.jsonl"),
    `${JSON.stringify(line)}\n`,
  );
  console.log(
    `${(line.t / 1000).toFixed(1).padStart(6)}s ${event}`,
    Object.keys(detail).length ? JSON.stringify(detail) : "",
  );
}

// ---- adb ----

function adb(...args: string[]): string {
  return execFileSync("adb", ["-s", SERIAL, ...args], {
    encoding: "utf8",
    timeout: 30_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
}
const shell = (...args: string[]) => adb("shell", ...args);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function screen(): UiNode[] {
  for (let i = 0; i < 3; i++) {
    try {
      shell("uiautomator", "dump", "/sdcard/pocket-stress.xml");
      const nodes = parseUi(
        adb("exec-out", "cat", "/sdcard/pocket-stress.xml"),
      );
      // Metro's warning banner intercepts the decimal key and the tab bar.
      // Only dismiss its own close icon, never an app dialog or a redbox.
      const warning = findNode(nodes, /^!, Open debugger to view warnings\.$/);
      if (!warning) return nodes;
      const [left, top, right, bottom] = warning.bounds;
      const close = nodes.find(
        ({ cls, bounds: [x, y, x2, y2] }) =>
          cls === "android.widget.ImageView" &&
          x > left + 0.9 * (right - left) &&
          x2 <= right &&
          y >= top &&
          y2 <= bottom,
      );
      if (!close) return [];
      log("dismiss Metro warning");
      tap(close);
    } catch {
      // The dump fails while the screen animates: once more.
    }
  }
  return [];
}

function tap(node: UiNode, times = 1): void {
  const [x, y] = center(node);
  // Two taps in one shell command: as close together as a double tap.
  const one = `input tap ${x} ${y}`;
  shell(Array.from({ length: times }, () => one).join(" && "));
}

async function waitFor(
  label: string | RegExp,
  ms = 6_000,
): Promise<UiNode | null> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const node = findNode(screen(), label);
    if (node) return node;
    await sleep(400);
  }
  return null;
}

/** Pocket's window has the focus. */
const inFront = () =>
  /mCurrentFocus=Window\{[^}]*\}/
    .exec(shell("dumpsys", "window"))?.[0]
    ?.includes(`${PKG}/`) ?? false;

function launch(): void {
  shell("monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1");
}

function link(url: string): void {
  shell("am", "start", "-a", "android.intent.action.VIEW", "-d", url, PKG);
}

function airplane(on: boolean): void {
  shell("cmd", "connectivity", "airplane-mode", on ? "enable" : "disable");
}

/** The phone's clock set to `ms` (auto time off first); false when the build refuses. */
function setClock(ms: number): boolean {
  try {
    shell("settings", "put", "global", "auto_time", "0");
    const out = shell("cmd", "alarm", "set-time", String(ms));
    return !/error|exception|denied/i.test(out);
  } catch {
    return false;
  }
}

// ---- the run ----

const writes: WriteLog[] = [];
let addAttempts = 0;
let clockWrong = false;
let clockWorks = !opt["no-clock"];

/** The real day in Paris, by this computer's clock. */
const realDay = (ms: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(ms);

/** The keypad's key for a character of `4321,07`. */
const KEY: Record<string, string> = { ",": "Virgule" };

/**
 * Add (add.md): `pocket://ajouter`, the amount on Pocket's keypad, _Suivant_,
 * then the first row that saves (_Sans nom, hors plan, enregistrer_), tapped
 * twice when `double`. Saved when Add closes; refused when it stays open
 * with an error; unknown otherwise.
 */
async function addOnce(double: boolean): Promise<void> {
  addAttempts++;
  const n = writes.length;
  const cents = stressCents(n);
  if (findNode(screen(), /^Nouvelle dépense$/)) await leaveAdd();
  link("pocket://ajouter");
  let keypad = await waitFor("Suivant", 6_000);
  if (!keypad) {
    // A link that comes while the app still starts can be dropped: once more.
    link("pocket://ajouter");
    keypad = await waitFor("Suivant", 6_000);
  }
  if (!keypad) {
    log("add: no keypad", { n });
    return;
  }
  let nodes = screen();
  for (const ch of typedAmount(cents)) {
    const key = findNode(nodes, KEY[ch] ?? ch);
    if (!key) {
      log("add: no key", { n, ch });
      return;
    }
    tap(key);
  }
  nodes = screen();
  const display = findNode(nodes, /^Montant\s*:/);
  const entered = centsFromSpoken(display?.desc || display?.text || "");
  if (entered !== cents) {
    log("add: keypad mismatch", { n, cents, entered });
    await leaveAdd();
    return;
  }
  const next = findNode(nodes, "Suivant");
  if (next) tap(next);
  const row = await waitFor(/, enregistrer$/, 4_000);
  if (!row) {
    log("add: no row that saves", { n });
    return;
  }
  // From here the write may land: logged before the tap.
  const at = Date.now();
  const entry: WriteLog = {
    n,
    cents,
    seen: "unknown",
    at,
    days: [realDay(at)],
  };
  writes.push(entry);
  tap(row, double ? 2 : 1);
  if (realDay(Date.now()) !== realDay(at)) entry.days.push(realDay(Date.now()));
  await sleep(1_500);
  nodes = screen();
  // Saved only on a positive sign (the snackbar); Add merely gone stays unknown.
  if (!findNode(nodes, /^Nouvelle dépense$/)) {
    if (savedSign(nodes)) entry.seen = "saved";
  } else if (findNode(nodes, /invalide|impossible|erreur/i)) {
    entry.seen = "refused";
    const error = findNode(nodes, /invalide|impossible|erreur/i);
    log("add refused", { n, message: error?.text ?? error?.desc });
    await leaveAdd();
  }
  log(double ? "add twice" : "add", {
    n,
    amount: typedAmount(cents),
    seen: entry.seen,
  });
}

/** Out of Add, its draft abandoned (_Abandonner_). */
async function leaveAdd(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    const nodes = screen();
    const out =
      findNode(nodes, "Abandonner") ??
      findNode(nodes, "Retour") ??
      findNode(nodes, "Fermer");
    if (!out) return;
    tap(out);
    await sleep(800);
  }
}

async function act(action: Action, next: () => number): Promise<void> {
  switch (action) {
    case "add":
      return addOnce(false);
    case "addDoubleTap":
      return addOnce(true);
    case "tapAround": {
      // Never a destructive, leaving or locking control (`tappable`).
      const nodes = screen().filter(tappable);
      const node = nodes[Math.floor(next() * nodes.length)];
      if (node) {
        tap(node);
        log("tap", { on: node.text || node.desc || node.cls });
      }
      await sleep(600);
      shell("input", "keyevent", "4");
      return;
    }
    case "airplaneOn":
      airplane(true);
      log("airplane on");
      return;
    case "airplaneOff":
      airplane(false);
      log("airplane off");
      return;
    case "forceStop":
      shell("am", "force-stop", PKG);
      log("force-stop");
      await sleep(500);
      launch();
      await sleep(2_500);
      return;
    case "clockJump":
      // 2030, as Review Focus 1 has it.
      return setWrongClock("2030-06-15");
    case "clockPast":
      return setWrongClock("2023-06-16");
    case "clockBack":
      if (!clockWrong) return;
      setClock(Date.now());
      clockWrong = false;
      log("clock → now");
      return;
    case "pullToRefresh": {
      shell("input", "swipe", "540", "600", "540", "1600", "300");
      log("pull to refresh");
      return;
    }
  }
}

/** The phone's clock set to 10:00 UTC on `day`; skipped when the build refuses. */
function setWrongClock(day: string): void {
  if (!clockWorks) return;
  if (setClock(Date.parse(`${day}T10:00:00Z`))) {
    clockWrong = true;
    log(`clock → ${day}`);
  } else {
    clockWorks = false;
    log("clock: the build refuses set-time, jumps skipped");
  }
}

function restore(): void {
  try {
    airplane(false);
    setClock(Date.now());
    shell("settings", "put", "global", "auto_time", "1");
  } catch (error) {
    log("restore failed", { error: String(error) });
  }
}

async function run(): Promise<void> {
  if (
    !execFileSync("adb", ["devices"], { encoding: "utf8" }).includes(SERIAL)
  ) {
    throw new Error(`stress: ${SERIAL} isn't attached`);
  }
  if (!shell("pm", "path", PKG).includes("package:")) {
    throw new Error(`stress: ${PKG} isn't installed`);
  }
  log("start", { seed: SEED, minutes: MINUTES, serial: SERIAL });
  launch();
  await sleep(3_000);
  const next = rng(SEED);
  const deadline = startedAt + MINUTES * 60_000;
  let steps = 0;
  try {
    while (plan ? steps < plan.length : Date.now() < deadline) {
      const action = plan?.[steps] ?? pick(next);
      try {
        await act(action, next);
      } catch (error) {
        log("step failed", { action, error: String(error).slice(0, 200) });
      }
      steps++;
      if (!inFrontSafe()) {
        launch();
        await sleep(1_500);
      }
    }
  } finally {
    restore();
    writeFileSync(
      path.join(runDir, "writes.json"),
      JSON.stringify(writes, null, 2),
    );
    log("chaos done", {
      steps,
      writes: writes.length,
      saved: writes.filter((w) => w.seen === "saved").length,
    });
  }
}

function inFrontSafe(): boolean {
  try {
    return inFront();
  } catch {
    return false;
  }
}

/**
 * The app open, online, until its outbox is sent: Home's range line says
 * nothing waits, twice in a row (`outboxSettled`), pulled to refresh
 * between reads; at most three minutes. Whether it settled.
 */
async function settle(): Promise<boolean> {
  airplane(false);
  launch();
  log("settle: app open, online");
  const deadline = Date.now() + 180_000;
  let calm = 0;
  while (Date.now() < deadline) {
    await sleep(5_000);
    shell("input", "swipe", "540", "600", "540", "1600", "300");
    await sleep(3_000);
    calm = outboxSettled(screen()) ? calm + 1 : 0;
    if (calm >= 2) {
      log("settle: the outbox is sent");
      return true;
    }
  }
  log("settle: changes still wait after three minutes");
  return false;
}

// ---- the comparison ----

type Figures = import("./core.ts").Figures;

/**
 * The relay's records of the phone's Pocket, opened here with its 12 words;
 * null (and said) when the run wasn't given what that takes.
 */
async function openRelay() {
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: the operator's words, read by this script only
  const words = process.env.POCKET_STRESS_WORDS?.trim().split(/\s+/) ?? [];
  const url = process.env.DATABASE_URL;
  if (words.length !== 12 || !url || !opt.email) {
    log(
      "compare skipped: POCKET_STRESS_WORDS (12 words), DATABASE_URL and --email are needed",
    );
    return null;
  }
  const shared = await import("../../packages/shared/src/index.ts");
  const { createDb, schema, sql } = await import(
    "../../packages/db/src/index.ts"
  );
  const { stateFromRecords } = await import(
    "../../packages/shared/src/fixtures/state-from-world.ts"
  );
  const provider = shared.webCryptoProvider(globalThis.crypto);
  const db = createDb(url);
  try {
    const [who] = [
      ...(await db.execute<{ userId: string; pocketId: string }>(
        sql`select u.id as "userId", m.pocket_id as "pocketId"
              from users u join pocket_members m on m.user_id = u.id
             where u.email = ${opt.email}`,
      )),
    ];
    if (!who) throw new Error(`stress: no account ${opt.email}`);
    const userId = who.userId as Id;
    const pocketId = who.pocketId as Id;
    const [pocket] = await db
      .select({ epoch: schema.pockets.keyEpoch })
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${pocketId}`);
    const [envelope] = await db
      .select({
        blob: schema.keyEnvelopes.blob,
        epoch: schema.keyEnvelopes.epoch,
      })
      .from(schema.keyEnvelopes)
      .where(
        sql`${schema.keyEnvelopes.pocketId} = ${pocketId} and ${schema.keyEnvelopes.kind} = 'recovery' and ${schema.keyEnvelopes.epoch} = ${pocket?.epoch ?? 1}`,
      );
    if (!pocket || !envelope) throw new Error("stress: no recovery envelope");
    const dataKey = await shared.dataKeyFromWords(
      provider,
      words,
      new Uint8Array(envelope.blob),
      envelope.epoch,
    );
    const keys = await shared.deriveKeys(provider, dataKey, pocket.epoch);

    /** Every record the relay holds now, and the live transactions among them. */
    const read = async () => {
      const rows = await db
        .select({
          slot: schema.syncRecords.slot,
          epoch: schema.syncRecords.epoch,
          hlc: schema.syncRecords.hlc,
          blob: schema.syncRecords.blob,
        })
        .from(schema.syncRecords)
        .where(sql`${schema.syncRecords.pocketId} = ${pocketId}`);
      const records = [];
      let unreadable = 0;
      for (const row of rows) {
        if (row.epoch !== pocket.epoch) {
          unreadable++;
          continue;
        }
        const plain = await shared.openRecord(
          provider,
          keys,
          {
            pocketId,
            slot: new Uint8Array(row.slot),
            hlc: row.hlc as never,
          },
          new Uint8Array(row.blob),
        );
        const parsed = shared.parseRecord(plain);
        if (parsed.ok) records.push(parsed.record);
        else unreadable++;
      }
      const state = stateFromRecords(records);
      const live: LiveTx[] = state
        .all("transaction")
        .filter((t: { deletedAt: string | null }) => t.deletedAt === null)
        .map(({ id, amount, date, createdAt, source }: LiveTx) => ({
          id,
          amount,
          date,
          createdAt,
          source,
        }));
      return { state, live, unreadable };
    };
    return {
      ...{ shared, db, schema, sql, userId, pocketId, dataKey, read },
      epoch: pocket.epoch,
      close: async () => {
        dataKey.fill(0);
        await db.$client.end();
      },
    };
  } catch (error) {
    await db.$client.end();
    throw error;
  }
}
type Relay = NonNullable<Awaited<ReturnType<typeof openRelay>>>;

/** `before`: the transactions the Pocket held before the run. */
async function compare(
  relay: Relay,
  before: ReadonlySet<string>,
): Promise<boolean> {
  const { shared } = relay;
  const { state, live, unreadable } = await relay.read();
  const today = shared.todayIn(shared.POCKET_TIME_ZONE, new Date());
  const verdict = judge(writes, live, today, before);
  const { truth, months, rows } = truthOf(shared, state, today);
  const shown = await webAndPhoneShow(relay, truth, months, rows);
  const ok =
    verdict.ok &&
    unreadable === 0 &&
    addAttempts === writes.length &&
    writes.some((w) => w.seen === "saved") &&
    shown.every((s) => s.differences.length === 0);
  writeFileSync(
    path.join(runDir, "verdict.json"),
    JSON.stringify(
      { ok, verdict, addAttempts, unreadable, truth, shown },
      null,
      2,
    ),
  );
  log("verdict", {
    ...verdict,
    addAttempts,
    ok,
    unreadable,
    differences: shown.flatMap((s) =>
      s.differences.map((d) => ({ where: s.where, ...d })),
    ),
  });
  return ok;
}

/** The month capsule's back arrow (mobile `PLAN_COPY.previousMonth`). */
const PREVIOUS_MONTH = "Mois précédent";

/** A month to read on Home: its key, its name in the header (null: the current month). */
type MonthToRead = { month: string; key: string; name: string | null };

/**
 * What the relay's records say each app must show, to the cent: Home's
 * hero for every budget month from the first to the current one (a closed
 * month's leftover, a past open month's pool, _Reste à dépenser_ today),
 * and on Comptes every live account's balance, every live
 * loan's _reste à payer_ (unsigned, as shown) and every live pot's balance.
 */
function truthOf(
  // biome-ignore lint/suspicious/noExplicitAny: the shared package of the dynamic import
  shared: any,
  // biome-ignore lint/suspicious/noExplicitAny: the state of the dynamic import
  state: any,
  today: string,
): { truth: Figures; months: MonthToRead[]; rows: Row[] } {
  const truth: Figures = {};
  const months: MonthToRead[] = [];
  const listed = shared.listMonthsOf(state, today)?.months ?? [];
  const current = listed.find((x: { current: boolean }) => x.current)?.month;
  for (const m of listed) {
    // Coming months show _Marge prévue_, not a _Reste à dépenser_.
    if (current === undefined || m.month > current) continue;
    const s = shared.monthSummaryOf(state, m.month, today);
    if (!s) continue;
    const key = `month ${m.month}`;
    truth[key] =
      m.status === "closed" && s.close
        ? s.close.snapshot.leftover
        : m.current
          ? s.figures.forecast
          : s.figures.leftToSpend;
    months.push({
      month: m.month,
      key,
      name: m.current
        ? null
        : shared.monthName(Number(m.month.slice(5, 7)), "long"),
    });
  }
  const rows: Row[] = [];
  for (const a of shared.listAccountsOf(state)) {
    const kind = a.kind === "loan" ? "loan" : "account";
    const key = `${kind} ${a.name}`;
    truth[key] = kind === "loan" ? Math.abs(a.balance) : a.balance;
    rows.push({ key, kind, name: a.name });
  }
  for (const p of shared.listPotsOf(state)) {
    const key = `pot ${p.name}`;
    truth[key] = p.balance;
    rows.push({ key, kind: "pot", name: p.name });
  }
  return { truth, months, rows };
}

/** Every spoken label on the phone's screen, scrolled to the end (`steps` swipes). */
async function phoneLabels(steps: number): Promise<string[]> {
  const labels = new Set<string>();
  for (let i = 0; i <= steps; i++) {
    for (const n of screen()) {
      if (n.desc) labels.add(n.desc);
      if (n.text) labels.add(n.text);
    }
    if (i < steps) {
      shell("input", "swipe", "540", "1700", "540", "700", "400");
      await sleep(800);
    }
  }
  return [...labels];
}

/**
 * Home's hero for the month named, once the screen has it (a cold start, the
 * month's change) and its figure has settled: the same twice in a row. Null
 * after 15 s without.
 */
async function phoneHero(month: string | null): Promise<number | null> {
  const until = Date.now() + 15_000;
  let last: number | null = null;
  while (Date.now() < until) {
    await sleep(1_000);
    const cents = heroFigure(await phoneLabels(0), month);
    if (cents !== null && cents === last) return cents;
    last = cents;
  }
  return last;
}

/**
 * The phone and the web each read every figure of the truth from the
 * screens (`heroFigure` on Home month by month, `rowFigures` on Comptes),
 * then compared to the cent: a figure missing, misplaced or off by a cent
 * is a difference.
 */
async function webAndPhoneShow(
  { db, schema, sql, userId, pocketId, dataKey, epoch }: Relay,
  truth: Figures,
  months: readonly MonthToRead[],
  rows: readonly Row[],
): Promise<
  {
    where: "phone" | "web";
    seen: Figures;
    differences: ReturnType<typeof differences>;
  }[]
> {
  const out: {
    where: "phone" | "web";
    seen: Figures;
    differences: ReturnType<typeof differences>;
  }[] = [];
  const put = (seen: Figures, month: MonthToRead, cents: number | null) => {
    if (cents !== null) seen[month.key] = cents;
  };

  // The phone: Home's hero from the current month back to the first, then
  // Comptes. From a cold start: warm, Pocket comes back on the tab and the
  // month it was left on (July, after an earlier reading), and the current
  // month and those after it read empty (the gate's follow-up runs).
  const phone: Figures = {};
  shell("am", "force-stop", PKG);
  launch();
  for (const [i, m] of [...months].reverse().entries()) {
    if (i > 0) {
      const previous = findNode(screen(), PREVIOUS_MONTH);
      if (!previous) {
        log("phone: no Mois précédent", { month: m.month });
        break;
      }
      tap(previous);
    }
    const cents = await phoneHero(m.name);
    if (cents === null) log("phone: no hero", { month: m.month });
    put(phone, m, cents);
  }
  const tab = findTab(screen(), "Comptes");
  if (tab) {
    tap(tab);
    await sleep(2_000);
    Object.assign(phone, rowFigures(await phoneLabels(6), rows));
  } else log("phone: no Comptes tab");
  out.push({
    where: "phone",
    seen: phone,
    differences: differences(truth, phone),
  });

  // The web: a browser of the same person, registered as a device, the key
  // where pairing leaves it, then Home month by month and Comptes after its
  // first pull.
  const [device] = await db
    .insert(schema.devices)
    .values({
      pocketId,
      userId,
      platform: "web",
      label: "Stress",
      publicKey: randomBytes(32),
    })
    .returning({ id: schema.devices.id });
  if (!device) throw new Error("stress: no web device");
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  // Removed once the web is read (its session first, then the device: the
  // device's delete would cascade to it anyway), so the Pocket's Appareils
  // never lists a _Stress_ browser after a run.
  const removeWeb = async () => {
    try {
      await db
        .delete(schema.sessions)
        .where(sql`${schema.sessions.tokenHash} = ${tokenHash}`);
      await db
        .delete(schema.devices)
        .where(sql`${schema.devices.id} = ${device.id}`);
      log("web: the stress device and session removed");
    } catch (error) {
      log("web: removing the stress device failed", { error: String(error) });
    }
  };
  const web: Figures = {};
  try {
    await db.insert(schema.sessions).values({
      userId,
      tokenHash,
      client: "web",
      expiresAt: new Date(Date.now() + 86_400_000),
      lastSeenAt: new Date(),
      deviceId: device.id,
    });
    const require = createRequire(path.join(repo, "apps/web/package.json"));
    const { chromium } =
      require("@playwright/test") as typeof import("@playwright/test");
    const { rememberKeyIn } = await import("../../apps/web/src/local/key.ts");
    const browser = await chromium.launch();
    try {
      const base = opt.web as string;
      const context = await browser.newContext({ baseURL: base });
      await context.addCookies([
        {
          name: "pocket_session",
          value: token,
          domain: new URL(base).hostname,
          path: "/",
          httpOnly: true,
          secure: false,
          sameSite: "Lax",
        },
      ]);
      const page = await context.newPage();
      // The spoken labels: the screen reader's text of every figure (`.sr-only`, `aria-label`).
      const labels = () =>
        page.evaluate(() =>
          [...document.querySelectorAll(".sr-only, [aria-label]")].map(
            (e) => e.getAttribute("aria-label") ?? e.textContent ?? "",
          ),
        );
      await page.goto("/confidentialite");
      await page.evaluate(rememberKeyIn, {
        pocketId,
        epoch,
        dataKey: [...dataKey],
      });
      await page.goto("/");
      await page.waitForTimeout(15_000);
      await page.screenshot({ path: path.join(runDir, "web-home.png") });
      for (const m of months) {
        await page.goto(m.name === null ? "/" : `/?month=${m.month}`);
        await page.waitForTimeout(2_500);
        put(web, m, heroFigure(await labels(), m.name));
      }
      await page.goto("/accounts");
      await page.waitForTimeout(5_000);
      await page.screenshot({ path: path.join(runDir, "web-comptes.png") });
      Object.assign(web, rowFigures(await labels(), rows));
    } finally {
      await browser.close();
    }
  } finally {
    await removeWeb();
  }
  out.push({ where: "web", seen: web, differences: differences(truth, web) });
  return out;
}

let passed = false;
let relay: Relay | null = null;
try {
  // Opened before the run, so a wrong word or account stops it at once.
  if (!opt["no-compare"]) relay = await openRelay();
  const before = new Set((await relay?.read())?.live.map((t) => t.id));
  await run();
  const settled = await settle();
  if (opt["no-compare"]) passed = settled;
  else passed = relay !== null && (await compare(relay, before)) && settled;
} catch (error) {
  log("stress failed", { error: String(error) });
  restore();
} finally {
  await relay?.close();
}
log(
  passed
    ? opt["no-compare"]
      ? "PASS (the abuse ran; nothing compared: --no-compare)"
      : "PASS"
    : "FAIL",
  { dir: runDir },
);
process.exit(passed ? 0 : 1);
