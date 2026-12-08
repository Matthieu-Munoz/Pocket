// What a screen shows when there's nothing to show (pocket-components § Empty
// state, rebrand spec § Shape): a large pocket in the context's color (Encre,
// or a group's fill) with one Material Symbol inside, one sentence, at most
// one action. Screen variant: centered, `space.12` from the top, 320dp wide
// at most.
import { brandPocket } from "@pocket/shared";
import type { GroupColor } from "@pocket/tokens";
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { PocketShape } from "../system/PocketShape";
import { toneColors } from "../system/pocket-shape";
import { useTheme } from "../theme";

/** The brand pocket (05-shape-elevation § Drawing it), 96dp square. */
const POCKET = brandPocket(size.pocketOutline);

export type EmptyStateProps = {
  icon: SymbolName;
  title: string;
  body?: string;
  /** The pocket's color: Encre by default, or the group the screen is about. */
  tone?: "brand" | GroupColor;
  /** The one obvious next step, if there is one (a tonal or text button). */
  action?: ReactNode;
};

export function EmptyState({
  icon,
  title,
  body,
  tone = "brand",
  action,
}: EmptyStateProps) {
  const theme = useTheme();
  const { colors } = theme;
  const content = toneColors(tone, theme).content;
  return (
    <View style={styles.root}>
      <View style={styles.column}>
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <PocketShape tone={tone} {...POCKET} style={styles.pocket}>
            <View style={styles.icon}>
              <Icon name={icon} size={size.emptyStateIcon} color={content} />
            </View>
          </PocketShape>
        </View>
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
  pocket: { width: size.pocketOutline, height: size.pocketOutline },
  // The symbol sits in the pocket's body, a little above its middle.
  icon: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: space[2],
  },
  center: { textAlign: "center" },
  title: { marginTop: space[4] },
  body: { marginTop: space[2] },
  action: { marginTop: space[6] },
});
