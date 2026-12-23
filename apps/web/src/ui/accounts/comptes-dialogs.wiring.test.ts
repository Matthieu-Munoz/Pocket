// Comptes' forms come after its first paint: pressed before them, one opens as
// they come; when they don't, it says so and the next press asks again.
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "comptes-dialogs",
    sources: ["src/ui/system/reveal.tsx"],
    entry: `
      import { createElement as h, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { ComptesDialogs } from "@/ui/accounts/comptes-dialogs";
      import { PotNotes } from "@/ui/accounts/comptes-detail";
      import { SnackbarProvider } from "@/ui/system/snackbar";
      function App() {
        const [account, setAccount] = useState(null);
        return h("main", null,
          h("button", { onClick: () => setAccount({ mode: "new", loan: false }) }, "Ajouter un compte"),
          h("output", null, account ? "demandé" : "rien"),
          h(ComptesDialogs, { account, pot: null, archived: false, archives: false, data: {}, onAccount: setAccount, onPot() {}, onArchived() {} }));
      }
      function Notes() {
        const [owed, setOwed] = useState("dont 180 € à reprendre");
        window.settle = () => setOwed(null);
        return h("div", null, h(PotNotes, { pot: { goal: "sur 3 000 €", owed, bill: null } }), h("p", { id: "under" }, "Dessous"));
      }
      if (location.search.includes("notes")) createRoot(document.getElementById("root")).render(h(Notes));
      else createRoot(document.getElementById("root")).render(h(SnackbarProvider, null, h(App)));
    `,
  });
}, 120_000);
afterAll(() => harness?.close());

const FORMS = `
  export const AccountDialog = ({ sheet }) => (sheet ? "Le formulaire" : null);
  export const PotDialog = () => null;
  export const ArchivedDialog = () => null;
`;

it("opens once they come; says when they don't, and asks again", async () => {
  let asked = 0;
  let up = false;
  let answer = () => {};
  const held = new Promise<void>((go) => {
    answer = go;
  });
  const page = await harness.open("", 390, (p) =>
    p.route("**/accounts/dialogs.tsx*", async (route) => {
      asked += 1;
      if (asked === 1) await held;
      if (up)
        await route.fulfill({
          contentType: "text/javascript",
          body: FORMS,
        });
      else await route.abort();
    }),
  );
  try {
    const add = page.getByRole("button", { name: "Ajouter un compte" });
    await expect.poll(() => asked).toBe(1);
    await add.click();
    const root = page.locator("#root");
    expect(await root.textContent()).toContain("demandé");
    answer();
    await page
      .getByText(/connexion|répond/i)
      .first()
      .waitFor();
    expect(await root.textContent()).toContain("rien");
    up = true;
    await add.click();
    await page.getByText("Le formulaire").waitFor();
  } finally {
    await page.close();
  }
});

it("a pot's line that goes closes: nothing around it jumps", async () => {
  const page = await harness.open("notes", 390);
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const top = () =>
      page
        .locator("#under")
        .evaluate((el: HTMLElement) => el.getBoundingClientRect().top);
    const was = await top();
    const now = await page.evaluate(`(async () => {
      settle();
      await new Promise((done) => queueMicrotask(() => done()));
      return document.querySelector("#under").getBoundingClientRect().top;
    })()`);
    expect(Math.abs(Number(now) - was)).toBeLessThan(1);
    await page.getByText("à reprendre").waitFor({ state: "detached" });
    expect(was - (await top())).toBeGreaterThan(10);
  } finally {
    await page.close();
  }
});
