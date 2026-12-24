// Audit tour: every web screen on the example world (the clock pinned to
// Thursday 10 December 2026, the seeded project), at 360, 768, 1024 and
// 1440 px, light and dark. Records what an auditor needs and checks
// nothing by default: console errors and warnings, page errors, failed
// requests, sideways scroll, clipped text and axe's WCAG 2.1 A/AA
// violations, into report.json and report.md in shotsDir("audit-tour") (or
// the system's temp folder). Full-page screenshots only with E2E_SHOTS.
// AUDIT_STRICT=1 fails a page with a console error, a page error, sideways
// scroll or a serious or critical axe violation.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { expect, shotsDir, test } from "./fixtures";

const STRICT = process.env.AUDIT_STRICT === "1";

const SIZES = [
  [360, 800],
  [768, 1024],
  [1024, 800],
  [1440, 900],
] as const;
const SCHEMES = ["light", "dark"] as const;

/** Responses at or above 400 that a page asks for on purpose. */
const INTENDED: RegExp[] = [];

const GSI_STUB = `
window.google = { accounts: { id: {
  initialize(config) { window.__gsi = config; },
  renderButton(parent, options) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Continuer avec Google";
    button.style.cssText = "height:40px;width:100%;border-radius:20px;border:1px solid #747775;background:#fff;color:#1f1f1f;font:500 14px sans-serif";
    parent.append(button);
  },
} } };`;

type Visit = { slug: string; url: string; note?: string };

/** Signed in, the example world in the browser's store. */
const APP: Visit[] = [
  { slug: "home", url: "/" },
  { slug: "activity", url: "/activity" },
  { slug: "add", url: "/add" },
  { slug: "plan", url: "/plan" },
  { slug: "subscriptions", url: "/subscriptions" },
  { slug: "accounts", url: "/accounts" },
  {
    slug: "accounts-compte-courant",
    url: `/accounts#account=${X.accounts.compteCourant}`,
  },
  { slug: "accounts-pot-voyage", url: `/accounts#pot=${X.pots.voyage}` },
  {
    slug: "accounts-loan-pret-auto",
    url: `/accounts#loan=${X.accounts.pretAuto}`,
  },
  { slug: "ahead", url: "/ahead" },
  { slug: "ahead-year", url: "/ahead/year" },
  { slug: "reports", url: "/reports" },
  { slug: "close-2026-11", url: "/close/2026-11" },
  {
    slug: "check-in",
    url: "/check-in",
    note: "a Thursday: the week's check-in as it stands mid-week",
  },
  { slug: "settings", url: "/settings" },
  { slug: "phrase", url: "/phrase" },
  { slug: "phrase-kit", url: "/phrase/kit" },
  { slug: "kit", url: "/kit" },
  {
    slug: "setup-already",
    url: "/setup/already",
    note: "a budget that is set up already",
  },
];

/** Signed out. */
const PUBLIC: Visit[] = [
  { slug: "connexion", url: "/connexion" },
  { slug: "confidentialite", url: "/confidentialite" },
  { slug: "compte-supprimer", url: "/compte/supprimer" },
  { slug: "appareil", url: "/appareil" },
  { slug: "unlock-signed-out", url: "/unlock" },
];

/** Signed in, an empty Pocket, its store locked: Premiers pas and Unlock. */
const EMPTY: Visit[] = [
  { slug: "unlock", url: "/unlock", note: "signed in, the store locked" },
  { slug: "setup-start-day", url: "/setup/start-day" },
  { slug: "setup-accounts", url: "/setup/accounts" },
  { slug: "setup-pots", url: "/setup/pots" },
  { slug: "setup-groups", url: "/setup/groups" },
  { slug: "setup-lines", url: "/setup/lines" },
];

type AxeFinding = {
  id: string;
  impact: string | null;
  help: string;
  nodes: number;
  targets: string[];
};

type Sample = {
  width: number;
  height: number;
  finalUrl: string;
  title: string;
  consoleErrors: string[];
  consoleWarnings: string[];
  pageErrors: string[];
  failedRequests: string[];
  sideways: { scrollWidth: number; clientWidth: number } | null;
  wideElements: string[];
  clipped: string[];
  axe: Record<(typeof SCHEMES)[number], AxeFinding[]>;
};

type PageReport = {
  slug: string;
  url: string;
  note?: string;
  samples: Sample[];
};

const outDir = () => shotsDir("audit-tour") ?? os.tmpdir();
const piecesDir = () =>
  path.join(outDir(), `.audit-pages-${process.env.E2E_RUN_ID ?? "local"}`);

/** Waits until the page shows its content and nothing moves any more. */
async function settle(page: Page, loaded: boolean) {
  await page.mouse.move(0, 0);
  await expect(page.getByText("Chargement…"))
    .toHaveCount(0, { timeout: 15_000 })
    .catch(() => {});
  // The store's marker, after a load: its first pull finished. Signed out
  // (and on /kit) the store never opens: a short wait, once.
  if (loaded)
    await page
      .waitForFunction(
        () => {
          const el = document.querySelector("[data-local-store]");
          if (!el) return true;
          return (
            el.getAttribute("data-local-store") !== "opening" &&
            el.getAttribute("data-local-sync") !== "syncing"
          );
        },
        null,
        { timeout: 5_000 },
      )
      .catch(() => {});
  await expect
    .poll(() => page.title(), { timeout: 5_000 })
    .not.toBe("")
    .catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    for (let quiet = 0, rounds = 0; quiet < 2 && rounds < 50; rounds++) {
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
          new Promise((resolve) => setTimeout(resolve, 2_000)),
        ]);
      }
    }
  });
}

/** Sideways scroll, what sticks out past the window, and clipped text. */
function measure(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const describe = (el: Element) => {
      const cls = (el.getAttribute("class") ?? "").trim().slice(0, 80);
      // An ancestor's clipped text can also contain recovery words.
      const text = location.pathname.startsWith("/phrase")
        ? ""
        : (el.textContent ?? "").trim().replace(/\s+/g, " ");
      return `<${el.tagName.toLowerCase()}${cls ? ` class="${cls}"` : ""}>${text ? ` "${text.slice(0, 40)}"` : ""}`;
    };
    const sideways =
      root.scrollWidth > root.clientWidth
        ? { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth }
        : null;
    const all = [...document.body.querySelectorAll("*")];
    const wideElements = sideways
      ? all
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return box.width > 0 && box.right > root.clientWidth + 0.5;
          })
          .slice(0, 8)
          .map(describe)
      : [];
    // Text cut by its own box: hidden overflow, wider content, no scroller,
    // not screen-reader-only.
    const clipped: string[] = [];
    for (const el of all) {
      if (clipped.length >= 20) break;
      if (el.scrollWidth <= el.clientWidth + 1 || el.clientWidth <= 1) continue;
      const style = getComputedStyle(el);
      if (style.overflowX !== "hidden" && style.overflowX !== "clip") continue;
      if (el.closest(".sr-only, svg, script, style")) continue;
      if (!(el.textContent ?? "").trim()) continue;
      if (
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
        continue;
      clipped.push(
        `${describe(el)} (${el.scrollWidth}px in ${el.clientWidth}px${style.textOverflow === "ellipsis" ? ", ellipsis" : ""})`,
      );
    }
    return { sideways, wideElements, clipped };
  });
}

async function axe(page: Page): Promise<AxeFinding[]> {
  try {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .exclude("nextjs-portal")
      .analyze();
    return results.violations.map((v) => ({
      id: v.id,
      impact: v.impact ?? null,
      help: v.help,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 6).map((n) => n.target.join(" ")),
    }));
  } catch (error) {
    return [
      {
        id: "axe-run-failed",
        impact: null,
        help: String(error).slice(0, 200),
        nodes: 0,
        targets: [],
      },
    ];
  }
}

async function tour(page: Page, visit: Visit): Promise<PageReport> {
  test.setTimeout(240_000);
  const dir = shotsDir("audit-tour");
  let bucket: Sample | null = null;
  page.on("console", (msg) => {
    if (!bucket) return;
    const where = msg.location().url ? ` (${msg.location().url})` : "";
    if (msg.type() === "error") bucket.consoleErrors.push(msg.text() + where);
    if (msg.type() === "warning")
      bucket.consoleWarnings.push(msg.text() + where);
  });
  page.on("pageerror", (error) => {
    bucket?.pageErrors.push(String(error.stack ?? error).slice(0, 600));
  });
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "";
    // Navigations and prefetches the browser drops on its own.
    if (failure.includes("ERR_ABORTED")) return;
    bucket?.failedRequests.push(
      `${request.method()} ${request.url()}: ${failure}`,
    );
  });
  page.on("response", (response) => {
    if (response.status() < 400) return;
    if (INTENDED.some((re) => re.test(response.url()))) return;
    bucket?.failedRequests.push(
      `${response.request().method()} ${response.url()}: ${response.status()}`,
    );
  });

  // Google's sign-in script, as auth.spec.ts stands it in: no request leaves
  // the machine, and its iframe's errors aren't the app's.
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({ contentType: "text/javascript", body: GSI_STUB }),
  );
  const samples: Sample[] = [];
  for (const [width, height] of SIZES) {
    const sample: Sample = {
      width,
      height,
      finalUrl: "",
      title: "",
      consoleErrors: [],
      consoleWarnings: [],
      pageErrors: [],
      failedRequests: [],
      sideways: null,
      wideElements: [],
      clipped: [],
      axe: { light: [], dark: [] },
    };
    bucket = sample;
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
    await page.goto(visit.url);
    await settle(page, true);
    sample.finalUrl = new URL(page.url()).pathname + new URL(page.url()).search;
    sample.title = await page.title();
    Object.assign(sample, await measure(page));
    for (const scheme of SCHEMES) {
      await page.emulateMedia({ reducedMotion: "reduce", colorScheme: scheme });
      await settle(page, false);
      sample.axe[scheme] = await axe(page);
      if (dir)
        await page.screenshot({
          mask: [
            page.locator("[data-pairing-code]"),
            page.getByRole("list", { name: "Tes 12 mots" }),
            page.locator(".pocket-kit li"),
          ],
          path: `${dir}/${visit.slug}-${width}-${scheme}.png`,
          fullPage: true,
        });
    }
    // What arrives while the tour moves on still belongs to this width.
    await page.waitForTimeout(100);
    samples.push(sample);
  }
  bucket = null;
  return { ...visit, samples };
}

const blocking = (s: Sample) =>
  [
    ...s.consoleErrors.map((m) => `console error: ${m}`),
    ...s.pageErrors.map((m) => `page error: ${m}`),
    ...(s.sideways
      ? [
          `scrolls sideways: ${s.sideways.scrollWidth} > ${s.sideways.clientWidth}`,
        ]
      : []),
    ...SCHEMES.flatMap((scheme) =>
      s.axe[scheme]
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `axe ${scheme} ${v.id} (${v.impact})`),
    ),
  ].map((m) => `${s.width}px ${m}`);

/** The pages that sent the tour somewhere else, and where. */
function notReached(pages: PageReport[]): string[] {
  const lines = pages.flatMap((p) => {
    const asked = new URL(p.url, "http://x").pathname;
    const ended = [
      ...new Set(
        p.samples
          .map((s) => new URL(s.finalUrl, "http://x").pathname)
          .filter((at) => at !== asked),
      ),
    ];
    return ended.length > 0
      ? [`- ${p.url} (${p.slug}) redirects to ${ended.join(", ")}`]
      : [];
  });
  return lines.length > 0 ? lines : ["- Every page was reached."];
}

function markdown(pages: PageReport[]): string {
  const lines: string[] = [
    "# Pocket web audit tour",
    "",
    `Example world, clock pinned to Thursday 10 December 2026. Widths ${SIZES.map(([w]) => w).join(", ")}; light and dark. Generated ${new Date().toISOString()}.`,
    "",
    "## Not reached on this world",
    "",
    ...notReached(pages),
    "",
    "## Summary",
    "",
    "| Page | Width | Final URL | Console errors | Warnings | Page errors | Failed requests | Sideways | Clipped | Axe light | Axe dark |",
    "| --- | ---: | --- | ---: | ---: | ---: | ---: | --- | ---: | --- | --- |",
  ];
  const axeCell = (found: AxeFinding[]) =>
    found.length === 0
      ? "0"
      : found.map((v) => `${v.id} (${v.impact ?? "?"})`).join(", ");
  for (const p of pages) {
    for (const s of p.samples) {
      lines.push(
        `| ${p.slug} | ${s.width} | ${s.finalUrl} | ${s.consoleErrors.length} | ${s.consoleWarnings.length} | ${s.pageErrors.length} | ${s.failedRequests.length} | ${s.sideways ? `${s.sideways.scrollWidth}/${s.sideways.clientWidth}` : "no"} | ${s.clipped.length} | ${axeCell(s.axe.light)} | ${axeCell(s.axe.dark)} |`,
      );
    }
  }
  const list = (title: string, items: string[]) => {
    if (items.length === 0) return;
    lines.push(`- ${title}:`);
    for (const item of [...new Set(items)])
      lines.push(`  - \`${item.replace(/`/g, "'").replace(/\n/g, " ")}\``);
  };
  for (const p of pages) {
    lines.push("", `## ${p.slug} (${p.url})`, "");
    if (p.note) lines.push(`_${p.note}_`, "");
    for (const s of p.samples) {
      lines.push(`### ${s.width}×${s.height} → ${s.finalUrl} “${s.title}”`, "");
      const before = lines.length;
      list("Console errors", s.consoleErrors);
      list("Console warnings", s.consoleWarnings);
      list("Page errors", s.pageErrors);
      list("Failed requests", s.failedRequests);
      if (s.sideways)
        lines.push(
          `- Scrolls sideways: ${s.sideways.scrollWidth}px in ${s.sideways.clientWidth}px`,
        );
      list("Past the window's edge", s.wideElements);
      list("Clipped text", s.clipped);
      for (const scheme of SCHEMES) {
        for (const v of s.axe[scheme]) {
          lines.push(
            `- Axe ${scheme}: **${v.id}** (${v.impact ?? "?"}, ${v.nodes} nodes): ${v.help}`,
          );
          for (const t of v.targets) lines.push(`  - \`${t}\``);
        }
      }
      if (lines.length === before) lines.push("- Nothing found.");
      lines.push("");
    }
  }
  return `${lines.join("\n")}\n`;
}

/** Saves this page's piece and rewrites the reports from every piece so far. */
function record(report: PageReport) {
  const pieces = piecesDir();
  const out = outDir();
  // Pieces of earlier runs go.
  for (const name of readdirSync(out)) {
    const full = path.join(out, name);
    if (name.startsWith(".audit-pages-") && full !== pieces)
      rmSync(full, { recursive: true, force: true });
  }
  mkdirSync(pieces, { recursive: true });
  writeFileSync(
    path.join(pieces, `${report.slug}.json`),
    JSON.stringify(report),
  );
  const order = [...APP, ...EMPTY, ...PUBLIC].map((v) => v.slug);
  const pages = readdirSync(pieces)
    .filter((name) => name.endsWith(".json"))
    .map(
      (name) =>
        JSON.parse(readFileSync(path.join(pieces, name), "utf8")) as PageReport,
    )
    .sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
  writeFileSync(
    path.join(out, "report.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), strict: STRICT, pages }, null, 2)}\n`,
  );
  writeFileSync(path.join(out, "report.md"), markdown(pages));
}

async function run(page: Page, visit: Visit) {
  const report = await tour(page, visit);
  record(report);
  const found = report.samples.flatMap(blocking);
  if (found.length > 0)
    test.info().annotations.push({
      type: "audit",
      description: `${found.length} blocking findings`,
    });
  if (STRICT) expect(found, `audit of ${visit.url}`).toEqual([]);
}

test.describe("signed in, the example world", () => {
  for (const visit of APP) {
    test(`tour ${visit.url}`, async ({ page }) => {
      await run(page, visit);
    });
  }
});

test.describe("signed in, an empty Pocket", () => {
  test.use({ seed: null });
  for (const visit of EMPTY) {
    test(`tour ${visit.url} (empty)`, async ({ page }) => {
      await run(page, visit);
    });
  }
});

test.describe("signed out", () => {
  test.use({ seed: null, storageState: { cookies: [], origins: [] } });
  for (const visit of PUBLIC) {
    test(`tour ${visit.url} (signed out)`, async ({ page }) => {
      await run(page, visit);
    });
  }
});
