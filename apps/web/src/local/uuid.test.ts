// New ids in the browser: UUID v7, accepted by the domain's id schema, in
// creation order.
import { idSchema } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { uuidV7 } from "./uuid";

describe("uuidV7", () => {
  it("is a version 7, RFC 9562 variant UUID the id schema accepts, its time first", () => {
    const id = uuidV7(Date.parse("2026-12-13T10:00:00.000Z"), (n) =>
      new Uint8Array(n).fill(0xff),
    );
    expect(id).toBe("01a26ed8-5100-7fff-bfff-ffffffffffff");
    expect(idSchema.safeParse(id).success).toBe(true);
    expect(uuidV7(1) < uuidV7(2)).toBe(true);
  });
});
