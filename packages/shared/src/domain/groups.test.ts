import { describe, expect, it } from "vitest";
import {
  type ColorUser,
  colorUsedBy,
  colorUseNote,
  GROUP_COLORS,
  groupColorUsers,
} from "./groups";

const home: ColorUser = { name: "Logement", icon: "cottage", color: "ardoise" };
const loans: ColorUser = {
  name: "Prêts",
  icon: "account_balance",
  color: "ardoise",
};
const car: ColorUser = {
  name: "Transport",
  icon: "directions_car",
  color: "bleuet",
};

describe("the colors groups already use", () => {
  it("keeps the ten first colors where the database has them, new ones after", () => {
    expect(GROUP_COLORS.slice(10)).toEqual([
      "corail",
      "sable",
      "pistache",
      "ciel",
      "orchidee",
    ]);
  });

  it("lists who has each color, in order; a free one has no entry", () => {
    expect(groupColorUsers([home, car, loans])).toEqual({
      ardoise: [home, loans],
      bleuet: [car],
    });
    expect(groupColorUsers([])).toEqual({});
  });

  it("names one or two, counts from three", () => {
    expect(colorUsedBy([home])).toBe("déjà utilisée par Logement");
    expect(colorUsedBy([home, loans])).toBe(
      "déjà utilisée par Logement et Prêts",
    );
    expect(colorUsedBy([home, loans, car])).toBe("déjà utilisée par 3 groupes");
  });

  it("says who has the chosen color, else what the icons mean, else nothing", () => {
    const users = groupColorUsers([home, car]);
    expect(colorUseNote(users, "bleuet")).toBe("Déjà utilisée par Transport.");
    expect(colorUseNote(users, "menthe")).toBe(
      "Une icône marque une couleur déjà prise.",
    );
    expect(colorUseNote({}, "menthe")).toBeNull();
  });
});
