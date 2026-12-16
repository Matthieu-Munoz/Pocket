import { ApiError, ERROR_MESSAGES } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { correctWriteMessage } from "./sheets-model";

describe("correctWriteMessage", () => {
  it("an op that may be on the server: _Le serveur ne répond pas…_, nothing written", () => {
    expect(
      correctWriteMessage(new ApiError(0, "server", ERROR_MESSAGES.server)),
    ).toBe(ERROR_MESSAGES.server);
  });
  it("the server's own words otherwise", () => {
    expect(correctWriteMessage(new ApiError(400, "invalid", "Non"))).toBe(
      "Non",
    );
    expect(correctWriteMessage(new Error("boom"))).toBe(ERROR_MESSAGES.network);
  });
});
