// An archived pot in _Comptes archivés_, nested under its account (Phase 6
// plan, Open questions 1; the audit's A1): its avatar indented to the
// account's name, name and balance muted, meta _Archivée_, _Désarchiver_.
import type { PotWithBalance } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { amountTextStyle, textStyle } from "../fonts";
import { useTheme } from "../theme";
import { archivedPotView } from "./archived-model";
import type { AvatarLook } from "./comptes-model";
import { PotAvatar } from "./parts";

export function ArchivedPotRow({
  pot,
  look,
  trailing,
}: {
  pot: PotWithBalance;
  look: Extract<AvatarLook, { kind: "pot" }>;
  /** _Désarchiver_. */
  trailing: ReactNode;
}) {
  const { colors } = useTheme();
  const view = archivedPotView(pot);
  const muted = colors.onSurfaceVariant;
  return (
    <View testID="archived-pot" style={styles.row}>
      <View accessible accessibilityLabel={view.spoken} style={styles.main}>
        <PotAvatar look={look} />
        <View style={styles.text}>
          <View style={styles.split}>
            <Text
              style={[textStyle("bodyLarge"), styles.name, { color: muted }]}
            >
              {view.name}
            </Text>
            <Text style={[amountTextStyle("body", "real"), { color: muted }]}>
              {view.balance}
            </Text>
          </View>
          <Text style={[textStyle("bodyMedium"), { color: muted }]}>
            {view.meta}
          </Text>
        </View>
      </View>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  // Under the account's name: 16 + 40 + 16.
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listTwoLine,
    paddingStart: space[4] + size.avatar + space[4],
    paddingEnd: space[2],
    paddingVertical: space[2],
    gap: space[2],
  },
  main: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  split: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: space[2],
  },
  name: { flexShrink: 1 },
});
