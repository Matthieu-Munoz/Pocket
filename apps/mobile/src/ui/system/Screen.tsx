// A tab or detail screen: `surface` page, edge to edge, with the small top app
// bar (system-components § Top app bars) padded below the status bar. Native
// tabs already pad the bottom inset on Android. On top-level screens the
// title's first word gets the highlighter swipe (rebrand spec § Surligneur),
// drawn in React Native inside the native bar.
import { RNHostView, Text, TopAppBar } from "@expo/ui/jetpack-compose";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { textStyle } from "../fonts";
import { TitleSwipe } from "../pocket/TitleSwipe";
import { useTheme } from "../theme";
import { PocketHost } from "./PocketHost";

export type ScreenProps = {
  /** The top app bar title (`titleLarge`); no bar when omitted. */
  title?: string;
  /** A tab's own screen: the title gets the highlighter swipe. */
  topLevel?: boolean;
  children?: ReactNode;
};

export function Screen({ title, topLevel = false, children }: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const titleStyle = textStyle("titleLarge");
  return (
    <View
      style={[
        styles.root,
        { backgroundColor: colors.surface, paddingTop: insets.top },
      ]}
    >
      {title ? (
        <PocketHost matchContents={{ vertical: true }} style={styles.bar}>
          <TopAppBar
            windowInsets={{ start: 0, top: 0, end: 0, bottom: 0 }}
            colors={{
              containerColor: colors.surface,
              titleContentColor: colors.onSurface,
            }}
          >
            <TopAppBar.Title>
              {topLevel ? (
                <RNHostView matchContents>
                  <View style={styles.titleHost}>
                    <TitleSwipe
                      title={title}
                      textStyle={titleStyle}
                      color={colors.onSurface}
                      header
                    />
                  </View>
                </RNHostView>
              ) : (
                <Text
                  maxLines={1}
                  overflow="ellipsis"
                  style={{
                    fontFamily: titleStyle.fontFamily,
                    fontSize: titleStyle.fontSize,
                    lineHeight: titleStyle.lineHeight,
                    letterSpacing: titleStyle.letterSpacing,
                  }}
                >
                  {title}
                </Text>
              )}
            </TopAppBar.Title>
          </TopAppBar>
        </PocketHost>
      ) : null}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { width: "100%" },
  titleHost: { alignSelf: "flex-start", paddingHorizontal: 4 },
  content: { flex: 1 },
});
