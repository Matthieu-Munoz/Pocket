// Plays the tour by drag, tap and keyboard, the setup, and widths from 320 to 1440 px.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = new URL("../../../../../", import.meta.url);
const { chromium } = createRequire(new URL("apps/web/package.json", root))("@playwright/test");
const url = new URL("../index.html", import.meta.url).href;
const browser = await chromium.launch();
const errors = [];
const open = async (options) => {
  const page = await browser.newPage(options);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForTimeout(500);
  return [page, page.locator("#phone")];
};
const plain = (s) => s.replace(/\s+/g, " ").trim();

const [page, phone] = await open({ viewport: { width: 1280, height: 960 } });
const said = async () => plain(await phone.locator(".say h4").innerText());
const figure = async () => plain(await phone.locator(".big").innerText()).replace(/ /g, "");
const next = async () => { await phone.locator("[data-n]").click(); await page.waitForTimeout(450); };
const drag = async (target, dx, dy) => {
  const b = await target.boundingBox();
  await page.mouse.move(b.x + 12, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 12 + dx, b.y + 20 + dy, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(700);
};

await drag(phone.locator(".pay"), 0, 20);
assert.equal(await phone.locator(".pay").count(), 1, "released early, the slip comes back");
await drag(phone.locator(".pay"), 0, 100);
assert.equal(await figure(), "2000€");
await next();
await drag(phone.locator(".bar").nth(0), 60, 0);
assert.equal(await figure(), "2000€", "a short stroke is undone");
await drag(phone.locator(".bar").nth(0), 200, 0);
assert.equal(await figure(), "1220€");
for (const i of [1, 2, 3]) await phone.locator(".bar").nth(i).click();
await page.waitForTimeout(1100);
assert.equal(await figure(), "600€");
await next();
await phone.locator(".add").click();
await phone.locator("[data-l=courses]").click();
assert.match(await phone.locator(".hint").innerText(), /montant/, "a line without an amount asks for it");
for (const k of "24") await phone.locator(`.keys [data-k="${k}"]`).click();
await phone.locator("[data-l=courses]").click();
await page.waitForTimeout(600);
assert.equal(await figure(), "600€", "a planned expense leaves the figure still");
await next();
await phone.locator(".add").click();
await phone.locator(".alt").click();
await phone.locator("input[type=range]").fill("600");
assert.match(plain(await phone.locator(".verd").innerText()), /^Oui\. Il te restera 0 €/);
await phone.locator("input[type=range]").fill("610");
assert.match(await phone.locator(".verd").innerText(), /deux fois/);
await phone.locator("[data-ok]").click();
await next();
await phone.locator(".cols7").focus();
await page.keyboard.press("End");
assert.equal(await figure(), "1400€");
await next();
assert.equal(await said(), "À toi.");

// Setup, then Home's figure is the one the last step showed.
await next();
await next();
await phone.locator("input").first().fill("1482,35");
await next();
for (const [u, v] of [["Loyer", "780"], ["Téléphone", "16"], ["Courses", "280"]]) {
  await phone.locator(`[data-u="${u}"]`).click();
  for (const k of v) await phone.locator(`.keys [data-k="${k}"]`).click();
  await phone.locator("[data-ok]").click();
}
await next();
assert.match(plain(await phone.locator(".strip b").innerText()), /1 186,35 €/);
await next();
assert.equal(await figure(), "1186,35€");

// Over the plan, the figure covers the difference.
await page.locator('[data-go="2"]').first().click();
await phone.locator(".add").click();
for (const k of "400") await phone.locator(`.keys [data-k="${k}"]`).click();
await phone.locator("[data-l=courses]").click();
await page.waitForTimeout(600);
assert.equal(await figure(), "520€");

for (const width of [320, 360, 390, 768, 1024, 1440]) {
  const [p] = await open({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
  for (const go of ["0", "1", "2", "3", "4", "5", "setup", "home", "disc"]) {
    await p.locator(`[data-go="${go}"]`).first().click();
    const wide = await p.evaluate(() => {
      const f = document.querySelector("#phone").getBoundingClientRect();
      const out = [...document.querySelectorAll("#phone *")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && r.right > f.right + 1 && !e.closest(".sr");
      });
      return [document.documentElement.scrollWidth, out.map((e) => `${e.tagName}.${e.className}`)];
    });
    assert.ok(wide[0] <= width, `${go} at ${width}: page ${wide[0]} px wide`);
    assert.deepEqual(wide[1], [], `${go} at ${width}`);
  }
  await p.close();
}
assert.deepEqual(errors, []);
await browser.close();
console.log("ok", fileURLToPath(import.meta.url));
