// _Toutes les lignes_ (pocket-components § Line picker; actions round
// LG-17, LG-18, LG-19): the search drives a listbox, the line chosen now is
// marked, and the last row makes the line that isn't there.
import { addBundle, type Id, type IsoDate, NARROW_NBSP } from "@pocket/shared";
import {
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import {
  recordsFromWorld,
  stateFromRecords,
} from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addDataFrom } from "./add-local";
import { LineList, lineChoices } from "./line-picker";

const data = addDataFrom(
  addBundle(stateFromRecords(recordsFromWorld(exampleWorld)), {
    today: "2026-12-10" as IsoDate,
  }),
);
const choices = (over: Partial<Parameters<typeof lineChoices>[0]> = {}) =>
  lineChoices({
    data,
    mode: "expense",
    query: "",
    offerUnplanned: true,
    offerNew: true,
    ...over,
  });

describe("lineChoices", () => {
  it("Hors plan, the lines in plan order, then Nouvelle ligne…", () => {
    const all = choices();
    expect(all[0]).toEqual({ kind: "none", label: "Hors plan" });
    expect(all.at(-1)).toEqual({ kind: "new", label: "Nouvelle ligne…" });
    expect(all.some((c) => c.kind === "line" && c.label === "Courses")).toBe(
      true,
    );
  });
  it("a search with no line of that name ends with its creation", () => {
    expect(choices({ query: "Pressing" })).toEqual([
      {
        kind: "new",
        label: `Créer la ligne «${NARROW_NBSP}Pressing${NARROW_NBSP}»`,
      },
    ]);
    // An exact name is that line: nothing to create.
    expect(choices({ query: "courses" }).map((c) => c.kind)).toEqual(["line"]);
  });
  it("a host that can't make one, and a transfer, don't offer it", () => {
    for (const none of [{ offerNew: false }, { mode: "transfer" as const }])
      expect(choices(none).some((c) => c.kind === "new")).toBe(false);
  });
});

describe("LineList", () => {
  const html = (over: Partial<Parameters<typeof LineList>[0]> = {}) =>
    renderToStaticMarkup(
      <LineList
        id="p"
        data={data}
        mode="expense"
        planned={new Map()}
        query=""
        onQuery={() => {}}
        offerUnplanned
        offerNew
        current={undefined}
        onPick={() => {}}
        onNew={() => {}}
        {...over}
      />,
    );
  const options = (out: string) =>
    [...out.matchAll(/<div[^>]*role="option"[^>]*>/g)].map((m) => m[0]);

  it("the search is a combobox over the listbox, the first row highlighted", () => {
    const out = html();
    expect(out).toMatch(/role="combobox"/);
    expect(out).toContain('aria-controls="p-list"');
    expect(out).toContain('aria-activedescendant="p-0"');
    expect(out).toMatch(/id="p-list"[^>]*role="listbox"/);
  });
  it("the line chosen now is selected, checked and highlighted", () => {
    const out = html({ current: X.lines.courses as Id });
    const on = options(out).filter((o) => o.includes('aria-selected="true"'));
    expect(on).toHaveLength(1);
    const id = on[0]?.match(/id="(p-\d+)"/)?.[1];
    expect(out).toContain(`aria-activedescendant="${id}"`);
    expect(out).toContain(">check<");
  });
  it("Hors plan chosen is marked; nothing chosen yet marks nothing", () => {
    expect(options(html({ current: null }))[0]).toContain(
      'aria-selected="true"',
    );
    expect(html()).not.toContain('aria-selected="true"');
  });
  it("no result says so above the creation", () => {
    const out = html({ query: "Pressing" });
    expect(out.indexOf("Aucune ligne pour")).toBeGreaterThan(0);
    expect(out.indexOf("Aucune ligne pour")).toBeLessThan(
      out.indexOf("Créer la ligne"),
    );
  });
});
