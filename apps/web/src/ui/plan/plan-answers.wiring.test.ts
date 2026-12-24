// Plan's answers to the keyboard, in Chromium: where the focus goes when a
// dialog opens and once something is done, and what Enter says of an amount
// that can't be read.
import { describe, expect, it } from "vitest";
import {
  amount,
  asks,
  click,
  focused,
  line,
  open,
  own,
  page,
  plan,
  planTests,
  rest,
  stored,
} from "./plan-page.testing";

planTests("plan-answers");

const more = (name: string) =>
  page.getByRole("button", { name: `Plus d’actions pour ${name}` });
const item = (name: string) =>
  page.locator("[role=menu]:popover-open").getByRole("menuitem", { name });
const row = (name: string) =>
  page.getByRole("option", { name: new RegExp(`^${name},`) });
const undo = () =>
  page.getByRole("status").getByRole("button", { name: "Annuler" });
const inFocus = (what: ReturnType<typeof row>) =>
  what.evaluate((el) => el === document.activeElement);

describe("a dialog opens", () => {
  it.each([900, 420])(
    "on _Nom_ to change a group, on _Continuer_ to leave (%i high)",
    async (height) => {
      await plan("month=2026-12&panel=groups", 1280);
      await page.setViewportSize({ width: 1280, height });
      await more("Logement").click();
      await item("Modifier le groupe").click();
      await rest(300);
      const name = page.getByRole("dialog").getByLabel("Nom", { exact: true });
      expect(await inFocus(name)).toBe(true);
      await page.keyboard.press("Escape");
      await rest();
      await page.evaluate('world.useRouter().push("/plan")');
      await rest();
      await open("Loyer");
      await amount().fill("790");
      await page.keyboard.press("Escape");
      await asks().waitFor();
      expect(await focused()).toBe("Continuer l’édition");
      await page.keyboard.press("Enter");
      await rest();
      expect(await amount().inputValue()).toBe("790");
    },
  );
});

describe("Enter on an amount that can't be read", () => {
  it("says why, in a line's editor, a purchase and a provision", async () => {
    await plan("month=2026-12", 1280);
    await open("Loyer");
    await amount().fill("12a");
    await amount().press("Enter");
    await rest(300);
    const wrong = page.locator("[data-plan-detail] [aria-invalid=true]");
    expect(await wrong.count()).toBe(1);
    expect(await inFocus(amount())).toBe(true);
    expect((await stored("Loyer")).amount).toBe(78000);
    await page.evaluate(click("[data-plan-detail] button", "Annuler"));
    for (const panel of ["split", "provision"]) {
      await page.evaluate(`world.useRouter().push("/plan?panel=${panel}")`);
      await rest();
      expect(await wrong.count()).toBe(0);
      await amount().press("Enter");
      await rest(300);
      expect(await amount().getAttribute("aria-invalid")).toBe("true");
      // On the first field that is wrong: the name is missing too.
      expect(
        await page.evaluate(() => document.activeElement?.ariaInvalid),
      ).toBe("true");
    }
  });

  it("leaves the form alone from the icons opened over it", async () => {
    await plan("month=2026-12", 1280);
    await open("Loyer");
    await amount().fill("");
    const detail = page.locator("[data-plan-detail]");
    await detail.getByRole("button", { name: "Plus d’options" }).click();
    await rest();
    await detail.getByLabel("Icône", { exact: true }).click();
    const icons = page.locator("dialog[open]");
    await icons.getByRole("radio").first().focus();
    await page.keyboard.press("Enter");
    await rest(300);
    expect(await detail.locator("[aria-invalid=true]").count()).toBe(0);
  });
});

describe("the focus after an answer", () => {
  it("stays on the row after _Pas ce mois-ci_, and after its _Annuler_", async () => {
    await plan("month=2027-01", 1280);
    await row("Loyer").click({ button: "right" });
    await item("Pas ce mois-ci").click();
    await undo().waitFor();
    await rest();
    expect(await focused()).toContain("Loyer");
    await undo().click();
    await rest();
    expect(await focused()).toContain("Loyer");
  });

  it("goes back to the editor’s menu after its _Pas ce mois-ci_ is undone", async () => {
    await plan("month=2027-01", 1280);
    await open("Loyer");
    const menu = page
      .getByRole("region", { name: "Détail" })
      .getByRole("button", { name: "Plus d’actions" });
    await menu.click();
    await item("Pas ce mois-ci").click();
    await undo().waitFor();
    await rest();
    expect(await inFocus(menu)).toBe(true);
    // From the keyboard, the end of the page is where _Annuler_ is.
    await undo().focus();
    await page.keyboard.press("Enter");
    await rest();
    expect(await inFocus(menu)).toBe(true);
  });

  it("isn't lost once a line came back", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate('world.copies("Carburant", 1)');
    await rest();
    await row("Carburant 1").focus();
    await page.keyboard.press("Delete");
    await undo().waitFor();
    await rest();
    await undo().click();
    await rest();
    expect(await row("Carburant 1").count()).toBe(1);
    expect(await focused()).not.toBe("page");
  });
});

describe("a month with its own amount", () => {
  it("opens the month's sheet on that month from its row (PL-53)", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(
      own(
        '{ type: "lineOverride.put", lineId: world.idOf("Loyer"), month: "2027-02", body: { amount: 70000 } }',
      ),
    );
    await open("Loyer");
    await page
      .getByRole("region", { name: "Détail" })
      .getByRole("button", { name: /^Février 2027/ })
      .click();
    const sheet = page.getByRole("dialog", { name: "Changer pour un mois" });
    await sheet.waitFor();
    expect(await sheet.getByLabel("Mois").inputValue()).toBe("2027-02");
    await page.keyboard.press("Escape");
    await rest();
    // The button still opens it on the month shown.
    await page.getByRole("button", { name: "Changer pour un mois" }).click();
    expect(await sheet.getByLabel("Mois").inputValue()).toBe("2026-12");
  });
});

describe("a purchase in several payments", () => {
  it("makes its missing group and keeps the draft (PL-31)", async () => {
    await plan("month=2026-12&panel=split", 1280);
    await amount().fill("400");
    const pane = page.getByRole("region", { name: "Détail" });
    await pane.getByLabel("Groupe").selectOption({ label: "Nouveau groupe" });
    const editor = page.getByRole("dialog", { name: "Nouveau groupe" });
    await editor.getByLabel("Nom", { exact: true }).fill("Maison");
    await page.evaluate(`sync(${line("patch", "Loyer", "{ amount: 78100 }")})`);
    await editor.getByRole("button", { name: "Enregistrer" }).click();
    await rest();
    expect(
      await pane.getByLabel("Groupe").locator("option:checked").textContent(),
    ).toBe("Maison");
    expect(await amount().inputValue()).toContain("400");
  });
});

describe("Lignes archivées", () => {
  const archives = async (...names: string[]) => {
    await plan("month=2026-12", 1280);
    for (const name of names)
      await page.evaluate(`sync(${line("archive", name)})`);
    await page.evaluate('world.useRouter().push("/plan?archived=1")');
    await rest();
  };
  const at = (name: string) =>
    page.evaluate(`world.lineOf("${name}")?.archivedAt`);

  it("Annuler puts a restored line back on the day it was archived", async () => {
    await archives("Coiffeur");
    const day = await at("Coiffeur");
    await page.getByRole("button", { name: "Désarchiver Coiffeur" }).click();
    await undo().waitFor();
    expect(await at("Coiffeur")).toBeNull();
    await undo().click();
    await rest();
    expect(await at("Coiffeur")).toBe(day);
  });
});

describe("nothing to choose from yet", () => {
  const clear = (kind: string, command: string) =>
    page.evaluate(`{
      const rows = world.useStoreWriter().state().all("${kind}");
      for (const { id } of rows) sync({ type: "${command}", id });
    }`);

  it("the first line makes its group first, then opens in it (PL-13)", async () => {
    await plan("month=2026-12", 1280);
    await clear("line", "line.delete");
    await clear("group", "group.delete");
    await rest();
    await page
      .getByRole("button", { name: "Ajouter une ligne au plan" })
      .click();
    await item("Dépense à date fixe").click();
    const editor = page.getByRole("dialog", { name: "Nouveau groupe" });
    await editor.getByLabel("Nom", { exact: true }).fill("Maison");
    await editor.getByRole("button", { name: "Enregistrer" }).click();
    await rest();
    expect(
      await page
        .locator("[data-plan-detail]")
        .getByLabel("Groupe")
        .locator("option:checked")
        .textContent(),
    ).toBe("Maison");
  });
});
