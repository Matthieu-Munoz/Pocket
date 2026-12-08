// The filled button (system-components § Buttons): Expo UI's Compose `Button`,
// `primary` container, `labelLarge` label, full width on Android forms. While
// loading it shows a small loading indicator in place of its label, same width.
import {
  Button as ComposeButton,
  LoadingIndicator,
  Text,
} from "@expo/ui/jetpack-compose";
import {
  size as composeSize,
  testID as composeTestID,
  fillMaxWidth,
  height,
} from "@expo/ui/jetpack-compose/modifiers";
import { size } from "@pocket/tokens";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { PocketHost } from "./PocketHost";

export type FilledButtonProps = {
  label: string;
  onPress: () => void;
  enabled?: boolean;
  loading?: boolean;
  /** Full width (Android forms and sheets). Default true. */
  fullWidth?: boolean;
  testID?: string;
};

export function FilledButton({
  label,
  onPress,
  enabled = true,
  loading = false,
  fullWidth = true,
  testID,
}: FilledButtonProps) {
  const { colors } = useTheme();
  const labelStyle = textStyle("labelLarge");
  return (
    <PocketHost
      matchContents={fullWidth ? { vertical: true } : true}
      style={fullWidth ? { width: "100%" } : undefined}
    >
      <ComposeButton
        onClick={onPress}
        enabled={enabled && !loading}
        colors={{
          containerColor: colors.primary,
          contentColor: colors.onPrimary,
        }}
        modifiers={[
          ...(fullWidth ? [fillMaxWidth()] : []),
          height(size.button),
          ...(testID ? [composeTestID(testID)] : []),
        ]}
      >
        {loading ? (
          <LoadingIndicator
            color={colors.onSurface}
            modifiers={[composeSize(size.buttonProgress, size.buttonProgress)]}
          />
        ) : (
          <Text
            style={{
              fontFamily: labelStyle.fontFamily,
              fontSize: labelStyle.fontSize,
              lineHeight: labelStyle.lineHeight,
              letterSpacing: labelStyle.letterSpacing,
            }}
          >
            {label}
          </Text>
        )}
      </ComposeButton>
    </PocketHost>
  );
}
