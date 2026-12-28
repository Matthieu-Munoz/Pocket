// No dialog cuts its text (owner round 3, Task D2; system-components
// § Bottom sheets). Each of the web's dialogs, pickers and the forecast
// breakdown is opened with 40-character names, on a phone (390 px, 320 px, 390 px
// at 200 % zoom) and from medium (1280 px, the same at 200 %, a phone on its
// side); a text node whose box sticks out of an ancestor that clips it fails,
// unless that ancestor scrolls to it. The title and the buttons are in view
// without scrolling, but where they leave no room (`noRoom`). The
// detector is checked first, on a dialog cut on purpose. The example world,
// the clock pinned to Thursday 10 December 2026.
import { randomBytes } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { schema } from "@pocket/db";
import type { IsoDate } from "@pocket/shared";
import {
  type ExampleWorld,
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { fileDb } from "./db";
import { expect, homeForecast, shotsDir, test } from "./fixtures";
import { runOnRelay } from "./store";

const PHONE = { width: 390, height: 844 };
/** The phone at 200 %: 195 CSS px wide (10-accessibility § Text size and zoom). */
const PHONE_200 = { width: 195, height: 422 };
/** The narrowest window the web works in (the same section). */
const NARROW = { width: 320, height: 568 };
const DESKTOP = { width: 1280, height: 900 };
/** The laptop at 200 %, and a phone on its side: short, and still medium. */
const DESKTOP_200 = { width: 640, height: 450 };
const PHONE_SIDE = { width: 844, height: 390 };
/** Where each dialog is opened, then the sizes its window is taken to. */
const WINDOWS = [
  { size: PHONE, resized: [NARROW, PHONE_200] },
  { size: DESKTOP, resized: [DESKTOP_200, PHONE_SIDE] },
];

// ---- the world: every name 40 characters long ----

const NAME_LENGTH = 40;
/** Names of one 40-letter word: nothing to wrap on but the letters. */
const ONE_WORD = new Set<string>([
  exampleIds.accounts.especes,
  exampleIds.pots.voyage,
  exampleIds.groups.logement,
  exampleIds.lines.electricite,
  exampleIds.lines.cadeaux,
  exampleIds.lines.animaux,
]);

function longName(id: string, name: string): string {
  const long = ONE_WORD.has(id)
    ? `${name.replaceAll(" ", "")}dufoyerpartagéavectoutlemondeetlesautres`
    : `${name} du foyer, pour nous deux et les enfants`;
  return long.slice(0, NAME_LENGTH).replace(/ $/, "s");
}

const named = <T extends { id: string; name: string }>(rows: T[]): T[] =>
  rows.map((row) => ({ ...row, name: longName(row.id, row.name) }));

/** Operations name their tags. */
const longTags = new Map(
  exampleWorld.tags.map((tag) => [tag.name, longName(tag.id, tag.name)]),
);

const longWorld: ExampleWorld = {
  ...exampleWorld,
  accounts: named(exampleWorld.accounts),
  pots: named(exampleWorld.pots),
  groups: named(exampleWorld.groups),
  lines: named(exampleWorld.lines),
  tags: named(exampleWorld.tags),
  transactions: exampleWorld.transactions.map((tx) => ({
    ...tx,
    tags: tx.tags.map((tag) => longTags.get(tag) ?? tag),
  })),
};

test.use({ seed: longWorld, viewport: PHONE });

// ---- the detector ----

type Cut = { text: string; by: string; why: string };

/**
 * Every text of `root` that can't be read whole: for each visible text
 * node, its lines' boxes against each ancestor up to `root` that clips, then
 * against the window. An ancestor that scrolls up and down shows what is
 * past its edges, as long as it is tall enough for a line; none may scroll
 * sideways. A select's value is measured on a copy of it, and a segmented
 * group holds its segments. Left out: icons (ligatures), what only a screen
 * reader gets, a text field's value (its input scrolls).
 */
function cutsIn(root: Locator): Promise<Cut[]> {
  return root.evaluate((dialog) => {
    const SLACK = 1.5;
    const LINE = 20;
    const cuts: { text: string; by: string; why: string }[] = [];
    const label = (el: Element) => {
      const classes = (el.getAttribute("class") ?? "").split(/\s+/);
      return `${el.tagName.toLowerCase()}.${classes.slice(0, 6).join(".")}`;
    };
    const clips = (overflow: string) =>
      overflow === "hidden" || overflow === "clip";
    const scrolls = (overflow: string) =>
      overflow === "auto" || overflow === "scroll";
    /** Seen by nobody: clipped to a pixel, for screen readers (`sr-only`). */
    const readOnly = (from: Element) => {
      for (let el: Element | null = from; el && el !== dialog; ) {
        const r = el.getBoundingClientRect();
        if (
          r.width <= 1 &&
          r.height <= 1 &&
          clips(getComputedStyle(el).overflowX)
        )
          return true;
        el = el.parentElement;
      }
      return false;
    };
    const walker = document.createTreeWalker(dialog, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent ?? "").trim();
      const parent = node.parentElement;
      if (!text || !parent || parent.closest(".icon, option")) continue;
      // A dialog of its own inside this one is checked when it is open.
      if (parent.closest("dialog, [popover]") !== dialog) continue;
      if (
        !parent.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        })
      )
        continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter(
        (r) => r.width > 0 && r.height > 0,
      );
      if (rects.length === 0) continue;
      const box = {
        left: Math.min(...rects.map((r) => r.left)),
        right: Math.max(...rects.map((r) => r.right)),
        top: Math.min(...rects.map((r) => r.top)),
        bottom: Math.max(...rects.map((r) => r.bottom)),
      };
      const report = (by: string, why: string) =>
        cuts.push({ text: text.slice(0, 60), by, why });
      if (readOnly(parent)) continue;
      let found = false;
      for (let el: Element | null = parent; el && !found; ) {
        const style = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        // Inline boxes don't clip.
        if (style.display !== "inline" && style.display !== "contents") {
          const inner = {
            left: r.left + el.clientLeft,
            top: r.top + el.clientTop,
            right: r.left + el.clientLeft + el.clientWidth,
            bottom: r.top + el.clientTop + el.clientHeight,
          };
          const wide = Math.max(inner.left - box.left, box.right - inner.right);
          const tall = Math.max(inner.top - box.top, box.bottom - inner.bottom);
          if (wide > SLACK && clips(style.overflowX)) {
            report(label(el), `${Math.round(wide)}px too wide`);
            found = true;
          } else if (wide > SLACK && scrolls(style.overflowX)) {
            report(label(el), `${Math.round(wide)}px off to the side`);
            found = true;
          }
          if (!found && tall > SLACK && clips(style.overflowY)) {
            report(label(el), `${Math.round(tall)}px too tall`);
            found = true;
          } else if (!found && scrolls(style.overflowY)) {
            if (el.clientHeight < LINE) {
              report(label(el), `scrolls in ${el.clientHeight}px`);
              found = true;
            }
            // Scrolled to, the text is inside: what is left to check is the
            // scroller's own place in what holds it.
            box.top = inner.top;
            box.bottom = inner.bottom;
          }
        }
        if (el === dialog) break;
        el = el.parentElement;
      }
      if (found) continue;
      const past = Math.max(
        -box.left,
        -box.top,
        box.right - window.innerWidth,
        box.bottom - window.innerHeight,
      );
      if (past > SLACK) report("window", `${Math.round(past)}px outside`);
    }
    const own = (selector: string) =>
      [...dialog.querySelectorAll<HTMLElement>(selector)].filter(
        (el) =>
          el.checkVisibility() && el.closest("dialog, [popover]") === dialog,
      );
    // A select draws its value in a box no script reaches.
    for (const select of own("select") as HTMLSelectElement[]) {
      const text = select.selectedOptions[0]?.label ?? "";
      const style = getComputedStyle(select);
      const copy = document.createElement("div");
      copy.textContent = text;
      copy.style.cssText = `position:fixed;visibility:hidden;box-sizing:border-box;width:${select.clientWidth}px;font:${style.font};letter-spacing:${style.letterSpacing};padding:${style.padding};white-space:${style.whiteSpace};overflow-wrap:${style.overflowWrap};word-break:${style.wordBreak}`;
      document.body.append(copy);
      const wide = copy.scrollWidth - select.clientWidth;
      const tall = copy.offsetHeight - select.clientHeight;
      copy.remove();
      const past = Math.max(wide, tall);
      if (past > SLACK)
        cuts.push({ text, by: label(select), why: `value ${past}px too big` });
    }
    for (const group of own('[role="radiogroup"]')) {
      const box = group.getBoundingClientRect();
      for (const item of group.querySelectorAll('[role="radio"]')) {
        const r = item.getBoundingClientRect();
        const past = Math.max(r.bottom - box.bottom, box.top - r.top);
        if (past > SLACK)
          cuts.push({
            text: (item.textContent ?? "").slice(0, 60),
            by: label(group),
            why: `${Math.round(past)}px past its group`,
          });
      }
    }
    return cuts;
  });
}

/** The title and every button of the bottom row: whole, in the window, with no scrolling. */
async function expectFrameInView(dialog: Locator, label: string) {
  const out = await dialog.evaluate((root) => {
    const parts = [
      ...root.querySelectorAll("h1, h2"),
      ...root.querySelectorAll('button[type="submit"], [data-actions] button'),
    ].filter((el) => el.closest("dialog, [popover]") === root);
    return parts.flatMap((el) => {
      if (!el.checkVisibility() || el.matches(".sr-only")) return [];
      // Read out only: a picker's title from medium, in a one-pixel row.
      for (let up: Element | null = el; up && up !== root; ) {
        const { width, height } = up.getBoundingClientRect();
        if (width <= 1 || height <= 1) return [];
        up = up.parentElement;
      }
      const r = el.getBoundingClientRect();
      const at = document.elementFromPoint(
        r.left + r.width / 2,
        r.top + r.height / 2,
      );
      const seen =
        r.top >= 0 &&
        r.bottom <= window.innerHeight &&
        at !== null &&
        (el.contains(at) || at.contains(el));
      return seen ? [] : [(el.textContent ?? "").trim()];
    });
  });
  expect.soft(out, `${label}: title and button in view`).toEqual([]);
}

/** Every animation over, and the fonts in. */
async function still(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    await frame();
    await frame();
    // A theme or layout change can replace the transition we just sampled.
    // Wait for the animations still running on the page on each frame.
    while (
      document
        .getAnimations()
        .some(
          (a) =>
            a.effect?.getTiming().iterations !== Infinity &&
            (a.pending || a.playState === "running"),
        )
    )
      await frame();
    await frame();
  });
}

const dir = () => shotsDir("p7-drawers/web");

async function shoot(page: Page, name: string) {
  const to = dir();
  if (!to) return;
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await still(page);
    await page.screenshot({ path: `${to}/${name}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
}

/** The open dialog at this window's size. */
async function check(
  page: Page,
  dialog: Locator,
  { name, noRoom = [] }: Opening,
) {
  await expect(dialog).toBeVisible();
  await still(page);
  // A picker whose trigger has scrolled away is hidden (position-visibility).
  // Its backdrop answers for the dialog itself: look for what is inside.
  const drawn = () =>
    dialog.evaluate((el) =>
      [...el.querySelectorAll("h1, h2, button, p, li, label, [role]")].some(
        (inside) => {
          const r = inside.getBoundingClientRect();
          const at = document.elementFromPoint(
            r.left + r.width / 2,
            r.top + r.height / 2,
          );
          return at !== null && at !== el && el.contains(at);
        },
      ),
    );
  const width = page.viewportSize()?.width ?? 0;
  expect.soft(await drawn(), `${name} at ${width}px: drawn`).toBe(true);
  await shoot(page, `${name}-${width}`);
  expect.soft(await cutsIn(dialog), `${name} at ${width}px`).toEqual([]);
  if (!noRoom.includes(width)) {
    await expectFrameInView(dialog, `${name} at ${width}px`);
  }
}

type Opening = {
  name: string;
  url: string;
  /**
   * The widths where the title and the buttons alone fill the window (less
   * than a field is left): there the whole dialog scrolls.
   */
  noRoom?: readonly number[];
  /** Opened on the phone's side too: what it fits beside its trigger there. */
  onSide?: boolean;
  /** Opens it from the page, loaded and still, and returns it. */
  open(page: Page): Promise<Locator>;
};

/** Opens each on the phone and the desktop, then at their other sizes. */
async function sweep(page: Page, openings: readonly Opening[]) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const opening of openings) {
    const { name, url, open, onSide } = opening;
    const side = onSide ? [{ size: PHONE_SIDE, resized: [] }] : [];
    for (const { size, resized } of [...WINDOWS, ...side]) {
      await test.step(`${name} from ${size.width}px`, async () => {
        await page.setViewportSize(size);
        await page.goto(url);
        await expect(page.getByText("Chargement…")).toHaveCount(0);
        const dialog = await open(page);
        await check(page, dialog, opening);
        for (const other of resized) {
          await page.setViewportSize(other);
          await check(page, dialog, opening);
        }
      });
    }
  }
}

// ---- how each one opens ----

const dialogOf = (page: Page) => page.locator("dialog[open]").last();
const button = (page: Page | Locator, name: string | RegExp) =>
  page.getByRole("button", { name }).filter({ visible: true }).first();

/** An item of the overflow menu `menu` (the first in `scope`, the page by default). */
async function fromMenu(
  page: Page,
  menu: string | RegExp,
  item: string | RegExp,
  scope: Page | Locator = page,
) {
  await button(scope, menu).click();
  await page.getByRole("menuitem", { name: item }).click();
  return dialogOf(page);
}

async function newGroup(page: Page) {
  await button(page, "Nouveau groupe").click();
  return dialogOf(page);
}

const MORE = /^Plus d’actions$/;
const { accounts, pots, lines } = exampleIds;
/** Décembre's line page in Plan. */
const linePage = (id: string) => `/plan?month=2026-12#line=${id}`;

/** Changes the form's _Nom_, then asks to leave. */
async function leaving(page: Page, dialog: Locator) {
  await dialog.getByLabel("Nom").fill("Autre nom");
  await dialog.getByRole("button", { name: "Annuler" }).click();
  return page.getByRole("alertdialog");
}

const HOME: Opening[] = [
  {
    name: "months",
    url: "/?month=2026-11",
    open: async (page) => {
      await page
        .locator('button[aria-haspopup="listbox"]')
        .filter({ visible: true })
        .first()
        .click();
      return dialogOf(page);
    },
  },
  {
    name: "rest",
    url: "/",
    open: async (page) => {
      await homeForecast(page).click();
      const dialog = page.getByRole("dialog", {
        name: /^D’où vient /,
      });
      await dialog.locator("summary").first().click();
      return dialog;
    },
  },
  {
    name: "account",
    url: "/",
    open: async (page) => {
      await page
        .getByRole("region", { name: "Comptes", exact: true })
        .getByRole("button")
        .first()
        .click();
      return dialogOf(page);
    },
  },
  {
    name: "validate",
    url: "/",
    open: async (page) => {
      await button(page, /^Valider Électricité/).click();
      return dialogOf(page);
    },
  },
  {
    name: "move",
    url: "/",
    open: async (page) => {
      await button(page, /^Sorties du foyer, pour nous deux .*, /).click();
      await button(page, "Rattraper").click();
      return dialogOf(page);
    },
  },
];

const PLAN: Opening[] = [
  {
    name: "plan-months",
    url: "/plan",
    open: async (page) => {
      await page.locator('.month-header [aria-haspopup="listbox"]').click();
      return dialogOf(page);
    },
  },
  {
    name: "group-new",
    url: "/plan?panel=groups",
    open: (page) => newGroup(page),
  },
  {
    name: "discard",
    url: "/plan?panel=groups",
    open: async (page) => leaving(page, await newGroup(page)),
  },
  {
    name: "group-archive",
    url: "/plan?panel=groups",
    open: (page) =>
      fromMenu(page, /^Plus d’actions pour Logement/, "Archiver le groupe"),
  },
  {
    name: "line-override",
    url: linePage(lines.stockageEnLigne),
    open: async (page) => {
      await button(page, "Changer pour un mois").click();
      return dialogOf(page);
    },
  },
  {
    name: "line-delete",
    url: linePage(lines.cadeaux),
    open: (page) =>
      fromMenu(
        page,
        MORE,
        "Supprimer la ligne",
        page.getByRole("region", { name: "Détail" }),
      ),
    // Its question on four lines, over three buttons.
    noRoom: [195],
  },
];

const ACTIVITY: Opening[] = [
  {
    name: "receipt-split",
    url: `/activity#tx=${exampleIds.transactions.sortiesResto}`,
    open: (page) => fromMenu(page, MORE, "Séparer une partie"),
  },
  {
    name: "receipt-discard",
    url: `/activity#tx=${exampleIds.transactions.sortiesResto}`,
    open: async (page) => {
      await page
        .getByRole("textbox", { name: /^Montant/ })
        .first()
        .fill("45");
      await page
        .getByRole("article")
        .getByRole("button", { name: /^(Fermer|Retour à l’activité)$/ })
        .first()
        .click();
      return page.getByRole("alertdialog");
    },
  },
];

const ACCOUNTS: Opening[] = [
  {
    name: "account-new",
    url: "/accounts",
    open: (page) => fromMenu(page, /^Ajouter$/, "Un compte"),
  },
  {
    name: "loan-new",
    url: "/accounts",
    open: async (page) => {
      const dialog = await fromMenu(page, /^Ajouter$/, "Un prêt");
      await dialog.getByLabel("Mensualité").fill("300");
      return dialog;
    },
  },
  {
    name: "pot-new",
    url: "/accounts",
    open: async (page) => {
      const dialog = await fromMenu(page, /^Ajouter$/, "Une poche");
      await dialog.getByLabel(/^Objectif/).fill("300");
      return dialog;
    },
  },
  {
    name: "pot-edit",
    url: `/accounts#pot=${pots.epargneGenerale}`,
    open: (page) =>
      fromMenu(
        page,
        MORE,
        /^Modifier$/,
        page.getByRole("region", { name: /^Épargne générale/ }),
      ),
  },
  {
    name: "account-edit",
    url: `/accounts#account=${accounts.compteCourant}`,
    open: (page) =>
      fromMenu(
        page,
        MORE,
        /^Modifier$/,
        page.getByRole("region", { name: /^Compte courant/ }),
      ),
  },
  {
    name: "correct",
    url: `/accounts#account=${accounts.especes}`,
    open: async (page) => {
      await button(page, "Corriger le solde").click();
      return dialogOf(page);
    },
  },
  {
    name: "pending",
    url: "/accounts",
    open: async (page) => {
      await button(page, /^Reprendre 180/).click();
      return dialogOf(page);
    },
  },
];

const SETTINGS: Opening[] = [
  {
    name: "start-day",
    url: "/settings",
    open: async (page) => {
      await button(page, /^Début du mois/).click();
      return dialogOf(page);
    },
  },
  {
    name: "start-day-confirm",
    url: "/settings",
    open: async (page) => {
      await button(page, /^Début du mois/).click();
      const form = dialogOf(page);
      await form.getByRole("radio", { name: /1er/ }).check();
      await form.getByRole("button", { name: "Enregistrer" }).click();
      return page.getByRole("alertdialog");
    },
  },
  {
    name: "change-words",
    url: "/settings",
    open: async (page) => {
      await button(page, "Changer mes mots de récupération").click();
      return dialogOf(page);
    },
  },
  {
    name: "device-rename",
    url: "/settings",
    open: (page) => fromMenu(page, /^Plus d’actions pour Pixel/, "Renommer"),
  },
  {
    name: "device-revoke",
    url: "/settings",
    open: (page) =>
      fromMenu(page, /^Plus d’actions pour Pixel/, "Retirer cet appareil"),
  },
  {
    name: "sync-off-1",
    url: "/settings",
    open: async (page) => {
      await page
        .getByRole("switch", { name: "Synchroniser mes appareils" })
        .click();
      const dialog = dialogOf(page);
      await dialog.getByRole("radio", { name: /^Pixel/ }).check();
      return dialog;
    },
  },
  {
    name: "sync-off-2",
    url: "/settings",
    open: async (page) => {
      await page
        .getByRole("switch", { name: "Synchroniser mes appareils" })
        .click();
      const dialog = dialogOf(page);
      await dialog.getByRole("radio", { name: /^Pixel/ }).check();
      await dialog.getByRole("button", { name: "Continuer" }).click();
      await dialog.getByRole("checkbox").uncheck();
      return dialog;
    },
  },
  {
    name: "sync-off-3",
    url: "/settings",
    open: async (page) => {
      await page
        .getByRole("switch", { name: "Synchroniser mes appareils" })
        .click();
      const dialog = dialogOf(page);
      await dialog.getByRole("radio", { name: /^Pixel/ }).check();
      await dialog.getByRole("button", { name: "Continuer" }).click();
      await dialog.getByRole("checkbox").uncheck();
      await dialog.getByRole("button", { name: "Continuer" }).click();
      return page.getByRole("alertdialog");
    },
  },
  {
    name: "sign-out",
    url: "/settings",
    open: async (page) => {
      await button(page, "Se déconnecter").click();
      return page.getByRole("alertdialog");
    },
  },
  {
    name: "account-delete",
    url: "/settings",
    open: async (page) => {
      await button(page, "Supprimer mon compte").click();
      return page.getByRole("alertdialog");
    },
  },
];

const CLOSE: Opening[] = [
  {
    name: "reopen",
    url: "/close/2026-11",
    open: async (page) => {
      await fromMenu(page, "Plus d’actions pour novembre", "Rouvrir");
      return page.getByRole("alertdialog");
    },
  },
];

const search = (page: Page) =>
  page.getByRole("combobox", { name: /^C’était quoi/ });

/** Add, over Plan (loaded at its own address it is a page from medium). */
async function addDialog(page: Page) {
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Add with 42,50 € typed, on its list (screen 2 at compact). */
async function addList(page: Page) {
  const dialog = await addDialog(page);
  if ((page.viewportSize()?.width ?? 0) < 600) {
    for (const key of ["4", "2", "Virgule", "5"]) {
      await dialog.getByRole("button", { name: key, exact: true }).click();
    }
    await dialog.getByRole("button", { name: "Suivant" }).click();
  } else {
    await dialog.getByRole("textbox", { name: /^Montant/ }).fill("42,50");
  }
  await expect(search(page)).toBeVisible();
  return dialog;
}

const ADD: Opening[] = [
  {
    name: "add-amount",
    url: "/plan",
    open: addDialog,
  },
  { name: "add-list", url: "/plan", open: addList },
  {
    name: "add-create",
    url: "/plan",
    open: async (page) => {
      const dialog = await addList(page);
      await search(page).fill("Boulangerie de la rue des Trois-Frères");
      await expect(button(dialog, "Ligne…")).toBeVisible();
      return dialog;
    },
  },
  {
    name: "add-emoji",
    url: "/plan",
    onSide: true,
    open: async (page) => {
      const dialog = await addList(page);
      await search(page).fill("Boulangerie");
      await button(dialog, /Émoji, Créer .*Boulangerie/).click();
      return page.getByRole("dialog", { name: "Émoji" });
    },
  },
  {
    name: "add-lines",
    url: "/plan",
    onSide: true,
    open: async (page) => {
      const dialog = await addList(page);
      await search(page).fill("Boulangerie");
      await button(dialog, "Ligne…").click();
      return page.getByRole("dialog", { name: "Toutes les lignes" });
    },
  },
];

const SETUP: Opening[] = [
  {
    name: "setup-account",
    url: "/setup/accounts",
    open: async (page) => {
      await page.locator('main button[aria-haspopup="dialog"]').first().click();
      return dialogOf(page);
    },
  },
  {
    name: "setup-loan",
    url: "/setup/accounts",
    open: async (page) => {
      await page.locator("#ajouter-loan").click();
      return dialogOf(page);
    },
  },
  {
    name: "setup-usual",
    url: "/setup/lines",
    open: async (page) => {
      await page.locator("[id^=habituelle-]").first().click();
      return dialogOf(page);
    },
  },
  {
    name: "setup-line",
    url: "/setup/lines",
    open: async (page) => {
      await button(page, "Autre ligne").click();
      return dialogOf(page);
    },
  },
];

// ---- the tests ----

test("the detector: a dialog cut on purpose fails", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/plan?panel=groups");
  const dialog = await newGroup(page);
  await expect(dialog).toBeVisible();
  await still(page);
  const title = dialog.getByRole("heading").first();
  const put = (text: string, css: string) =>
    title.evaluate(
      (el, [text, css]) => {
        el.textContent = text as string;
        (el as HTMLElement).style.cssText = css as string;
      },
      [text, css],
    );
  const LONG = longName("", "Nouveau groupe");
  const why = async () => (await cutsIn(dialog)).map((cut) => cut.text);
  // As it is, then with a title on two lines: nothing is cut.
  expect(await cutsIn(dialog)).toEqual([]);
  await put(`${LONG} ${LONG}`, "");
  expect(await cutsIn(dialog)).toEqual([]);
  // Ellipsized.
  await put(
    LONG,
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:40px",
  );
  expect(await why()).toEqual([LONG]);
  // Clamped to one line.
  await put(
    `${LONG} ${LONG}`,
    "display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;padding:0",
  );
  expect(await why()).toEqual([`${LONG} ${LONG}`.slice(0, 60)]);
  // On one line past the dialog's edge, and past a scroller's.
  await put(`${LONG} ${LONG}`, "white-space:nowrap");
  expect(await why()).toEqual([`${LONG} ${LONG}`.slice(0, 60)]);
  await put(LONG, "");
  await dialog.getByRole("button", { name: "Enregistrer" }).evaluate((el) => {
    el.style.cssText = "width:600px;max-width:none";
  });
  expect(await why()).toContain("Enregistrer");
  // A dialog taller than the window.
  await page.reload();
  const tall = await newGroup(page);
  await expect(tall).toBeVisible();
  await tall.evaluate((el) => {
    el.style.cssText = "max-height:none;height:1400px;top:0;bottom:auto";
  });
  await still(page);
  expect((await cutsIn(tall)).map((cut) => cut.by)).toContain("window");
});

// One lifecycle for every modal (RC18, WS-16, WC1): with focus Tabbed out
// of the dialog to the page's body, one Escape still closes it.
test("the month list and a dialog close on one Escape after Tab ×12", async ({
  page,
}) => {
  for (const [name, url, open] of [
    [
      "the month list",
      "/plan",
      async () => {
        await page
          .locator('.month-header [aria-haspopup="listbox"]')
          .first()
          .click();
      },
    ],
    [
      "a dialog",
      "/plan?panel=groups",
      async () => {
        await button(page, "Nouveau groupe").click();
      },
    ],
  ] as const) {
    await page.goto(url);
    await open();
    const dialog = dialogOf(page);
    await expect(dialog, name).toBeVisible();
    for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]"), name).toHaveCount(0);
  }
});

test.describe("no dialog cuts its text", () => {
  test.describe.configure({ timeout: 240_000 });

  test("a focused field isn't under the buttons", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(PHONE_200);
    for (const [url, open] of [
      ["/plan?panel=groups", newGroup],
      ["/accounts", (page: Page) => fromMenu(page, /^Ajouter$/, "Un compte")],
    ] as const) {
      await page.goto(url);
      const dialog = await open(page);
      await expect(dialog).toBeVisible();
      await still(page);
      const hidden = await dialog.evaluate((root) =>
        [...root.querySelectorAll<HTMLElement>("input, select, textarea")]
          .filter((el) => el.checkVisibility() && el.closest("dialog") === root)
          .flatMap((el) => {
            el.focus();
            const r = el.getBoundingClientRect();
            const at = document.elementFromPoint(
              r.left + r.width / 2,
              r.bottom - 2,
            );
            return at?.closest('button[type="submit"], [data-actions]') ||
              r.bottom > window.innerHeight ||
              at?.querySelector('button[type="submit"]')
              ? [el.id || el.getAttribute("aria-label") || el.outerHTML]
              : [];
          }),
      );
      expect.soft(hidden, `${url}: focused, under the buttons`).toEqual([]);
    }
  });

  test("any window height: one layout or the other, never both in turn", async ({
    page,
  }) => {
    // The dialog measures itself to choose (useShortDialog): a choice that
    // changed what it measures would loop, and React would drop the page.
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const chosen = ["instalments", "group-new", "line-delete", "add-list"];
    for (const { name, url, open } of [...PLAN, ...ADD]) {
      if (!chosen.includes(name)) continue;
      await page.setViewportSize(PHONE);
      await page.goto(url);
      await expect(page.getByText("Chargement…")).toHaveCount(0);
      const dialog = await open(page);
      for (const width of [375, 360, 195]) {
        for (let height = 480; height >= 224; height -= 16) {
          await page.setViewportSize({ width, height });
          await still(page);
          const at = `${name} at ${width} × ${height}`;
          await expect(dialog, at).toBeVisible();
          if (height % 64 === 0) {
            expect.soft(await cutsIn(dialog), at).toEqual([]);
          }
        }
      }
    }
    expect(errors).toEqual([]);
  });

  test("Accueil's", async ({ page }) => {
    await sweep(page, HOME);
  });

  test("Plan's", async ({ page }) => {
    await sweep(page, PLAN);
  });

  test("Plan's: leaving a changed line", async ({ page }) => {
    await sweep(page, [
      {
        name: "leave",
        url: linePage(lines.cadeaux),
        open: async (page) => {
          await button(page, "Plus d’options").click();
          await page
            .getByLabel("Nom", { exact: true })
            .first()
            .fill("Autre nom");
          await button(page, /Retour au plan|Fermer/).click();
          return page.getByRole("alertdialog");
        },
      },
    ]);
  });

  test("Activité's", async ({ page }) => {
    await sweep(page, ACTIVITY);
  });

  test("Comptes'", async ({ page, account }) => {
    await sweep(page, ACCOUNTS);
    const today = "2026-12-10" as IsoDate;
    for (const command of [
      { type: "pot.archive", id: pots.epargneGenerale },
      { type: "account.archive", id: accounts.especes },
    ] as const) {
      await runOnRelay(account.pocketId, command, today);
    }
    await sweep(page, [
      {
        name: "archived",
        url: "/accounts",
        open: async (page) => {
          await button(page, "Comptes archivés").click();
          return page.getByRole("dialog", { name: "Comptes archivés" });
        },
      },
    ]);
  });

  test("Réglages'", async ({ page, account }) => {
    // A phone with a long name, caught up: the devices' dialogs, and each
    // step of turning sync off.
    const db = await fileDb();
    await db.insert(schema.devices).values({
      pocketId: account.pocketId as never,
      userId: account.userId as never,
      platform: "android",
      label: longName("", "Pixel 7 Pro"),
      publicKey: randomBytes(32),
      pulledSeq: 1_000_000,
    });
    await sweep(page, SETTINGS);
  });

  test("the close's", async ({ page }) => {
    await sweep(page, CLOSE);
  });

  test("Add's", async ({ page }) => {
    await sweep(page, ADD);
  });

  test.describe("Premiers pas'", () => {
    // Not finished yet: its steps open.
    test.use({
      seed: {
        ...longWorld,
        settings: { ...longWorld.settings, setupDoneAt: null },
      },
    });

    test("its sheets", async ({ page }) => {
      await sweep(page, SETUP);
    });
  });
});
