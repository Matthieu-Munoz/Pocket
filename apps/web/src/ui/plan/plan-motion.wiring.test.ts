// Plan's motion on the real screen, in Chromium: what moves, what fades and
// what stays still, for the person's own change, a sync's, Back and reduced
// motion (the shared helpers' own tests are in ui/system).
import { describe, expect, it } from "vitest";
import {
  click,
  LATER,
  line,
  list,
  on,
  own,
  page,
  pane,
  plan,
  planTests,
  plays,
  rest,
  slides,
} from "./plan-page.testing";

planTests("plan-motion");

describe("the screen's own moves", () => {
  it("goes to a later month from the end, and Back plays nothing", async () => {
    await plan("month=2026-12", 1280);
    const next = await plays(click(LATER));
    expect(on(next, list).map((p) => p.props)).toEqual([
      "opacity",
      "translate",
    ]);
    expect(slides(next)[0]).toContain("calc(1 *");
    // The other pane shows another month's months: in place.
    expect(on(next, pane).map((p) => p.props)).toEqual(["opacity"]);
    // Another month's bars are at rest.
    expect(on(next, "plan-slice")).toEqual([]);
    expect(on(next, "m-bar")).toEqual([]);
    await rest();
    const back = await plays("history.back()", 80);
    expect(on(back, "SECTION")).toEqual([]);
    expect(on(back, "plan-slice")).toEqual([]);
  });

  it("on a phone a line comes from the end and the list back from the start", async () => {
    await plan("month=2026-12", 390);
    const opened = await plays(click("[role=option]", "Courses"));
    expect(slides(on(opened, pane))[0]).toContain("calc(1 *");
    await rest();
    const closed = await plays(
      click("[data-plan-detail] button", "arrow_back"),
    );
    expect(slides(on(closed, list))[0]).toContain("calc(-1 *");
    expect(
      await page.evaluate(() => document.activeElement?.textContent),
    ).toContain("Courses");
    await rest();
    // Back to the line, by the browser: nothing.
    expect(on(await plays("history.back()", 80), "SECTION")).toEqual([]);
  });

  it("reduced motion keeps the fade alone", async () => {
    await plan("month=2026-12", 390, true);
    const opened = await plays(click("[role=option]", "Courses"));
    expect(on(opened, pane).map((p) => p.props)).toEqual(["opacity"]);
    expect(slides(opened)).toEqual([]);
  });

  it("a line in the wide pane fades, the list still", async () => {
    await plan("month=2026-12", 1280);
    // The editor takes about 50 ms to draw; its fade lasts longer than that.
    const opened = await plays(click("[role=option]", "Courses"), 90);
    expect(on(opened, pane).map((p) => p.props)).toEqual(["opacity"]);
    expect(on(opened, list)).toEqual([]);
  });
});

describe("the figures", () => {
  it("an own change moves the split, the levels and the slip together", async () => {
    await plan("month=2026-12", 1280);
    const change = own(line("patch", "Loyer", "{ amount: 190000 }"));
    const all = await plays(change);
    const split = on(all, "plan-slice");
    expect(split.length).toBeGreaterThan(3);
    expect(new Set(split.map((p) => p.ms))).toEqual(new Set([450]));
    expect(on(all, "obj-level").every((p) => p.ms === 450)).toBe(true);
    const slip = on(all, "plan-slip");
    expect(slip.map((p) => [p.id, p.ms])).toEqual([
      ["grid-template-rows", 350],
    ]);
    await rest();
    const down = await plays(own(line("patch", "Loyer", "{ amount: 78000 }")));
    expect(on(down, "plan-slip").map((p) => [p.id, p.ms])).toEqual([
      ["grid-template-rows", 260],
    ]);
  });

  it("a sync's never moves", async () => {
    await plan("month=2026-12", 1280);
    const all = await plays(
      `sync(${line("patch", "Loyer", "{ amount: 190000 }")})`,
    );
    expect(all.length).toBeGreaterThan(0);
    expect(new Set(all.map((p) => p.props))).toEqual(new Set(["opacity", ""]));
    expect(on(all, "plan-slice")).toEqual([]);
  });

  it("reduced motion takes the new lengths at once", async () => {
    await plan("month=2026-12", 1280, true);
    const all = await plays(own(line("patch", "Loyer", "{ amount: 190000 }")));
    expect(all.filter((p) => /width|left|margin|rows/.test(p.id))).toEqual([]);
  });

  it("shown again after another page, the figures are at rest", async () => {
    await plan("month=2026-12", 1280);
    await plays(own(line("patch", "Loyer", "{ amount: 90000 }")));
    await page.evaluate("hide(true)");
    await rest(50);
    const all = await plays("hide(false)");
    expect(on(all, "plan-slice")).toEqual([]);
    expect(on(all, "SECTION")).toEqual([]);
    expect(all.filter((p) => p.id === "plan-mark")).toEqual([]);
  });
});

describe("a line's months (M12)", () => {
  /** These bars alone: the pocket's are `m-bar-plan` too. */
  const MONTH = "mt-1 mb-0.5";
  const bars = "[aria-label=Dépensé] .m-bar-plan";
  const heights = () =>
    page
      .locator(bars)
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height));
  /** Types in _Prévu_, as React hears it. */
  const type = (value: string) =>
    `(() => { const field = document.querySelector("[data-plan-detail] input[inputmode=decimal]");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, ${JSON.stringify(value)});
      field.dispatchEvent(new Event("input", { bubbles: true })); })()`;

  it("move with what is typed, from where they are; still on arrival", async () => {
    await plan("month=2026-12", 1280);
    const opened = await plays(click("[role=option]", "Courses"));
    expect(on(opened, MONTH)).toEqual([]);
    await rest();
    const was = await heights();
    expect(was.length).toBeGreaterThan(1);
    const first = on(await plays(type("900"), 60), MONTH);
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first.map((p) => p.ms))).toEqual(new Set([450]));
    expect(await heights()).not.toEqual(was);
    // Typed again midway: it goes on from there, one movement per bar.
    const again = on(await plays(type("9"), 60), MONTH);
    expect(new Set(again.map((p) => p.id)).size).toBe(1);
    expect(again.length).toBeLessThanOrEqual(was.length);
    expect(again.every((p) => p.props !== "opacity")).toBe(true);
  });

  it("a sync's never move, nor any under reduced motion", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    const sync = await plays(
      `sync(${line("patch", "Courses", "{ amount: 90000 }")})`,
    );
    expect(on(sync, MONTH).every((p) => p.props === "opacity")).toBe(true);
    await page.close();
    await plan("month=2026-12", 1280, true);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    expect(on(await plays(type("900"), 60), MONTH)).toEqual([]);
  });
});

describe("the rows", () => {
  it("an own row closes, a sync's fades, two swap places", async () => {
    await plan("month=2026-12", 1280);
    const gone = await plays(own(line("delete", "Prêt auto")));
    expect(gone.map((p) => p.id)).toContain("row-close");
    await rest();
    const swapped = await plays('world.move("Téléphone", "Netflix")');
    expect(slides(swapped)).toHaveLength(2);
    await rest();
    const elsewhere = await plays(`sync(${line("delete", "Téléphone")})`);
    expect(elsewhere.map((p) => p.id)).toContain("row-out");
    expect(elsewhere.map((p) => p.id)).not.toContain("row-close");
  });

  it("a row that closes goes on when a line is chosen", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(own(line("delete", "Prêt auto")));
    const all = await plays(click("[role=option]", "Électricité"), 30);
    expect(all.map((p) => p.id)).toContain("row-close");
  });

  it("the row's menu closes on its words once its line has left", async () => {
    await plan("month=2026-12", 1280);
    await page
      .getByRole("option", { name: /^Netflix/ })
      .click({ button: "right" });
    const menu = page.getByRole("menu", {
      name: "Plus d’actions pour Netflix",
    });
    await menu.waitFor();
    await page.evaluate(own(line("delete", "Netflix")));
    expect(await menu.getByRole("menuitem").count()).toBeGreaterThan(3);
  });
});

describe("the dialogs a press needs", () => {
  it("arrive with their menu, or say so and try again", async () => {
    await plan("month=2026-12", 1280);
    let offline = true;
    await page.route(/ui\/plan\/move-sheet/, (route) =>
      offline ? route.abort() : route.continue(),
    );
    await page.getByRole("option", { name: /^Courses/ }).click({
      button: "right",
    });
    await page.getByRole("menuitem", { name: /Prendre sur/ }).click();
    const retry = page.getByRole("button", { name: "Réessayer" });
    await retry.waitFor();
    offline = false;
    // Chromium keeps a failed module for the document: Next's own loader
    // fetches a chunk again, so only the question asked again is seen here.
    await retry.click();
    await retry.waitFor();
  });

  it("open once their menu was", async () => {
    await plan("month=2026-12", 1280);
    await page.getByRole("option", { name: /^Courses/ }).click({
      button: "right",
    });
    await page.getByRole("menuitem", { name: /Prendre sur/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.waitFor();
    await rest(500);
    const all = await plays(click("dialog button", "Annuler"), 20);
    expect(all.filter((p) => p.on.startsWith("DIALOG"))).not.toEqual([]);
    await rest();
    expect(await sheet.count()).toBe(0);
  });
});

describe("the groups", () => {
  it("each row is 56, its divider included, and opens on 48 at least", async () => {
    for (const width of [390, 1280]) {
      await plan("month=2026-12", width);
      await page.evaluate(
        'world.useRouter().push("/plan?month=2026-12&panel=groups")',
      );
      await rest();
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll("[data-plan-detail] li")].map((row) => [
          row.getBoundingClientRect().height,
          row.querySelector("button")?.getBoundingClientRect().height,
        ]),
      );
      expect(rows.length).toBeGreaterThan(3);
      expect(rows.map(([height]) => height)).toEqual(rows.map(() => 56));
      for (const [, opens] of rows) expect(opens).toBeGreaterThanOrEqual(48);
      await page.close();
    }
  });
});

describe("the archives", () => {
  it("arrive as a pane does, and are at rest on Back and Forward", async () => {
    for (const width of [390, 1280]) {
      await plan("month=2026-12", width);
      const opened = await plays(
        'world.useRouter().push("/plan?archived=1")',
        20,
      );
      // Alone on the page: from the end on a phone, in place beside the rail.
      expect(opened.map((p) => p.props)).toEqual(
        width < 600 ? ["opacity", "translate"] : ["opacity"],
      );
      await rest();
      expect(await plays("history.back()", 60)).toEqual([]);
      await rest();
      expect(await plays("history.forward()", 60)).toEqual([]);
      await page.close();
    }
  });

  it("a line taken out closes its row and leaves the focus on the next", async () => {
    await plan("month=2026-12", 390);
    for (const name of ["Coiffeur", "Animaux"])
      await page.evaluate(`sync(${line("archive", name)})`);
    const opened = await plays('world.useRouter().push("/plan?archived=1")');
    expect(slides(opened)[0]).toContain("calc(1 *");
    await rest();
    const out = page.getByRole("button", { name: /^Désarchiver/ });
    expect(await out.count()).toBeGreaterThanOrEqual(2);
    const left = (await out.count()) - 1;
    await out.first().focus();
    await page.keyboard.press("Enter");
    const all = await plays("0", 10);
    expect(all.map((p) => p.id)).toContain("row-close");
    await rest();
    expect(await out.count()).toBe(left);
    expect(
      await page.evaluate(() =>
        document.activeElement?.getAttribute("aria-label"),
      ),
    ).toMatch(/^Désarchiver/);
  });
});

describe("Ce qui change", () => {
  it("opens the rest under the first ones, and closes it", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate('world.copies("Cadeaux", 6)');
    for (let i = 1; i <= 6; i++)
      await page.evaluate(
        `sync(${line("patch", `Cadeaux ${i}`, `{ startMonth: "2027-0${i + 1}" }`)})`,
      );
    await rest();
    const button = page.getByRole("button", { name: /^Tout voir/ }).last();
    const rows = page.locator("[aria-label=Détail] .plan-change:visible");
    expect(await rows.count()).toBe(8);
    const opens = async (label: string) =>
      on(await plays(click("[aria-label=Détail] button", label)), "obj-panel")
        .filter((p) => p.id === "grid-template-rows")
        .map((p) => p.ms);
    expect(await opens("Tout voir")).toEqual([193]);
    await rest();
    expect(await rows.count()).toBeGreaterThan(8);
    expect(await button.count()).toBe(0);
    expect(await opens("Voir moins")).toEqual([150]);
  });
});

describe("a folded group", () => {
  it("opens its lines, then the page brings them above the dock", async () => {
    await plan("month=2026-12", 390);
    await page.evaluate('world.copies("Cadeaux", 6)');
    await rest();
    const cadeaux = page.locator('button[aria-expanded="false"]', {
      hasText: "Cadeaux",
    });
    await cadeaux.evaluate((el) => {
      const { bottom } = el.getBoundingClientRect();
      scrollBy(0, bottom - innerHeight + 20);
    });
    await rest(100);
    const from = await page.evaluate(() => scrollY);
    await cadeaux.click();
    const opened = await plays("0", 10);
    expect(on(opened, "obj-panel").map((p) => p.id)).toContain(
      "grid-template-rows",
    );
    await rest(1200);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(from);
    // A sync's removal in a folded group draws nothing over the others.
    await page.locator('button[aria-expanded="true"]').first().click();
    await rest();
    const gone = await plays(`sync(${line("delete", "Cadeaux 1")})`);
    expect(gone.filter((p) => p.id === "row-out")).toEqual([]);
  });
});

describe("a line's editor", () => {
  it("its fields open and close with what they depend on", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    await page.getByLabel("Quand", { exact: true }).selectOption("yearly");
    const rows = (await plays("0", 10)).filter(
      (p) => p.id === "grid-template-rows",
    );
    expect(rows.map((p) => p.ms).sort()).toEqual(
      expect.arrayContaining([150, 193]),
    );
  });

  it("asks before it goes, and the question leaves with its motion", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    await page.getByLabel("Quand", { exact: true }).selectOption("monthly");
    await page.evaluate(click("[role=option]", "Loyer"));
    const ask = page.getByRole("alertdialog");
    await ask.waitFor();
    await rest(400);
    const all = await plays(click("dialog button", "Abandonner"), 20);
    expect(all.filter((p) => /DIALOG|pocket-dialog/.test(p.on))).not.toEqual(
      [],
    );
    await rest();
    expect(await ask.count()).toBe(0);
    expect(
      await page.locator("[data-plan-detail] h2").first().textContent(),
    ).toContain("Loyer");
  });

  it("keeps its place and its form's focus when its line is saved", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    const same = await page.evaluateHandle(() =>
      document.querySelector("[data-plan-detail] form"),
    );
    await plays(own(line("patch", "Courses", "{ amount: 4000 }")));
    expect(await same.evaluate((form) => form?.isConnected ?? false)).toBe(
      true,
    );
    expect(
      await page.locator("[data-plan-detail] input").first().inputValue(),
    ).toContain("40");
  });
});
