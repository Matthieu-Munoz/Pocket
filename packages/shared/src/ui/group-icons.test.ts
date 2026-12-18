import { describe, expect, it } from "vitest";
import {
  GROUP_ICON_THEMES,
  GROUP_ICONS,
  groupIconLabel,
  isGroupIcon,
  lineIcon,
} from "./group-icons";

describe("group icons (07-iconography § Group icons, R15)", () => {
  it("lists the curated icons by theme, in the book's order", () => {
    expect(GROUP_ICON_THEMES.map((t) => t.label)).toEqual([
      "Maison",
      "Alimentation",
      "Transport",
      "Santé et soins",
      "Vie",
      "Loisirs",
      "Argent",
      "Tech et abonnements",
    ]);
    expect(GROUP_ICON_THEMES[0]?.icons).toEqual([
      "cottage",
      "bolt",
      "water_drop",
      "wifi",
      "chair",
      "cleaning_services",
      "home_repair_service",
    ]);
    expect(GROUP_ICONS).toHaveLength(51);
  });

  it("names each icon in French, every name different", () => {
    expect(groupIconLabel("cottage")).toBe("Maison");
    expect(groupIconLabel("shopping_cart")).toBe("Courses");
    expect(groupIconLabel("redeem")).toBe("Cadeaux");
    expect(groupIconLabel("account_balance")).toBe("Banque");
    const labels = GROUP_ICONS.map(groupIconLabel);
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(label).toMatch(/^\p{Lu}/u);
  });

  it("draws every curated icon with its own glyph (AM16)", () => {
    // shopping_cart and local_grocery_store are one glyph in Material Symbols.
    expect(GROUP_ICONS).not.toContain("local_grocery_store");
    expect(GROUP_ICON_THEMES[1].icons).toEqual([
      "shopping_cart",
      "shopping_basket",
      "restaurant",
      "local_cafe",
      "local_bar",
      "bakery_dining",
    ]);
    expect(groupIconLabel("shopping_basket")).toBe("Épicerie");
    // A group saved with the old name keeps its French name.
    expect(groupIconLabel("local_grocery_store")).toBe("Épicerie");
  });

  it("falls back to Icône for an icon outside the list", () => {
    expect(isGroupIcon("home")).toBe(false);
    expect(groupIconLabel("home")).toBe("Icône");
    expect(isGroupIcon("pets")).toBe(true);
  });

  it("covers the starter groups' icons (setup.md § Step 4)", () => {
    for (const icon of [
      "cottage",
      "shopping_cart",
      "directions_car",
      "subscriptions",
      "local_bar",
      "medical_services",
      "pets",
      "redeem",
      "savings",
      "payments",
    ])
      expect(isGroupIcon(icon), icon).toBe(true);
  });
});

describe("lineIcon (D14)", () => {
  it("a savings line without its own icon: its pot's, as the locks draw it (FY-04)", () => {
    const group = { icon: "savings" };
    const pots = [
      { id: "p1", icon: "flight" },
      { id: "p2", icon: "directions_car" },
    ];
    expect(lineIcon({ icon: null, potId: "p1" }, group, pots)).toBe("flight");
    expect(lineIcon({ potId: "p2" }, group, pots)).toBe("directions_car");
    expect(lineIcon({ icon: "pets", potId: "p1" }, group, pots)).toBe("pets");
    expect(lineIcon({ potId: "gone" }, group, pots)).toBe("savings");
    expect(lineIcon({ potId: "p1" }, group)).toBe("savings");
  });
  it("a line's own icon, else its group's", () => {
    const group = { icon: "cottage" };
    expect(lineIcon({ icon: "pets" }, group)).toBe("pets");
    expect(lineIcon({ icon: null }, group)).toBe("cottage");
    expect(lineIcon({}, group)).toBe("cottage");
  });
  it("no line at all: the group's", () => {
    const group = { icon: "cottage" };
    expect(lineIcon(undefined, group)).toBe("cottage");
    expect(lineIcon(null, group)).toBe("cottage");
  });
});
