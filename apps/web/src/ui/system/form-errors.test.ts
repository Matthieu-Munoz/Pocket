import { describe, expect, it } from "vitest";
import { invalidAnnouncement, invalidFields } from "./form-errors";

describe("invalidAnnouncement (R14, 09-content: _[n] champs à corriger_)", () => {
  it("says nothing for one field: its own error is read when focus lands on it", () => {
    expect(invalidAnnouncement(0)).toBe("");
    expect(invalidAnnouncement(1)).toBe("");
  });

  it("counts the fields when more than one", () => {
    expect(invalidAnnouncement(2)).toBe("2 champs à corriger");
    expect(invalidAnnouncement(3)).toBe("3 champs à corriger");
  });
});

describe("invalidFields", () => {
  it("keeps the fields in error, in the form's order", () => {
    expect(
      invalidFields(["name", "balance", "dueDay"], {
        dueDay: "Choisis un jour entre 1 et 31",
        name: "Donne un nom à ce compte",
        balance: null,
      }),
    ).toEqual(["name", "dueDay"]);
  });
});
