// Home's offer to start the first month again (home.md § Starting again from
// today's balances): the [Home banner]'s quiet container, `event_repeat`, the
// question, what it changes and what it keeps, then _Plus tard_ and
// _Repartir_ as text buttons under them. No ✕: _Plus tard_ is the way out.
import { FIRST_MONTH_COPY as F } from "@pocket/shared";
import { corner, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";

export function RestartOffer({
  onLater,
  onRestart,
}: {
  onLater: () => void;
  onRestart: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="summary"
      style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <View style={styles.top}>
        <Icon name="event_repeat" color={colors.onSurfaceVariant} />
        <View accessible style={styles.text}>
          <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
            {F.offerTitle}
          </Text>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {F.offerText}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button
          variant="text"
          tone="muted"
          label={F.offerLater}
          onPress={onLater}
        />
        <Button variant="text" label={F.offerAccept} onPress={onRestart} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: space[4],
    marginTop: space[2],
    borderRadius: corner.large,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingTop: space[3],
    paddingBottom: space[1],
  },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space[4] },
  text: { flex: 1, gap: space[1], paddingEnd: space[2] },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: space[2],
  },
});
