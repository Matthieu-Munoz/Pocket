import { NARROW_NBSP } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { COPY } from "../copy";

describe("The kit's copy (03-typography § French typography details)", () => {
  it("a narrow no-break space before ? in the discard dialog's title", () => {
    expect(COPY.discard.title).toBe(
      `Abandonner les modifications${NARROW_NBSP}?`,
    );
  });
});
