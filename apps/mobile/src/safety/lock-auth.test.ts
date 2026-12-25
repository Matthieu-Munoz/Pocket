// The system prompt's answer as the lock reads it (lock-model.ts): only a
// success opens.
import { describe, expect, it } from "vitest";
import { promptAnswer } from "./lock-auth";

describe("the prompt's answer", () => {
  it("success opens", () => {
    expect(promptAnswer({ success: true })).toBe("success");
  });

  it("cancelled, too many tries, a sensor that doesn't answer, anything else: stays locked", () => {
    for (const error of [
      "not_enrolled",
      "passcode_not_set",
      "not_available",
      "user_cancel",
      "system_cancel",
      "app_cancel",
      "lockout",
      "authentication_failed",
      "timeout",
      "unknown",
    ] as const)
      expect(promptAnswer({ success: false, error }), error).toBe("cancel");
  });
});
