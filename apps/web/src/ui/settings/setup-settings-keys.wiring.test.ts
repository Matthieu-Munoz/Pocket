// Premiers pas, Réglages and the pages of a browser without its key, in
// Chromium with the app's CSS: what each change plays, what it never moves,
// and that a word or a code is gone from the page with the frame it leaves.
import type { Page } from "@playwright/test";
import { ERROR_MESSAGES } from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { storeDouble } from "@/keys/store-double.testing";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

const entry = `
  import { createElement as h, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { exampleIds, exampleWorld as W } from "@pocket/shared/fixtures/example-world";
  import { AccountList } from "@/app/setup/steps/accounts-step";
  import { GroupsStep } from "@/app/setup/steps/groups-step";
  import { StartDayStep } from "@/app/setup/steps/start-day-step";
  import { StepButtons } from "@/app/setup/steps/step-frame";
  import { SetupVisit, useStepMotion } from "@/app/setup/step-motion";
  import { DevicesSection } from "@/keys/devices-section";
  import { FirstSync, UnlockPage } from "@/keys/unlock";
  import { LocalStoreProvider } from "@/local";
  import { MonthsStore } from "@/ui/close/months-store";
  import { SetupProgress } from "@/ui/plan/setup-progress";
  import { ownChange } from "@/ui/pocket/own-change";
  import { DeleteAccountDialog } from "@/ui/settings/delete-account-dialog";
  import { SettingsScreen } from "@/ui/settings/settings-screen";
  import { settingsAccounts } from "@/ui/settings/settings-view";
  import { StartDayDialog } from "@/ui/settings/start-day-dialog";
  import { SnackbarProvider } from "@/ui/system/snackbar";

  const query = new URLSearchParams(location.search);
  const set = (name, fn) => { window[name] = (v) => flushSync(() => fn(v)); };
  const ID = (n) => "01938a6e-7c1a-7d3e-9f00-12345678900" + n;
  const KEY = "A".repeat(42) + "Q";
  const at = "2026-12-10T10:00:00.000Z";
  const device = (n) => ({ id: ID(n), platform: "android", label: "Pixel " + n, publicKey: KEY,
    appVersion: null, createdAt: at, lastSeenAt: at, revokedAt: null });
  let devices = [device(1), device(2), device(3)];
  const user = { id: ID(9), name: "Camille", email: "camille@example.fr", pictureUrl: null };
  // An answer held back ("me", "session") until the test lets it go.
  const held = {};
  window.hold = (name) => { held[name] = Promise.withResolvers(); };
  window.release = (name) => { held[name].resolve(); delete held[name]; };
  for (const name of (query.get("hold") ?? "").split(",")) if (name) window.hold(name);
  window.fetch = async (url, init = {}) => {
    const path = String(url);
    const method = init.method ?? "GET";
    await held[path.split("/").at(-1)]?.promise;
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path.endsWith("/api/auth/session")) return json({ client: "web", user, deviceId: ID(1), expiresAt: "2027-01-01T00:00:00.000Z" });
    if (path.endsWith("/api/auth/logout")) return json({ ok: true });
    if (path.endsWith("/api/me/delete")) return json({ ok: true });
    if (path.endsWith("/api/me")) return json({ user, pocket: { id: ID(8), syncMode: "cloud", homeDevice: null, keyEpoch: 1, pendingKeyEpoch: null }, deviceId: ID(1), devices });
    if (path.includes("/api/devices/") && method === "DELETE") { devices = devices.filter((d) => !path.endsWith(d.id)); return json({ ok: true }); }
    if (path.endsWith("/api/pairings")) return json({ id: ID(7), expiresAt: new Date(Date.now() + Number(query.get("expires") ?? 300_000)).toISOString() });
    if (path.includes("/api/pairings/")) return json({ status: "waiting" });
    return json({ error: { code: "not_found", message: path } }, 404);
  };

  // Two pages Next keeps mounted: only one is drawn at a time.
  function Step({ step, ready }) {
    const motion = useStepMotion(step, ready);
    if (!ready) return h("p", { id: "skeleton" }, "Attente");
    return h("div", { ref: motion.page, id: "page" },
      h("div", { ref: motion.progress }, h(SetupProgress, { current: step + 1, total: 6 })),
      h("div", { ref: motion.body, id: "body" }, h("h1", null, "Étape " + step), h("p", null, "Aide")));
  }
  function Steps() {
    const [step, setStep] = useState(1);
    const [ready, setReady] = useState(query.has("ready"));
    const [open, setOpen] = useState(true);
    const [, again] = useState(0);
    set("go", setStep); set("ready", setReady); set("visit", setOpen); set("again", again);
    return open ? h("div", null, h(SetupVisit), h(Step, { key: step, step, ready })) : h("p", null, "Accueil");
  }
  function Accounts() {
    const [rows, setRows] = useState([W.accounts[0]]);
    set("sync", (n) => setRows(W.accounts.slice(0, n)));
    window.save = (n) => ownChange(async () => flushSync(() => setRows(W.accounts.slice(0, n))));
    return h("div", null, h(AccountList, { accounts: rows, defaultAccountId: null, onEdit() {} }), h("p", { id: "under" }, "Dessous"));
  }
  const bundle = { today: "2026-12-10", current: "2026-12", rules: W.rules, accounts: [], pots: [], groups: W.groups, lines: [], overrides: [], defaultAccountId: null };
  function Missing() {
    return h("div", null, h("div", { id: "above", style: { height: 20 } }),
      h(StepButtons, { step: "accounts", busy: null, onContinue() {}, missing: "Ajouter un compte" }), h("p", { id: "under" }, "Dessous"));
  }
  const settings = { today: W.today, rules: W.rules, setupDone: true, restartUntil: null,
    defaultAccountId: exampleIds.accounts.compteCourant, accounts: settingsAccounts(W.accounts), footer: "Pocket 1.0.0, synchronisé à 14 h 32" };
  const states = {
    full: settings,
    unfinished: { ...settings, setupDone: false },
    restart: { ...settings, restartUntil: "2027-01-04" },
  };
  function Settings() {
    const [data, setData] = useState(null);
    set("load", (state = "full") => setData(states[state]));
    return h(SettingsScreen, {
      data, version: "1.0.0",
      discover: { title: "Découvrir Pocket", detail: "Le tour, et tout ce que Pocket sait faire" },
    });
  }
  /** The page left, then opened again: only what the browser keeps is left. */
  function Visits() {
    const [visit, setVisit] = useState(0);
    set("leave", () => setVisit(-1)); set("open", () => setVisit((n) => n + 2));
    return visit < 0 ? h("p", null, "Accueil") : h(Settings, { key: visit });
  }
  function StartDay() {
    const [open, setOpen] = useState(false);
    set("open", setOpen);
    return h(StartDayDialog, { open, rules: W.rules, today: W.today, onClose: () => setOpen(false) });
  }
  function Delete() {
    const [open, setOpen] = useState(false);
    set("open", setOpen);
    return h(DeleteAccountDialog, { open, onClose: () => setOpen(false) });
  }
  const view = {
    steps: () => h(Steps),
    accounts: () => h(Accounts),
    groups: () => h(GroupsStep, bundle),
    day: () => h(StartDayStep, { today: "2026-12-10", startDay: 5 }),
    missing: () => h(Missing),
    settings: () => h(Visits),
    start: () => h(StartDay),
    delete: () => h(Delete),
    devices: () => h("div", null, h(DevicesSection), h("p", { id: "under" }, "Dessous")),
    unlock: () => h(UnlockPage, { route: "pair", me: null, onUnlocked() {}, onKey: async () => {} }),
    first: () => h(FirstSync, { progress: 0.42 }),
  }[query.get("mode")];
  // What plays the rows is fetched apart: here before the first change.
  await import("@/ui/system/row-fades-run");
  // With "store": open and settled, for what asks it (the unsent changes).
  const settled = query.has("store");
  if (settled) window.store({ phase: "ready", sync: { state: "idle", lastSyncedAt: at, lastPulledAt: at, pulled: true, quarantine: 0, unsent: 0, error: null, progress: null } });
  createRoot(document.getElementById("root")).render(
    h(LocalStoreProvider, { pocketId: settled ? ID(8) : null, deviceId: settled ? ID(1) : null, pinnedToday: "2026-12-10" },
      h(MonthsStore, null, h(SnackbarProvider, null, h("div", { id: "app" }, view())))));
`;

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "setup-settings-keys",
    entry,
    sources: [
      ...["accounts", "groups", "start-day"].map(
        (f) => `src/app/setup/steps/${f}-step.tsx`,
      ),
      "src/app/setup/steps/step-frame.tsx",
      "src/keys/devices-section.tsx",
      "src/keys/qr-code.tsx",
      "src/keys/unlock.tsx",
      "src/keys/words-panel.tsx",
      "src/ui/plan/setup-progress.tsx",
      ...[
        "account-actions",
        "delete-account-dialog",
        "sign-out-dialog",
        "bone",
        "export-section",
      ].map((f) => `src/ui/settings/${f}.tsx`),
      ...["list-row", "settings-screen", "start-day-dialog"].map(
        (f) => `src/ui/settings/${f}.tsx`,
      ),
      "src/ui/settings/settings-view.ts",
      ...[
        ...["button", "checkbox", "dialog", "dialog-select", "disclosure"],
        ...["field-frame", "icon", "icon-button", "menu", "radio-group"],
        ...["reveal", "row-fades", "select", "text-field", "top-app-bar"],
      ].map((f) => `src/ui/system/${f}.tsx`),
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at(mode: string, { width = 390, reduced = false } = {}) {
  await page?.close();
  page = await harness.open(`mode=${mode}`, width, storeDouble);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  return page;
}

type Shot = {
  /** Where what follows the list (`#under`) is. */
  under: number | null;
  /** The properties playing on it or in it, by element id or tag. */
  plays: string[];
  top: number | null;
  height: number | null;
  opacity: string | null;
};

/** Runs `code`, then reads `selector` in the same task, before any frame. */
function act(p: Page, code: string, selector: string): Promise<Shot> {
  return p.evaluate(
    async ({ code, selector }) => {
      new Function(`return (${code})`)();
      await new Promise((done) => queueMicrotask(() => done(null)));
      const el = document.querySelector(selector);
      const box = el?.getBoundingClientRect();
      const plays = (el?.getAnimations({ subtree: true }) ?? []).flatMap((a) =>
        a instanceof CSSTransition
          ? [a.transitionProperty]
          : a.effect instanceof KeyframeEffect
            ? a.effect
                .getKeyframes()
                .flatMap((k) => Object.keys(k))
                .filter(
                  (k) =>
                    ![
                      "offset",
                      "computedOffset",
                      "easing",
                      "composite",
                    ].includes(k),
                )
            : [],
      );
      return {
        plays: [...new Set(plays)].sort(),
        top: box?.top ?? null,
        under:
          document.querySelector("#under")?.getBoundingClientRect().top ?? null,
        height: box?.height ?? null,
        opacity: el ? getComputedStyle(el).opacity : null,
      };
    },
    { code, selector },
  );
}

const rest = (p: Page) =>
  p.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState === "finished" || a.playState === "idle"),
  );
const top = (p: Page, selector: string) =>
  p.locator(selector).evaluate((el) => el.getBoundingClientRect().top);

describe("Premiers pas, step to step (WB4, WB38, WR12)", () => {
  it("the first step arrives once it is read, not its skeleton; a render replays nothing", async () => {
    const p = await at("steps");
    expect((await act(p, "null", "#app")).plays).toEqual([]);
    const shown = await act(p, "ready(true)", "#page");
    expect(shown.plays).toContain("opacity");
    await rest(p);
    expect(await p.locator(".pocket-arrive").count()).toBe(0);
    expect((await act(p, "again(1)", "#page")).plays).toEqual([]);
  });

  it("the next one slides in from the end, Retour from the start, the highlighter with it", async () => {
    const p = await at("steps");
    await p.evaluate("ready(true)");
    await rest(p);
    const from = (selector: string) =>
      p.evaluate((selector) => {
        const el = document.querySelector(selector);
        return Number.parseFloat(el ? getComputedStyle(el).translate : "NaN");
      }, selector);
    expect((await act(p, "go(2)", "#body")).plays).toEqual([
      "opacity",
      "translate",
    ]);
    const ahead = await p.evaluate(async () => {
      const app = window as unknown as { go: (n: number) => void };
      app.go(3);
      const x = (el: Element | null | undefined) =>
        Number.parseFloat(el ? getComputedStyle(el).translate : "NaN");
      const read = () => ({
        body: x(document.querySelector("#body")),
        mark: x(document.querySelector("#page .bg-highlight")),
      });
      const forward = read();
      app.go(2);
      return { forward, back: read() };
    });
    expect(ahead.forward.body).toBe(30);
    expect(ahead.forward.mark).toBeLessThan(-40);
    expect(ahead.back.body).toBe(-30);
    expect(ahead.back.mark).toBeGreaterThan(40);
    await rest(p);
    expect(await from("#body")).toBeNaN();
  });

  it("setup left and opened again arrives again", async () => {
    const p = await at("steps");
    await p.evaluate("ready(true)");
    await rest(p);
    await p.evaluate("visit(false)");
    await act(p, "visit(true)", "#page");
    expect(await p.locator(".pocket-arrive").count()).toBeGreaterThan(1);
  });

  it("reduced motion: only fades and colours", async () => {
    const p = await at("steps", { reduced: true });
    await p.evaluate("ready(true)");
    await rest(p);
    expect((await act(p, "go(2)", "#page")).plays).toEqual([
      "backgroundColor",
      "opacity",
    ]);
  });
});

describe("rows in setup's lists (WB16, WR32)", () => {
  it("an account saved here opens; the loans' section comes as one", async () => {
    const p = await at("accounts");
    const was = await top(p, "#under");
    const added = await act(p, "save(2)", "#app");
    expect(added.plays).toContain("height");
    // Read as it starts: a later look finds it further on when the Mac is slow.
    expect(added.under).toBeLessThan(was + 10);
    await rest(p);
    expect(await top(p, "#under")).toBeGreaterThan(was + 60);
  });

  it("one that a sync brings fades in, its place taken at once", async () => {
    const p = await at("accounts");
    expect((await act(p, "sync(2)", "#app")).plays).toEqual(["opacity"]);
  });

  it("reduced motion: it fades", async () => {
    const p = await at("accounts", { reduced: true });
    expect((await act(p, "save(2)", "#app")).plays).toEqual(["opacity"]);
  });

  it("a new group, kept until Continuer, opens too", async () => {
    const p = await at("groups");
    await p.getByRole("button", { name: "Nouveau groupe" }).click();
    await p.getByLabel("Nom").fill("Vélo");
    const opened = p.evaluate(
      () =>
        new Promise<boolean>((done) => {
          const look = () =>
            document
              .getAnimations()
              .some((a) => a.id === "row-open" || a.id === "row-in")
              ? done(true)
              : requestAnimationFrame(look);
          look();
        }),
    );
    await p.getByRole("button", { name: "Enregistrer" }).click();
    expect(await opened).toBe(true);
    await p.getByRole("button", { name: /^Vélo/ }).waitFor();
  });
});

describe("what depends on a choice (WB15, WB37)", () => {
  it("setup's day opens its height, and closes it", async () => {
    const p = await at("day");
    const press = `document.querySelectorAll("[type=radio]")[2].click()`;
    expect((await act(p, press, "#app")).plays).toContain("grid-template-rows");
    await p.getByRole("combobox", { name: "Un autre jour" }).waitFor();
    await rest(p);
    const back = await act(
      p,
      `document.querySelectorAll("[type=radio]")[0].click()`,
      ".m-reveal",
    );
    expect(back.plays).toContain("grid-template-rows");
    await expect
      .poll(() => p.getByRole("combobox").count(), { timeout: 5_000 })
      .toBe(0);
  });

  it("Réglages' form opens on the stored day at rest, whatever was left in it", async () => {
    const p = await at("start");
    await p.evaluate("open(true)");
    await p.getByRole("radio", { name: "Un autre jour" }).click();
    await p.getByRole("combobox").waitFor();
    await p.getByRole("button", { name: "Annuler" }).first().click();
    await rest(p);
    const again = await act(p, "open(true)", "dialog");
    expect(again.plays).not.toContain("grid-template-rows");
    expect(await p.getByRole("combobox").count()).toBe(0);
  });

  it("Réglages' form opens the room of a longer sentence, its buttons with it", async () => {
    const p = await at("start");
    await p.evaluate("open(true)");
    await rest(p);
    const buttons = "dialog [type=submit]";
    const was = await top(p, buttons);
    const press = `document.querySelectorAll("dialog [type=radio]")[0].click()`;
    const first = await act(p, press, buttons);
    expect(Math.abs((first.top ?? 0) - was)).toBeLessThan(1);
    await rest(p);
    expect(Math.abs((await top(p, buttons)) - was)).toBeGreaterThan(6);
    const calm = await at("start", { reduced: true });
    await calm.evaluate("open(true)");
    await rest(calm);
    expect((await act(calm, press, "dialog")).plays).not.toContain("height");
  });

  it("what is missing above Continuer opens with its gap, not before", async () => {
    const p = await at("missing");
    const was = await top(p, "#under");
    const told = await act(
      p,
      `[...document.querySelectorAll("button")].at(-1).click()`,
      "#under",
    );
    expect((told.top ?? 0) - was).toBeLessThan(1);
    await rest(p);
    // The box, its 8px and the column's 16px, as at rest before.
    const box = await p.getByRole("alert").boundingBox();
    expect((await top(p, "#under")) - was).toBeCloseTo(
      (box?.height ?? 0) + 24,
      0,
    );
  });
});

/** Where each title and row of _Compte Google_ stands, and the page's end. */
const places = (p: Page) =>
  p.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("h2, section button, a[href]")]
        .filter((el) => el.checkVisibility())
        .filter(
          (el) =>
            el.tagName === "H2" ||
            /déconnecter|Supprimer mon|Confidentialité/.test(
              el.textContent ?? "",
            ),
        )
        .map((el) => [
          // Without its icon's name.
          el.textContent?.replace(/^[a-z_]+/, ""),
          Math.round(el.getBoundingClientRect().top * 100) / 100,
        ]),
    ),
  );

const KEPT = "pocket.settings.rows";
const kept = (p: Page) =>
  p.evaluate((item) => window.localStorage.getItem(item), KEPT);

/** Réglages seen whole once, left, and opened again with nothing answered. */
async function secondVisit(
  state: string,
  width: number,
  { zoom = false } = {},
) {
  const p = await at("settings&store", { width });
  if (zoom) await p.addStyleTag({ content: ":root { font-size: 200% }" });
  await p.getByText("Pixel 3", { exact: true }).waitFor();
  await p.evaluate(`load("${state}")`);
  await rest(p);
  await p.evaluate(`leave(); hold("me"); hold("session"); open()`);
  await p.getByRole("heading", { name: "Appareils" }).waitFor();
  return p;
}

describe("Réglages while the store and the server answer (WR32, 4c8e2f1e)", () => {
  it.each([
    ["full", 390, "100%"],
    ["full", 1280, "100%"],
    ["unfinished", 390, "100%"],
    ["unfinished", 1280, "100%"],
    ["restart", 390, "100%"],
    ["restart", 1280, "100%"],
    ["full", 195, "100%"],
    ["restart", 195, "100%"],
    ["full", 390, "200%"],
    ["restart", 390, "200%"],
  ] as const)(
    "nothing moves: %s at %i, root font at %s",
    async (state, width, font) => {
      const p = await secondVisit(state, width, { zoom: font === "200%" });
      const waiting = await places(p);
      expect(Object.keys(waiting).length).toBeGreaterThan(8);
      // Each answer on its own: what it moves is its own.
      await p.evaluate(`load("${state}")`);
      const loaded = await places(p);
      await p.evaluate(`release("session")`);
      await p.getByText("camille@example.fr").waitFor();
      const named = await places(p);
      await p.evaluate(`release("me")`);
      await p.getByText("Pixel 3", { exact: true }).waitFor();
      await rest(p);
      const whole = await places(p);
      expect(loaded, "the store's rows").toEqual(waiting);
      expect(named, "the account").toEqual(waiting);
      expect(whole, "the devices").toEqual(waiting);
      await p.getByRole("combobox", { name: "Compte par défaut" }).waitFor();
    },
  );

  it("never seen here: two Budget rows and one device wait", async () => {
    const p = await at("settings&store&hold=me,session");
    const bones = (section: string) =>
      p
        .locator("section", { has: p.getByRole("heading", { name: section }) })
        .locator("[data-skeleton] > *")
        .count();
    expect(await bones("Budget")).toBe(2);
    expect(await bones("Appareils")).toBe(1);
    expect(await kept(p)).toBeNull();
  });

  it("keeps a count and the rows' names, no more", async () => {
    const p = await secondVisit("restart", 390);
    expect(JSON.parse((await kept(p)) ?? "")).toEqual({
      devices: 3,
      budget: ["startDay", "account", "restart"],
    });
  });

  it("what isn't readable any more counts as never seen", async () => {
    const p = await secondVisit("full", 390);
    for (const raw of ["{", "null", "[]", `{"devices":"3","budget":["x",1]}`]) {
      await p.evaluate(
        ([item, value]) => window.localStorage.setItem(item, value),
        [KEPT, raw] as const,
      );
      await p.evaluate("leave(); open()");
      expect(
        await p.locator("#appareils [data-skeleton] > *").count(),
        raw,
      ).toBe(1);
    }
  });

  it("a browser that isn't remembered keeps it for the tab, and lets go of one it had", async () => {
    const p = await secondVisit("restart", 390);
    expect(await kept(p)).not.toBeNull();
    await p.evaluate(`release("me"); release("session"); leave()`);
    await p.evaluate(() =>
      window.localStorage.setItem(
        "pocket.keys.forgetful.01938a6e-7c1a-7d3e-9f00-123456789008",
        "1",
      ),
    );
    await p.evaluate(`open()`);
    await p.getByText("Pixel 3", { exact: true }).waitFor();
    await p.evaluate(`load("restart")`);
    expect(await kept(p)).toBeNull();
    const tab = await p.evaluate(
      (item) => window.sessionStorage.getItem(item),
      KEPT,
    );
    expect(JSON.parse(tab ?? "")).toEqual({
      devices: 3,
      budget: ["startDay", "account", "restart"],
    });
    // Still what the next visit in this tab waits with.
    await p.evaluate(`leave(); hold("me"); open()`);
    expect(await p.locator("#appareils [data-skeleton] > *").count()).toBe(3);
  });

  it("signing out takes it away", async () => {
    const p = await secondVisit("full", 390);
    await p.evaluate(`release("me"); release("session")`);
    expect(await kept(p)).not.toBeNull();
    await p
      .getByRole("button", { name: "Se déconnecter", exact: true })
      .click();
    await p
      .getByRole("alertdialog")
      .getByRole("button", { name: "Se déconnecter" })
      .click();
    await p.waitForURL("**/connexion");
    expect(await kept(p)).toBeNull();
  });

  it.each([
    ["Garder", false],
    ["Supprimer", true],
  ])(
    "the account deleted, %s: gone is %s, as this browser's data",
    async (answer, gone) => {
      const p = await secondVisit("full", 390);
      await p.evaluate(`release("me"); release("session")`);
      await p.getByRole("button", { name: "Supprimer mon compte" }).click();
      await p.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
      await p.getByRole("button", { name: "Supprimer", exact: true }).click();
      await p.getByRole("button", { name: "Garder" }).waitFor();
      await p.getByRole("button", { name: answer, exact: true }).last().click();
      await p.waitForURL("**/connexion");
      expect((await kept(p)) === null).toBe(gone);
    },
  );
});

describe("Supprimer mon compte (WB32)", () => {
  it("the first question leaves as the next one comes, and keeps its words", async () => {
    const p = await at("delete");
    await p.addStyleTag({ content: ":root { --duration-exit: 1.5s }" });
    await p.evaluate("open(true)");
    await p.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
    await p.getByRole("button", { name: "Supprimer" }).click();
    await p.getByRole("button", { name: "Garder" }).waitFor();
    const [first, next] = await p.evaluate(() =>
      [...document.querySelectorAll("dialog")].map((d) => ({
        open: d.open,
        inert: d.inert,
        title: d.querySelector("h1")?.textContent,
        focus: d.contains(document.activeElement),
      })),
    );
    expect(first).toMatchObject({ open: false, inert: true, focus: false });
    expect(first?.title).toMatch(/^Supprimer ton compte/);
    expect(next).toMatchObject({ open: true, inert: false, focus: true });
  });
});

describe("Appareils (WB20, WB41)", () => {
  it("one removed here closes, and the focus stays in the list", async () => {
    const p = await at("devices");
    await p.getByRole("button", { name: /Pixel 2/ }).click();
    await p.getByRole("menuitem", { name: "Retirer cet appareil" }).click();
    const closing = p.evaluate(
      () =>
        new Promise<string | null>((done) => {
          const look = () => {
            const copy = document.querySelector("[data-row-out]");
            if (copy)
              done(
                `${copy.getAttribute("aria-hidden")} ${copy.getAnimations()[0]?.id}`,
              );
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
    await p.getByRole("button", { name: "Retirer", exact: true }).click();
    expect(await closing).toBe("true row-close");
    await expect
      .poll(() => p.evaluate(() => document.activeElement?.tagName))
      .toBe("BUTTON");
  });

  it.each([
    ["epoch_stale", /^La clé de ton budget a changé sur un autre appareil/],
    ["key_unconfirmed", ERROR_MESSAGES.key_unconfirmed],
  ])(
    "a lost one, and Pocket answers %s to the sync before: it stays, and that is said",
    async (error, said) => {
      const p = await at("devices&store=1");
      await p.evaluate(`window.synced = () => store({ phase: "ready", sync: {
        state: "error", lastSyncedAt: null, lastPulledAt: null, pulled: true,
        quarantine: 0, unsent: 1, error: "${error}", progress: null } })`);
      await p.getByRole("button", { name: /Pixel 2/ }).click();
      await p.getByRole("menuitem", { name: "Retirer cet appareil" }).click();
      await p.getByRole("checkbox", { name: "Il a été perdu ou volé" }).check();
      await p.getByRole("button", { name: "Retirer", exact: true }).click();
      await p.getByText(said).waitFor();
      expect(await p.getByRole("button", { name: /Pixel 2/ }).count()).toBe(1);
    },
  );
});

describe("a browser without its key (WB14, WB27, WB41, WR30)", () => {
  it("covers at once: the page is opaque from its first frame, its words fade in", async () => {
    const p = await at("unlock");
    const layer = p.locator(".fixed").first();
    expect(await layer.evaluate((el) => getComputedStyle(el).opacity)).toBe(
      "1",
    );
    expect(await layer.evaluate((el) => el.getAnimations().length)).toBe(0);
  });

  it("the code is gone with its panel, and the 12 words with theirs, no copy kept", async () => {
    const p = await at("unlock");
    const code = p.locator("[aria-live] svg path");
    await code.waitFor();
    const d = await code.getAttribute("d");
    // Every frame from the press: once the words' fields are there, no code.
    const watch = (gone: string, come: string) =>
      p.evaluate(
        ({ gone, come }) =>
          new Promise<{ both: number; opacity: string }>((done) => {
            let both = 0;
            new MutationObserver((_, self) => {
              if (!document.querySelector(come)) return;
              if (document.querySelector(gone)) both += 1;
              self.disconnect();
              const main = document.querySelector("main > *");
              done({
                both,
                opacity: main ? getComputedStyle(main).opacity : "",
              });
            }).observe(document.body, { childList: true, subtree: true });
          }),
        { gone, come },
      );
    const opened = watch("[aria-live] svg path", "form input");
    await p.getByRole("button", { name: "Je n’ai pas mon téléphone" }).click();
    expect((await opened).both).toBe(0);
    expect(Number((await opened).opacity)).toBeLessThan(1);
    expect(await p.content()).not.toContain(d ?? "no code");
    expect(await p.evaluate(() => document.activeElement?.tagName)).toBe(
      "MAIN",
    );
    await rest(p);
    await p.getByLabel("Mot n° 1", { exact: true }).fill("abeille");
    const left = watch("form input", "ol li");
    await p.getByRole("button", { name: "Retour" }).click();
    expect((await left).both).toBe(0);
  });

  it("a rejected word is gone as its corrected field is left", async () => {
    const p = await at("unlock");
    await p.getByRole("button", { name: "Je n’ai pas mon téléphone" }).click();
    const field = p.getByLabel("Mot n° 1", { exact: true });
    await field.fill("zzzz");
    await field.press("Enter");
    await p.getByText("« zzzz »").waitFor();
    await rest(p);
    await field.fill("abeille");
    const left = await field.evaluate(async (el) => {
      (el as HTMLInputElement).blur();
      await new Promise((done) => queueMicrotask(() => done(null)));
      return document.body.textContent?.includes("zzzz");
    });
    expect(left).toBe(false);
  });

  it("an expired code is gone at once, only what replaces it fades in", async () => {
    const p = await at("unlock&expires=1500");
    await p.locator("[aria-live] svg path").waitFor();
    const seen = await p.evaluate(
      () =>
        new Promise<{ code: number; opacity: number }>((done) => {
          new MutationObserver((_, self) => {
            const renew = [...document.querySelectorAll("button")].find((b) =>
              /nouveau code/i.test(b.textContent ?? ""),
            );
            if (!renew) return;
            self.disconnect();
            const square = document.querySelector("main .min-h-64 > *");
            done({
              code: document.querySelectorAll("[aria-live] svg path").length,
              opacity: square ? Number(getComputedStyle(square).opacity) : 1,
            });
          }).observe(document.body, { childList: true, subtree: true });
        }),
    );
    expect(seen.code).toBe(0);
    expect(seen.opacity).toBeLessThan(1);
  });

  it("the first sync covers at once; its bar moves without changing size", async () => {
    const p = await at("first");
    const bar = p.locator("[role=progressbar] > div");
    const [track, fill] = await bar.evaluate((el) => [
      el.parentElement?.getBoundingClientRect().toJSON(),
      el.getBoundingClientRect().toJSON(),
    ]);
    expect(fill.width).toBe(track.width);
    expect(fill.right - track.left).toBeCloseTo(track.width * 0.42, 0);
    expect(
      await p
        .locator(".m-fade")
        .first()
        .evaluate((el) => getComputedStyle(el).opacity),
    ).toBe("1");
  });
});
