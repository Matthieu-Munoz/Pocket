// What a screen shows when there's nothing to show (pocket-components § Empty
// state): one icon, one sentence, at most one action. Screen variant: centered,
// `space.12` from the top, 320dp wide at most.
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";

export type EmptyStateProps = {
  icon: SymbolName;
  title: string;
  body?: string;
  /** The one obvious next step, if there is one (a filled tonal or text button). */
  action?: ReactNode;
};

export function EmptyState({ icon, title, body, action }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.root}>
      <View style={styles.column}>
        <Icon
          name={icon}
          size={size.emptyStateIcon}
          color={colors.onSurfaceVariant}
        />
        <Text
          accessibilityRole="header"
          style={[
            textStyle("headlineSmall"),
            styles.center,
            styles.title,
            { color: colors.onSurface },
          ]}
        >
          {title}
        </Text>
        {body ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              styles.center,
              styles.body,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {body}
          </Text>
        ) : null}
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center", paddingTop: space[12] },
  column: {
    alignItems: "center",
    maxWidth: 320,
    paddingHorizontal: space[4],
  },
  center: { textAlign: "center" },
  title: { marginTop: space[4] },
  body: { marginTop: space[2] },
  action: { marginTop: space[6] },
});
