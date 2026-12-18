// What a screen or a list shows when there's nothing to show (pocket-components
// § Empty state).
// - Screen: a large pocket in the context's color (Encre, or a group's fill)
//   with one Material Symbol inside, one sentence as the heading, at most one
//   action; centered, `space.12` from the top, 320dp wide at most.
// - Section (inline): the sentence only, `bodyMedium` `onSurfaceVariant`,
//   start aligned, no pocket, an optional text button (_Aucune ligne dans ce
//   groupe_, _Tout est passé ce mois-ci_).
// - Lock: the locked screens' `.nil` (activite/act.css:19,
//   abonnements/rap.css:17): one `bodyLarge` sentence in pencil, centred,
//   14 dp above one button, padded 56/16, no pocket (Activité's empty
//   month, Abonnements' none yet).
import { brandPocket } from "@pocket/shared";
import type { GroupColor } from "@pocket/tokens";
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { textStyle } from "../fonts";
import { Icon, type SymbolName } from "../system/Icon";
import { PocketShape } from "../system/PocketShape";
import { toneColors } from "../system/pocket-shape";
import { useTheme } from "../theme";
import { emptyStateLook } from "./empty-state";

/** The brand pocket (05-shape-elevation § Drawing it), 96dp square. */
const POCKET = brandPocket(size.pocketOutline);

type Common = {
  /** The one sentence: the screen variant's heading, or the section's line. */
  title: string;
  /** The one obvious next step, if there is one (a tonal or text button; text only in a section). */
  action?: ReactNode;
};

export type EmptyStateProps =
  | (Common & {
      variant?: "screen";
      icon: SymbolName;
      body?: string;
      /** The pocket's color: Encre by default, or the group the screen is about. */
      tone?: "brand" | GroupColor;
    })
  | (Common & {
      variant: "section";
      /** Where the line sits in its list (e.g. aligned with a group's name). */
      style?: StyleProp<ViewStyle>;
    })
  | (Common & { variant: "lock" });

export function EmptyState(props: EmptyStateProps) {
  if (props.variant === "section") return <SectionEmpty {...props} />;
  if (props.variant === "lock") return <LockEmpty {...props} />;
  return <ScreenEmpty {...props} />;
}

function LockEmpty({ title, action }: Common) {
  const { pocket } = useTheme();
  return (
    <View testID="empty-lock" style={styles.lock}>
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.center,
          { color: pocket.pencil },
        ]}
      >
        {title}
      </Text>
      {action ? (
        // A Button hugs its start (`alignSelf`), which the column's
        // `alignItems` doesn't override: the holder centres it (RA-05).
        <View testID="empty-lock-action" style={styles.lockAction}>
          {action}
        </View>
      ) : null}
    </View>
  );
}

function SectionEmpty({
  title,
  action,
  style,
}: Extract<EmptyStateProps, { variant: "section" }>) {
  const { colors } = useTheme();
  const look = emptyStateLook("section");
  return (
    <View style={[styles.section, style]}>
      <Text
        style={[
          textStyle(look.role),
          { color: colors[look.color], textAlign: look.align },
        ]}
      >
        {title}
      </Text>
      {action ? <View style={styles.sectionAction}>{action}</View> : null}
    </View>
  );
}

function ScreenEmpty({
  icon,
  title,
  body,
  tone = "brand",
  action,
}: Extract<EmptyStateProps, { icon: SymbolName }>) {
  const theme = useTheme();
  const { colors } = theme;
  const look = emptyStateLook("screen");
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
            textStyle(look.role),
            styles.title,
            { color: colors[look.color], textAlign: look.align },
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
    maxWidth: size.emptyStateMaxWidth,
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
  lock: {
    alignItems: "center",
    gap: size.emptyStateLockGap,
    paddingVertical: size.emptyStateLockPaddingBlock,
    paddingHorizontal: space[4],
  },
  lockAction: { alignSelf: "center" },
  section: {
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    alignItems: "flex-start",
  },
  // A text button's label lines up with the sentence: its pill's padding
  // (space.4) sits out in the margin.
  sectionAction: { marginLeft: -space[4] },
});
