import { describe, expect, it } from "vitest";
import { CRYPTO_VECTORS } from "../crypto/vectors";
import { idSchema } from "../domain/primitives";
import { idFor } from "./ids";

describe("idFor", () => {
  it.each(
    CRYPTO_VECTORS.ids.map((v) => [v.kind, v.key.join(", "), v] as const),
  )("%s [%s] is the vector's id", (_kind, _key, v) => {
    expect(idFor(v.kind, v.key)).toBe(v.id);
  });

  it("is the same on every call, and a valid UUID v8", () => {
    for (const v of CRYPTO_VECTORS.ids) {
      const id = idFor(v.kind, v.key);
      expect(idFor(v.kind, [...v.key])).toBe(id);
      expect(idSchema.safeParse(id).success).toBe(true);
      expect(id[14]).toBe("8");
      expect("89ab").toContain(id[19]);
    }
  });

  it("folds a tag's case, not its accents", () => {
    expect(idFor("tag", ["Courses"])).toBe(idFor("tag", ["courses"]));
    expect(idFor("tag", ["Courses"])).not.toBe(idFor("tag", ["Côurses"]));
  });

  it("folds a tag to NFC: a decomposed accent is the same tag", () => {
    expect(idFor("tag", ["Léa"])).toBe(idFor("tag", ["Léa"]));
  });

  it("folds only tags: another kind's key keeps its case", () => {
    expect(idFor("monthClose", ["A"])).not.toBe(idFor("monthClose", ["a"]));
  });

  it("tells the kind and the key's parts apart", () => {
    expect(idFor("monthClose", ["2026-11"])).not.toBe(
      idFor("checkIn", ["2026-11"]),
    );
    expect(idFor("carriedEntry", ["a", "b"])).not.toBe(
      idFor("carriedEntry", ["a,b"]),
    );
  });
});
