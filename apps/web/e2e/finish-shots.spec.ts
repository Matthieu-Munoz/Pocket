// The finish round's capture (AUDIT/finish/matrix.md): every web screen as
// a normal user sees it, plus a DOM probe that prints, as text, what a look
// at the shots should check first (square surfaces, content on an edge,
// icons off their text, bars whose fill and track disagree, typography).
// Runs only with E2E_SHOTS (shots and probe into
// shotsDir(`finish-${FINISH_TAG ?? "before"}`)); otherwise it skips, so the
// suite pays nothing for it.
//
//   E2E_SHOTS=1 FINISH_TAG=before pnpm --filter @pocket/web e2e finish-shots.spec.ts
//   FINISH_ONLY=home,plan …   only those slugs (a reshoot after a fix)
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import {
  exampleNovembreTransactions,
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stressWorld } from "@pocket/shared/fixtures/stress-world";
import { expect, shotsDir, test } from "./fixtures";

const DIR = shotsDir(`finish-${process.env.FINISH_TAG ?? "before"}`);
const ONLY = process.env.FINISH_ONLY?.split(",").filter(Boolean) ?? null;

type Shot = {
  slug: string;
  url: string;
  /** Brings the page to the state to shoot, after it settles. */
  act?: (page: Page) => Promise<void>;
  /** Also at 390 px in dark. */
  dark?: boolean;
  /** Not at 1440 px. */
  phoneOnly?: boolean;
};

const LINES = "Dépenses au fil du mois";

/** Signed in, a world in the browser's store. */
const APP: Shot[] = [
  { slug: "home", url: "/", dark: true },
  {
    slug: "home-line-open",
    url: "/",
    phoneOnly: true,
    act: async (page) => {
      await page
        .getByRole("region", { name: LINES })
        .getByRole("button", { name: /^Sorties, / })
        .click();
    },
  },
  {
    slug: "home-pocket-accounts",
    url: "/",
    phoneOnly: true,
    act: async (page) => {
      await page
        .locator("main")
        .getByRole("button", { name: /, page 2 sur 2$/ })
        .first()
        .click();
    },
  },
  { slug: "add", url: "/add" },
  { slug: "activity", url: "/activity", dark: true },
  {
    slug: "activity-line",
    url: "/activity",
    phoneOnly: true,
    act: async (page) => {
      await page
        .getByRole("group", { name: "Par ligne" })
        .getByRole("button", { name: /^Sorties, / })
        .click();
    },
  },
  {
    slug: "activity-in-out",
    url: "/activity",
    phoneOnly: true,
    act: async (page) => {
      await page
        .getByRole("button", { name: /Dépensé au fil du mois.*1/ })
        .focus();
      await page.keyboard.press("ArrowRight");
    },
  },
  {
    slug: "activity-expense",
    url: "/activity#tx=01939a00-0000-7000-8000-00000000060d",
  },
  {
    slug: "activity-empty-month",
    url: "/activity?month=2027-03",
    phoneOnly: true,
  },
  { slug: "plan", url: "/plan", dark: true },
  { slug: "plan-line", url: `/plan#line=${X.lines.courses}` },
  {
    slug: "plan-menu",
    url: "/plan",
    phoneOnly: true,
    act: async (page) => {
      await page
        .getByRole("button", {
          name: /^(Ajouter une ligne au plan|(add )?Ligne)$/,
        })
        .first()
        .click();
    },
  },
  { slug: "subscriptions", url: "/subscriptions" },
  { slug: "accounts", url: "/accounts", dark: true },
  { slug: "account", url: `/accounts#account=${X.accounts.compteCourant}` },
  { slug: "pot", url: `/accounts#pot=${X.pots.voyage}` },
  { slug: "loan", url: `/accounts#loan=${X.accounts.pretAuto}` },
  { slug: "ahead", url: "/ahead" },
  { slug: "ahead-lines", url: "/ahead#lines", phoneOnly: true },
  { slug: "reports", url: "/reports" },
  { slug: "close", url: "/close/2026-11" },
  { slug: "check-in", url: "/check-in" },
  { slug: "settings", url: "/settings" },
];

/** Signed in, an empty Pocket (Premiers pas). */
const EMPTY: Shot[] = [
  { slug: "setup-start-day", url: "/setup/start-day" },
  { slug: "setup-accounts", url: "/setup/accounts" },
  { slug: "setup-pots", url: "/setup/pots" },
  { slug: "setup-groups", url: "/setup/groups" },
  { slug: "setup-lines", url: "/setup/lines" },
  { slug: "unlock", url: "/unlock" },
];

/** Signed out. */
const PUBLIC: Shot[] = [
  { slug: "connexion", url: "/connexion" },
  { slug: "confidentialite", url: "/confidentialite", phoneOnly: true },
];

const GSI_STUB = `
window.google = { accounts: { id: {
  initialize(config) { window.__gsi = config; },
  renderButton(parent) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "Continuer avec Google";
    b.style.cssText = "height:40px;width:100%;border-radius:20px;border:1px solid #747775;background:#fff;color:#1f1f1f;font:500 14px sans-serif";
    parent.append(b);
  },
} } };`;

async function settle(page: Page) {
  await page.mouse.move(0, 0);
  await expect(page.getByText("Chargement…"))
    .toHaveCount(0, { timeout: 15_000 })
    .catch(() => {});
  await page
    .waitForFunction(
      () => {
        const el = document.querySelector("[data-local-store]");
        return (
          !el ||
          (el.getAttribute("data-local-store") !== "opening" &&
            el.getAttribute("data-local-sync") !== "syncing")
        );
      },
      null,
      { timeout: 5_000 },
    )
    .catch(() => {});
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const frame = () =>
      new Promise((r) => requestAnimationFrame(() => r(null)));
    for (let quiet = 0, n = 0; quiet < 2 && n < 40; n++) {
      await frame();
      await frame();
      const running = document
        .getAnimations()
        .filter(
          (a) =>
            a.effect?.getTiming().iterations !== Infinity &&
            a.playState !== "finished",
        );
      if (running.length === 0) quiet++;
      else {
        quiet = 0;
        await Promise.race([
          Promise.all(running.map((a) => a.finished.catch(() => null))),
          new Promise((r) => setTimeout(r, 1_500)),
        ]);
      }
    }
  });
  await page.waitForTimeout(150);
}

/**
 * The probe: runs in the page, returns text lines. Each check is a cheap
 * heuristic that points a look at a crop; none is a verdict.
 */
function probe(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    const visible = (el: Element) =>
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      !el.closest(".sr-only, [aria-hidden='true'] .sr-only, nextjs-portal");
    const name = (el: Element) => {
      const cls = (el.getAttribute("class") ?? "")
        .trim()
        .split(/\s+/)
        .slice(0, 3)
        .join(".");
      const text = (el.textContent ?? "").trim().replace(/\s+/g, " ");
      const box = el.getBoundingClientRect();
      return `<${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}> ${Math.round(box.width)}×${Math.round(box.height)} @${Math.round(box.x)},${Math.round(box.y + window.scrollY)}${text ? ` "${text.slice(0, 32)}"` : ""}`;
    };
    const transparent = (c: string) =>
      c === "transparent" || /rgba\(.*,\s*0\)$/.test(c);
    const surface = (s: CSSStyleDeclaration) => {
      const fill =
        !transparent(s.backgroundColor) || s.backgroundImage !== "none";
      const border = ["Top", "Right", "Bottom", "Left"].some(
        (side) =>
          Number.parseFloat(
            s[`border${side}Width` as "borderTopWidth"] as string,
          ) > 0 &&
          !transparent(s[`border${side}Color` as "borderTopColor"] as string) &&
          s[`border${side}Style` as "borderTopStyle"] !== "none",
      );
      const shadow = s.boxShadow !== "none";
      return { fill, border, shadow, any: fill || border || shadow };
    };
    const radii = (s: CSSStyleDeclaration) =>
      [
        s.borderTopLeftRadius,
        s.borderTopRightRadius,
        s.borderBottomRightRadius,
        s.borderBottomLeftRadius,
      ].map((r) => Number.parseFloat(r) || 0);
    const all = [...document.body.querySelectorAll("*")].filter(
      (el) => !(el instanceof SVGElement) || el.tagName === "svg",
    );

    // 1. Square surfaces.
    const square: string[] = [];
    for (const el of all) {
      if (!visible(el)) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 6 || box.height < 6) continue; // hairlines, dots
      if (box.width >= vw - 1) continue; // page-wide bands
      const s = getComputedStyle(el);
      const kind = surface(s);
      if (!kind.any) continue;
      // A border on one side only is a divider, not a surface.
      const sides = ["Top", "Right", "Bottom", "Left"].filter(
        (side) =>
          Number.parseFloat(
            s[`border${side}Width` as "borderTopWidth"] as string,
          ) > 0,
      ).length;
      if (!kind.fill && !kind.shadow && sides < 3) continue;
      const r = radii(s);
      if (box.right <= 0 || box.left >= vw) continue; // an off-screen page
      // A square corner a rounded, clipping ancestor rounds is fine.
      const corners: [number, number][] = [
        [box.left, box.top],
        [box.right, box.top],
        [box.right, box.bottom],
        [box.left, box.bottom],
      ];
      const roundedByAncestor = (i: number) => {
        const [x, y] = corners[i];
        for (let a = el.parentElement; a; a = a.parentElement) {
          const as = getComputedStyle(a);
          if (as.overflow === "visible" && as.clipPath === "none") continue;
          const ab = a.getBoundingClientRect();
          const ac: [number, number][] = [
            [ab.left, ab.top],
            [ab.right, ab.top],
            [ab.right, ab.bottom],
            [ab.left, ab.bottom],
          ];
          if (
            Math.abs(ac[i][0] - x) < 1.5 &&
            Math.abs(ac[i][1] - y) < 1.5 &&
            (radii(as)[i] > 0 || as.clipPath !== "none")
          )
            return true;
        }
        return false;
      };
      if (r.some((v, i) => v === 0 && !roundedByAncestor(i))) {
        const zero = r
          .map((v, i) =>
            v === 0 && !roundedByAncestor(i)
              ? ["tl", "tr", "br", "bl"][i]
              : null,
          )
          .filter(Boolean)
          .join(",");
        square.push(
          `${name(el)} [${kind.fill ? "fill " : ""}${kind.border ? "border " : ""}${kind.shadow ? "shadow" : ""}] square at ${zero}`,
        );
      }
    }
    out.push(`## Square surfaces (${square.length})`, ...square.slice(0, 60));

    // 2. Content on its container's edge: leaves inside rounded surfaces.
    const edge: string[] = [];
    for (const el of all) {
      if (!visible(el)) continue;
      const s = getComputedStyle(el);
      if (!surface(s).any) continue;
      const r = radii(s);
      if (Math.max(...r) < 4) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 40 || box.height < 24) continue;
      for (const leaf of el.querySelectorAll("*")) {
        if (!visible(leaf)) continue;
        const isLeaf =
          leaf.tagName === "svg" ||
          leaf.tagName === "IMG" ||
          ([...leaf.childNodes].some(
            (n) => n.nodeType === 3 && n.textContent?.trim(),
          ) &&
            leaf.children.length === 0);
        if (!isLeaf) continue;
        if (leaf.closest("svg") && leaf.tagName !== "svg") continue;
        let b = leaf.getBoundingClientRect();
        if (leaf.tagName !== "svg" && leaf.tagName !== "IMG") {
          // The text itself, not its box (a padded heading is not on the edge).
          const range = document.createRange();
          range.selectNodeContents(leaf);
          b = range.getBoundingClientRect();
        }
        if (b.width === 0 || b.height === 0) continue;
        if (b.right <= 0 || b.left >= vw) continue; // an off-screen page
        // Outside its container: another page of a pager, or clipped on purpose.
        if (
          b.top < box.top - 1 ||
          b.bottom > box.bottom + 1 ||
          b.left < box.left - 1 ||
          b.right > box.right + 1
        )
          continue;
        // A leaf that is itself a surface spanning the container (a bar) is not content.
        const sides: string[] = [];
        if (b.top - box.top < 2)
          sides.push(`top ${(b.top - box.top).toFixed(1)}`);
        if (box.bottom - b.bottom < 2)
          sides.push(`bottom ${(box.bottom - b.bottom).toFixed(1)}`);
        if (b.left - box.left < 2)
          sides.push(`left ${(b.left - box.left).toFixed(1)}`);
        if (box.right - b.right < 2)
          sides.push(`right ${(box.right - b.right).toFixed(1)}`);
        if (sides.length)
          edge.push(`${name(leaf)} in ${name(el)}: ${sides.join(", ")}`);
      }
    }
    out.push(`## Content on an edge (${edge.length})`, ...edge.slice(0, 40));

    // 3. Icons off their row's text centre.
    const icons: string[] = [];
    const iconEls = all.filter(
      (el) =>
        visible(el) &&
        (el.tagName === "svg" ||
          /(^|\s)(icon|material-symbols\S*)(\s|$)/.test(
            el.getAttribute("class") ?? "",
          )),
    );
    for (const icon of iconEls) {
      const parent = icon.parentElement;
      if (!parent) continue;
      const ps = getComputedStyle(parent);
      if (!ps.display.includes("flex") || ps.flexDirection.startsWith("column"))
        continue;
      const sibling = [...parent.children].find(
        (c) =>
          c !== icon &&
          visible(c) &&
          (c.textContent ?? "").trim() &&
          !c.querySelector("svg"),
      );
      if (!sibling) continue;
      const a = icon.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(sibling);
      const rects = [...range.getClientRects()];
      if (!rects.length) continue;
      const first = rects[0];
      const textMid = first.top + first.height / 2;
      const iconMid = a.top + a.height / 2;
      if (Math.abs(textMid - iconMid) > 1.5)
        icons.push(
          `${name(icon)} vs ${name(sibling)}: ${(iconMid - textMid).toFixed(1)} px`,
        );
    }
    out.push(
      `## Icons off their text (${icons.length})`,
      ...icons.slice(0, 30),
    );

    // 4. Bars: a fill whose corners differ from its track's.
    const bars: string[] = [];
    for (const el of all) {
      if (!visible(el)) continue;
      const box = el.getBoundingClientRect();
      if (box.height > 48 || box.width < 24 || box.height < 3) continue;
      const s = getComputedStyle(el);
      if (!surface(s).fill) continue;
      const tr = radii(s);
      for (const child of el.children) {
        if (!visible(child)) continue;
        const cb = child.getBoundingClientRect();
        if (cb.height < box.height - 2 || cb.width < 1) continue;
        const cs = getComputedStyle(child);
        if (!surface(cs).fill) continue;
        const cr = radii(cs);
        const clips = s.overflow !== "visible";
        const leftFlush = Math.abs(cb.left - box.left) < 1;
        const rightFlush = Math.abs(cb.right - box.right) < 1;
        const issues: string[] = [];
        if (!clips && leftFlush && cr[0] < tr[0] - 0.5)
          issues.push("left end squarer than the track");
        if (!leftFlush && cr[0] < Math.min(cb.height, cb.width) / 2 - 0.5)
          issues.push(`left end square inside the track (${cr[0]}px)`);
        if (!rightFlush && cr[1] < Math.min(cb.height, cb.width) / 2 - 0.5)
          issues.push(`right end square (${cr[1]}px, track ${tr[1]}px)`);
        if (issues.length)
          bars.push(`${name(child)} in ${name(el)}: ${issues.join("; ")}`);
      }
    }
    out.push(`## Bar ends (${bars.length})`, ...bars.slice(0, 30));

    // 5. Strings.
    const strings: string[] = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const seen = new Set<string>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent ?? "";
      if (!t.trim()) continue;
      const host = n.parentElement;
      if (!host || host.closest("script, style, nextjs-portal")) continue;
      const bad: string[] = [];
      if (t.includes("...")) bad.push("'...'");
      if (/[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/.test(t)) bad.push("straight apostrophe");
      if (/\d €|\d€/.test(t)) bad.push("€ without a non-breaking space");
      if (/ [:;!?](\s|$)/.test(t)) bad.push("plain space before : ; ! ?");
      if (/\bundefined\b|\bNaN\b|\bnull\b/.test(t))
        bad.push("undefined/NaN/null");
      if (/\b\d{4}-\d{2}-\d{2}\b/.test(t)) bad.push("ISO date");
      if (
        /\b(Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre)\b/.test(
          t,
        ) &&
        !/^\s*(Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre)/.test(
          t,
        )
      )
        bad.push("capitalised month mid-sentence");
      if (/[0-9a-f]{8}-[0-9a-f]{4}-/.test(t)) bad.push("raw id");
      if (!bad.length) continue;
      const line = `"${t.trim().slice(0, 60)}" (${bad.join(", ")})`;
      if (seen.has(line)) continue;
      seen.add(line);
      strings.push(line);
    }
    out.push(`## Strings (${strings.length})`, ...strings.slice(0, 40));
    return out;
  });
}

async function capture(page: Page, shot: Shot, set: string) {
  if (!DIR) return;
  if (ONLY && !ONLY.includes(shot.slug)) return;
  test.setTimeout(180_000);
  const widths: [number, number][] =
    set === "typical" && !shot.phoneOnly
      ? [
          [390, 844],
          [1440, 900],
        ]
      : [[390, 844]];
  const report: string[] = [];
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
    await page.goto(shot.url);
    await settle(page);
    if (shot.act) {
      await shot.act(page).catch((e) => report.push(`ACT FAILED: ${e}`));
      await settle(page);
    }
    const schemes =
      width === 390 && shot.dark && set === "typical"
        ? (["light", "dark"] as const)
        : (["light"] as const);
    for (const scheme of schemes) {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme: scheme });
      await settle(page);
      const file = `${set}-${shot.slug}-${width}-${scheme}.png`;
      await page.screenshot({
        path: path.join(DIR, file),
        fullPage: (await page.locator("dialog[open]").count()) === 0,
      });
      if (scheme === "light")
        report.push(
          `# ${file} (${new URL(page.url()).pathname}${new URL(page.url()).search})`,
          ...(await probe(page)),
          "",
        );
    }
  }
  const probeDir = path.join(DIR, "probe");
  mkdirSync(probeDir, { recursive: true });
  writeFileSync(
    path.join(probeDir, `${set}-${shot.slug}.txt`),
    report.join("\n"),
  );
}

test.skip(!DIR, "shots only: E2E_SHOTS");
// Crisp 2× crops.
test.use({ deviceScaleFactor: 2 });

test.beforeEach(async ({ page }) => {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({ contentType: "text/javascript", body: GSI_STUB }),
  );
});

test.describe("typical month", () => {
  // As the Android dev seed: novembre's rows too, so Clôture and Rapports
  // show a real past month (FINISH_NOVEMBRE=0 for the before set's world).
  if (process.env.FINISH_NOVEMBRE !== "0")
    test.use({
      seed: {
        ...exampleWorld,
        transactions: [
          ...exampleWorld.transactions,
          ...exampleNovembreTransactions,
        ],
      },
    });
  for (const shot of APP)
    test(`typical ${shot.slug}`, async ({ page }) => {
      await capture(page, shot, "typical");
    });
});

test.describe("stress month", () => {
  test.use({ seed: stressWorld() });
  for (const shot of APP.filter((s) => !s.slug.startsWith("activity-empty")))
    test(`stress ${shot.slug}`, async ({ page }) => {
      await capture(page, shot, "stress");
    });
});

test.describe("empty Pocket", () => {
  test.use({ seed: null });
  for (const shot of [...EMPTY, { slug: "ahead-no-plan", url: "/ahead" }])
    test(`empty ${shot.slug}`, async ({ page }) => {
      await capture(
        page,
        { ...shot, phoneOnly: shot.slug === "ahead-no-plan" },
        "empty",
      );
    });
});

test.describe("signed out", () => {
  test.use({ seed: null, storageState: { cookies: [], origins: [] } });
  for (const shot of PUBLIC)
    test(`public ${shot.slug}`, async ({ page }) => {
      await capture(page, shot, "typical");
    });
});
