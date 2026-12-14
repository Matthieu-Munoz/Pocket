import { describe, expect, it } from "vitest";
import { qrMatrix, qrPath } from "./qr";

const code =
  "pocket:pair:v1:0193c7a2-5a1b-7c3d-8e4f-123456789abc:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8:AAECAwQFBgcICQoLDA0ODw";

describe("qrMatrix", () => {
  it("encodes a pairing code in a square of at most 45 modules", () => {
    expect(code.length).toBeLessThan(120);
    const m = qrMatrix(code);
    expect(m.size).toBeLessThanOrEqual(45);
    expect(m.dark).toHaveLength(m.size);
    for (const row of m.dark) expect(row).toHaveLength(m.size);
  });

  it("is the same for the same text", () => {
    expect(qrMatrix(code)).toEqual(qrMatrix(code));
  });

  it("starts with a finder pattern in the top left corner", () => {
    const { dark } = qrMatrix(code);
    expect(dark[0]?.slice(0, 7)).toEqual(Array(7).fill(true));
    expect(dark[1]?.slice(0, 7)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });
});

describe("qrPath", () => {
  it("draws one run per horizontal stretch of dark modules", () => {
    const path = qrPath({
      size: 3,
      dark: [
        [true, true, false],
        [false, false, false],
        [true, false, true],
      ],
    });
    expect(path).toBe("M0 0h2v1h-2z M0 2h1v1h-1z M2 2h1v1h-1z");
  });
});
