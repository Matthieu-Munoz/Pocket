import { describe, expect, it } from "vitest";
import { changeDirection } from "./cross-fade-logic";

describe("changeDirection", () => {
  it.each([
    [100, 250, 1],
    [250, 100, -1],
    [100, 100, 0],
    // As drawn: an expense's text grows though its cents go below zero.
    ["12,50 €", "71,20 €", 1],
    ["1 250 €", "980 €", -1],
    ["−20 €", "−5 €", 1],
    ["Rien dépensé", "4,20 €", 1],
    ["Reste 20 €", "Reste 20,00 €", 0],
    ["Courant", "Joint", 0],
  ] as const)("%s → %s: %s", (from, to, direction) => {
    expect(changeDirection(from, to)).toBe(direction);
  });
});
