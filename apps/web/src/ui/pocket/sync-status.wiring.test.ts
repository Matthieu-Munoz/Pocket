// The sheet _Pas encore envoyées_ and _Réessayer_ in Chromium, over a store
// whose sync the test drives: it opens from the range line, keeps what it says
// while a retry runs, and closes by itself once everything is sent.
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "sync-sheet",
    sources: [
      "src/ui/pocket/sync-sheet.tsx",
      "src/ui/objects/sheet.tsx",
      "src/ui/system/dialog.tsx",
      "src/ui/system/button.tsx",
      "src/ui/system/icon-button.tsx",
      "src/ui/bars/title-header.tsx",
    ],
    replace: {
      "@/local/react": `
        import { useSyncExternalStore } from "react";
        let sync = { state: "failed", unsent: 3, quarantine: 1 };
        const heard = new Set();
        window.asked = 0;
        window.setSync = (next) => { sync = { ...sync, ...next }; for (const f of heard) f(); };
        const subscribe = (f) => { heard.add(f); return () => heard.delete(f); };
        export const useOptionalStoreSelect = (select) =>
          useSyncExternalStore(subscribe, () => select({ sync }));
        const actions = { syncNow: () => { window.asked += 1; window.setSync({ state: "syncing" }); } };
        export const useOptionalStoreActions = () => actions;
        export const useRecordRevision = () => 0;
      `,
    },
    entry: `
      import { createElement as h } from "react";
      import { createRoot } from "react-dom/client";
      import { TitleHeader } from "@/ui/bars/title-header";
      import { SyncSheetHost } from "@/ui/pocket/sync-sheet-host";
      createRoot(document.getElementById("root")).render(
        h(SyncSheetHost, null, h(TitleHeader, { title: "Comptes", subtitle: "Soldes au 10 déc." })));
    `,
  });
});
afterAll(async () => {
  await harness?.close();
});

it("opens from the range line, stays while a retry runs, closes once sent", async () => {
  const page = await harness.open("", 900);
  const set = (next: object) =>
    page.evaluate(
      (value) =>
        (window as unknown as { setSync: (v: object) => void }).setSync(value),
      next,
    );
  try {
    await page.getByRole("button", { name: "3 non envoyées" }).click();
    const sheet = page.getByRole("dialog", { name: "Pas encore envoyées" });
    await sheet.waitFor();
    const lines = sheet.getByRole("listitem");
    expect(await lines.count()).toBe(2);
    expect(await lines.first().innerText()).toContain(
      "3 modifications n’ont pas pu être envoyées.",
    );
    const retry = sheet.getByRole("button", { name: "Réessayer" });

    // Refused again: it says the same, and can be asked again.
    await retry.click();
    expect(await lines.count()).toBe(2);
    await set({ state: "failed" });
    await retry.click();
    expect(
      await page.evaluate(() => (window as unknown as { asked: number }).asked),
    ).toBe(2);

    await set({ state: "idle", unsent: 0 });
    await sheet.waitFor({ state: "hidden" });
    expect(
      await page.getByRole("button", { name: "3 non envoyées" }).count(),
    ).toBe(0);
  } finally {
    await page.close();
  }
});
