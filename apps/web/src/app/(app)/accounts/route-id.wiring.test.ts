// A detail Next keeps hidden: the URL's id is then another page's, or none.
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "route-id",
    sources: [],
    entry: `
      import { Activity, createElement as h, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { flushSync } from "react-dom";
      import { useRouteId } from "@/app/(app)/accounts/route-id";
      function Page({ param }) {
        const id = useRouteId(param);
        return h("div", { id: "page" }, h("output", null, String(id)), h("input", { key: String(id), defaultValue: "" }));
      }
      function App() {
        const [{ id, away }, go] = useState({ id: "${A}", away: false });
        window.go = (next) => flushSync(() => go(next));
        return h("main", null, h(Activity, { mode: away ? "hidden" : "visible" }, h(Page, { param: id })));
      }
      createRoot(document.getElementById("root")).render(h(App));
    `,
  });
}, 120_000);
afterAll(() => harness?.close());

it("keeps its id, and an unsaved draft, while it is hidden", async () => {
  const page = await harness.open("");
  try {
    const read = () =>
      page.evaluate(
        `[document.querySelector("output").textContent, document.querySelector("input").value]`,
      );
    await page.fill("input", "120");
    // Another tab: no id at all. Another account: its id.
    for (const id of [undefined, B]) {
      await page.evaluate((id) => {
        const go = (window as unknown as { go: (to: object) => void }).go;
        go({ id, away: true });
      }, id);
      await page.waitForTimeout(100);
      expect(await read()).toEqual([A, "120"]);
    }
    await page.evaluate(`window.go({ id: "${A}", away: false })`);
    expect(await read()).toEqual([A, "120"]);
    // On screen, the URL's id is the one.
    await page.evaluate(`window.go({ id: "${B}", away: false })`);
    expect(await read()).toEqual([B, ""]);
  } finally {
    await page.close();
  }
});
