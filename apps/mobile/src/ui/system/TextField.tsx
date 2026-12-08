// The filled text field (system-components § Text fields), Expo UI's Compose
// `TextField` with Pocket's tokens: `surfaceContainerHigh` container, label
// and value in the text instances, error text from the caller.
import {
  Icon as ComposeIcon,
  TextField as ComposeTextField,
  IconButton,
  Text,
  type TextFieldImeAction,
  type TextFieldKeyboardType,
  type TextFieldRef,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import {
  testID as composeTestID,
  fillMaxWidth,
  semantics,
} from "@expo/ui/jetpack-compose/modifiers";
import { type Ref, useState } from "react";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { useSymbolSource } from "./Icon";
import { PocketHost } from "./PocketHost";

export type TextFieldProps = {
  label: string;
  /** Called with the text as it changes. */
  onChangeText?: (text: string) => void;
  /** Supporting text under the field. */
  supportingText?: string | null;
  /** Error text under the field; puts the field in its error state. */
  errorText?: string | null;
  /** A password field: masked, with the show/hide toggle, and the `password` autofill hint. */
  password?: boolean;
  keyboardType?: TextFieldKeyboardType;
  imeAction?: TextFieldImeAction;
  /** The IME action key (_Done_, _Go_…) was pressed. */
  onSubmit?: (text: string) => void;
  readOnly?: boolean;
  autoFocus?: boolean;
  testID?: string;
  ref?: Ref<TextFieldRef>;
};

export function TextField({
  label,
  onChangeText,
  supportingText,
  errorText,
  password = false,
  keyboardType,
  imeAction = "done",
  onSubmit,
  readOnly = false,
  autoFocus = false,
  testID,
  ref,
}: TextFieldProps) {
  const { colors } = useTheme();
  const value = useNativeState("");
  const [visible, setVisible] = useState(false);
  const visibilitySource = useSymbolSource(
    visible ? "visibility_off" : "visibility",
  );
  const isError = Boolean(errorText);
  const below = errorText ?? supportingText ?? null;
  const body = textStyle("bodyLarge");
  const small = textStyle("bodySmall");

  const submit = (text: string) => onSubmit?.(text);

  return (
    <PocketHost matchContents={{ vertical: true }} style={{ width: "100%" }}>
      <ComposeTextField
        ref={ref}
        value={value}
        onValueChange={(text) => onChangeText?.(text)}
        singleLine
        autoFocus={autoFocus}
        readOnly={readOnly}
        isError={isError}
        visualTransformation={password && !visible ? "password" : "none"}
        keyboardOptions={{
          keyboardType: password
            ? visible
              ? "passwordVisible"
              : "password"
            : keyboardType,
          autoCorrectEnabled: !password,
          imeAction,
        }}
        keyboardActions={{ onDone: submit, onGo: submit, onSend: submit }}
        textStyle={{
          fontFamily: body.fontFamily,
          fontSize: body.fontSize,
          lineHeight: body.lineHeight,
          letterSpacing: body.letterSpacing,
          color: colors.onSurface,
        }}
        colors={{
          focusedContainerColor: colors.surfaceContainerHigh,
          unfocusedContainerColor: colors.surfaceContainerHigh,
          errorContainerColor: colors.surfaceContainerHigh,
          focusedIndicatorColor: colors.primary,
          unfocusedIndicatorColor: colors.onSurfaceVariant,
          errorIndicatorColor: colors.error,
          cursorColor: colors.primary,
          errorCursorColor: colors.error,
          focusedLabelColor: colors.primary,
          unfocusedLabelColor: colors.onSurfaceVariant,
          errorLabelColor: colors.error,
          focusedSupportingTextColor: colors.onSurfaceVariant,
          unfocusedSupportingTextColor: colors.onSurfaceVariant,
          errorSupportingTextColor: colors.error,
          focusedTrailingIconColor: colors.onSurfaceVariant,
          unfocusedTrailingIconColor: colors.onSurfaceVariant,
          errorTrailingIconColor: colors.error,
        }}
        modifiers={[
          fillMaxWidth(),
          ...(password ? [semantics({ contentType: "password" })] : []),
          ...(testID ? [composeTestID(testID)] : []),
        ]}
      >
        <ComposeTextField.Label>
          <Text style={{ fontFamily: body.fontFamily }}>{label}</Text>
        </ComposeTextField.Label>
        {password && visibilitySource ? (
          <ComposeTextField.TrailingIcon>
            <IconButton onClick={() => setVisible((v) => !v)}>
              <ComposeIcon
                source={visibilitySource}
                size={24}
                contentDescription={
                  visible ? COPY.login.hidePassword : COPY.login.showPassword
                }
              />
            </IconButton>
          </ComposeTextField.TrailingIcon>
        ) : null}
        {below ? (
          <ComposeTextField.SupportingText>
            <Text
              style={{
                fontFamily: small.fontFamily,
                fontSize: small.fontSize,
                lineHeight: small.lineHeight,
                letterSpacing: small.letterSpacing,
              }}
            >
              {below}
            </Text>
          </ComposeTextField.SupportingText>
        ) : null}
      </ComposeTextField>
    </PocketHost>
  );
}
