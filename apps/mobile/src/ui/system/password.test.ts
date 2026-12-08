import { describe, expect, it } from "vitest";
import { passwordInputProps } from "./password";

describe("passwordInputProps", () => {
  it("masks the password and keeps the autofill hints", () => {
    expect(passwordInputProps(false)).toEqual({
      secureTextEntry: true,
      autoComplete: "current-password",
      textContentType: "password",
      autoCapitalize: "none",
      autoCorrect: false,
    });
  });

  it("shows the text without losing the autofill hint", () => {
    expect(passwordInputProps(true).secureTextEntry).toBe(false);
    expect(passwordInputProps(true).autoComplete).toBe("current-password");
  });
});
