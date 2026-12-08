import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("hashPassword", () => {
  it("produces scrypt$N$r$p$salt$hash with a fresh salt each time", async () => {
    const a = await hashPassword("correct horse");
    const b = await hashPassword("correct horse");
    expect(a).toMatch(/^scrypt\$\d+\$\d+\$\d+\$[\w-]+\$[\w-]+$/);
    expect(a).not.toBe(b);
  });

  it("rejects an empty password", async () => {
    await expect(hashPassword("")).rejects.toThrow();
  });
});

describe("verifyPassword", () => {
  it("accepts the right password and refuses a wrong one", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("correct horsf", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("is false for a tampered hash, and never throws", async () => {
    const hash = await hashPassword("correct horse");
    const parts = hash.split("$");
    const flip = (s: string) => (s[0] === "A" ? "B" : "A") + s.slice(1);
    const tampered = [
      [...parts.slice(0, 5), flip(parts[5])].join("$"), // hash bytes
      [...parts.slice(0, 4), flip(parts[4]), parts[5]].join("$"), // salt
      [parts[0], "16384", ...parts.slice(2)].join("$"), // N
      [parts[0], "3", ...parts.slice(2)].join("$"), // N not a power of two
      [parts[0], String(2 ** 30), ...parts.slice(2)].join("$"), // N absurdly large
      [...parts.slice(0, 5), parts[5].slice(0, 10)].join("$"), // truncated hash
      hash.replace("scrypt$", "bcrypt$"),
      hash.slice(0, 20),
      "",
      "scrypt$$$$$",
      "not a hash at all",
    ];
    for (const bad of tampered) {
      await expect(verifyPassword("correct horse", bad)).resolves.toBe(false);
    }
  });
});
