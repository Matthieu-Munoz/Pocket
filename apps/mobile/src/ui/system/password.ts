// The password field's input props (rebrand spec § Accessibility: keep the
// autofill hints on login). Showing the text keeps the hints, so autofill
// still offers the saved password with the text visible.
import type { TextInputProps } from "react-native";

export type PasswordInputProps = Required<
  Pick<
    TextInputProps,
    | "secureTextEntry"
    | "autoComplete"
    | "textContentType"
    | "autoCapitalize"
    | "autoCorrect"
  >
>;

export function passwordInputProps(visible: boolean): PasswordInputProps {
  return {
    secureTextEntry: !visible,
    autoComplete: "current-password",
    textContentType: "password",
    autoCapitalize: "none",
    autoCorrect: false,
  };
}
