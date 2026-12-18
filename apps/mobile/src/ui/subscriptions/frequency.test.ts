// A renewal's frequency after its amount: shown as the row writes it
// (_/an_, _ / 3 mois_), said in words, never with the slash (TalkBack reads
// _129 euros prévus par an_).
import { describe, expect, it } from "vitest";
import { spokenFrequency } from "./frequency";

describe("spokenFrequency", () => {
  it("says a year and a period in words", () => {
    expect(spokenFrequency("yearly")).toBe("par an");
    expect(spokenFrequency("every3")).toBe("tous les 3 mois");
    expect(spokenFrequency("every6")).toBe("tous les 6 mois");
    expect(spokenFrequency("once")).toBe("une fois");
  });

  it("says nothing more for a monthly line, which shows nothing", () => {
    expect(spokenFrequency("monthly")).toBe("");
  });
});
