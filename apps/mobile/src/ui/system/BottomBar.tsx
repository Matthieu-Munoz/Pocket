// The pinned bar of a full-screen form (pocket-controls § Buttons: the
// primary button full width, pinned at the bottom above the IME inset;
// patterns § Keyboard and IME). It sits under the screen's scroll view and
// rides on the keyboard while it is up; its bottom inset padding then goes
// behind the keyboard, which covers the navigation bar edge to edge. It
// tells the screen its height, so the scroll view keeps the focused field
// above it (`ScreenScrollView`), and the snackbar, which sits above it.
import { corner, elevation, space } from "@pocket/tokens";
import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { useBottomBarReport } from "./Screen";
import { useSnackbarPanel } from "./snackbar/panel";

export function BottomBar({
  divider = false,
  tray = false,
  gap = space[2],
  children,
}: {
  /** A hairline `outlineVariant` above the bar (setup's steps). */
  divider?: boolean;
  tray?: boolean;
  /** Between the bar's rows (a button and a note under it). */
  gap?: number;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { colors, pocket } = useTheme();
  const report = useBottomBarReport();
  const onPanel = useSnackbarPanel({ behind: insets.bottom });
  // Gone with the bar: the scroll view no longer keeps room for it.
  useEffect(() => () => report?.(0), [report]);
  return (
    <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
      <View
        onLayout={(e) => {
          report?.(e.nativeEvent.layout.height);
          onPanel(e);
        }}
        style={[
          styles.bar,
          {
            gap,
            paddingBottom: space[4] + insets.bottom,
            backgroundColor: tray ? pocket.object : colors.surface,
            ...(tray
              ? {
                  borderTopLeftRadius: corner.largeIncreased,
                  borderTopRightRadius: corner.largeIncreased,
                  elevation: elevation.level3,
                }
              : {}),
          },
          divider
            ? {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.outlineVariant,
              }
            : null,
        ]}
      >
        {children}
      </View>
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: space[4], paddingTop: space[3] },
});
