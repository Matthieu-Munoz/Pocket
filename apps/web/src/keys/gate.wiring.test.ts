// The keys' gate in Chromium, with the app's CSS and the real pairing: how
// the first sync's cover leaves, and that a lock never waits for it. Only
// the tab's store is a double: the test says what it holds.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";
import { storeDouble } from "./store-double.testing";

const entry = `
  import { createElement as h } from "react";
  import { createRoot } from "react-dom/client";
  import { approvePairing, bytesToBase64url, encodePairingAnswer, webCryptoProvider } from "@pocket/shared";
  import { KeyGate } from "@/keys/gate";
  import { saveRotation } from "@/keys/rotation";
  import { phraseVault } from "@/keys/vault";
  import { LocalStoreHost } from "@/local/react";
  import { SnackbarProvider } from "@/ui/system/snackbar";

  const ID = (n) => "01938a6e-7c1a-7d3e-9f00-12345678900" + n;
  const at = "2026-12-10T10:00:00.000Z";
  const crypto_ = webCryptoProvider(crypto);
  const sync = { state: "syncing", lastSyncedAt: null, lastPulledAt: null, pulled: false, quarantine: 0, unsent: 0, error: null, progress: 0.42 };
  window.pulling = sync;
  window.pulled = { ...sync, state: "idle", pulled: true, lastPulledAt: at, progress: null };
  const device = { id: ID(1), platform: "web", label: "Chrome", publicKey: "A".repeat(42) + "Q", appVersion: null, createdAt: at, lastSeenAt: at, revokedAt: null };
  const user = { id: ID(9), name: "Camille", email: "camille@example.fr", pictureUrl: null };
  window.fetch = async (url) => {
    const path = String(url);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path.endsWith("/api/keys/rotate")) {
      window.commits = (window.commits ?? 0) + 1;
      return json({ error: { code: "internal", message: "" } }, 503);
    }
    if (path.endsWith("/api/health")) {
      if (window.health === "none") throw new TypeError("offline");
      return json({ ok: true });
    }
    if (path.endsWith("/api/me") && window.meFails) {
      window.meAsked = (window.meAsked ?? 0) + 1;
      if (window.meFails-- > 0) throw new TypeError("offline");
    }
    if (path.endsWith("/api/me")) window.meRead = (window.meRead ?? 0) + 1;
    if (path.endsWith("/api/me")) return json({ user, pocket: { id: ID(8), syncMode: "cloud", homeDevice: null, keyEpoch: window.epoch ?? 2, pendingKeyEpoch: null }, deviceId: ID(1), devices: [device, { ...device, id: ID(2) }] });
    if (path.endsWith("/api/pairings")) return json({ id: ID(7), expiresAt: new Date(Date.now() + 300_000).toISOString() });
    if (path.includes("/api/pairings/")) {
      // The phone's side, from the code on the page.
      const qr = document.querySelector("[data-pairing-code]")?.dataset.pairingCode;
      if (!qr || !window.approve) return json({ status: "waiting", expiresAt: new Date(Date.now() + 300_000).toISOString() });
      const answer = await approvePairing(crypto_, qr, { dataKey: new Uint8Array(32).fill(7), epoch: 2, roster: [] });
      return json({ status: "approved", payload: bytesToBase64url(encodePairingAnswer(answer)) });
    }
    return json({ error: { code: "not_found", message: path } }, 404);
  };
  const asked = new URLSearchParams(location.search);
  if (asked.has("words")) {
    const words = Array.from({ length: 12 }, (_, i) => "mot" + i);
    await phraseVault().keep(ID(8), words, { remember: true, noted: true });
  }
  if (asked.has("rotation"))
    await saveRotation(ID(8), { pocketId: ID(8), epoch: 3, dataKey: new Uint8Array(32).fill(9), step: "commit", uploaded: 0, newWords: asked.has("words") ? [] : null });
  createRoot(document.getElementById("root")).render(
    h("div", null, h(LocalStoreHost, null, h(SnackbarProvider, null,
      h(KeyGate, { known: { pocketId: ID(8), deviceId: ID(1) }, devKey: null, pinnedToday: "2026-12-10", testDoor: true, legacyOwner: false },
        h("p", { id: "budget" }, "Reste à dépenser"))))));
`;

let harness: BrowserHarness;
let page: Page;

beforeAll(async () => {
  harness = await browserHarness({
    name: "keys-gate",
    entry,
    sources: [
      "src/keys/gate.tsx",
      "src/keys/unlock.tsx",
      "src/keys/qr-code.tsx",
      "src/ui/system/button.tsx",
      "src/ui/system/checkbox.tsx",
      "src/ui/system/reveal.tsx",
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

const cover = "div:has(> div > [role=progressbar])";

/** Paired by a phone: the first sync covers the budget. Its exit takes `exit`. */
async function firstSync(exit: string, remember = true) {
  await page?.close();
  page = await harness.open("", 390, storeDouble);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addStyleTag({ content: `:root { --duration-exit: ${exit} }` });
  await page.locator("[data-pairing-code]").waitFor();
  if (!remember) {
    await page.evaluate(() =>
      window.localStorage.setItem("pocket.settings.rows", `{"devices":3}`),
    );
    await page
      .getByRole("checkbox", { name: "Se souvenir de ce navigateur" })
      .uncheck();
  }
  await page.evaluate("window.approve = true");
  await page.locator(cover).waitFor();
  return page;
}

const opacity = (p: Page) =>
  p.locator(cover).evaluate((el) => Number(getComputedStyle(el).opacity));

describe("a copy under a key nothing here holds", () => {
  const paired = async (unsent: number) => {
    await page?.close();
    page = await harness.open("", 390, storeDouble);
    await page.locator("[data-pairing-code]").waitFor();
    await page.evaluate(`window.otherCopy = ${unsent}; window.approve = true`);
    await page.getByRole("alertdialog").waitFor();
    return page;
  };
  const unlocks = (p: Page) => p.evaluate("window.unlocks");

  it("says how many changes can't be carried over, and goes on only with SUPPRIMER typed", async () => {
    const p = await paired(3);
    const dialog = p.getByRole("alertdialog");
    expect(await dialog.textContent()).toContain(
      "3 modifications n’ont pas été envoyées et ne pourront pas être reprises.",
    );
    const go = dialog.getByRole("button", { name: "Supprimer" });
    expect(await go.isDisabled()).toBe(true);
    expect(await unlocks(p)).toEqual([{ remember: true }]);
    if (process.env.GATE_SHOTS)
      await p.screenshot({ path: `${process.env.GATE_SHOTS}/other-copy.png` });
    await dialog.getByRole("textbox").fill("SUPPRIMER");
    await go.click();
    await p.locator(cover).waitFor();
    expect(await unlocks(p)).toEqual([
      { remember: true },
      { remember: true, startAgain: true },
    ]);
  });

  it("nothing unsent: a plain question; Annuler keeps the copy, says why, and gives a new code", async () => {
    const p = await paired(0);
    await p.evaluate("window.approve = false");
    const dialog = p.getByRole("alertdialog");
    expect(await dialog.getByRole("textbox").count()).toBe(0);
    await dialog.getByRole("button", { name: "Annuler" }).click();
    await p
      .getByText(
        "Ce navigateur garde toujours une copie sous une ancienne clé.",
      )
      .waitFor();
    await p.locator("[data-pairing-code]").waitFor();
    expect(await p.locator("#budget").isVisible()).toBe(false);
    expect(await unlocks(p)).toEqual([{ remember: true }]);
    await p.evaluate("window.approve = true");
    await p
      .getByRole("alertdialog")
      .getByRole("button", { name: "Repartir" })
      .click();
    await p.locator(cover).waitFor();
  });
});

describe("the page of a browser without its key can't load", () => {
  const blocked = async (health: "ok" | "none") => {
    await page?.close();
    page = await harness.open("", 390, async (p) => {
      await storeDouble(p);
      await p.addInitScript(`window.health = "${health}"`);
      await p.route(/\/src\/keys\/unlock\.tsx/, (route) => route.abort());
    });
    return page;
  };

  it("offline: it says so, and Réessayer brings it", async () => {
    const p = await blocked("none");
    const again = p.getByRole("button", { name: "Réessayer" });
    await again.waitFor();
    expect(await p.locator("#budget").isVisible()).toBe(false);
    expect(await p.getByText(/changé de version/).count()).toBe(0);
  });

  it("its file went with an earlier version: Recharger loads the page anew", async () => {
    const p = await blocked("ok");
    await p
      .getByText("Pocket a changé de version. Recharge la page.")
      .waitFor();
    expect(await p.locator("#budget").isVisible()).toBe(false);
    await p.unroute(/\/src\/keys\/unlock\.tsx/);
    await p.getByRole("button", { name: "Recharger" }).click();
    await p.locator("[data-pairing-code]").waitFor();
  });
});

describe("locked, with a change of key left at its commit", () => {
  it("while the server says nothing of it, no other key is asked for, and it is asked again", async () => {
    await page?.close();
    page = await harness.open("rotation", 390, storeDouble);
    const p = page;
    const commits = () => p.evaluate("window.commits ?? 0");
    await expect.poll(commits, { timeout: 10_000 }).toBeGreaterThan(1);
    expect(await p.locator("[data-pairing-code]").count()).toBe(0);
    expect(await p.getByRole("alert").count()).toBe(0);
  }, 30_000);
});

describe("words noted here whose change of key isn't through", () => {
  it("goes on by itself back online, and at the next sync that ends well", async () => {
    await page?.close();
    page = await harness.open("rotation&words", 390, storeDouble);
    const p = page;
    const commits = () => p.evaluate("window.commits ?? 0") as Promise<number>;
    /** Once nothing asks any more. */
    const still = async () => {
      let before = -1;
      for (let now = await commits(); now !== before; now = await commits()) {
        before = now;
        await p.waitForTimeout(700);
      }
      return before;
    };
    await p.evaluate(`{
      window.heldKey = { epoch: 2, proof: "${"A".repeat(43)}" };
      store({ phase: "ready", sync: window.pulled });
    }`);
    await expect.poll(commits, { timeout: 10_000 }).toBeGreaterThan(0);
    const silent = await still();
    await p.context().setOffline(true);
    await p.waitForTimeout(100);
    await p.context().setOffline(false);
    await expect.poll(commits).toBeGreaterThan(silent);
    const online = await still();
    const synced = (minute: number) =>
      p.evaluate(
        `store({ phase: "ready", sync: { ...window.pulled, lastSyncedAt: "2026-12-10T10:0${minute}:00.000Z" } })`,
      );
    // A server that answers nothing for a while, then does, is no return of
    // the connection: the page was never offline.
    await p.evaluate(`{
      window.realFetch = window.fetch;
      window.pings = 0;
      window.fetch = async (url, init) => {
        if (String(url).endsWith("/api/health")) window.pings++;
        return window.realFetch(url, init);
      };
    }`);
    await expect
      .poll(() => p.evaluate("window.pings"), { timeout: 20_000 })
      .toBeGreaterThan(0);
    expect(await still()).toBe(online);
    // Two failures: each try may send every record, so not at once.
    await synced(5);
    expect(await still()).toBe(online);
    await p.evaluate(
      `{ const now = Date.now; Date.now = () => now() + 120_000; }`,
    );
    await synced(7);
    await expect.poll(commits, { timeout: 10_000 }).toBeGreaterThan(online);
    const last = await still();
    await p.waitForTimeout(6_000);
    expect(await commits()).toBe(last);
  }, 30_000);
});

describe("another device changed the key, and there is nothing to send here", () => {
  it("the page shown again reads it, and asks to be added", async () => {
    await page?.close();
    page = await harness.open("", 390, storeDouble);
    const p = page;
    await p.locator("[data-pairing-code]").waitFor();
    const shown = () =>
      p.evaluate(`document.dispatchEvent(new Event("visibilitychange"))`);
    const reads = () => p.evaluate("window.meRead") as Promise<number>;
    await p.evaluate(`{
      window.heldKey = { epoch: 2, proof: "${"A".repeat(43)}" };
      store({ phase: "ready", sync: window.pulled });
    }`);
    await p.locator("#budget").waitFor();
    await p.waitForTimeout(500);
    const before = await reads();
    await shown();
    await expect.poll(reads).toBe(before + 1);
    await p.waitForTimeout(300);
    // The same key: one read, no check.
    expect(await reads()).toBe(before + 1);
    expect(await p.locator("#budget").isVisible()).toBe(true);
    await p.evaluate("window.epoch = 3");
    await shown();
    await p.locator("[data-pairing-code]").waitFor();
    expect(await p.locator("#budget").isVisible()).toBe(false);
    // Added in another tab: the store syncs under the new key in all of them.
    const synced = (held: number, minute: number) =>
      p.evaluate(`{
        window.heldKey = { epoch: ${held}, proof: "${"A".repeat(43)}" };
        store({ phase: "ready", sync: { ...window.pulled, lastSyncedAt: "2026-12-10T10:0${minute}:00.000Z" } });
      }`);
    await synced(2, 1);
    await p.waitForTimeout(300);
    expect(await p.locator("#budget").isVisible()).toBe(false);
    await synced(3, 2);
    await expect.poll(() => p.locator("#budget").isVisible()).toBe(true);
  });
});

describe("a key the relay refuses", () => {
  it("a check cut by the network is made again at a later refused sync, not at each one, until it says to pair again", async () => {
    await page?.close();
    page = await harness.open("", 390, storeDouble);
    const p = page;
    await p.locator("[data-pairing-code]").waitFor();
    const refusedSync = () =>
      p.evaluate(`(async () => {
        store({ phase: "ready", sync: { ...window.pulled, state: "syncing" } });
        await new Promise((r) => setTimeout(r, 50));
        store({ phase: "ready", sync: { ...window.pulled, state: "failed", error: "epoch_stale" } });
        await new Promise((r) => setTimeout(r, 100));
      })()`);
    const later = (ms: number) =>
      p.evaluate(`{ const now = Date.now; Date.now = () => now() + ${ms}; }`);
    const asked = () => p.evaluate("window.meAsked ?? 0");
    await p.evaluate(`{
      window.heldKey = { epoch: 1, proof: "${"A".repeat(43)}" };
      window.meFails = 1000;
      store({ phase: "ready", sync: window.pulled });
    }`);
    await refusedSync();
    const first = await asked();
    expect(first).toBeGreaterThan(0);
    // Too soon: nothing more is asked.
    await refusedSync();
    await refusedSync();
    expect(await asked()).toBe(first);
    await later(60_000);
    await refusedSync();
    expect(await asked()).toBe((first as number) + 1);
    // Nothing asks by itself.
    await later(3_600_000);
    await p.waitForTimeout(200);
    expect(await asked()).toBe((first as number) + 1);
    await p.evaluate("window.meFails = 0");
    await refusedSync();
    await p.locator("[data-pairing-code]").waitFor();
    expect(await p.locator("#budget").isVisible()).toBe(false);
  });
});

describe("the first sync's cover (WR30)", () => {
  it("covers at once, keeps its last words as it fades over the budget, then is gone", async () => {
    const p = await firstSync("600ms");
    expect(await opacity(p)).toBe(1);
    await p.evaluate("store({ phase: 'ready', sync: window.pulled })");
    const leaving = p.locator(cover);
    expect(await leaving.evaluate((el) => el.hasAttribute("inert"))).toBe(true);
    expect(await leaving.textContent()).toContain("42");
    expect(await p.locator("#budget").isVisible()).toBe(true);
    await expect.poll(() => p.locator(cover).count()).toBe(0);
  });

  it("_Se souvenir_ unticked: what Réglages had kept here is gone with it", async () => {
    const p = await firstSync("1ms", false);
    expect(
      await p.evaluate(() => Object.keys(window.localStorage)),
    ).not.toContain("pocket.settings.rows");
  });

  it("locked while it fades: gone at once, the page opaque, the budget hidden", async () => {
    const p = await firstSync("20s");
    await p.evaluate("store({ phase: 'ready', sync: window.pulled })");
    await expect.poll(() => opacity(p)).toBeLessThan(1);
    // The frame the lock's page comes in: nothing of the cover with it.
    const seen = await p.evaluate(
      (cover) =>
        new Promise<{
          cover: number;
          lock: string;
          playing: number;
          budget: boolean;
        }>((done) => {
          new MutationObserver((_, self) => {
            const lock = document.querySelector("main")?.parentElement;
            if (!lock) return;
            self.disconnect();
            done({
              cover: document.querySelectorAll(cover).length,
              lock: getComputedStyle(lock).opacity,
              playing: lock.getAnimations().length,
              budget:
                document.querySelector("#budget")?.checkVisibility() ?? true,
            });
          }).observe(document.body, { childList: true, subtree: true });
          (window as unknown as { store: (s: object) => void }).store({
            phase: "locked",
            sync: null,
          });
        }),
      cover,
    );
    expect(seen).toEqual({ cover: 0, lock: "1", playing: 0, budget: false });
    // And the lock is over everything where the cover stood.
    expect(
      await p.evaluate(
        () =>
          document
            .elementFromPoint(195, 400)
            ?.closest(".fixed")
            ?.querySelector("main") !== null,
      ),
    ).toBe(true);
  });
});
