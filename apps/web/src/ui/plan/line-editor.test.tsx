import {
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
  NARROW_NBSP,
  NBSP,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { LineEditor, lineScope, monthAmountFor } from "./line-editor";
import { type LineForm, lineFormFromLine } from "./line-form";

const DEC = "2026-12" as MonthKey;
const courses = exampleWorld.lines.find((l) => l.name === "Courses") as Line;

const byName = (name: string) =>
  exampleWorld.lines.find((l) => l.name === name) as Line;
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

const render = (
  initial: LineForm,
  extra: Partial<Parameters<typeof LineEditor>[0]> = {},
) =>
  renderToStaticMarkup(
    <WithLocalStore>
      <LineEditor
        lineId={courses.id}
        initial={initial}
        title={courses.name}
        {...extra}
        groups={exampleWorld.groups}
        accounts={[]}
        pots={[]}
        rules={exampleWorld.rules}
        month={DEC}
        current={DEC}
        onClose={() => {}}
        onSaved={() => {}}
      />
    </WithLocalStore>,
  );

/** The `<select>` under the label `label`, or "" when the field isn't drawn. */
const selectFor = (html: string, label: string) => {
  const id = new RegExp(`<label[^>]*for="([^"]+)"[^>]*>${label}<`).exec(
    html,
  )?.[1];
  if (!id) return "";
  return (
    new RegExp(`<select[^>]*id="${id}"[^>]*>[\\s\\S]*?</select>`).exec(
      html,
    )?.[0] ?? ""
  );
};

describe("the line editor's _Jour_ (owner round, Task WW1)", () => {
  it("a weekly line shows _Jour_ under _Fréquence_: no fixed day, then Monday to Sunday", () => {
    const html = render(lineFormFromLine(courses));
    const select = selectFor(html, "Jour");
    expect(select).not.toBe("");
    const options = [
      ...select.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g),
    ];
    expect(options.map((o) => [o[1], o[2]])).toEqual([
      ["", "Pas de jour fixe"],
      ["1", "Lundi"],
      ["2", "Mardi"],
      ["3", "Mercredi"],
      ["4", "Jeudi"],
      ["5", "Vendredi"],
      ["6", "Samedi"],
      ["7", "Dimanche"],
    ]);
    expect(select).toMatch(/<option value="" selected="">/);
    // In the form's order: after _Fréquence_, before _Plus d’options_.
    expect(html.indexOf(">Fréquence<")).toBeLessThan(html.indexOf(">Jour<"));
  });

  it("the sentence follows the day: 140 € in décembre on Wednesdays", () => {
    const html = render({ ...lineFormFromLine(courses), weekDay: 3 });
    expect(selectFor(html, "Jour")).toMatch(
      /<option value="3" selected="">Mercredi</,
    );
    expect(html).toContain(
      `35${NBSP}€ chaque mercredi, soit 140${NBSP}€ en décembre (4 mercredis)`,
    );
  });

  it("no day: today's sentence, 155 €", () => {
    const html = render(lineFormFromLine(courses));
    expect(html).toContain(
      `35${NBSP}€ chaque semaine, soit 155${NBSP}€ en décembre`,
    );
  });

  it("any other frequency: no _Jour_, even with a day kept in the draft", () => {
    const html = render({
      ...lineFormFromLine(courses),
      frequency: "monthly",
      weekDay: 3,
    });
    expect(selectFor(html, "Jour")).toBe("");
    expect(html).not.toContain(">Jour<");
  });
});

describe("the pinned _Annuler_ / _Enregistrer_ (plan.md § Line editor)", () => {
  const footer = (html: string) =>
    /<div class="([^"]*sticky bottom-0[^"]*)"/.exec(html)?.[1] ?? "";

  it("sits on the pane's surface, so the fields scroll under it, not through it", () => {
    const cls = footer(render(lineFormFromLine(courses)));
    expect(cls).not.toBe("");
    // The page's surface in Plan's pane; setup's form dialog is bg-object.
    expect(cls).toMatch(/(?:^|\s)bg-surface(?:\s|$)/);
    expect(cls).toContain("in-[.pocket-dialog]:bg-object");
    expect(cls).not.toContain("bg-inherit");
  });
});

describe("the field order (plan.md § Line editor, audit P11)", () => {
  const loyer = byName("Loyer");

  it("an existing line in Plan: Montant, Fréquence, the day, Nom, Genre collapsed, Groupe", () => {
    const html = plain(
      render(lineFormFromLine(loyer), {
        lineId: loyer.id,
        title: loyer.name,
        amountFirst: true,
      }),
    );
    const at = (text: string) => {
      const i = html.indexOf(text);
      expect(i, text).toBeGreaterThan(-1);
      return i;
    };
    expect(at(">Montant<")).toBeLessThan(at(">Fréquence<"));
    expect(at(">Fréquence<")).toBeLessThan(at(">Prélevé le<"));
    expect(at(">Prélevé le<")).toBeLessThan(at(">Nom<"));
    expect(at(">Nom<")).toBeLessThan(at("Genre : Dépense à date fixe"));
    expect(at("Genre : Dépense à date fixe")).toBeLessThan(at(">Groupe<"));
  });

  it("_Genre_ is one row: the kind's name and _Changer_, spoken _Genre : Dépense à date fixe_ and _Changer le genre_", () => {
    const html = render(lineFormFromLine(loyer), {
      lineId: loyer.id,
      amountFirst: true,
    });
    expect(html).not.toContain('role="radiogroup"');
    expect(html).toContain(
      `<span class="sr-only">Genre${NBSP}: Dépense à date fixe</span>`,
    );
    expect(html).toMatch(/aria-label="Changer le genre"[^>]*>[\s\S]*?Changer</);
  });

  it("a new line keeps the radio group first: Nom, Genre, Groupe, then Montant", () => {
    const html = render(lineFormFromLine(loyer), { lineId: undefined });
    expect(html).toContain('role="radiogroup"');
    expect(html.indexOf(">Nom<")).toBeLessThan(html.indexOf(">Groupe<"));
    expect(html.indexOf(">Groupe<")).toBeLessThan(html.indexOf(">Montant<"));
  });
});

describe("one _Dépense_, then _Quand ?_ (owner round 3)", () => {
  const radios = (html: string) =>
    [
      ...html.matchAll(/<input[^>]*type="radio"[^>]*value="([^"]*)"[^>]*>/g),
    ].map((m) => [m[1], / checked=""/.test(m[0])]);
  const as = (kind: LineForm["kind"]) =>
    plain(
      render(
        { ...lineFormFromLine(byName("Loyer")), kind },
        { lineId: undefined },
      ),
    );

  it("_Genre_ has three radios; _Dépense_ shows _Quand ?_ right under it", () => {
    const html = as("bill");
    expect(radios(html)).toEqual([
      ["income", false],
      ["expense", true],
      ["savings", false],
      ["fixed", true],
      ["flowing", false],
    ]);
    const order = [
      ">Genre<",
      ">Revenu<",
      ">Dépense<",
      ">Épargne<",
      ">Quand ?<",
      ">À date fixe<",
      ">Loyer, abonnements : retiré du reste à dépenser dès le début du mois.<",
      ">Au fil du mois<",
      ">Courses, essence : retiré quand tu dépenses.<",
      ">Groupe<",
    ].map((text) => html.indexOf(text));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("_Revenu_ and _Épargne_ ask nothing more", () => {
    for (const kind of ["income", "savings"] as const) {
      const html = as(kind);
      expect(radios(html).map((r) => r[0])).toEqual([
        "income",
        "expense",
        "savings",
      ]);
      expect(html).not.toContain(">Quand ?<");
    }
  });

  it("_À date fixe_ has its day, _Abonnement_, _Payé avec une poche_, and no week", () => {
    const html = as("bill");
    for (const label of ["Prélevé le", "Abonnement", "Payé avec une poche"])
      expect(html).toContain(`>${label}<`);
    expect(html).not.toContain(">Chaque semaine<");
    expect(html).not.toContain("Reporter le reste");
  });

  it("_Au fil du mois_ offers _Chaque semaine_ and _Report_, and no day", () => {
    const html = as("spending");
    expect(html).toContain(">Chaque semaine<");
    expect(html).toContain(">Reporter le reste au mois suivant<");
    for (const label of ["Prélevé le", "Abonnement", "Payé avec une poche"])
      expect(html).not.toContain(`>${label}<`);
  });
});

describe("the sentence names the month's amount (plan.md § Line editor, P10)", () => {
  const cadeaux = byName("Cadeaux");
  const month = { month: DEC, planned: 12000, carried: 3000, override: null };

  it("Cadeaux in décembre: _120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre_", () => {
    const html = render(lineFormFromLine(cadeaux), {
      lineId: cadeaux.id,
      monthAmount: month,
    });
    expect(plain(html)).toContain(
      "120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre",
    );
    expect(html).toContain(`${NARROW_NBSP};`);
  });

  it("the usual amount edited: a carried month follows it; a new schedule drops it", () => {
    const start = lineFormFromLine(cadeaux);
    expect(monthAmountFor(month, start, { ...start, amount: 13000 })).toEqual({
      ...month,
      planned: 13000,
    });
    expect(monthAmountFor(month, start, start)).toBe(month);
    expect(
      monthAmountFor(month, start, { ...start, frequency: "yearly" }),
    ).toBeUndefined();
    const override = { ...month, override: 9000, planned: 9000 };
    expect(monthAmountFor(override, start, { ...start, amount: 13000 })).toBe(
      override,
    );
  });
});

// setup.md § Step 5 (D10): in setup the amount changes the line itself, the
// tray has no margin of its own and nothing leads out to Abonnements.
describe("the locked editor in setup step 5", () => {
  const TODAY = "2026-12-10" as IsoDate;
  const store = new TestStore(exampleWorld, TODAY);
  const input = monthInputFor(store.state, DEC);
  const loyer = input.lines.find((l) => l.name === "Loyer") as Line;
  const edit = (setup: boolean, amount: number) =>
    plain(
      renderToStaticMarkup(
        <WithLocalStore>
          <LineEditor
            input={input}
            today={TODAY}
            month={DEC}
            current={DEC}
            lineId={loyer.id}
            initial={lineFormFromLine(loyer)}
            title={loyer.name}
            accounts={[]}
            pots={input.pots}
            rules={input.rules}
            groups={input.groups}
            prefillAmount={amount}
            hosted={setup}
            setup={setup}
            onSaved={() => {}}
            onClose={() => {}}
          />
        </WithLocalStore>,
      ),
    );

  it("Plan offers the month scope and its margin; setup offers neither", () => {
    const plan = edit(false, 70000);
    expect(plan).toContain("Dès décembre");
    expect(plan).toContain("Marge de décembre");
    const setup = edit(true, 70000);
    expect(setup).not.toContain("Dès décembre");
    expect(setup).not.toContain("Décembre seulement");
    expect(setup).not.toContain("Marge de");
    expect(setup).toContain(">Enregistrer<");
  });

  it("setup never leads out to Abonnements", () => {
    expect(edit(false, 70000)).toContain("Voir tous les abonnements");
    expect(edit(true, 70000)).not.toContain("Voir tous les abonnements");
  });

  it("in setup 0 is not a skipped month: the scope says the line itself changes", () => {
    const start = lineFormFromLine(loyer);
    const plan = lineScope({
      input,
      stored: loyer,
      start,
      form: { ...start, amount: 0 },
    });
    expect(plan).toEqual({ recurring: true, scoped: true, skip: true });
    const setup = lineScope({
      input,
      stored: loyer,
      start,
      form: { ...start, amount: 0 },
      setup: true,
    });
    expect(setup).toEqual({ recurring: false, scoped: false, skip: false });
  });
});
