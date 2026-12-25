// The questions that delete this browser's copy, in Chromium on its real
// IndexedDB: what the person confirmed is what happens. When the changes that
// would go, or what is said of the words, aren't what was shown any more, the
// press moves nothing and the dialog asks anew, its field empty.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { storeDouble } from "@/keys/store-double.testing";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

const entry = `
  import { createElement as h, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { phraseChanged } from "@/keys/use-phrase";
  import { phraseVault } from "@/keys/vault";
  import { LocalStoreProvider } from "@/local";
  import { IndexedDbAdapter } from "@/local/adapter";
  import { DataHomeScreen } from "@/sync-mode/data-home";
  import { DeleteAccountDialog } from "@/ui/settings/delete-account-dialog";
  import { SignOutDialog } from "@/ui/settings/sign-out-dialog";
  import { SnackbarProvider } from "@/ui/system/snackbar";

  const ID = "01938a6e-7c1a-7d3e-9f00-123456789001";
  const at = "2026-12-10T10:00:00.000Z";
  window.sent = [];
  window.fetch = async (url) => {
    window.sent.push(new URL(String(url), location.href).pathname);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const adapter = new IndexedDbAdapter(ID, {});
  await adapter.open();
  let row = 0;
  // An edit another tab writes; the page's own count hears of it with live().
  window.edit = () => adapter.commit({ outboxPut: [{ slot: Uint8Array.of(++row), hlc: "0000000000000-000" + row + "-x", epoch: 1, blob: Uint8Array.of(row) }] });
  window.sync = () => adapter.commit({ outboxDelete: Array.from({ length: row }, (_, i) => Uint8Array.of(i + 1)) });
  window.live = (unsent) => window.store({ phase: "ready", sync: { state: "idle", lastSyncedAt: at, lastPulledAt: at, pulled: true, quarantine: 0, unsent, error: null, progress: null } });
  const words = Array.from({ length: 12 }, (_, i) => "mot" + i);
  // Told to the page, or not yet.
  window.words = async (noted, told) => {
    await phraseVault().keep(ID, words, { remember: true, noted });
    if (told) phraseChanged();
  };
  window.stores = async () => (await indexedDB.databases()).map((d) => d.name).filter((n) => n.includes(ID));
  const query = new URLSearchParams(location.search);
  for (let i = 0; i < Number(query.get("edits")); i++) await window.edit();
  window.live(row);
  const me = { user: { id: "u", email: "", name: "" }, deviceId: ID, devices: [], pocket: { id: ID, syncMode: "cloud", homeDevice: null, keyEpoch: 1, pendingKeyEpoch: null } };
  function View() {
    const [open, setOpen] = useState(true);
    const props = { open, onClose: () => setOpen(false) };
    return {
      out: () => h(SignOutDialog, { ...props, everywhere: false }),
      account: () => h(DeleteAccountDialog, props),
      add: () => h(DataHomeScreen, { me, recheck: async () => me, variant: "stopped" }),
    }[query.get("mode")]();
  }
  createRoot(document.getElementById("root")).render(
    h(LocalStoreProvider, { pocketId: ID, deviceId: ID, pinnedToday: "2026-12-10" },
      h(SnackbarProvider, null, h(View))));
`;

let harness: BrowserHarness;
let page: Page | undefined;
beforeAll(async () => {
  harness = await browserHarness({
    name: "stakes",
    entry,
    sources: [
      "src/ui/settings/sign-out-dialog.tsx",
      "src/ui/system/dialog.tsx",
      "src/ui/system/button.tsx",
      "src/ui/system/text-field.tsx",
    ],
  });
}, 120_000);
afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at(mode: string, edits: number) {
  await page?.close();
  page = await harness.open(`mode=${mode}&edits=${edits}`, 390, storeDouble);
  page.setDefaultTimeout(8_000);
  return page;
}
const field = (p: Page) =>
  p.locator("dialog[open]").getByLabel("Écris SUPPRIMER pour confirmer");
const press = (p: Page, name: string) =>
  p.locator("dialog[open]").getByRole("button", { name, exact: true }).click();
const asked = (p: Page, path: string) =>
  p.evaluate((path) => (window as never as Win).sent.includes(path), path);
type Win = { sent: string[] };
const LOGOUT = "/api/auth/logout";
const line = (n: number) =>
  n === 1
    ? /^1 modification n’(est|a) pas/
    : new RegExp(`^${n} modifications n(e sont|’ont) pas`);

describe("Se déconnecter", () => {
  it("one more change than it said, which the page hasn't heard of: asked again with it, then it goes", async () => {
    const p = await at("out", 1);
    await p.getByText(line(1)).waitFor();
    await field(p).fill("SUPPRIMER");
    await p.evaluate("edit()");
    await press(p, "Se déconnecter");
    await p.getByText(line(2)).waitFor();
    expect(await field(p).inputValue()).toBe("");
    expect(await asked(p, LOGOUT)).toBe(false);
    await field(p).fill("SUPPRIMER");
    await press(p, "Se déconnecter");
    await p.waitForURL("**/connexion");
  });

  it("a count that moves while the word is typed empties the field", async () => {
    const p = await at("out", 1);
    await p.getByText(line(1)).waitFor();
    await field(p).fill("SUPPRIMER");
    await p.evaluate("edit().then(() => live(2))");
    await p.getByText(line(2)).waitFor();
    expect(await field(p).inputValue()).toBe("");
    await field(p).fill("SUPPRIMER");
    await p.evaluate("words(false, true)");
    await p.getByText(/^Tes 12 mots ne sont pas encore notés/).waitFor();
    await expect.poll(() => field(p).inputValue()).toBe("");
  });

  it("all of them sent since, the page's count late: the plain question, and the next press signs out", async () => {
    const p = await at("out", 2);
    await p.getByText(line(2)).waitFor();
    await field(p).fill("SUPPRIMER");
    await p.evaluate("sync()");
    await press(p, "Se déconnecter");
    await expect.poll(() => field(p).count()).toBe(0);
    expect(await asked(p, LOGOUT)).toBe(false);
    await press(p, "Se déconnecter");
    await p.waitForURL("**/connexion");
  });

  it("words nobody noted, unheard of: a plain question isn't enough any more", async () => {
    const p = await at("out", 0);
    await p.evaluate("words(false, false)");
    await press(p, "Se déconnecter");
    await p.getByText(/^Tes 12 mots ne sont pas encore notés/).waitFor();
    expect(await field(p).inputValue()).toBe("");
    expect(await asked(p, LOGOUT)).toBe(false);
  });
});

it("Supprimer mon compte: its words, then this browser's changes, are what was shown", async () => {
  const p = await at("account", 1);
  await field(p).fill("SUPPRIMER");
  await p.evaluate("words(false, false)");
  await press(p, "Supprimer");
  await p.getByText(/^Tes 12 mots ne sont pas encore notés/).waitFor();
  expect(await field(p).inputValue()).toBe("");
  expect(await asked(p, "/api/me/delete")).toBe(false);
  await field(p).fill("SUPPRIMER");
  await press(p, "Supprimer");
  await p.getByRole("button", { name: "Garder" }).waitFor();
  expect(await asked(p, "/api/me/delete")).toBe(true);

  await p.getByText(line(1)).waitFor();
  await field(p).fill("SUPPRIMER");
  await p.evaluate("edit()");
  await press(p, "Supprimer");
  await p.getByText(line(2)).waitFor();
  expect(await field(p).inputValue()).toBe("");
  expect(await p.evaluate("stores()")).toHaveLength(1);
  await field(p).fill("SUPPRIMER");
  await press(p, "Supprimer");
  await p.waitForURL("**/connexion");
});

it("Ajouter ce navigateur: the copy goes only as it was shown", async () => {
  const p = await at("add", 1);
  await p.getByRole("button", { name: "Ajouter ce navigateur" }).click();
  await field(p).fill("SUPPRIMER");
  await p.evaluate("edit()");
  await press(p, "Supprimer");
  await p
    .getByRole("alertdialog", { name: /^Supprimer ces 2 modifications/ })
    .waitFor();
  expect(await field(p).inputValue()).toBe("");
  expect(await p.evaluate("stores()")).toHaveLength(1);
  // Nothing left to send, and nothing to type.
  await p.evaluate("sync()");
  await field(p).fill("SUPPRIMER");
  await press(p, "Supprimer");
  await p
    .getByRole("alertdialog", { name: /^Ajouter ce navigateur/ })
    .waitFor();
  expect(await p.evaluate("stores()")).toHaveLength(1);
  await p.evaluate("window.before = true");
  await press(p, "Ajouter");
  // The page opens again.
  await expect.poll(() => p.evaluate("window.before === undefined")).toBe(true);
});
