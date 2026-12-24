// FV-10: Plan's add menu leads each item with web's icon.
import { describe, expect, it } from "vitest";
import { planAddMenu } from "./add-menu";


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
          ["Dépense sans date fixe", "shopping_bag"],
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
    for (const item of adds?.slice(0, 5) ?? []) item.onPress();
    expect(kinds).toEqual(["income", "bill", "undated", "spending", "savings"]);
  });
});
