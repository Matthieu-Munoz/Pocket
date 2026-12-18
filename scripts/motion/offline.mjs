import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { load } from "./catalog.mjs";

const local = createRequire(
  new URL("../../apps/web/package.json", import.meta.url),
);
const { chromium } = local("@playwright/test");
const axe = createRequire(local.resolve("@axe-core/playwright")).resolve(
  "axe-core/axe.min.js",
);
const browser = await chromium.launch();
const url = pathToFileURL("docs/design/motion-library.html").href;
const a = load();
try {
  const page = await browser.newPage({
    offline: true,
    colorScheme: "light",
    viewport: { width: 1360, height: 950 },
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  const check = () => assert.deepEqual(errors, []);
  const audit = async () => {
    if (!(await page.evaluate(() => !!window.axe)))
      await page.addScriptTag({ path: axe });
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          },
        })
      ).violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
    );
    assert.deepEqual(violations, []);
  };
  const replay = async () => {
    const ids = await page
      .locator(".card")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.id));
    assert(ids.length);
    await page.evaluate(async () => {
      // Run the same plays as the UI, accelerating both the waits and animation clocks.
      setSpeed(6);
      await Promise.all([...widgets].map((w) => w.play(true)));
      for (const w of widgets) w.reset();
    });
    check();
    return ids;
  };
  await page.goto(url);
  check();
  await page.evaluate(() => document.fonts.ready);
  await audit();
  for (const width of [360, 600, 1360]) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  const expected = a.samples.filter((s) => !s.flow).map((s) => s.id);
  async function checkAccounts(reduced) {
    const slider = page.locator('#sample-readDay [role="slider"]');
    await slider.press("End");
    assert.equal(await slider.getAttribute("aria-valuenow"), "3");
    await slider.press("Escape");
    assert.equal(await slider.getAttribute("aria-valuenow"), "1");
    await slider.click({ position: { x: 8, y: 20 } });
    assert.equal(await slider.getAttribute("aria-valuenow"), "0");
    await page.mouse.move(0, 0);
    assert.equal(await slider.getAttribute("aria-valuenow"), "0");
    await slider.click({ position: { x: 8, y: 20 } });
    assert.equal(await slider.getAttribute("aria-valuenow"), "1");
    const box = await slider.boundingBox();
    assert(box);
    await page.mouse.move(box.x + 8, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 10, box.y + 20, { steps: 5 });
    assert.equal(await slider.getAttribute("aria-valuenow"), "3");
    await page.mouse.up();
    assert.equal(await slider.getAttribute("aria-valuenow"), "1");
    await slider.click({ position: { x: 8, y: 20 } });
    const pot = page.locator("#sample-laterLevel .trialText");
    await pot.locator("button").first().focus();
    const durations = await pot
      .getByRole("button", { name: "Augmenter" })
      .evaluate((button) => {
        button.click();
        return button
          .closest(".trial")
          .querySelector(".trialPot div")
          .getAnimations()
          .map((a) => a.effect.getTiming().duration);
      });
    assert.equal(await slider.getAttribute("aria-valuenow"), "1");
    assert.match(await pot.textContent(), /2.880 € en juin/);
    assert.deepEqual(durations, reduced ? [] : [250]);
    await pot.getByRole("button", { name: "Réduire" }).click();
    assert.match(await pot.textContent(), /2.820 € en juin/);
  }
  await checkAccounts(false);
  assert.deepEqual(await replay(), expected);
  await page.click("#theme");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(
    () => document.querySelector("#reduce").ariaChecked === "true",
  );
  await checkAccounts(true);
  assert.deepEqual(await replay(), expected);
  await audit();
  await page.click('[data-view="1"]');
  const targets = await page
    .locator(".record .inspect")
    .evaluateAll((nodes) =>
      nodes.map((n) => [n.dataset.row, n.dataset.preview]),
    );
  assert.deepEqual(targets.sort(), a.rows.map((r) => [r.id, r.preview]).sort());
  await audit();
  await page.fill("#query", "controls.result.update");
  await page.locator('[data-row="controls.result.update"]').click();
  assert(page.url().endsWith("#interaction-controls.result.update"));
  assert.match(await page.locator("#details").innerText(), /typing pauses/);
  await audit();
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !location.hash);
  await page.goto(`${url}#interaction-home.accounts.swipe`);
  await page.locator("#inspector[open]").waitFor();
  assert.match(await page.locator("#details").innerText(), /fixed/);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !location.hash);
  await page.goto(`${url}#sample-visibility`);
  await page.locator("#inspector[open]").waitFor();
  assert.match(await page.locator("#details").innerText(), /study/i);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !location.hash);
  await page.click('[data-view="2"]');
  await audit();
  for (const preference of ["reduce", "no-preference"]) {
    await page.emulateMedia({ reducedMotion: preference });
    await page.waitForFunction(
      (v) => document.querySelector("#reduce").ariaChecked === v,
      String(preference === "reduce"),
    );
    for (const platform of ["w", "a"]) {
      await page.selectOption("#platform", platform);
      assert.equal((await replay()).length, 4);
    }
  }
  await page.selectOption("#platform", "");
  await page.evaluate(() => setSpeed(1));
  const card = (id, child) =>
    page.locator(`#sample-${id} .stage ${child}`).first();
  const tap = (id, child = "button") => card(id, child).click();
  const money = async (id, value) => {
    await page.waitForFunction(
      ({ id, value }) =>
        document
          .querySelector(`#sample-${id} .amountText`)
          ?.innerText.replace(/\s/g, "") === value,
      { id, value },
      // pnpm verify runs this beside E2E, unit tests and the Docker build:
      // the page's own default wait is too short for a loaded machine.
      { timeout: 30_000 },
    );
  };
  await tap("quickFlow", ".fab");
  for (const key of ["4", ",", "2", "0", "go"])
    await tap("quickFlow", `[data-k="${key}"]`);
  await tap("quickFlow", '[data-choice="0"]');
  await money("quickFlow", "781,45€");
  await tap("quickFlow", ".snackbar button");
  await money("quickFlow", "785,65€");
  const swipe = async (fraction) => {
    const item = card("activityFlow", ".item");
    await item.evaluate((node) => node.scrollIntoView({ block: "center" }));
    const box = await item.boundingBox();
    assert(box);
    const x = box.x + box.width * 0.86;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - box.width * fraction, y, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(360);
    return item.count();
  };
  assert.equal(await swipe(0.3), 1);
  assert.equal(await swipe(0.52), 0);
  await tap("activityFlow", ".snackbar button");
  await card("activityFlow", ".item").waitFor();
  await tap("paymentFlow", ".base");
  await card("paymentFlow", "input").fill("71,20");
  await tap("paymentFlow", ".base");
  await money("paymentFlow", "782,45€");
  await tap("paymentFlow", ".snackbar button");
  await money("paymentFlow", "785,65€");
  await tap("offlineFlow");
  assert.match(
    await card("offlineFlow", ".demo").innerText(),
    /1 modification/,
  );
  await tap("offlineFlow");
  await page
    .locator("#sample-offlineFlow")
    .getByText("Synchronisé", { exact: true })
    .waitFor();
  await page.click('[data-view="0"]');
  await page.selectOption("#platform", "w");
  assert.equal(await page.locator("#sample-swipe").count(), 0);
  await page.selectOption("#platform", "a");
  assert.equal(await page.locator("#sample-rail").count(), 0);
  await page.click("#sample-pending .replay");
  await page.click("#pause");
  assert(
    await page.evaluate(() =>
      [...active].every((anim) => anim.playState === "paused"),
    ),
  );
  await page.click("#pause");
  await page.click("#loop");
  await page.click("#loop");
  await page.click("#sample-pending .reset");
  assert.equal(await page.locator("#sample-pending .spinner").count(), 0);
  check();
  console.log(
    "Offline Chromium passed · full + reduced · light + dark · " +
      expected.length +
      " samples · " +
      a.rows.length +
      " links · 4 flows on web and Android simulations · axe · no network",
  );
} finally {
  await browser.close();
}
