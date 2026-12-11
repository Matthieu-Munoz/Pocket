import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  contextMenuHandler,
  Menu,
  type MenuItem,
  type MenuSection,
  menuKeyAction,
  menuLayout,
  menuPointerPosition,
} from "./menu";
import { menuOrder, menuTypeAhead } from "./menu-logic";

vi.mock("@/ui/pocket/use-online", () => ({ useOnline: () => true }));

// The Plan group menu: every item has an icon, whose Material Symbols
// ligature is text in the DOM ("edit", "delete"…), and _Supprimer_ is given
// before the end but drawn last.
const items: MenuItem[] = [
  { label: "Modifier le groupe", icon: "edit", onSelect() {} },
  { label: "Ajouter une ligne", icon: "add", onSelect() {} },
  { label: "Supprimer", icon: "delete", destructive: true, onSelect() {} },
  { label: "Monter", icon: "expand_less", onSelect() {} },
  { label: "Descendre", icon: "expand_more", onSelect() {} },
  { label: "Archiver le groupe", icon: "archive", onSelect() {} },
];

describe("Menu type-ahead on items with icons (system-components § Menus)", () => {
  it("draws the items in menuOrder: regular ones, then the destructive one", () => {
    const html = renderToStaticMarkup(<Menu items={items} />);
    const drawn = [
      ...html.matchAll(
        /role="menuitem"[^>]*>(?:<span[^>]*>[^<]*<\/span>)?([^<]*)</g,
      ),
    ].map((m) => m[1]);
    expect(drawn).toEqual(menuOrder(items).map((i) => i.label));
    // The icon's name is in the item's text: type-ahead must not read it.
    expect(html).toMatch(/>expand_less<\/span>Monter</);
  });

  it("matches the label, not the icon name before it", () => {
    const at = (label: string) =>
      menuOrder(items).findIndex((i) => i.label === label);
    expect(menuTypeAhead("m", -1, items)).toBe(at("Modifier le groupe"));
    expect(menuTypeAhead("m", at("Modifier le groupe"), items)).toBe(
      at("Monter"),
    );
    expect(menuTypeAhead("d", -1, items)).toBe(at("Descendre"));
    expect(menuTypeAhead("s", -1, items)).toBe(at("Supprimer"));
    // "edit", "expand_less": no label starts with e.
    expect(menuTypeAhead("e", -1, items)).toBeNull();
  });
});

// The line editor's ⋮ menu with a one-line group's actions (plan.md, P4):
// _Archiver la ligne_, the _Groupe_ section, then after the divider
// _Supprimer la ligne_.
const editorSections: MenuSection[] = [
  {
    items: [
      { label: "Archiver la ligne", icon: "archive", onSelect() {} },
      {
        label: "Supprimer la ligne",
        icon: "delete",
        destructive: true,
        onSelect() {},
      },
    ],
  },
  {
    title: "Groupe",
    items: [
      { label: "Modifier le groupe", icon: "edit", onSelect() {} },
      { label: "Déplacer", onSelect() {} },
      { label: "Archiver le groupe", icon: "archive", onSelect() {} },
    ],
  },
];

const drawnLabels = (html: string) =>
  [
    ...html.matchAll(
      /role="menuitem"[^>]*>(?:<span[^>]*>[^<]*<\/span>)?([^<]*)</g,
    ),
  ].map((m) => m[1]);

describe("Menu sections (plan.md § line editor, the Groupe section)", () => {
  it("draws each section in order, every destructive item last after one divider", () => {
    const layout = menuLayout({ sections: editorSections });
    expect(layout.drawn.map((i) => i.label)).toEqual([
      "Archiver la ligne",
      "Modifier le groupe",
      "Déplacer",
      "Archiver le groupe",
      "Supprimer la ligne",
    ]);
    const html = renderToStaticMarkup(<Menu sections={editorSections} />);
    expect(drawnLabels(html)).toEqual(layout.drawn.map((i) => i.label));
    // One divider between the sections, one before the destructive item.
    expect(html.match(/<hr/g)).toHaveLength(2);
  });

  it("labels a titled section as a group, its title shown but not read twice", () => {
    const html = renderToStaticMarkup(<Menu sections={editorSections} />);
    expect(html).toMatch(
      /<div role="group" aria-label="Groupe"><div aria-hidden="true"[^>]*>Groupe<\/div>/,
    );
    // The untitled section is not a group.
    expect(html.match(/role="group"/g)).toHaveLength(1);
  });

  it("skips empty sections and their dividers", () => {
    const layout = menuLayout({
      sections: [{ title: "Vide", items: [] }, ...editorSections],
    });
    expect(layout.sections.map((s) => s.title)).toEqual([undefined, "Groupe"]);
  });

  it("draws `items` alone exactly as before (existing callers)", () => {
    expect(renderToStaticMarkup(<Menu items={items} />)).toBe(
      renderToStaticMarkup(<Menu sections={[{ items }]} />),
    );
    expect(menuLayout({ items }).drawn).toEqual(menuOrder(items));
  });

  it("moves through the items across sections in drawn order, wrapping", () => {
    const labels = menuLayout({ sections: editorSections }).drawn.map(
      (i) => i.label,
    );
    const key = (k: string, current: number) =>
      menuKeyAction(k, current, labels);
    expect(key("ArrowDown", -1)).toEqual({ kind: "move", index: 0 });
    expect(key("ArrowDown", 0)).toEqual({ kind: "move", index: 1 });
    expect(key("ArrowDown", 4)).toEqual({ kind: "move", index: 0 });
    expect(key("ArrowUp", 0)).toEqual({ kind: "move", index: 4 });
    expect(key("End", 1)).toEqual({ kind: "move", index: 4 });
    // Type-ahead reads labels across sections: a → Archiver le groupe after Archiver la ligne.
    expect(key("a", 0)).toEqual({ kind: "move", index: 3 });
    expect(key("s", 0)).toEqual({ kind: "move", index: 4 });
  });

  it("closes on Escape (focus back) and on Tab, and ignores keys it doesn't use", () => {
    expect(menuKeyAction("Escape", 2, ["A", "B", "C"])).toEqual({
      kind: "close",
      returnFocus: true,
    });
    expect(menuKeyAction("Tab", 0, ["A"])).toEqual({
      kind: "close",
      returnFocus: false,
    });
    expect(menuKeyAction("a", 0, ["A"], { ctrlKey: true })).toBeNull();
    expect(menuKeyAction("Shift", 0, ["A"])).toBeNull();
  });
});

describe("Menu opened from a right-click (plan.md: the one-line group's row)", () => {
  it("has no visible trigger when contextOnly, and names the menu itself", () => {
    const html = renderToStaticMarkup(
      <Menu contextOnly label="Actions de Loyer" sections={editorSections} />,
    );
    expect(html).not.toContain('aria-haspopup="menu"');
    expect(html).toMatch(/role="menu" aria-label="Actions de Loyer"/);
  });

  it("opens at the pointer, kept inside the window", () => {
    const size = { width: 200, height: 240 };
    const view = { width: 390, height: 844 };
    expect(menuPointerPosition({ x: 40, y: 100 }, size, view)).toEqual({
      left: 40,
      top: 100,
    });
    // Too close to the end edge: shifted back in, 8px from it.
    expect(menuPointerPosition({ x: 300, y: 100 }, size, view)).toEqual({
      left: 182,
      top: 100,
    });
    // Too close to the bottom: opens above the pointer.
    expect(menuPointerPosition({ x: 40, y: 700 }, size, view)).toEqual({
      left: 40,
      top: 460,
    });
    // No room above either: 8px from the top.
    expect(
      menuPointerPosition(
        { x: 40, y: 200 },
        { width: 200, height: 600 },
        { width: 390, height: 640 },
      ),
    ).toEqual({ left: 40, top: 8 });
  });

  // Offline, a one-line group's row menu loses every write (plan-screen's
  // `writable`): a right-click then leaves the browser's own menu, it
  // doesn't open an empty popover.
  it("a right-click with no item to show: no handler, the browser's menu stays", () => {
    const open = vi.fn();
    expect(
      contextMenuHandler(
        { sections: [{ items: [] }, { title: "Groupe", items: [] }] },
        open,
      ),
    ).toBeUndefined();
  });

  it("a right-click with items opens the menu at the pointer", () => {
    const open = vi.fn();
    const handler = contextMenuHandler({ sections: editorSections }, open);
    const event = { clientX: 4, clientY: 8 };
    handler?.(event);
    expect(open).toHaveBeenCalledWith(event);
  });
});
