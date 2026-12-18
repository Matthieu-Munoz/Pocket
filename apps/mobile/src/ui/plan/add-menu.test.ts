// FV-10: Plan's add menu leads each item with web's icon.
import { describe, expect, it, vi } from "vitest";

// board-data's store hooks load Expo; the menu needs only its kind labels.
vi.mock("./pocket-store", () => ({}));
vi.mock("./plan-data", () => ({}));

const { planAddMenu } = await import("./add-menu");

const noop = () => {};

describe("planAddMenu", () => {
  it("gives every item web's icon, in web's order", () => {
    const groups = planAddMenu({
      newLine: noop,
      instalment: noop,
      setAside: noop,
      groups: noop,
    });
    expect(groups.map((g) => g.map((item) => [item.label, item.icon]))).toEqual(
      [
        [
          ["Revenu", "payments"],
          ["Dépense à date fixe", "event_repeat"],
          ["Dépense au fil du mois", "shopping_cart"],
          ["Épargne", "savings"],
          ["Achat en plusieurs fois", "call_split"],
          ["Provision pour une facture", "umbrella"],
        ],
        [["Groupes", "category"]],
      ],
    );
  });

  it("opens a new line of the item's kind", () => {
    const kinds: string[] = [];
    const [adds] = planAddMenu({
      newLine: (kind) => kinds.push(kind),
      instalment: noop,
      setAside: noop,
      groups: noop,
    });
    for (const item of adds?.slice(0, 4) ?? []) item.onPress();
    expect(kinds).toEqual(["income", "bill", "spending", "savings"]);
  });
});
