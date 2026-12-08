import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Menu, type MenuItem } from "./menu";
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
