// The finish round's Android capture (AUDIT/finish/matrix.md): walks every
// screen of the dev build on the emulator over adb and saves what a user
// sees, a long screen as several frames, scrolled until it stops moving.
//
//   node scripts/finish/android-shots.mjs [--set typical] [--tag before] [--only home,plan]
//
// Before it: the emulator lock (mkdir /private/tmp/pocket-emulator.lock), a
// dev build on Metro from this tree, its local store holding the example
// world (pocket://dev/seed-local), font scale 1.0, light theme. Shots go to
// /private/tmp/pocket-shots/finish-<tag>/android/<set>-<slug>-<n>.png.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { adbBytes, back, dump, sh, sleep, swipe, tap } from "./adb-ui.mjs";

const { values: opt } = parseArgs({
  options: {
    set: { type: "string", default: "typical" },
    tag: { type: "string", default: "before" },
    only: { type: "string" },
    dark: { type: "boolean", default: false },
  },
});
const DIR = path.join(
  "/private/tmp/pocket-shots",
  `finish-${opt.tag}`,
  "android",
);
mkdirSync(DIR, { recursive: true });
const ONLY = opt.only?.split(",") ?? null;
const scheme = opt.dark ? "dark" : "light";

/** One frame, or the whole screen as frames: scroll until nothing moves. */
async function shot(slug, { frames = 1 } = {}) {
  if (ONLY && !ONLY.includes(slug)) return;
  await sleep(700);
  // Metro's warning banner is not the app: close it.
  for (const n of dump()) {
    if (/Open debugger to view warnings/.test(n.text + n.desc)) {
      sh(`input tap ${n.bounds[2] - 45} ${(n.bounds[1] + n.bounds[3]) >> 1}`);
      await sleep(500);
      break;
    }
  }
  let last = "";
  for (let i = 1; i <= frames; i++) {
    const png = rawShot();
    const hash = createHash("md5").update(png).digest("hex");
    if (hash === last) break;
    last = hash;
    const file = path.join(DIR, `${opt.set}-${slug}-${scheme}-${i}.png`);
    writeFileSync(file, png);
    console.log(`  ${path.basename(file)}`);
    if (i < frames) await swipe(540, 1750, 540, 650, 500);
  }
}

function rawShot() {
  sh("screencap -p /sdcard/finish-shot.png");
  return adbBytes("exec-out", "cat", "/sdcard/finish-shot.png");
}

const top = async () => {
  for (let i = 0; i < 3; i++) await swipe(540, 700, 540, 1900, 250);
};
/** The app in front (a stray back leaves it). */
async function front() {
  const resumed = sh(
    "dumpsys activity activities | grep -m1 topResumedActivity",
  );
  if (!resumed.includes("fr.matthieumnz.pocket")) {
    sh("am start -n fr.matthieumnz.pocket/.MainActivity");
    await sleep(4000);
  }
}
const tab = async (name) => {
  await front();
  // The dock's tab: the lowest node of that name (never the pocket's dots).
  const label = new RegExp(`^${name}(,|$)`);
  const tabs = dump()
    .filter((n) => n.clickable && (label.test(n.desc) || label.test(n.text)))
    .sort((a, b) => b.bounds[1] - a.bounds[1]);
  if (tabs[0]) {
    sh(
      `input tap ${(tabs[0].bounds[0] + tabs[0].bounds[2]) >> 1} ${(tabs[0].bounds[1] + tabs[0].bounds[3]) >> 1}`,
    );
    await sleep(1200);
  } else console.log(`  ! no tab ${name}`);
  await top();
};

async function walk() {
  sh("cmd statusbar collapse");
  // Home
  await tab("Accueil");
  await shot("home", { frames: 4 });
  await top();
  await tap(/^Sorties, /, { clickable: true });
  await shot("home-line-open");
  await tap(/^Sorties, /, { clickable: true });
  // An opened line scrolls itself above the dock (D14.4): back to the pocket.
  await top();
  await tap(/^Comptes, page 2 sur 2$/, { clickable: true });
  await shot("home-pocket-accounts");
  await tap(/^Reste à dépenser, page 1 sur 2$/, { clickable: true });
  await tap("Réglages", { clickable: true });
  await shot("settings", { frames: 4 });
  await back();
  await tap("Ajouter une dépense", { clickable: true, after: 3000 });
  await shot("add");
  await back();

  // Activité
  await tab("Activité");
  await shot("activity", { frames: 3 });
  await top();
  await tap(/^Sorties, /, { clickable: true });
  await shot("activity-line");
  await tap(/^Sorties, /, { clickable: true });
  await swipe(900, 700, 200, 700, 300);
  await shot("activity-in-out");
  await swipe(200, 700, 900, 700, 300);
  {
    // An expense's page: a row that names a line.
    await swipe(540, 1750, 540, 900, 500);
    const nodes = dump();
    const row = nodes.find(
      (n) => n.clickable && /^Ciné avec Léa,/.test(n.desc),
    );
    if (row) {
      sh(
        `input tap ${(row.bounds[0] + row.bounds[2]) >> 1} ${(row.bounds[1] + row.bounds[3]) >> 1}`,
      );
      await sleep(1500);
      await shot("activity-expense", { frames: 2 });
      await back();
    } else console.log("  ! no expense row");
  }

  // Plan
  await tab("Plan");
  await shot("plan", { frames: 6 });
  await top();
  await tap("Ajouter une ligne au plan", { clickable: true });
  await shot("plan-menu");
  await back();
  await swipe(540, 1750, 540, 650, 500);
  await tap(/^Courses, \d/, { clickable: true, after: 1800 });
  await shot("plan-line", { frames: 3 });
  await back();
  await top();
  await tap(/^Mois après mois\. Ouvrir À venir$/, {
    clickable: true,
    wait: 1,
  }).then(async (ok) => {
    if (!ok) {
      for (let i = 0; i < 2; i++) await swipe(540, 1750, 540, 650, 500);
      await tap(/^Mois après mois\. Ouvrir À venir$/, { clickable: true });
    }
  });
  await sleep(800);
  await shot("ahead", { frames: 5 });
  await back();
  for (let i = 0; i < 5; i++) await swipe(540, 1750, 540, 650, 300);
  await tap("Abonnements", { clickable: true, after: 1800 });
  await shot("subscriptions", { frames: 3 });
  await back();
  for (let i = 0; i < 5; i++) await swipe(540, 1750, 540, 650, 300);
  await tap("Rapports", { clickable: true, after: 1800 });
  await shot("reports", { frames: 4 });
  await back();

  // Comptes
  await tab("Comptes");
  await shot("accounts", { frames: 4 });
  await top();
  await tap(/^Compte courant/, { clickable: true, after: 1800 });
  await shot("account", { frames: 3 });
  await back();
  await top();
  await swipe(540, 1750, 540, 900, 400);
  await tap(/^Voyage/, { after: 1800 });
  await shot("pot", { frames: 2 });
  await back();
  await swipe(540, 1750, 540, 900, 400);
  await swipe(540, 1750, 540, 900, 400);
  await tap(/^Prêt auto/, { after: 1500 });
  await shot("loan", { frames: 2 });
  await back();
  // The reminders' links: Point de la semaine and Clôture.
  for (const [slug, link] of [
    ["check-in", "pocket://point"],
    ["close", "pocket://cloture"],
  ]) {
    if (ONLY && !ONLY.includes(slug)) continue;
    sh(`am start -W -a android.intent.action.VIEW -d '${link}'`);
    await sleep(3500);
    await shot(slug, { frames: 3 });
    await back();
  }
  await tab("Accueil");
}

console.log(`android shots → ${DIR} (${opt.set}, ${scheme})`);
// The app follows the system theme: switch the emulator, and back after.
sh(`cmd uimode night ${opt.dark ? "yes" : "no"}`);
await sleep(2500);
try {
  await walk();
} finally {
  if (opt.dark) sh("cmd uimode night no");
}
console.log("done");
