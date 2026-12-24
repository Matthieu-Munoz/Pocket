// Audit clicks: every interactive element on every signed-in web screen of
// the example world (the clock pinned to Thursday 10 December 2026), each
// activated on a fresh load of its page. Records what happened (URL change,
// dialog or menu opened, DOM change, focus moved), console and page errors,
// and for a dialog or menu that opened: whether focus went in, stayed in
// under Tab, and whether Escape closed it. Menu items are activated one level
// down. Destructive confirmations are opened but never confirmed. Dialogs
// with a form are submitted once with their text fields emptied. Checks
// nothing: writes report.json in shotsDir("audit-clicks") (or the system's
// temp folder).
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { expect, shotsDir, test } from "./fixtures";

type Visit = { slug: string; url: string; width?: number };

const PAGES: Visit[] = [
  { slug: "home", url: "/" },
  { slug: "home-360", url: "/", width: 360 },
  { slug: "activity", url: "/activity" },
  { slug: "plan", url: "/plan" },
  { slug: "subscriptions", url: "/subscriptions" },
  { slug: "accounts", url: "/accounts" },
  { slug: "account", url: `/accounts#account=${X.accounts.compteCourant}` },
  { slug: "pot", url: `/accounts#pot=${X.pots.voyage}` },
  { slug: "loan", url: `/accounts#loan=${X.accounts.pretAuto}` },
  { slug: "ahead", url: "/ahead" },
  { slug: "reports", url: "/reports" },
  { slug: "close", url: "/close/2026-11" },
  { slug: "check-in", url: "/check-in" },
  { slug: "settings", url: "/settings" },
];

/** Names whose final step is never confirmed (and done last on a page). */
const DESTRUCTIVE =
  /supprim|archiv|déconnect|reinit|réinit|effac|oubli|retir|révoqu|desactiv|désactiv|arrêt|rouvr|clôtur|valider|abandonn|quitter|ignorer|exclure|vider/i;
const SUBMIT =
  /^(enregistrer|ajouter|créer|valider|continuer|noter|confirmer|terminer|ok|appliquer|changer|renommer|viser|mettre)/i;
const CLOSE = /^(fermer|annuler|retour|close|non)/i;

type Control = {
  key: string;
  role: string;
  name: string;
  tag: string;
  href: string | null;
  external: boolean;
};

type Snapshot = {
  url: string;
  textHash: string;
  nodes: number;
  popups: string[];
  active: string;
  state: string;
};

type DialogCheck = {
  kind: string;
  label: string;
  focusInside: boolean;
  tabLeaked: string | null;
  escapeCloses: boolean;
  focusReturned: boolean;
  controls: string[];
  closeButton?: { name: string; closes: boolean };
  escapeTwice?: boolean;
  activeAfterEscape?: string;
};

type Result = {
  page: string;
  key: string;
  role: string;
  name: string;
  href: string | null;
  via?: string;
  effects: string[];
  urlAfter?: string;
  notFound?: boolean;
  dialog?: DialogCheck;
  menuItems?: string[];
  consoleErrors: string[];
  pageErrors: string[];
  error?: string;
  skipped?: string;
};

type SubmitCheck = {
  page: string;
  trigger: string;
  dialog: string;
  submit: string;
  cleared: string[];
  dialogClosed: boolean;
  errorShown: string[];
  invalidFields: string[];
  consoleErrors: string[];
};

type PageReport = {
  slug: string;
  url: string;
  width: number;
  controls: number;
  results: Result[];
  submits: SubmitCheck[];
};

const outDir = () => shotsDir("audit-clicks") ?? os.tmpdir();
const piecesDir = () =>
  path.join(outDir(), `.clicks-${process.env.E2E_RUN_ID ?? "local"}`);

async function settle(page: Page) {
  await page.mouse.move(0, 0);
  await expect(page.getByText("Chargement…"))
    .toHaveCount(0, { timeout: 15_000 })
    .catch(() => {});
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
  await page.waitForTimeout(250);
}

/** Marks the visible controls (outside any popup, or inside `scope`). */
function mark(page: Page, scope: string | null): Promise<Control[]> {
  return page.evaluate((scopeSel) => {
    const root: ParentNode = scopeSel
      ? (document.querySelector(scopeSel) ?? document)
      : document;
    const SEL = [
      "a[href]",
      "button",
      "input:not([type=hidden])",
      "select",
      "textarea",
      "summary",
      "[role=button]",
      "[role=link]",
      "[role=tab]",
      "[role=menuitem]",
      "[role=menuitemradio]",
      "[role=option]",
      "[role=switch]",
      "[role=checkbox]",
      "[role=radio]",
      "[role=combobox]",
      "[role=slider]",
      "[tabindex='0']",
    ].join(",");
    const POPUP =
      "dialog[open], [role=dialog], [role=alertdialog], [role=menu]";
    const nameOf = (el: Element): string => {
      const label = el.getAttribute("aria-label");
      if (label) return label.trim();
      const by = el.getAttribute("aria-labelledby");
      if (by) {
        const t = by
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ")
          .trim();
        if (t) return t;
      }
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        const lab = el.labels?.[0]?.textContent?.trim();
        if (lab) return lab;
        if (el.placeholder) return el.placeholder;
      }
      const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text) return text.slice(0, 60);
      return el.getAttribute("title") ?? "";
    };
    const roleOf = (el: Element): string => {
      const r = el.getAttribute("role");
      if (r) return r;
      const tag = el.tagName.toLowerCase();
      if (tag === "a") return "link";
      if (tag === "input") {
        const t = (el as HTMLInputElement).type;
        return t === "checkbox" || t === "radio" ? t : "textbox";
      }
      if (tag === "select") return "combobox";
      if (tag === "textarea") return "textbox";
      return tag === "button" || tag === "summary" ? "button" : tag;
    };
    // Inside a popup: its own keys (prefixed), the page's kept.
    for (const el of root.querySelectorAll("[data-audit-key]"))
      el.removeAttribute("data-audit-key");
    const prefix = scopeSel ? "p:" : "";
    const seen = new Map<string, number>();
    const out: {
      key: string;
      role: string;
      name: string;
      tag: string;
      href: string | null;
      external: boolean;
    }[] = [];
    for (const el of root.querySelectorAll(SEL)) {
      if (el.closest("nextjs-portal, [inert], [aria-hidden=true]")) continue;
      if (!scopeSel && el.closest(POPUP)) continue;
      if (el.matches("[disabled], [aria-disabled=true]")) continue;
      // A wrapper whose interactive child is the real control.
      if (
        el.matches("[tabindex='0']") &&
        !el.matches("a,button,input,select,textarea,[role]")
      )
        continue;
      if (el.parentElement?.closest(SEL) && el.matches("[tabindex='0']"))
        continue;
      const box = el.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) continue;
      if (
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
        continue;
      const role = roleOf(el);
      const name = nameOf(el);
      const base = `${role}|${name}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      const key = `${prefix}${base}#${n}`;
      el.setAttribute("data-audit-key", key);
      const href = el.getAttribute("href");
      let external = false;
      if (href) {
        try {
          const u = new URL(href, location.href);
          external = u.origin !== location.origin;
        } catch {
          external = true;
        }
      }
      out.push({
        key,
        role,
        name,
        tag: el.tagName.toLowerCase(),
        href,
        external,
      });
    }
    return out;
  }, scope);
}

function snapshot(page: Page, key: string | null): Promise<Snapshot> {
  return page.evaluate((k) => {
    const POPUP =
      "dialog[open], [role=dialog], [role=alertdialog], [role=menu]";
    const text = document.body.innerText;
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    const popups = [...document.querySelectorAll(POPUP)]
      .filter((el) => {
        const b = el.getBoundingClientRect();
        return b.width > 0 && b.height > 0 && el.checkVisibility();
      })
      .map(
        (el) =>
          `${el.getAttribute("role") ?? el.tagName.toLowerCase()}:${(el.getAttribute("aria-label") ?? (el.getAttribute("aria-labelledby") ? document.getElementById(el.getAttribute("aria-labelledby") ?? "")?.textContent : "") ?? "").trim().slice(0, 50)}`,
      );
    const a = document.activeElement;
    const active = a
      ? `${a.tagName.toLowerCase()}[${a.getAttribute("data-audit-key") ?? a.getAttribute("aria-label") ?? (a.textContent ?? "").trim().slice(0, 30)}]`
      : "none";
    const el = k
      ? document.querySelector(`[data-audit-key="${CSS.escape(k)}"]`)
      : null;
    const state = el
      ? [
          "aria-expanded",
          "aria-pressed",
          "aria-selected",
          "aria-checked",
          "aria-current",
          "data-state",
        ]
          .map((n) => `${n}=${el.getAttribute(n)}`)
          .join(";") +
        `;checked=${(el as HTMLInputElement).checked};value=${(el as HTMLInputElement).value ?? ""}`
      : "gone";
    return {
      url: location.pathname + location.search + location.hash,
      textHash: `${text.length}:${h}`,
      nodes: document.getElementsByTagName("*").length,
      popups,
      active,
      state,
    };
  }, key);
}

function diff(a: Snapshot, b: Snapshot): string[] {
  const out: string[] = [];
  if (a.url !== b.url) out.push(`url ${a.url} -> ${b.url}`);
  const opened = b.popups.filter((p) => !a.popups.includes(p));
  const closed = a.popups.filter((p) => !b.popups.includes(p));
  if (opened.length) out.push(`opened ${opened.join(", ")}`);
  if (closed.length) out.push(`closed ${closed.join(", ")}`);
  if (a.state !== b.state) out.push(`state ${a.state} -> ${b.state}`);
  if (a.textHash !== b.textHash) out.push("text changed");
  else if (a.nodes !== b.nodes) out.push(`dom ${a.nodes} -> ${b.nodes}`);
  if (a.active !== b.active) out.push(`focus -> ${b.active}`);
  return out;
}

const TOPMOST_POPUP = `(() => {
  const all = [...document.querySelectorAll("dialog[open], [role=dialog], [role=alertdialog], [role=menu]")]
    .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && el.checkVisibility(); });
  return all[all.length - 1] ?? null;
})()`;

async function popupSelector(page: Page): Promise<string | null> {
  return page.evaluate((expr) => {
    // biome-ignore lint/security/noGlobalEval: an audit probe.
    const el = eval(expr) as Element | null;
    if (!el) return null;
    for (const p of document.querySelectorAll("[data-audit-popup]"))
      p.removeAttribute("data-audit-popup");
    el.setAttribute("data-audit-popup", "1");
    return "[data-audit-popup='1']";
  }, TOPMOST_POPUP);
}

async function checkPopup(
  page: Page,
  triggerKey: string,
): Promise<DialogCheck | null> {
  const sel = await popupSelector(page);
  if (!sel) return null;
  const info = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const by = el.getAttribute("aria-labelledby");
    return {
      kind: el.getAttribute("role") ?? el.tagName.toLowerCase(),
      label:
        el.getAttribute("aria-label") ??
        (by ? (document.getElementById(by)?.textContent ?? "") : ""),
      focusInside: el.contains(document.activeElement),
    };
  }, sel);
  if (!info) return null;
  const controls = (await mark(page, sel)).map((c) => `${c.role}:${c.name}`);
  // Tab around: does focus ever land on a page element outside the popup?
  let tabLeaked: string | null = null;
  const modal = /dialog/.test(info.kind);
  if (modal) {
    for (let i = 0; i < 14 && !tabLeaked; i++) {
      await page.keyboard.press("Tab");
      tabLeaked = await page.evaluate((s) => {
        const el = document.querySelector(s);
        const a = document.activeElement;
        if (!el || !a || a === document.body) return null;
        if (el.contains(a)) return null;
        return `${a.tagName.toLowerCase()} "${(a.getAttribute("aria-label") ?? a.textContent ?? "").trim().slice(0, 40)}"`;
      }, sel);
    }
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(450);
  const after = await page.evaluate(
    ([s, k]) => {
      const el = document.querySelector(s);
      const open =
        !!el &&
        el.isConnected &&
        el.checkVisibility() &&
        el.getBoundingClientRect().height > 0 &&
        !(el instanceof HTMLDialogElement && !el.open);
      const trig = document.querySelector(
        `[data-audit-key="${CSS.escape(k)}"]`,
      );
      const a = document.activeElement;
      return {
        open,
        focusReturned: !!trig && (trig === a || trig.contains(a)),
      };
    },
    [sel, triggerKey] as const,
  );
  let escapeTwice: boolean | undefined;
  let activeAfterEscape: string | undefined;
  if (after.open) {
    activeAfterEscape = await page.evaluate(() => {
      const a = document.activeElement;
      return a
        ? `${a.tagName.toLowerCase()} role=${a.getAttribute("role")} "${(a.getAttribute("aria-label") ?? "").slice(0, 40)}"`
        : "none";
    });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450);
    escapeTwice = !(await page.evaluate((s) => {
      const el = document.querySelector(s);
      return (
        !!el &&
        el.isConnected &&
        el.checkVisibility() &&
        !(el instanceof HTMLDialogElement && !el.open)
      );
    }, sel));
  }
  return {
    escapeTwice,
    activeAfterEscape,
    kind: info.kind,
    label: info.label.trim().slice(0, 60),
    focusInside: info.focusInside,
    tabLeaked,
    escapeCloses: !after.open,
    focusReturned: after.focusReturned,
    controls,
  };
}

function collect(page: Page) {
  const bucket = { console: [] as string[], errors: [] as string[] };
  page.on("console", (msg) => {
    if (msg.type() === "error") bucket.console.push(msg.text().slice(0, 300));
  });
  page.on("pageerror", (error) => {
    bucket.errors.push(String(error.stack ?? error).slice(0, 400));
  });
  return bucket;
}

async function load(page: Page, visit: Visit) {
  await page.goto(visit.url);
  await settle(page);
}

async function activate(page: Page, key: string) {
  const loc = page.locator(`[data-audit-key="${key.replace(/"/g, '\\"')}"]`);
  const tag = await loc.evaluate((el) => el.tagName.toLowerCase());
  if (tag === "select") {
    await loc.focus();
    return;
  }
  await loc.click({ timeout: 4_000 });
}

async function clickOne(
  page: Page,
  visit: Visit,
  bucket: { console: string[]; errors: string[] },
  control: Control,
  via?: { trigger: string },
): Promise<Result> {
  const result: Result = {
    page: visit.slug,
    key: control.key,
    role: control.role,
    name: control.name,
    href: control.href,
    via: via?.trigger,
    effects: [],
    consoleErrors: [],
    pageErrors: [],
  };
  bucket.console.length = 0;
  bucket.errors.length = 0;
  try {
    await load(page, visit);
    if (via) {
      await mark(page, null);
      await activate(page, via.trigger);
      await page.waitForTimeout(450);
      const sel = await popupSelector(page);
      if (!sel) throw new Error("menu did not reopen");
      await mark(page, sel);
    } else {
      const now = await mark(page, null);
      if (!now.some((c) => c.key === control.key)) {
        result.error = "control not found on a fresh load";
        return result;
      }
    }
    const before = await snapshot(page, control.key);
    await activate(page, control.key);
    await page.waitForTimeout(600);
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    if (before.url !== new URL(page.url()).pathname) await settle(page);
    const after = await snapshot(page, control.key);
    result.effects = diff(before, after);
    result.urlAfter = after.url;
    if (after.url.split("?")[0] !== before.url.split("?")[0]) {
      const body = await page.evaluate(() => document.body.innerText);
      result.notFound = /introuvable|404|n’existe pas|not found/i.test(body);
    }
    const opened = after.popups.filter((p) => !before.popups.includes(p));
    if (opened.length) {
      const isMenu = opened.some((p) => p.startsWith("menu"));
      if (isMenu && !via) {
        const sel = await popupSelector(page);
        if (sel) result.menuItems = (await mark(page, sel)).map((c) => c.key);
      }
      result.dialog = (await checkPopup(page, control.key)) ?? undefined;
    }
  } catch (error) {
    result.error = String(error).split("\n")[0].slice(0, 300);
  }
  result.consoleErrors = [...bucket.console];
  result.pageErrors = [...bucket.errors];
  return result;
}

/** Reopens a dialog, empties its text fields and presses its submit. */
async function submitEmpty(
  page: Page,
  visit: Visit,
  bucket: { console: string[]; errors: string[] },
  trigger: { key: string; via?: string },
  submitName: string,
): Promise<SubmitCheck | null> {
  bucket.console.length = 0;
  await load(page, visit);
  await mark(page, null);
  if (trigger.via) {
    await activate(page, trigger.via);
    await page.waitForTimeout(450);
    const s = await popupSelector(page);
    if (!s) return null;
    await mark(page, s);
  }
  await activate(page, trigger.key);
  await page.waitForTimeout(600);
  const sel = await popupSelector(page);
  if (!sel) return null;
  const label = await page.evaluate(
    (s) => document.querySelector(s)?.getAttribute("aria-label") ?? "",
    sel,
  );
  const inputs = page.locator(
    `${sel} input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([readonly]), ${sel} textarea`,
  );
  const cleared: string[] = [];
  for (let i = 0; i < (await inputs.count()); i++) {
    const input = inputs.nth(i);
    if (!(await input.isVisible()) || !(await input.isEditable())) continue;
    await input.fill("").catch(() => {});
    cleared.push(
      (await input.getAttribute("aria-label")) ??
        (await input.getAttribute("name")) ??
        `#${i}`,
    );
  }
  const submit = page
    .locator(sel)
    .getByRole("button", { name: submitName, exact: true })
    .first();
  if (!(await submit.isVisible().catch(() => false))) return null;
  if (await submit.isDisabled()) {
    return {
      page: visit.slug,
      trigger: trigger.key,
      dialog: label,
      submit: `${submitName} (disabled once emptied)`,
      cleared,
      dialogClosed: false,
      errorShown: [],
      invalidFields: [],
      consoleErrors: [...bucket.console],
    };
  }
  await submit.click({ timeout: 3_000 }).catch(() => {});
  await page.waitForTimeout(700);
  const state = await page.evaluate((s) => {
    const el = document.querySelector(s);
    const open =
      !!el &&
      el.isConnected &&
      el.checkVisibility() &&
      !(el instanceof HTMLDialogElement && !el.open);
    const scope = el ?? document;
    return {
      open,
      errors: [
        ...scope.querySelectorAll(
          "[role=alert], [aria-live=assertive], [data-error], .error, [id$=-error]",
        ),
      ]
        .map((e) => (e.textContent ?? "").trim())
        .filter(Boolean)
        .slice(0, 5),
      invalid: [...scope.querySelectorAll("[aria-invalid=true], :invalid")]
        .map(
          (e) =>
            e.getAttribute("aria-label") ??
            e.getAttribute("name") ??
            e.tagName.toLowerCase(),
        )
        .slice(0, 5),
    };
  }, sel);
  return {
    page: visit.slug,
    trigger: trigger.key,
    dialog: label,
    submit: submitName,
    cleared,
    dialogClosed: !state.open,
    errorShown: state.errors,
    invalidFields: state.invalid,
    consoleErrors: [...bucket.console],
  };
}

function record(report: PageReport) {
  const pieces = piecesDir();
  mkdirSync(pieces, { recursive: true });
  // Written whole then renamed: parallel workers read every piece, and a
  // half-written one would fail their JSON.parse.
  const piece = path.join(pieces, `${report.slug}.json`);
  writeFileSync(`${piece}.${process.pid}.tmp`, JSON.stringify(report));
  renameSync(`${piece}.${process.pid}.tmp`, piece);
  const order = PAGES.map((v) => v.slug);
  const pages = readdirSync(pieces)
    .filter((n) => n.endsWith(".json"))
    .map(
      (n) =>
        JSON.parse(readFileSync(path.join(pieces, n), "utf8")) as PageReport,
    )
    .sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
  writeFileSync(
    path.join(outDir(), "report.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), pages }, null, 2)}\n`,
  );
}

test.describe("signed in, the example world", () => {
  // Each page on its own worker (its own server and database copy).
  test.describe.configure({ mode: "parallel" });
  for (const visit of PAGES) {
    test(`clicks ${visit.slug}`, async ({ page }) => {
      test.setTimeout(900_000);
      const width = visit.width ?? 1280;
      await page.setViewportSize({ width, height: width < 600 ? 800 : 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const bucket = collect(page);
      await load(page, visit);
      const controls = await mark(page, null);
      // Destructive ones last: they may change the page for the rest.
      const ordered = [
        ...controls.filter((c) => !DESTRUCTIVE.test(c.name)),
        ...controls.filter((c) => DESTRUCTIVE.test(c.name)),
      ];
      const results: Result[] = [];
      const submits: SubmitCheck[] = [];
      const dialogsToSubmit: { key: string; via?: string; submit: string }[] =
        [];
      for (const control of ordered) {
        if (control.external || /^(mailto|tel):/.test(control.href ?? "")) {
          results.push({
            page: visit.slug,
            key: control.key,
            role: control.role,
            name: control.name,
            href: control.href,
            effects: [],
            consoleErrors: [],
            pageErrors: [],
            skipped: "external link",
          });
          continue;
        }
        const r = await clickOne(page, visit, bucket, control);
        results.push(r);
        const queue = (
          key: string,
          d: DialogCheck | undefined,
          via?: string,
        ) => {
          if (!d || !/dialog/.test(d.kind)) return;
          const submit = d.controls
            .map((c) => c.split(":").slice(1).join(":"))
            .find((n) => SUBMIT.test(n) && !DESTRUCTIVE.test(n));
          const hasField = d.controls.some((c) => c.startsWith("textbox:"));
          if (submit && hasField) dialogsToSubmit.push({ key, via, submit });
        };
        queue(control.key, r.dialog);
        // One level down: the menu's items.
        if (r.menuItems?.length) {
          for (const itemKey of r.menuItems) {
            const [role, rest] = [
              itemKey.split("|")[0],
              itemKey.split("|").slice(1).join("|"),
            ];
            const item: Control = {
              key: itemKey,
              role,
              name: rest.replace(/#\d+$/, ""),
              tag: "",
              href: null,
              external: false,
            };
            const ir = await clickOne(page, visit, bucket, item, {
              trigger: control.key,
            });
            results.push(ir);
            queue(itemKey, ir.dialog, control.key);
          }
        }
        // A dialog's own close button.
        if (r.dialog && /dialog/.test(r.dialog.kind)) {
          const close = r.dialog.controls
            .map((c) => c.split(":").slice(1).join(":"))
            .find((n) => CLOSE.test(n));
          if (close) {
            try {
              await load(page, visit);
              await mark(page, null);
              await activate(page, control.key);
              await page.waitForTimeout(500);
              const sel = await popupSelector(page);
              if (sel) {
                await page
                  .locator(sel)
                  .getByRole("button", { name: close, exact: true })
                  .first()
                  .click({ timeout: 3_000 });
                await page.waitForTimeout(500);
                const open = await page.evaluate((s) => {
                  const el = document.querySelector(s);
                  return (
                    !!el &&
                    el.isConnected &&
                    el.checkVisibility() &&
                    !(el instanceof HTMLDialogElement && !el.open)
                  );
                }, sel);
                r.dialog.closeButton = { name: close, closes: !open };
              }
            } catch (error) {
              r.dialog.closeButton = {
                name: `${close} (error: ${String(error).split("\n")[0].slice(0, 80)})`,
                closes: false,
              };
            }
          }
        }
        record({
          slug: visit.slug,
          url: visit.url,
          width,
          controls: controls.length,
          results,
          submits,
        });
      }
      for (const d of dialogsToSubmit) {
        try {
          const s = await submitEmpty(
            page,
            visit,
            bucket,
            { key: d.key, via: d.via },
            d.submit,
          );
          if (s) submits.push(s);
        } catch (error) {
          submits.push({
            page: visit.slug,
            trigger: d.key,
            dialog: "",
            submit: d.submit,
            cleared: [],
            dialogClosed: false,
            errorShown: [`audit error: ${String(error).split("\n")[0]}`],
            invalidFields: [],
            consoleErrors: [],
          });
        }
      }
      record({
        slug: visit.slug,
        url: visit.url,
        width,
        controls: controls.length,
        results,
        submits,
      });
    });
  }
});

// Probes for what the click pass flagged: each records what it sees.
test.describe("probes", () => {
  test("probe flagged controls", async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const notes: Record<string, unknown> = {};
    const active = () =>
      page.evaluate(() => {
        const a = document.activeElement;
        if (!a) return "none";
        return `${a.tagName.toLowerCase()} role=${a.getAttribute("role")} "${(a.getAttribute("aria-label") ?? a.textContent ?? "").trim().slice(0, 50)}" inDialog=${!!a.closest("dialog")}`;
      });
    const dir = outDir();
    // A. Home's Reprendre 180 €.
    await load(page, { slug: "home", url: "/" });
    const rep = page.getByRole("button", {
      name: "Reprendre 180 €",
      exact: true,
    });
    notes.reprendreCount = await rep.count();
    if (await rep.count()) {
      const box = await rep.first().boundingBox();
      notes.reprendreBox = box;
      notes.reprendreHit = await rep.first().evaluate((el) => {
        const b = el.getBoundingClientRect();
        const hit = document.elementFromPoint(
          b.x + b.width / 2,
          b.y + b.height / 2,
        );
        return {
          hit: hit
            ? `${hit.tagName} ${hit.getAttribute("class")?.slice(0, 80)} "${(hit.textContent ?? "").trim().slice(0, 60)}"`
            : null,
          inside: !!hit && el.contains(hit),
          html: el.outerHTML.slice(0, 400),
          ancestors: (() => {
            const out: string[] = [];
            let p = el.parentElement;
            for (let i = 0; i < 6 && p; i++, p = p.parentElement)
              out.push(
                `${p.tagName} ${p.getAttribute("class")?.slice(0, 60)} inert=${p.inert} aria-hidden=${p.getAttribute("aria-hidden")}`,
              );
            return out;
          })(),
        };
      });
      await rep
        .first()
        .click({ timeout: 3_000 })
        .catch((e) => {
          notes.reprendreError = String(e).slice(0, 1500);
        });
      await page.screenshot({ path: `${dir}/probe-home-reprendre.png` });
    }
    // B. The month list's Fermer.
    await load(page, { slug: "home", url: "/" });
    await page
      .getByRole("button", { name: /Choisir un mois/ })
      .first()
      .click();
    await page.waitForTimeout(600);
    const dlg = page.getByRole("dialog", { name: "Choisir un mois" });
    const fermer = dlg.getByRole("button", { name: "Fermer", exact: true });
    // From medium up the anchored list has no Fermer (Escape or a click
    // outside closes it, WS-16): an evaluate without timeout would hang.
    notes.monthFermer = await fermer
      .first()
      .evaluate(
        (el) => {
          const b = el.getBoundingClientRect();
          const hit = document.elementFromPoint(
            b.x + b.width / 2,
            b.y + b.height / 2,
          );
          return {
            box: { x: b.x, y: b.y, w: b.width, h: b.height },
            viewport: [innerWidth, innerHeight],
            hit: hit
              ? `${hit.tagName} "${(hit.textContent ?? "").trim().slice(0, 40)}"`
              : null,
            inside: !!hit && el.contains(hit),
            visible: el.checkVisibility({
              opacityProperty: true,
              visibilityProperty: true,
            }),
          };
        },
        undefined,
        { timeout: 3_000 },
      )
      .catch((e) => String(e).slice(0, 300));
    await page.screenshot({ path: `${dir}/probe-month-list.png` });
    await fermer
      .first()
      .click({ timeout: 3_000 })
      .catch((e) => {
        notes.monthFermerError = String(e).slice(0, 1500);
      });
    await page.waitForTimeout(500);
    notes.monthOpenAfterFermer = await dlg.isVisible();
    // C. Add from the sidebar: Escape at once, then after Tabs.
    await load(page, { slug: "plan", url: "/plan" });
    await page
      .getByRole("link", { name: "Ajouter une dépense" })
      .first()
      .click();
    await page.waitForTimeout(800);
    notes.addActiveOnOpen = await active();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    notes.addAfterOneEscape = {
      url: page.url(),
      open: await page
        .getByRole("dialog", { name: "Nouvelle dépense" })
        .isVisible(),
    };
    await load(page, { slug: "plan", url: "/plan" });
    await page
      .getByRole("link", { name: "Ajouter une dépense" })
      .first()
      .click();
    await page.waitForTimeout(800);
    const tabs: string[] = [];
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Tab");
      tabs.push(await active());
    }
    notes.addTabs = tabs;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    notes.addAfterTabsEscape = {
      url: page.url(),
      active: await active(),
      dialogs: await page.locator("dialog[open]").count(),
    };
    await page.screenshot({ path: `${dir}/probe-add-after-escape.png` });
    // D. Menu item → dialog → Escape: where focus goes.
    await load(page, { slug: "accounts", url: "/accounts" });
    await page
      .getByRole("button", { name: "Plus d’actions", exact: true })
      .first()
      .click();
    await page.waitForTimeout(400);
    await page
      .getByRole("menuitem", { name: /Modifier/ })
      .first()
      .click();
    await page.waitForTimeout(600);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    notes.menuDialogFocusAfterEscape = await active();
    // D2. Same with the keyboard.
    await load(page, { slug: "accounts", url: "/accounts" });
    await page
      .getByRole("button", { name: "Plus d’actions", exact: true })
      .first()
      .focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    notes.menuKeyboardFocusOnOpen = await active();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(600);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    notes.menuKeyboardDialogFocusAfterEscape = await active();
    // E. Settings reached from Home: what text matched "not found".
    await load(page, { slug: "home", url: "/" });
    await page
      .getByRole("link", { name: /Réglages/ })
      .first()
      .click();
    await page.waitForURL(/settings/);
    await settle(page);
    notes.settingsMatches = await page.evaluate(() =>
      [
        ...document.body.innerText.matchAll(
          /.{0,60}(introuvable|404|n’existe pas|not found).{0,60}/gi,
        ),
      ].map((m) => m[0]),
    );
    // F. Ajouter un compte, emptied and saved.
    await load(page, { slug: "accounts", url: "/accounts" });
    await page
      .getByRole("button", { name: /Ajouter/ })
      .first()
      .click();
    await page.waitForTimeout(400);
    await page.getByRole("menuitem", { name: /Un compte/ }).click();
    await page.waitForTimeout(600);
    const add = page.getByRole("dialog", { name: "Ajouter un compte" });
    await add.getByRole("button", { name: "Enregistrer" }).click();
    await page.waitForTimeout(700);
    notes.addAccountEmpty = await add.evaluate((d) => ({
      text: (d as HTMLElement).innerText.slice(0, 600),
      invalid: [...d.querySelectorAll("input,select")].map((i) => ({
        label:
          (i as HTMLInputElement).labels?.[0]?.textContent ??
          i.getAttribute("aria-label"),
        required: (i as HTMLInputElement).required,
        ariaInvalid: i.getAttribute("aria-invalid"),
        validation: (i as HTMLInputElement).validationMessage,
        describedby: i.getAttribute("aria-describedby")
          ? document.getElementById(i.getAttribute("aria-describedby") ?? "")
              ?.textContent
          : null,
      })),
      active: document.activeElement?.outerHTML.slice(0, 200),
    }));
    await page.screenshot({ path: `${dir}/probe-add-account-empty.png` });
    writeFileSync(
      path.join(dir, "probes.json"),
      `${JSON.stringify(notes, null, 2)}\n`,
    );
  });
});
