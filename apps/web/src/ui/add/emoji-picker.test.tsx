import {
  EXPENSE_EMOJIS,
  emojiFile,
  NARROW_NBSP,
  searchEmojis,
} from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  EMOJI_SEARCH,
  EmojiPicker,
  EmojiPickerDialog,
  emojiButtonLabel,
  emojiPickerContent,
  emojiRows,
  nextEmojiCell,
  RECENT_MAX,
  searchKeyAction,
  typesIntoSearch,
} from "./emoji-picker";

const N = EXPENSE_EMOJIS.length;

describe("emojiPickerContent (add.md § The sheet Émoji)", () => {
  it("an empty search: no Récents without history, then the whole set", () => {
    expect(N).toBe(148);
    expect(emojiPickerContent("", [])).toEqual({
      recent: [],
      emojis: EXPENSE_EMOJIS,
      empty: null,
    });
  });

  it("Récents: newest first, each once, only the set's, at most 12", () => {
    const content = emojiPickerContent("", ["💊", "🥐", "💊", "x", "🥖"]);
    expect(content.recent).toEqual(["💊", "🥐", "🥖"]);
    expect(content.emojis).toEqual(EXPENSE_EMOJIS);
    expect(RECENT_MAX).toBe(12);
    expect(emojiPickerContent("", EXPENSE_EMOJIS).recent).toEqual(
      EXPENSE_EMOJIS.slice(0, 12),
    );
  });

  it("a blank search is an empty one", () => {
    expect(emojiPickerContent("   ", ["💊"])).toEqual(
      emojiPickerContent("", ["💊"]),
    );
  });

  it("searching filters by keyword with searchEmojis and hides Récents", () => {
    const content = emojiPickerContent("pai", ["💊"]);
    expect(content.recent).toEqual([]);
    expect(content.emojis).toEqual(searchEmojis("pai"));
    expect(content.emojis).toContain("🥖");
    expect(content.empty).toBeNull();
  });

  it("no match: Aucun émoji pour « xyz », French spacing", () => {
    expect(emojiPickerContent(" xyz ", [])).toEqual({
      recent: [],
      emojis: [],
      empty: `Aucun émoji pour «${NARROW_NBSP}xyz${NARROW_NBSP}»`,
    });
  });
});

describe("emojiRows: the grid's rows, for the arrow keys", () => {
  it("Aucun émoji alone, then Récents and the set, cut by the columns", () => {
    expect(emojiRows(0, 148, 8)).toEqual([1, ...Array(18).fill(8), 4]);
    expect(emojiRows(3, 148, 8)).toEqual([1, 3, ...Array(18).fill(8), 4]);
    expect(emojiRows(12, 10, 6)).toEqual([1, 6, 6, 6, 4]);
    // Nothing found: only Aucun émoji.
    expect(emojiRows(0, 0, 8)).toEqual([1]);
  });
});

describe("nextEmojiCell (add.md § Accessibility, web keyboard)", () => {
  // Cell 0 is Aucun émoji, then the set's emojis, 8 per row.
  const plain = emojiRows(0, N, 8);

  it("left and right move one cell, stopping at the ends", () => {
    expect(nextEmojiCell("ArrowRight", 0, plain)).toBe(1);
    expect(nextEmojiCell("ArrowRight", 5, plain)).toBe(6);
    expect(nextEmojiCell("ArrowLeft", 1, plain)).toBe(0);
    expect(nextEmojiCell("ArrowLeft", 0, plain)).toBe(0);
    expect(nextEmojiCell("ArrowRight", N, plain)).toBe(N);
  });

  it("up and down move a row; Aucun émoji sits above, the search above it", () => {
    expect(nextEmojiCell("ArrowDown", 0, plain)).toBe(1);
    expect(nextEmojiCell("ArrowDown", 3, plain)).toBe(11);
    expect(nextEmojiCell("ArrowUp", 11, plain)).toBe(3);
    expect(nextEmojiCell("ArrowUp", 3, plain)).toBe(0);
    expect(nextEmojiCell("ArrowUp", 0, plain)).toBe(EMOJI_SEARCH);
    // The last row stays put going down.
    expect(nextEmojiCell("ArrowDown", N - 2, plain)).toBe(N - 2);
    // Down onto a shorter last row: its last cell.
    expect(nextEmojiCell("ArrowDown", 1 + 17 * 8 + 6, plain)).toBe(N);
    // Six columns (compact).
    expect(nextEmojiCell("ArrowDown", 3, emojiRows(0, N, 6))).toBe(9);
  });

  it("Récents is its own rows between Aucun émoji and the set", () => {
    // 0 Aucun; 1–3 Récents; 4… the set.
    const rows = emojiRows(3, N, 8);
    expect(nextEmojiCell("ArrowDown", 0, rows)).toBe(1);
    expect(nextEmojiCell("ArrowDown", 2, rows)).toBe(5);
    // Up from the set's first row onto the short Récents row: its last cell.
    expect(nextEmojiCell("ArrowUp", 10, rows)).toBe(3);
    expect(nextEmojiCell("ArrowUp", 5, rows)).toBe(2);
    expect(nextEmojiCell("ArrowRight", 3, rows)).toBe(4);
    expect(nextEmojiCell("ArrowUp", 1, rows)).toBe(0);
  });

  it("Home and End; other keys are not the grid's", () => {
    expect(nextEmojiCell("Home", 20, plain)).toBe(0);
    expect(nextEmojiCell("End", 2, plain)).toBe(N);
    expect(nextEmojiCell("a", 2, plain)).toBeNull();
    expect(nextEmojiCell("Enter", 2, plain)).toBeNull();
    expect(nextEmojiCell(" ", 2, plain)).toBeNull();
  });
});

describe("typesIntoSearch: typing in the grid goes to the search", () => {
  const key = (k: string, mods: Partial<Record<string, boolean>> = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...mods,
  });

  it("letters, digits and Backspace go to the search", () => {
    expect(typesIntoSearch(key("p"))).toBe(true);
    expect(typesIntoSearch(key("É"))).toBe(true);
    expect(typesIntoSearch(key("4"))).toBe(true);
    expect(typesIntoSearch(key("Backspace"))).toBe(true);
  });

  it("Space picks, arrows move, shortcuts stay shortcuts", () => {
    expect(typesIntoSearch(key(" "))).toBe(false);
    expect(typesIntoSearch(key("Enter"))).toBe(false);
    expect(typesIntoSearch(key("ArrowDown"))).toBe(false);
    expect(typesIntoSearch(key("Escape"))).toBe(false);
    expect(typesIntoSearch(key("Tab"))).toBe(false);
    expect(typesIntoSearch(key("a", { ctrlKey: true }))).toBe(false);
    expect(typesIntoSearch(key("c", { metaKey: true }))).toBe(false);
  });
});

describe("searchKeyAction: keys in the search field", () => {
  it("↓ enters the grid: the first match while searching, else Aucun émoji", () => {
    expect(searchKeyAction("ArrowDown", "", "🛍️")).toEqual({
      kind: "focus",
      cell: 0,
    });
    expect(searchKeyAction("ArrowDown", "pain", "🥖")).toEqual({
      kind: "focus",
      cell: 1,
    });
    // Nothing found: Aucun émoji is the only cell.
    expect(searchKeyAction("ArrowDown", "xyz", undefined)).toEqual({
      kind: "focus",
      cell: 0,
    });
  });

  it("Enter picks the first match, only while searching", () => {
    expect(searchKeyAction("Enter", "pain", "🥖")).toEqual({
      kind: "pick",
      emoji: "🥖",
    });
    expect(searchKeyAction("Enter", "", "🛍️")).toBeNull();
    expect(searchKeyAction("Enter", "xyz", undefined)).toBeNull();
  });

  it("Escape clears the search first (the field's own), then closes", () => {
    expect(searchKeyAction("Escape", "pain", "🥖")).toBeNull();
    // Spaces are text the field clears, not an empty field.
    expect(searchKeyAction("Escape", "  ", "🛍️")).toBeNull();
    expect(searchKeyAction("Escape", "", "🛍️")).toEqual({ kind: "close" });
  });

  it("other keys are the field's", () => {
    expect(searchKeyAction("a", "", "🛍️")).toBeNull();
    expect(searchKeyAction("ArrowUp", "pain", "🥖")).toBeNull();
  });
});

describe("EmojiPickerDialog", () => {
  const radios = (html: string) => [
    ...html.matchAll(/role="radio"[^>]*aria-label="([^"]*)"/g),
  ];

  it("titled Émoji: the search, Aucun émoji, Récents, then the set", () => {
    const html = renderToStaticMarkup(
      <EmojiPickerDialog
        open={false}
        onClose={() => {}}
        value="💊"
        onChange={() => {}}
        recent={["🥐", "💊"]}
      />,
    );
    // A dialog (sheet at compact, popover from medium) named by its title.
    expect(html).toMatch(/<dialog[^>]*aria-labelledby="([^"]+)"/);
    expect(html).toContain("pocket-picker");
    expect(html).toMatch(/>Émoji<\/h2>/);
    expect(html).toContain('placeholder="Rechercher un émoji"');
    expect(html).toContain('type="search"');
    // The search comes before the cells.
    expect(html.indexOf("Rechercher un émoji")).toBeLessThan(
      html.indexOf("Aucun émoji"),
    );
    // Aucun émoji first, then Récents (🥐, 💊), then the set.
    const names = radios(html).map((m) => m[1]);
    expect(names).toEqual(["Aucun émoji", "🥐", "💊", ...EXPENSE_EMOJIS]);
    expect(html).toContain(">Récents<");
    expect(html.indexOf(">Récents<")).toBeLessThan(html.indexOf('"🥐"'));
    // Each cell a radio spoken as its emoji; the chosen one checked.
    expect(html).toContain('aria-checked="true" aria-label="💊"');
    expect(html).toContain('aria-checked="false" aria-label="🛍️"');
    expect(html).toContain('aria-checked="false" aria-label="Aucun émoji"');
  });

  it("cells draw the Fluent image, decorative", () => {
    const html = renderToStaticMarkup(
      <EmojiPickerDialog
        open={false}
        onClose={() => {}}
        value={null}
        onChange={() => {}}
        recent={[]}
      />,
    );
    for (const emoji of ["🥖", "💊", "🛍️"]) {
      expect(html).toContain(`/emoji/${emojiFile(emoji)}.webp`);
    }
    expect(html).toContain('alt=""');
    // No history: no Récents; nothing chosen: Aucun émoji is checked.
    expect(html).not.toContain("Récents");
    expect(radios(html)).toHaveLength(N + 1);
    expect(html).toContain('aria-checked="true" aria-label="Aucun émoji"');
  });

  it("out of reach while closed or closing (its exit transition)", () => {
    const at = (open: boolean) =>
      renderToStaticMarkup(
        <EmojiPickerDialog
          open={open}
          onClose={() => {}}
          value={null}
          onChange={() => {}}
        />,
      ).match(/<dialog[^>]*>/)?.[0] ?? "";
    expect(at(false)).toContain('aria-hidden="true"');
    expect(at(false)).toContain("inert");
    expect(at(true)).not.toContain("aria-hidden");
    expect(at(true)).not.toContain("inert");
  });

  it("a sheet at compact: its handle and Fermer", () => {
    const html = renderToStaticMarkup(
      <EmojiPickerDialog
        open={false}
        onClose={() => {}}
        value={null}
        onChange={() => {}}
        recent={[]}
      />,
    );
    expect(html).toContain("h-drag-handle-height");
    expect(html).toContain('aria-label="Fermer"');
    // From medium a popover wide enough for 8 columns of 48px cells.
    expect(html).toContain("medium:grid-cols-[repeat(8,3rem)]");
    // The popover opens where there is more room (above a trigger low in
    // the window) and never taller than that room.
    expect(html).toContain("medium:[position-try-order:most-block-size]");
    expect(html).toContain("calc(100%_-_0.25rem)");
    expect(html).toContain("grid-cols-6");
  });
});

describe("EmojiPicker (the button and its picker)", () => {
  it("the button is spoken Choisir un émoji, then Changer l’émoji", () => {
    expect(emojiButtonLabel(null)).toBe("Choisir un émoji");
    expect(emojiButtonLabel("💊")).toBe("Changer l’émoji");
  });

  it("the button previews the row and opens the dialog Émoji", () => {
    const html = renderToStaticMarkup(
      <EmojiPicker value="💊" onChange={() => {}} recent={["🥐"]} />,
    );
    expect(html).toContain('aria-label="Changer l’émoji"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    // The trigger previews the row: the Fluent image in the dashed avatar,
    // before the dialog.
    const preview = html.indexOf("/emoji/1f48a.webp");
    expect(preview).toBeGreaterThan(-1);
    expect(preview).toBeLessThan(html.indexOf("<dialog"));
    expect(html).toContain(">Récents<");
  });

  it("with none chosen the button shows more_horiz; recent is optional", () => {
    const html = renderToStaticMarkup(
      <EmojiPicker value={null} onChange={() => {}} />,
    );
    expect(html).toContain('aria-label="Choisir un émoji"');
    expect(html).toContain("more_horiz");
    expect(html).not.toContain("Récents");
  });
});
