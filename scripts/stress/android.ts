// The stress run (Phase 7, Task R3; Review Focus 1: never lose or duplicate
// a write under abuse). Over `adb`, against the phone's own store, a seeded
// random run: Add's writes (some tapped twice), taps around the app,
// airplane mode on and off, `am force-stop` between steps, the clock jumped
// ahead and set back. Then the network back and the app opened until it has
// sent everything, the relay read in Node with the Pocket's key, and a
// browser of the same Pocket (Playwright) pulling it: every write the run
// saw saved is there exactly once, an unknown one (killed or offline before
// the run could tell) at most once, none twice; and each figure the relay's
// records give (every month's _Reste à dépenser_, every balance) is the one
// the web and the phone show.
//
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file-if-exists=.env \
//     scripts/stress/android.ts [--minutes 5] [--seed 1] [--serial emulator-5554] \
//       [--package fr.matthieumnz.pocket] [--out /private/tmp/pocket-stress] \
//       [--web http://localhost:3041] [--email <the phone's account>] \
//       [--no-compare] [--no-clock]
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
  findNode,
  judge,
  parseUi,
  pick,
  rng,
  stressCents,
  typedAmount,
} = core;
type UiNode = import("./core.ts").UiNode;
type WriteLog = import("./core.ts").WriteLog;
type Action = import("./core.ts").Action;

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
  },
});

const PKG = opt.package as string;
const SERIAL = opt.serial as string;
const MINUTES = Number(opt.minutes);
const SEED = Number(opt.seed);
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
      return parseUi(adb("exec-out", "cat", "/sdcard/pocket-stress.xml"));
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
let clockAhead = false;
let clockWorks = !opt["no-clock"];

/** The keypad's key for a character of `4321,07`. */
const KEY: Record<string, string> = { ",": "Virgule" };

/**
 * Add (add.md): `pocket://ajouter`, the amount on Pocket's keypad, _Suivant_,
 * then the first row that saves (_Sans nom, hors plan, enregistrer_), tapped
 * twice when `double`. Saved when Add closes; refused when it stays open
 * with an error; unknown otherwise.
 */
async function addOnce(double: boolean): Promise<void> {
  const n = writes.length;
  const cents = stressCents(n);
  if (findNode(screen(), /^Nouvelle dépense$/)) await leaveAdd();
  link("pocket://ajouter");
  if (!(await waitFor("Suivant", 6_000))) {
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
  const next = findNode(nodes, "Suivant");
  if (next) tap(next);
  const row = await waitFor(/, enregistrer$/, 4_000);
  if (!row) {
    log("add: no row that saves", { n });
    return;
  }
  // From here the write may land: logged before the tap.
  const entry: WriteLog = { n, cents, seen: "unknown" };
  writes.push(entry);
  tap(row, double ? 2 : 1);
  await sleep(1_500);
  nodes = screen();
  if (!findNode(nodes, /^Nouvelle dépense$/)) entry.seen = "saved";
  else if (findNode(nodes, /invalide|impossible|erreur/i)) {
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
      const nodes = screen().filter(
        (x) =>
          x.clickable &&
          // Never a destructive or leaving control.
          !/Supprimer|Déconnecter|Se déconnecter|Effacer|Désactiver|Réinitialiser|SUPPRIMER|Révoquer|Retirer|Clôturer|Rouvrir/.test(
            `${x.text} ${x.desc}`,
          ),
      );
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
      if (!clockWorks || clockAhead) return;
      // 2030, as Review Focus 1 has it.
      if (setClock(Date.parse("2030-06-15T10:00:00Z"))) {
        clockAhead = true;
        log("clock → 2030-06-15");
      } else {
        clockWorks = false;
        log("clock: the build refuses set-time, jumps skipped");
      }
      return;
    case "clockBack":
      if (!clockAhead) return;
      setClock(Date.now());
      clockAhead = false;
      log("clock → now");
      return;
    case "pullToRefresh": {
      shell("input", "swipe", "540", "600", "540", "1600", "300");
      log("pull to refresh");
      return;
    }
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
    while (Date.now() < deadline) {
      const action = pick(next);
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

/** The app open, online, until its outbox is sent (the relay's last write settles). */
async function settle(): Promise<void> {
  airplane(false);
  launch();
  log("settle: app open, online");
  await sleep(20_000);
  shell("input", "swipe", "540", "600", "540", "1600", "300");
  await sleep(10_000);
}

// ---- the comparison ----

type Figures = import("./core.ts").Figures;

async function compare(): Promise<boolean> {
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: the operator's words, read by this script only
  const words = process.env.POCKET_STRESS_WORDS?.trim().split(/\s+/) ?? [];
  const url = process.env.DATABASE_URL;
  if (words.length !== 12 || !url || !opt.email) {
    log(
      "compare skipped: POCKET_STRESS_WORDS (12 words), DATABASE_URL and --email are needed",
    );
    return false;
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
    const [pocket] = await db
      .select({ epoch: schema.pockets.keyEpoch })
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${who.pocketId}`);
    const [envelope] = await db
      .select({
        blob: schema.keyEnvelopes.blob,
        epoch: schema.keyEnvelopes.epoch,
      })
      .from(schema.keyEnvelopes)
      .where(
        sql`${schema.keyEnvelopes.pocketId} = ${who.pocketId} and ${schema.keyEnvelopes.kind} = 'recovery' and ${schema.keyEnvelopes.epoch} = ${pocket?.epoch ?? 1}`,
      );
    if (!pocket || !envelope) throw new Error("stress: no recovery envelope");
    const dataKey = await shared.dataKeyFromWords(
      provider,
      words,
      new Uint8Array(envelope.blob),
      envelope.epoch,
    );
    const keys = await shared.deriveKeys(provider, dataKey, pocket.epoch);
    const rows = await db
      .select({
        slot: schema.syncRecords.slot,
        epoch: schema.syncRecords.epoch,
        hlc: schema.syncRecords.hlc,
        blob: schema.syncRecords.blob,
      })
      .from(schema.syncRecords)
      .where(sql`${schema.syncRecords.pocketId} = ${who.pocketId}`);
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
          pocketId: who.pocketId as never,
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
    const live = state
      .all("transaction")
      .filter((t: { deletedAt: string | null }) => t.deletedAt === null)
      .map((t: { amount: number }) => t.amount);
    const verdict = judge(writes, live);
    const today = shared.todayIn(shared.POCKET_TIME_ZONE, new Date());
    const truth: Figures = {};
    const months = shared.listMonthsOf(state, today)?.months ?? [];
    for (const m of months) {
      const s = shared.monthSummaryOf(state, m.month, today);
      if (s) truth[`leftToSpend ${m.month}`] = s.figures.leftToSpend;
    }
    for (const a of shared.listAccountsOf(state, { archived: true }))
      truth[`account ${a.name}`] = a.balance;
    for (const p of shared.listPotsOf(state, { archived: true }))
      truth[`pot ${p.name}`] = p.balance;
    const rules = state
      .all("monthStartRule")
      .map((r: { fromMonth: string; startDay: number }) => ({
        fromMonth: r.fromMonth,
        startDay: r.startDay,
      }))
      .sort((a: { fromMonth: string }, b: { fromMonth: string }) =>
        a.fromMonth < b.fromMonth ? -1 : 1,
      );
    const current =
      rules.length > 0 ? shared.budgetMonthOf(today, rules as never) : "";
    const shown = await webAndPhoneShow(
      who,
      dataKey,
      pocket.epoch,
      truth,
      `leftToSpend ${current}`,
      db,
      schema,
    );
    const result = { verdict, unreadable, truth, shown };
    writeFileSync(
      path.join(runDir, "verdict.json"),
      JSON.stringify(result, null, 2),
    );
    log("verdict", {
      ok: verdict.ok && shown.every((s) => s.ok),
      lost: verdict.lost,
      doubled: verdict.doubled,
      strangers: verdict.strangers,
      landed: verdict.landed,
      unknownLanded: verdict.unknownLanded,
      unknownMissing: verdict.unknownMissing,
      unreadable,
      shown: shown.filter((s) => !s.ok).map((s) => s.name),
    });
    dataKey.fill(0);
    return verdict.ok && shown.every((s) => s.ok);
  } finally {
    await db.$client.end();
  }
}

/** The figures in a text as the apps print them (cents shown or not, any space). */
function shows(
  text: string,
  cents: number,
  format: (c: number, o?: object) => string,
): boolean {
  const flat = (s: string) => s.replace(/[\s  ]+/g, " ");
  const page = flat(text);
  return (
    page.includes(flat(format(cents))) ||
    page.includes(flat(format(cents, { centsMode: "euro" })))
  );
}

async function webAndPhoneShow(
  who: { userId: string; pocketId: string },
  dataKey: Uint8Array,
  epoch: number,
  truth: Figures,
  heroName: string,
  // biome-ignore lint/suspicious/noExplicitAny: the db and schema of the dynamic import
  db: any,
  // biome-ignore lint/suspicious/noExplicitAny: the db and schema of the dynamic import
  schema: any,
): Promise<{ name: string; where: string; ok: boolean }[]> {
  const { formatMoney } = await import("../../packages/shared/src/index.ts");
  const out: { name: string; where: string; ok: boolean }[] = [];
  const hero = truth[heroName];

  // The phone: Home's hero, once it has pulled.
  launch();
  await sleep(4_000);
  const phoneText = screen()
    .map((n) => `${n.text} ${n.desc}`)
    .join(" ");
  if (hero !== undefined)
    out.push({
      name: heroName,
      where: "phone",
      ok: shows(phoneText, hero, formatMoney),
    });

  // The web: a browser of the same person, registered as a device, the key
  // where pairing leaves it, then Home and Comptes after its first pull.
  const [device] = await db
    .insert(schema.devices)
    .values({
      pocketId: who.pocketId,
      userId: who.userId,
      platform: "web",
      label: "Stress",
      publicKey: randomBytes(32),
    })
    .returning({ id: schema.devices.id });
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.sessions).values({
    userId: who.userId,
    tokenHash: createHash("sha256").update(token).digest("hex"),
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
    await page.goto("/confidentialite");
    await page.evaluate(rememberKeyIn, {
      pocketId: who.pocketId,
      epoch,
      dataKey: [...dataKey],
    });
    await page.goto("/");
    await page.waitForTimeout(15_000);
    await page.screenshot({ path: path.join(runDir, "web-home.png") });
    // biome-ignore lint/performance/useDomNodeTextContent: the text as shown, not hidden nodes
    const home = await page.innerText("body");
    if (hero !== undefined)
      out.push({
        name: heroName,
        where: "web",
        ok: shows(home, hero, formatMoney),
      });
    await page.goto("/comptes");
    await page.waitForTimeout(5_000);
    await page.screenshot({ path: path.join(runDir, "web-comptes.png") });
    // biome-ignore lint/performance/useDomNodeTextContent: the text as shown, not hidden nodes
    const comptes = await page.innerText("body");
    for (const [name, cents] of Object.entries(truth)) {
      if (!name.startsWith("account ") && !name.startsWith("pot ")) continue;
      out.push({ name, where: "web", ok: shows(comptes, cents, formatMoney) });
    }
  } finally {
    await browser.close();
  }
  return out;
}

let passed = false;
try {
  await run();
  await settle();
  passed = opt["no-compare"] ? true : await compare();
} catch (error) {
  log("stress failed", { error: String(error) });
  restore();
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
