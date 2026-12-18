// What TalkBack says on Plan's board (D9, AS-05): every amount in words from
// the cents, never the shown `2 580 €` whose narrow spaces split the number.
import type { MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { bandSpoken, changeSpoken } from "./board-spoken";

describe("Plan's spoken board", () => {
  it("names a band with its total in words", () => {
    expect(
      bandSpoken({ title: "Revenus", total: 258000, clusters: [{}] }),
    ).toBe("Revenus, 2580 euros");
    expect(
      bandSpoken({
        title: "Dépenses à date fixe",
        total: 118848,
        clusters: [{}],
      }),
    ).toBe("Dépenses à date fixe, 1188 euros 48");
  });

  it("names an empty band by its title alone, as it shows no total", () => {
    expect(bandSpoken({ title: "Épargne", total: 0, clusters: [] })).toBe(
      "Épargne",
    );
  });

  it("reads a change's amount with its sign, planned", () => {
    expect(
      changeSpoken({
        month: "2027-01" as MonthKey,
        line: { name: "Salaire" },
        hint: "commence",
        amountLabel: "+2 580 €",
      }),
    ).toBe("janvier, Salaire, commence, plus 2580 euros prévus");
    expect(
      changeSpoken({
        month: "2027-03" as MonthKey,
        line: { name: "Assurance" },
        hint: "",
        amountLabel: "−412,50 €",
      }),
    ).toBe("mars, Assurance, moins 412 euros 50 prévus");
  });
});
