import { GROUP_COLORS, GROUP_ICONS, isGroupIcon } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { ICON_NAMES } from "@/ui/system/icon-names";
import {
  GROUP_COLOR_LABELS,
  LOANS_GROUP,
  nextGroupColor,
  STARTER_GROUPS,
} from "./group-style";

describe("starter groups (02-color § Group colors, setup.md § Step 4)", () => {
  it("are the ten starters with their fixed colors and icons", () => {
    expect(STARTER_GROUPS.map((g) => [g.name, g.color, g.icon])).toEqual([
      ["Logement", "ardoise", "cottage"],
      ["Courses", "menthe", "shopping_cart"],
      ["Transport", "bleuet", "directions_car"],
      ["Abonnements", "lilas", "subscriptions"],
      ["Sorties", "abricot", "local_bar"],
      ["Santé", "lagon", "medical_services"],
      ["Animaux", "cacao", "pets"],
      ["Cadeaux", "pivoine", "redeem"],
      ["Épargne", "mimosa", "savings"],
      ["Revenus", "olive", "payments"],
    ]);
    expect(LOANS_GROUP).toEqual({
      name: "Prêts",
      color: "ardoise",
      icon: "account_balance",
    });
  });

  it("every color has its French name", () => {
    expect(Object.keys(GROUP_COLOR_LABELS).sort()).toEqual(
      [...GROUP_COLORS].sort(),
    );
    expect(GROUP_COLOR_LABELS.ardoise).toBe("Ardoise");
  });

  it("the shared icon grid only offers loaded glyphs", () => {
    const loaded = new Set<string>(ICON_NAMES);
    for (const icon of GROUP_ICONS) expect(loaded.has(icon)).toBe(true);
  });

  it("the starter groups' icons are curated ones", () => {
    for (const g of [...STARTER_GROUPS, LOANS_GROUP]) {
      expect(isGroupIcon(g.icon)).toBe(true);
    }
  });
});

describe("nextGroupColor", () => {
  it("takes the next unused color in table order", () => {
    expect(nextGroupColor([])).toBe("ardoise");
    expect(nextGroupColor(["ardoise", "bleuet"])).toBe("ciel");
  });

  it("after the ten starters, gives the colors added since", () => {
    const used = STARTER_GROUPS.map((g) => g.color);
    const given = [];
    for (let i = 0; i < 5; i++) {
      const next = nextGroupColor(used);
      given.push(next);
      used.push(next);
    }
    expect(given).toEqual(["ciel", "pistache", "sable", "corail", "orchidee"]);
  });

  it("repeats colors once all are used, least used first", () => {
    const all = [...GROUP_COLORS];
    expect(nextGroupColor(all)).toBe("ardoise");
    expect(nextGroupColor([...all, "ardoise"])).toBe("bleuet");
  });
});
