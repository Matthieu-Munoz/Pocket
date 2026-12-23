// An archived pot in _Comptes archivés_, nested under its account (Phase 6
// plan, Open questions 1; the audit's A1): its avatar indented to the
// account's name, name and balance muted, meta _Archivée_, _Désarchiver_.
import { COMPTES_COPY, type PotWithBalance } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { amountTextStyle, textStyle } from "../fonts";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { archivedPotView } from "./archived-model";
import type { AvatarLook } from "./comptes-model";
import { Money, PotAvatar, splitStyles, useNameMin } from "./parts";

export function ArchivedPotRow({
  pot,
  look,
  action,
  onPress,
}: {
  pot: PotWithBalance;
  look: Extract<AvatarLook, { kind: "pot" }>;
  /** _Désarchiver_, under the row (audit X2: the balance stays last). */
  action: ReactNode;
  /** Its operations. */
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const view = archivedPotView(pot);
  const muted = colors.onSurfaceVariant;
  // The name beside its balance as on the other rows: a word's width at
  // least, the balance under it when both don't fit (from 130 % always).
  const nameMin = useNameMin();
  return (
    <View testID="archived-pot" style={styles.row}>
      <RingPressable
        ring={{ radius: corner.small }}
        accessible
        accessibilityRole="button"
        accessibilityLabel={view.spoken}
        accessibilityHint={COMPTES_COPY.operations}
        android_ripple={{
          color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        }}
        onPress={onPress}
        style={styles.main}
      >
        <PotAvatar look={look} />
        <View style={styles.text}>
          <View style={splitStyles.split}>
            <Text
              style={[
                textStyle("bodyLarge"),
                splitStyles.name,
                nameMin,
                { color: muted },
              ]}
            >
              {view.name}
            </Text>
            <Money
              text={view.balance}
              style={[amountTextStyle("body", "real"), { color: muted }]}
            />
          </View>
          <Text style={[textStyle("bodyMedium"), { color: muted }]}>
            {view.meta}
          </Text>
        </View>
      </RingPressable>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Under the account's name: 16 + 40 + 16; the balance on the account's.
  row: {
    justifyContent: "center",
    minHeight: size.listTwoLine,
    paddingStart: space[4] + size.avatar + space[4],
    paddingEnd: space[4],
    paddingVertical: space[2],
  },
  // Its label on the pot's name: the button's own 16 before it.
  action: { alignItems: "flex-start", paddingStart: size.avatar },
  main: { flexDirection: "row", alignItems: "center", gap: space[4] },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
