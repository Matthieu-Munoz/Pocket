import { readFileSync } from "node:fs";
import {
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { LineEditor, lineScope } from "./line-editor";
import { type LineForm, lineFormFromLine } from "./line-form";

const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const local = new TestStore(exampleWorld, TODAY);
const monthInput = monthInputFor(local.state, DEC);
const byName = (name: string) =>
  monthInput.lines.find((l) => l.name === name) as Line;
const courses = byName("Courses");
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

const render = (
  initial: LineForm,
  extra: Partial<Parameters<typeof LineEditor>[0]> = {},
) =>
  plain(
    renderToStaticMarkup(
      <WithLocalStore>
        <LineEditor
          input={monthInput}
          today={TODAY}
          lineId={courses.id}
          initial={initial}
          title={courses.name}
          {...extra}
          groups={monthInput.groups}
          accounts={[]}
          pots={monthInput.pots}
          current={DEC}
          onClose={() => {}}
          onSaved={() => {}}
        />
      </WithLocalStore>,
    ),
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
  it("a weekly line shows _Jour_ under _Quand_: no fixed day, then Monday to Sunday", () => {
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
    expect(html.indexOf(">Quand<")).toBeLessThan(html.indexOf(">Jour<"));
  });

  it("any other frequency: no _Jour_, even with a day kept in the draft", () => {
    const html = render({
      ...lineFormFromLine(courses),
      frequency: "monthly",
      weekDay: 3,
    });
    expect(selectFor(html, "Jour")).toBe("");
  });
});

describe("the field order (plan.md § Line editor)", () => {
  const loyer = byName("Loyer");

  it("an existing line: Montant, Quand, the day; Nom behind _Plus d’options_", () => {
    const html = render(lineFormFromLine(loyer), {
      lineId: loyer.id,
      title: loyer.name,
    });
    const at = (text: string) => {
      const i = html.indexOf(text);
      expect(i, text).toBeGreaterThan(-1);
      return i;
    };
    expect(at(">Montant<")).toBeLessThan(at(">Quand<"));
    expect(at(">Quand<")).toBeLessThan(at(">Prélevé le<"));
    expect(at(">Prélevé le<")).toBeLessThan(at(">Plus d’options"));
    expect(at(">Plus d’options")).toBeLessThan(at(">Nom<"));
  });

  it("a new line: Montant, then Nom, then Quand", () => {
    const html = render(lineFormFromLine(loyer), { lineId: undefined });
    expect(html.indexOf(">Montant<")).toBeLessThan(html.indexOf(">Nom<"));
    expect(html.indexOf(">Nom<")).toBeLessThan(html.indexOf(">Quand<"));
    expect(html).toContain(">Ajouter au plan<");
  });
});

// RC16 (findings ledger), WP-11: one editor, Plan's locked one. The pre-lock
// form (name first, switches, a pinned _Annuler_ / _Enregistrer_ row) is gone.
describe("a line's own icon (D14.6)", () => {
  const loyer = byName("Loyer");
  const field = (html: string) =>
    /<label[^>]*>Icône<\/label>[\s\S]*?<button[^>]*aria-haspopup="dialog"[^>]*>([^<]*)<\/button>/.exec(
      html,
    )?.[1];

  it("_Icône_ sits behind _Plus d’options_ and reads _Celle du groupe_ until one is chosen", () => {
    const html = render(lineFormFromLine(loyer), {
      lineId: loyer.id,
      title: loyer.name,
    });
    expect(html.indexOf(">Plus d’options")).toBeLessThan(
      html.indexOf(">Icône<"),
    );
    expect(field(html)).toBe("Celle du groupe");
  });

  it("names the chosen icon", () => {
    const html = render(lineFormFromLine({ ...loyer, icon: "bolt" }), {
      lineId: loyer.id,
      title: loyer.name,
    });
    expect(field(html)).toBe("Énergie");
  });
});

describe("LineEditor has no non-locked branch", () => {
  const source = readFileSync(
    new URL("./line-editor.tsx", import.meta.url),
    "utf8",
  );

  it("takes the month and today, always", () => {
    expect(source).toMatch(/\n {2}input: MonthInput;/);
    expect(source).toMatch(/\n {2}today: IsoDate;/);
    expect(source).not.toMatch(/if \(input && today\)/);
  });

  it("draws no switch, radio group or pinned button row", () => {
    expect(source).not.toMatch(/from "@\/ui\/system\/(switch|radio-group)"/);
    for (const html of [
      render(lineFormFromLine(byName("Loyer")), { lineId: undefined }),
      render(lineFormFromLine(byName("Loyer")), { lineId: byName("Loyer").id }),
    ]) {
      expect(html).not.toContain('role="switch"');
      expect(html).not.toContain('role="radiogroup"');
      expect(html).not.toContain("sticky bottom-0");
    }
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
            current={DEC}
            lineId={loyer.id}
            initial={lineFormFromLine(loyer)}
            title={loyer.name}
            accounts={[]}
            pots={input.pots}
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

describe("what its pickers can make (PL-31, PL-44 to PL-46)", () => {
  const create = { group: () => {}, pot: () => {}, account: () => {} };
  const saving = {
    ...lineFormFromLine(byName("Loyer")),
    kind: "savings" as const,
  };
  const last = (select: string) =>
    [...select.matchAll(/<option[^>]*>([^<]*)</g)].at(-1)?.[1];

  it("a new line's group and pot can be made there", () => {
    const html = render(saving, { lineId: undefined, create, pots: [] });
    expect(last(selectFor(html, "Groupe"))).toBe("Nouveau groupe");
    expect(last(selectFor(html, "Vers la poche"))).toBe("Nouvelle poche");
    // The pot is made in place: no way out to Comptes, which drops the draft.
    expect(html).not.toContain('href="/accounts"');
  });

  it("a host that can't open the editors offers nothing to make", () => {
    const html = render(saving, { lineId: undefined });
    expect(html).not.toContain("Nouveau groupe");
    expect(html).not.toContain("Nouvelle poche");
  });
});

describe("Renommer (PL-43)", () => {
  it("opens the editor with Nom drawn", () => {
    const form = lineFormFromLine(courses);
    expect(render(form)).toMatch(/<details(?![^>]*open)|aria-expanded="false"/);
    expect(render(form, { renaming: true })).toMatch(
      /<details[^>]* open|aria-expanded="true"/,
    );
  });
});

describe("the months of real spending (PL-48)", () => {
  it("each opens its operations, said with its amount", () => {
    const html = render(lineFormFromLine(courses), {
      operationsHref: (month) => `/activity?month=${month}`,
    });
    expect(html).toMatch(
      /<a[^>]*href="\/activity\?month=2026-11"[^>]*><span class="sr-only">[^<]+ \d[^<]*euros/,
    );
  });

  it("stays one picture where nothing opens (setup)", () => {
    const html = render(lineFormFromLine(courses));
    expect(html).toContain('aria-label="Dépensé, ');
    expect(html).not.toContain("/activity?month=");
  });
});
