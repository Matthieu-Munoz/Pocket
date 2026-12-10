import { type Line, type MonthKey, NBSP } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineEditor } from "./line-editor";
import { type LineForm, lineFormFromLine } from "./line-form";

const DEC = "2026-12" as MonthKey;
const courses = exampleWorld.lines.find((l) => l.name === "Courses") as Line;

const render = (initial: LineForm) =>
  renderToStaticMarkup(
    <LineEditor
      lineId={courses.id}
      initial={initial}
      title={courses.name}
      groups={exampleWorld.groups}
      accounts={[]}
      pots={[]}
      rules={exampleWorld.rules}
      month={DEC}
      current={DEC}
      onClose={() => {}}
      onSaved={() => {}}
    />,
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
