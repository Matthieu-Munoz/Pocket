// The sync-off switch when its dialog's code doesn't come, in Chromium: a
// press says so and keeps its place; the next one fetches it again.
import type { Page } from "@playwright/test";
import { ERROR_MESSAGES } from "@pocket/shared";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";
import { SYNC_MODE_COPY as C } from "./logic";

// The switch is drawn on `start()`, once the test holds the dialog's code.
const entry = `
  import { createElement as h } from "react";
  import { createRoot } from "react-dom/client";
  import { api } from "@/lib/api";
  import { LocalStoreProvider } from "@/local";
  import { SyncSwitch } from "@/sync-mode/turn-off";
  import { SnackbarProvider } from "@/ui/system/snackbar";

  api.me = async () => {
    if (window.unreachable) throw new Error("no reply");
    return me;
  };
  const me = {
    user: { id: "u", email: "", name: "" }, deviceId: "d", devices: [],
    pocket: { id: "p", syncMode: "cloud", homeDevice: null, keyEpoch: 1, pendingKeyEpoch: null },
  };
  const root = createRoot(document.getElementById("root"));
  root.render(h("p", null, "…"));
  window.start = () => root.render(
    h(LocalStoreProvider, { pocketId: null, deviceId: null, pinnedToday: "2026-12-05" },
      h(SnackbarProvider, null, h(SyncSwitch, { meta: "À jour" }))));
`;

const CODE = "**/sync-mode/turn-off-dialog.tsx*";

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "turn-off",
    entry,
    sources: ["src/sync-mode/turn-off.tsx", "src/ui/system/switch.tsx"],
  });
}, 120_000);

afterEach(async () => {
  await page?.close();
  page = undefined;
});

afterAll(async () => {
  await harness?.close();
});

/** The switch, its dialog's first fetch refused; `asked` counts them all. */
async function refused() {
  const p = await harness.open("", 390);
  page = p;
  const code = { asked: 0, down: true };
  await p.route(CODE, (route) => {
    code.asked += 1;
    return code.down ? route.abort() : route.continue();
  });
  const failed = p.waitForEvent("requestfailed");
  await p.evaluate(() => (window as unknown as { start(): void }).start());
  await failed;
  const control = p.getByRole("switch", { name: C.switchLabel });
  await control.waitFor();
  return { p, code, control };
}

const focused = (control: ReturnType<Page["getByRole"]>) =>
  control.evaluate((el) => el === document.activeElement);

it("says nothing of a failed fetch nobody asked for", async () => {
  const { p } = await refused();
  await p.waitForTimeout(200);
  expect(await p.getByText(ERROR_MESSAGES.network).count()).toBe(0);
});

it("says so after a press, and keeps the focus on the switch, still on", async () => {
  const { p, code, control } = await refused();
  await control.focus();
  await p.keyboard.press("Space");
  await p.getByText(ERROR_MESSAGES.network).waitFor();
  expect(code.asked).toBe(2);
  expect(await focused(control)).toBe(true);
  expect(await control.isChecked()).toBe(true);
  expect(await p.locator("dialog").count()).toBe(0);
});

it("fetches it again on the next press, and opens", async () => {
  const { p, code, control } = await refused();
  await control.focus();
  await p.keyboard.press("Space");
  await p.getByText(ERROR_MESSAGES.network).waitFor();
  // Back, but not opened by itself.
  code.down = false;
  await p.waitForTimeout(200);
  expect(await p.locator("dialog").count()).toBe(0);
  await p.keyboard.press("Space");
  await p.locator("dialog[open]").waitFor();
  expect(code.asked).toBe(3);
  // Left, it gives the focus back.
  await p.keyboard.press("Escape");
  await p.locator("dialog[open]").waitFor({ state: "detached" });
  expect(await focused(control)).toBe(true);
});

it("step 1 says the phones couldn't be read, and reads them again (SY-63)", async () => {
  const p = await harness.open("", 390);
  page = p;
  await p.evaluate(() => {
    const w = window as unknown as { unreachable: boolean; start(): void };
    w.unreachable = true;
    w.start();
  });
  await p.getByRole("switch", { name: C.switchLabel }).click();
  const dialog = p.locator("dialog[open]");
  await dialog.getByText(ERROR_MESSAGES.network).waitFor();
  await p.evaluate(() => {
    (window as unknown as { unreachable: boolean }).unreachable = false;
  });
  await dialog.getByRole("button", { name: "Réessayer" }).click();
  await dialog.getByText(ERROR_MESSAGES.network).waitFor({ state: "hidden" });
  await dialog.getByRole("radiogroup").waitFor({ state: "attached" });
});
