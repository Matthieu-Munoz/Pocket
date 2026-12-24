// _C’était quoi ?_ on the web (quick add, Task W2; add.md § Web layout, §
// Accessibility): the search is a combobox driving a listbox of rows, at
// most eight suggestions then _Sans nom, hors plan_; named rows carry the
// emoji button, _Créer « … »_ its _Ligne…_.

import { NARROW_NBSP } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { oneAtATime, WHAT_LABEL, WhatList } from "./what-list";
import type { WhatRow } from "./what-rows";

const row = (over: Partial<WhatRow> & Pick<WhatRow, "key" | "title">) =>
  ({
    pick: { kind: "none" },
    subtitle: null,
    trailing: null,
    avatar: { kind: "unplanned", emoji: null },
    spoken: `${over.title}, enregistrer`,
    named: false,
    emoji: null,
    ...over,
  }) as WhatRow;

const ROWS: WhatRow[] = [
  row({
    key: "name:carrefour",
    title: "Carrefour",
    subtitle: "Courses",
    trailing: { text: "reste 13 €", pencil: false },
    named: true,
    emoji: "🛒",
    spoken: "Carrefour, Courses, reste 13 euros, enregistrer",
    pick: {
      kind: "name",
      name: "Carrefour",
      memory: { lineId: null, emoji: "🛒", accountId: null },
    },
  }),
  row({
    key: "line:sorties",
    title: "Sorties",
    trailing: { text: "20 € de plus", pencil: false, over: true },
  }),
  row({
    key: "create",
    title: "Créer « Pressing »",
    subtitle: "Hors plan",
    named: true,
    emoji: "👔",
  }),
  row({ key: "none", title: "Sans nom, hors plan" }),
];

function html(props: Partial<Parameters<typeof WhatList>[0]> = {}): string {
  return renderToStaticMarkup(
    <WhatList
      id="w"
      rows={ROWS}
      query=""
      onQuery={() => {}}
      active={0}
      onActive={() => {}}
      selectedKey={null}
      onPick={() => {}}
      onEmoji={() => {}}
      onLine={() => {}}
      onAllLines={() => {}}
      showAllLines
      {...props}
    />,
  );
}

describe("WhatList", () => {
  it("a combobox named C’était quoi ? driving the listbox of rows", () => {
    const out = html();
    expect(out).toContain('role="combobox"');
    expect(out).toContain(`placeholder="${WHAT_LABEL}"`);
    expect(WHAT_LABEL).toBe(`C’était quoi${NARROW_NBSP}?`);
    expect(out).toContain('aria-controls="w-list"');
    expect(out).toContain('aria-activedescendant="w-row-0"');
    expect(out).toMatch(/id="w-list"[^>]*role="listbox"/);
    const options = [...out.matchAll(/role="option"/g)];
    expect(options).toHaveLength(4);
  });

  it("each row is one option, named with its action; the last is Sans nom", () => {
    const out = html();
    // Seen once, said once: the visible parts are hidden, the sentence read.
    expect(out).toContain(
      '<span class="sr-only">Carrefour, Courses, reste 13 euros, enregistrer</span>',
    );
    expect(out).not.toMatch(/role="option"[^>]*aria-label=/);
    const labels = [
      ...out.matchAll(/<span class="sr-only">([^<]+)<\/span><\/div>/g),
    ].map((m) => m[1]);
    expect(labels.at(-1)).toBe("Sans nom, hors plan, enregistrer");
    // What's left; no red near money.
    expect(out).toContain("reste 13 €");
    expect(out).not.toMatch(/text-error/);
  });

  it("over its plan: the overspend tag, the hatch swatch then _20 € de plus_ in ink weight 600 (round 2, item 7)", () => {
    const out = html();
    // Hidden from the tree with the rest of the row's parts: the row's
    // sentence says _20 euros de dépassement_.
    const tag = out.match(
      /<span aria-hidden="true"[^>]*><span class="([^"]*)"[^>]*><span aria-hidden="true" class="([^"]*)"[^>]*><\/span>20 € de plus<\/span><\/span>/,
    );
    expect(tag).not.toBeNull();
    const [, tagClass = "", swatchClass = ""] = tag ?? [];
    for (const c of [
      "rounded-small",
      "bg-surface-container-high",
      "text-amount-small",
      "font-semibold",
      "text-over",
    ])
      expect(tagClass.split(" ")).toContain(c);
    expect(tagClass).not.toMatch(/text-pencil|text-error/);
    // The swatch: 12px of the bar's hatch on `pocket.overTrack`.
    expect(swatchClass.split(" ")).toEqual(
      expect.arrayContaining(["size-3", "bg-over-track"]),
    );
    expect(out).not.toContain("−20");
  });

  it("the highlighted row follows `active`; saving rows are not selected", () => {
    const out = html({ active: 2 });
    expect(out).toContain('aria-activedescendant="w-row-2"');
    expect(out).toMatch(/id="w-row-2"[^>]*aria-selected="true"/);
    expect(out).toMatch(/id="w-row-0"[^>]*aria-selected="false"/);
  });

  it("edit mode: the selected row, whatever is highlighted", () => {
    const out = html({ selectedKey: "line:sorties", active: 0 });
    expect(out).toMatch(/id="w-row-1"[^>]*aria-selected="true"/);
    expect(out).toMatch(/id="w-row-0"[^>]*aria-selected="false"/);
  });

  it("named rows and Créer carry the emoji button; Créer its Ligne…; bare rows none", () => {
    const out = html();
    // Carrefour and Créer: an emoji chosen, so _Changer l’émoji_.
    expect([
      ...out.matchAll(/aria-label="Émoji, [^"]+ · Changer l’émoji"/g),
    ]).toHaveLength(2);
    // Sans nom's is its avatar (D14.7), below.
    expect(out).not.toContain("Émoji, Sans nom, hors plan");
    expect(out).toContain(">Ligne…<");
    // The buttons sit outside the listbox (a listbox holds options only).
    const list = out.slice(
      out.indexOf('role="listbox"'),
      out.indexOf("Toutes les lignes"),
    );
    const options = list.slice(0, list.indexOf("max-compact-small:flex-col"));
    expect(options).not.toContain("<button");
  });

  // Decision 3: right click and the context-menu key open it (e2e add.spec).
  it("a row with a name has a menu, its line then its emoji; without lines the emoji alone (LG-14)", () => {
    const menus = (out: string) =>
      [...out.matchAll(/role="menu" aria-label="([^"]+)"/g)].map((m) => m[1]);
    const items = (out: string) =>
      [
        ...out.matchAll(
          /role="menuitem"[^>]*>(?:<span[\s\S]*?<\/span>)?([^<]+)</g,
        ),
      ].map((m) => m[1]);
    const out = html();
    expect(menus(out)).toEqual(["Carrefour", "Créer « Pressing »"]);
    expect(items(out)).toEqual([
      "Ligne…",
      "Changer l’émoji",
      "Ligne…",
      "Changer l’émoji",
    ]);
    expect(items(html({ showAllLines: false }))).toEqual([
      "Changer l’émoji",
      "Changer l’émoji",
    ]);
  });

  describe("Sans nom, hors plan: its avatar is the emoji button (D14.7)", () => {
    const none = ROWS.findIndex((r) => r.key === "none");
    const button = (out: string) =>
      out.match(
        /<button[^>]*aria-label="Émoji de cette dépense, Sans nom, hors plan"[^>]*>[\s\S]*?<\/button>/,
      )?.[0] ?? "";
    it("one button, named for what it does, outside the listbox, on the row's avatar", () => {
      const out = html();
      expect(button(out)).not.toBe("");
      expect(button(out)).toContain('aria-haspopup="dialog"');
      const list = out.slice(
        out.indexOf('role="listbox"'),
        out.indexOf(`id="w-row-${none}"`),
      );
      expect(list).not.toContain("Émoji de cette dépense");
      // Its own target over the avatar's place, in the row's grid row.
      expect(out).toMatch(
        new RegExp(
          `style="grid-row:${none + 1}"[^>]*class="[^"]*col-start-1[^"]*"[^>]*>\\s*<button[^>]*aria-label="Émoji de cette dépense`,
        ),
      );
    });
    it("no emoji: the quiet add_reaction glyph in the dashed circle", () => {
      expect(button(html())).toContain(">add_reaction<");
      expect(button(html())).toContain("border-dashed");
    });
    it("an emoji chosen: the circle shows it", () => {
      const rows = ROWS.map((r) =>
        r.key === "none"
          ? { ...r, emoji: "🍕", avatar: { kind: "unplanned", emoji: "🍕" } }
          : r,
      ) as WhatRow[];
      const b = button(html({ rows }));
      expect(b).not.toContain("add_reaction");
      expect(b).toContain('data-emoji="1f355"');
    });
  });

  it("Toutes les lignes after the list, when there are lines", () => {
    expect(html()).toContain(">Toutes les lignes<");
    expect(html({ showAllLines: false })).not.toContain("Toutes les lignes");
  });

  it("disabled (saving, offline): options say so", () => {
    expect(html({ disabled: true })).toMatch(
      /role="option"[^>]*aria-disabled="true"/,
    );
  });
});

describe("oneAtATime (a tap that lands twice saves once)", () => {
  it("ignores calls while the first is in flight, then takes the next", async () => {
    let release: () => void = () => {};
    const save = vi.fn(
      (_value: string) =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const once = oneAtATime(save);
    const first = once("a");
    void once("b");
    void once("c");
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("a");
    release();
    await first;
    void once("d");
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe("each row's trailing ends on the field's edge (WT6a)", () => {
  const out = html();
  const option = (key: string) => {
    const i = ROWS.findIndex((r) => r.key === key);
    const m = out.match(new RegExp(`<div id="w-row-${i}"[^>]*class="([^"]*)"`));
    return m?.[1] ?? "";
  };
  it("a row with no button spans the buttons' columns too", () => {
    expect(option("line:sorties")).toContain("col-span-3");
    // Sans nom's button is its avatar, not a trailing one (D14.7).
    expect(option("none")).toContain("col-span-3");
  });
  it("a row with only its emoji leaves just the emoji's column; Créer leaves both", () => {
    expect(option("name:carrefour")).toContain("col-span-2");
    expect(option("create")).toContain("col-span-1");
  });
  it("the buttons sit in their own row, in the last columns", () => {
    expect(out).toContain("grid-cols-[minmax(0,1fr)_auto_auto]");
    expect(out).not.toContain("max-[25rem]");
  });
});

describe("Toutes les lignes opens a dialog (WT14)", () => {
  it("shows no in-place expand_more: it opens a dialog, as the other pickers' buttons", () => {
    const out = html();
    const button = out.slice(out.lastIndexOf("<button"));
    expect(button).toContain("Toutes les lignes");
    expect(button).toContain('aria-haspopup="dialog"');
    expect(button).not.toContain("expand_more");
  });
});
