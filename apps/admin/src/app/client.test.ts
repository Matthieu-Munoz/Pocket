import { expect, it } from "vitest";
import { failureSummary } from "./client";

it.each([
  [0, 0, "Aucune mesure"],
  [0, 5000, "0 % des requêtes"],
  [1, 5000, "< 0,1 % des requêtes"],
  [1, 1000, "0,1 % des requêtes"],
  [1, 10, "10 % des requêtes"],
  [1, 3, "33,3 % des requêtes"],
  [999, 1000, "99,9 % des requêtes"],
  [4999, 5000, "> 99,9 % des requêtes"],
  [5000, 5000, "100 % des requêtes"],
] as const)(
  "shows %i failures out of %i requests",
  (failures, attempts, expected) => {
    expect(failureSummary(failures, attempts)).toBe(expected);
  },
);
