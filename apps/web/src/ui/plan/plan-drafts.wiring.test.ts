// An open draft on the real Plan screen, in Chromium: what a sync, a slow
// form or a question left open can't do to it, and where the focus goes.
import { describe, expect, it } from "vitest";
import {
  amount,
  asks,
  click,
  focused,
  line,
  on,
  open,
  page,
  plan,
  planTests,
  plays,
  rest,
  save,
  stored,
} from "./plan-page.testing";

planTests("plan-drafts");

const abandon = () => page.evaluate(click("dialog[open] button", "Abandonner"));
const override = (name: string, month: string, cents: number) =>
  `sync({ type: "lineOverride.put", lineId: world.idOf("${name}"), month: "${month}", body: { amount: ${cents} } })`;

describe("Abandonner les modifications ?", () => {
  it("goes when a sync starts the form again, which keeps the new amount", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await amount().fill("77");
    await amount().press("Escape");
    await asks().waitFor();
    await page.evaluate(
      `sync(${line("patch", "Courses", "{ amount: 45600 }")})`,
    );
    await rest();
    expect(await asks().count()).toBe(0);
    expect(await amount().inputValue()).toContain("456");
    expect(await save().count()).toBe(0);
  });

  it("goes too when the form starts again on a proposed amount", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(
      `sync(${line("patch", "Loyer", "{ amount: 135000 }")})`,
    );
    await page.evaluate(
      `world.useRouter().push("/plan?month=2026-12&panel=cover&line=" + world.idOf("Cadeaux"))`,
    );
    await rest();
    // _Rattraper_ proposes less: a draft from the start.
    expect(await save().count()).toBe(1);
    await amount().press("Escape");
    await asks().waitFor();
    await page.evaluate(
      `sync(${line("patch", "Cadeaux", "{ amount: 14000 }")})`,
    );
    await rest();
    expect(await save().count()).toBe(1);
    expect(await asks().count()).toBe(0);
  });

  it("never leads to an older amount being saved over a sync's", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await amount().fill("77");
    await amount().press("Escape");
    await asks().waitFor();
    await page.evaluate(
      `sync(${line("patch", "Courses", "{ amount: 45600 }")})`,
    );
    await rest();
    // Whatever is still offered is pressed: the question, then the save.
    if (await asks().count()) await abandon();
    await rest();
    if (await save().count()) await save().click();
    await rest();
    expect(await amount().inputValue()).toContain("456");
    expect((await stored("Courses")).amount).toBe(45600);
  });

  it("pressed right as a sync is drawn, gives up to the sync's amount", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await amount().fill("77");
    await amount().press("Escape");
    await asks().waitFor();
    // Drawn, its effects not run yet: the question is still there.
    await page.evaluate(`(async () => {
      const leave = [...document.querySelectorAll("dialog[open] button")]
        .find((el) => el.textContent.includes("Abandonner"));
      world.sync(${line("patch", "Courses", "{ amount: 45600 }")});
      await Promise.resolve();
      leave.click();
    })()`);
    await rest();
    // The draft is gone with the editor: open again, it has the sync's.
    expect(await page.locator("[data-plan-detail]").count()).toBe(0);
    await open("Courses");
    expect(await amount().inputValue()).toBe("456");
    expect(await save().count()).toBe(0);
  });

  it("goes when the save it stood over lands", async () => {
    await plan("month=2026-12", 1280);
    await open("Loyer");
    await amount().fill("900");
    await page.evaluate("window.slow = 900");
    await save().click();
    await rest(100);
    await page.evaluate(click("[data-plan-detail] button", "close"));
    await asks().waitFor();
    await rest(1500);
    expect(await asks().count()).toBe(0);
    expect((await stored("Loyer")).amount).toBe(90000);
  });

  it("goes with the line a sync deletes", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await amount().fill("77");
    await amount().press("Escape");
    await asks().waitFor();
    await page.evaluate(`sync(${line("delete", "Courses")})`);
    await rest();
    expect(await asks().count()).toBe(0);
  });

  it("isn't asked again once the draft was given up", async () => {
    await plan("month=2026-12", 390);
    await open("Courses");
    await amount().fill("77");
    await rest(100);
    await page.evaluate("history.back()");
    await rest(300);
    await abandon();
    await rest();
    await open("Loyer");
    expect(await asks().count()).toBe(0);
    expect(await amount().inputValue()).toContain("780");
  });

  it("nor after Back gave up a purchase's or a provision's draft", async () => {
    for (const panel of ["split", "provision"]) {
      await plan("month=2026-12", 1280);
      await page.evaluate(
        `world.useRouter().push("/plan?month=2026-12&panel=${panel}")`,
      );
      await rest();
      await amount().fill("300");
      await rest(100);
      await page.evaluate("history.back()");
      await rest(300);
      await abandon();
      await rest();
      await open("Loyer");
      expect(await asks().count()).toBe(0);
      expect(await amount().inputValue()).toContain("780");
      await page.close();
    }
  });

  it("nor after another month was chosen over it", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await amount().fill("77");
    await rest(100);
    await page.evaluate(click('[aria-label="Mois suivant"]'));
    await asks().waitFor();
    await abandon();
    await rest();
    await open("Loyer");
    expect(await asks().count()).toBe(0);
  });

  it("is Plan's own from every form, so it outlives the pane", async () => {
    for (const query of ["", "panel=split", "panel=provision"]) {
      await plan(`month=2026-12&${query}`, 1280);
      if (!query) await open("Courses");
      await amount().fill("300");
      await amount().press("Escape");
      await asks().waitFor();
      const inside = await asks().evaluate((el) =>
        Boolean(el.closest("[data-plan-detail]")),
      );
      expect(inside).toBe(false);
      await abandon();
      await rest();
      expect(await page.locator("[data-plan-detail]").count()).toBe(0);
      await page.close();
    }
  });

  it("comes before a month's amount is removed or changed", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(override("Courses", "2026-12", 5000));
    await open("Courses");
    await amount().fill("77");
    await rest(100);
    const remove = page
      .locator("[data-plan-detail] li button:last-child")
      .first();
    await remove.click();
    await asks().waitFor();
    await page.evaluate(click("dialog[open] button", "Continuer"));
    await rest();
    expect(await amount().inputValue()).toContain("77");
    expect(await remove.count()).toBe(1);
    await page.evaluate(
      click("[data-plan-detail] button", "Changer pour un mois"),
    );
    await asks().waitFor();
    await abandon();
    // The sheet it asked for follows, the draft given up.
    await page.getByRole("dialog", { name: "Changer pour un mois" }).waitFor();
    expect(await amount().inputValue()).not.toContain("77");
    await page.evaluate(click("dialog[open] button", "Annuler"));
    await rest();
    await amount().fill("77");
    await rest(100);
    await remove.click();
    await asks().waitFor();
    await abandon();
    await rest();
    expect(
      await page.locator("[data-plan-detail] li button:last-child").count(),
    ).toBe(0);
  });
});

describe("a month's amount put back by Annuler", () => {
  const undo = () =>
    page.getByRole("button", { name: "Annuler" }).last().click();
  /** Removes the amount of the month at `row` of the open line. */
  const removed = async (row: number) => {
    await page
      .locator("[data-plan-detail] li[data-month] button:last-child")
      .nth(row)
      .click();
    await page
      .getByText(/^Montant .* retiré/)
      .first()
      .waitFor();
    await rest(400);
  };

  it("leaves another line's draft alone, unasked", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(override("Carburant", "2026-12", 5000));
    await open("Carburant");
    await removed(0);
    await open("Loyer");
    await amount().fill("900");
    await rest(100);
    await undo();
    await rest();
    expect(await asks().count()).toBe(0);
    expect(await amount().inputValue()).toBe("900");
    await open("Carburant");
    // Loyer's own draft is what choosing another line asks about.
    await asks().waitFor();
    await abandon();
    await rest();
    expect(await amount().inputValue()).toBe("50");
  });

  it("asks when it replaces the draft of the month shown by then", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(override("Carburant", "2027-01", 5000));
    await open("Carburant");
    await removed(0);
    await page.evaluate(
      'world.useRouter().push("/plan?month=2027-01#line=" + world.idOf("Carburant"))',
    );
    await rest();
    await amount().fill("77");
    await rest(100);
    await undo();
    await asks().waitFor();
    expect(await amount().inputValue()).toBe("77");
    await abandon();
    await rest();
    expect(await amount().inputValue()).toBe("50");
  });
});

describe("a save refused after a sync started the form again", () => {
  const retry = () =>
    page.locator("[data-plan-detail]").getByRole("button", {
      name: "Réessayer",
    });
  /** Courses renamed, its save on its way when `sync` lands, then refused. */
  const refused = async (command: string) => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await page.getByRole("button", { name: "Plus d’options" }).click();
    await rest();
    await page.getByLabel("Nom", { exact: true }).fill("Courses bis");
    await rest(100);
    await page.evaluate("window.slow = 700; window.refuse = true; 0");
    await save().click();
    await rest(200);
    await page.evaluate(command);
    await rest(1200);
    await page.evaluate("window.slow = 0; window.refuse = false; 0");
  };

  it("puts back what was changed, on the new version, for Réessayer", async () => {
    await refused(`sync(${line("patch", "Courses", "{ amount: 45600 }")})`);
    // Untouched, the amount stays the sync's.
    expect(await amount().inputValue()).toBe("456");
    await retry().click();
    await rest();
    expect((await stored("Courses bis")).amount).toBe(45600);
    expect(await retry().count()).toBe(0);
    expect(await save().count()).toBe(0);
  });

  it("says nothing when the sync brought the same change", async () => {
    await refused(
      `sync(${line("patch", "Courses", '{ name: "Courses bis" }')})`,
    );
    expect(await save().count()).toBe(0);
    expect(await retry().count()).toBe(0);
  });

  it("keeps the choice of this month only", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await amount().fill("77");
    await rest(400);
    const only = page
      .locator("[data-plan-detail]")
      .getByRole("radio", { name: "Décembre seulement" });
    expect(await only.isChecked()).toBe(false);
    await only.click();
    expect(await only.isChecked()).toBe(true);
    await page.evaluate("window.slow = 700; window.refuse = true; 0");
    await save().click();
    await rest(200);
    await page.evaluate(
      `sync(${line("patch", "Courses", '{ name: "Marché" }')})`,
    );
    await rest(1200);
    expect(await amount().inputValue()).toBe("77");
    expect(await only.isChecked()).toBe(true);
  });

  it("brings nothing back once the draft was given up", async () => {
    for (const leave of ["menu", "close"]) {
      await plan("month=2026-12", 1280);
      await page.evaluate(override("Carburant", "2026-12", 5000));
      await open("Carburant");
      await amount().fill("77");
      await rest(100);
      await page.evaluate("window.slow = 1500; window.refuse = true; 0");
      await save().click();
      await rest(100);
      if (leave === "close")
        await page.evaluate(click("[data-plan-detail] button", "close"));
      else
        await page
          .locator("[data-plan-detail] li[data-month] button:last-child")
          .first()
          .click();
      await asks().waitFor();
      await abandon();
      await rest(2500);
      if (leave === "close") await open("Carburant");
      expect(await amount().inputValue()).toBe("50");
      expect(await retry().count()).toBe(0);
      expect(await save().count()).toBe(0);
      await page.close();
    }
  });
});

describe("the app's own question", () => {
  const back = async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await amount().fill("77");
    await rest(100);
    await page.evaluate("history.back()");
    await asks().waitFor();
  };

  it("goes once the last draft is no more", async () => {
    for (const command of [
      line("patch", "Courses", "{ amount: 45600 }"),
      line("delete", "Courses"),
    ]) {
      await back();
      await page.evaluate(`sync(${command})`);
      await rest();
      expect(await asks().count()).toBe(0);
      await page.close();
    }
  });

  it("still leaves when Abandonner takes the form away", async () => {
    await back();
    expect(page.url()).toContain("line=");
    await abandon();
    await rest();
    expect(await asks().count()).toBe(0);
    expect(page.url()).not.toContain("line=");
    expect(await page.locator("[data-plan-detail] input").count()).toBe(0);
  });
});

describe("what a picker makes", () => {
  it("goes in the draft as it is by then, not as it was", async () => {
    await plan("month=2026-12", 1280);
    let arrive = () => {};
    const wait = new Promise<void>((done) => {
      arrive = done;
    });
    await page.route(/ui\/plan\/place-dialog/, async (route) => {
      await wait;
      await route.continue();
    });
    await open("Courses");
    await page.getByRole("button", { name: "Plus d’options" }).click();
    await rest(400);
    await page.getByLabel("Genre", { exact: true }).selectOption("savings");
    await rest(400);
    await page.locator('select[id$="-potId"]').selectOption("new-item");
    await amount().fill("77");
    arrive();
    const form = page.locator("dialog[open]");
    await form.waitFor();
    await form.getByLabel(/Nom/).first().fill("Poche test");
    await form.locator("button[type=submit]").click();
    await rest();
    expect(await amount().inputValue()).toContain("77");
    expect(
      await page.locator('select[id$="-potId"] option:checked').textContent(),
    ).toBe("Poche test");
  });

  it("never puts back an amount a sync changed", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await page
      .locator('select[id$="-groupId"]')
      .first()
      .selectOption("new-item");
    await rest(400);
    await page.evaluate(
      `sync(${line("patch", "Courses", "{ amount: 45600 }")})`,
    );
    const form = page.locator("dialog[open]");
    await form.getByLabel(/Nom/).first().fill("Nouveau");
    await form.locator("button[type=submit]").click();
    await rest();
    expect(await amount().inputValue()).toContain("456");
    await save().click();
    await rest();
    expect((await stored("Courses")).amount).toBe(45600);
  });

  it("keeps a provision's fields typed meanwhile", async () => {
    await plan("month=2026-12&panel=provision", 1280);
    await page.locator('select[id$="-billGroupId"]').selectOption("new-item");
    const form = page.locator("dialog[open]");
    await form.waitFor();
    // Typed behind the dialog, as before a slow one is there.
    await page.locator('input[id$="-billName"]').evaluate((el) => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      set?.call(el, "Assurance");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await form.getByLabel(/Nom/).first().fill("Nouveau");
    await form.locator("button[type=submit]").click();
    await rest();
    expect(await page.locator('input[id$="-billName"]').inputValue()).toBe(
      "Assurance",
    );
    expect(
      await page
        .locator('select[id$="-billGroupId"] option:checked')
        .textContent(),
    ).toBe("Nouveau");
  });
});

describe("a sheet that couldn't load", () => {
  const fail = async () => {
    const net = { offline: true };
    await page.route(/ui\/plan\/move-sheet/, (route) =>
      net.offline ? route.abort() : route.continue(),
    );
    await page
      .getByRole("option", { name: /^Courses/ })
      .click({ button: "right" });
    await page.getByRole("menuitem", { name: /Prendre sur/ }).click();
    await page.getByRole("button", { name: "Réessayer" }).waitFor();
    return net;
  };

  it("never opens by itself later", async () => {
    await plan("month=2026-12", 1280);
    const net = await fail();
    net.offline = false;
    // Another row's menu fetches it again, and draws the screen once it is there.
    for (let i = 0; i < 2; i++) {
      await page
        .getByRole("option", { name: /^Carburant/ })
        .click({ button: "right" });
      await rest();
      expect(await page.locator("dialog[open]").count()).toBe(0);
      await page.keyboard.press("Escape");
    }
    await open("Loyer");
    expect(await page.locator("dialog[open]").count()).toBe(0);
  });

  it("opens on Réessayer, and not once the line was left", async () => {
    await plan("month=2026-12", 1280);
    const net = await fail();
    net.offline = false;
    await page.getByRole("button", { name: "Réessayer" }).click();
    await page
      .locator("dialog[open]", { hasText: /Trouver|Prendre|Rattraper/ })
      .waitFor();
    await page.close();
    await plan("month=2026-12", 1280);
    const again = await fail();
    again.offline = false;
    await open("Loyer");
    await page.getByRole("button", { name: "Réessayer" }).click();
    await rest();
    expect(await page.locator("dialog[open]").count()).toBe(0);
  });

  it("nor when it arrives after its line was left", async () => {
    await plan("month=2026-12", 1280);
    let arrive = () => {};
    const wait = new Promise<void>((done) => {
      arrive = done;
    });
    await page.route(/ui\/plan\/move-sheet/, async (route) => {
      await wait;
      await route.continue();
    });
    await page
      .getByRole("option", { name: /^Courses/ })
      .click({ button: "right" });
    await page.getByRole("menuitem", { name: /Prendre sur/ }).click();
    await open("Loyer");
    arrive();
    await rest(1500);
    expect(await page.locator("dialog[open]").count()).toBe(0);
  });
});

describe("the focus", () => {
  it("stays in the pane after a line's last month amount is removed", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(override("Courses", "2027-02", 5000));
    await open("Courses");
    await page
      .locator("[data-plan-detail] li button:last-child")
      .first()
      .focus();
    await page.keyboard.press("Enter");
    await rest(1000);
    expect(await focused()).toBe("Courses");
  });

  it("goes to the next row after Supprimer in the archives' menu", async () => {
    await plan("month=2026-12", 1280);
    for (const name of ["Coiffeur", "Animaux"])
      await page.evaluate(`sync(${line("archive", name)})`);
    await page.evaluate('world.useRouter().push("/plan?archived=1")');
    await rest();
    const more = page.getByRole("button", { name: /^Plus d’actions pour/ });
    const next = await more.nth(1).getAttribute("aria-label");
    await more.first().click();
    // Nothing was logged on it: it goes at once, with _Annuler_.
    await page.getByRole("menuitem", { name: "Supprimer" }).click();
    await rest(1000);
    expect(await focused()).toBe(next);
  });

  it("goes to the next row after Supprimer in a row's menu", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate('world.copies("Carburant", 1)');
    await rest();
    await page
      .getByRole("option", { name: /^Carburant 1/ })
      .click({ button: "right" });
    await page.getByRole("menuitem", { name: "Supprimer" }).click();
    await rest(1000);
    expect(await focused()).not.toBe("page");
  });

  it("isn't taken by a delete that was given up, once a sync does it", async () => {
    await plan("month=2026-12", 1280);
    await page.getByRole("option", { name: /^Courses/ }).focus();
    await page.keyboard.press("Delete");
    await rest(400);
    await page.evaluate(click("dialog[open] button", "Annuler"));
    await rest();
    await open("Loyer");
    await amount().focus();
    await page.evaluate(`sync(${line("delete", "Courses")})`);
    await rest(300);
    expect(await amount().evaluate((el) => el === document.activeElement)).toBe(
      true,
    );
  });

  it("goes to the first line once N lignes commencent is pressed", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate('world.copies("Courses", 1)');
    await page.evaluate(
      `sync(${line("patch", "Courses 1", '{ startMonth: "2027-03" }')})`,
    );
    await rest();
    const all = await plays(click("[data-plan-list] a", "commence"));
    expect(
      on(all, "m-reveal").filter((p) => p.id === "grid-template-rows"),
    ).not.toEqual([]);
    await rest();
    expect(await focused()).toContain("Courses 1");
  });
});

describe("a sync", () => {
  it("fades N lignes commencent in and out, its height at once", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate('world.copies("Courses", 1)');
    await rest();
    for (const month of ["2027-03", "2026-10"]) {
      const all = await plays(
        `sync(${line("patch", "Courses 1", `{ startMonth: "${month}" }`)})`,
      );
      const link = on(all, "m-reveal").map((p) => p.id);
      expect(link).toContain("opacity");
      expect(link).not.toContain("grid-template-rows");
      await rest();
    }
  });

  it("draws the open form's fields at rest", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    const all = await plays(
      `sync(${line("patch", "Courses", '{ frequency: "monthly", weekDay: null }')})`,
    );
    expect(await page.getByLabel("Quand", { exact: true }).inputValue()).toBe(
      "monthly",
    );
    expect(
      on(all, "m-reveal")
        .filter((p) => p.on.includes("«Détail»"))
        .map((p) => p.id),
    ).toEqual([]);
  });
});

describe("the editor", () => {
  it("brings the field to correct into view once its options are open", async () => {
    await plan("month=2026-12", 1280);
    await page.setViewportSize({ width: 1280, height: 420 });
    await open("Loyer");
    const more = page.getByRole("button", { name: "Plus d’options" });
    await more.click();
    await rest();
    await page.getByLabel("Jusqu’à").selectOption("2027-01");
    await page.getByLabel("À partir de").selectOption("2027-03");
    await more.click();
    await rest();
    await page
      .locator("[data-plan-detail]")
      .evaluate((el) => el.scrollTo(0, 0));
    await save().click();
    await rest(1200);
    const seen = await page.getByLabel("Jusqu’à").evaluate((el) => {
      const box = el.getBoundingClientRect();
      const pane = el.closest("[data-plan-detail]")?.getBoundingClientRect();
      return (
        el === document.activeElement &&
        pane !== undefined &&
        box.top >= pane.top &&
        box.bottom <= pane.bottom
      );
    });
    expect(seen).toBe(true);
  });

  it("fades the pot in where the group was", async () => {
    await plan("month=2026-12", 1280);
    await open("Courses");
    await page.getByRole("button", { name: "Plus d’options" }).click();
    await rest();
    await page.getByLabel("Genre", { exact: true }).selectOption("savings");
    const all = await page.evaluate(
      () =>
        document
          .getAnimations()
          .map((play) => (play.effect as KeyframeEffect).target as HTMLElement)
          .filter(
            (el) =>
              el.matches(".m-reveal:not([data-in], [data-out])") &&
              el.querySelector('[id$="-potId"]') !== null,
          ).length,
    );
    expect(all).toBe(1);
  });

  it("marks the saved row, never the copy of one that leaves", async () => {
    await plan("month=2026-12", 1280);
    await open("Loyer");
    await amount().fill("900");
    await rest(100);
    await save().click();
    await rest(100);
    const mark = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter((p) => (p as CSSAnimation).animationName === "plan-mark")
          .map((p) =>
            Boolean(
              ((p.effect as KeyframeEffect).target as Element | null)?.closest(
                "[data-row-out]",
              ),
            ),
          ),
      );
    expect(await mark()).toEqual([false]);
    await page.evaluate(`sync(${line("delete", "Loyer")})`);
    expect(await page.locator("[data-row-out][data-saved]").count()).toBe(1);
    expect(await mark()).toEqual([]);
  });
});
