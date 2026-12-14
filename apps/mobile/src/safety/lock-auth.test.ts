// The system prompt's answer as the lock reads it (lock-model.ts): only a
// phone without any screen lock is let in without one.
import { describe, expect, it } from "vitest";
import { promptAnswer } from "./lock-auth";

describe("the prompt's answer", () => {
  it("success opens", () => {
    expect(promptAnswer({ success: true })).toBe("success");
  });

  it("no screen lock, no fingerprint, no hardware: let in", () => {
    for (const error of [
      "not_enrolled",
      "passcode_not_set",
      "not_available",
    ] as const)
      expect(promptAnswer({ success: false, error }), error).toBe(
        "unavailable",
      );
  });

  it("cancelled, too many tries, anything else: stays locked", () => {
    for (const error of [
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
