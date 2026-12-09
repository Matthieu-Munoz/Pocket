// _Mois à venir : seulement le plan._ (or, from Phase 5, _Modifié après
// clôture_): the first line of the content under the month header,
// `labelSmall`, `onSurfaceVariant`, `space.4` side margins (bars spec
// § Month states; pocket-components § Month switcher).
import { space } from "@pocket/tokens";
import { StyleSheet, Text } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";

export function MonthNote({ note }: { note: string }) {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        textStyle("labelSmall"),
        styles.note,
        { color: colors.onSurfaceVariant },
      ]}
    >
      {note}
    </Text>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: space[4], paddingBottom: space[2] },
});
