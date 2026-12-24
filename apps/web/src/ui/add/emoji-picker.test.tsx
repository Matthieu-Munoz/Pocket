import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "@playwright/test";
import {
  EXPENSE_EMOJIS,
  emojiFile,
  NARROW_NBSP,
  searchEmojis,
} from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { compile } from "tailwindcss";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createViteServer } from "vitest/node";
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
    // Nothing to pick: ignored, never left to the browser (it would submit
    // Add's form around the picker).
    expect(searchKeyAction("Enter", "", "🛍️")).toEqual({ kind: "ignore" });
    expect(searchKeyAction("Enter", "xyz", undefined)).toEqual({
      kind: "ignore",
    });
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

  it("Sans nom's picker (D14.7): its own title and what the emoji does", () => {
    const html = renderToStaticMarkup(
      <EmojiPickerDialog
        open={false}
        onClose={() => {}}
        value={null}
        onChange={() => {}}
        title="Émoji de cette dépense"
        supporting="Il s’affiche dans Activité. Il n’est pas retenu."
      />,
    );
    expect(html).toMatch(/>Émoji de cette dépense<\/h2>/);
    expect(html).toMatch(/<dialog[^>]*aria-describedby="([^"]+)"/);
    const id = /aria-describedby="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(
      `id="${id}" class="px-6 pb-2 text-body-medium text-on-surface-variant medium:px-4">Il s’affiche dans Activité. Il n’est pas retenu.<`,
    );
    // Before the search.
    expect(html.indexOf("Il s’affiche")).toBeLessThan(
      html.indexOf("Rechercher un émoji"),
    );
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
      expect(html).toContain(`data-emoji="${emojiFile(emoji)}"`);
    }
    expect(html).toContain('aria-hidden="true"');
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
    // From medium as many columns of 48px cells as fit: 8 in its own width.
    expect(html).toContain("medium:grid-cols-[repeat(auto-fill,3rem)]");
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
    const preview = html.indexOf('data-emoji="1f48a"');
    expect(preview).toBeGreaterThan(-1);
    expect(html).not.toContain("<dialog");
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

// In Chromium: the real picker, rendered by React from a Vite dev server, with
// the app's own CSS (globals.css through Tailwind). What a static render can't
// show: the browser's implicit form submission and the popover's placement.
describe("EmojiPicker in the browser", () => {
  const web = fileURLToPath(new URL("../../../", import.meta.url));
  const require = createRequire(resolve(web, "package.json"));
  let server: Awaited<ReturnType<typeof createViteServer>>;
  let browser: Browser;
  let origin = "";
  let css = "";

  // The harness: ?mode=form is Add's layout (the picker inside a <form> with
  // a submit button; a pick shows in #picked, submits count on
  // window.submits); ?mode=dialog is EmojiPickerDialog alone, no anchor.
  const harness = `
    import { createElement as h, useState } from "react";
    import { createRoot } from "react-dom/client";
    import { flushSync } from "react-dom";
    import { EmojiPicker, EmojiPickerDialog } from "@/ui/add/emoji-picker";
    window.submits = 0;
    function Form() {
      const [emoji, setEmoji] = useState(null);
      return h("form", {
        onSubmit: (e) => { e.preventDefault(); window.submits++; },
        style: { padding: "200px 8px" },
      },
        h(EmojiPicker, { value: emoji, onChange: setEmoji }),
        h("output", { id: "picked" }, emoji ?? ""),
        h("button", { type: "submit" }, "Enregistrer"));
    }
    function Dialog() {
      const [open, setOpen] = useState(false);
      return [
        h("button", { key: "b", type: "button", onClick: () => setOpen(true) }, "Ouvrir"),
        h("button", { key: "r", type: "button", id: "reopen", onClick: () => {
          flushSync(() => setOpen(false));
          flushSync(() => setOpen(true));
        } }, "Rouvrir"),
        h(EmojiPickerDialog, { key: "d", open, onClose: () => setOpen(false), value: null, onChange: () => {} }),
      ];
    }
    const mode = new URLSearchParams(location.search).get("mode");
    createRoot(document.getElementById("root")).render(h(mode === "form" ? Form : Dialog));
  `;
  // next/image and next/link, for a browser without Next.
  const stubs: Record<string, string> = {
    "next/image": `import { createElement } from "react";
      export default function Image({ src, alt, width, height, className }) {
        return createElement("img", { src: typeof src === "string" ? src : src.src, alt, width, height, className });
      }`,
    "next/link": `import { createElement } from "react";
      export default function Link({ href, prefetch, ...rest }) {
        return createElement("a", { href: String(href), ...rest });
      }`,
  };

  beforeAll(async () => {
    server = await createViteServer({
      root: web,
      configFile: false,
      appType: "custom",
      logLevel: "silent",
      cacheDir: resolve(web, "node_modules/.cache/vite-emoji-picker"),
      server: { host: "127.0.0.1", port: 0, hmr: false },
      resolve: {
        alias: [{ find: /^@\//, replacement: `${resolve(web, "src")}/` }],
      },
      define: { "process.env.NODE_ENV": JSON.stringify("development") },
      optimizeDeps: {
        noDiscovery: true,
        include: [
          "react",
          "react/jsx-runtime",
          "react/jsx-dev-runtime",
          "react-dom",
          "react-dom/client",
        ],
      },
      plugins: [
        {
          name: "emoji-picker-harness",
          enforce: "pre",
          resolveId: (id) =>
            id === "virtual:harness" || id in stubs ? `\0${id}` : null,
          load: (id) =>
            id === "\0virtual:harness"
              ? harness
              : (stubs[id.replace("\0", "")] ?? null),
          configureServer: (vite) => {
            vite.middlewares.use((req, res, next) => {
              if (!req.url?.startsWith("/harness")) return next();
              res.setHeader("Content-Type", "text/html");
              res.end(
                '<!doctype html><html lang="fr"><body><div id="root"></div>' +
                  '<script type="module" src="/@id/__x00__virtual:harness"></script></body></html>',
              );
            });
          },
        },
      ],
    });
    await server.listen();
    const address = server.httpServer?.address();
    const port = typeof address === "object" && address ? address.port : 0;
    origin = `http://127.0.0.1:${port}`;

    // globals.css through Tailwind, for every class the picker's files use.
    const load = async (id: string, base: string) => {
      const path = id.startsWith(".")
        ? resolve(base, id)
        : require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
      const content = await readFile(path, "utf8");
      return { path, base: dirname(path), content };
    };
    const globals = resolve(web, "src/app/globals.css");
    const compiler = await compile(await readFile(globals, "utf8"), {
      base: dirname(globals),
      loadStylesheet: load,
    });
    const sources = await Promise.all(
      [
        "src/ui/add/emoji-picker.tsx",
        "src/ui/emoji/emoji.tsx",
        "src/ui/activity/row-avatar.tsx",
        "src/ui/system/search-field.tsx",
        "src/ui/system/field-frame.tsx",
        "src/ui/system/icon-button.tsx",
        "src/ui/system/icon.tsx",
        "src/ui/system/tooltip.tsx",
      ].map((file) => readFile(resolve(web, file), "utf8")),
    );
    css = compiler.build(sources.join(" ").split(/[\s"'`{}]+/));

    browser = await chromium.launch();
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    await server?.close();
  });

  const open = async (mode: "form" | "dialog") => {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 800 },
      reducedMotion: "reduce",
      locale: "fr-FR",
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/harness?mode=${mode}`);
    await page.addStyleTag({ content: css });
    // The harness rendered (or the page's errors, to say why not).
    await expect
      .poll(
        async () =>
          errors.length > 0
            ? errors
            : (await page.locator("#root > *").count()) > 0,
        { timeout: 15_000 },
      )
      .toBe(true);
    return page;
  };
  const submits = (page: Page) =>
    page.evaluate(() => (window as unknown as { submits: number }).submits);
  const dialogBox = async (page: Page) => {
    const dialog = page.getByRole("dialog", { name: "Émoji" });
    await expect.poll(() => dialog.isVisible()).toBe(true);
    const box = await dialog.boundingBox();
    if (!box) throw new Error("the dialog has no box");
    return box;
  };

  it("Enter in the search never submits Add's form (a save is deliberate)", async () => {
    const page = await open("form");
    await page.getByRole("button", { name: "Choisir un émoji" }).click();
    const dialog = page.getByRole("dialog", { name: "Émoji" });
    await expect.poll(() => dialog.isVisible()).toBe(true);
    const search = page.getByRole("searchbox", { name: "Rechercher un émoji" });

    // No match: typing in the grid goes to the search; Enter does nothing.
    await page.keyboard.type("xyz");
    await expect.poll(() => search.inputValue()).toBe("xyz");
    await expect
      .poll(() => dialog.getByRole("status").textContent())
      .toBe(`Aucun émoji pour «${NARROW_NBSP}xyz${NARROW_NBSP}»`);
    await page.keyboard.press("Enter");
    expect(await submits(page)).toBe(0);

    // Empty: Enter does nothing either.
    await search.fill("");
    await search.focus();
    await page.keyboard.press("Enter");
    expect(await submits(page)).toBe(0);
    expect(await dialog.isVisible()).toBe(true);

    // A match: Enter picks it and closes, still without submitting.
    await search.fill("pain");
    await page.keyboard.press("Enter");
    await expect
      .poll(() => page.locator("#picked").textContent())
      .toBe(searchEmojis("pain")[0]);
    await expect.poll(() => dialog.isVisible()).toBe(false);
    expect(await submits(page)).toBe(0);
    await page.context().close();
  }, 60_000);

  it("from medium: under its trigger, or centred without an anchor", async () => {
    // Anchored (EmojiPicker): just under its button.
    const anchored = await open("form");
    const trigger = anchored.getByRole("button", { name: "Choisir un émoji" });
    await trigger.click();
    const button = await trigger.boundingBox();
    const popover = await dialogBox(anchored);
    const bottom = (button?.y ?? 0) + (button?.height ?? 0);
    expect(popover.y).toBeGreaterThanOrEqual(bottom);
    expect(popover.y).toBeLessThan(bottom + 16);
    await anchored.context().close();

    // No anchor: centred in the window, not in its top-left corner.
    const page = await open("dialog");
    await page.getByRole("button", { name: "Ouvrir", exact: true }).click();
    const centred = await dialogBox(page);
    expect(Math.abs(centred.x + centred.width / 2 - 600)).toBeLessThan(2);
    expect(Math.abs(centred.y + centred.height / 2 - 400)).toBeLessThan(2);
    await page.context().close();
  }, 60_000);

  it("stays open when its earlier close event arrives late (G-29)", async () => {
    const page = await open("dialog");
    await page.getByRole("button", { name: "Ouvrir", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Émoji" });
    await expect.poll(() => dialog.isVisible()).toBe(true);
    // Closed and opened again in one task: the close event comes after.
    const closed = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const el = document.querySelector("dialog");
          el?.addEventListener("close", () =>
            setTimeout(() => resolve(!el.open), 50),
          );
          document.getElementById("reopen")?.click();
        }),
    );
    expect(closed).toBe(false);
    expect(await dialog.isVisible()).toBe(true);
    await page.context().close();
  }, 60_000);
});
