import { NARROW_NBSP } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { ADD_COPY } from "./copy";

describe("Add's copy (03-typography § French typography details)", () => {
  it("a narrow no-break space before ? in the discard dialog's title", () => {
    expect(ADD_COPY.discardTitle).toBe(
      `Abandonner les modifications${NARROW_NBSP}?`,
    );
  });
});
