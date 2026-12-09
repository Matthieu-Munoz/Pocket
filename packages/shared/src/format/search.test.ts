import { describe, expect, it } from "vitest";
import { amountQuery, SEARCH_FOLD, searchKey } from "./index";

describe("searchKey", () => {
  it("lower-cases and removes French accents", () => {
    expect(searchKey("Vétérinaire")).toBe("veterinaire");
    expect(searchKey("ÉLECTRICITÉ")).toBe("electricite");
    expect(searchKey("Noël à Brûlon, garçon")).toBe("noel a brulon, garcon");
    expect(searchKey("àâäéèêëîïôöùûüÿç")).toBe("aaaeeeeiioouuuyc");
  });

  it("folds decomposed accents (NFD, as some keyboards and pastes send them)", () => {
    const decomposed = "ve\u0301te\u0301rinaire";
    expect(decomposed).toBe("vétérinaire".normalize("NFD"));
    expect(searchKey(decomposed)).toBe(searchKey("vétérinaire"));
    expect(searchKey(decomposed)).toBe("veterinaire");
    expect(searchKey("E\u0301LECTRICITE\u0301")).toBe("electricite");
  });

  it("spells the ligatures out", () => {
    expect(searchKey("ŒUF")).toBe("oeuf");
    expect(searchKey("Œuvre")).toBe("oeuvre");
    expect(searchKey("ex æquo, Æ")).toBe("ex aequo, ae");
  });

  it("matches the SQL fold table (the server builds translate() from it)", () => {
    for (const [from, to] of SEARCH_FOLD) {
      expect(searchKey(from)).toBe(to);
      expect(searchKey(from.toUpperCase())).toBe(to);
    }
  });
});

describe("amountQuery", () => {
  it("reads an exact amount with a comma or a dot", () => {
    expect(amountQuery("12,90")).toEqual({ min: 1290, max: 1290 });
    expect(amountQuery("12.90")).toEqual({ min: 1290, max: 1290 });
    expect(amountQuery("12,4")).toEqual({ min: 1240, max: 1240 });
  });

  it("reads whole euros as every amount from ,00 to ,99", () => {
    expect(amountQuery("12")).toEqual({ min: 1200, max: 1299 });
    expect(amountQuery(" 12 ")).toEqual({ min: 1200, max: 1299 });
  });

  it("ignores thousands spaces", () => {
    expect(amountQuery("1 234,5")).toEqual({ min: 123450, max: 123450 });
  });

  it("is null for text and more than two decimals", () => {
    expect(amountQuery("abc")).toBeNull();
    expect(amountQuery("12,999")).toBeNull();
    expect(amountQuery("")).toBeNull();
    expect(amountQuery("Vétérinaire")).toBeNull();
  });
});
