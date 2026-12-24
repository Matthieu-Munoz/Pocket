// _De_ and _Vers_ with the button that turns them round beside both (AC-71,
// LG-28): the account sheet's and Add's.
import { COMPTES_COPY } from "@pocket/shared";
import { space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";

export function TransferEnds({
  children,
  disabled,
  gap,
  onTurn,
}: {
  /** The two fields, _De_ then _Vers_. */
  children: ReactNode;
  /** Saving, or _Vers_ still empty: nothing to turn. */
  disabled: boolean;
  /** Between the two fields, as the form around them has it. */
  gap: number;
  onTurn: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={[styles.fields, { gap }]}>{children}</View>
      <IconButton
        icon="swap_vert"
        label={COMPTES_COPY.turn}
        disabled={disabled}
        onPress={() => {
          haptic("segmentTick");
          onTurn();
        }}
        testID="transfer-turn"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[1] },
  fields: { flex: 1, minWidth: 0 },
});
